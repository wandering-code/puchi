import { useCallback, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../../platform/api'
import { CON_AUDIOLIBROS } from '../../platform/variante'
import Avatar from '../../ui/Avatar'
import { Cover } from '../luniteca/piezas'
import { useHoja } from '../luniteca/HojaInferior'
import BookDetail from '../luniteca/BookDetail'
import { copiarAMiEstanteria } from '../luniteca/shelf'

// Lo que hace la gente con sus libros: cómo se cuenta y la ficha que se abre al
// tocarlo. Lo usan Actividad, que lo enseña todo, e Inicio, que enseña lo último.

// "vez" es femenino, así que los ordinales van en femenino. Solo hace falta
// distinguir la relectura: la primera vez no dice nada especial.
const ORDINALES = { 2: 'segunda', 3: 'tercera', 4: 'cuarta', 5: 'quinta', 6: 'sexta', 7: 'séptima', 8: 'octava', 9: 'novena', 10: 'décima' }

function frase({ event_type, book, times_read }, tuyo) {
  const titulo = <b>{book?.title || '?'}</b>
  const di = (suyo, mio) => (tuyo ? mio : suyo)
  switch (event_type) {
    case 'added':    return <>{di('añadió', 'Añadiste')} {titulo} a {di('su', 'tu')} estantería</>
    case 'started':  return <>{di('empezó', 'Empezaste')} a leer {titulo}</>
    case 'resumed':  return <>{di('ha retomado', 'Has retomado')} {titulo}</>
    case 'listening': return <>{di('empezó', 'Empezaste')} a escuchar {titulo}</>
    case 'finished': return <>{di('terminó', 'Terminaste')} {titulo}{times_read >= 2 && <> por {ORDINALES[times_read] || `${times_read}ª`} vez</>}</>
    case 'proposed': return <>{di('propuso', 'Propusiste')} {titulo} al club</>
    case 'voted':    return <>{di('puntuó', 'Puntuaste')} {titulo} del club</>
    default:         return <>{event_type}</>
  }
}

// Empezar a escuchar un libro "Por leer" lo pasa a Leyendo, y eso deja dos
// avisos a la vez: "empezó a leer" (que es lo que ve la Puchi normal) y
// "empezó a escuchar". En /kokito sobra el primero.
//
// Y quitar un libro de Leyendo y volver a ponerlo (o terminarlo dos veces por un
// despiste) deja un aviso por cada vez: de los iguales en un mismo día se enseña
// solo el último.
const UN_DIA = 24 * 60 * 60000
export function sinRepetidos(items) {
  const cerca = (a, b, margen) => a.player?.id === b.player?.id && a.book?.id === b.book?.id &&
    Math.abs(new Date(a.created_at) - new Date(b.created_at)) < margen
  const escuchas = CON_AUDIOLIBROS ? items.filter(a => a.event_type === 'listening') : []
  const quedan = []
  for (const a of items) {   // vienen de lo más nuevo a lo más viejo
    if (a.event_type === 'started' && escuchas.some(l => cerca(l, a, 2 * 60000))) continue
    if (a.book && quedan.some(q => q.event_type === a.event_type && cerca(q, a, UN_DIA))) continue
    quedan.push(a)
  }
  return quedan
}

function haceCuanto(iso) {
  if (!iso) return ''
  const seg = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000)
  if (seg < 60) return 'ahora mismo'
  const min = Math.floor(seg / 60)
  if (min < 60) return `hace ${min} min`
  const horas = Math.floor(min / 60)
  if (horas < 24) return `hace ${horas} h`
  const dias = Math.floor(horas / 24)
  if (dias === 1) return 'ayer'
  if (dias < 7) return `hace ${dias} días`
  const semanas = Math.floor(dias / 7)
  if (semanas < 5) return `hace ${semanas} ${semanas === 1 ? 'semana' : 'semanas'}`
  const meses = Math.floor(dias / 30)
  if (meses < 12) return `hace ${meses} ${meses === 1 ? 'mes' : 'meses'}`
  return new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })
}

// Una fila (va dentro de un `.suceso`): el icono lleva a la persona, y todo lo
// demás, al libro tal como lo tiene ella.
export function Suceso({ item, tuyo, onAbrir }) {
  const conNota = item.rating > 0 && (item.event_type === 'finished' || item.event_type === 'voted')
  return (
    <>
      <Link to={tuyo ? '/luniteca' : `/quien/${item.player?.id}`} aria-label={tuyo ? 'Tu estantería' : `Perfil de ${item.player?.name}`} className="suceso-quien"><Avatar jugador={item.player} size={44} /></Link>
      <button onClick={onAbrir} className="suceso-que">
      <span className="min-w-0 flex-1">
        <span className="line-clamp-3 leading-snug">{!tuyo && <><b>{item.player?.name || '?'}</b>{' '}</>}{frase(item, tuyo)}</span>
        <small>{haceCuanto(item.created_at)}{conNota && ` · ★ ${String(item.rating).replace('.', ',')}`}</small>
      </span>
      <span className="w-11 shrink-0"><Cover url={item.book?.cover_url} title={item.book?.title} className="!rounded-[5px]" /></span>
      </button>
    </>
  )
}

export function usarFichaDeSuceso(alCambiar) {
  const navegar = useNavigate()
  const avisar = useRef(alCambiar)
  avisar.current = alCambiar
  // La ficha del libro de otra persona, abierta desde aquí mismo.
  const ficha = useHoja(null)
  const abierto = ficha.abierta
  // Igual que en la estantería: la ficha se queda montada con lo último que se
  // abrió, para no volver a construirla en la siguiente (ver PantallaInferior).
  const ultimaFicha = useRef(null)
  if (abierto) ultimaFicha.current = abierto
  const enFicha = abierto || ultimaFicha.current
  const [abriendo, setAbriendo] = useState(null)

  // El registro de ese libro: lo que esa persona tiene puesto (su puntuación,
  // sus fechas), no el libro en abstracto. Vale igual para el tuyo: tocar una
  // entrada lleva al libro y a nada más, sea de quien sea. Si el registro ya
  // no existe, se cae a la estantería, que es de donde salía la información.
  async function abrirElLibro(item, tuyo) {
    if (!item.book?.id || !item.player?.id) return
    const aDondeSiFalla = tuyo ? `/luniteca?libro=${item.book.id}` : `/quien/${item.player.id}?libro=${item.book.id}`
    setAbriendo(item.id)
    try {
      const lecturas = await api(`/books/${item.book.id}/lecturas`)
      const suya = lecturas.find(l => (l.player?.id ?? l.player_id) === item.player.id)
      if (suya) ficha.abrir({ entrada: suya, quien: tuyo ? null : item.player, tuyo })
      else navegar(aDondeSiFalla)
    } catch {
      navegar(aDondeSiFalla)
    } finally {
      setAbriendo(null)
    }
  }

  // Cambiar algo de tu propio registro sin salir de aquí. Mismo patrón que en
  // la estantería: se aplica al momento y se revierte si el servidor dice que
  // no, que para un cambio de estado o media estrella no se espera.
  const actualizarMiEntrada = useCallback(async (id, patch) => {
    let anterior = null
    ficha.reemplazar(prev => {
      if (prev?.entrada?.id !== id) return prev
      anterior = prev.entrada
      return { ...prev, entrada: { ...prev.entrada, ...patch } }
    })
    try {
      const fresca = await api(`/shelf/personal/${id}`, { method: 'PATCH', body: patch })
      ficha.reemplazar(prev => (prev?.entrada?.id === id ? { ...prev, entrada: fresca } : prev))
      // La actividad puede haber cambiado con esto (terminar un libro deja
      // rastro), así que se recarga por detrás.
      avisar.current?.()
    } catch {
      if (anterior) ficha.reemplazar(prev => (prev?.entrada?.id === id ? { ...prev, entrada: anterior } : prev))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return { ficha, abierto, enFicha, abriendo, abrirElLibro, actualizarMiEntrada }
}

export function FichaDeSuceso({ suceso: { ficha, abierto, enFicha, actualizarMiEntrada } }) {
  if (!enFicha) return null
  return (
    <BookDetail
      entry={enFicha.entrada}
      abierta={!!abierto}
      carpetas={[]}
      generos={[]}
      soloLectura={!enFicha.tuyo}
      deQuien={enFicha.quien}
      onActualizar={enFicha.tuyo ? (patch => actualizarMiEntrada(enFicha.entrada.id, patch)) : undefined}
      onCerrar={ficha.cerrar}
      // Sin llevarte a ningún sitio: el botón cuenta ahí mismo cómo ha
      // ido (ver BotonGuardarlo), y tú sigues donde estabas.
      onGuardarEnMiEstanteria={enFicha.tuyo ? undefined : () => copiarAMiEstanteria(enFicha.entrada.book)}
    />
  )
}
