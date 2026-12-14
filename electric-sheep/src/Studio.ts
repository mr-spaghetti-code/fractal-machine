import { Gesture } from './Gesture'
import { openMedia } from './engine/LocalMedia'
import { Renderer, freshFrame } from './engine/Renderer'
import { AudioInput } from './AudioInput'
import {
  adjust,
  clamp,
  factory,
  parameters,
  shuffleScene,
  sides,
  type Side,
  type Param,
  type Scene,
} from './scenes'
import { download, parseSession, restore, storageKey, type Session } from './session'

type Panel =
  'media' | 'settings' | 'audio' | 'save' | 'set' | 'palette' | 'midi' | 'shortcuts' | 'output' | null
const stamp = () => new Date().toISOString().slice(0, 19).replaceAll(':', '-')
const other = (n: number): Side => (n === 0 ? 1 : 0)

// UI notifications are discrete: the clock, render data, fader animation
// and meters do not run through React on each animation frame.
export class Studio {
  set = restore()
  frame = freshFrame(this.set.deck)
  audio = new AudioInput()
  panel: Panel = null
  playing = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  recording = false
  recordSound = false
  recordStart = 0
  error = ''
  note = ''
  busy = false
  elapsed = 0
  fps = 0
  autopilot = false
  projection = false
  learn = false
  target = ''
  devices: string[] = []
  off = false
  fading = false
  immersive = true
  hidden = false
  private queued?: Scene
  mediaToken = [0, 0]
  clearMedia(side = this.set.side) {
    this.mediaToken[side]++
    this.frame.media[side]?.release()
    this.frame.media[side] = undefined
    this.dirty = true
    this.notify()
  }
  async file(file: File, side = this.set.side) {
    if (file.type.startsWith('audio/')) return this.listen(file)
    if (file.name.endsWith('.json')) return this.import(file)
    const token = ++this.mediaToken[side]
    try {
      const source = await openMedia(file)
      if (this.mediaToken[side] !== token) {
        source.release()
        return
      }
      if (!this.playing && source.element instanceof HTMLVideoElement) source.element.pause()
      this.frame.media[side]?.release()
      this.frame.media[side] = source
      this.edit(
        { zoom: 1, angle: 0, warp: 0, spin: 0, fold: 1, shift: 0, hue: 0, x: 0, y: 0, exposure: 100 },
        side,
        true,
      )
      this.frame.angle[side] = 0
      this.select(side)
      this.open(null)
      this.notice('Deck ' + 'AB'[side] + ' · ' + source.name + ' · Local only')
    } catch {
      this.notice('Choose a browser-compatible video, image, audio file or set.')
    }
  }
  changeMode() {
    this.immersive = !this.immersive
    this.hidden = false
    this.frame.immersive = this.immersive
    this.dirty = true
    if (!this.playing) this.frame.reset = true
    this.learn = false
    this.notify()
  }
  get dominant(): Side {
    return this.frame.mix < 0.5 ? 0 : 1
  }
  get live() {
    return this.set.deck[this.frame.mix < 0.5 ? 0 : 1]
  }
  get destination() {
    return this.queued ?? this.set.deck[this.fading ? this.fade.to : this.frame.mix < 0.5 ? 0 : 1]
  }
  perform(scene: Scene) {
    if (this.fading) {
      this.queued = scene
      this.autopilot = false
      this.notify()
      return
    }
    if (
      this.live.id === scene.id &&
      !this.frame.media[this.frame.mix < 0.5 ? 0 : 1] &&
      (this.frame.mix === 0 || this.frame.mix === 1)
    )
      return
    const dest = this.frame.mix < 0.5 ? 1 : 0
    this.load(scene, dest)
    if (!this.playing) this.cut()
    else this.autoFade()
    this.audio.strike(0.5, 0.74)
  }
  step(delta: number) {
    const all = this.library
    const i = all.findIndex((s) => s.id === this.destination.id)
    this.perform(all[(i + delta + all.length) % all.length])
  }
  async score() {
    if (this.audio.name) {
      this.silence()
      return
    }
    if (this.busy) return
    await this.listen('score')
  }
  private counter = 0
  private observers = new Set<() => void>()
  readonly meters = new Set<() => void>()
  private timer = 0
  private notification = 0
  private saved = true
  private renderer?: Renderer
  private canvas?: HTMLCanvasElement
  private cues: HTMLCanvasElement[] = []
  private project?: Window
  private stream?: MediaStream
  private recorder?: MediaRecorder
  private midi?: MIDIAccess
  private anim = 0
  private last = 0
  private start = 0
  private frames = 0
  private dirty = true
  gesture = new Gesture()
  private taps: number[] = []
  private fade = { start: 0, from: 0, to: 1, beats: 8 }
  private next = 0
  constructor() {
    this.frame.mix = this.set.mix
  }
  subscribe = (fn: () => void) => {
    this.observers.add(fn)
    return () => {
      this.observers.delete(fn)
    }
  }
  snapshot = () => this.counter
  notify = () => {
    this.counter++
    this.observers.forEach((fn) => fn())
  }
  notice(message: string) {
    clearTimeout(this.notification)
    this.note = message
    this.notify()
    this.notification = window.setTimeout(() => {
      this.note = ''
      this.notify()
    }, 3000)
  }
  open(panel: Panel) {
    if (panel === 'palette' && this.immersive) this.select(this.dominant)
    this.panel = panel
    this.notify()
  }
  redraw() {
    this.dirty = true
    this.notify()
  }
  update(change: Partial<Session>) {
    this.set = { ...this.set, ...change }
    this.frame.deck = this.set.deck
    this.dirty = true
    this.notify()
    clearTimeout(this.timer)
    this.saved = false
    this.timer = window.setTimeout(this.persist, 350)
  }
  private persist = () => {
    if (this.saved) return
    try {
      localStorage.setItem(storageKey, JSON.stringify(this.set))
      this.saved = true
    } catch {
      this.notice('Storage is full. Export your set to keep these changes.')
    }
  }
  mount(canvas: HTMLCanvasElement, previews: HTMLCanvasElement[]) {
    this.canvas = canvas
    this.cues = previews
    const init = () => {
      try {
        this.renderer = new Renderer(canvas, previews)
        this.renderer.resize(this.set.height)
        this.error = ''
        this.last = this.start = performance.now()
        this.frame.reset = this.dirty = true
        this.notify()
        this.anim = requestAnimationFrame(this.tick)
      } catch (e) {
        this.error = String(e)
        this.notify()
      }
    }
    const lost = (e: Event) => {
      e.preventDefault()
      cancelAnimationFrame(this.anim)
      this.renderer = undefined
      this.error = 'Graphics context lost. Waiting for the GPU to reconnect…'
      this.notify()
    }
    canvas.addEventListener('webglcontextlost', lost)
    canvas.addEventListener('webglcontextrestored', init)
    window.addEventListener('pagehide', this.persist)
    init()
    return () => {
      this.persist()
      cancelAnimationFrame(this.anim)
      clearTimeout(this.timer)
      clearTimeout(this.notification)
      window.removeEventListener('pagehide', this.persist)
      canvas.removeEventListener('webglcontextlost', lost)
      canvas.removeEventListener('webglcontextrestored', init)
      if (this.recording) this.recorder?.stop()
      this.audio.stop()
      for (const i of sides) this.clearMedia(i)
      this.closeOutput()
      this.renderer?.dispose()
      if (this.midi) {
        this.midi.onstatechange = null
        this.midi.inputs.forEach((i) => (i.onmidimessage = null))
      }
    }
  }
  private tick = (now: number) => {
    const realDt = (now - this.last) * 0.001
    const dt = clamp(realDt, 0.0001, 0.25)
    this.last = now
    const f = this.frame
    if (this.project?.closed) this.closeOutput()
    if (this.playing) {
      this.elapsed += dt
      f.beat += (dt * this.set.bpm) / 60
      this.audio.measure()
      f.bass = this.audio.bass
      f.treble = this.audio.treble
      for (const i of sides) {
        const scene = f.deck[i]
        f.time[i] += dt * scene.speed * 0.76
        f.angle[i] += dt * scene.spin
      }
      if (this.autopilot && !this.fading && f.beat >= this.next) {
        if (f.mix === 0 || f.mix === 1) {
          const visible = f.deck[f.mix].id
          const playlist =
            this.set.favorites.length > 1
              ? this.library.filter((s) => this.set.favorites.includes(s.id))
              : this.library
          const scene = playlist[(playlist.findIndex((s) => s.id === visible) + 1) % playlist.length]
          this.load(scene, other(f.mix), true)
        }
        this.autoFade(true)
      }
      if (this.fading) {
        const { from, start, to } = this.fade
        const t = clamp((f.beat - start) / this.fade.beats)
        f.mix = from + (to - from) * t * t * (3 - 2 * t)
        if (this.immersive && this.set.side !== this.dominant && t > 0.5) this.select(this.dominant)
        if (t >= 1) {
          this.fading = false
          this.update({ mix: to, side: to as Side })
          this.next = f.beat + this.set.cycle
          if (this.queued) {
            const scene = this.queued
            this.queued = undefined
            this.perform(scene)
          }
        }
      }
    }
    const prior = this.gesture.state
    if (this.gesture.advance(f.beat, dt, f.lens, this.playNote)) this.dirty = true
    if (prior !== this.gesture.state) this.notify()
    if (this.playing || this.dirty || this.recording) {
      f.dt = dt
      f.master = this.off ? 0 : 1
      f.mode = this.set.mode
      if (this.playing && !f.reset) this.renderer?.measure(realDt)
      this.renderer?.render(f, now)
      this.frames++
      f.reset = this.dirty = false
    }
    if (now - this.start >= 800) {
      this.fps = Math.round((this.frames * 1000) / (now - this.start))
      this.start = now
      this.frames = 0
    }
    this.meters.forEach((fn) => fn())
    this.anim = requestAnimationFrame(this.tick)
  }
  play() {
    this.playing = !this.playing
    for (const source of this.frame.media) {
      const v = source?.element
      if (v instanceof HTMLVideoElement) {
        if (this.playing) void v.play()
        else v.pause()
      }
    }
    const file = this.audio.file
    if (file) {
      if (this.playing) void file.play()
      else file.pause()
    }
    this.notify()
  }
  rewind() {
    if (this.gesture.state !== 'off') this.echo()
    this.elapsed = this.frame.beat = 0
    this.next = this.set.cycle
    this.frame.time = this.set.deck.map((s) => s.phase)
    this.frame.angle = [0, 0]
    this.frame.reset = true
    for (const source of this.frame.media)
      if (source?.element instanceof HTMLVideoElement) source.element.currentTime = 0
    if (this.audio.file) this.audio.file.currentTime = 0
    this.cross(this.frame.mix)
  }
  tap() {
    const now = performance.now()
    if (now - this.taps.at(-1)! > 1550) this.taps = []
    this.taps.push(now)
    if (this.taps.length > 7) this.taps.shift()
    if (this.taps.length > 1) {
      this.update({
        bpm: clamp(Math.round(((this.taps.length - 1) * 60000) / (now - this.taps[0])), 40, 240),
      })
    }
    this.frame.beat = Math.ceil(this.frame.beat)
  }
  autoFade(cycling = false) {
    if (this.fading) {
      this.cross(this.frame.mix)
      return
    }
    if (!this.playing) this.play()
    if (!cycling) this.autopilot = false
    this.fading = true
    this.fade = {
      beats: this.set.beats,
      from: this.frame.mix,
      start: this.frame.beat,
      to: this.frame.mix >= 0.5 ? 0 : 1,
    }
    this.notify()
  }
  cycle() {
    this.autopilot = !this.autopilot
    if (!this.playing && this.autopilot) this.play()
    this.next = this.frame.beat + this.set.cycle
    this.notify()
  }
  cross(mix: number) {
    this.fading = this.autopilot = false
    this.queued = undefined
    this.frame.mix = clamp(mix)
    if (!this.playing) this.frame.reset = true
    this.update({ mix: this.frame.mix })
  }
  cut() {
    const side = this.frame.mix >= 0.5 ? 0 : 1
    this.cross(side)
    this.update({ side })
  }
  blackout() {
    this.off = !this.off
    this.dirty = true
    this.notify()
  }
  select(side: Side) {
    this.update({ side })
  }
  get current() {
    return this.set.deck[this.set.side]
  }
  get library() {
    return [...factory, ...this.set.saved]
  }
  load(scene: Scene, side = this.set.side, cycling = false) {
    if (!cycling) this.autopilot = false
    if (this.frame.media[side]) this.clearMedia(side)
    this.frame.time[side] = scene.phase
    this.frame.angle[side] = 0
    this.edit(scene, side, true)
  }
  edit(changes: Partial<Scene>, side = this.set.side, reset = false) {
    const deck: [Scene, Scene] = [...this.set.deck]
    deck[side] = { ...deck[side], ...changes }
    if ((reset || !this.playing) && (this.frame.mix === side || (this.frame.mix > 0 && this.frame.mix < 1)))
      this.frame.reset = true
    this.update({ deck })
  }
  param(key: Param, value: number, side = this.set.side) {
    this.edit({ [key]: adjust(key, value) }, side)
  }
  reset() {
    this.load(this.library.find((s) => s.id === this.current.id) ?? factory[0])
  }
  random() {
    this.load(shuffleScene(this.current))
  }
  favorite(id: string) {
    const fav = this.set.favorites
    this.update({ favorites: fav.includes(id) ? fav.filter((i) => i !== id) : [...fav, id] })
  }
  save(name: string) {
    const s = this.set.side
    if (this.frame.media[s]) {
      this.open('media')
      this.notice('Remove the media before saving a flame.')
      return
    }
    if (this.set.saved.length >= 200) {
      this.notice('Set full. Remove a saved scene first.')
      return
    }
    if (this.renderer) this.renderer.render(this.frame, performance.now() + 101)
    const scene: Scene = {
      ...this.current,
      name,
      id: 'custom-' + Date.now().toString(36),
      phase: this.frame.time[s],
      angle: Math.round(((((this.current.angle + this.frame.angle[s]) % 360) + 540) % 360) - 180),
      thumb: this.cues[s].toDataURL('image/webp', 0.92),
    }
    const deck: [Scene, Scene] = [...this.set.deck]
    deck[s] = scene
    this.frame.angle[s] = 0
    this.update({ saved: [scene, ...this.set.saved], deck })
    this.open(null)
    this.notice('Saved “' + name + '” to this set')
  }
  remove(id: string) {
    this.update({
      saved: this.set.saved.filter((s) => s.id !== id),
      favorites: this.set.favorites.filter((i) => i !== id),
    })
  }
  export() {
    const data = JSON.stringify({ ...this.set, mix: this.frame.mix }, null, 2)
    download(new Blob([data], { type: 'application/json' }), this.set.name + '.fractal.json')
  }
  async import(file: File) {
    try {
      if (file.size > 12000000) throw Error()
      const next = parseSession(await file.text())
      if (this.recording) next.height = this.set.height
      this.renderer?.resize(next.height)
      for (const i of sides) this.clearMedia(i)
      this.frame = freshFrame(next.deck)
      this.frame.immersive = this.immersive
      this.frame.mix = next.mix
      this.queued = undefined
      this.gesture = new Gesture()
      this.fading = this.autopilot = this.off = false
      this.update(next)
      this.open(null)
      this.notice('Opened “' + next.name + '”')
    } catch {
      this.notice('Could not load this file. Choose a Fractal Machine set.')
    }
  }
  field(x: number, y: number, strength: number, twist = 1.72) {
    this.gesture.point(x, y, strength, twist)
    this.dirty = true
  }
  private playNote = (x: number, y: number) => this.audio.strike(x, y)
  echo() {
    this.gesture.toggle()
    if (this.gesture.state === 'armed' && !this.playing) this.play()
    this.notify()
  }
  resize(height: number) {
    if (this.recording) return
    this.renderer?.resize(height)
    this.frame.reset = true
    this.update({ height })
  }
  still() {
    if (!this.canvas || !this.renderer) return
    this.frame.master = this.off ? 0 : 1
    this.renderer.render(this.frame, performance.now())
    this.canvas.toBlob((blob) => {
      if (blob) download(blob, 'Fractal-' + stamp() + '.png')
    })
  }
  fullscreen() {
    if (document.fullscreenElement) {
      void document.exitFullscreen()
      return
    }
    if (!this.canvas?.requestFullscreen) {
      this.output()
      return
    }
    this.canvas.requestFullscreen().catch(() => this.notice('Full screen was blocked. Try Output.'))
  }
  output() {
    if (this.project && !this.project.closed) {
      this.project.focus()
      return
    }
    if (!this.canvas?.captureStream) {
      this.notice('Output windows are unavailable in this browser.')
      return
    }
    const win = window.open('', '_blank', 'popup,width=1120,height=630')
    if (!win) {
      this.notice('Allow pop-ups to open the projector window.')
      return
    }
    const doc = win.document
    doc.title = 'Fractal Machine • Output'
    doc.body.style.cssText = 'margin:0;background:black;overflow:hidden'
    const video = doc.createElement('video')
    video.style.cssText = 'display:block;width:100vw;height:100vh;object-fit:contain;cursor:none'
    video.autoplay = video.muted = video.playsInline = true
    this.stream = this.canvas.captureStream(60)
    video.srcObject = this.stream
    video.ondblclick = () => {
      if (doc.fullscreenElement) void doc.exitFullscreen()
      else void video.requestFullscreen()
    }
    doc.body.append(video)
    this.project = win
    this.projection = this.dirty = true
    this.open(null)
    this.notice('Double-click the output window for full screen')
  }
  closeOutput() {
    this.project?.close()
    this.stream?.getTracks().forEach((t) => t.stop())
    this.project = undefined
    this.projection = false
    this.notify()
  }
  record() {
    if (this.recording) {
      this.recorder?.stop()
      return
    }
    if (!window.MediaRecorder || !this.canvas?.captureStream) {
      this.notice('Video recording is unavailable in this browser.')
      return
    }
    const stream = this.canvas.captureStream(60)
    const track = this.audio.recorder?.stream.getAudioTracks()[0]
    if (this.recordSound && track) stream.addTrack(track.clone())
    const release = () => {
      stream.getTracks().forEach((t) => t.stop())
      this.recording = false
      this.notify()
    }
    try {
      const mimeType = ['video/webm;codecs=vp9', 'video/webm', 'video/mp4'].find((m) =>
        MediaRecorder.isTypeSupported(m),
      )
      const recorder = (this.recorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: this.set.height > 1080 ? 35000000 : 14000000,
      }))
      const parts: Blob[] = []
      recorder.ondataavailable = (e) => {
        if (e.data.size) parts.push(e.data)
      }
      recorder.onstop = () => {
        release()
        if (parts.length)
          download(
            new Blob(parts, { type: recorder.mimeType }),
            'Fractal-' + stamp() + (recorder.mimeType.includes('mp4') ? '.mp4' : '.webm'),
          )
        else this.notice('No frames recorded. Try a longer take.')
      }
      recorder.onerror = () => this.notice('Recording interrupted. Try a lower resolution.')
      recorder.start(1000)
      this.recordStart = performance.now()
      this.recording = this.dirty = true
      this.notify()
    } catch {
      release()
      this.notice('Could not start video recording. Try a lower resolution.')
    }
  }
  async listen(source: 'mic' | 'tab' | 'score' | File) {
    this.busy = true
    this.notify()
    try {
      await this.audio.start(source, () => this.silence())
      if (this.audio.name) {
        if (source === 'score') {
          this.frame.beat = Math.ceil(this.frame.beat)
          this.update({ bpm: 120 })
        }
        if (!this.playing) this.play()
        this.open(null)
        if (source !== 'score') this.notice('Listening to ' + this.audio.name)
      }
    } catch (e) {
      this.audio.stop()
      this.notice(
        e instanceof DOMException
          ? 'Audio unavailable. Check input permissions and try again.'
          : (e as Error).message,
      )
    } finally {
      this.busy = false
      this.notify()
    }
  }
  silence() {
    this.audio.stop()
    this.frame.bass = this.frame.treble = 0
    this.notify()
  }
  async connect() {
    if (!navigator.requestMIDIAccess) {
      this.notice('MIDI needs a compatible browser and HTTPS or localhost.')
      return
    }
    try {
      const access = (this.midi = await navigator.requestMIDIAccess())
      const refresh = () => {
        this.devices = []
        access.inputs.forEach((i) => {
          this.devices.push(i.name || 'MIDI controller')
          i.onmidimessage = (e) => {
            if (!e.data) return
            const [status, cc, v] = e.data
            if ((status & 240) !== 176) return
            const id = (status & 15) + ':' + cc
            if (this.learn && this.target) {
              const entries = Object.entries(this.set.mappings).filter(([, val]) => val !== this.target)
              this.update({ mappings: { ...Object.fromEntries(entries), [id]: this.target } })
              this.notice('Mapped CC ' + cc + ' to ' + this.target.split('.').at(-1))
              this.target = ''
              this.notify()
            } else if (!this.learn) {
              const key = this.set.mappings[id]
              if (key === 'mix') this.cross(v / 127)
              else if (key) {
                const param = key.slice(2) as Param
                const [, lo, hi] = parameters[param]
                this.param(param, lo + (v / 127) * (hi - lo), Number(key[0]) as Side)
              }
            }
          }
        })
        this.notify()
      }
      access.onstatechange = refresh
      refresh()
    } catch {
      this.notice('MIDI access was not granted.')
    }
  }
}
