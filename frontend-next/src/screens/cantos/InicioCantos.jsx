import { Link } from 'react-router-dom'
import { IconChevron } from '../../ui/icons'
import { colorDePortada, usarPaletaDePortada } from '../luniteca/colorPortada'
import { Cover } from '../luniteca/piezas'
import { progressPct, totalPages } from '../luniteca/shelf'
import { Pila, Tira } from './Tira'

// Lo de Inicio en «Cantos»: bloques de color de lado a lado y las cifras en
// grande. Los datos son los mismos que en «Portadas» (inicio/Inicio.jsx).

export function SeguirCantos({ entries, onAbrir }) {
  const [primero, ...mas] = entries
  const color = usarPaletaDePortada(primero?.book.cover_url)?.color
  if (!primero) {
    return (
      <Link to="/luniteca" className="cartel-cantos" style={{ '--c': 'var(--color-accent)' }}>
        <strong>¿Qué lees ahora?</strong>
        <span className="cartel-dice">Elige un libro de tu estantería o añade uno con el +.</span>
      </Link>
    )
  }
  const { book } = primero, total = totalPages(primero), pct = Math.round(progressPct(primero) || 0)
  return (
    <>
      <button data-libro={primero.id} onPointerDown={() => { colorDePortada(book.cover_url, { ahora: true }) }} onClick={ev => onAbrir(primero, ev.currentTarget)} className="cartel-cantos" style={{ '--c': color || '#4a3f44' }}>
        {total > 0 && <i aria-hidden style={{ transform: `scaleX(${pct / 100})` }} />}
        <span className="cartel-arriba">
          {total > 0 && <b>{pct}<small>%</small></b>}
          <span className="cartel-tapa"><Cover url={book.cover_url} title={book.title} priority urgente enHueco /></span>
        </span>
        <strong data-largo={book.title.length > 34 || undefined}>{book.title}</strong>
        <span className="cartel-dice">{book.author}{total > 0 && <em>Página {primero.current_page || 0} de {total}</em>}</span>
      </button>
      {mas.length > 0 && <Pila entries={mas.slice(0, 3)} onAbrir={onAbrir} como="leyendo" />}
      {mas.length > 3 && <Link to="/luniteca" className="fila-suelta">Y {mas.length - 3} más empezados</Link>}
    </>
  )
}

export function QuedadaCantos({ actual, cuando, hasta, faltan }) {
  return (
    <>
    <h3 className="titulo-inicio">El club</h3>
    <Link to="/club" className="quedada-cantos">
      {cuando && <b>{cuando.getDate()}<small>{cuando.toLocaleDateString('es', { month: 'short' }).replace('.', '')}</small></b>}
      <span>
        <strong>{cuando ? `Quedada el ${cuando.toLocaleDateString('es', { weekday: 'long' })}` : 'Leyendo ahora'}</strong>
        <span>{actual.book.title}{hasta ? `, hasta la página ${hasta}` : ''}</span>
        {faltan != null && <em>{faltan > 0 ? `Te ${faltan === 1 ? 'falta 1 página' : `faltan ${faltan} páginas`}` : 'Ya has llegado'}</em>}
      </span>
    </Link>
    </>
  )
}

// El año, en una pila: cada libro leído, uno encima de otro, el último arriba.
export function AnoCantos({ ano, libros, paginas, media, datos, onAbrir }) {
  let antes = null
  return (
    <section>
      <Link to="/numeros" aria-label={`Tu ${ano}: ver todos tus números`} className="ano-cantos">
        <b>{libros.length}</b>
        <p><strong>{libros.length === 1 ? 'libro' : 'libros'} en {ano}</strong>{paginas} páginas{media && <><br />{media} de nota media</>}</p>
        <IconChevron className="mb-1 ml-auto h-6 w-6 shrink-0 -rotate-90" />
      </Link>
      {datos}
      <div className="pila-ano" data-muchos={libros.length > 18 || undefined}>
        {libros.map(e => {
          const mes = e.finished_at.slice(5, 7), nuevo = mes !== antes
          antes = mes
          return (
            <div key={e.id}>
              <small>{nuevo && new Date(`2026-${mes}-15`).toLocaleDateString('es', { month: 'short' }).replace('.', '').slice(0, 3)}</small>
              <Tira entry={e} onAbrir={onAbrir} como="fina" />
            </div>
          )
        })}
      </div>
    </section>
  )
}
