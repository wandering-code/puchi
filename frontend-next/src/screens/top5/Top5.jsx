import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import './top5.css'
import { trasArranque } from '../../platform/arranque'
import { useCapa } from '../../platform/capas'
import { usarCantos } from '../../platform/diseno'
import { useHoja } from '../luniteca/HojaInferior'
import { IconPencil } from '../../ui/icons'
import EditorTop from './EditorTop'
import Vitrina from './Vitrina'
import { librosDelTop, usarContraportadas } from './datos'
import { usarLibros, usarToque } from './libros'

// Cuánto ocupa cada uno en la franja: en «Portadas», el ancho de la tapa; en
// «Cantos», el largo de la tira.
const ANCHOS = [23.5, 19.5, 18, 16.5, 15]

// El top 5 de una persona, entre lo que está leyendo y su estantería: una franja
// pequeña que, al tocarla, se abre en una vitrina con los libros en 3D. Sin top,
// los demás no ven nada y su dueño, cómo elegirlo.
export default function Top5({ idQuien, top, shelf, tuyo = false, onCambiar, onVerLibro, tapado = false, comoBoton = false }) {
  const cantos = usarCantos()
  const elegidos = useMemo(() => librosDelTop(top, shelf), [top, shelf])
  const fotos = usarContraportadas(idQuien)
  const libros = usarLibros(elegidos, fotos)
  const vitrina = useCapa(false)
  const motor = useRef(null)
  // Fuera de la franja: desde que se abre hasta que los libros han vuelto.
  const [fuera, setFuera] = useState(false)
  if (vitrina.abierta && !fuera) setFuera(true)
  // La vitrina se levanta un rato después de llegar, cuando no estorba.
  const [levantada, setLevantada] = useState(false)
  useEffect(() => {
    let reloj = 0
    trasArranque(() => { reloj = setTimeout(() => (window.requestIdleCallback || setTimeout)(() => setLevantada(true)), 900) })
    return () => clearTimeout(reloj)
  }, [])
  const editor = useHoja()
  // Si se cambian los libros con la vitrina abierta, la nueva ya sale abierta.
  const clave = libros.map(l => `${l.libro}${l.dura ? 'd' : ''}`).join()
  const vista = useRef(null)
  useEffect(() => { vista.current = vitrina.abierta ? clave : null })
  const sinLibros = vitrina.abierta && !!shelf && !elegidos.length
  useEffect(() => { if (sinLibros) { vitrina.cerrar(); setFuera(false) } }, [sinLibros, vitrina])
  const fila = useRef(null)
  const sitioDe = useCallback(i => { const e = fila.current?.children[i]; return e?.querySelector('.top5-libro') || e || (fila.current?.matches('[data-uno]') ? fila.current.firstElementChild : null) }, [])

  const abre = {
    onPointerDown: () => motor.current?.preparar(), onClick: () => vitrina.abrir(), ...usarToque(() => vitrina.abrir()),
    'aria-label': `Abrir la vitrina: ${elegidos.map(x => x.entry.book.title).join(', ')}`,
  }
  const abierta = (levantada || fuera) && elegidos.length > 0 && (
    <Vitrina
      key={clave} motor={motor} directa={vista.current != null && vista.current !== clave}
      libros={libros} cantos={cantos} abierta={vitrina.abierta} pausada={tapado || !!editor.abierta} sitioDe={sitioDe}
      onCerrar={() => vitrina.cerrar()} onFin={() => flushSync(() => setFuera(false))} onVerLibro={onVerLibro} onEditar={tuyo ? editor.abrir : null}
    />
  )
  const edicion = tuyo && shelf && <EditorTop abierta={editor.abierta} onCerrar={editor.cerrar} top={top} shelf={shelf} onCambiar={onCambiar} />

  // En tu estantería: el primero en pequeño («Portadas») o la pila («Cantos»). De
  // ahí salen los libros y ahí vuelven.
  if (comoBoton) {
    return (
      <>
        <button className="top5-boton" data-pulsa="0.9" data-fuera={fuera || undefined} {...(elegidos.length ? abre : { onClick: editor.abrir, 'aria-label': 'Elegir tu top 5' })} disabled={!shelf}>
          {elegidos.length > 0
            ? (
              <span ref={fila} className="top5-mini" data-uno={!cantos || undefined}>
                {(cantos ? libros : libros.slice(0, 1)).map((l, i) => (
                  <i key={l.libro} style={{ '--c': l.color, ...(cantos ? { width: `${100 - i * 9}%` } : { aspectRatio: l.forma, backgroundImage: l.entry.book.cover_url ? `url("${l.entry.book.cover_url}")` : undefined }) }} />
                ))}
              </span>
            )
            : <SinElegir />}
        </button>
        {abierta}
        {edicion}
      </>
    )
  }
  if (!shelf || (!elegidos.length && !tuyo)) return null
  if (!elegidos.length) {
    return (
      <>
        <button className="top5 top5-vacio" data-pulsa="0.98" onClick={editor.abrir}>
          <span><b>Tu top 5</b><small>Elige tus favoritos y saldrán aquí, en tu perfil.</small></span>
          <i>Elegir</i>
        </button>
        {edicion}
      </>
    )
  }
  return (
    <section className="top5" data-fuera={fuera || undefined}>
      <header>
        <h3>{tuyo ? 'Tu top 5' : 'Su top 5'}</h3>
        {tuyo && <button onClick={editor.abrir} aria-label="Cambiar tu top 5" data-pulsa="0.9"><IconPencil className="h-[18px] w-[18px]" /></button>}
      </header>
      <button
        className="top5-abre" {...abre}
      >
        <span className="top5-fila" ref={fila}>
          {libros.map((l, i) => (cantos
            ? <span key={l.libro} className="top5-tira" style={{ '--c': l.color, width: `${100 - i * 7}%` }}>{i + 1}&ensp;{l.entry.book.title}</span>
            : (
              <span key={l.libro} className="top5-hueco" style={{ '--c': l.color, '--w': ANCHOS[i] }}>
                <span className="top5-libro" style={{ aspectRatio: l.forma }}>
                  <i style={l.entry.book.cover_url ? { backgroundImage: `url("${l.entry.book.cover_url}")` } : undefined} />
                  <u>{i + 1}</u>
                </span>
                <span className="top5-dice"><b>{l.entry.book.title}</b><small>{l.entry.book.author}</small></span>
              </span>
            )))}
        </span>
      </button>
      {abierta}
      {edicion}
    </section>
  )
}

// El botón sin libros: un libro con un corazón, el hueco de los favoritos.
const SinElegir = () => (
  <svg viewBox="0 0 30 30" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="h-[30px] w-[30px]">
    <path d="M7.5 3.5H22a2 2 0 0 1 2 2v19a2 2 0 0 1-2 2H7.5a1.5 1.5 0 0 1-1.5-1.5V5a1.5 1.5 0 0 1 1.5-1.5zM10 3.5v23" />
    <path d="M17 19.2c-2.6-1.7-4-3.1-4-4.9a2.1 2.1 0 0 1 4-1 2.1 2.1 0 0 1 4 1c0 1.8-1.4 3.2-4 4.9z" fill="currentColor" strokeWidth="1" />
  </svg>
)
