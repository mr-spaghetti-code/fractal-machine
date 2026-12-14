import UIKit
import Metal
import QuartzCore

private final class Surface: UIView {
    override class var layerClass: AnyClass { CAMetalLayer.self }
    var metal: CAMetalLayer { layer as! CAMetalLayer }
    override func layoutSubviews() {
        super.layoutSubviews()
        let scale = window?.screen.nativeScale ?? 1
        metal.drawableSize = CGSize(width: bounds.width * scale, height: bounds.height * scale)
    }
}

protocol Renderer: AnyObject {
    var view: UIView { get }
    var fps: Int { get }
    func draw(_ frame: Frame, elapsed: Double, reset: Bool) -> Bool
}

private struct History {
    var tick = 0
    var mass: Float = 0
    mutating func expose(_ frame: Frame, _ w: Int, _ h: Int, _ samples: Int,
                         _ dt: Double, _ reset: Bool) -> Frame {
        var f = frame
        let fade: Float = reset || mass == 0 ? 0 : exp(-Float(dt) * 6.3)
        mass = mass * fade + Float(samples)
        tick = (tick + 1) % 16_777_216
        f.canvas.x = Float(w)/Float(h)
        f.canvas.y = Float(h)/720
        f.canvas.z = Float(tick)
        f.film.w = Float(w*h)/mass
        f.light = Vec(fade, min(1, mass/Float(w*h*6)), 0, 0)
        return f
    }
}

// GPU completion callbacks only write a scalar under this lock. Never wait
// for the GPU on the main thread, including when the app is leaving the TV.
private final class Budget {
    private let lock = NSLock()
    private var seconds = 0.0
    func record(_ value: Double) {
        guard value > 0 else { return }
        lock.lock()
        seconds = seconds == 0 ? value : seconds * 0.90 + value * 0.10
        lock.unlock()
    }
    func adjust(_ previous: Int, fps: Int) -> Int {
        lock.lock()
        let load = seconds * Double(fps)
        lock.unlock()
        if load > 0.91 { return max(48_000, previous * 80 / 100) }
        if load > 0 && load < 0.68 { return min(720_000, previous + 20_000) }
        return previous
    }
}

final class MetalRenderer: Renderer {
    private let screen = Surface()
    var view: UIView { screen }
    let fps: Int
    private let queue: MTLCommandQueue
    private let fade, splat, composite: MTLRenderPipelineState
    private let film: MTLTexture
    private let slots = DispatchSemaphore(value: 2)
    private let budget = Budget()
    private var samples: Int
    private var history = History()

    init?() throws {
        guard let device = MTLCreateSystemDefaultDevice(),
              let library = device.makeDefaultLibrary(),
              let commands = device.makeCommandQueue() else { return nil }
        queue = commands
        let modern = device.supportsFamily(.apple5)
        fps = modern ? 60 : 30
        samples = modern ? 245_760 : 110_592
        let height = device.supportsFamily(.apple7) ? 1080 : (modern ? 900 : 720)
        let desc = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .rg16Float,
            width: height * 16 / 9, height: height, mipmapped: true)
        desc.storageMode = .private
        desc.usage = [.shaderRead, .renderTarget]
        guard let tex = device.makeTexture(descriptor: desc) else { return nil }
        film = tex

        func pipeline(_ vs: String, _ fs: String, blend: MTLBlendFactor? = nil) throws -> MTLRenderPipelineState {
            let p = MTLRenderPipelineDescriptor()
            p.label = fs
            p.vertexFunction = library.makeFunction(name: vs)
            p.fragmentFunction = library.makeFunction(name: fs)
            let out = p.colorAttachments[0]!
            out.pixelFormat = blend == nil ? .bgra8Unorm : .rg16Float
            if let factor = blend {
                out.isBlendingEnabled = true
                out.sourceRGBBlendFactor = factor == .one ? .one : .zero
                out.destinationRGBBlendFactor = factor
            }
            return try device.makeRenderPipelineState(descriptor: p)
        }
        fade = try pipeline("fullScreen", "decay", blend: .sourceColor)
        splat = try pipeline("emit", "deposit", blend: .one)
        composite = try pipeline("fullScreen", "presentFlame")
        screen.metal.device = device
        screen.metal.pixelFormat = .bgra8Unorm
        screen.metal.framebufferOnly = true
        screen.metal.maximumDrawableCount = 3
        screen.isOpaque = true
    }

    func draw(_ frame: Frame, elapsed dt: Double, reset: Bool) -> Bool {
        guard slots.wait(timeout: .now()) == .success else { return false }
        var submitted = false
        defer { if !submitted { slots.signal() } }
        guard let command = queue.makeCommandBuffer(), let drawable = screen.metal.nextDrawable() else { return false }
        if history.tick % 12 == 0 { samples = budget.adjust(samples, fps: fps) }
        var next = history
        var f = next.expose(frame, film.width, film.height, samples, dt, reset)
        let size = MemoryLayout<Frame>.stride
        let rp = MTLRenderPassDescriptor()
        let ink = rp.colorAttachments[0]!
        ink.texture = film
        ink.loadAction = f.light.x > 0 ? .load : .clear
        ink.storeAction = .store
        guard let pass = command.makeRenderCommandEncoder(descriptor: rp) else { return false }
        if f.light.x > 0 {
            pass.setRenderPipelineState(fade)
            pass.setFragmentBytes(&f, length: size, index: 0)
            pass.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: 3)
        }
        pass.setRenderPipelineState(splat)
        pass.setVertexBytes(&f, length: size, index: 0)
        pass.drawPrimitives(type: .point, vertexStart: 0, vertexCount: samples)
        pass.endEncoding()
        guard let blit = command.makeBlitCommandEncoder() else { return false }
        blit.generateMipmaps(for: film)
        blit.endEncoding()
        let output = MTLRenderPassDescriptor()
        output.colorAttachments[0].texture = drawable.texture
        output.colorAttachments[0].loadAction = .dontCare
        output.colorAttachments[0].storeAction = .store
        guard let finish = command.makeRenderCommandEncoder(descriptor: output) else { return false }
        finish.setRenderPipelineState(composite)
        finish.setFragmentTexture(film, index: 0)
        finish.setFragmentBytes(&f, length: size, index: 0)
        finish.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: 3)
        finish.endEncoding()
        command.addCompletedHandler { [slots, budget] buffer in
            budget.record(buffer.gpuEndTime - buffer.gpuStartTime)
            slots.signal()
        }
        command.present(drawable)
        command.commit()
        history = next
        submitted = true
        return true
    }
}

final class ReferenceRenderer: Renderer {
    private let picture = UIImageView()
    var view: UIView { picture }
    let fps = 15
    private let w = 512, h = 288
    private let film: UnsafeMutableRawPointer
    private var history = History()
    init() {
        film = makeFilm(Int32(w), Int32(h))
        picture.contentMode = .scaleAspectFill
    }
    deinit { freeFilm(film) }

    func draw(_ frame: Frame, elapsed: Double, reset: Bool) -> Bool {
        let count = reset ? 280_000 : 80_000
        var f = history.expose(frame, w, h, count, elapsed, reset)
        var bytes = Data(count: w*h*4)
        bytes.withUnsafeMutableBytes { ptr in
            drawFilm(film, &f, ptr.bindMemory(to: UInt8.self).baseAddress, Int32(count))
        }
        guard let provider = CGDataProvider(data: bytes as CFData),
              let image = CGImage(width: w, height: h, bitsPerComponent: 8, bitsPerPixel: 32,
                bytesPerRow: w*4, space: CGColorSpaceCreateDeviceRGB(),
                bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.noneSkipLast.rawValue),
                provider: provider, decode: nil, shouldInterpolate: true, intent: .defaultIntent)
        else { return false }
        picture.image = UIImage(cgImage: image)
        return true
    }
}
