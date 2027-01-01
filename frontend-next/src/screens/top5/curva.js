// Las hojas que se están pasando, curvadas de verdad: una malla por hoja, con la
// página impresa por cada cara. Se dibujan en un lienzo con la misma perspectiva que
// las caras del libro (motor.js), para que al posarse caigan justo en su sitio.
//
// La hoja no se estira: cada punto está a su distancia del lomo, siguiendo la curva.
// El borde va por delante, que es de donde se tira, y el lomo llega el último.
const COLUMNAS = 30, FILAS = 8
const VERTICES = `#version 300 es
precision highp float;
in vec2 aqui;
uniform mat4 M; uniform vec4 pantalla; uniform vec3 zoom; uniform float lejos;
uniform float f, abre, tope, w, h, sube, sombra;
out vec2 uv; out float luz; out float borde;
const float K = .62;
float giro(float u, float v) {
  float va = f + .05 * (v - .5) * sin(f * 3.14159);
  float x = clamp(va * (1. + K) - K * (1. - u), 0., 1.);
  return min(abre * x * x * (3. - 2. * x), tope);
}
void main() {
  vec2 p = vec2(0.); float paso = aqui.x / 32.;
  for (int i = 0; i < 32; i++) { float a = giro((float(i) + .5) * paso, aqui.y); p += vec2(cos(a), sin(a)) * paso * w; }
  float a = giro(aqui.x, aqui.y);
  vec2 n = vec2(-sin(a), cos(a));
  vec3 q = vec3(p.x + n.x * sube, (aqui.y - .5) * h, p.y + n.y * sube);
  uv = aqui; borde = 0.;
  if (sombra > 0.) {
    // Lo que tapa de luz, sobre la página de debajo: más suave cuanto más alta va.
    float alta = p.y / w;
    q = vec3(clamp(q.x + p.y * .16, p.x < 0. ? -w : 0., p.x < 0. ? 0. : w), clamp(q.y + p.y * .1, -h * .5, h * .5), .1);
    borde = sombra * (1. - .75 * clamp(alta, 0., 1.)) * smoothstep(0., .12, 1. - aqui.x + .02) * smoothstep(0., .03, alta);
  }
  // Una cara mira a la luz y la otra no: la del haz.
  luz = dot(n, normalize(vec2(-.36, .93)));
  vec4 r = M * vec4(q, 1.);
  float e = 1. - r.z / lejos;
  gl_Position = vec4((zoom.x * r.x + zoom.y * e + pantalla.w * e) / pantalla.x, -(zoom.x * r.y + zoom.z * e + pantalla.z * e) / pantalla.y, -r.z / 3000. * e, e);
}`
const COLORES = `#version 300 es
precision highp float;
in vec2 uv; in float luz; in float borde;
uniform sampler2D haz, enves; uniform float sombra;
out vec4 sale;
void main() {
  if (sombra > 0.) { sale = vec4(0., 0., 0., borde); return; }
  bool delante = gl_FrontFacing;
  vec3 c = delante ? texture(haz, uv, -.35).rgb : texture(enves, vec2(1. - uv.x, uv.y), -.35).rgb;
  // Tumbada, justo el color de la página. El papel deja pasar luz: nunca se apaga.
  float l = clamp((delante ? luz : -luz) / .88, 0., 1.);
  float contra = clamp((delante ? -luz : luz), 0., 1.);
  sale = vec4(c * (mix(.8, 1., l) + .06 * contra), 1.);
}`

export function crearCurva() {
  const lienzo = document.createElement('canvas')
  lienzo.className = 'vit-curva'
  const gl = lienzo.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true })
  if (!gl) return null
  const parte = (tipo, texto) => { const s = gl.createShader(tipo); gl.shaderSource(s, texto); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s)); return s }
  const prog = gl.createProgram()
  try {
    gl.attachShader(prog, parte(gl.VERTEX_SHADER, VERTICES)); gl.attachShader(prog, parte(gl.FRAGMENT_SHADER, COLORES))
    gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null
  } catch { return null }
  gl.useProgram(prog)
  const u = {}
  for (const n of ['M', 'pantalla', 'zoom', 'lejos', 'f', 'abre', 'tope', 'w', 'h', 'sube', 'sombra', 'haz', 'enves']) u[n] = gl.getUniformLocation(prog, n)
  const puntos = [], orden = []
  for (let j = 0; j <= FILAS; j++) for (let i = 0; i <= COLUMNAS; i++) puntos.push(i / COLUMNAS, j / FILAS)
  for (let j = 0; j < FILAS; j++) for (let i = 0; i < COLUMNAS; i++) { const a = j * (COLUMNAS + 1) + i, b = a + COLUMNAS + 1; orden.push(a, b, a + 1, a + 1, b, b + 1) }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(puntos), gl.STATIC_DRAW)
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(orden), gl.STATIC_DRAW)
  const sitio = gl.getAttribLocation(prog, 'aqui')
  gl.enableVertexAttribArray(sitio); gl.vertexAttribPointer(sitio, 2, gl.FLOAT, false, 0, 0)
  gl.uniform1i(u.haz, 0); gl.uniform1i(u.enves, 1)
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  const fina = gl.getExtension('EXT_texture_filter_anisotropic')
  let vivo = true, limpio = true, z = null
  lienzo.addEventListener('webglcontextlost', () => { vivo = false })

  return {
    lienzo,
    vale: () => vivo,
    // La textura de una página; `era`, la que tenía.
    textura(de, era) {
      if (!vivo) return null
      const t = era || gl.createTexture()
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, de)
      gl.generateMipmap(gl.TEXTURE_2D)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      if (fina) gl.texParameterf(gl.TEXTURE_2D, fina.TEXTURE_MAX_ANISOTROPY_EXT, 4)
      return t
    },
    // `hojas`: [{ f, haz, enves }], la que va por delante primero. `M`, con el lomo en
    // el origen. Los ángulos, en radianes. `orden`: entre qué caras del libro va.
    dibujar({ M, v, hojas, abre, tope, w, h, centro, medio, lejos, orden }) {
      if (z !== orden) lienzo.style.zIndex = z = orden
      const dpr = Math.min(3, devicePixelRatio || 1), W = Math.round(innerWidth * dpr), H = Math.round(innerHeight * dpr)
      if (lienzo.width !== W || lienzo.height !== H) { lienzo.width = W; lienzo.height = H }
      Object.assign(lienzo.style, { width: `${innerWidth}px`, height: `${innerHeight}px`, left: `${-medio}px`, top: `${-centro}px` })
      gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      gl.uniformMatrix4fv(u.M, false, M.toFloat32Array())
      gl.uniform4f(u.pantalla, innerWidth / 2, innerHeight / 2, centro - innerHeight / 2, medio - innerWidth / 2)
      gl.uniform3f(u.zoom, v.k, v.lx, v.ly)
      for (const [n, x] of [['lejos', lejos], ['abre', abre], ['tope', tope], ['w', w], ['h', h]]) gl.uniform1f(u[n], x)
      const malla = () => gl.drawElements(gl.TRIANGLES, COLUMNAS * FILAS * 6, gl.UNSIGNED_SHORT, 0)
      gl.disable(gl.DEPTH_TEST)
      const primera = hojas[hojas.length - 1]
      gl.uniform1f(u.sube, 0); gl.uniform1f(u.sombra, .2); gl.uniform1f(u.f, primera.f); malla()
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL)
      gl.uniform1f(u.sombra, 0)
      hojas.forEach((x, i) => {
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, x.haz); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, x.enves)
        gl.uniform1f(u.f, x.f); gl.uniform1f(u.sube, (hojas.length - 1 - i) * .4); malla()
      })
      limpio = false
    },
    limpiar() { if (limpio) return; limpio = true; gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT) },
    quitar() { lienzo.remove(); gl.getExtension('WEBGL_lose_context')?.loseContext() },
  }
}
