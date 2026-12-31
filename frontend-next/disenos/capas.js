// Lo que se abre encima. Sube con muelle, sigue al dedo desde cualquier punto si la lista está
// arriba del todo, y se puede coger a mitad de la animación. Cada capa mete una entrada en el
// historial para que el gesto de volver la cierre.
import { aplicar } from './teclado.js'
const MUELLE = 'cubic-bezier(.22,1,.3,1)'
const quieto = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const pila = []

export function abrirCapa(html, { clase = '', alMontar, alCerrar, vuelo, quieta } = {}) {
  const capa = document.createElement('div')
  capa.className = `capa ${clase}`
  capa.innerHTML = `<div class="velo"></div><section class="hoja" role="dialog" aria-modal="true"><i class="asa"></i>${html}</section>`
  document.getElementById('capas').append(capa)
  const hoja = capa.querySelector('.hoja'), velo = capa.querySelector('.velo')
  const movil = innerWidth < 900
  let cerrada = false
  const y = () => new DOMMatrixReadOnly(getComputedStyle(hoja).transform).m42
  const mover = (a, ms, luego) => {
    hoja.getAnimations().forEach((x) => { if (x.id === 'capa') x.cancel() })
    const de = hoja.style.transform || 'none'
    hoja.style.transform = a
    if (quieto()) return luego?.()
    const an = hoja.animate([{ transform: de }, { transform: a }], { duration: ms, easing: MUELLE, id: 'capa' })
    an.onfinish = () => luego?.()
  }
  const cerrar = (desdeHistorial) => {
    if (cerrada) return
    cerrada = true
    document.activeElement?.blur()
    pila.splice(pila.indexOf(yo), 1)
    if (!desdeHistorial) { ignorar++; history.back() }
    capa.style.pointerEvents = 'none'
    // Los cambios se pintan ahora, con la ficha aún tapándolo todo, y no al acabar de cerrarla.
    alCerrar?.()
    const fin = () => capa.remove()
    const vuela = vuelo && !quieto() && !hoja.style.transform.includes('px')
    // Con la ficha a pantalla completa el velo no se ve: se quita ya, o asomaría al irse el fondo.
    if (vuela && movil) velo.style.transition = 'none'
    velo.style.opacity = 0
    if (vuela && vuelo.volver(hoja, fin)) return
    if (quieta) { if (quieto()) return fin(); capa.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: 'ease-out', fill: 'forwards' }).onfinish = fin; return }
    mover('translateY(102%)', 380, fin)
  }
  const yo = { cerrar }
  pila.push(yo)
  history.pushState({ capa: pila.length }, '')
  capa.addEventListener('click', (e) => { if (e.target === velo || e.target.closest('[data-cerrar]')) cerrar() })

  const volando = vuelo && !quieto() && vuelo.ir(hoja)
  if (volando && movil) { velo.style.transition = 'none'; setTimeout(() => { if (!cerrada) { velo.style.opacity = 1; velo.offsetWidth; velo.style.transition = '' } }, 900) }
  else requestAnimationFrame(() => { velo.style.opacity = 1 })
  if (!volando && !quieta) {
    hoja.style.transform = 'translateY(102%)'
    mover('none', 520)
  }

  // Arrastrar para cerrar.
  let ini = null, tira = false, ult = null
  hoja.addEventListener('touchstart', (e) => {
    if (quieta || e.touches.length > 1 || e.target.closest('[data-propio], input, textarea')) { ini = null; return }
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

/**
 * Desde la vista de lomos el libro es un libro: sale de la balda por arriba, gira y enseña la portada. Al
 * cerrar gira hasta quedar de canto y baja a su hueco. En el hueco se ve el mismo lomo que en la balda, así
 * que el relevo no se nota. Son dos caras unidas por la bisagra; solo se mueve la caja, con transform.
 */
function sacar(destino, origen, a, b, dir) {
  const cartel = destino.closest('.cartel'), c = cartel.getBoundingClientRect()
  const s = a.height / b.height, x = a.right - b.left, y = a.top + a.height / 2 - b.top - b.height / 2
  const caja = document.createElement('div'), lomo = origen.cloneNode(true), cara = destino.firstElementChild.cloneNode(true)
  caja.className = 'libro3d'
  Object.assign(caja.style, { left: `${b.left - c.left}px`, top: `${b.top - c.top}px`, width: `${b.width}px`, height: `${b.height}px` })
  Object.assign(cara.style, { position: 'absolute', inset: 0, height: '100%', aspectRatio: 'auto', transition: 'none', transformOrigin: '0 50%' })
  Object.assign(lomo.style, { position: 'absolute', right: '100%', top: `${(b.height - a.height) / 2}px`, width: `${a.width}px`, height: `${a.height}px`, aspectRatio: 'auto', visibility: 'visible', transition: 'none', transformOrigin: '100% 50%' })
  caja.append(cara, lomo)
  cartel.append(caja)
  destino.style.visibility = 'hidden'
  // Cada cara gira por su cuenta sobre la misma bisagra, con su propia perspectiva. Con las dos dentro de una
  // caja preserve-3d, Safari no pintaba el lomo.
  const girar = (cual, resta, k) => {
    const pose = (px, py, z, g) => ({ transform: `translate(${px}px, ${py}px) scale(${z}) perspective(1300px) rotateY(${g - resta}deg) scale(${k})` })
    const dentro = pose(x, y, s, 90), fuera = pose(x, y - 38, s * 1.03, 90), frente = pose(0, 0, 1, 0)
    return cual.animate(dir
      ? [{ ...dentro, easing: 'cubic-bezier(.3, 0, .3, 1)' }, { ...fuera, offset: 0.27, easing: 'cubic-bezier(.4, .1, .15, 1)' }, frente]
      : [{ ...frente, easing: 'cubic-bezier(.45, .05, .25, 1)' }, { ...fuera, offset: 0.7, easing: 'cubic-bezier(.5, 0, .4, 1)' }, dentro], { duration: dir ? 860 : 700, fill: 'both' })
  }
  girar(lomo, 90, 1 / s)
  return girar(cara, 0, 1)
}

/**
 * La portada tocada vuela hasta su sitio en la ficha, y al cerrar vuelve. `buscar` da la portada de
 * la lista en cada momento, porque puede haberse vuelto a pintar. Mientras vuela, el color y el papel
 * de la ficha se van por su cuenta: al llegar ya no queda nada que quitar de golpe.
 */
export function vueloDe(buscar) {
  const marco = (a, b) => `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width}, ${a.height / b.height})`
  const pasar = (hoja, dir, fin) => {
    const destino = hoja.querySelector('.gran-portada'), origen = buscar()
    if (!destino || !origen) return false
    destino.getAnimations().forEach((x) => x.cancel())
    hoja.querySelector('.libro3d')?.remove()
    destino.style.visibility = ''
    const a = origen.getBoundingClientRect(), b = destino.getBoundingClientRect()
    if (!a.width || !b.width || a.bottom < 0 || a.top > innerHeight || a.right < 0 || a.left > innerWidth || b.bottom < 40) return false
    const mover = (e, kf, o) => e.animate(dir ? kf : [...kf].reverse(), { easing: MUELLE, fill: dir ? 'backwards' : 'forwards', ...o })
    origen.style.visibility = 'hidden'
    destino.style.transformOrigin = '0 0'
    const canto = origen.classList.contains('canto'), espera = canto && dir ? 170 : 0
    const an = canto ? sacar(destino, origen, a, b, dir) : mover(destino, [{ transform: marco(a, b) }, { transform: 'none' }], { duration: dir ? 560 : 420 })
    for (const e of hoja.querySelectorAll('.fondo, .tinte')) mover(e, [{ opacity: 0 }, { opacity: 1 }], { duration: dir ? 240 : 260, delay: espera, easing: 'ease-out' })
    // El papel sube y baja entero, sin transparentarse: así no se mezcla su texto con el de la lista.
    const papel = hoja.querySelector('.papel'), hueco = Math.max(0, hoja.getBoundingClientRect().bottom - papel.getBoundingClientRect().top)
    mover(papel, [{ transform: `translateY(${hueco}px)` }, { transform: 'none' }], { duration: dir ? 540 : 340, delay: espera, easing: dir ? MUELLE : 'cubic-bezier(.45, 0, .7, .5)' })
    for (const e of hoja.querySelectorAll('.cerrar, .asa')) mover(e, [{ opacity: 0 }, { opacity: getComputedStyle(e).opacity }], { duration: dir ? 300 : 120, easing: 'linear' })
    an.onfinish = () => {
      origen.style.visibility = ''
      // Las dos portadas están una encima de otra; la de la ficha se funde para que no se note el relevo.
      if (canto) { if (dir) { destino.style.visibility = ''; hoja.querySelector('.libro3d')?.remove() } else fin() }
      else if (!dir) destino.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 110, fill: 'forwards' }).onfinish = fin
    }
    return true
  }
  return { ir: (h) => pasar(h, true), volver: (h, fin) => pasar(h, false, fin) }
}
