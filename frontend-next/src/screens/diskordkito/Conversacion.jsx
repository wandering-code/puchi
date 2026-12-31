import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { nombreDeCanal, useChat } from '../../platform/chat'
import { useLlamadas } from '../../platform/llamadas'
import Avatar from '../../ui/Avatar'
import { movimientoReducido } from '../../ui/telon'
import { IconArrowLeft, IconEnviar, IconTelefono, IconVideoCamara } from '../../ui/icons'
import { BloqueDeMensajes, CarasDelClub, PuntoConectado, SeparadorDeDia, agruparMensajes } from './piezas'
import PantallaChat from './PantallaChat'

// Una conversación. La misma en los dos sitios donde puede vivir: suelta en su
// panel, con la lista al lado (tablet, ordenador), o encima a pantalla completa
// en el móvil. Solo cambia el marco.
//
// Cómo se mueve (.chat en index.css): la cabecera está quieta y todo lo demás
// —los mensajes y el campo— es una sola lámina que sube y baja con el teclado,
// con un transform. Los mensajes van en una lista del revés (column-reverse):
// su cero está abajo, así que lo último se queda siempre a la vista sin mover
// el scroll a mano, ni al abrir, ni al salir el teclado, ni al cargar los de
// antes por arriba.
export default function Conversacion({ canalId, onCerrar, suelta = false }) {
  const tripas = <Tripas canalId={canalId} onCerrar={onCerrar} suelta={suelta} />
  return suelta
    ? <section className="chat h-full min-h-0 overflow-hidden rounded-xl3 bg-bg ring-1 ring-line" data-suelta>{tripas}</section>
    : <PantallaChat onCerrar={onCerrar}>{tripas}</PantallaChat>
}

const MUELLE = 'cubic-bezier(.22,1,.3,1)'

function Tripas({ canalId, onCerrar, suelta }) {
  const { miId, canales, otros, mensajesDe, cargarMensajes, enviar, reintentar, marcarLeido, mirando, estaOnline } = useChat()
  const canal = canales.find(c => c.id === canalId)
  const mensajes = mensajesDe(canalId)
  const [noSalio, setNoSalio] = useState(false)
  const [lejos, setLejos] = useState(false)   // se ha subido a leer lo de antes
  const [nuevos, setNuevos] = useState(0)
  const rueda = useRef(null), hilo = useRef(null)

  const esDelClub = canal?.type !== 'dm'
  const otro = canal?.other_player

  useEffect(() => {
    if (!canalId) return
    mirando(canalId)
    cargarMensajes(canalId)
    marcarLeido(canalId)
    return () => mirando(null)
  }, [canalId, mirando, cargarMensajes, marcarLeido])

  // Al llegar uno, el hilo entero sube lo que él ocupa: el nuevo asoma por
  // detrás del campo y empuja a los demás. Si se está leyendo más arriba no se
  // mueve nada, y se avisa abajo.
  const ultimo = mensajes?.at(-1)
  const clave = ultimo && (ultimo.clave || ultimo.id)
  const previo = useRef({})
  useLayoutEffect(() => {
    const alto = hilo.current.offsetHeight, r = rueda.current, antes = previo.current
    previo.current = { alto, clave, cuantos: mensajes?.length ?? 0 }
    if (!antes.clave || clave === antes.clave) return
    const crece = alto - antes.alto
    if (r.scrollTop < -60 && ultimo.player_id !== miId) {
      r.scrollTop -= Math.max(0, crece)
      setNuevos(n => n + Math.max(1, previo.current.cuantos - antes.cuantos))
      return
    }
    const falta = r.scrollTop
    r.scrollTop = 0
    if (crece > 0 && !movimientoReducido()) {
      // Si ya venía moviéndose (dos seguidos), se sigue desde donde se ve.
      const y = new DOMMatrixReadOnly(getComputedStyle(hilo.current).transform).m42
      hilo.current.getAnimations().forEach(a => a.cancel())
      hilo.current.animate([{ transform: `translateY(${Math.min(crece - falta + y, r.clientHeight)}px)` }, { transform: 'none' }], { duration: 400, easing: MUELLE })
    }
  }, [clave, mensajes, ultimo, miId])

  // Los de antes, al acercarse arriba del todo.
  const pidiendo = useRef(false), hayMas = useRef(true)
  const alRodar = () => {
    const r = rueda.current, sube = -r.scrollTop
    const l = sube > 260
    if (l !== lejos) setLejos(l)
    if (sube < 60 && nuevos) setNuevos(0)
    if (hayMas.current && !pidiendo.current && (mensajes?.length ?? 0) >= 60 && r.scrollHeight - r.clientHeight - sube < 500) {
      pidiendo.current = true
      cargarMensajes(canalId, { mas: true }).then(mas => { hayMas.current = mas; pidiendo.current = false })
    }
  }

  const bloques = useMemo(() => (mensajes ? agruparMensajes(mensajes) : null), [mensajes])
  const nombre = nombreDeCanal(canal)
  const enLinea = otros.filter(p => estaOnline(p.id)).length

  return (
    <>
      <header className="chat-cabeza">
        {!suelta && (
          <button onClick={onCerrar} aria-label="Volver a las conversaciones" data-pulsa="0.9" className="chat-redondo bg-surface">
            <IconArrowLeft className="h-5 w-5" />
          </button>
        )}
        {esDelClub
          ? <CarasDelClub gente={otros.slice(0, suelta ? 4 : 2)} size={36} />
          : <span className="relative shrink-0"><Avatar jugador={otro} size={42} />{estaOnline(otro?.id) && <PuntoConectado className="h-3 w-3" />}</span>}
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-xl font-bold leading-tight tracking-[-0.02em]">{nombre}</p>
          <p className="truncate text-[13px] leading-tight text-ink-dim">
            {esDelClub ? (enLinea ? `${enLinea} en línea` : 'Todo el club') : estaOnline(otro?.id) ? 'En línea' : 'Sin conectar'}
          </p>
        </div>
        <Llamar esDelClub={esDelClub} otro={otro} />
      </header>

      <div className="chat-tramo">
        <div className="chat-lamina">
          <div className="relative min-h-0 flex-1">
            <div ref={rueda} onScroll={alRodar} className="chat-rueda">
              <div ref={hilo} className="chat-hilo">
                {bloques === null && [62, 44, 70].map((w, i) => (
                  <div key={i} className={`mt-3.5 h-11 animate-pulse rounded-[22px] bg-surface ${i % 2 ? 'ml-auto' : ''}`} style={{ width: `${w}%` }} />
                ))}
                {bloques?.map(b => (b.tipo === 'dia'
                  ? <SeparadorDeDia key={b.id} fecha={b.fecha} />
                  : <BloqueDeMensajes key={b.id} bloque={b} mio={b.autorId === miId} conNombre={esDelClub} onReintentar={m => setNoSalio(!reintentar(m))} />
                ))}
              </div>
              {bloques?.length === 0 && (
                <div className="m-auto flex flex-col items-center px-8 text-center">
                  {esDelClub ? <CarasDelClub gente={otros.slice(0, 4)} size={56} /> : <Avatar jugador={otro} size={88} />}
                  <p className="mt-4 font-display text-xl font-bold tracking-[-0.02em]">{esDelClub ? 'Aquí habla todo el club' : `Tú y ${nombre}`}</p>
                  <p className="mt-1 text-[15px] leading-snug text-ink-dim">Todavía no hay mensajes. Escribe el primero.</p>
                </div>
              )}
              <div className="chat-hueco" aria-hidden />
            </div>
            <button
              onClick={() => rueda.current.scrollTo({ top: 0, behavior: 'smooth' })}
              data-visible={lejos || nuevos > 0 || undefined}
              inert={!lejos && !nuevos}
              aria-label={nuevos ? `Bajar a lo último, ${nuevos} sin ver` : 'Bajar a lo último'}
              className="chat-bajar"
            >
              {nuevos > 0 && <span>{nuevos === 1 ? '1 nuevo' : `${nuevos} nuevos`}</span>}
              <IconArrowLeft className="h-5 w-5 -rotate-90" />
            </button>
          </div>

          <Escribir
            etiqueta={esDelClub ? 'Escribe al club' : `Escribe a ${nombre}`}
            conFoco={suelta}
            noSalio={noSalio}
            onEscribir={() => { if (noSalio) setNoSalio(false) }}
            // Con la red caída no se da por enviado ni se borra lo escrito.
            onEnviar={texto => { const va = enviar(canalId, texto); setNoSalio(!va); return va }}
          />
        </div>
      </div>
    </>
  )
}

// En su propio componente: escribir no vuelve a pintar los mensajes.
function Escribir({ etiqueta, conFoco, noSalio, onEscribir, onEnviar }) {
  const [texto, setTexto] = useState('')
  const campo = useRef(null), montado = useRef(false)
  // Con ratón se entra ya listo para escribir; en el móvil no, que saltaría el teclado.
  useEffect(() => { if (conFoco && matchMedia('(pointer: fine)').matches) campo.current.focus({ preventScroll: true }) }, [conFoco])
  useLayoutEffect(() => {
    const c = campo.current, antes = c.offsetHeight
    c.style.height = 'auto'
    c.style.height = `${Math.min(c.scrollHeight, 132)}px`
    // Una línea más o menos: el campo y los mensajes se corren juntos.
    const crece = c.offsetHeight - antes
    if (!crece || montado.current !== true || movimientoReducido()) { montado.current = true; return }
    for (const n of [c.form, c.form.previousElementSibling]) n.animate([{ transform: `translateY(${crece}px)` }, { transform: 'none' }], { duration: 320, easing: MUELLE })
  }, [texto])
  const mandar = ev => {
    ev.preventDefault()
    if (texto.trim() && onEnviar(texto)) setTexto('')
  }
  return (
    <form onSubmit={mandar} className="chat-pie">
      <div className="chat-campo">
        <textarea
          ref={campo}
          value={texto}
          onChange={ev => { setTexto(ev.target.value); onEscribir() }}
          // Intro envía y Mayús+Intro cambia de línea.
          onKeyDown={ev => { if (ev.key === 'Enter' && !ev.shiftKey && !ev.nativeEvent.isComposing) mandar(ev) }}
          rows={1}
          enterKeyHint="send"
          placeholder={etiqueta}
          aria-label={etiqueta}
        />
        {/* Sin quitarle el foco al campo: el teclado no se va al enviar. */}
        <button type="submit" onPointerDown={ev => ev.preventDefault()} onMouseDown={ev => ev.preventDefault()} data-hay={!!texto.trim() || undefined} disabled={!texto.trim()} data-pulsa="0.9" aria-label="Enviar" className="chat-enviar">
          <IconEnviar className="h-5 w-5 -rotate-90" />
        </button>
      </div>
      {noSalio && <p className="px-4 pt-2 text-[13px] leading-snug text-danger">Sin conexión ahora mismo. Lo escrito sigue aquí; vuelve a darle en cuanto se recupere.</p>}
    </form>
  )
}

// Llamar, desde la propia conversación. En el club, si ya hay alguien dentro,
// deja de ser "llamar" y pasa a ser "entrar", con cuántos hay.
function Llamar({ esDelClub, otro }) {
  const { llamar, hayLlamada, grupo } = useLlamadas()
  if (!esDelClub && !otro) return null
  if (esDelClub && grupo.activa && !grupo.dentro) {
    return (
      <button onClick={() => grupo.entrar(grupo.tipo)} data-pulsa="0.96" className="flex h-11 shrink-0 items-center gap-2 rounded-full bg-read px-4 text-[15px] font-semibold text-bg">
        <IconVideoCamara className="h-[18px] w-[18px]" />
        Entrar · {grupo.ids.length}
      </button>
    )
  }
  const con = tipo => (esDelClub ? grupo.entrar(tipo) : llamar(otro, tipo))
  const aQuien = esDelClub ? 'al club' : `a ${otro.name}`
  return (
    <div className="flex shrink-0 gap-2">
      {[['audio', `Llamar ${aQuien}`, IconTelefono], ['video', `Videollamar ${aQuien}`, IconVideoCamara]].map(([tipo, etiqueta, Icono]) => (
        <button key={tipo} onClick={() => con(tipo)} disabled={hayLlamada} aria-label={etiqueta} title={hayLlamada ? 'Ya estás en una llamada' : etiqueta} data-pulsa="0.9" className="chat-redondo bg-surface disabled:text-ink-mute disabled:opacity-60">
          <Icono className="h-5 w-5" />
        </button>
      ))}
    </div>
  )
}
