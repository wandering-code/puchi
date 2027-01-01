import { useCallback, useRef } from 'react'

// Lo que cambia un dato arrastrando (las estrellas, la regla de la página) se
// coge manteniendo el dedo un instante. Un dedo que pasa de largo no lo toca: es
// de la ficha, que pasa de libro o se desplaza. Con ratón se coge al momento.
//
// `coger(x)`, `mover(x)` y `soltar(guardar, x)`. Devuelve [props, nodo]; las props
// van en el elemento, sin data-propio.
const ESPERA = 200, TIEMBLA = 8

export function usarMantener(acciones) {
  const vivas = useRef(acciones)
  vivas.current = acciones
  const nodo = useRef(null)
  const g = useRef(null)

  const ref = useCallback(el => {
    nodo.current = el
    // Cogido, el dedo es solo suyo: ni pasa de libro, ni cierra, ni desplaza.
    const alMover = ev => { if (g.current?.cogido) { ev.stopPropagation(); if (ev.cancelable) ev.preventDefault() } }
    el.addEventListener('touchmove', alMover, { passive: false })
    return () => { el.removeEventListener('touchmove', alMover); clearTimeout(g.current?.reloj); g.current = nodo.current = null }
  }, [])

  const coger = () => {
    const d = g.current
    if (!d || d.cogido) return
    clearTimeout(d.reloj)
    d.cogido = true
    try { nodo.current.setPointerCapture(d.id) } catch { /* el navegador puede negarlo; el gesto sigue valiendo */ }
    vivas.current.coger(d.x)
  }
  const acabar = guardar => {
    const d = g.current
    g.current = null
    if (!d) return
    clearTimeout(d.reloj)
    if (d.cogido) vivas.current.soltar(guardar, d.x)
  }

  return [{
    ref,
    onPointerDown: ev => {
      if (ev.button > 0) return
      // Un segundo dedo lo deja como estaba.
      if (g.current) return acabar(false)
      g.current = { id: ev.pointerId, x0: ev.clientX, y0: ev.clientY, x: ev.clientX, cogido: false, reloj: 0 }
      if (ev.pointerType === 'mouse') coger()
      else g.current.reloj = setTimeout(coger, ESPERA)
    },
    onPointerMove: ev => {
      const d = g.current
      if (!d || ev.pointerId !== d.id) return
      d.x = ev.clientX
      if (d.cogido) vivas.current.mover(ev.clientX)
      else if (Math.hypot(ev.clientX - d.x0, ev.clientY - d.y0) > TIEMBLA) acabar(false)
    },
    onPointerUp: ev => { if (ev.pointerId === g.current?.id) acabar(true) },
    onPointerCancel: () => acabar(false),
    onContextMenu: ev => { if (g.current) ev.preventDefault() },
  }, nodo]
}
