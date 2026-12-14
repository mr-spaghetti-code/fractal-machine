import Foundation

struct RoomSound {
    var bass: Float = 0
    var air: Float = 0
    var energy: Float = 0
    var beat: Float = 0

    func illuminate(_ original: Frame) -> Frame {
        var f = original
        let pulse = 1 + 0.055 * bass + 0.082 * beat
        f.a.motion.z *= pulse
        f.b.motion.z *= pulse
        f.a.motion.y += 0.12 * bass
        f.b.motion.y += 0.12 * bass
        f.film.x *= 1 + 0.28 * beat
        f.film.y += 0.28 * energy + 0.18 * beat
        f.film.z += 0.27 * air
        return f
    }
}

// Analyze fixed 10 ms windows, independently of the input device's buffer size.
// Only filter states and envelope values survive each window.
struct RoomAnalysis {
    private var low: Float = 0, mid: Float = 0, dc: Float = 0
    private var power = SIMD3<Float>.zero
    private var slow: Float = 0, peak: Float = 0.022, previous: Float = 0
    private var refractory = 0, count = 0
    private(set) var sound = RoomSound()
    private(set) var hits = 0

    mutating func consume(_ samples: UnsafeBufferPointer<Float>, rate: Float, stride: Int = 1) {
        guard rate >= 8000, stride > 0 else { return }
        let window = Int(rate * 0.01)
        let highPass = 1 - exp(-2 * Float.pi * 32 / rate)
        let lowPass = 1 - exp(-2 * Float.pi * 156 / rate)
        let split = 1 - exp(-2 * Float.pi * 2800 / rate)
        for i in Swift.stride(from: 0, to: samples.count, by: stride) {
            let x = samples[i]
            dc += highPass * (x - dc)
            let v = x - dc
            low += lowPass * (v - low)
            mid += split * (v - mid)
            let bands = SIMD3<Float>(low, v - mid, v)
            power += bands * bands
            count += 1
            if count >= window { finishWindow() }
        }
    }

    private mutating func finishWindow() {
        let rms = (power / Float(count)).squareRoot()
        count = 0
        power = .zero
        // A decaying peak evens out distance to the loudspeaker. Keep an
        // absolute floor so background hiss never makes a quiet room pulse.
        peak = max(0.022, peak * 0.998, rms.z)
        let level = max(0, rms.z - 0.003) / peak
        let bass = max(0, rms.x - 0.003) / peak
        let treble = min(1, 1.65 * max(0, rms.y - 0.002) / peak)
        let attack = rms.x + 0.26 * rms.z
        refractory = max(0, refractory - 1)
        sound.beat *= 0.936
        if refractory == 0 && attack > max(0.009, slow * 1.68) && attack > previous + 0.04 * peak {
            refractory = 22
            hits += 1
            sound.beat = min(1, attack / peak)
        }
        previous = attack
        slow += 0.038 * (attack - slow)
        sound.energy += (level - sound.energy) * (level > sound.energy ? 0.055 : 0.025)
        sound.bass += (bass - sound.bass) * (bass > sound.bass ? 0.19 : 0.065)
        sound.air += (treble - sound.air) * (treble > sound.air ? 0.12 : 0.04)
    }
}
