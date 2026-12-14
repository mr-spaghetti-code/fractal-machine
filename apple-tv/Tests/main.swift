import Foundation

precondition(MemoryLayout<Frame>.stride == 256 && MemoryLayout<Lane>.stride == 64)
precondition(MemoryLayout<Frame>.offset(of: \.c0) == 176)
precondition(Set(originals.map(\.family)) == Set(0...21))
precondition(gradients.allSatisfy { $0.count == 5 })
var show = Evolution(seed: 65, first: true)
precondition(show.name == "Helix Bloom")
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
