import Avatar from '../../ui/Avatar'
import { IconClub } from '../../ui/icons'

// Las piezas del chat: burbujas, lo tuyo a un lado y lo de los demás al otro,
// agrupadas por persona y por rato. No es un registro como el de Discord: aquí
// sois pocos, y se lee de un vistazo quién dice qué sin repetir el nombre.

// Dos mensajes seguidos de la misma persona y en el mismo rato son un bloque:
// el nombre, la cara y la hora salen una vez. Cinco minutos es lo que separa
// "sigue hablando" de "ha vuelto".
const MISMO_RATO_MS = 5 * 60 * 1000

export function agruparMensajes(mensajes) {
  const bloques = []
  let dia = null

  for (const m of mensajes) {
    const fecha = new Date(m.created_at)
    const diaDeEste = fecha.toDateString()
    if (diaDeEste !== dia) {
      dia = diaDeEste
      bloques.push({ tipo: 'dia', id: `dia-${diaDeEste}`, fecha })
    }

    const ultimo = bloques[bloques.length - 1]
    const sigue = ultimo?.tipo === 'bloque'
      && ultimo.autorId === m.player_id
      && fecha - new Date(ultimo.ultimaFecha) < MISMO_RATO_MS

    if (sigue) {
      ultimo.mensajes.push(m)
      ultimo.ultimaFecha = m.created_at
    } else {
      bloques.push({
        tipo: 'bloque',
        id: `b-${m.clave || m.id}`,
        autorId: m.player_id,
        autor: {
          id: m.player_id, name: m.player_name, color: m.player_color,
          avatar_emoji: m.player_emoji, avatar_url: m.player_avatar_url,
        },
        mensajes: [m],
        ultimaFecha: m.created_at,
      })
    }
  }
  return bloques
}

export function SeparadorDeDia({ fecha }) {
  return <p className="pb-1 pt-7 text-center text-[13px] font-semibold text-ink-dim first:pt-3">{etiquetaDeDia(fecha)}</p>
}

function etiquetaDeDia(fecha) {
  const hoy = new Date()
  const ayer = new Date(hoy); ayer.setDate(hoy.getDate() - 1)
  if (fecha.toDateString() === hoy.toDateString()) return 'Hoy'
  if (fecha.toDateString() === ayer.toDateString()) return 'Ayer'
  const esteAno = fecha.getFullYear() === hoy.getFullYear()
  const texto = fecha.toLocaleDateString('es', {
    weekday: 'long', day: 'numeric', month: 'long',
    ...(esteAno ? {} : { year: 'numeric' }),
  })
  return texto[0].toUpperCase() + texto.slice(1)
}

export function hora(iso) {
  return new Date(iso).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })
}

// Un bloque de mensajes de la misma persona. `conNombre`: en el club, donde hay
// que saber de quién es cada cosa. En un uno a uno, el nombre y la cara sobran.
export function BloqueDeMensajes({ bloque, mio, conNombre, onReintentar }) {
  const { autor, mensajes } = bloque
  const fallido = mensajes.find(m => m.fallido)
  return (
    <div className={`mt-3.5 flex gap-2 ${mio ? 'flex-row-reverse' : ''}`}>
      {conNombre && !mio && <Avatar jugador={autor} size={30} className="mb-[21px] mt-auto" />}

      <div className={`flex min-w-0 max-w-[min(82%,34rem)] flex-col gap-1 ${mio ? 'items-end' : 'items-start'}`}>
        {conNombre && !mio && <span className="ml-3.5 text-[13px] font-semibold text-ink-dim">{autor.name}</span>}

        {mensajes.map((m, i) => (
          <Burbuja key={m.clave || m.id} mensaje={m} mio={mio} ultima={i === mensajes.length - 1} />
        ))}

        {fallido ? (
          <button onClick={() => onReintentar(fallido)} className="px-1.5 py-0.5 text-[12px] font-semibold text-danger">
            No ha salido. Toca para reintentarlo
          </button>
        ) : (
          <span className="px-1.5 text-[12px] leading-[17px] tabular-nums text-ink-mute">{hora(bloque.ultimaFecha)}</span>
        )}
      </div>
    </div>
  )
}

const SOLO_EMOJIS = /^(?:\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier}|\u200D\p{Extended_Pictographic}\uFE0F?)*\s*){1,3}$/u
const ENLACE = /(https?:\/\/[^\s]+[^\s.,;:!?)\]}"'])/

function Burbuja({ mensaje, mio, ultima }) {
  const { content } = mensaje
  if (SOLO_EMOJIS.test(content)) return <p className="px-1 text-[44px] leading-[1.15]">{content}</p>
  // La esquina que mira a su dueño, recogida en la última del bloque.
  return (
    <p data-fin={ultima ? (mio ? 'mia' : 'suya') : undefined} className={`burbuja ${mio ? 'bg-accent text-on-accent' : 'bg-surface text-ink'}`}>
      {content.split(ENLACE).map((t, i) => (i % 2
        ? <a key={i} href={t} target="_blank" rel="noreferrer" className="underline underline-offset-2">{t}</a>
        : t))}
    </p>
  )
}

// El punto verde de quien está en línea, recortado contra la cara.
export function PuntoConectado({ className = 'h-3.5 w-3.5' }) {
  return <span className={`absolute bottom-0 right-0 rounded-full bg-read ring-[3px] ring-bg ${className}`} aria-label="En línea" />
}

// Las caras del club, montadas unas sobre otras. Con nadie más, su icono.
export function CarasDelClub({ gente, size = 40, sobreColor = false }) {
  if (!gente.length) {
    return (
      <span className={`flex shrink-0 items-center justify-center rounded-full ${sobreColor ? 'bg-white/20 text-white' : 'bg-accent-soft text-accent'}`} style={{ width: size, height: size }}>
        <IconClub className="h-1/2 w-1/2" />
      </span>
    )
  }
  return (
    <span className="flex shrink-0">
      {gente.map((p, i) => (
        <span key={p.id} style={{ marginLeft: i ? size * -0.34 : 0 }}><Avatar jugador={p} size={size} className={sobreColor ? '!border-transparent' : '!border-2 !border-bg'} /></span>
      ))}
    </span>
  )
}

export function Cuenta({ n, className = 'bg-accent text-on-accent' }) {
  return n > 0
    ? <span aria-label={`${n} sin leer`} className={`flex h-[26px] min-w-[26px] shrink-0 items-center justify-center rounded-full px-2 text-sm font-bold tabular-nums ${className}`}>{n > 99 ? '99+' : n}</span>
    : <span aria-label="Sin leer" className={`h-3 w-3 shrink-0 rounded-full ${className}`} />
}
