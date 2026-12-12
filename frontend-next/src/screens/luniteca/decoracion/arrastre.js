import { useEffect, useRef } from 'react'

// Mover un adorno arrastrándolo: en el móvil, manteniéndolo pulsado; con el
// ratón, sin esperar. Vale estando decorando o no.
//
// Lo que va con el dedo es una copia en <body> (la Luniteca recorta lo de
// dentro y haría de marco de un position: fixed) y se mueve a mano, sin pasar
// por React: la balda no se toca hasta que se suelta.

const ESPERA = 320        // lo que hay que mantener pulsado
const TEMBLOR = 9         // lo que se puede mover el dedo mientras tanto
const BORDE = 90          // cerca de los bordes la estantería corre sola
const HUECO_GRANDE = 60   // a partir de aquí, entre dos cosas hay sitio de sobra

// El hueco más cercano a (x, y) dentro de una balda: { hueco, x, y, der }, con
// `x`/`y` en coordenadas de pantalla. `hueco` es lo que entiende `colocar`
// (decoracion.jsx). `sin`: la pieza que se está moviendo, que no cuenta.
export function buscarHueco(caja, x, y, { sin = null, anteriores = 5 } = {}) {
  const cosas = [...caja.querySelectorAll(':scope > [data-lomo], :scope > [data-pieza-deco]')].filter(el => !sin || el.dataset.piezaDeco !== sin)
  const sitios = cosas.map(el => el.getBoundingClientRect())
  let mejor = null
  sitios.forEach((r, i) => {
    const dy = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0
    for (const [bx, k] of [[r.left - 3, i], [r.right + 3, i + 1]]) {
      const d = Math.abs(x - bx) + dy * 1000      // primero la fila, luego el hueco
      if (!mejor || d < mejor.d) mejor = { d, k, x: bx, y: r.top, i }
    }
  })
  if (!mejor) return null
  const { k, i } = mejor
  const antes = []
  for (let j = k - 1; j >= 0 && antes.length < anteriores; j--) {
    const id = cosas[j].dataset.lomo
    if (id) antes.push(Number(id))
  }
  // ¿Apartada a la derecha? Si se suelta en la mitad vacía de la última fila,
  // o pegada a otra que ya está allí.
  let der = false
  if (k === cosas.length) {
    const fin = caja.getBoundingClientRect().right - 6
    der = fin - mejor.x > HUECO_GRANDE && x > (mejor.x + fin) / 2
    if (der) mejor.x = fin
  } else if (k === i && k > 0 && Math.abs(sitios[k - 1].top - sitios[k].top) < 20) {
    der = sitios[k].left - sitios[k - 1].right > HUECO_GRANDE
  }
  return { x: mejor.x, y: mejor.y, der, hueco: { s: caja.dataset.balda, a: antes, antesDe: cosas[k]?.dataset.piezaDeco || null } }
}

// La balda que hay debajo del dedo, o la más cercana por arriba o por abajo.
function baldaEn(y) {
  let mejor = null
  for (const caja of document.querySelectorAll('[data-balda]')) {
    const r = caja.getBoundingClientRect()
    if (!r.height) continue      // plegada
    const d = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0
    if (!mejor || d < mejor.d) mejor = { d, caja }
  }
  return mejor?.caja
}

function empezar(boton, id, x0, y0, { onCambio, onSoltar }) {
  const origen = boton.getBoundingClientRect()
  const copia = document.createElement('div')
  copia.className = 'deco deco-copia'
  copia.setAttribute('aria-hidden', 'true')
  Object.assign(copia.style, { left: `${origen.left}px`, top: `${origen.top}px`, width: `${origen.width}px`, height: `${origen.height}px` })
  const dentro = document.createElement('div')
  dentro.className = 'deco-copia-dentro'
  for (const hijo of boton.childNodes) dentro.append(hijo.cloneNode(true))
  copia.append(dentro)
  const marca = document.createElement('span')
  marca.className = 'deco-marca deco-marca-fija'
  document.body.append(marca, copia)
  document.documentElement.classList.add('deco-arrastrando')
  navigator.vibrate?.(12)
  onCambio(true)

  const zona = boton.closest('[data-scroll="pantalla"]')
  let x = x0, y = y0, sitio = null, cuadro = 0, vivo = true
  const mirar = () => {
    const caja = baldaEn(y)
    sitio = caja ? buscarHueco(caja, x, y, { sin: id }) : null
    marca.style.opacity = sitio ? 1 : 0
    if (sitio) marca.style.transform = `translate(${sitio.x}px, ${sitio.y}px)`
  }
  // Una vez por fotograma: sigue al dedo, corre la estantería si está cerca
  // de un borde y busca el hueco (solo si algo ha cambiado).
  let ultimo = ''
  const paso = () => {
    if (!vivo) return
    cuadro = requestAnimationFrame(paso)
    if (zona) {
      const r = zona.getBoundingClientRect()
      const arriba = r.top + BORDE + 60 - y, abajo = y - (Math.min(r.bottom, window.innerHeight) - BORDE)
      if (arriba > 0) zona.scrollTop -= Math.min(10, 1 + arriba / 9)
      else if (abajo > 0) zona.scrollTop += Math.min(10, 1 + abajo / 9)
    }
    const ahora = `${x},${y},${zona?.scrollTop}`
    if (ahora === ultimo) return
    ultimo = ahora
    copia.style.transform = `translate(${x - x0}px, ${y - y0 - 10}px)`
    mirar()
  }
  paso()

  return {
    mover: (nx, ny) => { x = nx; y = ny },
    acabar: (vale) => {
      vivo = false
      cancelAnimationFrame(cuadro)
      if (vale) mirar()
      marca.remove()
      const destino = vale ? sitio : null
      if (destino) onSoltar(destino)
      // La copia va hasta donde ha quedado la de verdad y se quita.
      requestAnimationFrame(() => requestAnimationFrame(() => {
        const final = document.querySelector(`[data-pieza-deco="${id}"] button`)?.getBoundingClientRect()
        const quitar = () => { copia.remove(); document.documentElement.classList.remove('deco-arrastrando'); onCambio(false) }
        if (!final) return quitar()
        dentro.classList.add('deco-posada')
        const anim = copia.animate(
          [{ transform: copia.style.transform }, { transform: `translate(${final.left - origen.left}px, ${final.top - origen.top}px)` }],
          { duration: 220, easing: 'cubic-bezier(.22, 1, .36, 1)', fill: 'forwards' },
        )
        anim.onfinish = quitar
        anim.oncancel = quitar
      }))
    },
  }
}

// Se le da al botón de la pieza: `ref` y `onPointerDown`.
export function usarArrastre(id, { onCambio, onSoltar }) {
  const ref = useRef(null)
  const activo = useRef(null)        // el arrastre en marcha
  const soltar = useRef(null)        // deja de escuchar
  const ultimas = useRef({})
  ultimas.current = { onCambio, onSoltar }

  // En iOS, lo único que impide que el dedo mueva la página una vez empezado
  // el toque es cancelar el touchmove, y el que escucha tiene que estar
  // puesto de antes (y sin passive).
  useEffect(() => {
    const el = ref.current
    const quieto = ev => { if (activo.current) ev.preventDefault() }
    const sinMenu = ev => { if (soltar.current) ev.preventDefault() }
    el.addEventListener('touchmove', quieto, { passive: false })
    el.addEventListener('contextmenu', sinMenu)
    return () => {
      el.removeEventListener('touchmove', quieto)
      el.removeEventListener('contextmenu', sinMenu)
      // Si ya se está arrastrando no se corta: al soltar cambia de sitio en el
      // árbol y este botón se desmonta.
      if (!activo.current) soltar.current?.()
    }
  }, [])

  const onPointerDown = ev => {
    if (ev.button || !ev.isPrimary || soltar.current) return
    const boton = ev.currentTarget, raton = ev.pointerType === 'mouse', quien = ev.pointerId
    const x0 = ev.clientX, y0 = ev.clientY
    let reloj = 0
    const arrancar = (x, y) => {
      clearTimeout(reloj)
      activo.current = empezar(boton, id, x0, y0, {
        onCambio: v => ultimas.current.onCambio(v),
        onSoltar: s => ultimas.current.onSoltar(s),
      })
      activo.current.mover(x, y)
    }
    const mover = e => {
      if (e.pointerId !== quien) return
      if (activo.current) return activo.current.mover(e.clientX, e.clientY)
      const d = Math.hypot(e.clientX - x0, e.clientY - y0)
      if (raton) { if (d > 5) arrancar(e.clientX, e.clientY) } else if (d > TEMBLOR) limpiar()
    }
    const fin = vale => {
      const a = activo.current
      activo.current = null
      limpiar()
      if (!a) return
      // El click que llega detrás es de este mismo gesto: que no encienda la
      // lámpara ni abra el catálogo.
      const tragar = e => { e.stopPropagation(); e.preventDefault() }
      window.addEventListener('click', tragar, { capture: true, once: true })
      setTimeout(() => window.removeEventListener('click', tragar, { capture: true }), 80)
      a.acabar(vale)
    }
    const arriba = e => { if (e.pointerId === quien) fin(true) }
    const corte = e => { if (e.pointerId === quien) fin(false) }
    const tecla = e => { if (e.key === 'Escape' && activo.current) { e.stopPropagation(); fin(false) } }
    function limpiar() {
      clearTimeout(reloj)
      window.removeEventListener('pointermove', mover)
      window.removeEventListener('pointerup', arriba)
      window.removeEventListener('pointercancel', corte)
      window.removeEventListener('keydown', tecla, true)
      soltar.current = null
    }
    window.addEventListener('pointermove', mover)
    window.addEventListener('pointerup', arriba)
    window.addEventListener('pointercancel', corte)
    window.addEventListener('keydown', tecla, true)
    soltar.current = limpiar
    if (!raton) reloj = setTimeout(() => arrancar(x0, y0), ESPERA)
  }
  return { ref, onPointerDown, draggable: false }
}
