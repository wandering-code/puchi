import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion, useAnimate } from 'motion/react'
import { api } from '../../platform/api'
import { useAuth } from '../../platform/auth'
import {
  etiquetaFormato, paginaDesdeLado, paginaEnLado, readingDatesLabel, statusPatch,
  totalEreader, totalFisico, cifrasDe, totalPages, enPausa, estadoDe, fmtDate, pausaPatch, seLeeAhora,
} from './shelf'
import { Chip, Cover, EditableRating, StarRating, StatusChip, Titular } from './piezas'
import { usarCantos } from '../../platform/diseno'
import { EditorCarpeta, EditorEstado, EditorFechas, EditorFormato, EditorLecturas, EditorPrecio, Segmentos, Sinopsis } from './editores'
import { IconCheck, IconPausa, IconPencil, IconPlay } from '../../ui/icons'
import { usarMantener } from '../../ui/mantener'
import Avatar from '../../ui/Avatar'
import Desplegable from '../../ui/Desplegable'
import BookEditForm from './BookEditForm'
import BotonTop from '../top5/BotonTop'
import BotonLeer from '../lector/BotonLeer'
import Subrayados from '../lector/Subrayados'
import LibroEnFicha from '../top5/LibroEnFicha'
import Asoma from '../marcapaginas/Asoma'
import { seEstaLeyendo, usarMarcapaginas } from '../marcapaginas/datos'
import { medidasReales, usarMiTop } from '../top5/datos'
import PantallaFicha from './PantallaFicha'
import HojaInferior, { SinHojas, useHoja } from './HojaInferior'
import NotaDeFuera from './NotaDeFuera'
import { HojaSugerencia, Relacionados, useRelacionados } from './Relacionados'
import { useDeshacerAlta } from './deshacerAlta'
import { CON_AUDIOLIBROS } from '../../platform/variante'
import BloqueAudiolibro from '../kokito/escuchar/BloqueAudiolibro'

// La portada arriba, sobre su propio color, y debajo el papel: primero lo que
// cambia cada día (estado, página, nota) y luego lo demás. Lo que se toca es el
// dato en sí, no un formulario.
// `soloLectura` es para la estantería de otra persona: los mismos datos, sin
// poder tocar nada. Las notas privadas no llegan siquiera (el backend las quita
// de las entradas ajenas), así que aquí no hay nada que esconder: se cambian
// los editores por su valor a secas y se ofrece guardarse el libro.
//
// Con `suelto`, el libro no está en la estantería de nadie en concreto: se mira
// para decidir si añadirlo (AnadirLibro.jsx). Dice cómo va su botón:
//   alClub      se propone al club en vez de añadirse a tu estantería.
//   puesto      null | 'hecho' | 'ya', si ya se ha añadido por otro lado.
//   onDeshecho  se ha deshecho el alta.
// Si sale de la búsqueda puede no tener id todavía: entonces no hay lecturas ni
// relacionados que pedir. `alSalir`: desde la ficha se va a otra pantalla.
export default function BookDetail({
  entry, abierta = true, carpetas, generos, onCerrar, onActualizar, onGuardarLibro, onSubirPortada, onSubirLomo, onEliminar,
  vuelo = null, paso = null, soloLectura = false, deQuien = null, onGuardarEnMiEstanteria,
  onLibroAnadido, onAbrirLibro, suelto = null, alSalir,
}) {
  const cantos = usarCantos()
  const { player } = useAuth()
  const libro = entry.book

  // Cada vez que se guarda por dónde vas (o el estado), el bloque del
  // audiolibro vuelve a preguntar: si no, el aviso de «leyendo vas por…» no
  // se enteraba hasta salir del libro y volver a entrar (#84). Se espera al
  // PATCH, no al cambio optimista, para que el servidor ya lo tenga.
  const [lecturaGuardada, setLecturaGuardada] = useState(0)
  const actualizar = async patch => {
    await onActualizar?.(patch)
    if ('current_page' in patch || 'status' in patch) setLecturaGuardada(v => v + 1)
  }

  // Los datos del libro (título, autor, portada…) se editan en un formulario
  // aparte, que sustituye al contenido de la ficha: son datos compartidos con
  // todo el club, no como el estado o las notas, que se tocan en el sitio.
  const [editando, setEditando] = useState(false)
  // La ficha no se desmonta al cerrarse (ver PantallaFicha/Luniteca.jsx),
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
  const [posada, setPosada] = useState(false)
  const relacionadosListos = abierta && !editando && posada
  const relacionados = useRelacionados(libro.id, relacionadosListos)
  const hojaSugerencia = useHoja(null)

  // Saltar a la ficha de otro libro tuyo desde una sugerencia cambia el libro
  // sin cerrar la ficha: se vuelve arriba y el contenido entra con un fundido,
  // en vez de cambiar de golpe debajo del dedo.
  const [contenido, animarContenido] = useAnimate()
  const idAbierto = useRef(abierta ? libro.id : null)
  // Deslizando ya ha llegado con el dedo: sin fundido.
  const deslizado = useRef(false)
  useEffect(() => {
    const cambioEnSitio = abierta && idAbierto.current != null && idAbierto.current !== libro.id
    idAbierto.current = abierta ? libro.id : null
    const conElDedo = deslizado.current
    deslizado.current = false
    if (!cambioEnSitio || conElDedo) return
    if (cuerpo.current) cuerpo.current.scrollTop = 0
    if (contenido.current) animarContenido(contenido.current, { opacity: [0, 1] }, { duration: 0.28, ease: [0.22, 1, 0.36, 1] })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [libro.id, abierta])

  // El marcapáginas de quien lee el libro, si lo está leyendo. Sale de detrás de la
  // portada con el libro ya en su sitio. Un efecto, y no al pintar: al cerrar, el
  // vuelo copia la portada con él fuera, y es la copia la que lo recoge.
  const marca = usarMarcapaginas(deQuien?.id ?? player?.id)
  const [asoma, setAsoma] = useState(false)
  useEffect(() => { setAsoma(abierta && posada) }, [abierta, posada])
  const [top] = usarMiTop()
  const marcado = (e, fuera) => marca && seEstaLeyendo(e) && (
    <Asoma marca={marca} fuera={fuera} alto={medidasReales(e, soloLectura ? undefined : top.find(x => x.libro === e.book.id)?.tapa).alto} />
  )

  // La cabecera de la ficha de un libro: la del abierto y la de los de al lado.
  const cabecera = (e, deAhora = false) => ({
    portadaUrl: e.book.cover_url,
    cabeza: cantos && <Titular libro={e.book} paginas={totalPages(e)} cifras={cifrasDe(e)} />,
    portada: conLibro3D(
      <><Cover url={e.book.cover_url} title={e.book.title} priority relieve realce={false} ajustar className="sombra-portada" />{marcado(e, !deAhora || asoma)}</>,
      deAhora && !editando && { marca: marca && seEstaLeyendo(e) ? marca : null, entry: e, tuyo: !soloLectura, idQuien: deQuien?.id ?? player?.id, lista: abierta && posada, onActualizar: actualizar },
    ),
    // El lápiz solo si hay con qué guardar: desde la actividad se abre tu
    // propio registro, pero los datos del LIBRO (que son de todo el club) se
    // editan desde la estantería, que es donde está esa maquinaria.
    accion: !editando && !soloLectura && onGuardarLibro && (
      <button onClick={() => setEditando(true)} aria-label="Editar los datos del libro" data-pulsa="0.9" className="ficha-redondo"><IconPencil className="h-5 w-5" /></button>
    ),
  })
  const comun = { cantos, carpetas, soloLectura, deQuien, onGuardarEnMiEstanteria, suelto, alSalir }

  return (
    <PantallaFicha
      abierta={abierta}
      onCerrar={onCerrar}
      vuelo={vuelo}
      refCuerpo={cuerpo}
      alPosarse={setPosada}
      clave={libro.id ?? entry.id}
      {...cabecera(entry, true)}
      // Editando, la ✕ sale de la edición y no de la ficha: si cerrara del todo
      // se perderían los cambios sin avisar.
      onX={() => (editando ? setEditando(false) : onCerrar())}
      etiquetaCerrar={editando ? 'Descartar cambios' : 'Cerrar'}
      // Deslizando de lado se pasa al libro anterior o al siguiente de su lista.
      paso={paso && !editando ? {
        vecino: lado => paso.vecino(entry.id, lado),
        entrada: paso.entrada,
        ir: nueva => { deslizado.current = true; paso.ir(nueva) },
        pintar: e => ({ ...cabecera(e), children: <SinHojas value={true}><Contenido entry={e} muda {...comun} /></SinHojas> }),
      } : null}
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
        <div ref={contenido}>
          <Contenido
            entry={entry} abierta={abierta} {...comun}
            onActualizar={onActualizar} actualizar={actualizar} lecturaGuardada={lecturaGuardada}
            relacionados={relacionados} relacionadosListos={relacionadosListos} onSugerencia={hojaSugerencia.abrir}
          />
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
    </PantallaFicha>
  )
}

// Las de los libros de al lado, con el mismo bloque alrededor pero sin nada dentro.
const conLibro3D = (tapa, datos) => (datos ? <LibroEnFicha {...datos}>{tapa}</LibroEnFicha> : <div className="ficha-3d">{tapa}</div>)

// Todo lo que va en el papel. `muda`: la del libro de al lado, que solo se ve
// mientras se pasa de uno a otro; no pide nada al servidor.
const SIN_RELACIONADOS = { datos: null, cargando: false }
const nada = () => {}
function Contenido({
  entry, abierta = false, muda = false, cantos, carpetas, soloLectura, deQuien, onGuardarEnMiEstanteria, suelto, alSalir,
  onActualizar = nada, actualizar = nada, lecturaGuardada = 0,
  relacionados = SIN_RELACIONADOS, relacionadosListos = false, onSugerencia = nada,
}) {
  const libro = entry.book
  // Puntuar algo que aún no has empezado no significa nada; en cuanto se ha
  // leído (o se ha dejado a medias) sí.
  const puedePuntuar = entry.status !== 'want_to_read'
  const llevaProgreso = ['reading', 'rereading', 'read'].includes(entry.status)
  const llevaLecturas = ['read', 'rereading'].includes(entry.status)
  return (
    <>
      {!cantos && <Titular libro={libro} paginas={totalPages(entry)} />}
      <NotaDeFuera id={libro.id} libro={libro} lista={relacionadosListos} className="al-centro mt-2 flex justify-center" />
      {/* De quién es lo que se está mirando: si no, no se sabe de quién son
          esas fechas ni esa nota. */}
      {soloLectura && deQuien && (
        <p className="al-centro mt-3 flex items-center justify-center gap-2 text-[15px] text-ink-dim">
          <Avatar jugador={deQuien} size={26} />
          En la estantería de {deQuien.name}
        </p>
      )}

      {!soloLectura && <div className="mt-5"><EditorEstado entry={entry} onActualizar={actualizar} /></div>}

      {!soloLectura && <BotonLeer key={`leer-${libro.id}`} entry={entry} muda={muda} abierta={abierta} onActualizar={actualizar} />}

      {llevaProgreso && (
        <div className="mt-6">
          {soloLectura ? <VisorProgreso entry={entry} /> : <EditorProgreso entry={entry} onActualizar={actualizar} />}
          {!soloLectura && (seLeeAhora(entry) || enPausa(entry)) && <Pausa entry={entry} onActualizar={actualizar} />}
        </div>
      )}

      {/* En la estantería de otra persona, un libro sin puntuar no dice nada. */}
      {puedePuntuar && !(soloLectura && !(entry.rating > 0)) && (
        <div className="al-centro mt-3 flex justify-center">
          {soloLectura
            ? <span className="py-2"><StarRating rating={entry.rating} size={36} /></span>
            : <EditableRating centrada rating={entry.rating} onChange={v => onActualizar({ rating: v })} />}
        </div>
      )}

      {!suelto && <div className="al-centro mt-4 flex flex-wrap justify-center gap-2">
        {soloLectura ? (
          <>
            <StatusChip status={estadoDe(entry)} />
            {readingDatesLabel(entry) && <Chip>{readingDatesLabel(entry)}</Chip>}
            {entry.folder && <Chip>{entry.folder}</Chip>}
            {etiquetaFormato(entry, CON_AUDIOLIBROS) && <Chip>{etiquetaFormato(entry, CON_AUDIOLIBROS)}</Chip>}
            {llevaLecturas && entry.times_read > 1 && <Chip>{entry.times_read} lecturas</Chip>}
          </>
        ) : (
          <>
            <EditorFechas entry={entry} onActualizar={onActualizar} />
            <EditorCarpeta entry={entry} carpetas={carpetas} onActualizar={onActualizar} />
            <EditorFormato entry={entry} onActualizar={onActualizar} />
            <EditorPrecio entry={entry} onActualizar={onActualizar} />
            {llevaLecturas && <EditorLecturas entry={entry} onActualizar={onActualizar} />}
            {puedePuntuar && <BotonTop entry={entry} />}
          </>
        )}
      </div>}

      {/* El audiolibro, si lo hay: solo en tu propia ficha (escucharlo
          depende de tenerlo en tu estantería). */}
      {CON_AUDIOLIBROS && !soloLectura && !muda && <BloqueAudiolibro key={`audio-${libro.id}`} bookId={libro.id} abierta={abierta} version={lecturaGuardada} pagina={entry.current_page} />}

      {/* La key ata el botón al libro: la ficha no se desmonta al cerrarla,
          y sin ella seguía diciendo «añadido» en el siguiente. */}
      {soloLectura && onGuardarEnMiEstanteria && <BotonGuardarlo key={libro.id ?? entry.id} onGuardar={onGuardarEnMiEstanteria} {...suelto} />}

      <div className="mt-6"><Sinopsis key={libro.id} texto={libro.synopsis} /></div>

      {!soloLectura && <EditorNotas key={libro.id} notes={entry.notes} onGuardar={notes => onActualizar({ notes })} />}
      {!soloLectura && !muda && libro.id && <Subrayados key={`subrayados-${libro.id}`} entry={entry} abierta={abierta} onActualizar={actualizar} />}

      <div className="mt-8">
        <Relacionados parte="saga" libro={libro} lista={relacionadosListos} relacionados={relacionados} onElegir={onSugerencia} />
        {!muda && libro.id && <OtrasLecturas key={libro.id} libroId={libro.id} exceptoId={deQuien?.id} alSalir={alSalir} />}
        <Relacionados parte="autor" libro={libro} lista={relacionadosListos} relacionados={relacionados} onElegir={onSugerencia} />
      </div>
    </>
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
// mismo significado. Quien sí lo sabe lo dice con `puesto`.
export function BotonGuardarlo({ onGuardar, alClub = false, puesto = null, onDeshecho }) {
  const [proceso, setEstado] = useState('nada')   // nada | guardando | hecho | ya | error
  const estado = puesto || proceso
  const avisarAlta = useDeshacerAlta()

  const texto = (alClub ? {
    nada: 'Proponer al club',
    guardando: 'Proponiendo…',
    hecho: 'Propuesto al club',
    ya: 'Ya estaba en el club',
    error: 'No se ha podido proponer. Reintentar',
  } : {
    nada: 'Añadir a mi estantería',
    guardando: 'Añadiendo…',
    hecho: 'Añadido a tu estantería',
    ya: 'Ya estaba en tu estantería',
    error: 'No se ha podido añadir. Reintentar',
  })[estado]
  const listo = estado === 'hecho' || estado === 'ya'

  return (
    <button
      disabled={estado === 'guardando' || listo}
      onClick={async () => {
        setEstado('guardando')
        try {
          const entrada = await onGuardar()
          setEstado('hecho')
          if (!alClub) avisarAlta(entrada, { onDeshecho: () => { setEstado('nada'); onDeshecho?.() } })
        } catch (e) {
          setEstado(e?.status === 409 ? 'ya' : 'error')
        }
      }}
      className={`mt-7 flex h-14 w-full items-center justify-center gap-2 rounded-xl2 text-[17px] font-bold transition-[transform,background-color,color] active:scale-[0.99] ${
        listo
          ? 'border border-line bg-surface text-ink-dim'
          : estado === 'error'
            ? 'bg-surface-2 text-ink'
            : 'bg-accent text-on-accent'
      }`}
    >
      {listo && <IconCheck className="h-[18px] w-[18px] text-accent" />}
      {texto}
    </button>
  )
}

function OtrasLecturas({ libroId, exceptoId, alSalir }) {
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

  // Tenerlo no es haberlo leído: cada cosa en su grupo.
  const leido = otras.filter(l => LEIDO.includes(l.status))
  const tienen = otras.filter(l => !LEIDO.includes(l.status))
  const lista = personas => (
    <ul className="flex flex-col divide-y divide-[color:var(--color-line)]">
      {personas.map(l => (
        <li key={l.id}>
          <button
            onClick={() => { alSalir?.(); navegar(`/quien/${l.player.id}?libro=${libroId}`) }}
            className="flex w-full items-center gap-3 py-2.5 text-left"
          >
            <Avatar jugador={l.player} size={32} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm">{l.player.name}</span>
              <span className="block text-xs text-ink-mute">
                {(l.status === 'read' && readingDatesLabel(l)) || ESTADOS_TEXTO[estadoDe(l)] || ''}
              </span>
            </span>
            {l.rating > 0 && <StarRating rating={l.rating} />}
          </button>
        </li>
      ))}
    </ul>
  )

  return (
    <>
      {leido.length > 0 && (
        <Apartado titulo={leido.length === 1 ? 'Alguien más lo ha leído' : 'Otros que lo han leído'}>{lista(leido)}</Apartado>
      )}
      {tienen.length > 0 && (
        <Apartado titulo={tienen.length === 1 ? 'Alguien más lo tiene' : 'Otros que lo tienen'}>{lista(tienen)}</Apartado>
      )}
    </>
  )
}

const LEIDO = ['read', 'rereading']
const ESTADOS_TEXTO = {
  reading:      'Leyéndolo ahora',
  rereading:    'Releyéndolo',
  paused:       'En pausa',
  want_to_read: 'Por leer',
  dropped:      'Lo dejó a medias',
  read:         'Leído',
}

function Apartado({ titulo, children }) {
  return (
    <section className="mb-8">
      <h3 className="mb-2 font-display text-xl font-bold tracking-[-0.02em]">{titulo}</h3>
      {children}
    </section>
  )
}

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

function InterruptorLado({ lado, onCambiar }) {
  return <Segmentos etiqueta="Páginas de" opciones={[['fisico', 'Físico'], ['ereader', 'eReader']]} elegida={lado} onElegir={onCambiar} className="mb-4" />
}

function Cifras({ pagina, total, onTocar = null }) {
  const Caja = onTocar ? 'button' : 'div'
  return (
    <Caja onClick={onTocar || undefined} aria-label={onTocar ? 'Escribir la página' : undefined} className="flex w-full items-baseline justify-between text-left tabular-nums">
      <strong className="font-display text-[2.125rem] font-bold leading-none tracking-[-0.02em]">
        {pagina}<small className="font-sans text-base font-medium tracking-normal text-ink-dim"> de {total}</small>
      </strong>
      <span className="text-base font-medium text-ink-dim">{Math.round((pagina / total) * 100)} %</span>
    </Caja>
  )
}

function VisorProgreso({ entry }) {
  const { lado, setLado, hayDos, total } = useLadoProgreso(entry)
  if (!total) return null
  const pagina = paginaEnLado(entry, lado) ?? 0
  return (
    <div>
      {hayDos && <InterruptorLado lado={lado} onCambiar={setLado} />}
      <Cifras pagina={pagina} total={total} />
      <div className="regla" style={{ '--p': pagina / total }} aria-hidden><i /></div>
    </div>
  )
}

// Por qué página va. La regla se arrastra (cuenta lo que se mueve el dedo, no
// dónde se posa, así que un toque no cambia nada) y tocar la cifra abre los
// botones para apuntar la página exacta.
function EditorProgreso({ entry, onActualizar }) {
  const { lado, setLado, hayDos, total } = useLadoProgreso(entry)
  const [previa, setPrevia] = useState(null)
  const desde = useRef(null)
  const hoja = useHoja()
  const paginaBase = paginaEnLado(entry, lado) ?? 0
  const pagina = previa ?? paginaBase
  const parado = enPausa(entry)

  function guardar(nueva) {
    if (nueva === paginaBase) return
    if (nueva >= total && entry.status !== 'read') {
      // Llegar al final es decir «lo he terminado»: las mismas reglas que al
      // cambiar el estado a mano (fecha de fin, suma una lectura).
      onActualizar(statusPatch('read', entry))
    } else if (nueva < total && entry.status === 'read') {
      // Y al revés, bajar del final en uno ya leído lo devuelve a «leyendo»;
      // nunca a «releyendo», que es una decisión que se toma a mano.
      onActualizar({ ...statusPatch('reading', entry), current_page: paginaDesdeLado(entry, lado, nueva) })
    } else {
      onActualizar({ current_page: paginaDesdeLado(entry, lado, nueva) })
    }
  }

  // Se mantiene y se arrastra. Cuenta lo que se mueve desde donde se coge, no dónde
  // está el dedo, y un temblor sin moverse no cambia nada.
  const paginaEn = x => {
    const d = desde.current
    if (!d.va && Math.abs(x - d.x) < 4) return d.pagina
    d.va = true
    return Math.max(0, Math.min(total, Math.round(d.pagina + ((x - d.x) / d.ancho) * total)))
  }
  const [gesto, regla] = usarMantener({
    coger: x => { desde.current = { x, pagina: paginaBase, ancho: regla.current.clientWidth, va: false }; setPrevia(paginaBase) },
    mover: x => setPrevia(paginaEn(x)),
    soltar: (guarda, x) => { if (guarda) guardar(paginaEn(x)); setPrevia(null) },
  })

  if (!total) {
    return <p className="text-[15px] text-ink-dim">Sin número de páginas no se puede llevar la cuenta de por dónde vas.</p>
  }

  const teclear = ev => {
    const paso = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[ev.key]
    if (paso) { ev.preventDefault(); guardar(Math.max(0, Math.min(total, paginaBase + paso))) }
  }

  return (
    <div>
      {hayDos && <InterruptorLado lado={lado} onCambiar={setLado} />}
      <Cifras pagina={pagina} total={total} onTocar={parado ? null : () => hoja.abrir()} />
      <div
        {...(parado ? null : gesto)}
        ref={gesto.ref}
        data-pausa={parado || undefined}
        role="slider"
        aria-disabled={parado || undefined}
        tabIndex={parado ? -1 : 0}
        aria-label="Página"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={pagina}
        className="regla"
        data-coge={previa != null || undefined}
        style={{ '--p': pagina / total }}
        onKeyDown={parado ? undefined : teclear}
      >
        <i /><b />
      </div>
      <HojaPagina hoja={hoja} pagina={paginaBase} total={total} onGuardar={guardar} />
    </div>
  )
}

// Dejarlo para más adelante, y volver a él. El mismo botón en el mismo sitio: solo
// cambia lo que dice, y nada de lo de debajo se mueve más que la línea de la fecha.
function Pausa({ entry, onActualizar }) {
  const parado = enPausa(entry)
  // Al retomarlo, la línea se pliega diciendo lo que decía.
  const desde = useRef(null)
  if (parado) desde.current = entry.paused_at
  const Icono = parado ? IconPlay : IconPausa
  return (
    <div className="al-centro mt-1 flex flex-col items-center">
      <Desplegable abierto={parado}>
        <p className="pb-3 text-center text-[15px] text-ink-dim">En pausa desde el {desde.current && fmtDate(desde.current)}</p>
      </Desplegable>
      <button
        type="button" data-pulsa="0.95" onClick={() => onActualizar(pausaPatch(!parado))}
        className={`inline-flex h-11 min-w-[140px] items-center justify-center gap-2 rounded-full px-5 text-[15px] font-semibold transition-colors duration-300 ${parado ? 'bg-accent text-on-accent' : 'bg-surface text-ink'}`}
      >
        <Icono className="h-[18px] w-[18px]" />{parado ? 'Retomar' : 'Pausar'}
      </button>
    </div>
  )
}

// La página exacta: los saltos de costumbre y, para lo demás, escribirla.
function HojaPagina({ hoja, pagina, total, onGuardar }) {
  const [valor, setValor] = useState(pagina)
  const [abiertaAntes, setAbiertaAntes] = useState(false)
  if (hoja.abierta !== abiertaAntes) { setAbiertaAntes(hoja.abierta); if (hoja.abierta) setValor(pagina) }
  const poner = n => setValor(Math.max(0, Math.min(total, n)))
  const redondo = 'h-[58px] w-[58px] shrink-0 rounded-full bg-surface text-3xl leading-none'
  return (
    <HojaInferior abierta={hoja.abierta} titulo="¿Por dónde vas?" onCerrar={hoja.cerrar}>
      <div className="flex items-center justify-between gap-3 py-2">
        <button className={redondo} data-pulsa="0.88" onClick={() => poner(valor - 1)} aria-label="Una menos">−</button>
        <input
          data-grande
          value={valor}
          onChange={ev => poner(Number(ev.target.value.replace(/\D/g, '').slice(0, 5)) || 0)}
          inputMode="numeric"
          enterKeyHint="done"
          onKeyDown={ev => { if (ev.key === 'Enter') ev.currentTarget.blur() }}
          aria-label="Página"
          className="w-full min-w-0 bg-transparent text-center font-display text-[4.25rem] font-bold leading-none tracking-[-0.04em] tabular-nums outline-none"
        />
        <button className={redondo} data-pulsa="0.88" onClick={() => poner(valor + 1)} aria-label="Una más">+</button>
      </div>
      <p className="text-center text-[15px] text-ink-dim">de {total} páginas</p>
      <div className="mt-5 grid grid-cols-4 gap-2">
        {[5, 10, 25, 50].map(n => (
          <button key={n} data-pulsa="0.94" onClick={() => poner(valor + n)} className="h-12 rounded-xl2 bg-surface text-base font-semibold">+{n}</button>
        ))}
      </div>
      <button
        data-pulsa="0.97"
        onClick={() => { hoja.cerrar(); onGuardar(valor) }}
        className="mb-1 mt-4 h-14 w-full rounded-xl2 bg-accent text-[17px] font-bold text-on-accent"
      >
        Guardar
      </button>
    </HojaInferior>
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
    <div className="mt-6">
      <label className="block rounded-xl2 bg-surface px-[17px] py-3.5 text-ink-dim transition-shadow focus-within:shadow-[inset_0_0_0_2px_var(--color-accent)]">
        <span className="mb-1.5 block text-sm">Tus notas, que solo ves tú</span>
        <textarea
          value={texto}
          onChange={e => setTexto(e.target.value)}
          onBlur={alSalir}
          rows={4}
          placeholder="Lo que quieras recordar"
          className="block w-full resize-none bg-transparent text-base leading-relaxed text-ink outline-none placeholder:text-ink-mute"
        />
      </label>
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
