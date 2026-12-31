import { createContext, useContext } from 'react'
import { useAuth } from '../platform/auth'
import { usePendientes } from '../platform/pendientes'
import { CON_AUDIOLIBROS, ES_KOKITO } from '../platform/variante'
import Avatar from '../ui/Avatar'
import { usarCantos } from '../platform/diseno'
import { Campana } from './kokito/avisos/Avisos'

// La cabecera de cada pantalla: su nombre, la campana y tu cara, que abre la
// hoja de perfil (lo que no cabe en la barra de abajo). Va DENTRO de la
// pantalla y se va con el scroll: no hay ninguna franja fija arriba.
export const AbrirPerfil = createContext(() => {})

// `cifra` y `dice`: en «Cantos», un número en grande en vez del nombre.
// `sobreColor`: puesta encima de una cabecera teñida, con todo en blanco. `extra`: un botón más,
// antes de la campana.
export default function Techo({ titulo, nota = null, sobreColor = false, cifra = null, dice = null, extra = null }) {
  const { player } = useAuth()
  const abrirPerfil = useContext(AbrirPerfil)
  const { cuantas } = usePendientes()
  const conCifra = usarCantos() && cifra != null
  return (
    <header className={`relative z-[3] pb-2.5 pt-[calc(env(safe-area-inset-top,0px)+var(--aire-techo,0px)+12px)] nav:pt-6 ${sobreColor ? 'sobre-color text-white' : ''}`}>
      <div className="flex min-h-11 items-center gap-1.5">
        <div className="min-w-0 flex-1">
          {/* En /kokito, a la vista siempre: es la misma app que la normal y
              sin esto no hay forma de saber en cuál se está. */}
          {ES_KOKITO && <p className={`text-[10px] font-bold uppercase leading-none tracking-[0.14em] ${sobreColor ? 'text-white/80' : 'text-accent'}`}>Kokito</p>}
          {conCifra
            ? <h2 className="techo-cifra" aria-label={titulo}><b>{cifra}</b><span>{dice}</span></h2>
            : <h2 className="techo-titulo truncate font-display text-[1.625rem] font-bold leading-tight tracking-[-0.02em]">{titulo}</h2>}
        </div>
        {extra}
        {CON_AUDIOLIBROS && <Campana />}
        <button
          onClick={abrirPerfil}
          data-pulsa="0.9"
          aria-label={cuantas > 0 ? `Tu perfil y más, ${cuantas} pendientes` : 'Tu perfil y más'}
          className="relative shrink-0 rounded-full"
        >
          <Avatar jugador={player} size={44} className={sobreColor ? '!border-transparent' : ''} />
          {cuantas > 0 && <span className="absolute right-0 top-0 h-3 w-3 rounded-full bg-accent ring-2 ring-bg" />}
        </button>
      </div>
      {nota && <p className={`mt-1 text-sm ${sobreColor ? 'text-white/80' : 'text-ink-dim'}`}>{nota}</p>}
    </header>
  )
}
