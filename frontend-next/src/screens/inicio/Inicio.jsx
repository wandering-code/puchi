import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import Adorno from '../../eventos/Adorno'
import { api } from '../../platform/api'
import { useAuth } from '../../platform/auth'
import { useLiveUpdates } from '../../platform/live'
import { loMismo, recordado, recordar } from '../../platform/memoria'
import { CON_AUDIOLIBROS } from '../../platform/variante'
import { IconChevron, IconInfo } from '../../ui/icons'
import { FichaDeSuceso, Suceso, sinRepetidos, usarFichaDeSuceso } from '../actividad/sucesos'
import { comoEntrada, diaDeSesion, faltanPara } from '../club/clubShelf'
import { colorConocido, colorDePortada } from '../luniteca/colorPortada'
import { FichaMia, usarMiEstanteria } from '../luniteca/miEstanteria'
import { Cover } from '../luniteca/piezas'
import { progressPct, totalPages } from '../luniteca/shelf'
import Techo from '../Techo'
import { comparar, curiosidades, esp, laDeHoy, resumen, ritmo } from '../numeros/calculos'
import { usarCantos } from '../../platform/diseno'
import { AnoCantos, QuedadaCantos, SeguirCantos } from '../cantos/InicioCantos'

// Inicio: lo tuyo de un vistazo (qué lees y cómo va tu año), la quedada del
// club si eres del club, y lo último que han hecho los demás. La guía de la app,
// que antes era esta pantalla, está al final y tiene su propia ruta.
export default function Inicio() {
  const { player } = useAuth()
  const mia = usarMiEstanteria()
  const { shelf, abrirLibro } = mia
  const cantos = usarCantos()
  const Leyendo = cantos ? SeguirCantos : Seguir
  const leyendo = useMemo(() => (shelf || [])
    .filter(e => e.status === 'reading' || e.status === 'rereading')
    .sort((a, b) => (b.started_at || '').localeCompare(a.started_at || '')), [shelf])

  return (
    <div className="pb-6">
      <Techo titulo={`Hola, ${player?.name}`} />
      {shelf === null ? <Cargando /> : (
        <div className="inicio-columnas">
          <div>
            <div data-lista-libros><Leyendo entries={leyendo} onAbrir={abrirLibro} /></div>
            {player?.club_member && <Quedada shelf={shelf} />}
          </div>
          <div><TuAno shelf={shelf} leyendo={leyendo[0]} onAbrir={abrirLibro} /></div>
          <LoUltimo yo={player} />
        </div>
      )}
      {/* La tarjeta del evento de temporada, si lo hay (src/eventos). */}
      <div className="mt-8 empty:hidden"><Adorno sitio="inicio" /></div>
      <Link to="/guia" className="fila-suelta"><IconInfo className="h-5 w-5 text-accent" />Guía de Puchi</Link>
      <FichaMia mia={mia} />
    </div>
  )
}

function Cargando() {
  return (
    <div aria-hidden className="space-y-8 pt-2">
      <div className="h-[230px] animate-pulse rounded-[28px] bg-surface-2" />
      <div className="h-[260px] animate-pulse rounded-[28px] bg-surface-2" />
    </div>
  )
}

function usarColor(url) {
  const [, repintar] = useState(0)
  useEffect(() => {
    let vigente = true
    if (url) colorDePortada(url, { urgente: true }).then(() => { if (vigente) repintar(n => n + 1) })
    return () => { vigente = false }
  }, [url])
  return (url && colorConocido(url)?.color) || '#4a3f44'
}

// ─── Lo que estás leyendo ──────────────────────────────────────────────────
function Seguir({ entries, onAbrir }) {
  const [primero, ...mas] = entries
  const color = usarColor(primero?.book.cover_url)
  if (!primero) {
    return (
      <Link to="/luniteca" className="seguir !block" style={{ '--c': 'var(--color-accent)' }}>
        <span className="seguir-dice"><b>¿Qué lees ahora?</b><small>Elige un libro de tu estantería o añade uno con el +.</small></span>
      </Link>
    )
  }
  const total = totalPages(primero), pct = Math.round(progressPct(primero) || 0)
  return (
    <>
      <button data-libro={primero.id} data-pulsa="0.98" onClick={ev => onAbrir(primero, ev.currentTarget)} className="seguir" style={{ '--c': color }}>
        <Cover url={primero.book.cover_url} title={primero.book.title} priority urgente enHueco />
        <span className="seguir-dice">
          <b>{primero.book.title}</b>
          <small>{primero.book.author}</small>
          {total > 0 && (
            <>
              <span className="seguir-avance"><i style={{ transform: `scaleX(${pct / 100})` }} /></span>
              <em>Página {primero.current_page || 0} de {total}</em>
            </>
          )}
        </span>
      </button>
      {mas.length > 0 && (
        <div className="otros-leyendo">
          {mas.slice(0, 2).map(e => (
            <button key={e.id} data-libro={e.id} data-pulsa="0.97" onClick={ev => onAbrir(e, ev.currentTarget)}>
              <span className="w-10 shrink-0"><Cover url={e.book.cover_url} title={e.book.title} enHueco className="!rounded-[5px]" /></span>
              <span className="min-w-0"><b>{e.book.title}</b>{totalPages(e) > 0 && <small>{Math.round(progressPct(e) || 0)} %</small>}</span>
            </button>
          ))}
        </div>
      )}
      {mas.length > 2 && <Link to="/luniteca" className="fila-suelta">Y {mas.length - 2} más empezados</Link>}
    </>
  )
}

// ─── El club ───────────────────────────────────────────────────────────────
function Quedada({ shelf }) {
  const cantos = usarCantos()
  const [club, ponerClub] = useState(() => recordado('club') ?? null)
  const cargar = useCallback(() => {
    api('/shelf/club').then(datos => {
      const lista = (Array.isArray(datos) ? datos : []).map(comoEntrada)
      recordar('club', lista, { enDisco: true })
      ponerClub(previa => (loMismo(previa, lista) ? previa : lista))
    }).catch(() => {})
  }, [])
  useEffect(cargar, [cargar])
  useLiveUpdates(['club', 'books', 'sessions'], cargar)

  const actual = club?.find(e => e.status === 'reading')
  if (!actual) return null
  const { next_page: hasta, next_session: sesion } = actual.club
  const cuando = sesion?.date ? new Date(`${sesion.date}T12:00`) : null
  const tuyo = shelf.find(e => e.book.id === actual.book.id)
  const faltan = faltanPara(actual, tuyo)
  if (cantos) return <QuedadaCantos actual={actual} cuando={cuando} hasta={hasta} faltan={faltan} />
  return (
    <>
      <h3 className="titulo-inicio">El club</h3>
      <Link to="/club" data-pulsa="0.98" className="quedada">
        {cuando
          ? <span className="quedada-dia"><b>{cuando.getDate()}</b>{cuando.toLocaleDateString('es', { month: 'short' }).replace('.', '')}</span>
          : <span className="w-[58px] shrink-0"><Cover url={actual.book.cover_url} title={actual.book.title} enHueco className="!rounded-[7px]" /></span>}
        <span className="min-w-0 flex-1">
          <b className="block font-semibold">{cuando ? `Quedada: ${diaDeSesion(sesion.date)}` : 'Leyendo ahora'}</b>
          <span className="mt-0.5 block text-[15px] leading-snug text-ink-dim">{actual.book.title}{hasta ? `, hasta la página ${hasta}` : ''}</span>
          {faltan != null && <span className="mt-1 block text-[15px] font-semibold text-accent">{faltan > 0 ? `Te ${faltan === 1 ? 'falta 1 página' : `faltan ${faltan} páginas`}` : 'Ya has llegado'}</span>}
        </span>
        <IconChevron className="h-4 w-4 shrink-0 -rotate-90 text-ink-mute" />
      </Link>
    </>
  )
}

// ─── Tu año ────────────────────────────────────────────────────────────────
const MESES = [...'EFMAMJJASOND']
const NOMBRES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

function TuAno({ shelf, leyendo, onAbrir }) {
  const cantos = usarCantos()
  const { ano, libros } = useMemo(() => {
    const leidos = shelf.filter(e => e.status === 'read' && e.finished_at)
    const de = a => leidos.filter(e => e.finished_at.startsWith(String(a)))
    const este = new Date().getFullYear()
    // En enero, hasta que se termina el primero, se sigue viendo el año pasado.
    const a = de(este).length || !de(este - 1).length ? este : este - 1
    return { ano: a, libros: de(a).sort((x, y) => y.finished_at.localeCompare(x.finished_at)) }
  }, [shelf])
  const { media, ...r } = resumen(libros), paginas = esp(r.paginas)
  const datos = useMemo(() => ({ frente: comparar(shelf, ano), va: ritmo(shelf, leyendo), hoy: laDeHoy(curiosidades(shelf, ano)) }), [shelf, ano, leyendo])
  if (cantos) return <AnoCantos {...{ ano, libros, paginas, media, onAbrir }} datos={<DatosDelAno {...datos} />} />
  const meses = MESES.map((_, i) => libros.filter(e => Number(e.finished_at.slice(5, 7)) === i + 1))
  const masAlto = Math.max(...meses.map(m => m.length))
  // Hasta cuatro caben enteros; a partir de ahí se pisan para no crecer más.
  const pisa = masAlto <= 4 ? '3px' : `${Math.round((4 / masAlto - 1) * 150)}%`
  return (
    <>
      <h3 className="titulo-inicio">Tu {ano}</h3>
      <section className="ano-tuyo">
        {/* Todo el recuadro lleva a «Tus números», menos las portadas. */}
        <Link to="/numeros" aria-label="Ver todos tus números" className="ano-enlace" />
        <div className="ano-cifras">
          <p><b>{libros.length}</b>{libros.length === 1 ? 'libro' : 'libros'}</p>
          <p><b>{paginas}</b>páginas</p>
          <p><b>{media || '–'}</b>nota media</p>
        </div>
        {libros.length > 0 && (
          <div className="ano-meses" style={{ '--pisa': pisa }}>
            {meses.map((m, i) => (
              <span key={i}>
                {m.map(e => (
                  <button key={e.id} data-libro={e.id} onClick={ev => onAbrir(e, ev.currentTarget)} aria-label={`${e.book.title}, leído en ${NOMBRES[i]}`}>
                    <Cover url={e.book.cover_url} priority realce={false} enHueco className="!rounded-[3px]" />
                  </button>
                ))}
                <small>{MESES[i]}</small>
              </span>
            ))}
          </div>
        )}
        <DatosDelAno {...datos} />
        <p className="ano-mas">Todos tus números<IconChevron className="h-4 w-4 -rotate-90" /></p>
      </section>
    </>
  )
}

function DatosDelAno({ frente, va, hoy }) {
  if (!frente && !va && !hoy) return null
  return (
    <ul className="ano-datos">
      {frente && <li><b>{frente}</b></li>}
      {va && <li><b>{va.dice}</b>{va.fin && <span>{va.fin}</span>}</li>}
      {hoy && <li><span>{hoy}</span></li>}
    </ul>
  )
}

// ─── Los demás ─────────────────────────────────────────────────────────────
const CUANTOS = 6

function LoUltimo({ yo }) {
  const clave = 'inicio:ultimo'
  const [items, ponerItems] = useState(() => recordado(clave) ?? null)
  const cargar = useCallback(() => {
    // De más: lo tuyo no sale, que ya lo tienes arriba.
    api(`/activity/feed?limit=40${CON_AUDIOLIBROS ? '&con_escucha=true' : ''}`).then(datos => {
      const lista = sinRepetidos(datos.items).filter(x => x.player?.id !== yo.id && x.book).slice(0, CUANTOS)
      recordar(clave, lista, { enDisco: true })
      ponerItems(previos => (loMismo(previos, lista) ? previos : lista))
    }).catch(() => ponerItems(previos => previos || []))
  }, [yo.id])
  useEffect(cargar, [cargar])
  useLiveUpdates(['shelf', 'players'], cargar)
  const suceso = usarFichaDeSuceso()
  return (
    <section>
      <h3 className="titulo-inicio">Lo último de los demás</h3>
      {items === null && <div aria-hidden className="h-[400px]" />}
      {items?.length === 0 && <p className="text-[15px] text-ink-dim">Cuando alguien empiece o termine un libro, saldrá aquí.</p>}
      {items?.map(x => (
        <div key={x.id} className={`suceso ${suceso.abriendo === x.id ? 'opacity-60' : ''}`}><Suceso item={x} onAbrir={() => suceso.abrirElLibro(x, false)} /></div>
      ))}
      <Link to="/actividad" className="fila-suelta">Ver la comunidad</Link>
      <FichaDeSuceso suceso={suceso} />
    </section>
  )
}
