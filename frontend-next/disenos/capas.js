// Lo que se abre encima. Sube con muelle, sigue al dedo desde cualquier punto si la lista está
// arriba del todo, y se puede coger a mitad de la animación. Cada capa mete una entrada en el
// historial para que el gesto de volver la cierre.
import { aplicar } from './teclado.js'
const MUELLE = 'cubic-bezier(.22,1,.3,1)'
const quieto = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const pila = []

export function abrirCapa(html, { clase = '', alMontar, alCerrar, vuelo } = {}) {
  const capa = document.createElement('div')
  capa.className = `capa ${clase}`
  capa.innerHTML = `<div class="velo"></div><section class="hoja" role="dialog" aria-modal="true"><i class="asa"></i>${html}</section>`
  document.getElementById('capas').append(capa)
  const hoja = capa.querySelector('.hoja'), velo = capa.querySelector('.velo')
  const entera = !clase.includes('baja')
  let cerrada = false, tapar = 0
  const y = () => new DOMMatrixReadOnly(getComputedStyle(hoja).transform).m42
  const mover = (a, ms, luego) => {
    hoja.getAnimations().forEach((x) => { if (x.id === 'capa') x.cancel() })
    const de = hoja.style.transform || 'none'
    hoja.style.transform = a
    if (quieto()) return luego?.()
    const an = hoja.animate([{ transform: de }, { transform: a }], { duration: ms, easing: MUELLE, id: 'capa' })
    an.onfinish = () => luego?.()
  }
  // La página de detrás se oculta con la capa ya puesta: iOS la recoloca al salir el teclado y se vería.
  const app = document.getElementById('app')
  const ocultar = () => { if (entera && !cerrada && innerWidth < 900) app.classList.add('tapada') }
  const enseñar = () => { clearTimeout(tapar); if (pila.length <= 1) app.classList.remove('tapada') }

  const cerrar = (desdeHistorial) => {
    if (cerrada) return
    cerrada = true
    document.activeElement?.blur()
    enseñar()
    pila.splice(pila.indexOf(yo), 1)
    if (!desdeHistorial) { ignorar++; history.back() }
    velo.style.opacity = 0
    const fin = () => { capa.remove(); alCerrar?.() }
    if (vuelo?.volver && !hoja.style.transform.includes('px') && vuelo.volver(hoja, fin)) return
    mover('translateY(102%)', 380, fin)
  }
  const yo = { cerrar }
  pila.push(yo)
  history.pushState({ capa: pila.length }, '')
  capa.addEventListener('click', (e) => { if (e.target === velo || e.target.closest('[data-cerrar]')) cerrar() })

  requestAnimationFrame(() => { velo.style.opacity = 1 })
  if (!(vuelo?.ir && !quieto() && vuelo.ir(hoja))) {
    hoja.style.transform = 'translateY(102%)'
    mover('none', 520)
  }
  tapar = setTimeout(ocultar, 560)

  // Arrastrar para cerrar.
  let ini = null, tira = false, ult = null
  hoja.addEventListener('touchstart', (e) => {
    if (e.touches.length > 1 || e.target.closest('[data-propio], input, textarea')) { ini = null; return }
    const t = e.touches[0], ahora = y()
    ini = { x: t.clientX, y: t.clientY, base: ahora, rueda: e.target.closest('.rueda') }
    ult = { y: t.clientY, t: e.timeStamp, v: 0 }
    tira = false
    if (ahora > 1) { hoja.getAnimations().forEach((x) => { if (x.id === 'capa') x.cancel() }); hoja.style.transform = `translateY(${ahora}px)`; tira = true }
  }, { passive: true })
  hoja.addEventListener('touchmove', (e) => {
    if (!ini) return
    const t = e.touches[0], dy = t.clientY - ini.y, dx = t.clientX - ini.x
    if (!tira) {
      if (Math.abs(dx) > 8 && Math.abs(dx) > dy) { ini = null; return }
      if (dy < 7) { if (dy < -7) ini = null; return }
      if (ini.rueda && ini.rueda.scrollTop > 0) { ini = null; return }
      tira = true
      ini.y = t.clientY
      enseñar()
      document.activeElement?.blur()
    }
    e.preventDefault()
    const d = Math.max(0, ini.base + t.clientY - ini.y)
    ult = { y: t.clientY, t: e.timeStamp, v: (t.clientY - ult.y) / Math.max(1, e.timeStamp - ult.t) }
    hoja.style.transform = `translateY(${d}px)`
    velo.style.opacity = 1 - d / hoja.offsetHeight
  }, { passive: false })
  const soltar = () => {
    if (!ini || !tira) return
    const d = y()
    ini = null; tira = false
    if (ult.v > 0.45 || d > hoja.offsetHeight * 0.3) return cerrar()
    velo.style.opacity = 1
    mover('none', 420)
    tapar = setTimeout(ocultar, 440)
  }
  hoja.addEventListener('touchend', soltar)
  hoja.addEventListener('touchcancel', soltar)

  alMontar?.(hoja, cerrar)
  aplicar(capa)
  return cerrar
}

let ignorar = 0
addEventListener('popstate', () => { if (ignorar) { ignorar--; return } pila.at(-1)?.cerrar(true) })
addEventListener('keydown', (e) => { if (e.key === 'Escape') pila.at(-1)?.cerrar() })

/** La portada tocada vuela hasta su sitio en la ficha, y al cerrar vuelve. */
export function vueloDe(origen) {
  if (!origen) return null
  const marco = (a, b) => `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width}, ${a.height / b.height})`
  const pasar = (hoja, dir, fin) => {
    const destino = hoja.querySelector('.gran-portada')
    if (!destino || !origen.isConnected) return false
    const a = origen.getBoundingClientRect(), b = destino.getBoundingClientRect()
    if (!a.width || !b.width || a.bottom < 0 || a.top > innerHeight || b.bottom < 40) return false
    const kf = [{ transform: marco(a, b) }, { transform: 'none' }]
    origen.style.visibility = 'hidden'
    destino.style.transformOrigin = '0 0'
    const an = destino.animate(dir ? kf : kf.reverse(), { duration: dir ? 560 : 400, easing: MUELLE, fill: dir ? 'none' : 'forwards' })
    const fondo = hoja.querySelector('.fondo')
    fondo?.animate(dir ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 1 }, { opacity: 0 }], { duration: dir ? 260 : 320, easing: 'ease-out', fill: dir ? 'none' : 'forwards' })
    hoja.querySelectorAll('.llega').forEach((e, i) => e.animate(
      dir ? [{ opacity: 0, transform: 'translateY(26px)' }, { opacity: 1, transform: 'none' }] : [{ opacity: 1 }, { opacity: 0 }],
      { duration: dir ? 460 : 140, delay: dir ? 110 + i * 38 : 0, easing: MUELLE, fill: dir ? 'backwards' : 'forwards' }))
    an.onfinish = () => { origen.style.visibility = ''; fin?.() }
    return true
  }
  return { ir: (h) => pasar(h, true), volver: (h, fin) => pasar(h, false, fin) }
}
