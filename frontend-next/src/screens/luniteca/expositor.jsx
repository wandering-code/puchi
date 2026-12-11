import { memo, useLayoutEffect, useRef } from 'react'
import { BarraSobrePortada, Cover, NotaBadge, PastillaProgreso, ProgressBar, StarRating } from './piezas'
import { FORMATO_LABEL, readingDatesLabel } from './shelf'

// PRUEBA (rama prueba/estanteria-cozy), ronda 3 del estilo «Biblioteca»: las
// otras dos vistas dentro del mismo mueble que la estantería.
// - Cuadrícula → un expositor: repisas con un listón delante, y las portadas
//   de frente, apoyadas en él.
// - Lista → un fichero de biblioteca: cada libro, una ficha de cartulina con
//   sus renglones. El tablón con la placa y el tirador de cada sección ya
//   hace de frente del cajón.
// Si no convence, se borra este archivo y su rama en Coleccion (Luniteca.jsx),
// y los bloques .expositor y .ficha de index.css.

// ── El expositor ─────────────────────────────────────────────────────────
//
// Como en la estantería, nada por libro: las repisas son fondos que se
// repiten fila a fila (.expositor en index.css). Lo único que no sabe el CSS
// es cuánto mide una fila, porque el ancho de las portadas sale de las
// columnas que quepan: se mide la primera celda y se le pasa como
// --alto-fila, sin repintar nada de React.
export const Expositor = memo(function Expositor({ entries, onAbrir, fueraId = null, progreso = null }) {
  const ref = useRef(null)
  useLayoutEffect(() => {
    const el = ref.current
    const primera = el?.firstElementChild
    if (!primera) return
    const poner = () => el.style.setProperty('--alto-fila', `${primera.getBoundingClientRect().height}px`)
    poner()
    const ro = new ResizeObserver(poner)
    ro.observe(primera)
    return () => ro.disconnect()
  }, [entries[0]?.id])
  return (
    <div ref={ref} className="expositor grid grid-cols-[repeat(auto-fill,minmax(var(--portada-min),1fr))]">
      {entries.map(e => <PortadaDeFrente key={e.id} entry={e} onAbrir={onAbrir} fuera={e.id === fueraId} progreso={progreso} />)}
    </div>
  )
})

const PortadaDeFrente = memo(function PortadaDeFrente({ entry, onAbrir, fuera = false, progreso = null }) {
  return (
    <button
      onClick={() => onAbrir(entry)}
      aria-label={entry.book.title}
      className={`transition-transform duration-150 active:scale-[0.96] ${fuera ? 'invisible' : ''}`}
    >
      <div className="relative">
        <Cover url={entry.book.cover_url} title={entry.book.title} priority />
        {progreso ? (
          <>
            <BarraSobrePortada entry={entry} />
            <PastillaProgreso entry={entry} porcentaje={progreso.porcentaje} onAlternar={progreso.alternar} className="absolute right-1 top-1" />
          </>
        ) : <NotaBadge rating={entry.rating} />}
      </div>
    </button>
  )
})

// ── El fichero ───────────────────────────────────────────────────────────
export const Fichero = memo(function Fichero({ entries, onAbrir, fueraId = null, progreso = null }) {
  return (
    <div className="fichero">
      {entries.map(e => <Ficha key={e.id} entry={e} onAbrir={onAbrir} fuera={e.id === fueraId} progreso={progreso} />)}
    </div>
  )
})

// «Brandon Sanderson» → signatura «SAN» y encabezamiento «Sanderson, Brandon»,
// como en las fichas de autor de una biblioteca.
function encabezamiento(autor) {
  const nombre = (autor || '').split(/[,;&]| y /)[0].trim()
  if (!nombre) return { signatura: '—', autor: 'Sin autor' }
  const partes = nombre.split(/\s+/)
  const apellido = partes.length > 1 ? partes[partes.length - 1] : partes[0]
  const resto = partes.slice(0, -1).join(' ')
  const sig = apellido.normalize('NFD').replace(/[^\p{L}]/gu, '').slice(0, 3).toUpperCase() || '—'
  return { signatura: sig, autor: resto ? `${apellido}, ${resto}` : apellido }
}

const Ficha = memo(function Ficha({ entry, onAbrir, fuera = false, progreso = null }) {
  const { signatura, autor } = encabezamiento(entry.book.author)
  const fechas = readingDatesLabel(entry)
  const formato = FORMATO_LABEL[entry.reading_format]
  return (
    <button
      onClick={() => onAbrir(entry)}
      className={`ficha transition-transform duration-150 active:scale-[0.99] ${fuera ? 'invisible' : ''}`}
    >
      <span className="ficha-cabeza">
        <span className="ficha-signatura">{signatura}</span>
        <span className="ficha-autor">{autor}</span>
        {entry.book.year && <span className="ficha-ano">{entry.book.year}</span>}
      </span>
      <span className="ficha-cuerpo">
        <span className="min-w-0 flex-1">
          <span className="ficha-titulo">{entry.book.title}</span>
          {progreso
            ? <ProgressBar entry={entry} className="mt-1.5 max-w-[200px]" />
            : (fechas || formato) && (
              <span className="ficha-nota">{[fechas, formato].filter(Boolean).join(' · ')}</span>
            )}
          {entry.rating > 0 && <StarRating rating={entry.rating} size={10} className="ficha-estrellas" />}
        </span>
        <span className="ficha-foto">
          <Cover url={entry.book.cover_url} priority realce={false} />
        </span>
      </span>
      {progreso && (
        <PastillaProgreso entry={entry} porcentaje={progreso.porcentaje} onAlternar={progreso.alternar} className="absolute bottom-2 right-14" />
      )}
    </button>
  )
})
