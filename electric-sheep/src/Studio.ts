import { settled, track, trackFullscreen } from './analytics'
import { Evolution, evolutionPool } from './direction/Evolution'
import { Gesture } from './Gesture'
import { openMedia } from './engine/LocalMedia'
import { Renderer, freshFrame } from './engine/Renderer'
import { ShowRunner } from './ShowRunner'
import { type MasterEffect } from './show'
import { AudioInput, type Source } from './AudioInput'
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
  | 'evolution'
  | 'arrangement'
  | 'media'
  | 'settings'
  | 'audio'
  | 'save'
  | 'set'
  | 'palette'
  | 'midi'
  | 'shortcuts'
  | 'output'
  | null
const audioTypes = { mic: 'microphone', tab: 'tab', score: 'helix' } as const
const stamp = () => new Date().toISOString().slice(0, 19).replaceAll(':', '-')
const other = (n: number): Side => (n === 0 ? 1 : 0)

// UI notifications are discrete: the clock, render data, fader animation
// and meters do not run through React on each animation frame.
export class Studio {
  set = restore()
  frame = freshFrame(this.set.deck)
  audio = new AudioInput()
  show = new ShowRunner(this)
  dock: 'scenes' | 'score' | 'fx' = 'scenes'
  phoneDecks = true
  switchDock(mode: Studio['dock']) {
    this.phoneDecks = false
    this.dock = mode
    this.notify()
  }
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
  evolving = true
  private evolutionTrigger: 'default' | 'manual' = 'default'
  generation = 0
  // A screensaver session can run for days. Keep the user's last mix on disk
  // until they take control, even when they change settings or save a flame.
  private openingMix: Pick<Session, 'deck' | 'mix' | 'side'> | undefined = {
    deck: this.set.deck,
    mix: this.set.mix,
    side: this.set.side,
  }
  private growth = new Evolution()
  private animated = false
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
    if (file.type.startsWith('audio/') || /\.(mp3|wav|flac|aiff|ogg|m4a|aac|opus)$/i.test(file.name))
      return this.listen(file)
    if (file.name.endsWith('.json')) return this.import(file)
    this.show.manual()
    this.autopilot = false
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
      track('vj_media', { media_type: source.element instanceof HTMLVideoElement ? 'video' : 'image' })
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
    if (this.controller) {
      this.closeController()
      return
    }
    this.immersive = !this.immersive
    track(this.immersive ? 'studio_close' : 'studio_open')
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
  direct(scene: Scene, beats: number) {
    this.load(scene, other(this.dominant), true)
    this.autoFade(true, beats)
  }
  perform(scene: Scene) {
    this.show.manual()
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
  controller?: Window
  private wasArt = false
  private driver = window as Window
  private preview?: (now: number) => void
  // A background output can be throttled even while reporting "visible".
  // Prefer the controller's refresh clock and retain the opener's time
  // origin so changing displays cannot reset the transport.
  private schedule = () => {
    const control = this.controller
    const screen = this.project
    if (control && !control.closed && !control.document.hidden) this.driver = control
    else if (
      screen &&
      !screen.closed &&
      !screen.document.hidden &&
      (document.hidden || screen.document.hasFocus())
    )
      this.driver = screen
    else this.driver = window
    this.anim = this.driver.requestAnimationFrame(() => this.tick(performance.now()))
  }
  private resumeFrames = () => {
    this.driver.cancelAnimationFrame(this.anim)
    if (this.renderer) this.schedule()
  }
  mirror(master: HTMLCanvasElement, cues: HTMLCanvasElement[]) {
    const surfaces = [master, ...cues].map((canvas, i) => {
      canvas.width = i ? 224 : 960
      canvas.height = i ? 126 : 540
      return canvas.getContext('2d', { alpha: false })!
    })
    let prev = -100
    this.preview = (now) => {
      if (now - prev < 31 || !this.controller || this.controller.closed || this.controller.document.hidden)
        return
      prev = now
      surfaces.forEach((ctx, i) => {
        const src = i ? this.cues[i - 1] : this.canvas
        if (src && src.width) ctx.drawImage(src, 0, 0, ctx.canvas.width, ctx.canvas.height)
      })
    }
    this.dirty = true
    return () => {
      this.preview = undefined
    }
  }
  openController() {
    if (this.controller && !this.controller.closed) {
      this.controller.focus()
      return
    }
    const win = window.open('', '_blank')
    if (!win) {
      this.notice('Allow pop-ups to open a controller tab.')
      return
    }
    const doc = win.document
    doc.title = 'Fractal Machine • Controller'
    const base = doc.createElement('base')
    base.href = document.baseURI
    doc.head.append(base)
    document.head
      .querySelectorAll('style,link[rel="stylesheet"],link[rel="icon"],meta[name="viewport"]')
      .forEach((el) => doc.head.append(el.cloneNode(true)))
    doc.body.style.background = '#101012'
    this.controller = win
    track('controller_open')
    this.wasArt = this.immersive
    this.frame.immersive = this.immersive = false
    this.frame.reset = !this.playing
    this.hidden = false
    this.dirty = true
    this.open(null)
    win.addEventListener(
      'pagehide',
      () => {
        if (this.controller === win) this.closeController(false)
      },
      { once: true },
    )
    doc.addEventListener('visibilitychange', this.resumeFrames)
    this.resumeFrames()
  }
  closeController(close = true) {
    const win = this.controller
    if (!win) return
    this.controller = undefined
    track('controller_close')
    this.learn = false
    this.panel = null
    this.frame.immersive = this.immersive = this.wasArt
    this.field(0, 0, 0)
    this.show.clearKeys()
    this.resumeFrames()
    if (close && !win.closed) win.close()
  }
  private leave = () => {
    this.persist()
    this.controller?.close()
    this.project?.close()
  }
  private last = 0
  private start = 0
  private frames = 0
  private dirty = true
  gesture = new Gesture()
  private taps: number[] = []
  private fade = { start: 0, from: 0, to: 1, beats: 8 }
  private next = 0
  constructor() {
    // Guide links can start on a named filament. Bare or unknown values
    // retain the original Filigree opening. openingMix protects saved decks.
    const filament = new URLSearchParams(location.search).get('filaments')
    if (filament !== null) {
      const pool = evolutionPool(factory, [], 'filaments')
      const start = Math.max(0, pool.findIndex((scene) => scene.id === filament))
      this.set = {
        ...this.set,
        deck: [pool[start], pool[(start + 1) % pool.length]],
        side: 0,
        mix: 0,
        show: { ...this.set.show, collection: 'filaments' },
      }
      this.frame = freshFrame(this.set.deck)
    }
    this.frame.mix = this.set.mix
    this.show.plan()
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
    if (!change.show && change.bpm !== undefined && this.show.config.sync && this.audio.name && !this.busy)
      change.show = { ...this.show.config, sync: false }
    this.set = { ...this.set, ...change }
    this.frame.deck = this.set.deck
    if (change.deck)
      for (const i of sides)
        this.frame.pose[i] = this.frame.media[i] ? change.deck[i] : this.growth.pose(change.deck[i], i)
    if (change.saved || change.favorites) this.show.plan()
    this.dirty = true
    this.notify()
    if (this.openingMix && Object.keys(change).every((k) => k === 'deck' || k === 'side' || k === 'mix'))
      return
    clearTimeout(this.timer)
    this.saved = false
    this.timer = window.setTimeout(this.persist, 350)
  }
  private persist = () => {
    if (this.saved) return
    try {
      localStorage.setItem(storageKey, JSON.stringify({ ...this.set, ...this.openingMix }))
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
        this.schedule()
      } catch (e) {
        this.error = e instanceof Error ? e.message : String(e)
        this.notify()
      }
    }
    const lost = (e: Event) => {
      e.preventDefault()
      this.driver.cancelAnimationFrame(this.anim)
      this.renderer = undefined
      this.error = 'Graphics context lost. Waiting for the GPU to reconnect…'
      this.notify()
    }
    canvas.addEventListener('webglcontextlost', lost)
    canvas.addEventListener('webglcontextrestored', init)
    window.addEventListener('pagehide', this.leave)
    document.addEventListener('visibilitychange', this.resumeFrames)
    init()
    return () => {
      this.persist()
      this.driver.cancelAnimationFrame(this.anim)
      clearTimeout(this.timer)
      clearTimeout(this.notification)
      window.removeEventListener('pagehide', this.leave)
      document.removeEventListener('visibilitychange', this.resumeFrames)
      canvas.removeEventListener('webglcontextlost', lost)
      canvas.removeEventListener('webglcontextrestored', init)
      if (this.recording) this.recorder?.stop()
      this.audio.stop()
      for (const i of sides) this.clearMedia(i)
      this.renderer?.dispose()
      this.renderer = undefined
      this.closeOutput()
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
    if (this.controller?.closed) {
      this.closeController(false)
      return
    }
    this.show.advance(dt, now)
    const settings = this.show.config
    const songMotion = Boolean(this.audio.name && settings.auto && !this.autopilot)
    const amount = settings.variation * (this.evolving ? 1 : songMotion ? 0.49 : 0)
    if (this.playing) {
      this.growth.advance(dt, this.show.syncTempo || this.set.bpm, amount, settings.period,
        this.evolving || songMotion ? settings.camera : 0,
        this.audio.name ? this.audio.music.signal : undefined, settings.depth)
      if (this.evolving && !this.fading && !f.media.some(Boolean)) {
        this.generation++
        if (this.generation === 1)
          track('evolve_start', { trigger: this.evolutionTrigger, collection: settings.collection })
        if (f.mix === 0 || f.mix === 1) {
          const pool = evolutionPool(this.library, this.set.favorites, settings.collection)
          const branch = this.growth.breed(this.live, pool, settings.variation, settings.mutation)
          this.load(branch, other(this.dominant), true)
        }
        this.autoFade(true, this.growth.duration(settings.period))
      }
    }
    this.animated = false
    for (const side of sides) {
      f.pose[side] = f.media[side] ? f.deck[side] : this.growth.pose(f.deck[side], side)
      if (f.pose[side] !== f.deck[side]) this.animated = true
    }
    if (this.playing) {
      this.elapsed += dt
      for (const i of sides) {
        const scene = f.pose[i]
        f.time[i] += dt * scene.speed * 0.76 * f.mod.speed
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
    if (prior !== this.gesture.state) {
      if (this.gesture.state === 'loop') track('vj_gesture', { loop_state: 'loop' })
      this.notify()
    }
    if (this.playing || this.dirty || this.recording) {
      f.dt = dt
      f.master = this.off ? 0 : 1
      f.mode = this.evolving ? 0 : this.set.mode
      if (this.playing && !f.reset) this.renderer?.measure(realDt)
      this.renderer?.render(f, now)
      this.preview?.(now)
      this.frames++
      f.reset = this.dirty = false
    }
    if (now - this.start >= 800) {
      this.fps = Math.round((this.frames * 1000) / (now - this.start))
      this.start = now
      this.frames = 0
    }
    this.meters.forEach((fn) => fn())
    this.schedule()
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
    this.audio.playback(this.playing)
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
    this.audio.rewind()
    this.show.changed()
    this.fading = false
    this.queued = undefined
    this.redraw()
  }
  tap() {
    if (this.audio.name) this.show.configure({ sync: false })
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
  autoFade(cycling = false, beats = this.set.beats) {
    if (!cycling) this.show.manual()
    if (this.fading) {
      this.cross(this.frame.mix, false)
      return
    }
    if (!this.playing) this.play()
    if (!cycling) {
      this.autopilot = false
      track('vj_mix', { transition_type: 'fade' })
    }
    this.fading = true
    this.fade = {
      beats,
      from: this.frame.mix,
      start: this.frame.beat,
      to: this.frame.mix >= 0.5 ? 0 : 1,
    }
    this.notify()
  }
  evolve() {
    if (this.evolving) {
      this.stopEvolution('manual')
      return
    }
    this.autopilot = false
    this.evolving = true
    this.evolutionTrigger = 'manual'
    this.generation = 0
    this.queued = undefined
    this.show.unschedule()
    if (!this.playing) this.play()
    if (this.frame.media.some(Boolean)) this.notice('Remove local visuals for full flame evolution')
    this.notify()
  }
  stopEvolution(trigger: 'manual' | 'takeover' = 'takeover') {
    if (!this.evolving) return
    track('evolve_stop', { trigger })
    this.evolving = false
    this.openingMix = undefined
    // Honor an incoming manual cue promptly without jumping the fader.
    if (this.fading) {
      const fraction = clamp((this.frame.beat - this.fade.start) / this.fade.beats)
      this.fade.beats = Math.min(2, this.fade.beats)
      this.fade.start = this.frame.beat - fraction * this.fade.beats
    }
    this.notify()
  }
  cycle() {
    this.show.manual()
    this.autopilot = !this.autopilot
    track('vj_drift', { enabled: this.autopilot })
    if (!this.playing && this.autopilot) this.play()
    this.next = this.frame.beat + this.set.cycle
    this.notify()
  }
  cross(mix: number, manual = true) {
    if (manual && mix !== this.frame.mix)
      settled('crossfader', () => track('vj_mix', { transition_type: 'crossfader' }))
    this.show.manual()
    this.fading = this.autopilot = false
    this.queued = undefined
    this.frame.mix = clamp(mix)
    if (!this.playing) this.frame.reset = true
    this.update({ mix: this.frame.mix })
  }
  cut() {
    const side = this.frame.mix >= 0.5 ? 0 : 1
    this.cross(side, false)
    track('vj_mix', { transition_type: 'cut' })
    this.update({ side })
  }
  blackout() {
    this.off = !this.off
    track('vj_blackout', { enabled: this.off })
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
    if (!cycling) {
      this.autopilot = false
      this.show.manual()
    }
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
    track('randomize')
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
      ...this.frame.pose[s],
      name,
      id: 'custom-' + Date.now().toString(36),
      phase: this.frame.time[s],
      angle: Math.round(((((this.current.angle + this.frame.angle[s]) % 360) + 540) % 360) - 180),
      thumb: this.cues[s].toDataURL('image/webp', 0.92),
    }
    track('scene_save')
    if (this.animated) {
      this.update({ saved: [scene, ...this.set.saved] })
      this.open(null)
      this.notice('Captured “' + name + '” without interrupting the show')
      return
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
    track('set_export')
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
      this.openingMix = undefined
      if (this.evolving) track('evolve_stop', { trigger: 'import' })
      this.fading = this.autopilot = this.evolving = this.off = false
      this.growth = new Evolution()
      this.update(next)
      this.show.changed()
      this.open(null)
      track('set_import')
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
    track('vj_gesture', { loop_state: this.gesture.state === 'armed' ? 'armed' : 'off' })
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
      if (!blob) return
      download(blob, 'Fractal-' + stamp() + '.png')
      track('export_image')
    })
  }
  cleanView() {
    if (this.controller) return
    if (!this.immersive) this.changeMode()
    this.hidden = !this.hidden
    track('clean_view', { enabled: this.hidden })
    this.notify()
    if (this.hidden) this.notice('Double-tap the flame to show controls')
  }
  fullscreen() {
    if (document.fullscreenElement) {
      void document.exitFullscreen()
      return
    }
    if (!document.fullscreenEnabled || !this.canvas?.requestFullscreen) {
      if (this.controller) this.notice('The output tab is already clean')
      else this.cleanView()
      return
    }
    this.canvas
      .requestFullscreen()
      .then(() => trackFullscreen(document, 'stage'))
      .catch(() =>
        this.controller ? this.notice('Double-click the output to expand it') : this.cleanView(),
      )
  }
  output() {
    if (this.project && !this.project.closed) {
      this.open(null)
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
      else void video.requestFullscreen().then(() => trackFullscreen(doc, 'projector'))
    }
    doc.body.append(video)
    this.project = win
    track('projector_open')
    doc.addEventListener('visibilitychange', this.resumeFrames)
    win.addEventListener(
      'pagehide',
      () => {
        if (this.project === win) {
          this.project = undefined
          this.closeOutput()
          this.resumeFrames()
        }
      },
      { once: true },
    )
    this.resumeFrames()
    this.projection = this.dirty = true
    this.open(null)
    this.notice('Double-click the output window for full screen')
  }
  closeOutput() {
    const win = this.project
    this.project = undefined
    if (win === this.driver && !win.closed) this.resumeFrames()
    win?.close()
    this.stream?.getTracks().forEach((t) => t.stop())
    if (this.projection) track('projector_close')
    this.projection = false
    this.notify()
  }
  record() {
    if (this.recording) {
      this.recorder?.stop()
      return
    }
    if (!window.MediaRecorder || !this.canvas?.captureStream) {
      track('recording_error', { stage: 'unsupported' })
      this.notice('Video recording is unavailable in this browser.')
      return
    }
    const stream = this.canvas.captureStream(60)
    const soundTrack = this.audio.recorder?.stream.getAudioTracks()[0]
    if (this.recordSound && soundTrack) stream.addTrack(soundTrack.clone())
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
      const settings = { height_px: this.set.height, with_audio: stream.getAudioTracks().length > 0 }
      const parts: Blob[] = []
      recorder.ondataavailable = (e) => {
        if (e.data.size) parts.push(e.data)
      }
      recorder.onstop = () => {
        const duration = Math.round((performance.now() - this.recordStart) / 1000)
        track('recording_stop', { ...settings, duration_seconds: duration, has_output: parts.length > 0 })
        release()
        if (parts.length)
          download(
            new Blob(parts, { type: recorder.mimeType }),
            'Fractal-' + stamp() + (recorder.mimeType.includes('mp4') ? '.mp4' : '.webm'),
          )
        else this.notice('No frames recorded. Try a longer take.')
      }
      recorder.onerror = () => {
        track('recording_error', { stage: 'capture' })
        this.notice('Recording interrupted. Try a lower resolution.')
      }
      recorder.start(1000)
      this.recordStart = performance.now()
      track('recording_start', settings)
      this.recording = this.dirty = true
      this.notify()
    } catch {
      release()
      track('recording_error', { stage: 'start' })
      this.notice('Could not start video recording. Try a lower resolution.')
    }
  }
  async listen(source: Source) {
    if (this.busy) return
    if (this.recording && this.recordSound) {
      this.notice('Finish the take before switching its audio source.')
      return
    }
    this.show.cancelTransition()
    this.autopilot = false
    this.busy = true
    this.notify()
    try {
      await this.audio.start(source, () => this.silence(true), this.show.changed)
      this.show.changed()
      this.dock = 'score'
      this.phoneDecks = false
      if (this.audio.name) {
        if (typeof source === 'number')
          track('audio_source', { source_type: 'procedural', synth_index: source })
        else
          track('audio_source', {
            source_type: typeof source === 'object' ? 'local_file' : audioTypes[source],
          })
        if (source === 'score') {
          this.frame.beat = Math.ceil(this.frame.beat)
          this.update({ bpm: 120 })
        }
        if (!this.playing) this.play()
        this.open(null)
        if (typeof source === 'object') this.notice('Playing ' + this.audio.name + ' · Analyzing locally')
      }
    } catch (e) {
      this.audio.stop()
      this.show.changed()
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
  silence(ended = false) {
    if (!ended && this.recording && this.recordSound) {
      this.notice('Finish the take before disconnecting its audio.')
      return
    }
    this.show.cancelTransition()
    if (this.audio.name) track('audio_stop', { reason: ended ? 'ended' : 'manual' })
    this.audio.stop()
    this.show.changed()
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
              track('vj_midi_map')
              this.notice('Mapped CC ' + cc + ' to ' + this.target.split('.').at(-1))
              this.target = ''
              this.notify()
            } else if (!this.learn) {
              const key = this.set.mappings[id]
              if (key === 'mix') this.cross(v / 127)
              else if (key?.startsWith('fx.')) this.show.setEffect(key.slice(3) as MasterEffect, v / 127)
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
      track('vj_midi_connect')
      access.onstatechange = refresh
      refresh()
    } catch {
      this.notice('MIDI access was not granted.')
    }
  }
}
