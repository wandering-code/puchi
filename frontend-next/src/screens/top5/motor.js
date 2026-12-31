import { ponerBarraDeFicha } from '../../platform/tema'

// La vitrina del top 5: cinco libros en 3D en una ruleta. Salen de su sitio en
// la franja, se pasan con el dedo, y el de delante se coge y se le da la vuelta.
//
// Sin `preserve-3d`, que en Safari falla: cada cara lleva su matriz con la
// perspectiva ya resuelta, y qué caras se ven y qué libro va delante se calcula
// aquí. Dentro de un libro basta con el orden en que están puestas las caras
// (ver Libro en Vitrina.jsx).
//
// Los sitios de la franja se miden en CADA cuadro mientras se sale o se vuelve:
// guardándolos al abrir, si la página se movía los libros volvían a donde ya no
// estaba su sitio y se quedaban flotando.
const LEJOS = 1150
const proyectar = m => `matrix3d(${[[m.m11, m.m12, m.m13], [m.m21, m.m22, m.m23], [0, 0, 0], [m.m41, m.m42, m.m43]]
  .map(([x, y, z], i) => (i === 2 ? '0,0,1,0' : [x, y, 0, (i === 3 ? 1 : 0) - z / LEJOS].map(n => n.toFixed(7)).join())).join()})`
const mez = (a, b, k) => a + (b - a) * k
// Al ir y al volver, sale deprisa y se posa despacio.
const ida = t => 1 - (1 - t) ** 3, vuelta = t => t ** 3
const entre = (a, x, b) => Math.max(a, Math.min(b, x))

// Lo que ocupa cada libro: el más alto (25 cm) llena el sitio y los demás, a
// escala. Todos apoyados a la misma altura. Se deja sitio arriba para el número y
// abajo para lo que se cuenta del libro.
const ARRIBA = .22, DEBAJO = 42
function medidasEnPantalla(libros) {
  const tope = Math.max(150, Math.min(innerHeight * .4, 390, innerWidth * .82, innerHeight * (1 - ARRIBA) - DEBAJO - 250))
  return libros.map(({ alto, grosor, forma }) => {
    let H = tope * entre(150, alto, 255) / 250, W = H * forma
    const cabe = innerWidth * .56
    if (W > cabe) { H *= cabe / W; W = cabe }
    return { W, H, D: entre(8, H * grosor / alto, W * .6) }
  })
}

// El lomo de una tapa dura es curvo: tiras estrechas a lo largo de un arco. De
// cada una, lo que mide, dónde va y qué trozo del lomo enseña.
export const TIRAS = 7
function arco(D, b) {
  const R = (D * D / 4 + b * b) / (2 * b), A = Math.asin(D / 2 / R), paso = 2 * A / TIRAS, largo = 2 * R * Math.sin(paso / 2)
  return Array.from({ length: TIRAS }, (_, i) => {
    const a = -A + paso * (i + .5), r = R * Math.cos(paso / 2)
    return { largo, giro: a * 180 / Math.PI, z: r * Math.sin(a), sale: r * Math.cos(a) - (R - b) }
  })
}

export function arrancarVitrina({ raiz, leer, cantos, sitioDe, fondoDe, alPasar, alTerminar }) {
  let libros = leer()
  const N = libros.length
  const $ = s => raiz.querySelector(s)
  const fondo = $('.vit-fondo'), velo = $('.vit-luz'), num = $('.vit-num'), pie = $('.vit-pie'), pista = $('.vit-pista'), equis = $('.vit-x'), rueda = $('.vit-rueda')
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches
  let medidas, piezas, alto, centro
  // La sinopsis, hasta la última palabra que cabe, y acaba en puntos suspensivos.
  const enteras = new Map()
  let medida = ''
  const recortarSinopsis = () => {
    const ahora = medidas.map(m => m.W).join()
    if (ahora === medida) return
    medida = ahora
    for (const p of rueda.querySelectorAll('.vit-sinopsis > p')) {
      if (!enteras.has(p)) enteras.set(p, p.textContent)
      const texto = enteras.get(p), cabe = () => p.offsetHeight <= p.parentElement.clientHeight + 1
      p.textContent = texto
      if (cabe()) continue
      const cortes = [...texto.matchAll(/\s+/g)].map(m => m.index)
      let si = 0, no = cortes.length
      while (no - si > 1) {
        const m = (si + no) >> 1
        p.textContent = `${texto.slice(0, cortes[m]).replace(/[\s,;:.…-]+$/, '')}…`
        if (cabe()) si = m; else no = m
      }
      p.textContent = `${texto.slice(0, cortes[si]).replace(/[\s,;:.…-]+$/, '')}…`
    }
  }
  const montar = () => {
    libros = leer()
    medidas = medidasEnPantalla(libros)
    alto = Math.max(...medidas.map(m => m.H))
    centro = innerHeight * ARRIBA + alto / 2
    rueda.style.top = `${centro}px`
    pie.style.top = `${centro + alto / 2 + DEBAJO}px`
    piezas = [...rueda.querySelectorAll('.vit-libro')].map((e, i) => {
      const { W, H, D } = medidas[i], s = libros[i].dura ? Math.max(2, H * .014) : .5, q = libros[i].dura ? Math.max(2, W * .018) : 0
      // [ancho, alto, dónde] de cada cara. En tapa dura las tapas sobresalen `s` de
      // las hojas y tienen `q` de grueso; en blanda, las hojas van a ras.
      const h = D - 2 * q, b = libros[i].dura ? D * .2 : 0, tiras = b ? arco(D, b) : []
      const FORMA = {
        dentro: [W, H, d => d.translate(0, 0, -D / 2 + q)], dentro2: [W, H, d => d.translate(0, 0, D / 2 - q).rotateAxisAngle(0, 1, 0, 180)],
        corte: [h, H - 2 * s, d => d.rotateAxisAngle(0, 1, 0, 90).translate(0, 0, W / 2 - s)],
        cabeza: [W - s, h, d => d.translate(-s / 2, 0, 0).rotateAxisAngle(1, 0, 0, 90).translate(0, 0, H / 2 - s)],
        pies: [W - s, h, d => d.translate(-s / 2, 0, 0).rotateAxisAngle(1, 0, 0, -90).translate(0, 0, H / 2 - s)],
        lomo: [D, H, d => d.rotateAxisAngle(0, 1, 0, -90).translate(0, 0, W / 2)],
        detras: [W, H, d => d.rotateAxisAngle(0, 1, 0, 180).translate(0, 0, D / 2)],
        cara: [W, H, d => d.translate(0, 0, D / 2)],
        // El hueco entre las hojas y la curva del lomo, por arriba y por abajo.
        cofia: [b, D, d => d.translate(-W / 2 - b / 2, -H / 2 + s * .5, 0).rotateAxisAngle(1, 0, 0, 90)],
        cofia2: [b, D, d => d.translate(-W / 2 - b / 2, H / 2 - s * .5, 0).rotateAxisAngle(1, 0, 0, -90)],
        tapa: [D, H, d => d.rotateAxisAngle(0, 1, 0, -90).translate(0, 0, W / 2 + b)],
      }
      // Un pelo más anchas de la cuenta, para que no se vea la junta.
      const entera = tiras.reduce((n, x) => n + x.largo, 0)
      tiras.forEach((x, k) => {
        FORMA[`tira-${k}`] = [x.largo + .7, H, d => d.translate(-W / 2 - x.sale, 0, x.z).rotateAxisAngle(0, 1, 0, x.giro - 90), { '--trozo': `${-k * x.largo + .35}px`, '--entera': `${entera}px` }]
      })
      for (const [k, z] of [['a', D / 2 - q / 2], ['b', -D / 2 + q / 2]]) {
        FORMA[`canto-${k}`] = [q, H, d => d.translate(W / 2, 0, z).rotateAxisAngle(0, 1, 0, 90)]
        FORMA[`arriba-${k}`] = [W, q, d => d.translate(0, -H / 2, z).rotateAxisAngle(1, 0, 0, 90)]
        FORMA[`abajo-${k}`] = [W, q, d => d.translate(0, H / 2, z).rotateAxisAngle(1, 0, 0, -90)]
      }
      e.style.setProperty('--u', `${W / 100}px`)
      e.style.setProperty('--d', `${D}px`)
      const caras = [...e.children].map(f => {
        const [w, a, donde, mas] = FORMA[f.dataset.cara]
        for (const v in mas) f.style.setProperty(v, mas[v])
        Object.assign(f.style, { width: `${w}px`, height: `${a}px`, left: `${-w / 2}px`, top: `${-a / 2}px` })
        return { f, m: donde(new DOMMatrix()), vista: null, os: null }
      })
      const sombra = e.previousElementSibling
      Object.assign(sombra.style, { width: `${W * 1.5}px`, height: `${W * .8}px`, left: `${-W * .75}px`, top: `${-W * .4}px` })
      return { e, caras, sombra, W, H, D, b, tapa: e.querySelector('.vit-tapa'), brillo: e.querySelector('.vit-brillo') }
    })
    recortarSinopsis()
  }

  // pos: qué libro está delante; t: 0 en la franja, 1 en la vitrina; g: cogido.
  let pos = 0, vel = 0, meta = 0, t = 0, haciaT = 0, g = 0, cogido = false, yaw = 0, pitch = 0, vy = 0, vp = 0
  let antes = 0, escrito = -1, barra = -1, sitios = [], cuadroPedido = 0, parado = true, dedo = null
  const mod = n => ((n % N) + N) % N
  const anchoRueda = () => Math.max(...medidas.map(m => m.W))
  const paso = () => anchoRueda() * 1.25

  function dibujar(ahora) {
    const cx = innerWidth / 2, cy = centro, radio = anchoRueda() * 1.16 * (1 + g * .55)
    const i0 = Math.round(pos), fr = pos - i0, suelo = Math.floor(pos), k = pos - suelo
    const e = haciaT || parado ? ida(t) : vuelta(t)
    if (t < 1 || !sitios.length) sitios = libros.map((_, i) => sitioDe(i)?.getBoundingClientRect())
    fondo.style.background = `color-mix(in srgb, ${fondoDe(mod(suelo + 1))} ${(k * 100).toFixed(1)}%, ${fondoDe(mod(suelo))})`
    const op = Math.min(1, e * 1.25)
    for (const s of [fondo, velo, equis, num]) s.style.opacity = op
    if (mod(i0) !== escrito) { escrito = mod(i0); alPasar(escrito) }
    // La barra de la hora, con el color del que está delante y ya parado.
    if (haciaT && Math.abs(fr) < .02 && escrito !== barra) { barra = escrito; ponerBarraDeFicha(fondoDe(barra)) }
    pie.style.opacity = Math.max(0, 1 - Math.abs(fr) * 2.6) * Math.max(0, e * 4 - 3) * (1 - g)
    pie.style.transform = `translateX(${-fr * 90}px)`
    pie.style.pointerEvents = g > .5 || t < 1 ? 'none' : ''
    num.style.transform = `translateX(${-fr * innerWidth * .9}px)`
    pista.style.opacity = g * .85
    piezas.forEach((l, i) => {
      let d = mod(i - pos); if (d > N / 2) d -= N
      const a = d * 2 * Math.PI / Math.max(N, 3), c = Math.cos(a), s = Math.sin(a), delante = Math.max(0, c) ** 4
      const P = {
        x: s * radio, y: (alto - l.H) / 2 * (1 - g * delante), z: (c - 1) * radio * .95 + g * delante * 120, rz: 0,
        rx: pitch * g * delante - 3 * delante, ry: -50 * s + delante * (mez(27 + Math.sin(ahora / 1500) * 5, 27 + yaw, g)), sx: 1, sy: 1, sz: 1,
      }
      const r = sitios[i]?.width ? sitios[i] : { left: cx - l.W / 2, top: innerHeight + 40, width: l.W, height: l.H }
      const O = { x: r.left + r.width / 2 - cx, y: r.top + r.height / 2 - cy, rx: 0 }
      if (cantos) Object.assign(O, { z: -l.W / 2 - l.b, rz: -90, ry: 90, sx: 1, sy: r.width / l.H, sz: r.height / l.D })
      else Object.assign(O, { z: -l.D / 2, rz: 0, ry: 0, sx: r.width / l.W, sy: r.height / l.H, sz: 1 })
      const v = {}; for (const n in P) v[n] = mez(O[n], P[n], e)
      v.z += Math.sin(e * Math.PI) * 60
      const M = new DOMMatrix().translateSelf(v.x, v.y, v.z).rotateAxisAngleSelf(0, 0, 1, v.rz).rotateAxisAngleSelf(1, 0, 0, v.rx).rotateAxisAngleSelf(0, 1, 0, v.ry).scaleSelf(v.sx, v.sy, v.sz)
      const os = (e * (1 - (c + 1) / 2) * .62).toFixed(2)
      for (const x of l.caras) {
        if (x.f === l.tapa?.parentElement && e > .25) { if (x.vista) { x.vista = false; x.f.style.opacity = 0 } continue }
        const w = M.multiply(x.m), mira = -w.m31 * w.m41 - w.m32 * w.m42 + w.m33 * (LEJOS - w.m43) > 0
        // Con opacidad y no con visibility: así la cara sigue dibujada y al
        // asomar no hay que pintarla en mitad del movimiento.
        if (mira !== x.vista) { x.vista = mira; x.f.style.opacity = mira ? '' : 0 }
        if (!mira) continue
        x.f.style.transform = proyectar(w)
        if (x.os !== os) x.f.style.setProperty('--os', x.os = os)
      }
      const z = Math.round((1000 + v.z) / 4)
      if (z !== l.z) l.e.style.zIndex = l.z = z
      if (l.brillo) { l.brillo.style.transform = `translateX(${(-v.ry * 1.6).toFixed(1)}%)`; l.brillo.style.opacity = e }
      // Con las medidas de la franja de la lista, para que al llegar sea la misma.
      if (l.tapa) {
        l.tapa.style.opacity = Math.max(0, 1 - e * 5)
        if (e < .2) Object.assign(l.tapa.style, { width: `${r.width}px`, height: `${r.height}px`, margin: `${-r.height / 2}px 0 0 ${-r.width / 2}px`, transform: `rotate(90deg) scale(${1 / O.sy}, ${1 / O.sz})` })
      }
      l.sombra.style.transform = proyectar(new DOMMatrix().translateSelf(P.x, alto / 2 + 22, P.z).rotateAxisAngleSelf(1, 0, 0, 90))
      l.sombra.style.opacity = e * e * (1 - g * delante * .6)
    })
  }

  function cuadro(ahora) {
    const dt = Math.min(.034, (ahora - antes) / 1000); antes = ahora
    t += Math.sign(haciaT - t) * Math.min(Math.abs(haciaT - t), quieto ? 1 : dt / (haciaT ? .9 : .7))
    if (!dedo) {
      if (meta != null) { vel += ((meta - pos) * 90 - vel * 17) * dt; pos += vel * dt }
      if (cogido) { yaw += vy * dt; pitch += vp * dt; vy *= Math.exp(-2.2 * dt); vp *= Math.exp(-5 * dt); pitch *= Math.exp(-1.5 * dt) }
      else if (g > 0) yaw *= Math.exp(-6 * dt)
    }
    g += ((cogido ? 1 : 0) - g) * (1 - Math.exp(-8 * dt)); if (!cogido && g < .002) g = 0
    dibujar(ahora)
    if (!haciaT && t <= 0) { parado = true; esconder(); return alTerminar() }
    if (!parado) cuadroPedido = requestAnimationFrame(cuadro)
  }
  const esconder = () => { delete raiz.dataset.ve; delete document.documentElement.dataset.vitrina }
  // Puesta en t = 0, encima de la franja, y ya dibujada.
  let preparada = 0
  const colocar = () => {
    montar()
    pos = vel = meta = yaw = pitch = g = t = 0; cogido = false; escrito = barra = -1; sitios = []
    dibujar(performance.now())
  }
  const seguir = () => { cancelAnimationFrame(cuadroPedido); antes = performance.now(); cuadroPedido = requestAnimationFrame(cuadro) }
  const ir = n => { if (!cogido && N > 1) meta = Math.round(meta ?? pos) + n }
  const soltar = () => { cogido = false; yaw = ((yaw + 180) % 360 + 360) % 360 - 180 }

  const alPosar = ev => {
    if (ev.target.closest('button') || !haciaT || parado) return
    raiz.setPointerCapture(ev.pointerId)
    const n = performance.now()
    dedo = { x: ev.clientX, y: ev.clientY, x0: ev.clientX, y0: ev.clientY, n, t0: n, v: 0, w: 0 }
  }
  const alMover = ev => {
    if (!dedo) return
    const dx = ev.clientX - dedo.x, dy = ev.clientY - dedo.y, n = performance.now(), dt = Math.max(1, n - dedo.n) / 1000
    Object.assign(dedo, { x: ev.clientX, y: ev.clientY, n, v: mez(dedo.v, dx / dt, .5), w: mez(dedo.w, dy / dt, .5) })
    if (cogido) { yaw += dx * .55; pitch = entre(-38, pitch - dy * .3, 38) } else if (N > 1) pos -= dx / paso()
  }
  const alSoltar = () => {
    if (!dedo) return
    const { x, y, x0, y0, n, t0, v: v0, w: w0 } = dedo, ahora = performance.now(), tarde = ahora - n > 90
    const v = tarde ? 0 : v0, w = tarde ? 0 : w0, toca = Math.hypot(x - x0, y - y0) < 7 && ahora - t0 < 350
    dedo = null
    if (toca) {
      const m = medidas[mod(Math.round(pos))]
      if (cogido) soltar()
      else if (Math.abs(x0 - innerWidth / 2) < m.W * .62 && Math.abs(y0 - centro) < m.H * .62) { cogido = true; vy = vp = 0 }
      else if (y0 < centro + alto / 2 + 20) ir(x0 > innerWidth / 2 ? 1 : -1)
    } else if (cogido) { vy = v * .55; vp = -w * .2 } else if (N > 1) { vel = -v / paso(); meta = Math.round(pos + entre(-1.6, vel * .22, 1.6)) }
  }
  const alPulsar = ev => { if (parado || !haciaT) return; if (ev.key === 'ArrowRight') ir(1); else if (ev.key === 'ArrowLeft') ir(-1) }
  const alCambiarTamano = () => { if (!haciaT && parado) return; montar(); if (parado) dibujar(performance.now()) }
  raiz.addEventListener('pointerdown', alPosar)
  raiz.addEventListener('pointermove', alMover)
  raiz.addEventListener('pointerup', alSoltar)
  raiz.addEventListener('pointercancel', alSoltar)
  window.addEventListener('keydown', alPulsar)
  window.addEventListener('resize', alCambiarTamano)

  return {
    // Al posar el dedo: se dibuja sin que se vea, y para cuando se levanta las
    // caras ya están pintadas. Si no se llega a abrir, se quita.
    preparar() {
      if (haciaT || !parado) return
      raiz.dataset.ve = 'casi'
      colocar()
      clearTimeout(preparada)
      preparada = setTimeout(() => { if (!haciaT) esconder() }, 900)
    },
    // El primer cuadro sale en el sitio exacto de la franja, que se esconde en
    // este mismo momento. Si no dio tiempo a
    // prepararla, no arranca hasta el tercero: el tirón de pintarlo
    // todo por primera vez no cae en mitad del vuelo.
    abrir() {
      clearTimeout(preparada)
      // La barra de abajo se queda detrás aunque se abra una ficha encima.
      document.documentElement.dataset.vitrina = ''
      // Vuelta a abrir cuando aún se estaba cerrando: sigue desde donde va.
      if (!parado) { t = 1 - Math.cbrt(1 - vuelta(t)); haciaT = 1; barra = -1; return }
      const lista = raiz.dataset.ve === 'casi'
      if (!lista) colocar()
      raiz.dataset.ve = 'si'
      haciaT = 1; parado = false
      cancelAnimationFrame(cuadroPedido)
      cuadroPedido = requestAnimationFrame(lista ? seguir : () => { cuadroPedido = requestAnimationFrame(seguir) })
    },
    cerrar() {
      if (!haciaT) return
      dedo = null; soltar()
      // El mismo punto del camino, contado en la otra curva.
      t = Math.cbrt(ida(t)); haciaT = 0
      pos = mod(pos + .5) - .5; meta = Math.round(pos)
      ponerBarraDeFicha(null)
      parado = false; seguir()
    },
    // Con la ficha de un libro encima no se dibuja nada.
    parar(si) {
      if (si === parado || !haciaT) return
      parado = si
      if (!si) { barra = -1; seguir() }
    },
    quitar() {
      cancelAnimationFrame(cuadroPedido); clearTimeout(preparada); parado = true; haciaT = 0
      esconder()
      raiz.removeEventListener('pointerdown', alPosar); raiz.removeEventListener('pointermove', alMover)
      raiz.removeEventListener('pointerup', alSoltar); raiz.removeEventListener('pointercancel', alSoltar)
      window.removeEventListener('keydown', alPulsar); window.removeEventListener('resize', alCambiarTamano)
      ponerBarraDeFicha(null)
    },
  }
}
