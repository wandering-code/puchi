import { useEffect, useState } from 'react'
import { api } from '../../platform/api'
import { useAuth } from '../../platform/auth'
import { recordado } from '../../platform/memoria'
import { IconCheck } from '../../ui/icons'
import { Cover } from '../luniteca/piezas'
import HojaInferior, { useHoja } from '../luniteca/HojaInferior'
import { MARCAPAGINAS, marcaDe } from './catalogo'
import { seLeeAhora } from '../luniteca/shelf'
import { seEstaLeyendo, usarMiMarcapaginas } from './datos'
import Asoma from './Asoma'

// Elegir marcapáginas, en Ajustes. El catálogo está en catalogo.js.
export default function FilaMarcapaginas({ Fila }) {
  const [elegido, elegir] = usarMiMarcapaginas()
  const hoja = useHoja()
  const puesto = marcaDe(elegido)
  const libro = usarUnLibro(hoja.abierta)
  return (
    <>
      <Fila nombre="Marcapáginas" valor={puesto?.nombre || 'Ninguno'} onClick={hoja.abrir} />
      <HojaInferior abierta={hoja.abierta} titulo="Marcapáginas" onCerrar={hoja.cerrar}>
        <p className="pb-4 text-[15px] leading-snug text-ink-dim">Asoma en los libros que estás leyendo, por la página en la que vas. También lo ve quien entre en tu estantería.</p>
        <div role="radiogroup" aria-label="Marcapáginas" className="grid grid-cols-2 gap-3 pb-3">
          {[null, ...MARCAPAGINAS].map(m => {
            const activo = (puesto?.id || null) === (m?.id || null)
            return (
              <button key={m?.id || 'ninguno'} role="radio" aria-checked={activo} data-pulsa="0.97" onClick={() => elegir(m?.id || null)} className={`relative flex flex-col overflow-hidden rounded-[20px] border-2 bg-surface text-left transition-colors ${activo ? 'border-accent' : 'border-transparent'}`}>
                <span className="grid h-[268px] w-full place-items-center">{libro && <Muestra marca={m} entry={libro} />}</span>
                <span className="px-3.5 pb-3.5">
                  <b className="block font-semibold leading-tight">{m?.nombre || 'Ninguno'}</b>
                  <span className="mt-1 block text-sm leading-snug text-ink-dim">{m?.detalle || 'Los libros, sin nada'}</span>
                </span>
                {activo && <span className="absolute right-2.5 top-2.5 grid h-7 w-7 place-items-center rounded-full bg-accent text-on-accent"><IconCheck className="h-4 w-4" /></span>}
              </button>
            )
          })}
        </div>
      </HojaInferior>
    </>
  )
}

// Un libro de verdad con el marcapáginas puesto, el mismo que se ve en la ficha:
// el que se está leyendo o, si no hay, el primero con portada.
function usarUnLibro(hace) {
  const { player } = useAuth()
  const clave = `luniteca:${player?.id}`
  const [estanteria, setEstanteria] = useState(() => recordado(clave) ?? null)
  useEffect(() => {
    if (!hace || estanteria || !player?.id) return
    let vale = true
    api(`/shelf/personal?player_id=${player.id}`).then(l => { if (vale) setEstanteria(Array.isArray(l) ? l : []) }).catch(() => { if (vale) setEstanteria([]) })
    return () => { vale = false }
  }, [hace, estanteria, player?.id, clave])
  if (!estanteria) return null
  const con = estanteria.filter(e => e.book?.cover_url)
  return con.find(seLeeAhora) || con.find(seEstaLeyendo) || con[0] || SIN_LIBRO
}
const SIN_LIBRO = { book: { title: '' } }

// Siempre como un tapa dura, que es como están pensadas las medidas.
function Muestra({ marca, entry }) {
  return (
    <span className="relative isolate block w-[112px]">
      <Cover url={entry.book.cover_url} title={entry.book.title} priority ajustar className="shadow-[0_10px_22px_-10px_rgb(0_0_0/.5)]" />
      {marca && <Asoma marca={marca} alto={235} fuera />}
    </span>
  )
}
