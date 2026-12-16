import type { LocalMedia } from './LocalMedia'
import { active, dry, Post, type MasterFX } from './Post'
import { chooseDensity, program, target } from './gl'
import pointsVert from './points.vert?raw'
import pointsFrag from './points.frag?raw'
import full from './full.vert?raw'
import develop from './develop.frag?raw'
import mix from './mix.frag?raw'
import dustV from './dust.vert?raw'
import dustF from './dust.frag?raw'
import decay from './decay.frag?raw'
import { ramps, sides, clamp, firstFiber, type Scene } from '../scenes'

type GL = WebGL2RenderingContext
export type Frame = {
  fx: MasterFX
  mod: { speed: number; warp: number; hue: number; depth: number }
  immersive: boolean
  media: (LocalMedia | undefined)[]
  pose: [Scene, Scene]
  deck: [Scene, Scene]
  time: number[]
  angle: number[]
  beat: number
  bass: number
  treble: number
  lens: Float32Array
  mix: number
  mode: number
  master: number
  dt: number
  reset: boolean
}
const rad = Math.PI / 180
function bank(gl: GL, width: number, height: number) {
  const raw = target(gl, width, height, true)
  const film = target(gl, width, height)
  return {
    raw,
    film,
    width,
    height,
    mass: 0,
    last: -1,
    dispose() {
      raw.dispose()
      film.dispose()
    },
  }
}
type Bank = ReturnType<typeof bank>

export class Renderer {
  private gl: GL
  private post: Post
  private points
  private dust
  private develop
  private decay
  private mix
  private layers: Bank[] = []
  private cue: Bank
  private tick = 0
  private motion = new Float32Array(8)
  private space = new Float32Array(8)
  private view = new Float32Array(8)
  private genes = Array.from({ length: 4 }, () => new Float32Array(8))
  private model = new Int32Array(4)
  private ramp = new Float32Array(15)
  private preview
  private inputs: { texture: WebGLTexture; source?: LocalMedia }[] = []
  private lastPreview = 0
  private exposures = [0, 0]
  private canvas
  private software
  private cost = 1
  private elapsed = 0
  private frames = 0
  private budget = 1
  private touch = navigator.maxTouchPoints > 0 && matchMedia('(pointer:coarse)').matches
  private weight = 1
  private height = 0
  private memory = 0
  constructor(canvas: HTMLCanvasElement, previews: HTMLCanvasElement[] = []) {
    this.canvas = canvas
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
    })
    if (!gl)
      throw Error('Fractal Machine needs WebGL 2. Enable hardware acceleration or try another browser.')
    this.weight = chooseDensity(gl)
    if (this.touch) this.budget = 0.145
    this.gl = gl
    for (let i = 0; i < 2; i++) {
      const texture = gl.createTexture()!
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT)
      this.inputs.push({ texture })
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    this.software =
      ext && /swiftshader|llvmpipe|software/i.test(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL))
    if (this.software) this.budget = 0.055
    this.dust = program(gl, dustV, dustF)
    this.points = program(gl, pointsVert, pointsFrag)
    this.develop = program(gl, full, develop)
    this.decay = program(gl, full, decay)
    this.mix = program(gl, full, mix)
    this.post = new Post(gl)
    this.cue = bank(gl, 192, 108)
    this.preview = previews.map((el) => el.getContext('2d', { alpha: false })!)
  }
  resize(height: number) {
    if (height === this.height) return
    this.height = height
    this.canvas.width = Math.round((height * 16) / 9)
    this.canvas.height = height
    this.allocate()
  }
  private allocate() {
    const scale = this.software || this.budget < 0.062 ? 0.42 : this.budget < 0.29 ? 0.625 : 1
    const h = Math.max(180, Math.round(this.height * scale))
    this.layers.forEach((l) => l.dispose())
    this.layers = [bank(this.gl, Math.round((h * 16) / 9), h)]
    this.post.resize(this.layers[0].width, h)
    this.memory = scale
  }
  // Adapt samples, never the captured video dimensions. Use conservative
  // hysteresis so a single slow frame can't cause a resolution change.
  measure(dt: number) {
    if (dt > 1) return
    this.elapsed += Math.min(0.25, dt)
    this.frames++
    if (this.elapsed < 0.7) return
    const fps = this.frames / this.elapsed
    if (fps < (this.touch ? 28 : 47)) this.budget = Math.max(0.024, this.budget * (fps < 35 ? 0.62 : 0.86))
    else if (fps > (this.touch ? 49 : 56))
      this.budget = Math.min(1, this.budget * (this.touch ? 1.17 : 1.07))
    this.frames = this.elapsed = 0
    if (
      !this.software &&
      ((this.memory === 1 && this.budget < 0.29) ||
        (this.memory === 0.625 && this.budget < 0.062) ||
        (this.memory === 0.42 && this.budget > 0.125) ||
        (this.memory < 1 && this.budget > 0.48))
    )
      this.allocate()
  }
  private uniforms(f: Frame) {
    const gl = this.gl
    const u = this.points()
    for (const i of sides) {
      const s = f.pose[i]
      const kick = f.bass * s.response * 0.01
      const beat = s.pulse * 0.01 * Math.exp(-6 * (f.beat % 1))
      const high = f.treble * s.response * 0.01
      const j = i * 4
      this.motion[j] = f.time[i]
      this.motion[j + 1] = s.warp + f.mod.warp + 0.12 * kick + 0.09 * high + 0.12 * beat
      this.motion[j + 2] = 0.88 * s.zoom * (1 + 0.13 * beat)
      this.motion[j + 3] = (s.angle + f.angle[i]) * rad
      this.space[j] = clamp(s.lift * 0.01 + f.mod.depth)
      this.space[j + 1] = s.yaw * rad
      this.space[j + 2] = s.pitch * rad
      this.space[j + 3] = s.splat
      this.view[j] = s.x
      this.view[j + 1] = s.y
      this.view[j + 2] = s.seed
      this.view[j + 3] = s.lineage
      for (let op = 0; op < 4; op++) {
        for (let k = 0; k < 4; k++) this.genes[op][j + k] = s.formula?.[4 * op + k] ?? 0
      }
      this.model[i * 2] = s.family
      this.model[i * 2 + 1] = s.symmetry
      this.exposures[i] =
        s.exposure * 0.0145 * (1 + kick * 0.47 + high * 0.85 + beat * 0.65) * Math.pow(s.zoom, 0.92)
    }
    gl.uniform1f(u.dose, this.weight)
    gl.uniform4fv(u.motion, this.motion)
    gl.uniform4fv(u.space, this.space)
    gl.uniform4fv(u.view, this.view)
    gl.uniform2iv(u.model, this.model)
    gl.uniform4fv(u.opA, this.genes[0])
    gl.uniform4fv(u.opB, this.genes[1])
    gl.uniform4fv(u.opC, this.genes[2])
    gl.uniform4fv(u.graph, this.genes[3])
    gl.uniform4fv(u.lens, f.lens)
    gl.uniform1f(u.morph, f.mix)
    gl.uniform1ui(u.tick, this.tick)
  }
  private draw(f: Frame, layer: Bank, route: number, count: number) {
    const gl = this.gl
    const { raw, film, width, height } = layer
    const a = f.pose[0],
      b = f.pose[1],
      t = route === 2 ? f.mix : route
    const tails = a.trails + (b.trails - a.trails) * t
    const amount = 0.44 + 0.54 * Math.sqrt(tails * 0.01)
    const opaque = f.media[route]?.amount === 100
    // A morph is continuous across the endpoints. Keep the accumulated
    // samples through handoff, except for actual cuts and fresh layers.
    const handoff =
      (route === 2 || layer.last === 2) && layer.last >= 0 && f.mode === 0 && !f.media[0] && !f.media[1]
    const fade =
      this.weight < 1 || opaque || f.reset || (layer.last !== route && !handoff) || layer === this.cue
        ? 0
        : amount ** (clamp(f.dt, 0.004, 0.1) * 60)
    gl.viewport(0, 0, width, height)
    if (opaque) {
      // With a fully opaque local source, skip both the point pass and
      // regenerating the density mipmaps. Rebuild on the next reveal.
      layer.mass = 0
      layer.last = -1
    } else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, raw.fb)
      gl.enable(gl.BLEND)
      if (fade) {
        const d = this.decay()
        gl.blendFunc(gl.ZERO, gl.SRC_ALPHA)
        gl.uniform1f(d.decay, fade)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
      } else gl.clear(gl.COLOR_BUFFER_BIT)
      layer.mass = layer.mass * fade + count
      layer.last = route
      gl.blendFunc(gl.ONE, gl.ONE)
      const u = this.points()
      gl.uniform2f(u.resolution, width, height)
      gl.uniform1i(u.route, route)
      gl.drawArrays(gl.POINTS, 0, count)
      gl.disable(gl.BLEND)
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, film.fb)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, raw.texture)
    if (!opaque) gl.generateMipmap(gl.TEXTURE_2D)
    const v = this.develop()
    const first = ramps[a.palette],
      second = ramps[b.palette]
    for (let i = 0; i < this.ramp.length; i++) this.ramp[i] = first[i] + (second[i] - first[i]) * t
    gl.uniform1f(v.fibers, (a.family >= firstFiber ? 1 - t : 0) + (b.family >= firstFiber ? t : 0))
    gl.uniform3fv(v.ramp, this.ramp)
    gl.uniform1f(v.glow, (a.glow + (b.glow - a.glow) * t) * 0.01)
    gl.uniform1f(v.exposure, this.exposures[0] + (this.exposures[1] - this.exposures[0]) * t)
    gl.uniform1f(v.norm, (width * height) / (this.weight * Math.max(layer.mass, 1)))
    gl.uniform1f(v.density, clamp(layer.mass / (width * height * 6)))
    gl.uniform1f(
      v.hue,
      (a.hue + (b.hue - a.hue - 360 * Math.round((f.deck[1].hue - f.deck[0].hue) / 360)) * t + f.mod.hue) *
        rad,
    )
    gl.uniform3f(v.folds, route === 1 ? b.fold : a.fold, b.fold, route === 2 ? t : 0)
    gl.uniform1f(v.shift, (a.shift + (b.shift - a.shift) * t) * 0.01)
    gl.uniform1f(v.aspect, width / height)
    const i = route === 1 ? 1 : 0,
      media = f.media[i],
      input = this.inputs[i]
    gl.activeTexture(gl.TEXTURE2)
    gl.bindTexture(gl.TEXTURE_2D, input.texture)
    gl.uniform1i(v.localSource, 2)
    gl.uniform1f(v.amount, media ? media.amount * 0.01 : 0)
    if (media) {
      if (input.source !== media || media.element instanceof HTMLVideoElement) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, media.element)
        input.source = media
      }
      gl.uniform1f(v.localGain, this.exposures[i] / (1.45 * Math.pow(f.pose[i].zoom, 0.92)))
      gl.uniform4f(
        v.localView,
        media.aspect,
        this.motion[4 * i + 2] / 0.88,
        this.motion[4 * i + 3],
        this.motion[4 * i + 1],
      )
      gl.uniform4fv(v.field, f.lens)
      gl.uniform2f(v.offset, f.pose[i].x, f.pose[i].y)
    } else if (input.source) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
      input.source = undefined
    }
    gl.activeTexture(gl.TEXTURE0)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  private composite(
    a: Bank,
    b: Bank,
    width: number,
    height: number,
    mix = 0,
    mode = 0,
    master = 1,
    framebuffer: WebGLFramebuffer | null = null,
  ) {
    const gl = this.gl
    gl.viewport(0, 0, width, height)
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer)
    const m = this.mix()
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, b.film.texture)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, a.film.texture)
    gl.uniform1i(m.rightDeck, 1)
    gl.uniform1f(m.fader, mix)
    gl.uniform1i(m.blendMode, mode)
    gl.uniform1f(m.master, master)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  render(frame: Frame, now: number, fixedSamples?: number) {
    this.tick = (this.tick + 1) % 8
    this.uniforms(frame)
    const layer = this.layers[0]
    const route = frame.mix === 0 ? 0 : frame.mix === 1 ? 1 : 2
    const blend = route === 2 && (frame.mode !== 0 || !!frame.media[0] || !!frame.media[1])
    if (frame.reset) this.layers.forEach((l) => (l.last = -1))
    this.cost = blend ? 1.65 : route === 2 ? 1.4 : 1
    const samples =
      fixedSamples ??
      Math.round((Math.min(2060000, this.height * this.height * 3.24) * this.budget) / this.cost)
    this.draw(frame, layer, blend ? 0 : route, samples)
    if (blend) {
      this.layers[1] ??= bank(this.gl, layer.width, layer.height)
      this.draw(frame, this.layers[1], 1, samples)
    } else if (this.layers[1]) this.layers[1].last = -1
    // Copy cues from a tiny viewport, then overwrite it with the master
    // before the canvas is presented or captured. No CPU pixel readback.
    if (
      this.preview.length &&
      (frame.reset ||
        (now - this.lastPreview > (this.software || this.budget < 0.1 ? 210 : this.touch ? 145 : 85) &&
          !frame.immersive))
    ) {
      this.lastPreview = now
      for (const i of sides) {
        const ctx = this.preview[i]
        const source = blend ? this.layers[i] : route === i ? layer : this.cue
        if (source === this.cue)
          this.draw(
            frame,
            source,
            i,
            this.software || this.budget < 0.1 ? 10000 : this.touch ? 31000 : 65000,
          )
        const { width, height } = ctx.canvas
        this.composite(source, source, width, height)
        ctx.drawImage(this.canvas, 0, this.height - height, width, height, 0, 0, width, height)
      }
    }
    if (frame.master > 0 && active(frame.fx)) {
      if (frame.reset) this.post.reset()
      const source = blend ? this.post.merged() : layer.film
      if (blend)
        this.composite(
          layer,
          this.layers[1],
          layer.width,
          layer.height,
          frame.mix,
          frame.mode,
          1,
          source.fb,
        )
      this.post.draw(source, frame.fx, frame.beat, frame.dt, frame.lens)
    } else {
      this.post.reset()
      this.composite(
        layer,
        blend ? this.layers[1] : layer,
        this.canvas.width,
        this.height,
        blend ? frame.mix : 0,
        frame.mode,
        frame.master,
      )
    }
    if (frame.master > 0) {
      const gl = this.gl,
        u = this.dust()
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE)
      gl.uniform1f(u.pixel, this.height / 830)
      gl.uniform1f(u.aspect, this.canvas.width / this.height)
      gl.uniform1f(u.time, frame.beat * 0.5)
      gl.uniform1f(u.pulse, frame.treble)
      gl.uniform4fv(u.lens, frame.lens)
      gl.drawArrays(gl.POINTS, 0, 5700)
      gl.disable(gl.BLEND)
    }
  }
  dispose() {
    this.layers.forEach((l) => l.dispose())
    this.post.dispose()
    this.cue.dispose()
    this.inputs.forEach((i) => this.gl.deleteTexture(i.texture))
    for (const fn of [this.dust, this.points, this.develop, this.mix, this.decay]) {
      fn()
      this.gl.deleteProgram(this.gl.getParameter(this.gl.CURRENT_PROGRAM))
    }
    this.gl.useProgram(null)
  }
}

export const freshFrame = (deck: [Scene, Scene]): Frame => ({
  fx: dry(),
  mod: { speed: 1, warp: 0, hue: 0, depth: 0 },
  immersive: true,
  media: [],
  deck,
  pose: [...deck],
  time: deck.map((s) => s.phase),
  angle: [0, 0],
  beat: 0,
  bass: 0,
  treble: 0,
  lens: new Float32Array([0, 0, 0, 1.72]),
  mix: 0,
  mode: 0,
  master: 1,
  dt: 1 / 60,
  reset: true,
})
