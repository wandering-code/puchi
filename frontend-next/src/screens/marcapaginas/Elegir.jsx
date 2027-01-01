import { useEffect, useRef, useState } from 'react'
import { IconCheck } from '../../ui/icons'
import HojaInferior, { useHoja } from '../luniteca/HojaInferior'
import { MARCAPAGINAS, marcaDe } from './catalogo'
import { usarMiMarcapaginas } from './datos'
import { elPintor, traer } from './pintor'

// Elegir marcapáginas, en Ajustes. El catálogo está en catalogo.js.
export default function FilaMarcapaginas({ Fila }) {
  const [elegido, elegir] = usarMiMarcapaginas()
  const hoja = useHoja()
  const puesto = marcaDe(elegido)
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
                <span className="grid h-44 w-full place-items-center">{m ? <Muestra marca={m} /> : <span className="h-28 w-[74px] rounded-[4px] border-2 border-dashed border-current text-ink-mute opacity-50" />}</span>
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

// Puesto en un libro pequeño, para que se vean las dos puntas.
const MM = 1.35, LIBRO = 48
function Muestra({ marca }) {
  const lienzo = useRef(null)
  const [fallo, setFallo] = useState(false)
  const ancho = 92 * MM, alto = (44 + LIBRO + 10 + marca.abajo.alto) * MM * .9
  useEffect(() => {
    let vale = true
    traer(marca).promesa.then(m => {
      const pintor = vale && m && elPintor()
      if (!pintor) { if (vale) setFallo(true); return }
      const mm = MM * .9, nada = new DOMMatrix()
      // Un libro tan corto que se ve todo; lo que cuelga, como en uno de tapa dura.
      pintor.foto(lienzo.current, marca, { ancho, alto, x: ancho / 2, y: (44 + LIBRO / 2) * mm, lejos: 0, dpr: Math.min(3, devicePixelRatio || 1) }, { W: 70 * mm, H: LIBRO * mm, h: 20 * mm, q: 0, s: 0, b: 0, mm, alto: 235 }, .5, nada, nada)
    })
    return () => { vale = false }
  }, [marca, ancho, alto])
  return (
    <span className="relative block" style={{ width: ancho, height: alto }}>
      <i className="absolute rounded-[3px] bg-accent opacity-85" style={{ left: ancho / 2 - 35 * MM * .9, top: 44 * MM * .9, width: 70 * MM * .9, height: LIBRO * MM * .9 }} />
      {!fallo && <canvas ref={lienzo} className="absolute inset-0 h-full w-full" />}
    </span>
  )
}
