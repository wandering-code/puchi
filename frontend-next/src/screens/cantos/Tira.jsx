import { memo } from 'react'
import { colorDePortada, usarPaletaDePortada } from '../luniteca/colorPortada'
import { progressPct, totalPages } from '../luniteca/shelf'

// Un libro tumbado, visto por el canto: una franja de su color, más gruesa
// cuantas más páginas tiene y más o menos larga según el libro, como en una pila
// de verdad. Al tocarla, el libro sale de la pila, se pone de pie y se abre
// (data-tumbado, en vuelo.js).
//
// `como`: 'pila' (un listado), 'leyendo' (rellena hasta donde se va) o 'fina'.
const SIN_COLOR = '#4a3f44'

export const Tira = memo(function Tira({ entry, onAbrir, como = 'pila' }) {
  const { book } = entry
  const paleta = usarPaletaDePortada(book.cover_url)
  const paginas = totalPages(entry) || 300
  const pct = Math.round(progressPct(entry) || 0)
  const grosor = Math.min(1, paginas / 1100)
  const largo = book.title.length
  const estilo = {
    '--c': paleta?.color || SIN_COLOR,
    '--grosor': grosor.toFixed(3),
    '--corta': como === 'leyendo' ? 0 : (book.id * 7919 % 17) / 17,
  }
  const cola = como === 'leyendo' ? <>{pct}<small>%</small></>
    : como === 'fina' ? (entry.rating > 0 ? entry.rating.toLocaleString('es') : null)
      : entry.rating > 0 ? <>{entry.rating.toLocaleString('es')}<small>★</small></> : totalPages(entry) ? <>{totalPages(entry)}<small> pág.</small></> : null
  return (
    <button
      data-libro={entry.id}
      onPointerDown={() => { colorDePortada(book.cover_url, { urgente: true }) }}
      onClick={ev => onAbrir(entry, ev.currentTarget)}
      aria-label={`${book.title}${como === 'leyendo' ? `, ${pct} %` : ''}`}
      className="tira-hueco"
    >
      <span className="tira" data-tapa data-tumbado data-como={como} style={estilo} data-largo={largo > 40 ? 2 : largo > 26 ? 1 : undefined}>
        {como === 'leyendo' && <i style={{ transform: `scaleX(${pct / 100})` }} />}
        <b>{book.title}</b>
        {cola && <em>{cola}</em>}
      </span>
    </button>
  )
})

export function Pila({ entries, onAbrir, como }) {
  return <div className="pila">{entries.map(e => <Tira key={e.id} entry={e} onAbrir={onAbrir} como={como} />)}</div>
}

// La cabecera de una estantería: lo que se está leyendo, de lado a lado.
export function CabeceraCantos({ entries, onAbrir, vacia, children }) {
  return (
    <section data-cabecera className="cabecera-cantos">
      {children}
      {entries.length > 0
        ? <div data-n={Math.min(entries.length, 4)}><Pila entries={entries} onAbrir={onAbrir} como="leyendo" /></div>
        : vacia && <p className="pb-2 text-[17px] text-ink-dim">{vacia}</p>}
    </section>
  )
}
