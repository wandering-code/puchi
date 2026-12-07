import { useState } from 'react'
import { flushSync } from 'react-dom'
import { api } from '../../platform/api'
import { conCirculo } from '../../platform/tema'
import { LLEGADA, enCss } from '../../ui/curvas'
import { EVENTOS, enTemporada, modosDeEventos, ponerEventoPropio, ponerModos } from '../../eventos'
import { usarEventoDeTemporada, usarEventoPropio } from '../../eventos/usarEvento'

// Administración › Temporada: los eventos (Halloween, Navidad…) fuera de su
// calendario. Dos cosas distintas:
//
//   Para todos   cada evento sale en sus fechas, siempre o nunca. Lo guarda el
//                backend (/eventos) y les llega a todos al abrir la app. Cada
//                uno sigue pudiendo quitarse la decoración en Ajustes.
//   Solo para mí lo que ve el admin en su cuenta, sin tocar a nadie: para
//                mirar cómo queda un evento antes de ponerlo.
//
// Lo de "solo para mí" manda sobre lo de todos (ver eventoActual en
// src/eventos/index.js). El cambio se ve con el mismo círculo que el tema.

const MODOS = [
  { id: 'calendario', label: 'En su fecha' },
  { id: 'siempre',    label: 'Siempre' },
  { id: 'nunca',      label: 'Nunca' },
]

function fecha(mmdd) {
  const [m, d] = mmdd.split('-').map(Number)
  return new Date(2000, m - 1, d).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })
}

// Un selector de varias opciones con la pastilla que se desliza, como las
// pestañas de arriba.
function Selector({ opciones, valor, onCambiar, ocupado }) {
  const i = Math.max(0, opciones.findIndex(o => o.id === valor))
  return (
    <div className={`relative mt-3 flex gap-1 rounded-xl2 bg-surface-2 p-1 ${ocupado ? 'opacity-60' : ''}`}>
      <span
        aria-hidden
        className="absolute inset-y-1 left-1 rounded-[10px] bg-surface shadow-sm"
        style={{
          width: `calc((100% - 8px - ${(opciones.length - 1) * 4}px) / ${opciones.length})`,
          transform: `translateX(calc(${i} * (100% + 4px)))`,
          transition: `transform ${enCss(LLEGADA)}`,
        }}
      />
      {opciones.map(o => (
        <button
          key={o.id}
          type="button"
          disabled={ocupado}
          aria-pressed={o.id === valor}
          onClick={e => o.id !== valor && onCambiar(o.id, { x: e.clientX, y: e.clientY })}
          className={`relative flex-1 rounded-[10px] py-2 text-[13px] font-semibold transition-colors ${o.id === valor ? 'text-ink' : 'text-ink-dim'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export default function Temporada() {
  const { evento: ahora, motivo } = usarEventoDeTemporada()
  const [propio, ponerPropio] = usarEventoPropio()
  const [modos, setModos] = useState(modosDeEventos)
  const [guardando, setGuardando] = useState(null)
  const [error, setError] = useState(null)

  async function cambiarModo(id, modo, origen) {
    setGuardando(id)
    setError(null)
    try {
      const r = await api('/eventos', { method: 'PUT', body: { modos: { [id]: modo } } })
      setModos(r.modos)
      conCirculo(origen, 'encendiendo', () => flushSync(() => ponerModos(r.modos)))
    } catch (err) {
      setError(err.message || 'No se ha podido guardar')
    } finally {
      setGuardando(null)
    }
  }

  function cambiarPropio(v, origen) {
    const valor = v === 'general' ? null : v
    conCirculo(origen, 'encendiendo', () => flushSync(() => { ponerPropio(valor); ponerEventoPropio(valor) }))
  }

  const opcionesPropio = [
    { id: 'general', label: 'General' },
    ...EVENTOS.map(e => ({ id: e.id, label: e.nombre })),
    { id: 'ninguno', label: 'Ninguno' },
  ]

  return (
    <div className="entra mt-5 space-y-3" style={{ '--entra-desde': 'translateY(6px)', '--entra-dura': '200ms' }}>
      <p className="text-sm text-ink-dim">
        {ahora
          ? `Ahora se ve ${ahora.nombre}${motivo === 'propio' ? ', solo para ti' : motivo === 'siempre' ? ', puesto para todos' : motivo === 'url' ? ', por la URL' : ', por su fecha'}.`
          : 'Ahora no hay ningún evento puesto.'}
      </p>

      <section className="rounded-xl2 border border-line bg-surface p-4">
        <h3 className="font-semibold">Solo para mí</h3>
        <p className="mt-0.5 text-xs text-ink-mute">Para ver un evento sin que les salga a los demás. Manda sobre lo de todos.</p>
        <Selector opciones={opcionesPropio} valor={propio || 'general'} onCambiar={cambiarPropio} />
      </section>

      <p className="px-1 pt-2 text-xs uppercase tracking-wider text-ink-mute">Para todos</p>
      {EVENTOS.map(e => {
        const modo = modos[e.id] || 'calendario'
        return (
          <section key={e.id} className="rounded-xl2 border border-line bg-surface p-4">
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="font-semibold">{e.nombre}</h3>
              <span className="text-xs text-ink-mute">
                {fecha(e.desde)} – {fecha(e.hasta)}{enTemporada(e) ? ' · en fecha' : ''}
              </span>
            </div>
            <Selector
              opciones={MODOS}
              valor={modo}
              ocupado={guardando === e.id}
              onCambiar={(m, origen) => cambiarModo(e.id, m, origen)}
            />
          </section>
        )
      })}
      <p className="px-1 text-xs leading-relaxed text-ink-mute">
        Si hay más de uno en «Siempre», sale el primero de la lista. Cada persona puede quitarse la decoración en Ajustes.
      </p>
      {error && <p className="text-sm text-danger">{error}</p>}
    </div>
  )
}
