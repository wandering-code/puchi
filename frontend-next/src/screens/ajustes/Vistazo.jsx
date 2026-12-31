import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../../platform/auth'
import { api } from '../../platform/api'
import { recordado, recordar } from '../../platform/memoria'
import { usarPreferencia } from '../../platform/preferencias'
import { CabeceraLeyendo, Mandos, SeccionesDeEstanteria } from '../luniteca/estanteria'
import { usarOrdenDeSecciones } from '../luniteca/secciones'
import { generosDeAutores } from '../luniteca/shelf'

// La vista previa de Ajustes: un trozo de TU Luniteca, con tus libros, pintado
// con las mismas piezas que la de verdad (cabecera, barra, secciones, lomos o
// portadas), así que lo que se ve aquí es exactamente lo que se verá allí.
// Cambia en cuanto se toca una opción: todas son preferencias de la cuenta o
// variables de :root que ya lee la app entera.
//
// Va a escala y sin poder tocarse (inert): se pinta a un ancho de pantalla
// más grande y se encoge, para que quepan la cabecera y una sección y media
// en el hueco. Fija arriba mientras se recorren las opciones de debajo.
const ESCALA = 0.52
const ALTO = 310
const nada = () => {}

export default function Vistazo() {
  const { player } = useAuth()
  const clave = `luniteca:${player.id}`
  const [shelf, setShelf] = useState(() => recordado(clave) ?? null)
  useEffect(() => {
    if (shelf) return
    let vivo = true
    api(`/shelf/personal?player_id=${player.id}`)
      .then(d => { if (!vivo) return; const l = Array.isArray(d) ? d : []; recordar(clave, l); setShelf(l) })
      .catch(() => { if (vivo) setShelf([]) })
    return () => { vivo = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const caja = useRef(null)
  const [ancho, setAncho] = useState(0)
  useLayoutEffect(() => {
    const el = caja.current
    if (!el) return
    const medir = () => setAncho(el.clientWidth)
    medir()
    const ro = new ResizeObserver(medir)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  return (
    <div className="sticky top-0 z-20 -mx-5 bg-bg px-5 pb-3 pt-[calc(env(safe-area-inset-top,0px)+var(--aire-techo,0px)+8px)]">
      <div ref={caja} className="relative overflow-hidden rounded-xl3 border border-line bg-bg sombra-pastilla" style={{ height: ALTO }}>
        {ancho > 0 && shelf && (
          <div
            inert
            aria-hidden
            className="pointer-events-none absolute left-0 top-0 origin-top-left px-5"
            style={{ width: ancho / ESCALA, transform: `scale(${ESCALA})` }}
          >
            <MiniLuniteca shelf={shelf} />
          </div>
        )}
        {/* Que se lea como lo que es: una muestra, no la pantalla de verdad. */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-bg to-transparent" />
        <span className="pointer-events-none absolute bottom-2.5 right-3 rounded-full border border-line bg-surface px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-ink-mute">
          Vista previa
        </span>
      </div>
    </div>
  )
}

function MiniLuniteca({ shelf }) {
  const [vista] = usarPreferencia('vista', 'grid')
  const generos = useMemo(() => generosDeAutores(shelf), [shelf])
  const [secciones] = usarOrdenDeSecciones()
  // Una muestra de cada sección, en el orden y con las que se vean.
  const { leyendo, grupos } = useMemo(() => {
    const de = (...estados) => shelf.filter(e => estados.includes(e.status))
    const leidos = de('read').sort((a, b) => String(b.finished_at || '').localeCompare(String(a.finished_at || '')))
    const ano = leidos[0]?.finished_at?.slice(0, 4) || 'sin-fecha'
    return {
      leyendo: de('reading', 'rereading').slice(0, 4),
      grupos: {
        want: de('want_to_read').slice(0, 9),
        dropped: de('dropped').slice(0, 6),
        readYearGroups: leidos.length ? [{ year: ano, items: leidos.filter(e => (e.finished_at?.slice(0, 4) || 'sin-fecha') === ano).slice(0, 9) }] : [],
      },
    }
  }, [shelf])
  const titulo = <p className="pb-2 pt-4 font-display text-[1.625rem] font-bold tracking-[-0.02em]">Luniteca</p>

  return (
    <div>
      {secciones.ocultas.includes('reading') ? titulo : <CabeceraLeyendo muestra entries={leyendo} onAbrir={nada}>{titulo}</CabeceraLeyendo>}
      <Mandos vista={vista} onVista={nada} query="" onQuery={nada} onAbrirHoja={nada} filtrado={false} />
      <SeccionesDeEstanteria grupos={grupos} orden={secciones.visibles.filter(id => id !== 'reading')} vista={vista} onAbrir={nada} generosDeAutor={generos} />
    </div>
  )
}
