import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion, useAnimate } from 'motion/react'
import { api } from '../../platform/api'
import { useAuth } from '../../platform/auth'
import {
  FORMATO_LABEL, etiquetaFormato, paginaDesdeLado, paginaEnLado, readingDatesLabel, statusPatch,
  totalEreader, totalFisico, totalPages,
} from './shelf'
import { Chip, Cover, EditableRating, MANTENER_MS, ProgressBar, StarRating, StatusChip } from './piezas'
import { EditorCarpeta, EditorEstado, EditorFechas, EditorFormato, EditorLecturas, EditorPrecio, Sinopsis } from './editores'
import { IconArrowLeft, IconCheck, IconPencil } from '../../ui/icons'
import Avatar from '../../ui/Avatar'
import BookEditForm from './BookEditForm'
import PantallaInferior from './PantallaInferior'
import { usarBiblioteca } from './estantes'
import { AdornoDeFicha } from './decoracion/decoracion'
import { useHoja } from './HojaInferior'
import { HojaSugerencia, Relacionados, useRelacionados } from './Relacionados'
import { useDeshacerAlta } from './deshacerAlta'
import { CON_AUDIOLIBROS } from '../../platform/variante'
import BloqueAudiolibro from '../kokito/escuchar/BloqueAudiolibro'
import Pastilla from '../../ui/Pastilla'

// Distribución tomada de la Luniteca nueva de la Puchi actual: portada grande
// centrada, título y autor debajo, la ficha técnica en una línea y los datos
// que se pueden cambiar como pastillas que abren su propio editor — en vez de
// una lista de bloques con encabezados, que era lo de antes y se parecía más a
// la Luniteca vieja. Lo que se toca es el dato en sí.
// `soloLectura` es para la estantería de otra persona: los mismos datos, sin
// poder tocar nada. Las notas privadas no llegan siquiera (el backend las quita
// de las entradas ajenas), así que aquí no hay nada que esconder: se cambian
// los editores por su valor a secas y se ofrece guardarse el libro.
export default function BookDetail({
  entry, abierta = true, carpetas, generos, onCerrar, onActualizar, onGuardarLibro, onSubirPortada, onSubirLomo, onEliminar,
  vuelo = null, soloLectura = false, deQuien = null, onGuardarEnMiEstanteria,
  onLibroAnadido, onAbrirLibro,
}) {
  const libro = entry.book
  const paginas = totalPages(entry)

  // Cada vez que se guarda por dónde vas (o el estado), el bloque del
  // audiolibro vuelve a preguntar: si no, el aviso de «leyendo vas por…» no
  // se enteraba hasta salir del libro y volver a entrar (#84). Se espera al
  // PATCH, no al cambio optimista, para que el servidor ya lo tenga.
  const [lecturaGuardada, setLecturaGuardada] = useState(0)
  const actualizar = async patch => {
    await onActualizar?.(patch)
    if ('current_page' in patch || 'status' in patch) setLecturaGuardada(v => v + 1)
  }

  // Puntuar algo que aún no has empezado no significa nada; en cuanto se ha
  // leído (o se ha dejado a medias) sí.
  const puedePuntuar = entry.status !== 'want_to_read'
  const llevaProgreso = ['reading', 'rereading', 'read'].includes(entry.status)
  const llevaLecturas = ['read', 'rereading'].includes(entry.status)

  // Los datos del libro (título, autor, portada…) se editan en un formulario
  // aparte, que sustituye al contenido de la ficha: son datos compartidos con
  // todo el club, no como el estado o las notas, que se tocan en el sitio.
  const [editando, setEditando] = useState(false)
  // La ficha no se desmonta al cerrarse (ver PantallaInferior/Luniteca.jsx),
  // así que sin esto cerrar en mitad de una edición — con el gesto de
  // arrastre, el velo o "atrás", que cierran directo sin pasar por el botón
  // de arriba — dejaba `editando` en true, y la siguiente ficha que se abría
  // (aunque fuera de OTRO libro) aparecía ya en modo edición, con el
  // formulario todavía montado sobre los datos del libro anterior.
  useEffect(() => { setEditando(false) }, [entry.book.id, abierta])
  // Al entrar en la edición o salir de ella se vuelve arriba del todo, como
  // al abrir el libro: si no, el formulario (o la ficha, al volver) aparecía
  // desplazado por donde se había quedado el otro.
  const cuerpo = useRef(null)
  useEffect(() => { if (cuerpo.current) cuerpo.current.scrollTop = 0 }, [editando])

  // Libros de la saga y del mismo autor (ver Relacionados.jsx). Solo cuando
  // la ficha ya está abierta del todo y el libro ha aterrizado: hasta
  // entonces, nada que compita con la animación de abrir.
  const relacionadosListos = abierta && !editando && (!vuelo || vuelo.aterrizado)
  const relacionados = useRelacionados(libro.id, relacionadosListos)
  const hojaSugerencia = useHoja(null)

  // Saltar a la ficha de otro libro tuyo desde una sugerencia cambia el libro
  // sin cerrar la ficha: se vuelve arriba y el contenido entra con un fundido,
  // en vez de cambiar de golpe debajo del dedo.
  const [contenido, animarContenido] = useAnimate()
  const idAbierto = useRef(abierta ? libro.id : null)
  useEffect(() => {
    const cambioEnSitio = abierta && idAbierto.current != null && idAbierto.current !== libro.id
    idAbierto.current = abierta ? libro.id : null
    if (!cambioEnSitio) return
    if (cuerpo.current) cuerpo.current.scrollTop = 0
    if (contenido.current) animarContenido(contenido.current, { opacity: [0, 1] }, { duration: 0.28, ease: [0.22, 1, 0.36, 1] })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [libro.id, abierta])

  // PRUEBA: en el estilo «Biblioteca» el libro está de pie en una balda
  // (ficha-mesa en index.css), y lo demás va en papel, debajo o al lado.
  const biblio = usarBiblioteca()
  const portada = (
    <div
      className="w-[168px] shrink-0"
      data-portada-ficha
      style={{ opacity: vuelo && !vuelo.aterrizado ? 0 : 1 }}
    >
      <Cover
        url={libro.cover_url}
        title={libro.title}
        priority
        relieve
        realce={false}
        ajustar
        className="sombra-portada"
      />
    </div>
  )

  return (
    <PantallaInferior
      abierta={abierta}
      onCerrar={onCerrar}
      refCuerpo={cuerpo}
      // Abierta desde la estantería, la ficha no sube: el libro vuela hasta
      // ella y la ficha se descubre cuando aterriza (ver VueloDelLibro).
      aparicion={vuelo ? 'fundido' : 'subir'}
      visible={!vuelo || vuelo.sentido !== 'vuelta'}
      cabecera={
        /* El botón de volver flota sobre la portada en vez de ocupar una barra
           propia: así la portada empieza arriba del todo y la ficha se lee como
           una página, no como una pantalla con cabecera. */
        <div className="pointer-events-none sticky top-0 z-10 flex justify-between px-3">
          {/* Editando, la flecha sale de la edición y no de la ficha: si cerrara
              del todo se perderían los cambios sin avisar. */}
          <motion.button
            onClick={() => (editando ? setEditando(false) : onCerrar())}
            aria-label={editando ? 'Descartar cambios' : 'Volver a la estantería'}
            data-pulsa="0.92"
            data-pieza="pomo"
            className="pointer-events-auto mt-1 flex h-10 w-10 items-center justify-center rounded-full border border-line bg-surface/90 text-ink shadow-sm backdrop-blur"
          >
            <IconArrowLeft className="h-5 w-5" />
          </motion.button>
          {/* El lápiz solo si hay con qué guardar: desde la actividad se abre
              tu propio registro para tocar estado, fechas o nota, pero los
              datos del LIBRO (que son de todo el club) se editan desde la
              estantería, que es donde está esa maquinaria. */}
          {!editando && !soloLectura && onGuardarLibro && (
            <motion.button
              onClick={() => setEditando(true)}
              aria-label="Editar los datos del libro"
              data-pulsa="0.92"
              data-pieza="pomo"
            className="pointer-events-auto mt-1 flex h-10 w-10 items-center justify-center rounded-full border border-line bg-surface/90 text-ink shadow-sm backdrop-blur"
            >
              <IconPencil className="h-[18px] w-[18px]" />
            </motion.button>
          )}
        </div>
      }
    >
      {editando ? (
        <BookEditForm
          key={entry.book.id}
          entry={entry}
          generos={generos}
          onCancelar={() => setEditando(false)}
          onSubirPortada={onSubirPortada}
          onSubirLomo={onSubirLomo}
          onEliminar={onEliminar}
          onGuardar={async (borrador) => { await onGuardarLibro(borrador); setEditando(false) }}
        />
      ) : (
      <div ref={contenido} className={biblio ? 'ficha-biblio' : 'mx-auto w-full max-w-md px-6 pb-kb'}>
        {biblio && (
          <div className="ficha-mesa">
            <div className="ficha-mesa-balda">
              {portada}
              <AdornoDeFicha libroId={libro.id} />
            </div>
          </div>
        )}
        <div className={biblio ? 'ficha-papeles mx-auto w-full max-w-md px-6 pb-kb' : 'contents'}>
        <div className="flex flex-col items-center text-center">
          {/* La marca es para la animación de abrir desde la estantería: ahí
              es donde tiene que aterrizar el libro que sale volando. */}
          {/* Con el libro en vuelo, su hueco espera vacío: la portada de la
              ficha aparece justo cuando el libro aterriza encima, y así no se
              ven las dos a la vez. */}
          {/* Sin fundido a propósito: el libro aterriza justo encima y con el
              mismo tamaño, así que el relevo es invisible si se hace de golpe.
              Con una transición quedaba un parpadeo con el hueco vacío, entre
              que el libro se retira y la portada acaba de aparecer. */}
          {!biblio && portada}

          <h2 className="mt-5 font-display text-[1.6rem] font-bold leading-tight tracking-[-0.02em]">
            {libro.title}
          </h2>
          {libro.author && <p className="mt-1.5 text-[15px] text-ink-dim">{libro.author}</p>}

          {/* De quién es lo que se está mirando. Sin esto, la ficha de otra
              persona es idéntica a la tuya salvo por lo que no deja tocar, y
              no se sabe de quién son esas fechas ni esa nota. */}
          {soloLectura && deQuien && (
            <p className="mt-2 flex items-center justify-center gap-1.5 text-xs text-ink-mute">
              <Avatar jugador={deQuien} size={20} />
              En la estantería de {deQuien.name}
            </p>
          )}

          {/* La ficha técnica del libro, que no se edita desde aquí: es del
              libro compartido, no de tu copia. */}
          {(libro.genre || libro.year || paginas) && (
            <p data-pieza="tecnica" className="mt-3 text-xs text-ink-mute">
              {[libro.genre, libro.year, paginas && `${paginas} pág.`].filter(Boolean).join(' · ')}
            </p>
          )}

          {/* Y esto sí es tuyo: cada pastilla enseña su valor y se toca para
              cambiarlo. En la estantería de otro, las mismas pastillas sin
              tocar nada. */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            {soloLectura ? (
              <>
                <StatusChip status={entry.status} />
                {readingDatesLabel(entry) && <Chip>{readingDatesLabel(entry)}</Chip>}
                {entry.folder && <Chip>{entry.folder}</Chip>}
                {etiquetaFormato(entry, CON_AUDIOLIBROS) && <Chip>{etiquetaFormato(entry, CON_AUDIOLIBROS)}</Chip>}
                {llevaLecturas && entry.times_read > 1 && <Chip>{entry.times_read} lecturas</Chip>}
              </>
            ) : (
              <>
                <EditorEstado entry={entry} onActualizar={actualizar} />
                <EditorFechas entry={entry} onActualizar={onActualizar} />
                <EditorCarpeta entry={entry} carpetas={carpetas} onActualizar={onActualizar} />
                <EditorFormato entry={entry} onActualizar={onActualizar} />
                <EditorPrecio entry={entry} onActualizar={onActualizar} />
                {llevaLecturas && <EditorLecturas entry={entry} onActualizar={onActualizar} />}
              </>
            )}
          </div>

          {/* Sin número debajo: la nota ya se lee en las propias estrellas. En
              la estantería de otra persona, un libro sin puntuar no dice nada:
              antes salía un "Sin puntuar" que solo ocupaba sitio. */}
          {puedePuntuar && !(soloLectura && !(entry.rating > 0)) && (
            <div className="mt-5">
              {soloLectura
                ? <StarRating rating={entry.rating} size={22} />
                : <EditableRating rating={entry.rating} onChange={r => onActualizar({ rating: r })} size={26} />}
            </div>
          )}

          {llevaProgreso && (
            <div className="mt-6 w-full">
              {soloLectura
                ? <VisorProgreso entry={entry} />
                : <EditorProgreso entry={entry} onActualizar={actualizar} />}
            </div>
          )}

          {/* El audiolibro, si lo hay: solo en tu propia ficha (escucharlo
              depende de tenerlo en tu estantería) y de momento solo en /kokito. */}
          {CON_AUDIOLIBROS && !soloLectura && <BloqueAudiolibro bookId={libro.id} abierta={abierta} version={lecturaGuardada} pagina={entry.current_page} />}

          {/* Lo que se puede hacer con el libro de otro: quedárselo. */}
          {/* La key ata el botón al libro: la ficha ya no se desmonta al
              cerrarla, así que sin ella seguía diciendo "añadido" al abrir el
              siguiente libro, que no lo estaba. */}
          {soloLectura && onGuardarEnMiEstanteria && (
            <BotonGuardarlo key={libro.id} onGuardar={onGuardarEnMiEstanteria} />
          )}
        </div>

        <div className="mt-9">
          <Apartado titulo="Sinopsis">
            <Sinopsis texto={libro.synopsis} />
          </Apartado>

          <Relacionados parte="saga" libro={libro} lista={relacionadosListos} relacionados={relacionados} onElegir={hojaSugerencia.abrir} />

          {!soloLectura && (
            <Apartado titulo="Tus notas">
              <EditorNotas notes={entry.notes} onGuardar={notes => onActualizar({ notes })} />
            </Apartado>
          )}

          <OtrasLecturas libroId={libro.id} exceptoId={deQuien?.id} />

          <Relacionados parte="autor" libro={libro} lista={relacionadosListos} relacionados={relacionados} onElegir={hojaSugerencia.abrir} />
        </div>
        </div>
        </div>
      )}

      <HojaSugerencia
        hoja={hojaSugerencia}
        onAnadido={(sugerencia, entrada) => {
          relacionados.marcarAnadido(sugerencia, entrada)
          if (entrada) onLibroAnadido?.(entrada)
        }}
        onAbrirLibro={onAbrirLibro}
      />
    </PantallaInferior>
  )
}

// Quién más tiene este libro y qué le pareció. Es el puente entre tu
// estantería y la de los demás: desde aquí se llega a su registro.
// El botón de llevarte a tu estantería un libro que estás viendo en la de otra
// persona. Cuenta lo que ha pasado ahí mismo y no te manda a ningún sitio:
// estabas mirando algo y guardarlo no es motivo para sacarte de donde estabas.
//
// El caso de "ya lo tenías" no se adivina antes de pulsar, se aprende del
// servidor: saberlo de antemano obligaría a cargar tu estantería entera cada
// vez que te asomas a una ficha ajena, y el backend ya responde 409 con ese
// mismo significado.
export function BotonGuardarlo({ onGuardar }) {
  const [estado, setEstado] = useState('nada')   // nada | guardando | hecho | ya | error
  const avisarAlta = useDeshacerAlta()

  const texto = {
    nada: 'Añadir a mi estantería',
    guardando: 'Añadiendo…',
    hecho: 'Añadido a tu estantería',
    ya: 'Ya estaba en tu estantería',
    error: 'No se ha podido añadir. Reintentar',
  }[estado]
  const puesto = estado === 'hecho' || estado === 'ya'

  return (
    <button
      disabled={estado === 'guardando' || puesto}
      onClick={async () => {
        setEstado('guardando')
        try {
          const entrada = await onGuardar()
          setEstado('hecho')
          avisarAlta(entrada, { onDeshecho: () => setEstado('nada') })
        } catch (e) {
          setEstado(e?.status === 409 ? 'ya' : 'error')
        }
      }}
      className={`mt-7 flex h-12 w-full items-center justify-center gap-2 rounded-xl2 text-[15px] font-semibold transition-[transform,background-color,color] active:scale-[0.99] ${
        puesto
          ? 'border border-line bg-surface text-ink-dim'
          : estado === 'error'
            ? 'bg-surface-2 text-ink'
            : 'bg-accent text-on-accent'
      }`}
    >
      {puesto && <IconCheck className="h-[18px] w-[18px] text-accent" />}
      {texto}
    </button>
  )
}

function OtrasLecturas({ libroId, exceptoId }) {
  const { player } = useAuth()
  const navegar = useNavigate()
  const [otras, setOtras] = useState(null)

  useEffect(() => {
    let vigente = true
    api(`/books/${libroId}/lecturas`)
      .then(todas => {
        // Sin la persona no hay nada que enseñar, y tampoco se repite a quien
        // ya es dueño de la ficha que se está mirando.
        const utiles = todas.filter(l => l.player && l.player.id !== player?.id && l.player.id !== exceptoId)
        if (vigente) setOtras(utiles)
      })
      .catch(() => { if (vigente) setOtras([]) })
    return () => { vigente = false }
  }, [libroId, player?.id, exceptoId])

  if (!otras?.length) return null

  return (
    <Apartado titulo={otras.length === 1 ? 'Alguien más lo ha leído' : 'Otros que lo han leído'}>
      <ul className="flex flex-col divide-y divide-[color:var(--color-line)]">
        {otras.map(l => (
          <li key={l.id}>
            <button
              onClick={() => navegar(`/quien/${l.player.id}?libro=${libroId}`)}
              className="flex w-full items-center gap-3 py-2.5 text-left"
            >
              <Avatar jugador={l.player} size={32} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm">{l.player.name}</span>
                <span className="block text-xs text-ink-mute">
                  {readingDatesLabel(l) || ESTADOS_TEXTO[l.status] || ''}
                </span>
              </span>
              {l.rating > 0 && <StarRating rating={l.rating} />}
            </button>
          </li>
        ))}
      </ul>
    </Apartado>
  )
}

const ESTADOS_TEXTO = {
  reading:   'Leyéndolo ahora',
  rereading: 'Releyéndolo',
  to_read:   'Lo tiene pendiente',
  dropped:   'Lo dejó a medias',
  read:      'Leído',
}

function Apartado({ titulo, children }) {
  return (
    <section className="mb-8">
      <h3 data-pieza="titulillo" className="mb-2.5 text-[11px] uppercase tracking-[0.14em] text-ink-mute">{titulo}</h3>
      {children}
    </section>
  )
}

// Mismo gesto que la puntuación: mantener pulsado, arrastrar, soltar guarda.
//
// El arrastre va por DESPLAZAMIENTO (3px por página) y no por la posición
// absoluta del dedo sobre la barra: así la precisión no depende de lo ancha
// que quepa la barra en el móvil, se puede seguir afinando más allá de su
// borde, y si un gesto no basta, soltar y volver a mantener sigue ajustando
// desde donde se quedó en vez de reiniciar.
const PX_POR_PAGINA = 3
const ZOOM_PROGRESO = 1.3

// Por qué página va, con la misma cara en tu estantería y en la de otra
// persona: la caja, "Pág. X de Y", el porcentaje y la barra. Lo único que
// cambia es que la de otro no se puede arrastrar.
const CAJA_PROGRESO = 'mx-auto w-full max-w-[300px] rounded-xl2 border border-line px-3 py-2.5'

// Qué lado enseñar: físico por defecto, y solo se puede elegir cuando el
// formato es "ambos" Y se conocen las dos paginaciones — con una sola
// conocida no hay nada que convertir, así que no tiene sentido ofrecer un
// interruptor que no cambiaría nada.
//
// El estado vive aquí y no en la entrada: es "qué estoy mirando ahora mismo",
// no un dato del libro. Se resetea al lado por defecto si se abre OTRA ficha
// (esta no se desmonta al cambiar de libro, igual que en EditorFormato).
function useLadoProgreso(entry) {
  const fisico = totalFisico(entry)
  const ereader = totalEreader(entry)
  const hayDos = entry.reading_format === 'ambos' && !!fisico && !!ereader
  const porDefecto = !hayDos && entry.reading_format === 'ereader' && ereader ? 'ereader' : 'fisico'
  const [lado, setLado] = useState(porDefecto)
  const idPrevio = useRef(entry.id)
  if (idPrevio.current !== entry.id) {
    idPrevio.current = entry.id
    if (lado !== porDefecto) setLado(porDefecto)
  }
  const ladoEfectivo = hayDos ? lado : porDefecto
  return { lado: ladoEfectivo, setLado, hayDos, total: ladoEfectivo === 'ereader' ? ereader : fisico }
}

// El interruptor Físico/eReader, solo cuando de verdad hay dos paginaciones
// entre las que elegir. Mismo dibujo que el de las tres vistas de la
// estantería (una pastilla que desliza detrás de la opción activa).
function InterruptorLado({ lado, onCambiar }) {
  return (
    <div className="mx-auto mb-2.5 inline-flex rounded-full border border-line p-0.5 text-xs">
      {[['fisico', 'Físico'], ['ereader', 'eReader']].map(([id, etiqueta]) => (
        <button
          key={id}
          onClick={() => onCambiar(id)}
          aria-pressed={lado === id}
          className="relative px-3 py-1 font-semibold"
        >
          {lado === id && (
            <Pastilla grupo="progreso-lado" className="absolute inset-0 rounded-full bg-accent" />
          )}
          <span className={`relative ${lado === id ? 'text-on-accent' : 'text-ink-dim'}`}>{etiqueta}</span>
        </button>
      ))}
    </div>
  )
}

function TripasProgreso({ pagina, total, resaltado = false }) {
  return (
    <>
      <div className={`mb-1.5 flex justify-between text-xs ${resaltado ? 'font-bold text-accent' : 'text-ink-dim'}`}>
        <span>Pág. {pagina} de {total}</span>
        <span>{Math.round((pagina / total) * 100)}%</span>
      </div>
      <ProgressBar pct={Math.round((pagina / total) * 100)} />
    </>
  )
}

function VisorProgreso({ entry }) {
  const { lado, setLado, hayDos, total } = useLadoProgreso(entry)
  if (!total) return null
  const pagina = paginaEnLado(entry, lado) ?? 0
  return (
    <div>
      {hayDos && <InterruptorLado lado={lado} onCambiar={setLado} />}
      <div data-pieza="cartulina" className={CAJA_PROGRESO}>
        <TripasProgreso pagina={pagina} total={total} />
      </div>
    </div>
  )
}

function EditorProgreso({ entry, onActualizar }) {
  const { lado, setLado, hayDos, total } = useLadoProgreso(entry)
  const [editando, setEditando] = useState(false)
  const [previa, setPrevia] = useState(null)
  const barra = useRef(null)
  const temporizador = useRef(null)
  const arrastrando = useRef(false)
  const xInicial = useRef(0)
  const paginaInicial = useRef(0)

  const paginaBase = paginaEnLado(entry, lado) ?? 0
  const pagina = editando ? previa : paginaBase

  function terminar(guardar) {
    clearTimeout(temporizador.current)
    if (!arrastrando.current) return
    arrastrando.current = false
    setEditando(false)
    if (guardar && previa != null && previa !== paginaBase) {
      if (previa >= total && entry.status !== 'read') {
        // Llegar al final arrastrando es, en la práctica, decir "lo he
        // terminado": se aplican las mismas reglas que al cambiar el estado a
        // mano (fecha de fin, suma una lectura). `statusPatch` ya calcula el
        // current_page final a partir del total de siempre (el físico, o el
        // único que haya), así que da igual desde qué lado se haya llegado.
        onActualizar(statusPatch('read', entry))
      } else if (previa < total && entry.status === 'read') {
        // Y al revés, bajar del final en uno ya leído lo devuelve a "leyendo"
        // — nunca a "releyendo", que eso es una decisión que se toma a mano.
        onActualizar({ ...statusPatch('reading', entry), current_page: paginaDesdeLado(entry, lado, previa) })
      } else {
        onActualizar({ current_page: paginaDesdeLado(entry, lado, previa) })
      }
    }
    setPrevia(null)
  }

  if (!total) {
    return (
      <p className="text-center text-xs text-ink-mute">
        Sin número de páginas no se puede llevar la cuenta de por dónde vas.
      </p>
    )
  }

  return (
    <div>
      {hayDos && <InterruptorLado lado={lado} onCambiar={setLado} />}
      <motion.div
        ref={barra}
        onPointerDown={(ev) => {
          temporizador.current = setTimeout(() => {
            arrastrando.current = true
            setEditando(true)
            xInicial.current = ev.clientX
            paginaInicial.current = paginaBase
            setPrevia(paginaBase)
            try { barra.current.setPointerCapture(ev.pointerId) } catch { /* el navegador puede negarlo */ }
          }, MANTENER_MS)
        }}
        onPointerMove={(ev) => {
          if (!arrastrando.current) return
          const paginas = (ev.clientX - xInicial.current) / PX_POR_PAGINA
          setPrevia(Math.round(Math.max(0, Math.min(total, paginaInicial.current + paginas))))
        }}
        onPointerUp={() => terminar(true)}
        onPointerCancel={() => terminar(false)}
        onContextMenu={(ev) => { if (editando) ev.preventDefault() }}
        animate={{ transform: `scale(${editando ? ZOOM_PROGRESO : 1})` }}
        transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
        data-pieza="cartulina"
        title="Mantén pulsado para ajustar el progreso"
        // Mismo motivo que en la puntuación: la página se ajusta de lado y el
        // desplazamiento vertical sigue siendo del scroll. Esta barra ocupa 300px
        // de ancho y una buena franja de alto, así que era la más fácil de tocar
        // sin querer.
        className={`${CAJA_PROGRESO} touch-pan-y select-none`}
      >
        <TripasProgreso pagina={pagina} total={total} resaltado={editando} />
      </motion.div>
    </div>
  )
}

// Se guarda al salir del campo, no en cada tecla: escribir una nota larga son
// cientos de pulsaciones y no hace falta un PATCH por cada una.
function EditorNotas({ notes, onGuardar }) {
  const [texto, setTexto] = useState(notes || '')
  const [guardado, setGuardado] = useState(false)
  const guardadoPrevio = useRef(notes || '')

  // Si la nota cambia desde otro dispositivo mientras esta ficha está abierta,
  // se adopta — salvo que se esté escribiendo aquí algo distinto sin guardar.
  useEffect(() => {
    if (texto === guardadoPrevio.current) {
      setTexto(notes || '')
      guardadoPrevio.current = notes || ''
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notes])

  function alSalir() {
    if (texto === guardadoPrevio.current) return
    guardadoPrevio.current = texto
    onGuardar(texto)
    setGuardado(true)
    setTimeout(() => setGuardado(false), 1800)
  }

  return (
    <div>
      <textarea
        data-pieza="notas"
        value={texto}
        onChange={e => setTexto(e.target.value)}
        onBlur={alSalir}
        rows={4}
        placeholder="Lo que te haya parecido, citas, por dónde ibas…"
        className="w-full resize-none rounded-xl2 border border-line bg-surface p-3 text-[15px] leading-relaxed outline-none transition-colors placeholder:text-ink-mute focus:border-accent-line"
      />
      <AnimatePresence>
        {guardado && (
          <motion.p
            className="mt-1 text-xs text-read"
            initial={{ opacity: 0, transform: 'translateY(-4px)' }}
            animate={{ opacity: 1, transform: 'translateY(0px)' }}
            exit={{ opacity: 0 }}
          >
            Guardado
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  )
}
