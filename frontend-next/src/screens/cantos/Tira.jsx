import { memo, useEffect } from 'react'
import { trasArranque } from '../../platform/arranque'
import { colorDePortada, usarPaletaDePortada } from '../luniteca/colorPortada'
import { progressPct, ritmoDe, totalPages } from '../luniteca/shelf'

// Un libro tumbado, visto por el canto: una franja de su color, más gruesa
// cuantas más páginas tiene y más o menos larga según el libro, como en una pila
// de verdad. Al tocarla, el libro sale de la pila, se pone de pie y se abre
// (data-tumbado, en vuelo.js).
//
// `conRitmo`: cómo va, al lado del título, donde hay ancho (el único que se lee).
// `como`: 'pila' (un listado), 'leyendo' (rellena hasta donde se va) o 'fina'.
const SIN_COLOR = '#4a3f44'

export const Tira = memo(function Tira({ entry, onAbrir, como = 'pila', conRitmo = false }) {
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
      onPointerDown={() => { traerPortada(book.cover_url, true); colorDePortada(book.cover_url, { ahora: true }) }}
      onClick={ev => onAbrir(entry, ev.currentTarget)}
      aria-label={`${book.title}${como === 'leyendo' ? `, ${pct} %` : ''}`}
      className="tira-hueco"
    >
      <span className="tira" data-tapa data-tumbado data-como={como} style={estilo} data-largo={largo > 40 ? 2 : largo > 26 ? 1 : undefined}>
        {como === 'leyendo' && <i style={{ transform: `scaleX(${pct / 100})` }} />}
        <b>{book.title}</b>
        {conRitmo && <span className="tira-ritmo">{ritmoDe(entry).map(c => <span key={c.que}><strong>{c.n}</strong>{c.dice}</span>)}</span>}
        {cola && <em>{cola}</em>}
      </span>
    </button>
  )
})

// Las portadas no se ven en una pila, pero hacen falta en cuanto se toca una
// franja: se van cargando por detrás, de tres en tres, y se quedan a mano.
const portadas = new Map(), cola = []
let cargando = 0
function seguir() {
  while (cargando < 3 && cola.length) {
    const url = cola.shift(), img = new Image()
    portadas.set(url, img)
    cargando++
    img.onload = img.onerror = () => { cargando--; seguir() }
    img.src = url
  }
}
function traerPortada(url, ya = false) {
  if (!url || portadas.has(url)) return
  if (cola.includes(url)) { if (!ya) return; cola.splice(cola.indexOf(url), 1) }
  if (ya) cola.unshift(url)
  else cola.push(url)
  seguir()
}

export function Pila({ entries, onAbrir, como, conRitmo }) {
  useEffect(() => { trasArranque(() => entries.forEach(e => traerPortada(e.book.cover_url))) }, [entries])
  return <div className="pila">{entries.map(e => <Tira key={e.id} entry={e} onAbrir={onAbrir} como={como} conRitmo={conRitmo} />)}</div>
}

// La cabecera de una estantería: lo que se está leyendo, de lado a lado.
export function CabeceraCantos({ entries, onAbrir, vacia, children }) {
  return (
    <section data-cabecera className="cabecera-cantos">
      {children}
      {entries.length > 0
        ? <div data-n={Math.min(entries.length, 4)}><Pila entries={entries} onAbrir={onAbrir} como="leyendo" conRitmo={entries.length === 1} /></div>
        : vacia && <p className="pb-2 text-[17px] text-ink-dim">{vacia}</p>}
    </section>
  )
}
