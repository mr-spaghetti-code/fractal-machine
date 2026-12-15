import Foundation

typealias Vec = SIMD4<Float>

// Every field occupies one or more 16-byte slots. See FlameMath.h.
struct Lane: Equatable {
    var motion, space, view, model: Vec
}

struct Frame {
    var a, b: Lane
    var canvas, film, light: Vec
    var c0, c1, c2, c3, c4: Vec
}

enum Pace: Int, CaseIterable {
    case drift, flow, surge
    var title: String { ["Drift", "Flow", "Surge"][rawValue] }
    var multiplier: Double { [0.42, 1, 2.1][rawValue] }
    func changed(by step: Int) -> Self {
        Self(rawValue: max(0, min(2, rawValue + step))) ?? self
    }
}

// A seed plus a signed index identifies a flame, even after travelling back.
private struct Stream: RandomNumberGenerator {
    var state: UInt64
    mutating func next() -> UInt64 {
        state &+= 0x9e3779b97f4a7c15
        var n = state
        n = (n ^ (n >> 30)) &* 0xbf58476d1ce4e5b9
        n = (n ^ (n >> 27)) &* 0x94d049bb133111eb
        return n ^ (n >> 31)
    }
    mutating func unit() -> Float { Float(next() >> 40) / 16777216 }
    mutating func jitter(_ size: Float) -> Float { (2 * unit() - 1) * size }
}

private struct Anchor {
    let preset: Preset
    let start, phase, warp, scale, angle, hue, offset, symmetry, lineage: Float
    let colors: [Vec]

    init(seed: UInt64, index: Int, first: Bool) {
        let count = originals.count
        let slot = (index % count + count) % count
        var deck = Array(originals.indices)
        var shuffled = Stream(state: seed ^ (UInt64(bitPattern: Int64((index-slot)/count)) &* 0xa24baed4963ee407))
        deck.shuffle(using: &shuffled)
        if first && (0..<count).contains(index) {
            deck.swapAt(0, deck.firstIndex(of: 0)!)
            if let next = deck.firstIndex(where: { originals[$0].family >= firstFiber }) {
                deck.swapAt(1, next)
            }
        }
        let p = originals[deck[slot]]
        var rng = Stream(state: seed &+ UInt64(bitPattern: Int64(index)) &* 0xd1342543de82ef95)
        let amount: Float = first && index == 0 ? 0 : 1
        preset = p
        start = amount * rng.jitter(4.8)
        phase = p.phase + amount * rng.jitter(6.5)
        warp = p.warp + amount * rng.jitter(0.32)
        scale = p.zoom * (1 + amount * rng.jitter(0.13))
        angle = p.angle + amount * rng.jitter(18)
        offset = amount * rng.jitter(3.14)
        hue = amount * rng.jitter(0.48)
        lineage = amount > 0 && rng.unit() < 0.8 ? rng.unit() : p.lineage
        symmetry = amount > 0 && rng.unit() < (p.family >= firstFiber ? 0.04 : 0.17) ? Float(2 + rng.next() % 4) : p.symmetry
        let key = amount > 0 && rng.unit() < 0.4 ? Int(rng.next() % UInt64(gradients.count)) : p.palette
        colors = gradients[key]
    }

    // Age is local to the anchor. Incoming age approaches zero from below,
    // then continues in the outgoing lane. No angle or phase is ever reset.
    func lane(age: Float) -> Lane {
        let rad = Float.pi / 180
        let t = age * 15
        let u = t * 0.215 + offset
        let v = t * 0.139 + start
        let curl = warp + 0.17 * sin(u) + 0.065 * sin(v)
        let zoom = 0.91 * scale * (1 + 0.09 * sin(v))
        let tilt = angle * rad + 0.10 * sin(u)
        let depth = preset.lift * 0.01
        return Lane(
            motion: Vec(phase + t * preset.speed, curl, zoom, tilt),
            space: Vec(depth, preset.yaw * rad + 0.27 * sin(v),
                       preset.pitch * rad + 0.21 * sin(u), preset.splat),
            view: Vec(preset.x + 0.055 * sin(u), preset.y + 0.036 * sin(v), start, lineage),
            model: Vec(Float(preset.family), symmetry, preset.fold, 0)
        )
    }
}

struct Evolution {
    let seed: UInt64
    let first: Bool
    var pace: Pace = .flow
    private(set) var paused = false
    private(set) var position = 0.0
    private var travel: (from: Double, to: Double, progress: Double)?

    init(seed: UInt64, first: Bool = false) {
        self.seed = seed
        self.first = first
    }

    private func anchor(_ index: Int) -> Anchor {
        Anchor(seed: seed, index: index, first: first)
    }
    var name: String { anchor(Int(position.rounded())).preset.name }
    mutating func togglePause() { paused.toggle() }
    mutating func step(_ direction: Int, immediate: Bool = false) {
        let target = (travel?.to ?? position.rounded()) + Double(direction)
        if immediate || paused {
            position = target
            travel = nil
        } else {
            travel = (position, target, 0)
        }
    }

    mutating func advance(seconds dt: Double) {
        guard !paused, dt > 0 else { return }
        if var move = travel {
            let u = min(1, move.progress + dt / 2.25)
            move.progress = u
            position = move.from + (move.to - move.from) * u * u * (3 - 2*u)
            travel = u == 1 ? nil : move
        } else {
            position += dt * pace.multiplier / 35
        }
    }

    func sample(at value: Double? = nil) -> Frame {
        let cursor = value ?? position
        let index = Int(floor(cursor))
        let u = Float(cursor - Double(index))
        let a = anchor(index), b = anchor(index + 1)
        let left = a.lane(age: u), right = b.lane(age: u - 1)
        let s = u * u * u * (10 + u * (6*u - 15))
        func blend(_ x: Float, _ y: Float) -> Float { x + (y-x) * s }
        func ink(_ i: Int) -> Vec { a.colors[i] + (b.colors[i] - a.colors[i]) * s }
        let exposure = blend(a.preset.exposure, b.preset.exposure) * 0.0145
        let glow = blend(a.preset.glow, b.preset.glow) * 0.01
        let energy = exposure * pow(blend(a.scale, b.scale), 0.92)
        return Frame(a: left, b: right, canvas: Vec(16/9, 1, 0, s),
                     film: Vec(energy, glow, blend(a.hue, b.hue), 1),
                     light: .zero, c0: ink(0), c1: ink(1), c2: ink(2), c3: ink(3), c4: ink(4))
    }
}
