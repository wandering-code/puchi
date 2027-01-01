// Dibuja los marcapáginas, en WebGL. Un solo lienzo para todo: el del libro que se
// gira en 3D y, entre medias, las fotos de los que están quietos.
//
// El libro está hecho con caras de CSS, así que aquí se dibuja también, pero sin
// color: solo para que tape lo que queda entre las hojas o detrás. Por eso el lienzo
// puede ir siempre encima.
import { ordenDeMalla } from '../top5/curva'

const VERTICE = `
attribute vec3 a; attribute vec2 u; uniform mat4 P, M; uniform vec2 corte; varying vec2 v; varying float sobra;
void main() { v = u; sobra = min(a.y - corte.x, corte.y - a.y); gl_Position = P * M * vec4(a, 1.); }`
// La luz, de arriba a la izquierda y un poco de frente, y quieta aunque el libro gire.
const COLOR = `
precision highp float; varying vec2 v; varying float sobra; uniform sampler2D color, relieve; uniform mat3 G;
void main() {
  if (sobra < 0.) discard;
  vec3 n = normalize(G * (texture2D(relieve, v).xyz * 2. - 1.)), c = texture2D(color, v).rgb; c *= c;
  float d = max(0., (dot(n, normalize(vec3(-.45, -.7, .62))) + .3) / 1.3);
  float brillo = pow(1. - abs(n.z), 3.) * .05;
  gl_FragColor = vec4(sqrt(c * (.5 + 1.25 * d) * vec3(1.05, .99, .93) + brillo * c), 1.);
}`
const VERTICE_LISO = `attribute vec3 a; uniform mat4 P, M; varying vec2 v; void main() { v = a.xy * 2.; gl_Position = P * M * vec4(a, 1.); }`
const SOMBRA = `precision mediump float; varying vec2 v; uniform float f; void main() { float k = max(0., 1. - length(v)); gl_FragColor = vec4(0., 0., 0., k * k * (3. - 2. * k) * f); }`
// Un cubo de lado 1, y su cara de delante para la sombra.
const CUBO = [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1], [-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1]].flat().map(n => n / 2)
const LADOS = [0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6, 0, 3, 7, 0, 7, 4, 1, 5, 6, 1, 6, 2, 3, 2, 6, 3, 6, 7, 0, 4, 5, 0, 5, 1]

const modelos = new Map()
function imagen(url) {
  return new Promise((si, no) => { const i = new Image(); i.onload = () => (i.decode ? i.decode().then(() => si(i), () => si(i)) : si(i)); i.onerror = no; i.src = url })
}
// Se trae una vez. Devuelve lo cargado, o null mientras llega.
export function traer(marca) {
  let m = modelos.get(marca.id)
  if (!m) {
    const { malla, color, relieve } = marca.archivos
    m = { listo: null }
    m.promesa = Promise.all([fetch(malla).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer() }), imagen(color), imagen(relieve)])
      .then(([datos, c, r]) => (m.listo = { datos, color: c, relieve: r }))
      .catch(() => { modelos.delete(marca.id); return null })
    modelos.set(marca.id, m)
  }
  return m
}

let pintor
export function elPintor() {
  if (pintor === undefined) { try { pintor = crear() } catch { pintor = null } }
  return pintor
}

function crear() {
  const lienzo = document.createElement('canvas')
  const gl = lienzo.getContext('webgl', { alpha: true, antialias: true, depth: true, premultipliedAlpha: true })
  if (!gl) return null
  let pinta, liso, cubo, lados, subidos, hoja, ordenHoja
  const programa = (v, f) => {
    const p = gl.createProgram()
    for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); gl.attachShader(p, x) }
    gl.bindAttribLocation(p, 0, 'a'); gl.bindAttribLocation(p, 1, 'u')
    gl.linkProgram(p)
    return { p, u: n => gl.getUniformLocation(p, n) }
  }
  const montar = () => {
    subidos = new Map()
    pinta = programa(VERTICE, COLOR); liso = programa(VERTICE_LISO, SOMBRA)
    for (const x of [pinta, liso]) { x.P = x.u('P'); x.M = x.u('M') }
    pinta.G = pinta.u('G'); pinta.corte = pinta.u('corte'); pinta.color = pinta.u('color'); pinta.relieve = pinta.u('relieve'); liso.f = liso.u('f')
    cubo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, cubo); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(CUBO), gl.STATIC_DRAW)
    lados = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, lados); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint8Array(LADOS), gl.STATIC_DRAW)
    hoja = ordenHoja = null
    gl.enable(gl.DEPTH_TEST); gl.enableVertexAttribArray(0)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  }
  montar()
  // El iPhone se lleva el lienzo cuando la app pasa un rato detrás.
  lienzo.addEventListener('webglcontextlost', ev => ev.preventDefault())
  lienzo.addEventListener('webglcontextrestored', () => { montar(); ultimo?.() })

  const textura = img => {
    const t = gl.createTexture(), fino = gl.getExtension('EXT_texture_filter_anisotropic')
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    if (fino) gl.texParameterf(gl.TEXTURE_2D, fino.TEXTURE_MAX_ANISOTROPY_EXT, 4)
    return t
  }
  const subir = marca => {
    let s = subidos.get(marca.id)
    const listo = modelos.get(marca.id)?.listo
    if (s || !listo) return s
    const n = marca.info.vertices, vertices = gl.createBuffer(), caras = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, vertices); gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(listo.datos, 0, n * 12), gl.STATIC_DRAW)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, caras); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint8Array(listo.datos, n * 12), gl.STATIC_DRAW)
    s = { n, vertices, caras, color: textura(listo.color), relieve: textura(listo.relieve) }
    subidos.set(marca.id, s)
    return s
  }

  // `corrido`: el lienzo ya va movido y escalado en la página; aquí se descuenta.
  // `vista`: { ancho, alto, x, y, lejos, dpr, corrido }: lo que mide el lienzo, dónde cae el
  // punto (0, 0) y la distancia de la perspectiva (sin ella, plano).
  // `libro`: { W, H, h, q, s, b, mm, alto }: el de motor.js; `mm`, cuántos píxeles
  // hace un milímetro. `M`, su matriz; `G`, la misma sin escalas.
  // `pose`: cómo lo han dejado las físicas, si las tiene.
  // `abierto`: con el libro abierto, su sitio y lo que lo tapa (`marca` en libreta.js).
  function dibujar(marca, vista, libro, donde, M, G, pose = null, abierto = null) {
    const s = subir(marca)
    const { ancho, alto, x, y, lejos, dpr } = vista, w = Math.round(ancho * dpr), a = Math.round(alto * dpr)
    if (lienzo.width !== w || lienzo.height !== a) { lienzo.width = w; lienzo.height = a }
    gl.viewport(0, 0, w, a)
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    if (!s || gl.isContextLost()) return
    const k = lejos ? 1 / lejos : 0, ox = 2 * x / ancho - 1, oy = 1 - 2 * y / alto
    // Deshacer el movimiento del lienzo: x = (X - cx) / kx, en medidas de WebGL.
    const { tx, ty, kx, ky } = vista.corrido || { tx: 0, ty: 0, kx: 1, ky: 1 }
    const ax = 1 / kx, ay = 1 / ky, bx = (1 - 2 * tx / ancho) * ax - 1, by = 1 - (1 - 2 * ty / alto) * ay
    const P = new Float32Array([2 / ancho * ax, 0, 0, 0, 0, -2 / alto * ay, 0, 0, -(ox * ax + bx) * k, -(oy * ay + by) * k, -1 / 1500, -k, ox * ax + bx, oy * ay + by, 0, 1])
    const { W, H, h, q, s: vuelo, b, mm } = libro, D = h + 2 * q

    // El libro, que solo tapa.
    gl.useProgram(liso.p); gl.uniformMatrix4fv(liso.P, false, P)
    gl.disableVertexAttribArray(1)
    gl.bindBuffer(gl.ARRAY_BUFFER, cubo); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, lados)
    const caja = (cx, cy, cz, sx, sy, sz, N = M, n = 36) => { gl.uniformMatrix4fv(liso.M, false, N.translate(cx, cy, cz).scale(sx, sy, sz).toFloat32Array()); gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_BYTE, 0) }
    gl.colorMask(false, false, false, false)
    if (abierto) {
      for (const c of abierto.cajas) caja(...c.caja, c.m ? M.multiply(c.m) : M)
      if (abierto.mallas.length) {
        hoja ||= gl.createBuffer()
        if (!ordenHoja) { ordenHoja = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ordenHoja); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ordenDeMalla(), gl.STATIC_DRAW) }
        gl.bindBuffer(gl.ARRAY_BUFFER, hoja); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ordenHoja)
        for (const { m, puntos } of abierto.mallas) {
          gl.bufferData(gl.ARRAY_BUFFER, puntos, gl.DYNAMIC_DRAW); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0)
          gl.uniformMatrix4fv(liso.M, false, M.multiply(m).toFloat32Array())
          gl.drawElements(gl.TRIANGLES, ordenDeMalla.largo, gl.UNSIGNED_SHORT, 0)
        }
        gl.bindBuffer(gl.ARRAY_BUFFER, cubo); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, lados)
      }
    } else {
      caja(-vuelo / 2, 0, 0, W - vuelo, H - 2 * vuelo, h)
      if (q) for (const z of [D / 2 - q / 2, q / 2 - D / 2]) caja(0, 0, z, W, H, q)
      if (b) caja(-W / 2 - b / 2, 0, 0, b, H, D * .7)
    }
    gl.colorMask(true, true, true, true)

    const { x: px, z } = abierto?.sitio || sitioEnElLibro(libro, donde), cantos = abierto?.cantos || { z: 0, h }
    // La sombra de lo de arriba sobre las hojas.
    gl.enable(gl.BLEND); gl.depthMask(false)
    gl.uniform1f(liso.f, .5)
    gl.uniformMatrix4fv(liso.M, false, M.translate(px, -H / 2 + vuelo - .15, cantos.z).rotateAxisAngle(1, 0, 0, 90).scale(34 * mm, cantos.h, 0).toFloat32Array())
    gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_BYTE, 0)
    // Y la del cordón, tendido sobre la página.
    if (abierto?.tendido > .02) {
      gl.uniform1f(liso.f, .4 * abierto.tendido)
      gl.uniformMatrix4fv(liso.M, false, M.translate(px + 1.3 * mm, 0, abierto.z + .4).scale(9 * mm, (H - 2 * vuelo) * 1.02, 1).translate(0, 0, -.5).toFloat32Array())
      gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_BYTE, 0)
    }
    gl.disable(gl.BLEND); gl.depthMask(true)

    gl.useProgram(pinta.p); gl.uniformMatrix4fv(pinta.P, false, P)
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, s.color); gl.uniform1i(pinta.color, 0)
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, s.relieve); gl.uniform1i(pinta.relieve, 1)
    gl.bindBuffer(gl.ARRAY_BUFFER, s.vertices); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, s.caras)
    gl.enableVertexAttribArray(1)
    gl.vertexAttribPointer(0, 3, gl.SHORT, false, 8, 0); gl.vertexAttribPointer(1, 2, gl.UNSIGNED_SHORT, true, 0, s.n * 8)
    const e = marca.info.escala
    // Una pieza, con su ancla en ese punto del libro.
    const ninguna = new DOMMatrix()
    const pieza = (nombre, [x, y, z], ancla, { giro = 0, ladeo = 0, suelta = ninguna, corte = [-1e6, 1e6] } = {}) => {
      const { desde, cuantos } = marca.info.partes[nombre]
      const gira = m => m.multiply(suelta).rotateAxisAngle(0, 0, 1, ladeo).rotateAxisAngle(0, 1, 0, giro).scale(1, -1, 1)
      const m = gira(M.translate(x, y, z)).scale(mm, mm, mm).translate(-ancla[0], -ancla[1], -ancla[2]).scale(e, e, e), g = gira(G)
      gl.uniformMatrix4fv(pinta.M, false, m.toFloat32Array())
      gl.uniformMatrix3fv(pinta.G, false, new Float32Array([g.m11, g.m12, g.m13, g.m21, g.m22, g.m23, g.m31, g.m32, g.m33]))
      gl.uniform2f(pinta.corte, corte[0] / e, corte[1] / e)
      gl.drawElements(gl.TRIANGLES, cuantos, gl.UNSIGNED_SHORT, desde * 2)
    }
    // El cordón se corta nada más entrar en el libro: torcido, asomaría por una tapa.
    const { asoma, arriba, abajo } = marca, cuelga = loQueCuelga(marca, libro.alto), dentro = vuelo / mm + (abierto ? .6 : 1.5)
    const A = [px, -H / 2, z], B = [px, H / 2, z]
    // Una dirección de la pieza, vista desde el libro.
    const hacia = ([x, y, z], m, k) => [x + m.m21 * k * mm, y + m.m22 * k * mm, z + m.m23 * k * mm]
    const sube = pose?.arriba || ninguna, baja = pose?.cordon || ninguna, lleva = pose?.abajo || ninguna
    pieza('cordon', A, [0, 86 - asoma, 0], { suelta: sube, corte: [86 - asoma - dentro, 1e6] })
    // Por encima de la página va tendido, a tramos.
    if (abierto) {
      const desde = 86 - asoma
      for (let va = 0; va < libro.alto; va += 76) pieza('cordon', [px, -H / 2 + va * mm, z], [0, desde, 0], { corte: [desde - Math.min(76.3, libro.alto - va), desde] })
    }
    pieza('cordon', B, [0, 2 + cuelga, 0], { suelta: baja, corte: [-1e6, 2 + cuelga + dentro] })
    pieza(arriba.pieza, hacia(A, sube, -asoma), arriba.ancla, { ...arriba, suelta: sube })
    pieza(abajo.pieza, hacia(B, baja, cuelga), abajo.ancla, { ...abajo, suelta: lleva })
  }

  let ultimo = null
  return {
    lienzo,
    listo: marca => !!modelos.get(marca.id)?.listo,
    // Cuadro a cuadro, el del libro en 3D.
    enVivo(...todo) { ultimo = () => dibujar(...todo); ultimo() },
    soltar() { ultimo = null; lienzo.width = lienzo.height = 1; lienzo.style.transform = ''; lienzo.remove() },
    // Una foto, en el lienzo que se le da. Si hay uno en vivo, se vuelve a dejar como estaba.
    foto(en, ...todo) {
      dibujar(...todo)
      en.width = lienzo.width; en.height = lienzo.height
      en.getContext('2d').drawImage(lienzo, 0, 0)
      ultimo?.()
    },
  }
}

// Por dónde sale del libro, en píxeles desde su centro: cerca del lomo, y entre las
// hojas por las que se va.
const DEL_LOMO = .24
export function sitioEnElLibro({ W, h, mm }, donde) {
  const borde = 2 * mm
  return { x: W * (DEL_LOMO - .5), z: Math.max(borde - h / 2, Math.min(h / 2 - borde, h / 2 - donde * h)) }
}

// Lo que sobra de cordón por debajo de un libro que mide `alto` milímetros.
export const loQueCuelga = (marca, alto) => Math.max(7, Math.min(70, marca.cordon - marca.asoma - alto))
