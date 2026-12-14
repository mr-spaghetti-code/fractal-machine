// Clock the gesture in musical time. A fixed eight-beat buffer prevents
// growth even when the pointer produces hundreds of events per second.
const resolution = 64
const duration = 8
export class Gesture {
  state: 'off' | 'armed' | 'writing' | 'loop' = 'off'
  private track = new Float32Array(resolution * duration * 4)
  private live = new Float32Array([0, 0, 0, 1.72])
  private start = 0
  private last = -1
  private previous = -1
  toggle() {
    this.state = this.state === 'off' ? 'armed' : 'off'
    this.track.fill(0)
    this.previous = this.last = -1
  }
  point(x: number, y: number, pressure: number, twist: number) {
    if (pressure) {
      this.live[0] = x
      this.live[1] = y
      this.live[3] = twist
    }
    this.live[2] = pressure
  }
  advance(beat: number, dt: number, lens: Float32Array, note: (x: number, y: number) => void) {
    const pressed = this.live[2] > 0
    if (this.state === 'armed' && pressed) {
      this.start = beat
      this.state = 'writing'
    }
    const elapsed = Math.max(0, beat - this.start)
    if (this.state === 'writing' && elapsed >= duration) this.state = 'loop'
    const phase = Math.floor((elapsed % 8) * resolution)
    let x = this.live[0],
      y = this.live[1],
      p = this.live[2],
      w = this.live[3]
    if (this.state === 'writing') {
      while (this.last < phase) this.track.set(this.live, ++this.last * 4)
    } else if (this.state === 'loop' && !pressed) {
      const i = phase * 4
      x = this.track[i]
      y = this.track[i + 1]
      p = this.track[i + 2]
      w = this.track[i + 3]
      if (p && phase !== this.previous) note(0.5 + x * 0.28, 0.5 + y * 0.5)
      this.previous = phase
    }
    if (!p && !lens[2]) return false
    if (p) {
      const follow = lens[2] > 0.004 ? 1 - Math.exp(-dt * 32) : 1
      lens[0] += (x - lens[0]) * follow
      lens[1] += (y - lens[1]) * follow
      lens[3] += (w - lens[3]) * follow
    }
    lens[2] += (p - lens[2]) * (1 - Math.exp(-dt * (p ? 17 : 4)))
    if (lens[2] < 0.00025) lens[2] = 0
    return true
  }
}
