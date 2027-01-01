import { useEffect, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { useIsPresent } from 'motion/react'
import { NavLink, useLocation } from 'react-router-dom'
import { useAuth } from '../platform/auth'
import { useChat } from '../platform/chat'
import { useIsTyping } from '../platform/viewport'
import { ponerEscribe } from '../ui/barra'
import { IconPlus } from '../ui/icons'
import { deLaBarra, seccionesDe } from './secciones'

// La navegación: abajo y al alcance del pulgar en el móvil, con añadir un libro
// en medio; en pantallas anchas, una columna a la izquierda con todas las
// secciones (.lateral). Cuál se ve lo decide el CSS.
//
// En portal a <body>: al abrir un libro tiene que quedar por delante de él
// mientras se aparta, y dentro de #root su z-index no se mide con el de las
// fichas. El movimiento es todo CSS (ver .barra en index.css y ui/barra.js).
export default function BarraInferior({ onNavegar, onAnadir }) {
  const { player } = useAuth()
  const { pathname } = useLocation()
  const { sinLeer } = useChat() || {}
  const escribiendo = useIsTyping()
  const presente = useIsPresent()
  const secciones = useMemo(() => deLaBarra(player), [player])
  useEffect(() => { ponerEscribe(escribiendo); return () => ponerEscribe(false) }, [escribiendo])

  const donde = secciones.findIndex(s => s.to === pathname)
  const casilla = donde < 0 ? null : donde < 2 ? donde : donde + 1

  // Tocar la sección en la que ya se está sube arriba del todo.
  const tocar = (ev, to) => {
    if (to !== pathname) return onNavegar?.()
    ev.preventDefault()
    document.querySelector('[data-scroll="pantalla"]')?.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const todas = useMemo(() => seccionesDe(player), [player])
  const fila = todas.findIndex(s => s.to === pathname)
  const enlace = ({ to, corto, label, Icon }) => (
    <NavLink key={to} to={to} end={to === '/'} onClick={ev => tocar(ev, to)} data-pulsa="0.9" className="barra-boton">
      <span className="relative">
        <Icon className="h-6 w-6" />
        {to === '/diskordkito' && sinLeer > 0 && (
          <span className="absolute -right-2.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold tabular-nums text-on-accent ring-2 ring-surface">
            {sinLeer > 9 ? '9+' : sinLeer}
          </span>
        )}
      </span>
      <span className="text-[11.5px] font-semibold leading-none">{corto || label}</span>
    </NavLink>
  )

  return createPortal(
    <>
    <nav aria-label="Todas las secciones" className="lateral" data-ida={presente ? undefined : ''}>
      <span className="lateral-marca"><img src={`${import.meta.env.BASE_URL}icons/splash-logo.webp?v=2`} alt="" />Puchi</span>
      <button onClick={onAnadir} data-pulsa="0.97" aria-label="Añadir libro" className="lateral-anadir"><IconPlus className="h-5 w-5" /><span>Añadir libro</span></button>
      <div className="lateral-lista">
        <i aria-hidden style={{ '--i': Math.max(0, fila), opacity: fila < 0 ? 0 : 1 }} />
        {todas.map(({ to, label, Icon }) => (
          <NavLink key={to} to={to} end={to === '/'} onClick={ev => tocar(ev, to)} title={label}>
            <Icon className="h-[22px] w-[22px] shrink-0" />
            <span>{label}</span>
            {to === '/diskordkito' && sinLeer > 0 && <b>{sinLeer > 9 ? '9+' : sinLeer}</b>}
          </NavLink>
        ))}
      </div>
    </nav>
    <nav aria-label="Secciones" className="barra" data-ida={presente ? undefined : ''}>
      <span aria-hidden className="barra-marca" style={{ '--i': casilla ?? 0, opacity: casilla == null ? 0 : 1 }} />
      {secciones.slice(0, 2).map(enlace)}
      <button onClick={onAnadir} aria-label="Añadir libro" data-pulsa="0.9" className="flex h-[54px] w-[54px] items-center justify-center justify-self-center rounded-full bg-accent text-on-accent">
        <IconPlus className="h-6 w-6" />
      </button>
      {secciones.slice(2).map(enlace)}
    </nav>
    </>,
    document.body,
  )
}
