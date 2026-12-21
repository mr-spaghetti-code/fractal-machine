import type { Automation, MasterEffect } from './show.ts'

// Only finite categories and numbers. Never pass a File, scene/set name,
// MIDI device name, URL, error message or audio sample to the tag.
type AudioSource = 'local_file' | 'helix' | 'procedural' | 'microphone' | 'tab'
type Recording = { height_px: number; with_audio: boolean }
type Display = { surface: 'stage' | 'projector' }
type Toggle = { enabled: boolean }
type Events = {
  evolve_start: { trigger: 'default' | 'manual'; collection: Automation['collection'] }
  evolve_stop: { trigger: 'manual' | 'takeover' | 'import' }
  evolve_collection: { collection: Automation['collection'] }
  evolve_settings: { control: 'variation' | 'mutation' | 'camera' | 'period'; setting_value: number }
  audio_source: { source_type: AudioSource; synth_index?: number }
  audio_stop: { reason: 'manual' | 'ended' }
  audio_analysis: { analysis_mode: 'mapped' | 'live' }
  recording_start: Recording
  recording_stop: Recording & { duration_seconds: number; has_output: boolean }
  recording_error: { stage: 'unsupported' | 'start' | 'capture' }
  fullscreen_enter: Display
  fullscreen_exit: Display
  clean_view: Toggle
  studio_open: void
  studio_close: void
  controller_open: void
  controller_close: void
  projector_open: void
  projector_close: void
  vj_mix: { transition_type: 'cut' | 'fade' | 'crossfader' }
  vj_effect: { effect: MasterEffect }
  vj_media: { media_type: 'image' | 'video' }
  vj_blackout: Toggle
  vj_drift: Toggle
  vj_midi_connect: void
  vj_midi_map: void
  vj_gesture: { loop_state: 'armed' | 'off' | 'loop' }
  vj_score: { action: 'edit' | 'reset' | 'assign' | 'unassign' | 'loop' | 'unloop' }
  scene_save: void
  randomize: void
  export_image: void
  set_import: void
  set_export: void
}

declare global {
  interface Window {
    fmTrack?: (event: keyof Events, fields?: Events[keyof Events]) => void
  }
}

export function track<K extends keyof Events>(event: K, ...args: Events[K] extends void ? [] : [Events[K]]) {
  try {
    if (typeof window !== 'undefined') window.fmTrack?.(event, args[0])
  } catch {
    // A blocked or replaced tag must never interrupt a performance.
  }
}

// Called only after requestFullscreen resolves. The enter and exit events
// may both arrive after a quick exit. Count it once, including Escape.
export function trackFullscreen(doc: Document, surface: Display['surface']) {
  track('fullscreen_enter', { surface })
  const onChange = () => {
    if (doc.fullscreenElement) return
    doc.removeEventListener('fullscreenchange', onChange)
    track('fullscreen_exit', { surface })
  }
  doc.addEventListener('fullscreenchange', onChange)
  onChange()
}

// Wait for continuous controls to settle. MIDI can send hundreds of
// values per second, while the musical action is a single movement.
const pending = new Map<string, number>()
export function settled(key: string, emit: () => void) {
  if (typeof window === 'undefined' || !window.fmTrack) return
  clearTimeout(pending.get(key))
  pending.set(key, window.setTimeout(() => {
    pending.delete(key)
    emit()
  }, 600))
}
