import { ponerBarraDeFicha } from '../../platform/tema'

// La vitrina del top 5: cinco libros en 3D en una ruleta. Salen de su sitio en
// la franja, se pasan con el dedo, y el de delante se coge y se le da la vuelta.
//
// Sin `preserve-3d`, que en Safari falla: cada cara lleva su matriz con la
// perspectiva puesta, y dentro de un libro basta con el orden en que están las
// caras (ver Libro en Vitrina.jsx).
//
// Salir de la franja y volver a ella lo anima el navegador (volar), con todo el
// camino calculado de antes: hecho cuadro a cuadro desde aquí, Safari lo deja a
// 60 por segundo y se notaba al lado del resto de la app, que va a 120. Lo que se
// lleva con el dedo sí es cuadro a cuadro.
const LEJOS = 1150
const n6 = n => Math.round(n * 1e6) / 1e6
// El zoom ({ k, lx, ly }: cuánto y corrido a dónde) va después de la perspectiva,
// como quien acerca una foto: el libro no se deforma ni cambian las caras que se ven.
const columna = (x, y, z, w, { k, lx, ly }) => [k * x + lx * w, k * y + ly * w, z, w]
const proyectar = (m, zoom) => `matrix3d(${[
  ...columna(m.m11, m.m12, m.m13, -m.m13 / LEJOS, zoom), ...columna(m.m21, m.m22, m.m23, -m.m23 / LEJOS, zoom),
  ...columna(m.m31, m.m32, m.m33, -m.m33 / LEJOS, zoom), ...columna(m.m41, m.m42, m.m43, 1 - m.m43 / LEJOS, zoom),
].map(n6).join()})`
const SIN_ZOOM = { k: 1, lx: 0, ly: 0 }, ZOOM_MAX = 3
// Pasado el tope cede, pero cada vez menos.
const ceder = k => k > ZOOM_MAX ? ZOOM_MAX * (k / ZOOM_MAX) ** .3 : k < 1 ? k ** .3 : k
const mez = (a, b, k) => a + (b - a) * k
// Al ir y al volver, sale deprisa y se posa despacio.
const curva = k => 1 - (1 - k) ** 3
const CURVA = 'cubic-bezier(.333, 1, .667, 1)', IDA = 900, VUELTA = 720, PASOS = 32, PLANO = .01
// Abrir el libro y pasar una hoja, en segundos.
const ABRIR = 1.35, PASAR = .8
const suave = k => k * k * (3 - 2 * k)
// El centro, en un píxel entero: con medio, el navegador lo redondea y el libro no
// cuadra con lo que va dibujado en un lienzo.
const medio = () => Math.round(innerWidth / 2)
const entre = (a, x, b) => Math.max(a, Math.min(b, x))

// Lo que ocupa cada libro: el más alto (25 cm) llena el sitio y los demás, a
// escala. Todos apoyados a la misma altura. Se deja sitio arriba para el número y
// abajo para lo que se cuenta del libro.
const ARRIBA = .22, DEBAJO = 42
function medidasEnPantalla(libros, sola) {
  const tope = sola ? Math.min(innerHeight * .5, 400, innerWidth * .95) : Math.max(150, Math.min(innerHeight * .4, 390, innerWidth * .82, innerHeight * (1 - ARRIBA) - DEBAJO - 250))
  return libros.map(({ alto, grosor, forma }) => {
    let H = tope * entre(150, alto, 255) / 250, W = H * forma
    const cabe = innerWidth * (sola ? .6 : .56)
    if (W > cabe) { H *= cabe / W; W = cabe }
    return { W, H, D: entre(8, H * grosor / alto, W * .6) }
  })
}

// El lomo de una tapa dura es curvo: tiras estrechas a lo largo de un arco. De
// cada una, lo que mide, dónde va y qué trozo del lomo enseña.
export const TIRAS = 7
// Las hojas de una tapa dura, al revés: hundidas por el centro (la media caña).
export const TIRAS_HOJAS = 5
function arco(D, b, TIRAS) {
  const R = (D * D / 4 + b * b) / (2 * b), A = Math.asin(D / 2 / R), paso = 2 * A / TIRAS, largo = 2 * R * Math.sin(paso / 2)
  return Array.from({ length: TIRAS }, (_, i) => {
    const a = -A + paso * (i + .5), r = R * Math.cos(paso / 2)
    return { largo, giro: a * 180 / Math.PI, z: r * Math.sin(a), sale: r * Math.cos(a) - (R - b) }
  })
}

// La misma curva como contorno, vista desde arriba y `dentro` px hacia las hojas.
function contorno(D, b, dentro) {
  const R = (D * D / 4 + b * b) / (2 * b), A = Math.asin(D / 2 / R), r = R - dentro
  return Array.from({ length: TIRAS + 1 }, (_, i) => {
    const a = -A + 2 * A * i / TIRAS
    return [Math.min(b, b - (r * Math.cos(a) - (R - b))), D / 2 + r * Math.sin(a)]
  })
}
const recorte = puntos => `polygon(${puntos.map(([x, y]) => `${x.toFixed(2)}px ${y.toFixed(2)}px`).join()})`

// Al abrir el libro, qué se mueve con qué.
const conQuienVa = c => (/^(cara|dentro2|canto-a|arriba-a|abajo-a)$/.test(c) ? 'tapa' : /^(lomo|tira-|cofia|borde)/.test(c) ? 'lomo' : /^(corte|cabeza|pies|hojas-)/.test(c) ? 'hojas' : 'fija')

// `sola`: un libro suelto, el de una ficha. Sale ya cogido, no hay nada que contar
// de él y, al tocarlo, se guarda. { alTocar, barra, marca }: el color de la barra al
// volver y, si lo lleva, cómo se pinta su marcapáginas (Vitrina.jsx).
export function arrancarVitrina({ raiz, leer, cantos, sitioDe, fondoDe, alPasar, alTerminar, sola = null }) {
  let libros = leer()
  const N = libros.length
  const $ = s => raiz.querySelector(s)
  const fondo = $('.vit-fondo'), velo = $('.vit-luz'), num = $('.vit-num'), pie = $('.vit-pie'), pieza = $('.vit-pieza'), pista = $('.vit-pista'), equis = $('.vit-x:not(.vit-lapiz)'), rueda = $('.vit-rueda')
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches
  let medidas, piezas, alto, centro
  // El libro abierto (libreta.js). `ab`, cuánto lo está; `pasa`, la hoja que se está
  // pasando: { lado, f, de, a, t }, o sin `t` mientras la lleva el dedo.
  let libreta = null, ab = 0, abierto = false, pasa = null, cola = 0, alAbrirLibro = null, guardarLuego = false, abrirLuego = false, ladeo = 0, cabeceo = 0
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
    medidas = medidasEnPantalla(libros, sola)
    alto = Math.max(...medidas.map(m => m.H))
    centro = Math.round(sola ? innerHeight * .48 : innerHeight * ARRIBA + alto / 2)
    rueda.style.left = `${medio()}px`
    rueda.style.top = `${centro}px`
    pie.style.top = `${centro + alto / 2 + DEBAJO}px`
    piezas = [...rueda.querySelectorAll('.vit-libro')].map((e, i) => {
      const { W, H, D } = medidas[i], s = libros[i].dura ? Math.max(2, H * .014) : .5, q = libros[i].dura ? Math.max(2, W * .018) : 0
      // [ancho, alto, dónde] de cada cara. En tapa dura las tapas sobresalen `s` de
      // las hojas y tienen `q` de grueso; en blanda, las hojas van a ras.
      const h = D - 2 * q, b = libros[i].dura ? D * .2 : 0, tiras = b ? arco(D, b, TIRAS) : [], pelo = b ? .8 : 0
      const hondo = b ? Math.min(h * .15, W * .05) : 0, media = hondo ? arco(h, hondo, TIRAS_HOJAS) : []
      const FORMA = {
        dentro: [W, H, d => d.translate(0, 0, -D / 2 + q)], dentro2: [W, H, d => d.translate(0, 0, D / 2 - q).rotateAxisAngle(0, 1, 0, 180)],
        corte: [h, H - 2 * s, d => d.rotateAxisAngle(0, 1, 0, 90).translate(0, 0, W / 2 - s)],
        cabeza: [W - s, h, d => d.translate(-s / 2, 0, 0).rotateAxisAngle(1, 0, 0, 90).translate(0, 0, H / 2 - s)],
        pies: [W - s, h, d => d.translate(-s / 2, 0, 0).rotateAxisAngle(1, 0, 0, -90).translate(0, 0, H / 2 - s)],
        lomo: [D, H, d => d.rotateAxisAngle(0, 1, 0, -90).translate(0, 0, W / 2)],
        // Las dos tapas, un pelo metidas en el lomo: por la junta asomaba lo de dentro.
        detras: [W + pelo, H, d => d.translate(-pelo / 2, 0, 0).rotateAxisAngle(0, 1, 0, 180).translate(0, 0, D / 2)],
        cara: [W + pelo, H, d => d.translate(-pelo / 2, 0, D / 2)],
        // Entre las hojas y la curva del lomo, por arriba y por abajo: las hojas
        // siguen hasta la cabezada, y al borde, el grueso de la tapa.
        cofia: [b, D, d => d.translate(-W / 2 - b / 2, 0, 0).rotateAxisAngle(1, 0, 0, 90).translate(0, 0, H / 2 - s)],
        cofia2: [b, D, d => d.translate(-W / 2 - b / 2, 0, 0).rotateAxisAngle(1, 0, 0, -90).translate(0, 0, H / 2 - s)],
        borde: [b, D, d => d.translate(-W / 2 - b / 2, 0, 0).rotateAxisAngle(1, 0, 0, 90).translate(0, 0, H / 2)],
        borde2: [b, D, d => d.translate(-W / 2 - b / 2, 0, 0).rotateAxisAngle(1, 0, 0, -90).translate(0, 0, H / 2)],
        tapa: [D, H, d => d.rotateAxisAngle(0, 1, 0, -90).translate(0, 0, W / 2 + b)],
      }
      // Un pelo más anchas de la cuenta, para que no se vea la junta.
      const entera = tiras.reduce((n, x) => n + x.largo, 0)
      tiras.forEach((x, k) => {
        FORMA[`tira-${k}`] = [x.largo + .7, H, d => d.translate(-W / 2 - x.sale, 0, x.z).rotateAxisAngle(0, 1, 0, x.giro - 90), { '--trozo': `${-k * x.largo + .35}px`, '--entera': `${entera}px` }]
      })
      const anchas = media.reduce((n, x) => n + x.largo, 0)
      media.forEach((x, k) => {
        FORMA[`hojas-${k}`] = [x.largo + .7, H - 2 * s, d => d.translate(W / 2 - s - x.sale, 0, x.z).rotateAxisAngle(0, 1, 0, 90 + x.giro), { '--trozo': `${-(TIRAS_HOJAS - 1 - k) * x.largo + .35}px`, '--entera': `${anchas}px` }]
      })
      for (const [k, z] of [['a', D / 2 - q / 2], ['b', -D / 2 + q / 2]]) {
        FORMA[`canto-${k}`] = [q, H, d => d.translate(W / 2, 0, z).rotateAxisAngle(0, 1, 0, 90)]
        FORMA[`arriba-${k}`] = [W, q, d => d.translate(0, -H / 2, z).rotateAxisAngle(1, 0, 0, 90)]
        FORMA[`abajo-${k}`] = [W, q, d => d.translate(0, H / 2, z).rotateAxisAngle(1, 0, 0, -90)]
      }
      if (b) {
        const fuera = contorno(D, b, 0), tela = contorno(D, b, q), papel = contorno(D, b, q + Math.max(1.6, D * .045))
        // Por arriba se ve la misma curva de las hojas.
        const hasta = W - s, orilla = media.map(x => [hasta - x.sale, h / 2 + x.z])
        e.style.setProperty('--media', recorte([[0, 0], [hasta, 0], ...orilla, [hasta, h], [0, h]]))
        for (const [k, v] of [['--fuera', recorte(fuera)], ['--tela', recorte(tela)], ['--papel', recorte(papel)], ['--ribete', recorte([...fuera, ...tela.reverse()])], ['--q', `${q}px`]]) e.style.setProperty(k, v)
      }
      e.style.setProperty('--u', `${W / 100}px`)
      e.style.setProperty('--d', `${D}px`)
      const caras = [...e.children].filter(f => f.dataset.cara).map(f => {
        const [w, a, donde, mas] = FORMA[f.dataset.cara]
        for (const v in mas) f.style.setProperty(v, mas[v])
        Object.assign(f.style, { width: `${w}px`, height: `${a}px`, left: `${-w / 2}px`, top: `${-a / 2}px` })
        return { f, m: donde(new DOMMatrix()), vista: null, os: null, tapa: f.dataset.cara === 'tapa', portada: f.dataset.cara === 'cara', va: conQuienVa(f.dataset.cara) }
      })
      const sombra = e.previousElementSibling
      Object.assign(sombra.style, { width: `${W * 1.5}px`, height: `${W * .8}px`, left: `${-W * .75}px`, top: `${-W * .4}px` })
      return { e, caras, sombra, W, H, D, b, s, q, h, mm: H / libros[i].alto, alto: libros[i].alto, tapa: e.querySelector('.vit-tapa'), brillo: e.querySelector('.vit-brillo'), pliegue: e.querySelector('.vit-cara > i'), relieve: e.querySelector('.vit-relieve') }
    })
    recortarSinopsis()
    libreta?.medir(piezas[0])
  }

  // pos: qué libro está delante; g: cuánto está cogido; resto: lo que le falta a
  // cada libro para estar en su sitio si se toca la vitrina a medio abrir.
  let pos = 0, vel = 0, meta = 0, g = 0, cogido = false, yaw = 0, pitch = 0, vy = 0, vp = 0, resto = null, falta = 0
  let fase = 'cerrada', vuelo = null, base = 0, antes = 0, escrito = -1, barra = -1, pedido = 0, parado = false, dedo = null
  // Los dedos que hay puestos. Con dos no se gira: se acerca el libro. `zoom` es lo
  // que se ve y `hacia`, a dónde va cuando no lo llevan los dedos.
  const dedos = new Map()
  let pellizco = null, zoom = SIN_ZOOM, hacia = SIN_ZOOM
  const mod = n => ((n % N) + N) % N
  const anchoRueda = () => Math.max(...medidas.map(m => m.W))
  const paso = () => anchoRueda() * 1.25
  const EJES = ['x', 'y', 'z', 'rz', 'rx', 'ry', 'sx', 'sy', 'sz', 'k', 'lx', 'ly']
  const entreDos = (a, b, k) => { const v = { os: mez(a.os, b.os, k) }; for (const n of EJES) v[n] = mez(a[n], b[n], k); return v }

  // Dónde va cada libro en la ruleta y dónde en la franja.
  function enRuleta(l, i, meneo = 0) {
    const radio = anchoRueda() * 1.16 * (1 + g * .55)
    let d = mod(i - pos); if (d > N / 2) d -= N
    // Con dos, el de detrás descansa siempre asomado por la derecha, y al pasar da la
    // vuelta entera por detrás. A medio camino exacto por los dos lados, saltaba de
    // uno a otro con cualquier rebote.
    const a = N === 2 ? Math.PI * (d - (1 - Math.cos(Math.PI * d)) / 6) : d * 2 * Math.PI / Math.max(N, 3), c = Math.cos(a), s = Math.sin(a), delante = Math.max(0, c) ** 4
    return {
      x: s * radio, y: (alto - l.H) / 2 * (1 - g * delante), z: (c - 1) * radio * .95 + g * delante * 120, rz: 0,
      rx: pitch * g * delante - 3 * delante, ry: -50 * s + delante * (27 + mez(meneo, yaw, g)), sx: 1, sy: 1, sz: 1, os: (1 - c) * .31, delante, ...zoom,
    }
  }
  // Abierto: de frente, las dos páginas tan grandes como quepan.
  const escalaAbierto = l => Math.min((innerWidth - 20) / (2 * l.W), innerHeight * .68 / l.H)
  function abrirse(l, P) {
    if (!ab) return P
    const e = suave(Math.min(1, ab / .8)), k = escalaAbierto(l), O = { x: 0, y: -innerHeight * .02, z: 0, rz: 0, rx: 9 + cabeceo, ry: 2 + ladeo, sx: k, sy: k, sz: k, os: 0, ...zoom }
    const v = { os: 0, delante: P.delante, abierto: e, va: ab }
    for (const n of EJES) v[n] = mez(P[n], O[n], e)
    return v
  }
  function enFranja(l, i) {
    let r = sitioDe(i)?.getBoundingClientRect()
    if (!r?.width) r = { left: medio() - l.W / 2, top: innerHeight + 40, width: l.W, height: l.H }
    const O = { x: r.left + r.width / 2 - medio(), y: r.top + r.height / 2 - centro, rx: 0, os: 0, enFranja: true, ...SIN_ZOOM }
    // Sin fondo: con él asomaban las hojas y el lomo justo al llegar, y al
    // cambiarse por la portada de la franja, que es plana, daba un salto.
    if (!cantos) return Object.assign(O, { z: -l.D / 2 * PLANO, rz: 0, ry: 0, sx: r.width / l.W, sy: r.height / l.H, sz: PLANO })
    Object.assign(O, { z: (-l.W / 2 - l.b) * PLANO, rz: -90, ry: 90, sx: PLANO, sy: r.width / l.H, sz: r.height / l.D })
    // La tira de la lista, con sus medidas, para que al llegar sea la misma.
    Object.assign(l.tapa.style, { width: `${r.width}px`, height: `${r.height}px`, margin: `${-r.height / 2}px 0 0 ${-r.width / 2}px`, transform: `rotate(90deg) scale(${1 / O.sy}, ${1 / O.sz})`, color: r.height < 14 ? 'transparent' : '' })
    return O
  }
  const matriz = v => new DOMMatrix().translateSelf(v.x, v.y, v.z).rotateAxisAngleSelf(0, 0, 1, v.rz).rotateAxisAngleSelf(1, 0, 0, v.rx).rotateAxisAngleSelf(0, 1, 0, v.ry).scaleSelf(v.sx, v.sy, v.sz)
  // El marcapáginas va en su lienzo, y hay que llevarlo a la vez que el libro.
  const sinEscala = v => new DOMMatrix().rotateAxisAngleSelf(0, 0, 1, v.rz).rotateAxisAngleSelf(1, 0, 0, v.rx).rotateAxisAngleSelf(0, 1, 0, v.ry)
  const conZoom = ({ k, lx, ly }, c = { kx: 1, ky: 1, tx: 0, ty: 0 }) => ({ kx: c.kx / k, ky: c.ky / k, tx: (c.tx - lx - medio() * (1 - k)) / k, ty: (c.ty - ly - centro * (1 - k)) / k })
  const marcar = (v, c, calma = 1, M = matriz(v), abierto = null) => sola?.marca?.(piezas[0], { x: medio(), y: centro, lejos: LEJOS, corrido: conZoom(v, c) }, M, sinEscala(v), v, quieto ? 0 : calma, abierto)
  // En el vuelo, el libro lo lleva el navegador y lo que se dibuja aquí siempre va un
  // pelo por detrás: se descolgaba. Así que el lienzo vuela igual que el libro, por
  // el mismo camino, y dentro de él solo se dibuja lo que gira.
  const enPantalla = v => { const w = 1 - v.z / LEJOS; return { x: medio() + v.x / w * v.k + v.lx, y: centro + v.y / w * v.k + v.ly, sx: v.sx / w * v.k, sy: v.sy / w * v.k } }
  const correr = (v, r) => { const p = enPantalla(v), kx = p.sx / r.sx, ky = p.sy / r.sy; return { kx, ky, tx: p.x - kx * r.x, ty: p.y - ky * r.y } }
  const enCss = c => `translate(${c.tx}px, ${c.ty}px) scale(${c.kx}, ${c.ky})`
  function llevarMarca(abrir, anims, tiempo) {
    marcar(enVuelo(0))
    const lienzo = raiz.querySelector('.marca-viva')
    if (!lienzo) return
    const este = vuelo, de = este.de[0], a = este.a[0], r = enPantalla(abrir ? a : de)
    const pasos = Array.from({ length: PASOS + 1 }, (_, j) => correr(volando(de, a, curva(j / PASOS)), r))
    lienzo.style.transform = abrir ? '' : enCss(pasos[PASOS])
    anims.push(lienzo.animate(pasos.map(c => ({ transform: enCss(c) })), tiempo))
    const pintar = fin => {
      if (vuelo !== este) return
      const k = fin === true ? 1 : entre(0, (este.reloj.currentTime || 0) / este.dura, 1), n = Math.min(PASOS - 1, Math.floor(k * PASOS)), f = k * PASOS - n, c = {}
      for (const e in pasos[0]) c[e] = mez(pasos[n][e], pasos[n + 1][e], f)
      // Al guardarlo, que llegue ya quieto a su sitio.
      marcar(volando(de, a, curva(k)), c, abrir ? 1 : 1 - curva(k))
      if (k < 1) requestAnimationFrame(pintar)
    }
    este.rematarMarca = () => pintar(true)
    pintar()
  }
  const seVe = w => -w.m31 * w.m41 - w.m32 * w.m42 + w.m33 * (LEJOS - w.m43) > 0
  const oscurecer = (x, os) => { if (x.os !== os) x.f.style.setProperty('--os', x.os = os) }

  const apartar = x => { if (x.vista) { x.vista = false; x.f.style.opacity = 0 } }
  function pintarHoja(x, w, v, sombra, orden) {
    const mira = seVe(w)
    if (mira !== x.vista) x.f.style.opacity = mira ? '' : 0
    if (mira) { x.f.style.transform = proyectar(w, v); if (x.velo) { const o = sombra.toFixed(2); if (x.os !== o) x.velo.style.opacity = x.os = o } else oscurecer(x, sombra.toFixed(2)) }
    if (x.z !== orden) x.f.style.zIndex = x.z = orden
    x.vista = mira
  }
  function poner(l, v, conSombra = true) {
    const M = matriz(v), os = v.os.toFixed(2)
    // Al abrirse, el centro pasa de ser el del libro a ser el lomo.
    if (v.abierto) M.translateSelf(l.W / 2 * v.abierto, 0, 0)
    const G = v.abierto ? libreta.geometria(l, v.va) : null
    if (!vuelo && !G) marcar(v)
    for (const x of l.caras) {
      const w = M.multiply(G?.[x.va] ? G[x.va].multiply(x.m) : x.m), mira = seVe(w)
      // Las de espaldas, a cero y a mano: `backface-visibility` falla en Safari con
      // estas matrices. Siguen dibujadas, y al asomar no hay que pintarlas.
      if (mira !== x.vista) x.f.style.opacity = mira ? '' : 0
      if (mira || x.vista !== false) x.f.style.transform = proyectar(w, v)
      x.vista = mira
      if (mira && conSombra) oscurecer(x, os)
      const orden = G ? { lomo: 1, tapa: 5 }[x.va] || 2 : ''
      if (orden !== (x.orden ?? '')) x.f.style.zIndex = x.orden = orden
    }
    if (G) libreta.pintar(G, pasa && { lado: pasa.lado, f: pasa.f }, (x, suya, sombra, orden) => pintarHoja(x, M.multiply(suya), v, sombra, orden), apartar, { M, v, centro, medio: medio(), lejos: LEJOS })
    // Después de las hojas, que son las que lo tapan.
    if (G && !vuelo) marcar(v, undefined, 1, M, { corre: l.W / 2 * v.abierto, de: cerrado => libreta.marca(G, l, pasa, cerrado) })
    // En la franja no se pisan: se quedan en el orden que traían de la ruleta.
    if (v.enFranja) return
    const z = Math.round((1000 + v.z) / 4)
    if (z !== l.z) l.e.style.zIndex = l.z = z
    l.brillo.style.transform = `translateX(${(-v.ry * 1.6).toFixed(1)}%)`
  }

  // Lo que se cuenta del libro, el número y el color de fondo.
  function contar() {
    const i0 = Math.round(pos), fr = pos - i0, suelo = Math.floor(pos), k = pos - suelo
    fondo.style.background = `color-mix(in srgb, ${fondoDe(mod(suelo + 1))} ${(k * 100).toFixed(1)}%, ${fondoDe(mod(suelo))})`
    if (mod(i0) !== escrito) { escrito = mod(i0); alPasar(escrito) }
    // La barra de la hora, con el color del que está delante y ya parado.
    if ((fase === 'abriendo' || fase === 'abierta') && Math.abs(fr) < .02 && escrito !== barra) { barra = escrito; ponerBarraDeFicha(fondoDe(barra)) }
    pie.style.opacity = Math.max(0, 1 - Math.abs(fr) * 2.6) * (1 - g)
    pie.style.transform = `translateX(${-fr * 90}px)`
    pie.style.pointerEvents = g > .5 ? 'none' : ''
    num.style.transform = `translateX(${-fr * innerWidth * .9}px)`
    pista.style.opacity = (sola ? 1 : g * .85) * entre(0, 1 - (zoom.k - 1) * 4, 1)
  }
  function sombrear(l, P) {
    l.sombra.style.transform = proyectar(new DOMMatrix().translateSelf(P.x, alto / 2 + 22 + (sola?.bajo?.(l) || 0), P.z).rotateAxisAngleSelf(1, 0, 0, 90), P)
    l.sombra.style.opacity = (1 - g * P.delante * .6) * (1 - (P.abierto || 0))
  }
  function dibujar(ahora) {
    contar()
    const meneo = Math.sin((ahora - base) / 1500) * 5
    piezas.forEach((l, i) => {
      const P = abrirse(l, enRuleta(l, i, meneo))
      sombrear(l, P)
      if (falta) { const v = { os: P.os }; for (const n of EJES) v[n] = P[n] + resto[i][n] * falta; poner(l, v) } else poner(l, P)
    })
  }

  // ── Abierto ──
  function pasarHoja(lado) {
    if (!libreta || !abierto || ab < .6) return
    if (pasa) { cola = entre(-3, cola + lado, 3); return }
    if (!libreta.puede(lado)) return
    pasa = { lado, f: 0, de: 0, a: 1, t: 0 }
  }
  function moverLibro(dt) {
    const va = abierto ? 1 : 0
    // Con una hoja en el aire no se cierra: primero se posa.
    if (ab !== va && !(pasa && !abierto)) {
      ab = quieto ? va : entre(0, ab + (va - ab > 0 ? dt : -dt) / ABRIR, 1)
      if (!ab) { libreta.esconder(apartar); pasa = null; cola = 0; ladeo = cabeceo = 0 }
    }
    if (!ab) return
    libreta.avanzar(1 - Math.exp(-5 * dt))
    if (!dedo) { const e = Math.exp(-5 * dt); ladeo *= e }
    if (pasa && pasa.t != null) {
      pasa.t = quieto ? 1 : Math.min(1, pasa.t + dt / (PASAR * Math.max(.35, Math.abs(pasa.a - pasa.de)) * (cola ? .6 : 1)))
      pasa.f = mez(pasa.de, pasa.a, pasa.suelta ? curva(pasa.t) : suave(pasa.t))
      if (pasa.t >= 1) {
        if (pasa.a) libreta.asentar(pasa.lado)
        pasa = null
        alAbrirLibro?.()
      }
    }
    if (!pasa && cola && libreta.puede(Math.sign(cola))) { const lado = Math.sign(cola); cola -= lado; pasarHoja(lado) }
  }

  function cuadro(ahora) {
    const dt = Math.min(.034, (ahora - antes) / 1000); antes = ahora
    if (libreta) moverLibro(dt)
    if (abrirLuego && !falta) api.abrirLibro(true)
    if (guardarLuego && !ab) { guardarLuego = false; api.cerrar(); return }
    if (!dedo && !pellizco) {
      if (meta != null) { vel += ((meta - pos) * 90 - vel * 17) * dt; pos += vel * dt }
      if (cogido) { yaw += vy * dt; pitch += vp * dt; vy *= Math.exp(-2.2 * dt); vp *= Math.exp(-5 * dt); pitch *= Math.exp(-1.5 * dt) }
      else if (g > 0) yaw *= Math.exp(-6 * dt)
    }
    g += ((cogido ? 1 : 0) - g) * (1 - Math.exp(-8 * dt)); if (!cogido && g < .002) g = 0
    if (!cogido) hacia = SIN_ZOOM
    if (!pellizco && zoom !== hacia) {
      const e = 1 - Math.exp(-12 * dt), z = { k: mez(zoom.k, hacia.k, e), lx: mez(zoom.lx, hacia.lx, e), ly: mez(zoom.ly, hacia.ly, e) }
      zoom = Math.abs(z.k - hacia.k) < .0005 && Math.hypot(z.lx - hacia.lx, z.ly - hacia.ly) < .1 ? hacia : z
    }
    falta *= Math.exp(-7 * dt); if (falta < .002) falta = 0
    dibujar(ahora)
    pedido = requestAnimationFrame(cuadro)
  }
  const seguir = () => { cancelAnimationFrame(pedido); antes = performance.now(); pedido = requestAnimationFrame(cuadro) }

  // ── El vuelo ──
  // Todo el camino de un sitio a otro, en pasos, para cada cara que llegue a verse.
  const camino = (de, a) => piezas.map((l, i) => {
    const pasos = Array.from({ length: PASOS + 1 }, (_, j) => {
      const v = volando(de[i], a[i], curva(j / PASOS))
      return { v, M: matriz(v) }
    })
    return l.caras.map(x => {
      const ve = [], cuadros = pasos.map(({ v, M }) => { const w = M.multiply(x.m); ve.push(seVe(w)); return proyectar(w, v) })
      return ve.includes(true) ? { cuadros, ve } : null
    })
  })
  const volando = (de, a, e) => { const v = entreDos(de, a, e); v.z += Math.sin(e * Math.PI) * 60; return v }
  const enVuelo = i => {
    return volando(vuelo.de[i], vuelo.a[i], curva(entre(0, (vuelo.reloj.currentTime || 0) / vuelo.dura, 1)))
  }
  const parar = () => { for (const x of vuelo.anims) x.cancel(); vuelo = null }
  function volar(de, a, abrir, hecho, alLlegar) {
    const dura = quieto ? 1 : abrir ? IDA : VUELTA, anims = [], tiempo = { duration: dura, easing: 'linear' }
    // Cada cosa se queda ya con su valor final puesto; la animación lo tapa.
    const fundir = (el, cuadros, mas) => { const x = el.animate(cuadros.map(([opacity, offset]) => ({ opacity, offset })), { duration: dura, easing: CURVA, ...mas }); anims.push(x); return x }
    const ahora = el => +getComputedStyle(el).opacity
    const fin = abrir ? 1 : 0
    // Primero lo que se lee y luego lo que se escribe.
    const tenia = [fondo, velo, equis, num, ...(sola ? [pista] : []), ...raiz.querySelectorAll('.vit-lapiz, .vit-leer'), ...piezas.flatMap(l => [l.sombra.firstElementChild, l.brillo, l.pliegue])].map(el => [el, ahora(el)])
    const pieTenia = ahora(pieza), tapas = cantos ? piezas.map(l => ahora(l.tapa)) : []
    piezas.forEach((l, i) => {
      l.caras.forEach((x, k) => {
        const c = hecho[i][k]
        if (c) {
          anims.push(x.f.animate(c.cuadros.map(transform => ({ transform })), tiempo))
          // Asoma o se esconde a mitad de camino, de golpe: está de canto.
          if (c.ve.includes(false)) anims.push(x.f.animate(c.ve.map(v => ({ opacity: v ? 1 : 0, easing: 'step-end' })), tiempo))
        }
        if (x.portada || x.tapa) {
          const tenia = x.os || 0
          oscurecer(x, a[i].os.toFixed(2))
          anims.push(x.f.animate([{ opacity: tenia }, { opacity: x.os }], { duration: dura, easing: CURVA, pseudoElement: '::after' }))
        }
      })
      poner(l, a[i], abrir)
      // Al botón van todos al mismo sitio, y el que se queda es el primero.
      if (!abrir && i && sitioDe(i) === sitioDe(0)) { fundir(l.e, [[1, 0], [1, .45], [0, .9], [0, 1]]).effect.updateTiming({ fill: 'forwards' }) }
      if (cantos) { l.tapa.style.opacity = 1 - fin; fundir(l.tapa, abrir ? [[tapas[i], 0], [0, .4], [0, 1]] : [[tapas[i], 0], [tapas[i], .6], [1, 1]]) }
    })
    // El acabado de la portada de la ficha y sus esquinas, que no aparezcan de golpe.
    if (sola) {
      const { relieve, W } = piezas[0], cara = relieve.parentElement, caja = sitioDe(0), r = caja ? `${parseFloat(getComputedStyle(caja).borderRadius) * W / (caja.offsetWidth || W)}px` : '0px'
      const tenia = ahora(relieve), era = getComputedStyle(cara).borderRadius
      relieve.style.opacity = 1 - fin; cara.style.borderRadius = abrir ? '' : r
      fundir(relieve, abrir ? [[tenia, 0], [0, .6], [0, 1]] : [[tenia, 0], [tenia, .4], [1, 1]])
      anims.push(cara.animate(abrir ? [{ borderRadius: era }, { borderRadius: '0px' }] : [{ borderRadius: era }, { borderRadius: r }], { duration: dura, easing: CURVA }))
    }
    let reloj
    for (const [el, o] of tenia) { el.style.opacity = fin; reloj ||= fundir(el, [[o, 0], [fin, 1]]); if (el !== fondo) fundir(el, [[o, 0], [fin, 1]]) }
    pieza.style.opacity = fin
    fundir(pieza, abrir ? [[pieTenia, 0], [pieTenia, .7], [1, 1]] : [[pieTenia, 0], [0, .5], [0, 1]])
    vuelo = { de, a, dura, reloj, anims }
    if (sola?.marca) llevarMarca(abrir, anims, tiempo)
    reloj.onfinish = () => { vuelo?.rematarMarca?.(); vuelo = null; alLlegar(anims) }
  }
  const alAbrirse = () => { fase = 'abierta'; base = performance.now(); if (!parado) seguir() }
  // Se toca a medio abrir: sigue desde donde va, y se va colocando sola.
  function interrumpir() {
    if (fase !== 'abriendo' || !vuelo) return
    resto = piezas.map((l, i) => { const v = enVuelo(i), P = enRuleta(l, i), r = {}; for (const n of EJES) r[n] = v[n] - P[n]; return r })
    falta = 1
    for (const x of vuelo.anims) if (x.effect.getKeyframes()[0].transform || x.effect.target.dataset.cara) x.cancel()
    vuelo.reloj.onfinish = null
    vuelo = null
    alAbrirse()
    dibujar(base)
  }

  const esconder = () => { delete raiz.dataset.ve; sola?.recoger?.(); if (!sola) delete document.documentElement.dataset.vitrina }
  // Puesta encima de la franja, ya dibujada y con el camino calculado.
  let preparada = 0, salida = null, rematar = null
  const colocar = () => {
    montar()
    pos = vel = meta = yaw = pitch = vy = vp = falta = 0; zoom = hacia = SIN_ZOOM; g = sola ? 1 : 0; cogido = !!sola; escrito = barra = -1
    contar()
    const de = piezas.map(enFranja), a = piezas.map((l, i) => enRuleta(l, i))
    piezas.forEach((l, i) => { l.caras.forEach(x => { x.vista = null }); poner(l, de[i]); sombrear(l, a[i]); if (l.tapa) l.tapa.style.opacity = 1 })
    for (const el of [fondo, velo, equis, num, pieza, pista, ...raiz.querySelectorAll('.vit-lapiz, .vit-leer'), ...piezas.flatMap(l => [l.sombra.firstElementChild, l.brillo, l.pliegue])]) el.style.opacity = 0
    if (sola) {
      const { relieve, W } = piezas[0], caja = sitioDe(0)
      relieve.style.opacity = 1
      relieve.parentElement.style.borderRadius = caja ? `${parseFloat(getComputedStyle(caja).borderRadius) * W / (caja.offsetWidth || W)}px` : ''
    }
    salida = { de, a, hecho: camino(de, a) }
  }
  const ir = n => { interrumpir(); if (!cogido && N > 1) meta = Math.round(meta ?? pos) + n }
  const soltar = () => { cogido = false; yaw = ((yaw + 180) % 360 + 360) % 360 - 180 }

  // ── Los dedos ──
  const posar = (x, y, mas) => { const n = performance.now(); dedo = { x, y, x0: x, y0: y, n, t0: n, v: 0, w: 0, ...mas } }
  // Dónde están los dos dedos, desde el centro del libro, y cuánto se separan.
  const entreDedos = () => {
    const [a, b] = [...dedos.values()]
    return { x: (a.x + b.x) / 2 - medio(), y: (a.y + b.y) / 2 - centro, lejos: Math.max(24, Math.hypot(a.x - b.x, a.y - b.y)) }
  }
  // Sin pasarse de grande ni de chico, y sin que el libro se vaya de la pantalla.
  const caber = ({ k, lx, ly }) => {
    k = entre(1, k, ZOOM_MAX)
    if (k < 1.04) return SIN_ZOOM
    const m = medidas[mod(Math.round(pos))], e = abierto ? escalaAbierto(m) : .6, x = (k - 1) * m.W * e, y = (k - 1) * m.H * (abierto ? e / 2 : .6)
    return { k, lx: entre(-x, lx, x), ly: entre(-y, ly, y) }
  }
  const pellizcar = () => {
    if (dedo?.hoja) soltarHoja(0)
    dedo = null
    vy = vp = vel = 0
    // En la ruleta, pellizcar es coger el de delante.
    if (!cogido) { cogido = true; meta = Math.round(pos) }
    pellizco = { ...entreDedos(), zoom }
  }
  const alPosar = ev => {
    // Un dedo del que no se supo que se levantaba no puede quedarse contando.
    if (ev.isPrimary) { dedos.clear(); pellizco = dedo = null }
    if (ev.target.closest('button') || (fase !== 'abierta' && fase !== 'abriendo') || parado || dedos.size > 1) return
    interrumpir()
    raiz.setPointerCapture(ev.pointerId)
    dedos.set(ev.pointerId, { x: ev.clientX, y: ev.clientY })
    if (dedos.size === 2) pellizcar(); else posar(ev.clientX, ev.clientY)
  }
  // Con el libro abierto, el dedo pasa la hoja. De cerca, lo corre.
  function llevarAbierto(dx, dy) {
    if (zoom.k > 1.04) { const z = { k: zoom.k, lx: zoom.lx + dx, ly: zoom.ly + dy }; zoom = hacia = caber(z); dedo.movido = true; return }
    const X = dedo.x - dedo.x0, Y = dedo.y - dedo.y0
    if (!dedo.para) {
      if (Math.hypot(X, Y) < 8) return
      dedo.para = Math.abs(X) > Math.abs(Y) ? 'hoja' : 'ladear'
      dedo.desde = dedo.x
    }
    if (dedo.para === 'ladear') { cabeceo = entre(-22, cabeceo - dy * .2, 34); ladeo = entre(-20, ladeo + dx * .12, 20); return }
    const lado = X < 0 ? 1 : -1
    if (!dedo.hoja && !pasa && libreta.puede(lado)) { pasa = { lado, f: 0 }; dedo.hoja = true; dedo.desde = dedo.x }
    if (dedo.hoja) { const l = piezas[0]; pasa.f = entre(0, (dedo.desde - dedo.x) * pasa.lado / (l.W * escalaAbierto(l) * 1.5), 1) }
  }
  const soltarHoja = v => {
    if (!pasa || pasa.t != null) return
    const sigue = Math.abs(v) > 250 ? v * pasa.lado < 0 : pasa.f > .4
    Object.assign(pasa, { de: pasa.f, a: sigue ? 1 : 0, t: 0, suelta: true })
  }
  const alMover = ev => {
    const este = dedos.get(ev.pointerId)
    if (!este) return
    este.x = ev.clientX; este.y = ev.clientY
    if (pellizco) {
      // Lo que había entre los dos dedos sigue entre ellos.
      const { x, y, lejos } = entreDedos(), { zoom: z } = pellizco, k = ceder(z.k * lejos / pellizco.lejos), c = k / z.k
      zoom = hacia = { k, lx: x - c * (pellizco.x - z.lx), ly: y - c * (pellizco.y - z.ly) }
      return
    }
    if (!dedo) return
    // El dedo que queda tras un pellizco no gira el libro hasta que se mueve a propósito.
    if (dedo.queda) { if (Math.hypot(este.x - dedo.x0, este.y - dedo.y0) > 14) posar(este.x, este.y, { movido: true }); return }
    const dx = ev.clientX - dedo.x, dy = ev.clientY - dedo.y, n = performance.now(), dt = Math.max(1, n - dedo.n) / 1000
    Object.assign(dedo, { x: ev.clientX, y: ev.clientY, n, v: mez(dedo.v, dx / dt, .5), w: mez(dedo.w, dy / dt, .5) })
    if (abierto) return llevarAbierto(dx, dy)
    if (cogido) { yaw += dx * .55 / zoom.k; pitch = entre(-38, pitch - dy * .3 / zoom.k, 38) } else if (N > 1) pos -= dx / paso()
  }
  // Con el ratón, la rueda; en un portátil, el pellizco del panel llega igual.
  const alRodar = ev => {
    ev.preventDefault()
    if (!cogido || fase !== 'abierta' || parado || pellizco) return
    const pasa = ev.deltaY * (ev.deltaMode ? 16 : 1), k = entre(1, hacia.k * Math.exp(-entre(-120, pasa, 120) * (ev.ctrlKey ? .01 : .002)), ZOOM_MAX)
    const x = ev.clientX - medio(), y = ev.clientY - centro, c = k / hacia.k
    hacia = caber({ k, lx: x - c * (x - hacia.lx), ly: y - c * (y - hacia.ly) })
  }
  const alSoltar = ev => {
    if (!dedos.delete(ev.pointerId)) return
    if (pellizco) {
      pellizco = null
      hacia = caber(zoom)
      const [queda] = dedos.values()
      if (queda) posar(queda.x, queda.y, { queda: true })
      return
    }
    if (!dedo) return
    const { x, y, x0, y0, n, t0, v: v0, w: w0 } = dedo, ahora = performance.now(), tarde = ahora - n > 90
    const v = tarde ? 0 : v0, w = tarde ? 0 : w0, toca = ev.type === 'pointerup' && !dedo.queda && !dedo.movido && Math.hypot(x - x0, y - y0) < 7 && ahora - t0 < 350
    const hoja = dedo.hoja
    dedo = null
    if (abierto) { if (hoja) soltarHoja(v); else if (toca) pasarHoja(x0 > medio() ? 1 : -1); return }
    if (toca && sola) { if (!ab) sola.alTocar() }
    else if (toca) {
      const m = medidas[mod(Math.round(pos))]
      if (cogido) soltar()
      else if (Math.abs(x0 - medio()) < m.W * .62 && Math.abs(y0 - centro) < m.H * .62) { cogido = true; vy = vp = 0 }
      else if (y0 < centro + alto / 2 + 20) ir(x0 > medio() ? 1 : -1)
    } else if (cogido) { vy = v * .55 / zoom.k; vp = -w * .2 / zoom.k } else if (N > 1) { vel = -v / paso(); meta = Math.round(pos + entre(-1.6, vel * .22, 1.6)) }
  }
  const alPulsar = ev => { if (parado || (fase !== 'abierta' && fase !== 'abriendo')) return; if (abierto) { if (ev.key === 'ArrowRight') pasarHoja(1); else if (ev.key === 'ArrowLeft') pasarHoja(-1) } else if (ev.key === 'ArrowRight') ir(1); else if (ev.key === 'ArrowLeft') ir(-1) }
  // La franja aparece debajo y, ya pintada, se quita lo de encima. A la vez, o al
  // revés, se veía un instante el hueco vacío.
  const llegar = (anims = []) => {
    fase = 'cerrada'
    rematar = () => { cancelAnimationFrame(pedido); rematar = null; esconder(); for (const x of anims) x.cancel() }
    alTerminar()
    pedido = requestAnimationFrame(() => { pedido = requestAnimationFrame(() => { pedido = requestAnimationFrame(() => rematar?.()) }) })
  }
  const alCambiarTamano = () => {
    if (fase === 'cerrada') return
    if (vuelo) { vuelo.reloj.onfinish = null; parar() }
    if (fase === 'cerrando') return llegar()
    if (fase === 'abriendo') alAbrirse()
    falta = 0
    montar()
    soltarHoja(0)
    dedos.clear(); pellizco = dedo = null
    zoom = hacia = caber(hacia)
    dibujar(performance.now())
  }
  raiz.addEventListener('pointerdown', alPosar)
  raiz.addEventListener('pointermove', alMover)
  raiz.addEventListener('pointerup', alSoltar)
  raiz.addEventListener('pointercancel', alSoltar)
  raiz.addEventListener('wheel', alRodar, { passive: false })
  window.addEventListener('keydown', alPulsar)
  window.addEventListener('resize', alCambiarTamano)

  const api = {
    // El libro abierto: se le da cuando está preparado y se abre o se cierra.
    // `alPasar`: ha caído una hoja.
    ponerLibreta(x, alPasar) {
      if (libreta) { libreta.quitar(); ab = 0; abierto = false; pasa = null; cola = 0 }
      libreta = x; alAbrirLibro = alPasar
      if (!x) return
      x.montar(piezas[0].e); x.medir(piezas[0])
    },
    forma: () => { const l = piezas[0]; return (l.W - l.s) / (l.H - 2 * l.s) },
    abrirLibro(si) {
      abrirLuego = false
      if (!libreta || abierto === si) return
      // Aún está saliendo de su sitio: se abre en cuanto llegue.
      if (si && (fase !== 'abierta' || falta)) { abrirLuego = fase === 'abriendo' || !!falta; return }
      abierto = si; cola = 0
      hacia = SIN_ZOOM
      soltarHoja(0)
      dedo = null; vy = vp = 0
      // Por el camino corto, aunque se le hayan dado varias vueltas.
      yaw = ((yaw + 180) % 360 + 360) % 360 - 180
    },
    // Ya se ven las páginas.
    seLee: () => abierto && ab > .6,
    redibujar() { if (fase === 'abierta') dibujar(performance.now()) },
    // Al posar el dedo: se dibuja sin que se vea, y para cuando se levanta las
    // caras ya están pintadas. Si no se llega a abrir, se quita.
    preparar() {
      if (fase !== 'cerrada') return
      rematar?.()
      raiz.dataset.ve = 'casi'
      colocar()
      clearTimeout(preparada)
      preparada = setTimeout(() => { if (fase === 'cerrada') esconder() }, 900)
    },
    // Sale del sitio exacto de la franja, que se esconde en este mismo momento.
    // `directa`: sin vuelo, porque ya estaba abierta y han cambiado los libros.
    abrir(directa = false) {
      guardarLuego = false
      if (fase === 'abierta' || fase === 'abriendo') return
      rematar?.()
      clearTimeout(preparada)
      // La barra de abajo se queda detrás aunque se abra una ficha encima.
      if (!sola) document.documentElement.dataset.vitrina = ''
      // Vuelta a abrir cuando aún se estaba cerrando: sigue desde donde va.
      if (fase === 'cerrando') {
        if (sola) { g = 1; cogido = true }
        const de = piezas.map((_, i) => enVuelo(i)), a = piezas.map((l, i) => enRuleta(l, i)), viejo = vuelo
        fase = 'abriendo'; barra = -1
        viejo.reloj.onfinish = null
        const hecho = camino(de, a)
        volar(de, a, true, hecho, alAbrirse)
        for (const x of viejo.anims) x.cancel()
        contar()
        return
      }
      if (raiz.dataset.ve !== 'casi') colocar()
      raiz.dataset.ve = 'si'
      fase = 'abriendo'
      volar(salida.de, salida.a, true, salida.hecho, alAbrirse)
      contar()
      if (directa) vuelo.reloj.finish()
      if (directa) for (const x of raiz.getAnimations({ subtree: true })) x.finish()
    },
    cerrar() {
      if (fase !== 'abierta' && fase !== 'abriendo') return
      abrirLuego = false
      // Abierto no cabe en su sitio: primero se cierra.
      if (ab) { api.abrirLibro(false); guardarLuego = true; return }
      dedos.clear(); pellizco = dedo = null
      cancelAnimationFrame(pedido)
      const viejo = vuelo
      if (cogido) soltar()
      const meneo = Math.sin((performance.now() - base) / 1500) * 5
      const de = piezas.map((l, i) => {
        if (viejo) return enVuelo(i)
        const P = enRuleta(l, i, meneo)
        if (falta) for (const n of EJES) P[n] += resto[i][n] * falta
        return P
      })
      const a = piezas.map(enFranja)
      fase = 'cerrando'
      if (viejo) viejo.reloj.onfinish = null
      volar(de, a, false, camino(de, a), llegar)
      if (viejo) for (const x of viejo.anims) x.cancel()
      pos = Math.round(mod(pos + .5) - .5); meta = pos; vel = g = yaw = pitch = falta = 0; zoom = hacia = SIN_ZOOM
      ponerBarraDeFicha(sola?.barra() ?? null)
    },
    // Con algo encima (la ficha de un libro, el editor) no se dibuja nada.
    parar(si) {
      if (si === parado) return
      parado = si
      if (si && pellizco) hacia = caber(zoom)
      soltarHoja(0)
      dedos.clear(); pellizco = dedo = null
      if (fase !== 'abierta') return
      if (si) { cancelAnimationFrame(pedido); antes = performance.now(); return }
      base += performance.now() - antes
      barra = -1
      seguir()
    },
    quitar() {
      cancelAnimationFrame(pedido); clearTimeout(preparada)
      if (vuelo) { vuelo.reloj.onfinish = null; parar() }
      const estaba = fase !== 'cerrada'
      fase = 'cerrada'
      esconder()
      raiz.removeEventListener('pointerdown', alPosar); raiz.removeEventListener('pointermove', alMover)
      raiz.removeEventListener('pointerup', alSoltar); raiz.removeEventListener('pointercancel', alSoltar); raiz.removeEventListener('wheel', alRodar)
      window.removeEventListener('keydown', alPulsar); window.removeEventListener('resize', alCambiarTamano)
      if (!sola || estaba) ponerBarraDeFicha(sola?.barra() ?? null)
    },
  }
  return api
}
