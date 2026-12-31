import { ponerFicha } from '../../ui/barra'

// La animación de abrir y cerrar un libro. Fuera de React a propósito: son
// animaciones del navegador (WAAPI) de transform y opacity, que van en la GPU a
// la frecuencia de la pantalla y no pasan por ningún render.
//
// Desde portadas o lista, la portada tocada vuela hasta su sitio en la ficha.
// Desde los lomos el libro es un libro: sale de la balda por arriba, gira y
// enseña la portada. Al cerrar, lo mismo al revés, hasta su hueco exacto. Si se
// cierra a medio abrir, la misma animación marcha atrás desde donde va.
const MUELLE = 'cubic-bezier(.22,1,.3,1)'

const marco = (a, b) => `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width}, ${a.height / b.height})`
const seVe = r => r.width > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth

// Lo de la lista se esconde con opacity y, al volver, se recoloca en su mismo
// sitio del DOM: con visibility, Safari en el iPhone no repintaba los lomos al
// enseñarlos otra vez y la balda se quedaba con huecos en blanco.
const nota = (e, v) => { const n = e.parentNode?.querySelector(':scope > .nota-tapa'); if (n) n.style.opacity = v }
const esconder = e => { e.style.opacity = 0; nota(e, 0) }
const mostrar = e => {
  if (!e || e.style.opacity !== '0') return
  e.style.opacity = ''
  nota(e, '')
  const p = e.parentNode, tras = e.nextSibling
  if (p) { e.remove(); p.insertBefore(e, tras) }
}

// Lo que mide un elemento sin el giro que lleve puesto (los lomos torcidos):
// la caja que da el navegador es la del rectángulo que lo envuelve ya girado.
function cajaSinGiro(e) {
  const t = e.style.transform
  if (!t || t === 'none') return e.getBoundingClientRect()
  e.style.transform = 'none'
  const r = e.getBoundingClientRect()
  e.style.transform = t
  return r
}

// Una copia que ya se ve en el mismo fotograma: una <img> recién copiada vuelve
// a cargarse, y mientras tanto el libro volaría en blanco. Se copia su dibujo.
function copiar(e) {
  const copia = e.cloneNode(true), reales = e.querySelectorAll('img')
  copia.querySelectorAll('img').forEach((img, i) => {
    const real = reales[i]
    if (!real.complete || !real.naturalWidth) return
    const k = Math.min(1, (real.clientWidth || real.naturalWidth) * devicePixelRatio / real.naturalWidth)
    const dibujo = document.createElement('canvas')
    dibujo.width = Math.round(real.naturalWidth * k)
    dibujo.height = Math.round(real.naturalHeight * k)
    dibujo.className = real.className.replace('opacity-0', 'opacity-100')
    dibujo.getContext('2d').drawImage(real, 0, 0, dibujo.width, dibujo.height)
    img.replaceWith(dibujo)
  })
  return copia
}

// Dos caras unidas por la bisagra, y cada una gira por su cuenta con su propia
// perspectiva: con las dos dentro de una caja preserve-3d, Safari no pintaba el
// lomo. En el hueco se ve el mismo lomo que en la balda, así que el relevo no
// se nota.
function sacar(cartel, destino, origen, a, b, abriendo) {
  const c = cartel.getBoundingClientRect()
  const s = a.height / b.height, x = a.right - b.left, y = a.top + a.height / 2 - b.top - b.height / 2
  const torcido = /rotate\(([-\d.]+)deg\)/.exec(origen.style.transform)?.[1] || 0
  const caja = document.createElement('div'), lomo = origen.cloneNode(true), cara = copiar(destino.firstElementChild)
  caja.className = 'libro3d'
  caja.setAttribute('aria-hidden', 'true')
  Object.assign(caja.style, { left: `${b.left - c.left}px`, top: `${b.top - c.top}px`, width: `${b.width}px`, height: `${b.height}px` })
  Object.assign(cara.style, { position: 'absolute', inset: 0, width: '100%', height: '100%', aspectRatio: 'auto', transition: 'none', transformOrigin: '0 50%' })
  Object.assign(lomo.style, { position: 'absolute', right: '100%', top: `${(b.height - a.height) / 2}px`, width: `${a.width}px`, height: `${a.height}px`, opacity: 1, transition: 'none', transform: 'none', transformOrigin: '100% 50%' })
  caja.append(cara, lomo)
  cartel.append(caja)
  destino.style.opacity = 0
  const girar = (cual, resta, k) => {
    const pose = (px, py, z, g, giro = 0) => ({ transform: `translate(${px}px, ${py}px) rotate(${giro}deg) scale(${z}) perspective(1300px) rotateY(${g - resta}deg) scale(${k})` })
    const dentro = pose(x, y, s, 90, torcido), fuera = pose(x, y - 38, s * 1.03, 90), frente = pose(0, 0, 1, 0)
    return cual.animate(abriendo
      ? [{ ...dentro, easing: 'cubic-bezier(.3, 0, .3, 1)' }, { ...fuera, offset: 0.27, easing: 'cubic-bezier(.4, .1, .15, 1)' }, frente]
      : [{ ...frente, easing: 'cubic-bezier(.45, .05, .25, 1)' }, { ...fuera, offset: 0.7, easing: 'cubic-bezier(.5, 0, .4, 1)' }, dentro], { duration: abriendo ? 780 : 700, fill: 'both' })
  }
  return { anima: [girar(cara, 0, 1), girar(lomo, 90, 1 / s)], quitar: () => caja.remove() }
}

// El buscador se queda pegado arriba: un libro medio tapado por él sale por
// detrás, no lo atraviesa. El de verdad vive dentro de #root y no puede ponerse
// por delante de la ficha, así que se pone una copia encima, exacta.
function buscadorDelante(a, kf, duration) {
  const real = document.querySelector('[data-scroll="pantalla"] [data-mandos]'), r = real?.getBoundingClientRect()
  if (!r || a.top - 40 > r.bottom || a.bottom < r.top) return null
  const copia = real.cloneNode(true)
  copia.removeAttribute('data-mandos')
  copia.inert = true
  Object.assign(copia.style, { position: 'fixed', zIndex: 74, top: `${r.top}px`, left: `${r.left}px`, width: `${r.width}px`, margin: 0, pointerEvents: 'none' })
  document.body.append(copia)
  const an = copia.animate(kf, { duration, fill: 'both' })
  an.onfinish = an.oncancel = () => copia.remove()
  return an
}

const barra = ponerFicha

// `piezas()` da los nodos de la ficha: hoja, cartel, destino (el hueco de la
// portada), fondos, papel y botones.
export function crearVuelo(buscar, piezas) {
  let abriendo = null, escondido = null, quitarLibro = null, cerrando = null
  const ensenar = () => { mostrar(escondido); escondido = null }
  const limpiar = () => { quitarLibro?.(); quitarLibro = null; const { destino } = piezas(); if (destino) destino.style.opacity = '' }

  // Corta en seco lo que haya en marcha (se ha abierto otro libro mientras este
  // se cerraba) y lo deja todo como si hubiera acabado.
  function cortar() {
    const c = cerrando
    cerrando = null
    if (c) c()
    if (abriendo) { abriendo[0].onfinish = null; abriendo.forEach(x => x.cancel()); abriendo = null }
    ensenar(); limpiar()
  }

  function ir() {
    barra('abierta')
    const { hoja, cartel, destino, fondos, papel, botones } = piezas(), origen = buscar()
    if (!destino || !origen) return false
    const canto = origen.hasAttribute('data-canto')
    const a = canto ? cajaSinGiro(origen) : origen.getBoundingClientRect(), b = destino.getBoundingClientRect()
    if (!seVe(a) || !b.width) return false
    const todo = [], espera = canto ? 155 : 0
    const mover = (e, kf, o) => todo.push(e.animate(kf, { easing: MUELLE, fill: 'backwards', ...o }))
    if (canto) {
      const libro = sacar(cartel, destino, origen, a, b, true)
      todo.push(...libro.anima); quitarLibro = libro.quitar
    } else {
      destino.style.transformOrigin = '0 0'
      mover(destino, [{ transform: marco(a, b) }, { transform: 'none' }], { duration: 560 })
    }
    esconder(origen); escondido = origen
    for (const e of fondos) mover(e, [{ opacity: 0 }, { opacity: 1 }], { duration: 240, delay: espera, easing: 'ease-out' })
    // El papel sube y baja entero, sin transparentarse: así no se mezcla su
    // texto con el de la lista.
    const hueco = Math.max(0, hoja.getBoundingClientRect().bottom - papel.getBoundingClientRect().top)
    mover(papel, [{ transform: `translateY(${hueco}px)` }, { transform: 'none' }], { duration: 540, delay: espera })
    for (const e of botones) mover(e, [{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: 'linear' })
    const tapa = buscadorDelante(a, [{ opacity: 1 }, { opacity: 1, offset: 0.2 }, { opacity: 0, offset: 0.48 }, { opacity: 0 }], canto ? 780 : 560)
    if (tapa) todo.push(tapa)
    abriendo = todo
    todo[0].onfinish = () => { abriendo = null; ensenar(); limpiar() }
    return true
  }

  function volver(fin, arrastrada) {
    // Cerrada a media apertura: marcha atrás.
    if (abriendo && !arrastrada && escondido?.isConnected) {
      barra('deshace')
      const todo = abriendo
      abriendo = null
      const acabar = () => { cerrando = null; ensenar(); requestAnimationFrame(() => requestAnimationFrame(() => { limpiar(); todo.forEach(x => x.cancel()); fin(); barra(null) })) }
      cerrando = () => { todo.forEach(x => { x.onfinish = null; x.cancel() }); fin() }
      todo[0].onfinish = acabar
      for (const x of todo) {
        x.effect.updateTiming({ fill: 'both' })
        if (x.playState === 'finished') x.currentTime = x.effect.getComputedTiming().endTime
        x.reverse()
      }
      return true
    }
    if (abriendo) { abriendo[0].onfinish = null; abriendo.forEach(x => x.cancel()); abriendo = null }
    ensenar(); limpiar(); barra(null)
    const { capa, destino, fondos, papel, botones } = piezas(), origen = buscar()
    if (!destino || !origen) return false
    const canto = origen.hasAttribute('data-canto')
    const a = canto ? cajaSinGiro(origen) : origen.getBoundingClientRect(), r = destino.getBoundingClientRect()
    if (!seVe(a) || !r.width) return false
    // Si se ha bajado por la ficha, la portada queda fuera de la pantalla:
    // entra desde el borde de arriba.
    const b = new DOMRect(r.left, Math.max(r.top, -r.height - 10), r.width, r.height)
    const todo = [], mover = (e, kf, o) => { const an = e.animate(kf, { easing: MUELLE, fill: 'forwards', ...o }); todo.push(an); return an }
    // El que vuelve va suelto por encima de la ficha: así no lo recorta aunque
    // esté a medio bajar.
    let an, suelta
    if (canto) {
      const libro = sacar(capa, destino, origen, a, b, false)
      todo.push(...libro.anima); an = libro.anima[0]; quitarLibro = libro.quitar
    } else {
      suelta = copiar(destino)
      suelta.removeAttribute('data-portada-ficha')
      Object.assign(suelta.style, { position: 'absolute', zIndex: 3, margin: 0, opacity: 1, left: `${b.left}px`, top: `${b.top}px`, width: `${b.width}px`, height: `${b.height}px`, transformOrigin: '0 0' })
      capa.append(suelta)
      quitarLibro = () => suelta.remove()
      an = mover(suelta, [{ transform: 'none' }, { transform: marco(a, b) }], { duration: 420 })
    }
    destino.style.opacity = 0
    esconder(origen); escondido = origen
    barra('vuelve')
    buscadorDelante(a, [{ opacity: arrastrada ? 1 : 0 }, { opacity: 0, offset: 0.25 }, { opacity: 0, offset: 0.45 }, { opacity: 1, offset: 0.7 }, { opacity: 1 }], canto ? 740 : 460)
    for (const e of fondos) mover(e, [{ opacity: 1 }, { opacity: 0 }], { duration: 260, easing: 'ease-out' })
    const hueco = Math.max(0, innerHeight - papel.getBoundingClientRect().top)
    mover(papel, [{ transform: 'none' }, { transform: `translateY(${hueco}px)` }], { duration: 340, easing: 'cubic-bezier(.45, 0, .7, .5)' })
    for (const e of botones) mover(e, [{ opacity: 1 }, { opacity: 0 }], { duration: 120, easing: 'linear' })
    const acabar = () => { cerrando = null; fin(); limpiar(); todo.forEach(x => x.cancel()) }
    cerrando = () => { an.onfinish = null; acabar() }
    an.onfinish = () => {
      // Primero reaparece el de la lista y, ya pintado, se quita el que ha
      // volado, que está justo encima.
      ensenar()
      const seguir = () => { if (cerrando) acabar() }
      if (suelta) suelta.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 110, fill: 'forwards' }).onfinish = seguir
      else requestAnimationFrame(() => requestAnimationFrame(seguir))
      setTimeout(() => { if (document.documentElement.dataset.ficha === 'vuelve') barra(null) }, 160)
    }
    return true
  }

  return { ir, volver, cortar }
}
