import { useEffect, useRef } from 'react'
import { useMotionValue } from 'motion/react'
import { cortar, volverASuSitio } from './volver'

// Cerrar una capa tirando de ella hacia abajo, con el gesto puesto SOLO en su
// asa y no en el panel entero.
//
// Esto no es un capricho de organización: el `drag` de Motion le pone al
// elemento `touch-action: pan-x`, y ese elemento era el mismo que tenía el
// scroll — así que en el móvil la ficha de un libro no se podía desplazar con
// el dedo (comprobado: touch-action pan-x y scrollTop clavado en 0 al
// arrastrar). Un test que scrolleaba con `scrollTo()` no lo detectaba, porque
// eso no pasa por el gesto táctil.
//
// Con el gesto en el asa, el panel queda con su touch-action intacto y el
// contenido se desplaza con normalidad.
export function useArrastreParaCerrar(onCerrar, { umbral = 100, velocidadMin = 500, cuerpo = null } = {}) {
  const y = useMotionValue(0)
  // Lo que se mueve (quien usa esto le pone `ref={arrastre.panel}`), para que
  // la vuelta la anime el navegador (ver ui/volver.js).
  const panel = useRef(null)
  const vuelta = useRef(null)
  const inicioY = useRef(null)
  const inicioT = useRef(0)

  function alEmpezar(ev) {
    try { ev.currentTarget.setPointerCapture(ev.pointerId) } catch { /* el navegador puede negarlo */ }
    cortar(panel.current, y, vuelta.current)
    // Cogido a medio volver: se sigue desde donde se ve.
    inicioY.current = ev.clientY - y.get()
    inicioT.current = performance.now()
  }
  function alMover(ev) {
    if (inicioY.current == null) return
    // Solo hacia abajo: hacia arriba no se despega del borde.
    y.set(Math.max(0, ev.clientY - inicioY.current))
  }
  function alSoltar(ev) {
    if (inicioY.current == null) return
    const recorrido = Math.max(0, ev.clientY - inicioY.current)
    const velocidad = (recorrido / Math.max(1, performance.now() - inicioT.current)) * 1000
    inicioY.current = null
    // Distancia O velocidad: un tirón corto y rápido también cierra.
    if (recorrido > umbral || velocidad > velocidadMin) onCerrar()
    else vuelta.current = volverASuSitio(panel.current, y)
  }

  // Con el dedo, desde cualquier punto de la hoja, si lo que se desplaza dentro
  // está arriba del todo. Con eventos táctiles y no con el drag de Motion, que
  // dejaría el contenido sin scroll (ver arriba). Lo que tenga su propio gesto
  // lleva data-propio.
  const cerrar = useRef(onCerrar)
  cerrar.current = onCerrar
  const conCuerpo = !!cuerpo
  useEffect(() => {
    const el = panel.current
    if (!el || !conCuerpo) return
    let ini = null, tira = false, ult = null
    const alPosar = ev => {
      ini = null; tira = false
      if (ev.touches.length > 1 || ev.target.closest('[data-propio], input, textarea, select')) return
      const t = ev.touches[0]
      ini = { x: t.clientX, y: t.clientY }
      ult = { y: t.clientY, t: ev.timeStamp, v: 0 }
    }
    const alMoverDedo = ev => {
      if (!ini || inicioY.current != null) return
      const t = ev.touches[0], dy = t.clientY - ini.y, dx = t.clientX - ini.x
      if (!tira) {
        if (Math.abs(dx) > 8 && Math.abs(dx) > dy) { ini = null; return }
        if (dy < 7) { if (dy < -7) ini = null; return }
        // Ni la lista de la hoja ni otra de dentro pueden tener por dónde bajar.
        for (let n = ev.target; n && n !== el; n = n.parentElement) if (n.scrollTop > 0) { ini = null; return }
        cortar(el, y, vuelta.current)
        tira = true
        ini.y = t.clientY - y.get()
        document.activeElement?.blur?.()
      }
      ev.preventDefault()
      ult = { y: t.clientY, t: ev.timeStamp, v: (t.clientY - ult.y) / Math.max(1, ev.timeStamp - ult.t) }
      y.set(Math.max(0, t.clientY - ini.y))
    }
    const alLevantar = () => {
      if (!ini || !tira) return
      ini = null; tira = false
      if (y.get() > umbral || ult.v * 1000 > velocidadMin) cerrar.current()
      else vuelta.current = volverASuSitio(el, y)
    }
    el.addEventListener('touchstart', alPosar, { passive: true })
    el.addEventListener('touchmove', alMoverDedo, { passive: false })
    el.addEventListener('touchend', alLevantar)
    el.addEventListener('touchcancel', alLevantar)
    return () => {
      el.removeEventListener('touchstart', alPosar)
      el.removeEventListener('touchmove', alMoverDedo)
      el.removeEventListener('touchend', alLevantar)
      el.removeEventListener('touchcancel', alLevantar)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conCuerpo, umbral, velocidadMin])

  return {
    y,
    panel,
    // Se reparten sobre el asa. touch-action:none ahí es inofensivo: el asa no
    // scrollea nada.
    asa: {
      onPointerDown: alEmpezar,
      onPointerMove: alMover,
      onPointerUp: alSoltar,
      onPointerCancel: alSoltar,
      style: { touchAction: 'none' },
    },
  }
}
