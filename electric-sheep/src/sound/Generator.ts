import worklet from './loom.js?raw'
import type { Signal, SongMap, SectionLabel } from '../music/types'
import { clamp } from '../scenes'
export const scores = [
  { name: 'Slow Glass', bpm: 72, root: 40, description: 'Suspended bells · ambient' },
  { name: 'Arc Furnace', bpm: 124, root: 36, description: 'Analog pulse · techno' },
  { name: 'Sidewalk', bpm: 136, root: 35, description: 'Broken drums · garage' },
  { name: 'Deep Station', bpm: 92, root: 38, description: 'Tape echoes · dub' },
]
const labels: SectionLabel[] = ['Intro', 'Flow', 'Build', 'Drop', 'Break', 'Build', 'Peak', 'Outro']
const strengths = [0.38, 0.55, 0.68, 0.94, 0.25, 0.59, 1, 0.44]
export class Generator {
  private start = 0
  private node: AudioWorkletNode
  readonly style: number
  readonly map: SongMap
  tone = 0.59
  density = 0.68
  constructor(context: AudioContext, style: number) {
    this.style = style
    const { bpm, root } = scores[style]
    const duration = (256 * 60) / bpm
    const data = new Float32Array(0)
    this.map = {
      bpm,
      confidence: 1,
      duration,
      beats: Float32Array.from({ length: 256 }, (_, i) => (i * 60) / bpm),
      sections: labels.map((label, i) => ({
        label,
        start: (duration * i) / 8,
        end: (duration * (i + 1)) / 8,
        energy: strengths[i],
      })),
      fps: 0,
      bass: data,
      mid: data,
      treble: data,
      brightness: data,
      build: data,
      drop: data,
      energy: data,
      onset: data,
      waveform: data,
    }
    this.node = new AudioWorkletNode(context, 'fractal-loom', {
      numberOfInputs: 0,
      numberOfOutputs: 1,
      outputChannelCount: [2],
      processorOptions: { style, root, bpm, seed: this.seed() },
    })
    this.start = context.currentTime
    this.node.port.onmessage = (e) => (this.start = e.data.start)
  }
  private seed() {
    return Math.floor(Math.random() * 4294967296)
  }
  static async create(context: AudioContext, dest: AudioNode, style: number) {
    if (!context.audioWorklet)
      throw Error('Procedural audio requires an AudioWorklet browser over HTTPS or localhost.')
    // Local HTML has an opaque origin. Chrome blocks blob: modules on that
    // origin, but accepts a self-contained data: module in the worklet.
    const portable = location.protocol === 'file:'
    const uri = portable
      ? 'data:text/javascript;charset=utf-8,' + encodeURIComponent(worklet)
      : URL.createObjectURL(new Blob([worklet], { type: 'text/javascript' }))
    try {
      await context.audioWorklet.addModule(uri)
    } finally {
      if (!portable) URL.revokeObjectURL(uri)
    }
    const g = new Generator(context, style)
    const compressor = context.createDynamicsCompressor()
    compressor.threshold.value = -14
    compressor.ratio.value = 4
    compressor.attack.value = 0.016
    const volume = context.createGain()
    volume.gain.value = 0.72
    g.node.connect(compressor).connect(volume).connect(dest)
    return g
  }
  get time() {
    return Math.max(0, this.node.context.currentTime - this.start) % this.map.duration
  }
  update(s: Signal) {
    const beat = (this.time * this.map.bpm) / 60
    const section = Math.floor(beat / 32) % 8
    s.section = section
    s.beat = beat
    s.bpm = this.map.bpm
    s.confidence = 1
    s.pulse = Math.exp(-6 * (beat % 1))
    s.build = labels[section] === 'Build' ? Math.pow((beat % 32) / 32, 1.45) : 0
    s.drop = section === 3 || section === 6 ? Math.exp(-1.18 * (beat % 32)) : 0
    s.energy = clamp(s.energy * 0.76 + strengths[section] * 0.24)
  }
  change(field: 'tone' | 'density', v: number) {
    this[field] = v
    this.node.port.postMessage({ [field]: v })
  }
  rewind() {
    this.node.port.postMessage({ reset: true })
  }
  mutate() {
    this.node.port.postMessage({ seed: this.seed() })
  }
  close() {
    this.node.port.close()
    this.node.disconnect()
  }
}
