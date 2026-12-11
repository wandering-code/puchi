import { memo, useLayoutEffect, useMemo, useRef } from 'react'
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

// ── Recortadas a mano (PRUEBA dentro de la prueba) ───────────────────────
// Cada ficha con su propio borde irregular, como cortada a mano: un
// clip-path con un polígono que sale del id del libro (siempre el mismo para
// la misma ficha, distinto de una a otra). Dos maneras de cortar: a tijera,
// tramos largos y algo torcidos, o rasgada, muchos dientes pequeños. Y cada
// ficha con su aspereza, alguna muesca suelta, las esquinas a su aire y una
// inclinación de nada. Pintar un polígono por ficha es barato: no hay
// filtros ni sombras difuminadas.
function azar(semilla) {
  let a = (semilla * 2654435761) >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const num = x => Math.round(x * 100) / 100

function recorte(semilla) {
  const r = azar(semilla)
  const entre = (a, b) => a + r() * (b - a)
  const rasgada = r() < 0.5
  const aspereza = rasgada ? entre(0.9, 2.4) : entre(0.3, 1.1)
  // Lo hondo que entra el corte en cada punto: un poco al azar, alguna
  // muesca de vez en cuando, y a tijera una deriva que tuerce el tramo.
  let deriva = 0
  const hondo = () => {
    if (!rasgada) deriva = Math.max(0, Math.min(3.2, deriva + entre(-0.9, 0.9)))
    const muesca = r() < (rasgada ? 0.06 : 0.03) ? entre(1.5, 3.5) : 0
    return num(0.4 + deriva + r() * aspereza + muesca)
  }
  // Cuántos puntos por lado: rasgada, muchos; a tijera, pocos.
  const largos = rasgada ? Math.round(entre(26, 44)) : Math.round(entre(5, 11))
  const cortos = rasgada ? Math.round(entre(6, 11)) : Math.round(entre(2, 4))
  const reparto = n => {
    // Puntos repartidos a trozos desiguales, no a intervalos fijos.
    const pasos = Array.from({ length: n }, () => entre(0.5, 1.5))
    const total = pasos.reduce((a, b) => a + b, 0)
    let acc = 0
    return pasos.slice(0, -1).map(p => (acc += p) / total * 100)
  }
  const esquina = () => num(entre(0.3, rasgada ? 3 : 2.2))
  const pts = []
  // Arriba, de izquierda a derecha
  pts.push(`${esquina()}px ${esquina()}px`)
  for (const x of reparto(largos)) pts.push(`${num(x)}% ${hondo()}px`)
  deriva = 0
  pts.push(`calc(100% - ${esquina()}px) ${esquina()}px`)
  // Derecha, de arriba abajo
  for (const y of reparto(cortos)) pts.push(`calc(100% - ${hondo()}px) ${num(y)}%`)
  deriva = 0
  pts.push(`calc(100% - ${esquina()}px) calc(100% - ${esquina()}px)`)
  // Abajo, de derecha a izquierda
  for (const x of reparto(largos)) pts.push(`${num(100 - x)}% calc(100% - ${hondo()}px)`)
  deriva = 0
  pts.push(`${esquina()}px calc(100% - ${esquina()}px)`)
  // Izquierda, de abajo arriba
  for (const y of reparto(cortos)) pts.push(`${hondo()}px ${num(100 - y)}%`)
  return {
    clip: `polygon(${pts.join(', ')})`,
    giro: `${num(entre(-0.55, 0.55))}deg`,
    lado: `${num(entre(-2.5, 2.5))}px`,
  }
}

const Ficha = memo(function Ficha({ entry, onAbrir, fuera = false, progreso = null }) {
  const { signatura, autor } = encabezamiento(entry.book.author)
  const fechas = readingDatesLabel(entry)
  const formato = FORMATO_LABEL[entry.reading_format]
  const corte = useMemo(() => recorte(entry.id), [entry.id])
  return (
    <div
      className={`ficha-sitio ${fuera ? 'invisible' : ''}`}
      style={{ '--recorte': corte.clip, rotate: corte.giro, translate: `${corte.lado} 0` }}
    >
    <button
      onClick={() => onAbrir(entry)}
      className="ficha transition-transform duration-150 active:scale-[0.99]"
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
    </div>
  )
})
