import { useEffect, useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { usePresence } from 'motion/react'
import { vueltaYaAnimada } from '../../platform/capas'
import { algoEncima } from '../../ui/barra'
import { movimientoReducido } from '../../ui/telon'

// La conversación en el móvil: entra desde la derecha, a pantalla completa, y
// se va por donde vino. También tirando de ella con el dedo hacia la derecha,
// desde cualquier punto. Todo son transforms del navegador (Web Animations).
const MUELLE = 'cubic-bezier(.22,1,.3,1)'

export default function PantallaChat({ onCerrar, children }) {
  const panel = useRef(null), velo = useRef(null)
  const [presente, quitar] = usePresence()
  const cerrarRef = useRef(onCerrar)
  cerrarRef.current = onCerrar

  // La barra de las secciones se aparta mientras esto esté encima.
  useEffect(() => { if (presente) return algoEncima() }, [presente])

  useLayoutEffect(() => {
    const p = panel.current, v = velo.current
    if (presente) {
      if (movimientoReducido()) return
      const A = [
        p.animate([{ transform: 'translateX(100%)' }, { transform: 'none' }], { duration: 460, easing: MUELLE }),
        v.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300 }),
      ]
      return () => A.forEach(a => a.cancel())
    }
    if (p.contains(document.activeElement)) document.activeElement.blur()
    if (movimientoReducido() || vueltaYaAnimada()) { quitar(); return }
    const x = new DOMMatrixReadOnly(getComputedStyle(p).transform).m41, o = getComputedStyle(v).opacity
    // Ya arrastrada un trecho, le queda menos camino.
    const ms = 200 + 160 * (1 - x / p.offsetWidth)
    v.animate([{ opacity: o }, { opacity: 0 }], { duration: ms, fill: 'forwards' })
    const a = p.animate([{ transform: `translateX(${x}px)` }, { transform: 'translateX(100%)' }], { duration: ms, easing: x > 1 ? 'cubic-bezier(.2,.6,.4,1)' : 'cubic-bezier(.4,0,.5,1)', fill: 'forwards' })
    a.onfinish = quitar
    const red = setTimeout(quitar, ms + 200)
    return () => clearTimeout(red)
  }, [presente, quitar])

  useEffect(() => {
    const p = panel.current, v = velo.current
    let ini = null, tira = false, ult = null
    const posar = ev => {
      if (ev.touches.length > 1) { ini = null; return }
      const t = ev.touches[0]
      ini = { x: t.clientX, y: t.clientY }; ult = { x: t.clientX, t: ev.timeStamp, v: 0 }; tira = false
    }
    const mover = ev => {
      if (!ini) return
      const t = ev.touches[0], dx = t.clientX - ini.x, dy = t.clientY - ini.y
      if (!tira) {
        if (Math.abs(dy) > 9 || dx < -9) { ini = null; return }
        if (dx < 11 || !ev.cancelable) return
        // Con texto seleccionado se están moviendo sus tiradores, no esto.
        if (!getSelection()?.isCollapsed) { ini = null; return }
        tira = true; ini.x = t.clientX
        document.activeElement?.blur()
      }
      ev.preventDefault()
      const x = Math.max(0, t.clientX - ini.x)
      ult = { x: t.clientX, t: ev.timeStamp, v: (t.clientX - ult.x) / Math.max(1, ev.timeStamp - ult.t) }
      p.getAnimations().forEach(a => a.cancel())
      p.style.transform = `translateX(${x}px)`
      v.style.opacity = 1 - x / p.offsetWidth
    }
    const soltar = () => {
      if (!ini || !tira) return
      const x = new DOMMatrixReadOnly(getComputedStyle(p).transform).m41
      ini = null; tira = false
      if (ult.v > 0.45 || x > p.offsetWidth * 0.36) { cerrarRef.current(); return }
      p.animate([{ transform: `translateX(${x}px)` }, { transform: 'none' }], { duration: 380, easing: MUELLE })
      v.animate([{ opacity: v.style.opacity }, { opacity: 1 }], { duration: 300 })
      p.style.transform = ''; v.style.opacity = ''
    }
    p.addEventListener('touchstart', posar, { passive: true })
    p.addEventListener('touchmove', mover, { passive: false })
    p.addEventListener('touchend', soltar)
    p.addEventListener('touchcancel', soltar)
    return () => {
      p.removeEventListener('touchstart', posar)
      p.removeEventListener('touchmove', mover)
      p.removeEventListener('touchend', soltar)
      p.removeEventListener('touchcancel', soltar)
    }
  }, [])

  return createPortal(
    <div className="fixed inset-0 z-50" inert={!presente}>
      <div ref={velo} aria-hidden className="absolute inset-0 bg-velo" />
      <section ref={panel} role="dialog" aria-modal="true" className="chat absolute inset-0 bg-bg [will-change:transform]">
        {children}
      </section>
    </div>,
    document.body,
  )
}
