import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { api } from './api'
import { useAuth } from './auth'
import { enviarPorWS } from './live'

// Conversaciones, mensajes y quién está conectado.
//
// Vive **por encima de las pantallas**, no dentro de la de Diskordkito, por dos
// motivos que no son negociables:
//
// 1. Los avisos tienen que llegar estés donde estés. Si esto viviera dentro de
//    la pantalla del chat, cerrarla dejaría de enterarse de los mensajes — que
//    es justo cuando hace falta el aviso.
// 2. El número de conversaciones sin leer sale en el menú lateral, que tampoco
//    es parte de esa pantalla.
//
// Lo que NO hace: decidir qué se ve. Quién está mirando qué conversación lo
// dice la pantalla con `mirando()`, y esto solo lo usa para no avisar de un
// mensaje que ya tienes delante y para marcarlo leído.

const ChatContext = createContext(null)

// Los mensajes salen del servidor en UTC pero sin decirlo, y el navegador los
// tomaba por hora local: se veían con una o dos horas de menos, y uno recién
// llegado podía darse por leído.
const conZona = m => (/[zZ]$|[+-]\d\d:\d\d$/.test(m.created_at) ? m : { ...m, created_at: `${m.created_at}Z` })

const POR_TANDA = 60
let numero = 0

// Lo que el club llama "el canal de todos". El backend lo crea al arrancar y
// mete ahí a cada miembro; aquí se reconoce por el nombre para poder pintarlo
// distinto y dejarlo siempre el primero.
export const CANAL_DEL_CLUB = 'club-general'

export function ChatProvider({ children }) {
  const { player } = useAuth()
  const miId = player?.id
  const puede = !!player?.club_member

  const [jugadores, setJugadores] = useState([])
  const [canales, setCanales] = useState([])
  const [mensajes, setMensajes] = useState({})   // { [canalId]: [...] }
  const [online, setOnline] = useState([])
  const [cargado, setCargado] = useState(false)

  // Qué conversación se está viendo de VERDAD ahora mismo. En un ref y no en
  // estado: lo lee el oyente del WebSocket, que se engancha una sola vez, y si
  // fuera estado tendría que reengancharse en cada cambio.
  const mirandoRef = useRef(null)
  const mirando = useCallback((canalId) => { mirandoRef.current = canalId }, [])
  const mensajesRef = useRef(mensajes)
  mensajesRef.current = mensajes

  // Los avisos los pinta quien quiera (App); aquí solo se dice qué ha pasado.
  const alLlegarMensaje = useRef(null)
  const conectadoAntes = useRef(false)
  const alAvisarDe = useCallback(fn => { alLlegarMensaje.current = fn }, [])

  const cargarCanales = useCallback(async () => {
    const datos = await api('/channels').catch(() => null)
    // Se descartan las conversaciones huérfanas: un uno a uno cuyo
    // interlocutor ya no existe. Pasa de verdad — al borrar una cuenta, el
    // backend quita sus membresías pero el canal se queda con la otra
    // persona dentro—, y sin esto sale una fila con una estrella y "Alguien"
    // que no lleva a ninguna parte.
    if (datos) setCanales(datos.filter(c => c.type !== 'dm' || c.other_player))
    return datos
  }, [])

  const cargarJugadores = useCallback(async () => {
    const datos = await api('/players').catch(() => null)
    if (!datos) return
    setJugadores(datos)
    // Un mensaje guarda el nombre, color y avatar de quien lo escribió EN ESE
    // momento. Si alguien se cambia el nombre o la foto, los mensajes que ya
    // están en pantalla se quedarían con los datos viejos hasta recargar la
    // conversación: se repintan aquí con lo fresco.
    const porId = new Map(datos.map(p => [p.id, p]))
    setMensajes(prev => {
      let cambio = false
      const siguiente = {}
      for (const [canalId, lista] of Object.entries(prev)) {
        siguiente[canalId] = lista.map(m => {
          const p = porId.get(m.player_id)
          if (!p) return m
          if (m.player_name === p.name && m.player_color === p.color &&
              m.player_emoji === p.avatar_emoji && m.player_avatar_url === p.avatar_url) return m
          cambio = true
          return {
            ...m,
            player_name: p.name, player_color: p.color,
            player_emoji: p.avatar_emoji, player_avatar_url: p.avatar_url,
          }
        })
      }
      return cambio ? siguiente : prev
    })
  }, [])

  // `mas`: además de los que ya hay, los sesenta de antes. Devuelve si los había.
  const cargarMensajes = useCallback(async (canalId, { mas = false } = {}) => {
    const hay = mensajesRef.current[canalId]?.length ?? 0
    const limite = Math.max(POR_TANDA, hay + (mas ? POR_TANDA : 0))
    const datos = await api(`/channels/${canalId}/messages?limit=${limite}`).catch(() => null)
    if (!datos) return true
    setMensajes(prev => {
      const antes = prev[canalId] ?? []
      const claves = new Map(antes.filter(m => m.clave).map(m => [m.id, m.clave]))
      const nuevos = datos.map(m => (claves.has(m.id) ? { ...conZona(m), clave: claves.get(m.id) } : conZona(m)))
      // Lo que llegó por el socket mientras se pedía, y lo que aún va de camino.
      const ids = new Set(nuevos.map(m => m.id))
      const ultimo = nuevos.at(-1)?.id ?? 0
      const conocidos = new Set(antes.map(m => m.id))
      const recien = nuevos.filter(m => m.player_id === miId && !conocidos.has(m.id)).map(m => m.content)
      const resto = antes.filter(m => {
        if (!m.pendiente) return !ids.has(m.id) && m.id > ultimo
        const i = recien.indexOf(m.content)
        if (i >= 0) recien.splice(i, 1)
        return i < 0
      })
      return { ...prev, [canalId]: [...nuevos, ...resto] }
    })
    return datos.length >= limite
  }, [miId])

  // Arranque. Quien no es del club no tiene canales (el backend le saca de
  // todos al quitarle el acceso), así que no se pide nada.
  useEffect(() => {
    if (!puede) { setCargado(true); return }
    let vigente = true
    Promise.all([cargarJugadores(), cargarCanales()]).finally(() => {
      if (vigente) setCargado(true)
    })
    return () => { vigente = false }
  }, [puede, cargarJugadores, cargarCanales])

  // ── Lo que llega por el socket ────────────────────────────────────────────
  useEffect(() => {
    if (!puede || !miId) return

    function alRecibir(ev) {
      let msg = ev.detail
      if (!msg) return

      // El socket ha vuelto: lo que se dijo mientras tanto hay que pedirlo.
      if (msg.type === 'conectado') {
        if (!conectadoAntes.current) { conectadoAntes.current = true; return }
        cargarCanales()
        Object.keys(mensajesRef.current).forEach(id => cargarMensajes(Number(id)))
        return
      }

      if (msg.type === 'presence') {
        setOnline(msg.online || [])
        return
      }

      if (msg.type === 'message') {
        msg = conZona(msg)
        setMensajes(prev => {
          // Sin haberla cargado no se empieza por aquí: parecería que la
          // conversación entera es este mensaje. Se pide entera.
          if (!prev[msg.channel_id]) { cargarMensajes(msg.channel_id); return prev }
          const lista = prev[msg.channel_id]
          // El servidor reparte a todos los miembros, incluido quien lo
          // escribió: sin esto, el que envía vería su mensaje dos veces.
          if (lista.some(m => m.id === msg.id)) return prev
          // El tuyo ya estaba puesto desde que le diste a enviar: se queda en
          // su sitio, ahora con sus datos de verdad.
          const i = msg.player_id === miId ? lista.findIndex(m => m.pendiente && m.content === msg.content) : -1
          if (i >= 0) return { ...prev, [msg.channel_id]: lista.map((m, j) => (j === i ? { ...msg, clave: m.clave } : m)) }
          return { ...prev, [msg.channel_id]: [...lista, msg] }
        })

        const mio = msg.player_id === miId
        const delante = msg.channel_id === mirandoRef.current

        setCanales(prev => {
          // Primer mensaje de una conversación que todavía no conocíamos (la
          // acaba de abrir la otra persona): se recarga la lista entera para
          // tenerla con sus datos, en vez de inventar una entrada a medias.
          if (!prev.some(c => c.id === msg.channel_id)) { cargarCanales(); return prev }
          return prev.map(c => c.id === msg.channel_id
            ? { ...c, last_message_at: msg.created_at, ...(mio || delante ? { last_read_at: msg.created_at } : {}) }
            : c)
        })

        if (mio || delante) marcarLeido(msg.channel_id, msg.created_at)
        else alLlegarMensaje.current?.(msg)
        return
      }

      // El admin ha dado o quitado acceso al club, o alguien ha cambiado su
      // perfil: cambia quién sale en la lista y con qué cara.
      if (msg.type === 'luni_update' && msg.scope === 'players') {
        cargarJugadores()
        cargarCanales()
      }
    }

    window.addEventListener('puchi:ws', alRecibir)
    return () => window.removeEventListener('puchi:ws', alRecibir)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [puede, miId, cargarJugadores, cargarCanales])

  // ── Acciones ──────────────────────────────────────────────────────────────
  // Se marca leído en el servidor Y aquí: el servidor guarda la marca para la
  // próxima vez que se abra la app, y la copia local hace que el punto de "sin
  // leer" se apague al instante sin esperar a nada.
  const marcarLeido = useCallback((canalId, cuandoIso) => {
    const leidoEn = cuandoIso ?? new Date().toISOString()
    setCanales(prev => prev.map(c => {
      if (c.id !== canalId) return c
      if (c.last_read_at && new Date(c.last_read_at) >= new Date(leidoEn)) return c
      return { ...c, last_read_at: leidoEn }
    }))
    enviarPorWS({ type: 'mark_read', channel_id: canalId })
  }, [])

  const enviar = useCallback((canalId, texto) => {
    const contenido = texto.trim()
    if (!contenido || !canalId) return false
    if (!enviarPorWS({ type: 'message', channel_id: canalId, content: contenido })) return false
    // Se ve en el acto, sin esperar a que el servidor lo devuelva.
    const clave = `mio-${++numero}`
    const mensaje = {
      id: clave, clave, pendiente: true, channel_id: canalId, content: contenido, created_at: new Date().toISOString(),
      player_id: miId, player_name: player?.name, player_color: player?.color, player_emoji: player?.avatar_emoji, player_avatar_url: player?.avatar_url,
    }
    setMensajes(prev => ({ ...prev, [canalId]: [...(prev[canalId] ?? []), mensaje] }))
    // Si no vuelve, no ha llegado (la red se cayó sin avisar): se dice.
    setTimeout(() => setMensajes(prev => (prev[canalId]?.some(m => m.pendiente && m.clave === clave)
      ? { ...prev, [canalId]: prev[canalId].map(m => (m.clave === clave ? { ...m, fallido: true } : m)) }
      : prev)), 8000)
    return true
  }, [miId, player])

  // Volver a mandar uno que no salió.
  const reintentar = useCallback((mensaje) => {
    if (!enviar(mensaje.channel_id, mensaje.content)) return false
    setMensajes(prev => ({ ...prev, [mensaje.channel_id]: prev[mensaje.channel_id].filter(m => m.clave !== mensaje.clave) }))
    return true
  }, [enviar])

  // Abre (o crea) la conversación con alguien y devuelve su id.
  const abrirDM = useCallback(async (otroId) => {
    const { id } = await api(`/channels/dm/${otroId}`, { method: 'POST' })
    await cargarCanales()
    cargarMensajes(id)
    return id
  }, [cargarCanales, cargarMensajes])

  // Lo último de cada conversación sale en la lista: se van trayendo por detrás
  // al abrir la app, para que al entrar ya esté todo.
  useEffect(() => {
    if (!cargado || !puede) return
    const faltan = canales.filter(c => c.last_message_at && !mensajesRef.current[c.id])
    if (!faltan.length) return
    const id = setTimeout(() => faltan.forEach(c => cargarMensajes(c.id)), 1500)
    return () => clearTimeout(id)
  }, [cargado, puede, canales, cargarMensajes])

  // ── Derivados ─────────────────────────────────────────────────────────────
  const sinLeerDe = useCallback((canal) => {
    if (!canal?.last_message_at) return false
    if (!canal.last_read_at) return true
    return new Date(canal.last_message_at) > new Date(canal.last_read_at)
  }, [])

  // Cuántos, contando los que hay cargados. 0 si no se sabe.
  const cuantosSinLeer = useCallback((canal) => {
    if (!sinLeerDe(canal)) return 0
    const desde = canal.last_read_at ? new Date(canal.last_read_at) : 0
    return (mensajes[canal.id] ?? []).filter(m => m.player_id !== miId && new Date(m.created_at) > desde).length
  }, [sinLeerDe, mensajes, miId])

  const sinLeer = useMemo(
    () => canales.filter(c => sinLeerDe(c)).length,
    [canales, sinLeerDe],
  )

  // Del club y que no seas tú: quien no es miembro no sale ni como alguien a
  // quien escribir. El backend lo rechazaría igual (`require_club_member` en
  // el alta de conversación), esto es para no ofrecer lo que va a fallar.
  const otros = useMemo(
    () => jugadores.filter(p => p.id !== miId && p.club_member),
    [jugadores, miId],
  )

  const valor = useMemo(() => ({
    miId, puede, cargado,
    jugadores, otros, canales, online,
    mensajesDe: (id) => mensajes[id] ?? null,
    cargarMensajes, enviar, reintentar, marcarLeido, abrirDM, mirando, alAvisarDe,
    sinLeer, sinLeerDe, cuantosSinLeer,
    estaOnline: (id) => online.includes(id),
  }), [
    miId, puede, cargado, jugadores, otros, canales, online, mensajes,
    cargarMensajes, enviar, reintentar, marcarLeido, abrirDM, mirando, alAvisarDe, sinLeer, sinLeerDe, cuantosSinLeer,
  ])

  return <ChatContext.Provider value={valor}>{children}</ChatContext.Provider>
}

export function useChat() {
  return useContext(ChatContext)
}

// El nombre con el que se enseña una conversación: el de la otra persona si es
// un uno a uno, y "El club" para el canal de todos — `club-general` es el
// nombre técnico de la tabla, no algo que deba leer nadie.
export function nombreDeCanal(canal) {
  if (!canal) return ''
  if (canal.type === 'dm') return canal.other_player?.name || 'Alguien'
  if (canal.name === CANAL_DEL_CLUB) return 'El club'
  return canal.name
}

// Las conversaciones ordenadas como se miran: la del club siempre arriba (es
// la de todos, y la que más se usa), y debajo las personales por lo último que
// se dijo. Las que nunca han tenido mensaje van al final, por nombre.
export function ordenarCanales(canales) {
  const club = canales.filter(c => c.type !== 'dm')
  const dms = [...canales.filter(c => c.type === 'dm')].sort((a, b) => {
    if (a.last_message_at && b.last_message_at) return b.last_message_at.localeCompare(a.last_message_at)
    if (a.last_message_at) return -1
    if (b.last_message_at) return 1
    return nombreDeCanal(a).localeCompare(nombreDeCanal(b), 'es')
  })
  return [...club, ...dms]
}
