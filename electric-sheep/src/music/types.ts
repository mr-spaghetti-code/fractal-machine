export type SectionLabel = 'Intro' | 'Flow' | 'Build' | 'Drop' | 'Break' | 'Peak' | 'Outro'
export type Section = {
  start: number
  end: number
  label: SectionLabel
  energy: number
}
export type SongMap = {
  duration: number
  bpm: number
  confidence: number
  beats: Float32Array
  waveform: Float32Array
  sections: Section[]
  // High-resolution feature envelopes for playback and timeline scrubbing.
  fps: number
  bass: Float32Array
  mid: Float32Array
  treble: Float32Array
  energy: Float32Array
  brightness: Float32Array
  onset: Float32Array
  build: Float32Array
  drop: Float32Array
}
export type Signal = {
  bpm: number
  confidence: number
  beat: number
  pulse: number
  onset: number
  bass: number
  mid: number
  treble: number
  energy: number
  brightness: number
  build: number
  drop: number
  section: number
}
export const emptySignal = (): Signal => ({
  bpm: 0,
  confidence: 0,
  beat: 0,
  pulse: 0,
  onset: 0,
  bass: 0,
  mid: 0,
  treble: 0,
  energy: 0,
  brightness: 0,
  build: 0,
  drop: 0,
  section: 0,
})
export type MusicStatus = 'idle' | 'analyzing' | 'ready' | 'live'
