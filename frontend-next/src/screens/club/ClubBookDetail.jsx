import { useCallback, useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { api } from '../../platform/api'
import { useLiveUpdates } from '../../platform/live'
import { copiarAMiEstanteria, subirLomo, subirPortada, totalPages } from '../luniteca/shelf'
import { Chip, Cover, StarRating } from '../luniteca/piezas'
import { BotonGuardarlo } from '../luniteca/BookDetail'
import { Pastilla, CamposFecha, Sinopsis } from '../luniteca/editores'
import HojaInferior, { useHoja } from '../luniteca/HojaInferior'
import PantallaInferior from '../luniteca/PantallaInferior'
import SelectorPortada from '../luniteca/SelectorPortada'
import SelectorLomo from '../luniteca/SelectorLomo'
import { medidas, usarAnchoLomo } from '../luniteca/Lomos'
import { TamanoLibro } from '../luniteca/BookEditForm'
import { usarBiblioteca } from '../luniteca/estantes'
import Avatar, { NombreJugador } from '../../ui/Avatar'
import BotonPeligro from '../../ui/BotonPeligro'
import { IconArrowLeft } from '../../ui/icons'
import { CLUB_STATUS_LABEL, CLUB_STATUS_ORDER, fechaCorta } from './clubShelf'
import ObjetivoDeLectura from './ObjetivoDeLectura'
import Puntuaciones from './Puntuaciones'
import Sesiones from './Sesiones'

// La ficha de un libro del club. Misma pantalla y mismos gestos que la ficha
// de tu estantería (portada grande, pastillas que se tocan para cambiar el
// dato, apartados debajo), pero con lo que solo tiene sentido en el club:
// quién lo propuso, en qué punto del ciclo está, las puntuaciones de todos y
// las sesiones.
//
// Quién puede tocar qué lo decide el backend, no esta pantalla: el estado, las
// fechas, las notas del club, las sesiones y el borrado son solo del admin
// (devuelve 403 a cualquier otro). Aquí solo se decide qué se enseña, para no
// ofrecer botones que van a fallar.
//
// La portada y el lomo también los elige el admin, y son del CLUB: se guardan
// en la entrada del club (ClubShelf.cover_url/spine_url), no en el libro, así
// que nadie ve cambiar el libro en su propia estantería. Los demás datos del
// libro (título, páginas…) no se tocan desde aquí: las páginas, en concreto,
// son de cada uno, que cada cual lee su edición.

const COLOR_DE_ESTADO = {
  proposed: 'var(--color-want)',
  active:   'var(--color-accent)',
  finished: 'var(--color-read)',
}

export default function ClubBookDetail({
  entrada, abierta = true, esAdmin = false, vuelo = null,
  onCerrar, onCambiado, onEliminada,
}) {
  const club = entrada.club
  const libro = entrada.book
  const paginas = totalPages(entrada)
  const [sesiones, setSesiones] = useState(null)
  // La hoja de la portada vive aquí y no en AspectoDelClub porque la abre
  // también tocar la portada grande, que está fuera de él.
  const hojaPortada = useHoja()

  const cargarSesiones = useCallback(() => {
    api(`/sessions?club_shelf_id=${club.id}`)
      .then(setSesiones)
      .catch(() => setSesiones([]))
  }, [club.id])

  useEffect(() => { setSesiones(null); cargarSesiones() }, [cargarSesiones])

  // Una sesión añadida desde otro dispositivo aparece aquí sin recargar. Solo
  // las de este libro: el aviso trae el club_shelf_id.
  useLiveUpdates(['sessions'], useCallback(msg => {
    if (msg.club_shelf_id === club.id) cargarSesiones()
  }, [cargarSesiones, club.id]))

  // Lo que se toca de la entrada del club (fechas, notas) va por el mismo
  // PATCH; el estado tiene endpoint propio porque activar un libro desactiva
  // el que estuviera activo, y eso lo resuelve el servidor.
  async function actualizar(patch) {
    await api(`/shelf/club/${club.id}`, { method: 'PATCH', body: patch })
    onCambiado()
  }

  async function cambiarEstado(status) {
    await api(`/shelf/club/${club.id}/status`, { method: 'PATCH', body: { status } })
    onCambiado()
  }

  async function borrar() {
    await api(`/shelf/club/${club.id}`, { method: 'DELETE' })
    onEliminada()
  }

  // PRUEBA: con el estilo «Biblioteca», el libro de pie en su balda, como en
  // la ficha de tu estantería (BookDetail).
  const biblio = usarBiblioteca()
  // La marca del aterrizaje del libro que viene volando desde la balda, igual
  // que en la ficha de tu estantería.
  const portada = (
    <div
      className="w-[168px] shrink-0"
      data-portada-ficha
      style={{ opacity: vuelo && !vuelo.aterrizado ? 0 : 1 }}
    >
      <PortadaDelClub libro={libro} esAdmin={esAdmin} onAbrir={hojaPortada.abrir} />
    </div>
  )

  return (
    <PantallaInferior
      abierta={abierta}
      onCerrar={onCerrar}
      aparicion={vuelo ? 'fundido' : 'subir'}
      visible={!vuelo || vuelo.sentido !== 'vuelta'}
      cabecera={
        <div className="pointer-events-none sticky top-0 z-10 flex justify-between px-3">
          <motion.button
            onClick={onCerrar}
            aria-label="Volver a la estantería del club"
            data-pulsa="0.92"
            data-pieza="pomo"
            className="pointer-events-auto mt-1 flex h-10 w-10 items-center justify-center rounded-full border border-line bg-surface/90 text-ink shadow-sm backdrop-blur"
          >
            <IconArrowLeft className="h-5 w-5" />
          </motion.button>
        </div>
      }
    >
      <div className={biblio ? 'ficha-biblio' : 'mx-auto w-full max-w-md px-6 pb-kb'}>
        {biblio && <div className="ficha-mesa"><div className="ficha-mesa-balda">{portada}</div></div>}
        <div className={biblio ? 'ficha-papeles mx-auto w-full max-w-md px-6 pb-kb' : 'contents'}>
        <div className="flex flex-col items-center text-center">
          {!biblio && portada}
          {esAdmin && <AspectoDelClub entrada={entrada} portada={hojaPortada} onActualizar={actualizar} />}

          <h2 className="mt-5 font-display text-[1.6rem] font-bold leading-tight tracking-[-0.02em]">
            {libro.title}
          </h2>
          {libro.author && <p className="mt-1.5 text-[15px] text-ink-dim">{libro.author}</p>}

          {(libro.genre || libro.year || paginas) && (
            <p data-pieza="tecnica" className="mt-3 text-xs text-ink-mute">
              {[libro.genre, libro.year, paginas && `${paginas} pág.`].filter(Boolean).join(' · ')}
            </p>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <EstadoDelClub club={club} esAdmin={esAdmin} onCambiar={cambiarEstado} />
            <FechasDelClub club={club} esAdmin={esAdmin} onActualizar={actualizar} />
            {club.proposed_by && (
              <Chip>
                <span className="mr-1.5 inline-flex align-[-4px]">
                  <Avatar jugador={club.proposed_by} size={16} />
                </span>
                Lo propuso <NombreJugador jugador={club.proposed_by} className="ml-1 font-semibold" />
              </Chip>
            )}
          </div>

          {/* Hasta dónde hay que leer para la próxima quedada, mientras el
              club esté con este libro. Va arriba, antes que nada de lo demás:
              es la única pregunta que se repite entre sesión y sesión. En un
              libro propuesto todavía no hay nada que leer, y en uno terminado
              ya no importa. */}
          {club.status === 'active' && (
            <div className="mt-5 w-full">
              <ObjetivoDeLectura
                club={club}
                libro={libro}
                esAdmin={esAdmin}
                onCambiado={onCambiado}
              />
            </div>
          )}

          {/* La media del club, grande, cuando ya está leído: es el resultado
              de la lectura y lo primero que se viene a mirar en un libro
              antiguo. El desglose de quién puso qué va más abajo. */}
          {club.status === 'finished' && club.avg_rating != null && (
            <div className="mt-5 flex flex-col items-center gap-1">
              <StarRating rating={club.avg_rating} size={22} />
              <p className="text-xs text-ink-mute">
                {club.avg_rating.toLocaleString('es')} de media entre {club.vote_count}
                {club.vote_count === 1 ? ' voto' : ' votos'}
              </p>
            </div>
          )}

          {/* Llevárselo a la estantería propia: el club decide qué se lee, pero
              lo leído es de cada uno. Sin salir de aquí, igual que desde la
              estantería de otra persona. */}
          <BotonGuardarlo key={libro.id} onGuardar={() => copiarAMiEstanteria(libro)} />
        </div>

        <div className="mt-9">
          <Apartado titulo="Sinopsis">
            <Sinopsis texto={libro.synopsis} />
          </Apartado>

          {/* Después de la sinopsis y no antes: lo primero que se viene a leer
              de un libro es de qué va. Y para quien no es admin, un libro sin
              notas del club no enseña nada aquí. */}
          <NotasDelClub club={club} esAdmin={esAdmin} onActualizar={actualizar} />

          {/* Las puntuaciones solo cuando el club ha terminado el libro: a
              medias no dicen nada, y ver las de los demás antes de acabar
              cambia lo que opinas. */}
          {club.status === 'finished' && (
            <Puntuaciones entradaId={club.id} onCambiado={onCambiado} />
          )}

          <Sesiones
            entradaId={club.id}
            sesiones={sesiones}
            totalPaginas={paginas}
            esAdmin={esAdmin}
            onCambiado={() => { cargarSesiones(); onCambiado() }}
          />

          {esAdmin && (
            <div className="mb-8 border-t border-line pt-5">
              <BotonPeligro
                etiqueta="Quitar el libro del club"
                pregunta="¿Seguro? Se pierden sus sesiones y sus puntuaciones."
                confirmar="Quitar"
                onConfirmar={borrar}
              />
            </div>
          )}
        </div>
        </div>
      </div>
    </PantallaInferior>
  )
}

// ─── Portada y lomo del club ───────────────────────────────────────────────
// Para el admin la portada se toca, como en "Editar libro" de tu estantería.
function PortadaDelClub({ libro, esAdmin, onAbrir }) {
  const portada = <Cover url={libro.cover_url} title={libro.title} priority relieve realce={false} className="sombra-portada" />
  if (!esAdmin) return portada
  return (
    <motion.button onClick={onAbrir} data-pulsa="0.97" className="block w-full" aria-label="Cambiar la portada del club">
      {portada}
    </motion.button>
  )
}

// Lo que se elige se guarda al momento, sin formulario de por medio: aquí no
// hay nada más que editar con lo que agruparlo. "" vuelve a la del libro.
function AspectoDelClub({ entrada, portada, onActualizar }) {
  const club = entrada.club
  const libro = entrada.book
  const lomo = useHoja()
  const tamano = useHoja()

  const { ancho: anchoBase, alto } = medidas(entrada)
  const ancho = usarAnchoLomo(libro.spine_url, anchoBase, alto)

  const elegir = (campo, hoja) => (url, { cerrar = true } = {}) => {
    onActualizar({ [campo]: url })
    if (cerrar) hoja.cerrar()
  }

  return (
    <>
      <div className="mt-3 flex gap-2">
        <Pastilla onClick={portada.abrir}>Portada</Pastilla>
        <Pastilla onClick={lomo.abrir}>Lomo</Pastilla>
        <Pastilla onClick={tamano.abrir}>Tamaño</Pastilla>
      </div>
      <p className="mt-2 max-w-[260px] text-[11px] leading-snug text-ink-mute">
        Lo que elijas se ve así en el club, para todos. En la estantería de cada uno el libro no cambia.
      </p>

      <SelectorPortada
        abierta={portada.abierta}
        libro={libro}
        elegida={club.own_cover_url || ''}
        onCerrar={portada.cerrar}
        onSubir={fichero => subirPortada(libro.id, fichero)}
        onElegir={elegir('cover_url', portada)}
        enClub
      />
      <SelectorLomo
        abierta={lomo.abierta}
        libro={libro}
        ancho={ancho}
        alto={alto}
        elegida={club.own_spine_url || ''}
        onCerrar={lomo.cerrar}
        onSubir={blob => subirLomo(libro.id, blob)}
        onElegir={elegir('spine_url', lomo)}
        enClub
        automatico={entrada}
      />
      <TamanoDelClub
        abierta={tamano.abierta}
        mm={entrada.book.height_mm ?? null}
        onCerrar={tamano.cerrar}
        onGuardar={mm => { onActualizar({ height_mm: mm ?? 0 }); tamano.cerrar() }}
      />
    </>
  )
}

// El alto del libro en el club, con el mismo selector que "Editar libro" en tu
// estantería. Aquí sí hay borrador y botón de guardar, a diferencia de la
// portada: "a medida" se escribe tecla a tecla, y no se va a guardar cada una.
// Sin elegir nada (null) vuelve al alto del libro; el servidor lo recibe como
// 0, que un null no se distingue de "no tocar este campo".
function TamanoDelClub({ abierta, mm, onCerrar, onGuardar }) {
  const [borrador, setBorrador] = useState(mm)
  // Cada vez que se abre, se parte de lo que hay guardado.
  const [abiertaAntes, setAbiertaAntes] = useState(abierta)
  if (abierta !== abiertaAntes) {
    setAbiertaAntes(abierta)
    if (abierta) setBorrador(mm)
  }

  return (
    <HojaInferior
      abierta={abierta}
      titulo="Tamaño en el club"
      onCerrar={onCerrar}
      pie={
        <motion.button
          onClick={() => onGuardar(borrador)}
          data-pulsa="0.98"
          className="h-12 flex-1 rounded-xl2 bg-accent text-[15px] font-semibold text-on-accent"
        >
          Guardar
        </motion.button>
      }
    >
      <div className="pb-2">
        <TamanoLibro mm={borrador} onElegir={setBorrador} />
      </div>
    </HojaInferior>
  )
}

// ─── El estado en el ciclo del club ────────────────────────────────────────
// Propuesto → lectura actual → leído. Solo puede haber una lectura actual: al
// activar un libro, el que estuviera activo vuelve a propuestos, y de eso se
// encarga el servidor en la misma llamada.
function EstadoDelClub({ club, esAdmin, onCambiar }) {
  const hoja = useHoja()
  const color = COLOR_DE_ESTADO[club.status]

  if (!esAdmin) {
    return (
      <span
        data-pieza="sello"
        className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.06em]"
        style={{ borderColor: color, color }}
      >
        {CLUB_STATUS_LABEL[club.status] || club.status}
      </span>
    )
  }

  return (
    <>
      <Pastilla onClick={hoja.abrir} color={color}>
        <span className="font-semibold uppercase tracking-[0.06em]">
          {CLUB_STATUS_LABEL[club.status] || club.status}
        </span>
      </Pastilla>
      <HojaInferior abierta={hoja.abierta} titulo="Estado en el club" onCerrar={hoja.cerrar}>
        <div className="flex flex-col gap-2 pb-2">
          {CLUB_STATUS_ORDER.map(id => {
            const activo = id === club.status
            const c = COLOR_DE_ESTADO[id]
            return (
              <button
                key={id}
                onClick={() => { hoja.cerrar(); if (!activo) onCambiar(id) }}
                data-pieza="estado"
                className="rounded-xl2 border px-4 py-3 text-left text-sm font-semibold transition-colors"
                style={{
                  borderColor: c,
                  background: activo ? c : 'transparent',
                  color: activo ? 'var(--color-on-accent)' : 'var(--color-ink)',
                }}
              >
                {CLUB_STATUS_LABEL[id]}
              </button>
            )
          })}
        </div>
        <p className="pb-2 text-xs leading-relaxed text-ink-mute">
          Solo puede haber una lectura actual: al marcar esta, la que hubiera vuelve a propuestos.
          Marcarlo como leído le pone la fecha de hoy si no tenía ninguna.
        </p>
      </HojaInferior>
    </>
  )
}

// ─── Cuándo lo empezó y lo terminó el club ─────────────────────────────────
function FechasDelClub({ club, esAdmin, onActualizar }) {
  const hoja = useHoja()
  const desde = fechaCorta(club.activated_at)
  const hasta = fechaCorta(club.read_date)
  const etiqueta = desde && hasta ? `${desde} – ${hasta}` : (hasta || desde)

  // Propuesto y sin fechas todavía: no hay nada que enseñar, y una pastilla
  // vacía en un libro que nadie ha empezado solo ocupa sitio.
  if (!etiqueta && (!esAdmin || club.status === 'proposed')) return null
  if (!esAdmin) return <Chip>{etiqueta}</Chip>

  return (
    <>
      <Pastilla onClick={hoja.abrir}>{etiqueta || 'Poner fechas'}</Pastilla>
      <HojaInferior abierta={hoja.abierta} titulo="Fechas del club" onCerrar={hoja.cerrar}>
        <div className="flex flex-col gap-4 pb-2">
          <div>
            <p className="mb-1.5 text-[13px] text-ink-dim">Se empezó</p>
            <CamposFecha
              value={club.activated_at ? club.activated_at.slice(0, 10) : ''}
              onChange={v => onActualizar({ activated_at: v })}
            />
          </div>
          <div>
            <p className="mb-1.5 text-[13px] text-ink-dim">Se terminó</p>
            <CamposFecha
              value={club.read_date ? club.read_date.slice(0, 10) : ''}
              onChange={v => onActualizar({ read_date: v })}
            />
          </div>
        </div>
      </HojaInferior>
    </>
  )
}

// ─── Notas del club ────────────────────────────────────────────────────────
// Son del club entero, no de nadie: por qué se eligió, qué edición se leyó, lo
// que haya que recordar. Las escribe el admin y las lee todo el mundo — lo que
// cada uno piense para sí va en las notas de SU copia del libro, en su
// estantería.
function NotasDelClub({ club, esAdmin, onActualizar }) {
  const [texto, setTexto] = useState(club.club_notes || '')
  const [guardado, setGuardado] = useState(false)

  // Si cambian desde otro dispositivo mientras esto está abierto, se adoptan,
  // salvo que se esté escribiendo aquí algo distinto sin guardar.
  const [ultimoGuardado, setUltimoGuardado] = useState(club.club_notes || '')
  if ((club.club_notes || '') !== ultimoGuardado && texto === ultimoGuardado) {
    setUltimoGuardado(club.club_notes || '')
    setTexto(club.club_notes || '')
  }

  if (!esAdmin) {
    if (!club.club_notes) return null
    return (
      <Apartado titulo="Notas del club">
        <p data-pieza="notas" className="whitespace-pre-line text-[15px] leading-relaxed text-ink-dim">{club.club_notes}</p>
      </Apartado>
    )
  }

  // Se guarda al salir del campo, no en cada tecla, igual que las notas de la
  // ficha de tu estantería.
  function alSalir() {
    if (texto === ultimoGuardado) return
    setUltimoGuardado(texto)
    onActualizar({ club_notes: texto })
    setGuardado(true)
    setTimeout(() => setGuardado(false), 1800)
  }

  return (
    <Apartado titulo="Notas del club">
      <textarea
        value={texto}
        onChange={e => setTexto(e.target.value)}
        onBlur={alSalir}
        rows={3}
        placeholder="Por qué se eligió, qué edición, lo que haya que recordar…"
        data-pieza="notas"
        className="w-full resize-none rounded-xl2 border border-line bg-surface p-3 text-[15px] leading-relaxed outline-none transition-colors placeholder:text-ink-mute focus:border-accent-line"
      />
      {guardado && <p className="mt-1 text-xs text-read">Guardado</p>}
    </Apartado>
  )
}

function Apartado({ titulo, children }) {
  return (
    <section className="mb-8">
      <h3 data-pieza="titulillo" className="mb-2.5 text-[11px] uppercase tracking-[0.14em] text-ink-mute">{titulo}</h3>
      {children}
    </section>
  )
}
