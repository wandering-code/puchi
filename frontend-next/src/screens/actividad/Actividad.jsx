import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { recordado, recordar } from '../../platform/memoria'
import { AnimatePresence, motion } from 'motion/react'
import { api } from '../../platform/api'
import { useAuth } from '../../platform/auth'
import { useLiveUpdates } from '../../platform/live'
import HojaInferior, { useHoja } from '../luniteca/HojaInferior'
import { FichaDeSuceso, Suceso, sinRepetidos, usarFichaDeSuceso } from './sucesos'
import Avatar from '../../ui/Avatar'
import { IconActividad, IconCheck, IconChevron } from '../../ui/icons'
import { Gente, usarGente } from './gente'
import { CON_AUDIOLIBROS } from '../../platform/variante'
import { tf } from '../../ui/transformar'
import Lista from '../../ui/Lista'
import Techo from '../Techo'

// Lo que va pasando en las estanterías de todos: quién añade, empieza o
// termina un libro.
//
// Es una sección propia y no una pestaña de Luniteca a propósito: Luniteca es
// TU estantería y esto es de todos. Comparten la ficha del libro, que es lo
// que las mantiene unidas sin mezclarlas.
//
// El backend ya decide qué se ve: /activity/feed devuelve la actividad de
// estantería a cualquiera y esconde lo del club (propuestas y votos) a quien
// no es socio, y solo la de cuentas activas (/players, igual). Aquí no hay
// que filtrar nada.

const POR_PAGINA = 50

export default function Actividad() {
  const { player } = useAuth()
  // Lo último que se vio de cada lista (todos, o filtrado por alguien) en esta
  // sesión: se pinta al entrar y se refresca por detrás (platform/memoria).
  const claveDe = quien => `actividad:${quien?.id ?? 'todos'}`
  const [items, setItems] = useState(() => recordado(claveDe(null))?.items ?? null)
  const [hayMas, setHayMas] = useState(() => recordado(claveDe(null))?.hayMas ?? false)
  const [cargandoMas, setCargandoMas] = useState(false)
  const [error, setError] = useState(null)
  const gente = usarGente(player)
  const [filtro, setFiltro] = useState(null)     // jugador por el que se filtra
  const hoja = useHoja()
  const suceso = usarFichaDeSuceso(() => cargar(0).catch(() => {}))
  const { abrirElLibro, abriendo } = suceso

  const cargar = useCallback(async (desde = 0, filtrarPor = filtro) => {
    const params = new URLSearchParams({ limit: String(POR_PAGINA), offset: String(desde) })
    if (filtrarPor) params.set('player_id', String(filtrarPor.id))
    // Solo /kokito pide "empezó a escuchar": la Puchi normal no lo recibe.
    if (CON_AUDIOLIBROS) params.set('con_escucha', 'true')
    const datos = await api(`/activity/feed?${params}`)
    setHayMas(datos.has_more)
    const nuevos = datos.items
    setItems(previos => (desde === 0 ? nuevos : [...(previos || []), ...nuevos]))
  }, [filtro])

  useEffect(() => {
    let vigente = true
    const antes = recordado(claveDe(filtro))
    // Al elegir a alguien, lo suyo que ya estaba en pantalla se queda mientras
    // llega el resto: sin pasar por la lista vacía.
    setItems(previos => {
      if (antes) return antes.items
      const suyo = filtro && previos?.filter(x => x.player?.id === filtro.id)
      return suyo?.length ? suyo : null
    })
    if (antes) setHayMas(antes.hayMas)
    cargar(0).catch(e => { if (vigente) setError(e.message) })
    return () => { vigente = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cargar])
  useEffect(() => { if (items) recordar(claveDe(filtro), { items, hayMas }) }, [items, hayMas, filtro])

  // Lo que pasa en otro dispositivo aparece aquí sin recargar, igual que en la
  // estantería: cualquier cambio de estantería deja rastro en el feed.
  const refrescar = useCallback(() => { cargar(0).catch(() => {}) }, [cargar])
  // 'players': activar o desactivar una cuenta esconde o enseña lo suyo.
  useLiveUpdates(['shelf', 'players'], refrescar)
  // Si se desactiva justo la persona por la que se filtra, fuera el filtro.
  useEffect(() => {
    if (filtro && gente?.length > 0 && !gente.some(g => g.jugador.id === filtro.id)) setFiltro(null)
  }, [filtro, gente])

  // Las entradas que ya estaban al llegar la lista salen todas a la vez, sin
  // animar: entrando una a una se veían llegar a destiempo. Solo se anima lo
  // que llega después (en vivo, o al pedir más).
  // `items` va entero, que de él sale por dónde seguir al pedir más.
  const aLaVista = useMemo(() => items && sinRepetidos(items), [items])
  const listaPintada = useRef(false)
  useEffect(() => { listaPintada.current = items !== null }, [items])

  return (
    <div className="pb-6">
      <Techo titulo="Comunidad" />
      <div className="comunidad">
      <section>
        {gente?.length === 0
          ? <p className="py-3 text-[15px] text-ink-dim">Todavía no hay nadie más en Puchi.</p>
          : <Gente gente={gente} />}
      </section>

      <section>
      <div className="flex items-center justify-between gap-3">
        <h3 className="titulo-inicio">Lo último</h3>
        {gente?.length > 1 && (
          <button onClick={hoja.abrir} data-pulsa="0.95" aria-label={`De quién: ${filtro ? filtro.name : 'todos'}`} className="mt-[18px] flex h-11 items-center gap-2 rounded-full bg-surface pl-4 pr-3 text-[15px] font-semibold nav:mt-0">
            {filtro ? filtro.name : 'De todos'}
            <IconChevron className="h-4 w-4 text-ink-dim" />
          </button>
        )}
      </div>

      {error && <p className="text-sm text-danger">{error}</p>}

      {items === null && !error && (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            // 82px: lo que mide una entrada de verdad (portada de 36px + 3 líneas).
            <div key={i} className="h-[82px] animate-pulse rounded-xl2 bg-surface-2" />
          ))}
        </div>
      )}

      {items?.length === 0 && (
        <p className="py-10 text-center text-sm text-ink-mute">
          {filtro ? `${filtro.name} no ha hecho nada por aquí todavía.` : 'Todavía no hay nada que contar.'}
        </p>
      )}

      <AnimatePresence initial={false}>
        <Lista className="sucesos">
          {aLaVista?.map(item => {
            const tuyo = item.player?.id === player?.id
            return (
              <motion.button
                key={item.id}
                initial={listaPintada.current ? { opacity: 0, transform: tf({ y: 6 }) } : false}
                animate={{ opacity: 1, transform: tf({ y: 0 }) }}
                transition={{ duration: 0.18 }}
                onClick={() => abrirElLibro(item, tuyo)}
                className={`suceso ${abriendo === item.id ? 'opacity-60' : ''}`}
              >
                {/* La entrada entera lleva al libro, se toque donde se toque:
                    al registro de quien sea, y a nada más. */}
                <Suceso item={item} tuyo={tuyo} />
              </motion.button>
            )
          })}
        </Lista>
      </AnimatePresence>

      {hayMas && (
        <button
          onClick={async () => {
            setCargandoMas(true)
            await cargar(items?.length || 0).catch(() => {})
            setCargandoMas(false)
          }}
          disabled={cargandoMas}
          className="fila-suelta disabled:opacity-50"
        >
          {cargandoMas ? 'Cargando…' : 'Ver más'}
        </button>
      )}
      </section>
      </div>

      <FichaDeSuceso suceso={suceso} />

      <HojaInferior abierta={hoja.abierta} titulo="Ver lo último de…" onCerrar={hoja.cerrar}>
        <div className="pb-2">
          {[null, ...(gente || []).map(g => g.jugador)].map(j => {
            const puesto = (filtro?.id ?? null) === (j?.id ?? null)
            return (
              <button key={j?.id ?? 'todos'} aria-pressed={puesto} onClick={() => { setFiltro(j && { id: j.id, name: j.name }); hoja.cerrar() }} data-pulsa="0.98" className="flex h-[60px] w-full items-center gap-3.5 text-left">
                {j ? <Avatar jugador={j} size={40} /> : <span className="flex h-10 w-10 items-center justify-center rounded-full bg-accent-soft text-accent"><IconActividad className="h-5 w-5" /></span>}
                <span className="min-w-0 flex-1 truncate font-semibold">{j ? j.name : 'Todos'}</span>
                {puesto && <IconCheck className="h-5 w-5 shrink-0 text-accent" />}
              </button>
            )
          })}
        </div>
      </HojaInferior>
    </div>
  )
}
