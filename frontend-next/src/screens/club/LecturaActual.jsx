import { useNavigate } from 'react-router-dom'
import Avatar from '../../ui/Avatar'
import { IconChevron } from '../../ui/icons'
import { CabeceraTenida, LibroEnMesa } from '../luniteca/estanteria'
import HojaInferior, { useHoja } from '../luniteca/HojaInferior'
import { progressPct, totalPages } from '../luniteca/shelf'
import { faltanPara } from './clubShelf'
import ObjetivoDeLectura, { Releva } from './ObjetivoDeLectura'
import { usarCantos } from '../../platform/diseno'

// Lo que se viene a mirar entre quedada y quedada: qué libro toca, hasta qué
// página, para cuándo, y por dónde va cada uno. Teñida del color del libro, como
// la cabecera de la Luniteca.
//
// `lecturas`: las entradas de quienes tienen el libro en su estantería.
export default function LecturaActual({ entrada, lecturas, yo, esAdmin, onAbrir, onObjetivo, techo }) {
  const { club, book } = entrada
  const mia = lecturas.find(l => l.player?.id === yo.id)
  const sesion = club.next_session
  const cuando = sesion?.date && new Date(`${sesion.date}T12:00`).toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '')
  const hayAlgo = club.next_page || cuando || esAdmin
  return (
    <CabeceraTenida urls={[book.cover_url]} techo={techo}>
      <div className="lectura-club">
        {/* Sin avance: el club no va por una página, cada uno va por la suya. */}
        <div className="mesa" data-n="1"><LibroEnMesa entry={entrada} onAbrir={onAbrir} sinAvance /></div>
        <div className="relative min-w-0 px-5 pt-6">
          {hayAlgo && (
            <div className="flex items-end justify-between gap-4">
              <div className="min-w-0">
                <p className="text-[15px] text-white/85">{cuando ? `Quedada el ${cuando}` : 'Para la próxima quedada'}</p>
                <ObjetivoDeLectura club={club} libro={book} esAdmin={esAdmin} onObjetivo={onObjetivo} variante="cabecera" />
              </div>
              <Faltan faltan={faltanPara(entrada, mia)} />
            </div>
          )}
          <Carrera lecturas={lecturas} yo={yo} meta={club.next_page && book.num_pages ? Math.min(1, club.next_page / book.num_pages) : null} pagina={club.next_page} />
        </div>
      </div>
    </CabeceraTenida>
  )
}

function Faltan({ faltan }) {
  if (faltan == null) return null
  return (
    <Releva clave={faltan} className="shrink-0 items-end text-right text-[15px] leading-tight text-white/85">
      {faltan === 0 ? <strong className="block pb-0.5 font-semibold text-white">Ya has llegado</strong> : (
        <>
          <b className="block font-display text-[34px] font-bold leading-none tracking-[-0.03em] text-white tabular-nums">{faltan}</b>
          {faltan === 1 ? 'página te falta' : 'páginas te faltan'}
        </>
      )}
    </Releva>
  )
}

// Todos en la misma línea, cada cara donde va, y una marca en la página
// acordada. En proporción a la edición de cada uno, no en páginas. Las que caen
// casi en el mismo sitio se apilan.
const JUNTAS = 0.125   // lo que ocupa una cara, en un móvil estrecho
const FILAS = 3
function Carrera({ lecturas, yo, meta, pagina }) {
  const hoja = useHoja()
  const navegar = useNavigate()
  const cantos = usarCantos()
  const gente = lecturas
    .map(l => ({ l, x: l.status === 'read' ? 1 : (progressPct(l) || 0) / 100 }))
    .sort((a, b) => a.x - b.x)
  if (!gente.length) return null
  if (cantos) {
    return (
      <>
        <button onClick={hoja.abrir} aria-label="Por dónde va cada uno" className="carriles">
          {[...gente].reverse().map(({ l, x }) => (
            <span key={l.player.id} data-yo={l.player.id === yo.id || undefined}>
              <i style={{ transform: `scaleX(${x})` }} />
              <Avatar jugador={l.player} size={30} />
              <b>{l.player.id === yo.id ? 'Tú' : l.player.name}</b>
              <em>{l.status === 'read' ? 'Terminado' : `${Math.round(x * 100)} %`}</em>
            </span>
          ))}
          {meta != null && <u style={{ transform: `translateX(${meta * 100}%)` }}><span>{pagina}</span></u>}
        </button>
        <PorDondeVan {...{ hoja, gente, yo, navegar }} />
      </>
    )
  }
  const ultimas = []
  for (const p of gente) {
    let y = 0
    while (y < FILAS - 1 && ultimas[y] != null && p.x - ultimas[y] < JUNTAS) y++
    ultimas[y] = p.x
    p.y = y
  }
  return (
    <>
      <button onClick={hoja.abrir} aria-label="Por dónde va cada uno" className="carrera" style={{ '--filas': ultimas.length }}>
        <i />
        {meta != null && <><i style={{ transform: `scaleX(${meta})` }} /><b style={{ transform: `translateX(${meta * 100}%)` }}><span>{pagina}</span></b></>}
        {gente.map(({ l, x, y }) => (
          <span key={l.player.id} data-yo={l.player.id === yo.id || undefined} style={{ left: `${x * 100}%`, '--y': y }}><Avatar jugador={l.player} size={34} /></span>
        ))}
      </button>
      <PorDondeVan {...{ hoja, gente, yo, navegar }} />
    </>
  )
}

function PorDondeVan({ hoja, gente, yo, navegar }) {
  return (
      <HojaInferior abierta={hoja.abierta} titulo="Por dónde va cada uno" onCerrar={hoja.cerrar}>
        <div className="pb-2">
          {[...gente].reverse().map(({ l, x }) => {
            const soyYo = l.player.id === yo.id, total = totalPages(l)
            return (
              <button
                key={l.player.id}
                // Sin tocar el historial al cerrar: ya lo hace la navegación.
                onClick={() => { hoja.reemplazar(false); navegar(soyYo ? '/luniteca' : `/quien/${l.player.id}`) }}
                data-pulsa="0.98"
                className="flex w-full items-center gap-3.5 py-2.5 text-left"
              >
                <Avatar jugador={l.player} size={44} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-3">
                    <b className="truncate font-semibold">{soyYo ? 'Tú' : l.player.name}</b>
                    <span className="shrink-0 text-sm tabular-nums text-ink-dim">{l.status === 'read' ? 'Terminado' : total ? `Página ${l.current_page || 0} de ${total}` : `${Math.round(x * 100)} %`}</span>
                  </span>
                  <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-surface-2"><i className="block h-full rounded-full bg-accent" style={{ transform: `scaleX(${x})`, transformOrigin: '0 50%' }} /></span>
                </span>
                <IconChevron className="h-4 w-4 shrink-0 -rotate-90 text-ink-mute" />
              </button>
            )
          })}
        </div>
      </HojaInferior>
  )
}
