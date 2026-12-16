import Foundation

precondition(MemoryLayout<Frame>.stride == 384 && MemoryLayout<Lane>.stride == 128)
precondition(MemoryLayout<Frame>.offset(of: \.c0) == 304)
precondition(Set(originals.map(\.family)) == Set(0...29))
precondition(originals.count == 42 && gradients.count == 18)
precondition(originals.allSatisfy { (0...1).contains($0.lineage) && gradients.indices.contains($0.palette) })
precondition(gradients.allSatisfy { $0.count == 5 })
var show = Evolution(seed: 65, first: true)
precondition(show.name == "Helix Bloom")
precondition(show.sample().b.model.x >= Float(firstFiber))
for index in -80...80 {
    let incoming = show.sample(at: Double(index) - 1e-9)
    let outgoing = show.sample(at: Double(index))
    precondition(incoming.b == outgoing.a)
    precondition(abs(incoming.film.x - outgoing.film.x) < 0.001)
    precondition(abs(incoming.c2.y - outgoing.c2.y) < 0.001)
}
let start = show.sample().a
show.advance(seconds: 35)
precondition(show.position == 1 && show.sample().a != start)
show.step(-1)
show.advance(seconds: 2.3)
precondition(show.sample().a == start)
show.togglePause()
show.advance(seconds: 500)
precondition(show.position == 0)
show.step(-1)
precondition(show.position == -1)
precondition(Pace.drift.changed(by: -1) == .drift && Pace.surge.changed(by: 1) == .surge)
precondition(Evolution(seed: 1).sample().a != Evolution(seed: 2).sample().a)
print("Frame layout, catalog, motion, continuity, travel and pause passed.")

func tone(_ hz: Float, pulsed: Bool = false) -> RoomAnalysis {
    var analysis = RoomAnalysis()
    let samples: [Float] = (0..<96_000).map { i in
        let t = Float(i)/48_000
        let level: Float = pulsed && i % 24_000 >= 4800 ? 0 : 0.12
        return level * sin(t * hz * 2 * .pi)
    }
    samples.withUnsafeBufferPointer { analysis.consume($0, rate: 48_000) }
    return analysis
}
let silence = tone(0), low = tone(80), high = tone(6400), drums = tone(90, pulsed: true)
precondition(silence.sound.energy == 0 && silence.hits == 0)
precondition(low.sound.bass > high.sound.bass * 5 && high.sound.air > low.sound.air * 5)
precondition(drums.hits == 4 && drums.sound.beat < 0.12)
let idle = show.sample()
precondition(low.sound.illuminate(idle).a.motion.y > idle.a.motion.y)
precondition(high.sound.illuminate(idle).film.z > idle.film.z)
precondition(silence.sound.illuminate(idle).film == idle.film)
print("Silent room, bass, treble, four kick onsets and visual response passed.")

// Formulae survive reversals, arbitrary seeks and eviction of old blocks.
let journey = Evolution(seed: 1729)
let original = journey.sample(at: 7).a
var routes = Set<Int>()
for index in 0..<110 {
    let frame = journey.sample(at: Double(index))
    let rule = frame.a
    precondition(rule.graph.x > 0 && rule.graph.x <= 1)
    routes.insert(Int(rule.graph.y))
    for op in [rule.opA, rule.opB, rule.opC] {
        precondition((1...12).contains(Int(op.x)) && op.z > 0 && op.z <= 1)
    }
    if (index + 1) % 32 != 0 {
        let old = [rule.opA, rule.opB, rule.opC]
        precondition([frame.b.opA, frame.b.opB, frame.b.opC].contains(where: old.contains))
    }
}
precondition(routes == Set(0..<6))
precondition(original == journey.sample(at: 7).a)
precondition(original == Evolution(seed: 1729).sample(at: 7).a)
precondition(original != Evolution(seed: 1730).sample(at: 7).a)
var quietLens = Framing(), loudLens = Framing()
var widest: Float = 1
for i in 0..<7200 {
    let old = loudLens.zoom
    quietLens.advance(1/60, sound: RoomSound())
    loudLens.advance(1/60, sound: i >= 600 ? low.sound : RoomSound())
    widest = min(widest, quietLens.zoom)
    precondition(abs(loudLens.zoom-old) < 0.002 && (0.68...1.14).contains(loudLens.zoom))
    if i == 1200 { precondition(loudLens.zoom > quietLens.zoom + 0.025) }
}
precondition(widest < 0.78)
let lensFrame = quietLens.apply(idle)
precondition(abs(lensFrame.a.motion.z / idle.a.motion.z - lensFrame.b.motion.z / idle.b.motion.z) < 0.00001)
print("Rule inheritance, all six routes, deterministic replay and slow camera movement passed.")
