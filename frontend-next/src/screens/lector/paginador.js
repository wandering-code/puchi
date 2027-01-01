import { LLEGADA, enCss } from '../../ui/curvas'
import { levantarPanel, medir, paginaDe, primero } from './panel'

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
const TIRA = 9, CUANTO = .22, SOLTAR = .35
const entre = (a, x, b) => Math.max(a, Math.min(b, x))
const MOVER = `transform ${enCss(LLEGADA)}`

// `docs`: cuántos hay. `cargar(n)`: promesa de { html, css, clase, lengua, anclas }.
// `urlDe(imagen)`. `medidas()`: lo que necesita `fijo`.
// Avisa con alPasar({ doc, car, pagina, paginas, leyendo, final }), alTocar(),
// alEnlace(doc, ancla) y alLimite(lado).
export function crearPaginador({ caja, docs, cargar, urlDe, medidas, alPasar, alTocar, alEnlace, alLimite }) {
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
  const vestir = p => { p.host.style.width = `${p.paginas * m.ancho}px`; p.host.style.height = `${m.alto}px`; p.host.style.background = m.papel }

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
    if (dedo || !ev.isPrimary) { if (dedo?.va) llevar(true); dedo = null; return }
    dedo = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, x0: ev.clientX, t0: performance.now(), t: performance.now(), v: 0, va: false, en: ev.composedPath()[0] }
  }
  const alMover = ev => {
    if (!dedo || ev.pointerId !== dedo.id) return
    const dx = ev.clientX - dedo.x0, ahora = performance.now()
    if (!dedo.va) {
      if (Math.abs(dx) < TIRA || Math.abs(dx) < Math.abs(ev.clientY - dedo.y)) return
      // Se coge donde esté, también a medio pasar.
      dedo.va = true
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
    if (d.va) {
      const dx = ev.clientX - d.x0, v = performance.now() - d.t > 90 ? 0 : d.v
      const lado = ev.type !== 'pointerup' ? 0 : Math.abs(v) > SOLTAR ? -Math.sign(v) : Math.abs(dx) > m.ancho * CUANTO ? -Math.sign(dx) : 0
      if (lado && Math.sign(-dx) === lado) pasar(lado); else llevar(true)
      return
    }
    if (ev.type !== 'pointerup' || performance.now() - d.t0 > 500 || Math.hypot(ev.clientX - d.x0, ev.clientY - d.y) > TIRA) return
    const enlace = d.en.closest?.('a[data-doc]')
    if (enlace) return alEnlace(+enlace.dataset.doc, enlace.dataset.ancla || 0)
    const r = caja.getBoundingClientRect(), k = (ev.clientX - r.left) / r.width
    if (k < .28) pasar(-1); else if (k > .72) pasar(1); else alTocar()
  }
  // El toque ya está atendido. El clic que manda después el móvil caería sobre lo
  // que acabe de aparecer: la hoja del final se cerraba nada más abrirse.
  const sinClic = ev => { if (ev.cancelable) ev.preventDefault() }
  caja.addEventListener('touchend', sinClic, { passive: false })
  caja.addEventListener('pointerdown', alPosar)
  caja.addEventListener('pointermove', alMover)
  caja.addEventListener('pointerup', alSoltar)
  caja.addEventListener('pointercancel', alSoltar)

  return {
    pasar, ir, recolocar,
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
      clearTimeout(limpieza)
      caja.removeEventListener('touchend', sinClic)
      caja.removeEventListener('pointerdown', alPosar); caja.removeEventListener('pointermove', alMover)
      caja.removeEventListener('pointerup', alSoltar); caja.removeEventListener('pointercancel', alSoltar)
      pista.remove()
    },
  }
}
