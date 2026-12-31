import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AnimatePresence } from 'motion/react'
import { useAuth } from '../../platform/auth'
import { useChat } from '../../platform/chat'
import { useCapa } from '../../platform/capas'
import { api } from '../../platform/api'
import { recordado } from '../../platform/memoria'
import { usarPantallaAncha } from '../../ui/ancho'
import Avatar from '../../ui/Avatar'
import { useRecolocar } from '../../ui/recolocar'
import { usarPaletaDePortada } from '../luniteca/colorPortada'
import { CarasDelClub, Cuenta, PuntoConectado, hora } from './piezas'
import Conversacion from './Conversacion'
import Desplegable from '../../ui/Desplegable'
import Techo from '../Techo'

// Una sola lista: arriba la conversación del club, con el color del libro que
// se está leyendo, y debajo una fila por persona, esté o no empezada la
// conversación. En el móvil la conversación entra por encima; con ancho de sobra
// se pone al lado.

export default function Diskordkito() {
  const { player } = useAuth()
  const { miId, cargado, canales, otros, estaOnline, sinLeerDe, cuantosSinLeer, abrirDM, mensajesDe } = useChat()
  const ancha = usarPantallaAncha()

  // En una columna, la conversación es una capa (entra en el historial, y el
  // gesto de volver la cierra). En dos, es solo cuál está elegida: no hay nada
  // que cerrar, siempre hay una a la vista.
  const capa = useCapa(null)
  const [elegida, setElegida] = useState(null)
  const abierta = ancha ? elegida : capa.abierta

  const abrir = useCallback((canalId) => {
    if (ancha) setElegida(canalId)
    else capa.abrir(canalId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ancha, capa.abrir])

  const [abriendo, setAbriendo] = useState(null)
  const [error, setError] = useState(null)

  const canalDelClub = useMemo(() => canales.find(c => c.type !== 'dm'), [canales])

  // Una fila por persona del club, con su conversación si ya existe. Ordenadas
  // por lo último que se dijo; las que nunca han hablado, al final por nombre.
  const gente = useMemo(() => {
    const canalDe = new Map(canales.filter(c => c.type === 'dm').map(c => [c.other_player?.id, c]))
    return otros
      .map(persona => ({ persona, canal: canalDe.get(persona.id) || null }))
      .sort((a, b) => {
        const ma = a.canal?.last_message_at, mb = b.canal?.last_message_at
        if (ma && mb) return mb.localeCompare(ma)
        if (ma) return -1
        if (mb) return 1
        return a.persona.name.localeCompare(b.persona.name, 'es')
      })
  }, [canales, otros])

  // Llegar con ?conversacion=ID abre esa: es lo que hace el aviso de un mensaje
  // al tocarlo. No es de una sola vez — ya estando aquí puede llegar otro aviso
  // de otra conversación. Se vacía el parámetro después.
  const [params, setParams] = useSearchParams()
  const pedida = params.get('conversacion')
  useEffect(() => {
    if (!pedida) return
    const id = Number(pedida)
    if (ancha) setElegida(id)
    else capa.reemplazar(id)
    setParams(p => { const q = new URLSearchParams(p); q.delete('conversacion'); return q }, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pedida, ancha])

  // Con dos columnas nunca se está mirando el vacío: al entrar se abre el canal
  // del club, que es el que más se usa.
  useEffect(() => {
    if (ancha && elegida == null && canalDelClub) setElegida(canalDelClub.id)
  }, [ancha, elegida, canalDelClub])

  const hablarCon = useCallback(async ({ persona, canal }) => {
    if (canal) { abrir(canal.id); return }
    setAbriendo(persona.id); setError(null)
    try {
      abrir(await abrirDM(persona.id))
    } catch (err) {
      // Lo normal: esa persona ha dejado de ser del club mientras esta pantalla
      // estaba abierta. Antes fallaba en silencio.
      setError(err.status === 404 || err.status === 403
        ? `${persona.name} ya no está en el club.`
        : (err.message || 'No se ha podido abrir la conversación'))
    } finally {
      setAbriendo(null)
    }
  }, [abrir, abrirDM])

  if (!player?.club_member) return <SinAcceso />
  if (!cargado) return <Cargando />

  const lista = (
    <>
      {canalDelClub && (
        <TarjetaDelClub
          gente={otros.slice(0, 4)}
          enLinea={otros.filter(p => estaOnline(p.id)).length}
          activa={ancha && abierta === canalDelClub.id}
          sinLeer={sinLeerDe(canalDelClub) ? cuantosSinLeer(canalDelClub) : null}
          ultimo={ultimoDe(mensajesDe(canalDelClub.id), canalDelClub, miId, true)}
          onTocar={() => abrir(canalDelClub.id)}
        />
      )}

      <Desplegable abierto={!!error}>
        <p className="pt-4 text-[15px] text-danger">{error}</p>
      </Desplegable>

      {gente.length === 0
        ? <p className="py-6 text-[15px] leading-relaxed text-ink-dim">Todavía no hay nadie más en el club.</p>
        : <Gente>
          {gente.map(fila => (
            <FilaPersona
              key={fila.persona.id}
              {...fila}
              activa={ancha && !!fila.canal && abierta === fila.canal.id}
              conectada={estaOnline(fila.persona.id)}
              sinLeer={fila.canal && sinLeerDe(fila.canal) ? cuantosSinLeer(fila.canal) : null}
              ultimo={ultimoDe(mensajesDe(fila.canal?.id), fila.canal, miId)}
              abriendo={abriendo === fila.persona.id}
              onTocar={() => hablarCon(fila)}
            />
          ))}
        </Gente>}
    </>
  )

  if (ancha) {
    return (
      <div className="flex h-full min-h-0 flex-col">
        <Techo titulo="Diskordkito" />
        <div className="grid min-h-0 flex-1 grid-cols-[minmax(290px,350px)_minmax(0,1fr)] gap-6 pt-2">
          <div className="-mx-2 min-h-0 overflow-y-auto overscroll-contain px-2 pb-2">{lista}</div>
          {abierta != null
            ? <Conversacion key={abierta} canalId={abierta} suelta />
            : <PanelVacio />}
        </div>
      </div>
    )
  }

  return (
    <div className="pb-6">
      <Techo titulo="Diskordkito" />
      {lista}
      <AnimatePresence>
        {capa.abierta != null && <Conversacion key={capa.abierta} canalId={capa.abierta} onCerrar={capa.cerrar} />}
      </AnimatePresence>
    </div>
  )
}

// Lo último que se dijo, para la fila. Mientras no haya llegado (se piden por
// detrás al abrir la app) se deja su sitio.
function ultimoDe(mensajes, canal, miId, conNombre = false) {
  const m = mensajes?.at(-1)
  if (m) {
    const quien = m.player_id === miId ? 'Tú' : conNombre ? m.player_name : ''
    return { quien, texto: m.content, cuando: cuando(m.created_at) }
  }
  return canal?.last_message_at ? { texto: '\u00a0', cuando: cuando(canal.last_message_at) } : null
}

// El color del libro que lee el club, de lo que ya enseñó su pantalla; si nunca
// se ha abierto, se pide.
function usarColorDelClub() {
  const activo = lista => lista?.find(e => e.status === 'active' || e.status === 'reading')?.book?.cover_url
  const [url, setUrl] = useState(() => activo(recordado('club')) || null)
  useEffect(() => {
    if (url) return
    let vigente = true
    api('/shelf/club').then(l => { if (vigente && Array.isArray(l)) setUrl(activo(l) || null) }).catch(() => {})
    return () => { vigente = false }
  }, [url])
  return usarPaletaDePortada(url)?.color
}

const TARJETA = 'canal mt-2 block w-full rounded-xl3 p-5 text-left text-white'

function TarjetaDelClub({ gente, enLinea, activa, sinLeer, ultimo, onTocar }) {
  const color = usarColorDelClub()
  return (
    <button onClick={onTocar} data-pulsa="0.98" aria-current={activa || undefined} className={TARJETA} style={{ '--c': color || 'var(--color-accent)' }}>
      <span className="flex items-center justify-between gap-3">
        <CarasDelClub gente={gente} size={42} sobreColor />
        {sinLeer != null && <Cuenta n={sinLeer} className="bg-white text-[#1b1517]" />}
      </span>
      <span className="mt-4 flex items-baseline gap-2.5">
        <b className="font-display text-[2rem] font-bold leading-none tracking-[-0.02em]">El club</b>
        {enLinea > 0 && <span className="text-[15px] text-white/80">{enLinea} en línea</span>}
      </span>
      <span className="mt-2 flex items-baseline gap-3 text-[15px] leading-snug text-white/90">
        <span className="min-w-0 flex-1 truncate">
          {ultimo ? <>{ultimo.quien && <b className="font-semibold text-white">{ultimo.quien}: </b>}{ultimo.texto}</> : 'Donde habláis entre todos'}
        </span>
        {ultimo && <time className="shrink-0 text-[13px] text-white/75">{ultimo.cuando}</time>}
      </span>
    </button>
  )
}

// Al llegar un mensaje su fila sube a lo alto, y las demás se apartan.
function Gente({ children }) {
  const caja = useRef(null)
  useRecolocar(caja)
  return <div ref={caja} className="relative mt-4">{children}</div>
}

const FILA = 'flex w-full items-center gap-3.5 rounded-xl2 py-2.5 text-left'

function FilaPersona({ persona, activa, conectada, sinLeer, ultimo, abriendo, onTocar }) {
  const pendiente = sinLeer != null
  return (
    <button onClick={onTocar} data-pulsa="0.98" aria-current={activa || undefined} className={`${FILA} nav:px-3 ${activa ? 'bg-surface' : 'nav:hover:bg-surface/60'} ${abriendo ? 'opacity-60' : ''}`}>
      <span className="relative shrink-0">
        <Avatar jugador={persona} size={52} />
        {conectada && <PuntoConectado />}
      </span>
      <span className="min-w-0 flex-1">
        <b className="block truncate text-[17px] font-semibold leading-snug">{persona.name}</b>
        <span className={`block truncate text-[15px] leading-snug ${pendiente ? 'font-semibold text-ink' : 'text-ink-dim'}`}>
          {ultimo ? <>{ultimo.quien && `${ultimo.quien}: `}{ultimo.texto}</> : 'Sin mensajes todavía'}
        </span>
      </span>
      {ultimo && <time className="shrink-0 text-[13px] text-ink-dim">{ultimo.cuando}</time>}
      {pendiente && <Cuenta n={sinLeer} />}
    </button>
  )
}

function PanelVacio() {
  return <div className="flex min-h-0 items-center justify-center rounded-xl3 text-[15px] text-ink-dim ring-1 ring-line">Elige con quién hablar.</div>
}

// La hora si es de hoy, "ayer", el día de la semana si es de esta, y la fecha
// si es más viejo.
function cuando(iso) {
  const fecha = new Date(iso)
  const ahora = new Date()
  if (fecha.toDateString() === ahora.toDateString()) return hora(iso)
  const ayer = new Date(ahora); ayer.setDate(ahora.getDate() - 1)
  if (fecha.toDateString() === ayer.toDateString()) return 'ayer'
  if (ahora - fecha < 6 * 24 * 3600 * 1000) return fecha.toLocaleDateString('es', { weekday: 'short' })
  return fecha.toLocaleDateString('es', { day: 'numeric', month: 'short' })
}

// Mientras llega el chat: lo mismo, con la forma de lo de verdad, para que nada
// se recoloque.
function Cargando() {
  return (
    <div>
      <Techo titulo="Diskordkito" />
      <div aria-hidden className="nav:max-w-[350px]">
        <div className="mt-2 h-[158px] animate-pulse rounded-xl3 bg-surface" />
        <div className="mt-4">
          {[0, 1, 2, 3].map(i => (
            <div key={i} className={FILA}>
              <span className="h-[52px] w-[52px] shrink-0 animate-pulse rounded-full bg-surface" />
              <span className="flex-1 space-y-2.5"><span className="block h-3.5 w-24 animate-pulse rounded-full bg-surface" /><span className="block h-3 w-44 animate-pulse rounded-full bg-surface" /></span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function SinAcceso() {
  return (
    <div>
      <Techo titulo="Diskordkito" />
      <p className="mt-2 max-w-prose text-[15px] leading-relaxed text-ink-dim">
        Hablar por aquí es cosa del club de lectura. Si crees que deberías estar, pídeselo al admin.
      </p>
    </div>
  )
}
