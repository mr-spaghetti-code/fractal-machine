import Foundation

precondition(MemoryLayout<Frame>.stride == 256 && MemoryLayout<Lane>.stride == 64)
precondition(MemoryLayout<Frame>.offset(of: \.c0) == 176)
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
precondition(low.sound.illuminate(idle).a.motion.z > idle.a.motion.z)
precondition(high.sound.illuminate(idle).film.z > idle.film.z)
precondition(silence.sound.illuminate(idle).film == idle.film)
print("Silent room, bass, treble, four kick onsets and visual response passed.")
