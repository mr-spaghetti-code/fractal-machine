type GL = WebGL2RenderingContext

export function program(gl: GL, vert: string, frag: string) {
  const p = gl.createProgram()!
  for (const [type, src] of [
    [gl.VERTEX_SHADER, vert],
    [gl.FRAGMENT_SHADER, frag],
  ] as const) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, src)
    gl.compileShader(shader)
    gl.attachShader(p, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(p)
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    throw Error(
      [gl.getProgramInfoLog(p), ...gl.getAttachedShaders(p)!.map((s) => gl.getShaderInfoLog(s))].join('\n'),
    )
  }
  const locations: Record<string, WebGLUniformLocation> = {}
  for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
    const name = gl.getActiveUniform(p, i)!.name.replace('[0]', '')
    locations[name] = gl.getUniformLocation(p, name)!
  }
  return () => {
    gl.useProgram(p)
    return locations
  }
}
// A few mobile drivers expose only RGBA half-float render targets.
// Probe with a tiny texture before allocating the full feedback buffers.
const storage = new WeakMap<GL, number>()
export function chooseDensity(gl: GL) {
  const high = gl.getExtension('EXT_color_buffer_float')
  const half = gl.getExtension('EXT_color_buffer_half_float')
  const formats = high ? [gl.RG16F, gl.RGBA16F] : half ? [gl.RGBA16F] : []
  for (const format of formats) {
    storage.set(gl, format)
    try {
      target(gl, 8, 8, true).dispose()
      return 1
    } catch {
      /* try the next supported color attachment */
    }
  }
  storage.set(gl, gl.RGBA8)
  return 1 / 32
}

export function target(gl: GL, width: number, height: number, density = false) {
  const texture = gl.createTexture()!
  const fb = gl.createFramebuffer()!
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texStorage2D(
    gl.TEXTURE_2D,
    density ? 1 + Math.floor(Math.log2(Math.max(width, height))) : 1,
    density ? (storage.get(gl) ?? gl.RG16F) : gl.RGBA8,
    width,
    height,
  )
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, density ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
    gl.deleteTexture(texture)
    gl.deleteFramebuffer(fb)
    throw Error('Unsupported render target')
  }
  return {
    width,
    height,
    texture,
    fb,
    dispose() {
      gl.deleteTexture(texture)
      gl.deleteFramebuffer(fb)
    },
  }
}
