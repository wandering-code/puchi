import { useEffect, useRef } from 'react'
import { flushSync } from 'react-dom'
import { useNavigate } from 'react-router-dom'

// Pasar de una sección de la barra a la de al lado deslizando el dedo, en el
// móvil. La vecina se monta al empezar el gesto, pegada al borde, y las dos van
// con el dedo; al soltar, acaban el recorrido o vuelven.
//
// `asomar(ruta, lado)` monta la vecina (lado 1, a la derecha; -1, a la
// izquierda) y `asomar(null)` la quita. Suele estar ya preparada (ver Shell). Quien pinta las secciones (Shell) no
// vuelve a animar la que ya llega movida desde aquí: ver `llegaConElDedo`.
export const BORDE = 28   // de ahí parte el gesto de volver de iOS

let movida = null
export function llegaConElDedo(nodo) {
  const si = movida === nodo
  if (si) movida = null
  return si
}

export const seDesplazaDeLado = (n, zona) => {
  for (; n && n !== zona; n = n.parentElement) {
    if (n.dataset?.scroll === 'pantalla') return false
    if (n.scrollWidth > n.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(n).overflowX)) return true
  }
  return false
}

// Cómo acaba lo que se ha soltado: sale a la velocidad que llevaba el dedo
// (`vel`, px/ms) y se va frenando.
export function frenada(queda, ancho, vel) {
  let duration = 260 + 160 * Math.min(1, queda / ancho)
  if (vel) duration = Math.max(200, Math.min(duration, 4 * queda / vel))
  const pendiente = Math.min(4, Math.max(1.6, vel * duration / queda))
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) duration = 1
  return { duration, easing: `cubic-bezier(.25,${(pendiente * 0.25).toFixed(3)},.3,1)`, fill: 'forwards' }
}

// Lo que se mueve la pantalla: lo que ya había andado el dedo no se da de golpe
// ni se pierde, se recupera en los primeros píxeles, yendo un poco más deprisa
// que él. Sin vecina, cede un poco.
export function conElDedo(andado, resto, ancho, hay) {
  const d = Math.max(0, andado - resto * Math.max(0, 1 - Math.max(0, andado - resto) / (resto * 2.5)))
  return hay ? Math.min(d, ancho) : 56 * (1 - Math.exp(-d / 160))
}

export function usarDeslizar(zona, rutas, ahora, asomar) {
  const navegar = useNavigate()
  const vivo = useRef(null)
  vivo.current = { rutas, ahora, asomar, navegar }

  useEffect(() => {
    const caja = zona.current
    if (!caja) return
    let ini = null, g = null, ocupado = false
    const secciones = () => [...caja.children].filter(e => e.matches('[data-seccion-app]'))
    const poner = (e, x) => { e.style.transform = `translate3d(${x}px,0,0)` }

    const alPosar = ev => {
      if (g) return
      ini = null
      const t = ev.touches[0]
      if (ocupado || ev.touches.length > 1 || innerWidth >= 900 || secciones().length !== 1) return
      if (t.clientX < BORDE || t.clientX > innerWidth - BORDE) return
      if (!vivo.current.rutas.includes(vivo.current.ahora)) return
      // Escribiendo, el dedo mueve el cursor o la selección.
      if (document.activeElement?.matches('input, textarea, [contenteditable]')) return
      if (ev.target.closest('[data-propio], input[type="range"]') || seDesplazaDeLado(ev.target, caja)) return
      ini = { x: t.clientX, y: t.clientY, ult: t.clientX, t: ev.timeStamp, v: 0 }
    }

    const alMover = ev => {
      if (!ini) return
      const t = ev.touches[0]
      const dt = ev.timeStamp - ini.t, antes = ini.ult
      if (dt > 0) { ini.v = ini.v * 0.3 + ((t.clientX - ini.ult) / dt) * 0.7; ini.ult = t.clientX; ini.t = ev.timeStamp }
      if (!g) {
        if (ev.touches.length > 1) { ini = null; return }
        const dx = t.clientX - ini.x, dy = t.clientY - ini.y
        if (Math.abs(dy) > 9 && Math.abs(dy) * 1.3 > Math.abs(dx)) { ini = null; return }
        if (Math.abs(dx) < 8) return
        if (!ev.cancelable) { ini = null; return }
        ev.preventDefault()
        const { rutas: r, ahora: a, asomar: monta } = vivo.current
        const lado = dx < 0 ? 1 : -1
        const ruta = r[r.indexOf(a) + lado]
        const [vieja] = secciones()
        // Montada ya, en este mismo evento: así no hay un hueco vacío al lado.
        if (ruta) flushSync(() => monta(ruta, lado))
        const nueva = secciones().find(e => e !== vieja) || null
        g = { lado, ruta, vieja, nueva, ancho: caja.offsetWidth, resto: null, x: 0 }
        return
      }
      ev.preventDefault()
      const andado = (ini.x - t.clientX) * g.lado
      g.resto ??= Math.max(8, andado - Math.abs(t.clientX - antes))
      // Solo hacia el lado por el que se ha empezado.
      g.x = -g.lado * conElDedo(andado, g.resto, g.ancho, g.nueva)
      poner(g.vieja, g.x)
      if (g.nueva) poner(g.nueva, g.x + g.lado * g.ancho)
    }

    const alSoltar = ev => {
      if (g && ev.touches.length) return
      const { v = 0, t: cuando } = ini || {}
      ini = null
      if (!g) return
      const { lado, ruta, vieja, nueva, ancho, x } = g
      g = null
      // Parado antes de soltar no es un tirón.
      const hacia = ev.timeStamp - cuando > 90 ? 0 : -v * lado
      const pasa = nueva && ev.type !== 'touchcancel' && (hacia > 0.35 || (Math.abs(x) > ancho * 0.3 && hacia > -0.2))
      const fin = pasa ? -lado * ancho : 0
      const como = frenada(Math.max(1, Math.abs(fin - x)), ancho, Math.max(0, pasa ? hacia : -hacia))
      const mover = (e, de, a) => e.animate(
        [{ transform: `translate3d(${de}px,0,0)` }, { transform: `translate3d(${a}px,0,0)` }],
        como)
      const deVieja = mover(vieja, x, fin)
      const deNueva = nueva && mover(nueva, x + lado * ancho, fin + lado * ancho)
      // Quieta no puede tener transform: descolocaría lo que se pega arriba.
      vieja.style.transform = ''
      if (pasa) {
        nueva.style.transform = ''
        deNueva.onfinish = () => deNueva.cancel()
        movida = nueva
        // Con el movimiento ya en marcha: el cambio de sección no lo retrasa.
        requestAnimationFrame(() => requestAnimationFrame(() => vivo.current.navegar(ruta)))
      } else {
        ocupado = true
        // También si la corta un toque en la barra a medio volver.
        deVieja.oncancel = () => { ocupado = false; deNueva?.cancel(); if (nueva) vivo.current.asomar(null) }
        deVieja.onfinish = () => deVieja.cancel()
      }
    }

    caja.addEventListener('touchstart', alPosar, { passive: true })
    caja.addEventListener('touchmove', alMover, { passive: false })
    caja.addEventListener('touchend', alSoltar)
    caja.addEventListener('touchcancel', alSoltar)
    return () => {
      caja.removeEventListener('touchstart', alPosar)
      caja.removeEventListener('touchmove', alMover)
      caja.removeEventListener('touchend', alSoltar)
      caja.removeEventListener('touchcancel', alSoltar)
    }
  }, [zona])
}
