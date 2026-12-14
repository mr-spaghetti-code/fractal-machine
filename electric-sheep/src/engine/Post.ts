import { program, target } from './gl'
import full from './full.vert?raw'
import pyramid from './pyramid.frag?raw'
import streak from './streak.frag?raw'
import echo from './echo.frag?raw'
import optics from './optics.frag?raw'

type GL = WebGL2RenderingContext
type Buffer = ReturnType<typeof target>

export type MasterFX = {
  bloom: number
  ripple: number
  mirror: number
  echo: number
  prism: number
  flare: number
  flash: number
  horizontal: number
  hit: number
  build: number
  energy: number
}

export const dry = (): MasterFX => ({
  bloom: 0,
  ripple: 0,
  mirror: 0,
  echo: 0,
  prism: 0,
  flare: 0,
  flash: 0,
  horizontal: 0,
  hit: 0,
  build: 0,
  energy: 0,
})

export function active(fx: MasterFX) {
  return Math.max(fx.flash, fx.bloom, fx.ripple, fx.mirror, fx.echo, fx.prism, fx.flare) > 0.0001
}

// Only allocate buffers for the effects being used. The optical kernels
// work at reduced resolution even when the output is running at 4K.
export class Post {
  private gl: GL
  private pyramids: Buffer[] = []
  private streaks: Buffer[] = []
  private memory: Buffer[] = []
  private mix?: Buffer
  private resolve?: Buffer
  private pyramid
  private flare
  private echo
  private final
  private history = -1
  private width = 0
  private height = 0
  constructor(gl: GL) {
    this.gl = gl
    this.pyramid = program(gl, full, pyramid)
    this.flare = program(gl, full, streak)
    this.echo = program(gl, full, echo)
    this.final = program(gl, full, optics)
  }
  resize(width: number, height: number) {
    if (width === this.width && height === this.height) return
    this.release()
    this.width = width
    this.height = height
  }
  // A layered blend needs one merged image before processing. Morphing
  // and the two fader endpoints can reference their existing film texture.
  merged() {
    return (this.mix ??= target(this.gl, this.width, this.height))
  }
  private bind(unit: number, buffer: Buffer) {
    const gl = this.gl
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, buffer.texture)
  }
  private pass(buffer: Buffer) {
    const gl = this.gl
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer.fb)
    gl.viewport(0, 0, buffer.width, buffer.height)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  private lights(source: Buffer, fx: MasterFX) {
    const gl = this.gl
    const width = Math.min(1280, Math.ceil(this.width / 2)),
      height = Math.min(720, Math.ceil(this.height / 2))
    const u = this.pyramid()
    const levels = fx.bloom > 0 ? 5 : 1
    for (let i = 0; i < levels; i++) {
      const from = i === 0 ? source : this.pyramids[i - 1]
      const to = (this.pyramids[i] ??= target(gl, width >> i, height >> i))
      this.bind(0, from)
      gl.uniform2f(u.stepSize, 0.87 / from.width, 0.87 / from.height)
      gl.uniform1i(u.operation, i === 0 ? 0 : 1)
      this.pass(to)
    }
    if (fx.flare > 0) {
      const a = this.flare()
      for (let i = 0; i < 3; i++) {
        const from = i === 0 ? this.pyramids[0] : this.streaks[(i + 1) % 2]
        const to = (this.streaks[i % 2] ??= target(gl, width >> 1, height >> 1))
        this.bind(0, from)
        gl.uniform1i(a.extract, i === 0 ? 1 : 0)
        gl.uniform2f(a.stepSize, (i === 0 ? 1 : i === 1 ? 4 : 15) / to.width, 0)
        this.pass(to)
      }
    }
    if (levels > 1) {
      this.pyramid()
      gl.uniform1i(u.operation, 2)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      for (let i = levels - 1; i > 0; i--) {
        const from = this.pyramids[i]
        this.bind(0, from)
        gl.uniform2f(u.stepSize, 0.68 / from.width, 0.68 / from.height)
        this.pass(this.pyramids[i - 1])
      }
      gl.disable(gl.BLEND)
    }
  }
  reset() {
    this.history = -1
  }
  private trail(source: Buffer, fx: MasterFX, beat: number, dt: number) {
    const gl = this.gl
    const h = Math.min(720, Math.ceil(this.height / 2))
    const slot = this.history === 0 ? 1 : 0
    const to = (this.memory[slot] ??= target(gl, Math.round((h * this.width) / this.height), h))
    const u = this.echo()
    const falloff = this.history < 0 ? 0 : Math.exp(-dt / (0.06 + fx.echo * 1.25))
    this.bind(1, this.memory[this.history] ?? source)
    this.bind(0, source)
    gl.uniform1i(u.previous, 1)
    gl.uniform4f(
      u.transport,
      dt * (0.26 + 0.39 * fx.echo) * Math.sin(0.23 * beat + 0.8),
      Math.exp(-dt * (0.4 + 0.68 * fx.echo + 0.23 * fx.hit)),
      falloff,
      this.width / this.height,
    )
    this.pass(to)
    this.history = slot
  }
  draw(source: Buffer, fx: MasterFX, beat: number, dt: number, field: Float32Array) {
    const gl = this.gl
    if (fx.bloom > 0 || fx.flare > 0) this.lights(source, fx)
    if (fx.echo > 0) this.trail(source, fx, beat, dt)
    else this.reset()
    const u = this.final()
    // In adaptive quality mode, run the expensive optical pass at the
    // renderer's actual resolution, then let the GPU upscale only once.
    const scale = this.height < gl.drawingBufferHeight
    const out = scale ? (this.resolve ??= target(gl, this.width, this.height)) : null
    gl.bindFramebuffer(gl.FRAMEBUFFER, out?.fb ?? null)
    gl.viewport(0, 0, this.width, this.height)
    this.bind(3, this.memory[this.history] ?? source)
    this.bind(2, this.streaks[0] ?? source)
    this.bind(1, this.pyramids[0] ?? source)
    this.bind(0, source)
    gl.uniform1i(u.halo, 1)
    gl.uniform1i(u.streak, 2)
    gl.uniform1i(u.previous, 3)
    gl.uniform3f(u.touch, field[0] * 0.5, field[1] * 0.5, Math.min(1, field[2]))
    gl.uniform3f(u.light, fx.bloom, fx.flare, fx.echo)
    gl.uniform3f(u.lens, fx.ripple, fx.prism, fx.mirror)
    gl.uniform2f(u.accent, fx.flash, fx.horizontal)
    gl.uniform3f(u.score, fx.energy, fx.hit, fx.build)
    gl.uniform1f(u.clock, beat % 1024)
    gl.uniform1f(u.aspect, this.width / this.height)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    if (out) {
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null)
      gl.blitFramebuffer(
        0,
        0,
        this.width,
        this.height,
        0,
        0,
        gl.drawingBufferWidth,
        gl.drawingBufferHeight,
        gl.COLOR_BUFFER_BIT,
        gl.LINEAR,
      )
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null)
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
    }
  }
  private release() {
    this.resolve?.dispose()
    this.resolve = undefined
    this.mix?.dispose()
    this.mix = undefined
    for (const buffers of [this.pyramids, this.streaks, this.memory]) {
      buffers.forEach((b) => b.dispose())
      buffers.length = 0
    }
    this.reset()
  }
  dispose() {
    this.release()
    for (const shader of [this.pyramid, this.flare, this.echo, this.final]) {
      shader()
      this.gl.deleteProgram(this.gl.getParameter(this.gl.CURRENT_PROGRAM))
    }
    this.gl.useProgram(null)
  }
}
