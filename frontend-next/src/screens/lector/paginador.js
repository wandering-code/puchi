import { LLEGADA, enCss } from '../../ui/curvas'
import { levantarPanel, medir, paginaDe, primero } from './panel'
import { cajasDe, enPunto, palabra, parrafo, textoDe } from './seleccion'

// Reparte un EPUB en páginas del tamaño de la pantalla y las pasa con el dedo.
//
// El EPUB viene en documentos (normalmente, un capítulo cada uno). Cada uno va en
// su panel, con las columnas de CSS: una columna es una página, y siguen hacia la
// derecha. El siguiente y el anterior están ya puestos a los lados, así que pasar
// de capítulo es el mismo movimiento que pasar de página.
//
// Cada panel lleva su shadow root: los estilos del libro no salen de él y los de
// la app no entran.
//
// Dónde se está es (documento, carácter), nunca un número de pantalla: al cambiar
// la letra o girar el móvil se vuelve al mismo sitio del texto.
const PULSAR = 420, AGARRE = 30
const TIRA = 9, CUANTO = .22, SOLTAR = .35
const entre = (a, x, b) => Math.max(a, Math.min(b, x))
const MOVER = `transform ${enCss(LLEGADA)}`

// `docs`: cuántos hay. `cargar(n)`: promesa de { html, css, clase, lengua, anclas }.
// `urlDe(imagen)`. `medidas()`: lo que necesita `fijo`.
// Avisa con alPasar({ doc, car, pagina, paginas, leyendo, final }), alTocar(),
// alEnlace(doc, ancla), alLimite(lado) y alElegir(lo elegido, o null).
export function crearPaginador({ caja, docs, cargar, urlDe, medidas, alPasar, alTocar, alEnlace, alLimite, alElegir = () => {} }) {
  const pista = document.createElement('div')
  pista.style.cssText = 'position:absolute;inset:0;'
  caja.append(pista)
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches
  let m = medidas(), act = null, sig = null, ant = null, pagina = 0, dedo = null, vez = 0, vivo = true
  // Dónde se está, aunque cambie el reparto: solo lo mueve pasar de página o ir a otro sitio.
  let ancla = { doc: 0, car: 0 }
  let pendiente = 0, saltando = false, limpieza = 0
  const donde = () => act.x + pagina * m.ancho

  // ── Un panel (panel.js) ──
  async function levantar(n) {
    const host = document.createElement('div')
    host.style.visibility = 'hidden'
    const p = await levantarPanel({ n, host, datos: await cargar(n), urlDe, m: () => m, montar: () => pista.append(host), tarde: () => { if (vivo) recolocar() } })
    vestir(p)
    return p
  }
  // Con su papel debajo de todas las páginas: las fotos se funden con él.
  const vestir = p => { pintar(p); p.host.style.width = `${p.paginas * m.ancho}px`; p.host.style.height = `${m.alto}px`; p.host.style.background = m.papel }

  // ── Lo subrayado y lo que se está eligiendo ──
  // `elegido`: { p, a, b, id }. Con `id`, es uno que ya estaba y no se estira.
  let subrayados = [], elegido = null
  const barra = (p, clase, c, color = '') => { const i = document.createElement('i'); i.className = clase; i.style.cssText = `left:${c.x - 1}px;top:${c.y}px;width:${c.fx - c.x + 2}px;height:${c.fy - c.y}px;background:${color}`; p.raiz.append(i) }
  function pintar(p) {
    for (const x of p.raiz.querySelectorAll('.subrayado, .connota')) x.remove()
    for (const s of subrayados) {
      if (s.doc !== p.n) continue
      const cajas = cajasDe(p, s.car, s.fin), u = cajas[cajas.length - 1]
      for (const c of cajas) barra(p, 'subrayado', c, `var(--lec-m-${s.color || 'amarillo'})`)
      // Un punto donde acaba: tiene nota.
      if (s.note && u) { const i = document.createElement('i'); i.className = 'connota'; i.style.left = `${u.fx}px`; i.style.top = `${u.y}px`; p.raiz.append(i) }
    }
  }
  function pintarElegido() {
    for (const p of [act, sig, ant, elegido?.p]) if (p) for (const x of p.raiz.querySelectorAll('.elegido, .tirador')) x.remove()
    if (!elegido) return
    const { p, a, b, id } = elegido, cajas = elegido.cajas = cajasDe(p, a, b)
    for (const c of cajas) barra(p, 'elegido', c)
    if (id || !cajas.length) return
    for (const [de, c, x] of [['a', cajas[0], cajas[0].x - 1], ['b', cajas[cajas.length - 1], cajas[cajas.length - 1].fx - 1]]) {
      const i = document.createElement('i')
      i.className = 'tirador'; i.dataset.de = de
      i.style.cssText = `left:${x}px;top:${c.y}px;height:${c.fy - c.y}px`
      p.raiz.append(i)
    }
  }
  const elegir = x => { elegido = x; pintarElegido() }
  const soltarElegido = () => { if (elegido) { elegir(null); alElegir(null) } }
  const contarElegido = () => {
    const { p, a, b, id } = elegido, o = p.doc.getBoundingClientRect(), aqui = elegido.cajas.filter(c => c.pag === pagina)
    if (!aqui.length) return soltarElegido()
    alElegir({ id, doc: p.n, car: a, fin: b, texto: textoDe(p, a, b), arriba: o.top + aqui[0].y, abajo: o.top + aqui[aqui.length - 1].fy })
  }
  const subrayadoEn = car => subrayados.find(s => s.doc === act.n && s.car <= car && car < s.fin)
  // El extremo que se coge: de, dónde está ahora en la pantalla.
  const tiradorEn = (x, y) => {
    if (!elegido || elegido.id || !elegido.cajas.length) return null
    const o = elegido.p.doc.getBoundingClientRect(), { cajas } = elegido, c = cajas[0], f = cajas[cajas.length - 1]
    const sitios = [{ de: 'a', x: o.left + c.x, y: o.top + c.y, medio: o.top + (c.y + c.fy) / 2 }, { de: 'b', x: o.left + f.fx, y: o.top + f.fy, medio: o.top + (f.y + f.fy) / 2 }]
    const lejos = s => Math.hypot(x - s.x, y - s.y - (s.de === 'a' ? -7 : 7))
    sitios.sort((p, q) => lejos(p) - lejos(q))
    return lejos(sitios[0]) < AGARRE ? sitios[0] : null
  }
  function mantener(d) {
    if (dedo !== d || d.va || saltando || !act) return
    const car = enPunto(act, pagina, d.x0, d.y)
    if (car == null) return
    const ya = subrayadoEn(car)
    d.elige = true
    alElegir(null)
    navigator.vibrate?.(8)
    try { caja.setPointerCapture(d.id) } catch { /* sigue valiendo */ }
    if (ya) return elegir({ p: act, a: ya.car, b: ya.fin, id: ya.id })
    const [a, b] = parrafo(act, car)
    // Si se arrastra sin soltar, cuenta desde la palabra que se ha tocado.
    d.quieto = palabra(act, car)
    elegir({ p: act, a, b })
  }
  function estirar(d, x, y) {
    if (!elegido || elegido.p !== act) return
    const car = enPunto(act, pagina, x + (d.ox || 0), y + (d.oy || 0), 1e6)
    if (car == null) return
    const [a, b] = palabra(act, car), [qa, qb] = d.quieto
    const nuevo = [Math.min(a, qa), Math.max(b, qb)]
    if (nuevo[0] !== elegido.a || nuevo[1] !== elegido.b) elegir({ p: act, a: nuevo[0], b: nuevo[1] })
    // En una esquina, al rato, pasa la página y se sigue eligiendo.
    const r = caja.getBoundingClientRect(), fin = x > r.right - 44 && y > r.bottom - m.abajo - 54, inicio = x < r.left + 44 && y < r.top + m.arriba + 54
    const lado = fin && pagina < act.paginas - 1 ? 1 : inicio && pagina > 0 ? -1 : 0
    if (lado !== (d.esquina || 0)) {
      d.esquina = lado
      clearTimeout(d.reloj)
      if (lado) d.reloj = setTimeout(() => { if (dedo === d) { pasar(lado); d.esquina = 0; d.reloj = setTimeout(() => { if (dedo === d) estirar(d, d.ux, d.uy) }, 340) } }, 650)
    }
  }

  // ── Los de los lados ──
  const poner = (p, x) => { p.x = x; p.host.style.left = `${x}px`; p.host.style.visibility = ''; p.host.style.clipPath = '' }
  const quitar = p => p?.host.remove()
  const unaSola = (p, pag) => `inset(0 ${(p.paginas - pag - 1) * m.ancho}px 0 ${pag * m.ancho}px)`
  // De quién se está trayendo ya el de cada lado: pasar páginas mientras tanto no
  // lo pide otra vez, que dejaba copias sueltas encima del texto.
  const trayendo = new Map()
  async function vecinos() {
    const t = vez, centro = act
    const falta = async (n, lado) => {
      if (n < 0 || n >= docs || trayendo.get(lado) === centro) return
      trayendo.set(lado, centro)
      let p
      try { p = await levantar(n) } catch { return } finally { if (trayendo.get(lado) === centro) trayendo.delete(lado) }
      if (!vivo || t !== vez || act !== centro || (lado > 0 ? sig : ant)) return quitar(p)
      if (lado > 0) { sig = p; poner(p, act.x + act.paginas * m.ancho) } else { ant = p; poner(p, act.x - p.paginas * m.ancho) }
      // Se pidió pasar antes de que estuviera.
      if (pendiente === lado) { pendiente = 0; pasar(lado) }
    }
    if (!sig) await falta(centro.n + 1, 1)
    if (!ant && act === centro) await falta(centro.n - 1, -1)
  }

  // ── Moverse ──
  const avisar = leyendo => alPasar({ ...ancla, pagina, paginas: act.paginas, leyendo, final: act.n === docs - 1 && pagina === act.paginas - 1 })
  function llevar(animar) {
    pista.style.transition = animar && !quieto ? MOVER : 'none'
    pista.style.transform = `translate3d(${-donde()}px, 0, 0)`
  }
  function pasar(lado) {
    if (!act || saltando) return
    const nueva = pagina + lado
    if (nueva >= 0 && nueva < act.paginas) pagina = nueva
    else {
      const otro = lado > 0 ? sig : ant
      if (!otro) {
        llevar(true)
        const n = act.n + lado
        if (n < 0 || n >= docs) alLimite(lado); else { pendiente = lado; vecinos() }
        return
      }
      const viejo = lado > 0 ? ant : sig
      if (lado > 0) { ant = act; sig = null; pagina = 0 } else { sig = act; ant = null; pagina = otro.paginas - 1 }
      act = otro
      vez++
      // Lo que se deja atrás se quita cuando ya no se ve.
      setTimeout(() => quitar(viejo), 500)
    }
    ancla = { doc: act.n, car: primero(act, pagina) }
    llevar(true)
    avisar(true)
    clearTimeout(limpieza)
    limpieza = setTimeout(() => { if (vivo) vecinos() }, quieto ? 0 : 330)
  }
  // A otra parte del libro: entra por el lado que le toca, como una página más.
  async function ir(doc, car, { senal = 0, animar = true } = {}) {
    const t = ++vez
    pendiente = 0
    soltarElegido()
    let p
    try { p = await levantar(doc) } catch (e) { if (t === vez && vivo) throw e; return false }
    if (!vivo || t !== vez) { quitar(p); return false }
    const c = typeof car === 'string' ? p.anclas[car] ?? 0 : Math.min(car, p.largo), pag = paginaDe(p, c)
    const de = act, mismo = de && de.n === doc && pag === paginaDe(de, c) && pag === pagina
    if (mismo) { quitar(p); llevar(true); if (senal) marcar(de, c, senal); vecinos(); return true }
    const lado = !de ? 0 : doc > de.n || (doc === de.n && pag >= pagina) ? 1 : -1
    dedo = null
    quitar(sig); quitar(ant); sig = ant = null
    const x = de && animar ? donde() + lado * m.ancho : 0
    if (de) de.host.style.clipPath = unaSola(de, pagina)
    act = p; pagina = pag
    poner(p, x - pag * m.ancho)
    // Mientras entra solo se ve su página: las de antes caerían sobre la que se va.
    p.host.style.clipPath = unaSola(p, pag)
    ancla = { doc, car: c }
    if (de && animar) { saltando = true; pista.getBoundingClientRect() }
    llevar(!!de && animar)
    avisar(false)
    if (senal) marcar(p, c, senal)
    setTimeout(() => {
      quitar(de)
      if (act !== p) return
      saltando = false
      p.host.style.clipPath = ''
      if (vivo) vecinos()
    }, de && animar && !quieto ? 340 : 0)
    return true
  }
  function marcar(p, desde, hasta) {
    const r = document.createRange(), a = p.nodos.find(x => x.desde + x.nodo.length > desde), b = p.nodos.find(x => x.desde + x.nodo.length >= hasta)
    if (!a || !b) return
    r.setStart(a.nodo, Math.max(0, desde - a.desde)); r.setEnd(b.nodo, Math.max(0, hasta - b.desde))
    const o = p.doc.getBoundingClientRect()
    for (const c of r.getClientRects()) {
      const i = document.createElement('i')
      i.className = 'senal'
      i.style.cssText = `left:${c.left - o.left - 2}px;top:${c.top - o.top}px;width:${c.width + 4}px;height:${c.height}px`
      i.addEventListener('animationend', () => i.remove())
      p.raiz.append(i)
    }
  }
  // Cambia la letra, el margen o la pantalla: se vuelve a repartir por donde se iba.
  function recolocar() {
    m = medidas()
    if (!act) return
    dedo = null
    soltarElegido()
    medir(act, m); vestir(act)
    pagina = paginaDe(act, ancla.car)
    poner(act, 0)
    if (sig) { medir(sig, m); vestir(sig); poner(sig, act.paginas * m.ancho) }
    if (ant) { medir(ant, m); vestir(ant); poner(ant, -ant.paginas * m.ancho) }
    llevar(false)
    avisar(false)
  }

  // ── El dedo ──
  const alPosar = ev => {
    if (!act || saltando || ev.button > 0) return
    if (dedo || !ev.isPrimary) { clearTimeout(dedo?.reloj); if (dedo?.va) llevar(true); dedo = null; if (elegido) contarElegido(); return }
    dedo = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, x0: ev.clientX, t0: performance.now(), t: performance.now(), v: 0, va: false, en: ev.composedPath()[0] }
    const d = dedo, t = tiradorEn(ev.clientX, ev.clientY)
    if (t) {
      // El otro extremo se queda. El dedo tapa la letra: cuenta la del tirador, no la de debajo.
      d.elige = d.movido = true; d.ox = t.x - ev.clientX + (t.de === 'a' ? 2 : -2); d.oy = t.medio - ev.clientY
      d.quieto = t.de === 'a' ? [elegido.b - 1, elegido.b] : [elegido.a, elegido.a + 1]
      alElegir(null)
      try { caja.setPointerCapture(ev.pointerId) } catch { /* sigue valiendo */ }
    } else d.reloj = setTimeout(() => mantener(d), PULSAR)
  }
  const alMover = ev => {
    if (!dedo || ev.pointerId !== dedo.id) return
    const dx = ev.clientX - dedo.x0, ahora = performance.now()
    if (dedo.elige) {
      dedo.ux = ev.clientX; dedo.uy = ev.clientY
      dedo.movido ||= Math.hypot(dx, ev.clientY - dedo.y) > TIRA * 1.5
      if (dedo.movido && dedo.quieto) estirar(dedo, ev.clientX, ev.clientY)
      return
    }
    if (Math.hypot(dx, ev.clientY - dedo.y) > TIRA) clearTimeout(dedo.reloj)
    if (!dedo.va) {
      if (Math.abs(dx) < TIRA || Math.abs(dx) < Math.abs(ev.clientY - dedo.y)) return
      // Se coge donde esté, también a medio pasar.
      dedo.va = true
      soltarElegido()
      dedo.base = new DOMMatrix(getComputedStyle(pista).transform).m41
      dedo.x0 = ev.clientX
      pista.style.transition = 'none'
      try { caja.setPointerCapture(ev.pointerId) } catch { /* sigue valiendo */ }
      return
    }
    const dt = Math.max(1, ahora - dedo.t)
    dedo.v = dedo.v * .5 + (ev.clientX - dedo.x) / dt * .5
    dedo.x = ev.clientX; dedo.t = ahora
    let x = dedo.base + dx
    const tope = (pagina === 0 && !ant && dx > 0) || (pagina === act.paginas - 1 && !sig && dx < 0)
    if (tope) x = dedo.base + dx * .3
    pista.style.transform = `translate3d(${entre(-donde() - m.ancho, x, -donde() + m.ancho)}px, 0, 0)`
  }
  const alSoltar = ev => {
    if (!dedo || ev.pointerId !== dedo.id) return
    const d = dedo
    dedo = null
    clearTimeout(d.reloj)
    if (d.elige) { if (elegido) contarElegido(); return }
    if (d.va) {
      const dx = ev.clientX - d.x0, v = performance.now() - d.t > 90 ? 0 : d.v
      const lado = ev.type !== 'pointerup' ? 0 : Math.abs(v) > SOLTAR ? -Math.sign(v) : Math.abs(dx) > m.ancho * CUANTO ? -Math.sign(dx) : 0
      if (lado && Math.sign(-dx) === lado) pasar(lado); else llevar(true)
      return
    }
    if (ev.type !== 'pointerup' || performance.now() - d.t0 > 500 || Math.hypot(ev.clientX - d.x0, ev.clientY - d.y) > TIRA) return
    if (elegido) return soltarElegido()
    const enlace = d.en.closest?.('a[data-doc]')
    if (enlace) return alEnlace(+enlace.dataset.doc, enlace.dataset.ancla || 0)
    const r = caja.getBoundingClientRect(), k = (ev.clientX - r.left) / r.width
    if (k < .28) return pasar(-1)
    if (k > .72) return pasar(1)
    const car = subrayados.length ? enPunto(act, pagina, ev.clientX, ev.clientY, 2) : null, ya = car != null && subrayadoEn(car)
    if (ya) { elegir({ p: act, a: ya.car, b: ya.fin, id: ya.id }); contarElegido() } else alTocar()
  }
  // El toque ya está atendido. El clic que manda después el móvil caería sobre lo
  // que acabe de aparecer: la hoja del final se cerraba nada más abrirse.
  const sinClic = ev => { if (ev.cancelable) ev.preventDefault() }
  // Android abre su menú al mantener pulsado.
  const sinMenu = ev => ev.preventDefault()
  caja.addEventListener('contextmenu', sinMenu)
  caja.addEventListener('touchend', sinClic, { passive: false })
  caja.addEventListener('pointerdown', alPosar)
  caja.addEventListener('pointermove', alMover)
  caja.addEventListener('pointerup', alSoltar)
  caja.addEventListener('pointercancel', alSoltar)

  return {
    ir, recolocar,
    pasar: lado => { soltarElegido(); pasar(lado) },
    subrayar(lista) { subrayados = lista.filter(s => s.doc != null); for (const p of [ant, act, sig]) if (p) pintar(p) },
    soltar: soltarElegido,
    texto: (a, b) => textoDe(act, a, b),
    donde: () => ({ ...ancla }),
    // Lo primero que se lee en esta página, para reconocer un marcador.
    muestra() {
      const x = act?.nodos.find(y => y.b >= pagina)
      if (!x) return ''
      let t = ''
      for (const y of act.nodos.slice(act.nodos.indexOf(x))) { t += `${y === x ? y.nodo.data.slice(Math.max(0, ancla.car - y.desde)) : y.nodo.data} `; if (t.length > 130) break }
      return t.replace(/\s+/g, ' ').trim().slice(0, 120)
    },
    quitar() {
      vivo = false; vez++
      clearTimeout(limpieza); clearTimeout(dedo?.reloj)
      caja.removeEventListener('contextmenu', sinMenu)
      caja.removeEventListener('touchend', sinClic)
      caja.removeEventListener('pointerdown', alPosar); caja.removeEventListener('pointermove', alMover)
      caja.removeEventListener('pointerup', alSoltar); caja.removeEventListener('pointercancel', alSoltar)
      pista.remove()
    },
  }
}
