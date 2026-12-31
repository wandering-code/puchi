import { flushSync } from 'react-dom'
import { NavLink } from 'react-router-dom'
import { useAuth } from '../platform/auth'
import { usePendientes } from '../platform/pendientes'
import { usarTema } from '../platform/preferencias'
import { cambiarDeTema } from '../platform/tema'
import Adorno from '../eventos/Adorno'
import Avatar from '../ui/Avatar'
import { IconChevron, IconLuna, IconSol } from '../ui/icons'
import HojaInferior, { useHoja } from './luniteca/HojaInferior'
import TuPerfil from './ajustes/TuPerfil'
import { fueraDeLaBarra } from './secciones'

// Lo que se abre al tocar tu cara: las secciones que no caben en la barra y el
// tema, que es lo único del aspecto que se cambia sobre la marcha.
export default function HojaPerfil({ abierta, onCerrar, onNavegar }) {
  const { player } = useAuth()
  const { cuantas } = usePendientes()
  const editar = useHoja()
  return (
    <>
    <HojaInferior
      abierta={abierta}
      onCerrar={onCerrar}
      titulo={<span className="flex items-center gap-3"><Avatar jugador={player} size={40} /><span className="truncate">{player?.name}</span><Adorno sitio="menu" /></span>}
      etiqueta="Tu perfil y más"
    >
      <button onClick={editar.abrir} data-pulsa="0.98" className="mb-3 flex h-14 w-full items-center rounded-xl2 bg-surface px-4 text-left text-base font-semibold">
        <span className="flex-1">Editar tu perfil</span><IconChevron className="h-4 w-4 -rotate-90 text-ink-mute" />
      </button>
      <nav className="overflow-hidden rounded-xl2 bg-surface">
        {fueraDeLaBarra(player).map(({ to, label, Icon }) => (
          <NavLink
            key={to}
            to={to}
            onClick={onNavegar}
            className={({ isActive }) => `flex h-14 items-center gap-3.5 border-b border-line px-4 last:border-0 active:bg-surface-2 ${isActive ? 'font-semibold text-accent' : 'text-ink'}`}
          >
            <Icon className="h-[22px] w-[22px] shrink-0" />
            <span className="flex-1 text-base">{label}</span>
            {to === '/admin' && cuantas > 0 && (
              <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-accent px-1.5 text-xs font-bold tabular-nums text-on-accent">{cuantas}</span>
            )}
            <IconChevron className="h-4 w-4 -rotate-90 text-ink-mute" />
          </NavLink>
        ))}
      </nav>
      <Tema />
    </HojaInferior>
    <TuPerfil abierta={!!editar.abierta} onCerrar={editar.cerrar} />
    </>
  )
}

// El tema nuevo entra por un círculo que se abre desde el botón tocado, y
// guardar la preferencia va dentro de la transición y con flushSync (ver
// cambiarDeTema en platform/tema.js).
function Tema() {
  const [tema, ponerTema] = usarTema()
  const elegir = (siguiente, ev) => {
    if (siguiente === tema) return
    const caja = ev.currentTarget.getBoundingClientRect()
    cambiarDeTema(siguiente, { x: caja.left + caja.width / 2, y: caja.top + caja.height / 2 }, () => flushSync(() => ponerTema(siguiente)))
  }
  return (
    <div role="radiogroup" aria-label="Tema" className="relative mt-3 grid grid-cols-2 rounded-xl2 bg-surface p-1.5">
      <span aria-hidden className="absolute inset-y-1.5 left-1.5 w-[calc(50%-6px)] rounded-2xl bg-bg sombra-pastilla transition-transform duration-300 ease-out-soft" style={{ transform: `translateX(${tema === 'oscuro' ? 100 : 0}%)` }} />
      {[['claro', 'Claro', IconSol], ['oscuro', 'Oscuro', IconLuna]].map(([id, nombre, Icono]) => (
        <button key={id} role="radio" aria-checked={tema === id} onClick={ev => elegir(id, ev)} className={`relative flex h-11 items-center justify-center gap-2 text-[15px] font-semibold transition-colors ${tema === id ? 'text-ink' : 'text-ink-dim'}`}>
          <Icono className="h-[18px] w-[18px]" />{nombre}
        </button>
      ))}
    </div>
  )
}
