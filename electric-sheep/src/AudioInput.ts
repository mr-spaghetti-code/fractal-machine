import { asset } from './assets'
import { clamp } from './scenes'

import { Music } from './music/Music'
import { Generator, scores } from './sound/Generator'
export type Source = File | 'mic' | 'tab' | 'score' | number
export class AudioInput {
  music = new Music()
  generator?: Generator
  private monitor?: GainNode
  volume = 0.78
  key = ''
  get time() {
    return this.generator?.time ?? this.file?.currentTime
  }
  get map() {
    return this.generator?.map ?? this.music.map
  }
  volumeTo(level: number) {
    this.volume = clamp(level)
    if (this.monitor && this.context)
      this.monitor.gain.setTargetAtTime(this.volume, this.context.currentTime, 0.02)
  }
  playback(active: boolean) {
    if (active && this.context?.state !== 'running') void this.context?.resume()
    if (this.file) {
      if (active) void this.file.play()
      else this.file.pause()
    }
    if (this.generator && this.context && !active) void this.context.suspend()
  }
  rewind() {
    if (this.file) this.file.currentTime = 0
    this.generator?.rewind()
  }
  context?: AudioContext
  analyzer?: AnalyserNode
  stream?: MediaStream
  file?: HTMLAudioElement
  recorder?: MediaStreamAudioDestinationNode
  private data = new Uint8Array(512)
  private serial = 0
  name = ''
  bass = 0
  treble = 0
  bands = new Float32Array(24)

  async start(input: Source, end: () => void, onChange: () => void) {
    this.stop()
    const serial = this.serial
    if (!window.AudioContext) throw Error('Audio analysis is unavailable in this browser.')
    const context = (this.context = new AudioContext())
    // Request playback during the tap itself. WebKit can drop transient
    // user activation if we await the audio context before calling play.
    const resumed = context.resume()
    const analyzer = (this.analyzer = context.createAnalyser())
    analyzer.fftSize = 1024
    analyzer.smoothingTimeConstant = 0.48
    if (input !== 'mic' && input !== 'tab') {
      this.monitor = context.createGain()
      this.monitor.gain.value = this.volume
      analyzer.connect(this.monitor).connect(context.destination)
    }
    this.key =
      typeof input === 'object' ? input.name + '-' + input.size + '-' + input.lastModified : String(input)
    if (input === 'tab' || input === 'mic') {
      if (!navigator.mediaDevices) throw Error('Audio input requires HTTPS or localhost.')
      if (input === 'tab' && !navigator.mediaDevices.getDisplayMedia)
        throw Error('This browser cannot capture tab audio.')
      const source = await (input === 'mic'
        ? navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
          })
        : navigator.mediaDevices.getDisplayMedia({ video: true, audio: true }))
      await resumed
      if (serial !== this.serial) {
        source.getTracks().forEach((t) => t.stop())
        return
      }
      this.stream = source
      if (!source.getAudioTracks().length)
        throw Error('No audio shared. Select a tab and enable audio sharing.')
      source.getTracks().forEach((track) => {
        if (track.kind === 'video') track.enabled = false
        track.onended = () => {
          if (serial === this.serial) end()
        }
      })
      context.createMediaStreamSource(source).connect(analyzer)
      this.name = input === 'mic' ? 'Microphone' : 'Shared audio'
    } else if (typeof input === 'number') {
      await resumed
      this.generator = await Generator.create(context, analyzer, input)
      this.name = scores[input].name
    } else {
      const file = (this.file = new Audio(
        input === 'score' ? asset('/helix.mp3') : URL.createObjectURL(input),
      ))
      file.loop = true
      if (input === 'score') file.volume = 0.61
      context.createMediaElementSource(file).connect(analyzer)
      await Promise.all([file.play(), resumed])
      this.name = input === 'score' ? 'Helix · Original score' : input.name
      void this.music.analyze(input === 'score' ? asset('/helix.mp3') : input, onChange, file.duration)
    }
    this.recorder = context.createMediaStreamDestination()
    analyzer.connect(this.recorder)
  }
  measure() {
    if (!this.analyzer) return
    this.analyzer.getByteFrequencyData(this.data)
    const signal = this.music.measure(this.analyzer, this.file?.currentTime)
    this.generator?.update(signal)
    const d = this.data
    this.bass = clamp((d[1] + d[2] + d[3] + d[4]) / 920) ** 2
    let high = 0
    for (let i = 28; i < 172; i += 4) high += d[i]
    this.treble = clamp(high / 4400)
    for (let i = 0; i < 24; i++) this.bands[i] = d[Math.round(1.28 ** i)] / 255
  }
  private lastNote = -1
  private lastTime = -1
  strike(x: number, y: number) {
    const ac = this.context
    if (
      !ac ||
      !this.analyzer ||
      (!this.generator && this.name !== 'Helix · Original score') ||
      this.file?.paused
    )
      return
    const notes = [0, 5, 7, 10, 12, 14, 17, 19, 22, 24, 26, 29, 31]
    const t = ac.currentTime,
      n = Math.round(clamp(x) * 12)
    if (t - this.lastTime < (this.lastNote === n ? 0.44 : 0.11)) return
    this.lastNote = n
    this.lastTime = t
    const hz =
      (this.generator ? 440 * 2 ** ((scores[this.generator.style].root + 12 - 69) / 12) : 146.832) *
      Math.pow(2, notes[n] / 12)
    const pan = ac.createStereoPanner()
    pan.pan.value = clamp(x * 2 - 1, -1, 1)
    pan.connect(this.analyzer)
    for (const [ratio, level, stretch] of [
      [1, 0.081, 1],
      [2.001, 0.024, 0.55],
      [3.01, 0.009, 0.33],
      [0.5, 0.053, 1.17],
    ]) {
      const voice = ac.createOscillator(),
        gain = ac.createGain()
      const duration = (1.58 + 1.6 * y) * stretch
      voice.frequency.value = hz * ratio
      gain.gain.setValueAtTime(0.00001, t)
      gain.gain.exponentialRampToValueAtTime(level * (0.46 + y * 0.54), t + 0.042)
      gain.gain.exponentialRampToValueAtTime(0.00001, t + duration)
      voice.connect(gain).connect(pan)
      voice.start(t)
      voice.stop(t + duration + 0.03)
    }
  }
  stop() {
    this.lastTime = -1
    this.music.stop()
    this.generator?.close()
    this.generator = this.monitor = undefined
    this.key = ''
    this.serial++
    this.stream?.getTracks().forEach((t) => t.stop())
    if (this.file) {
      this.file.pause()
      URL.revokeObjectURL(this.file.src)
    }
    this.recorder?.stream.getTracks().forEach((t) => t.stop())
    this.context?.close()
    this.context = this.file = this.stream = this.analyzer = this.recorder = undefined
    this.name = ''
    this.bass = this.treble = 0
    this.bands.fill(0)
  }
}
