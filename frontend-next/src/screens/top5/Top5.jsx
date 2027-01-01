import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import './top5.css'
import { trasArranque } from '../../platform/arranque'
import { useCapa } from '../../platform/capas'
import { usarCantos } from '../../platform/diseno'
import { colorConocido, colorDePortada } from '../luniteca/colorPortada'
import { proporcionConocida, proporcionFoto } from '../luniteca/proporcionLomo'
import { oscurecer } from '../luniteca/estanteria'
import { useHoja } from '../luniteca/HojaInferior'
import { IconPencil, IconTrofeo } from '../../ui/icons'
import EditorTop from './EditorTop'
import Vitrina from './Vitrina'
import { librosDelTop, medidasReales, usarContraportadas } from './datos'

const SIN_COLOR = '#4a3f44'
const FORMA = .655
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
            : <IconTrofeo className="h-[22px] w-[22px]" />}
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

// Abre al levantar el dedo, sin esperar al clic. Safari, en el iPhone, se lo come
// si entre que se toca y se suelta aparece algo con botones, y eso es justo lo que
// hace preparar(): había que tocar dos veces. Con ratón o teclado, el clic.
let desplazado = 0
if (typeof document !== 'undefined') document.addEventListener('scroll', () => { desplazado = performance.now() }, { capture: true, passive: true })
function usarToque(abrir) {
  const dedo = useRef(null)
  return {
    onTouchStart: ev => {
      const t = ev.touches[0], ahora = performance.now()
      // Con la lista aún en marcha, el toque es para pararla.
      dedo.current = ev.touches.length > 1 || ahora - desplazado < 120 ? null : { x: t.clientX, y: t.clientY, ahora }
    },
    onTouchCancel: () => { dedo.current = null },
    onTouchEnd: ev => {
      const d = dedo.current, t = ev.changedTouches[0]
      dedo.current = null
      if (!d || !ev.cancelable || d.ahora < desplazado || Math.hypot(t.clientX - d.x, t.clientY - d.y) > 12 || performance.now() - d.ahora > 700) return
      ev.preventDefault()
      abrir()
    },
  }
}

// Todo lo que hace falta de cada uno para dibujarlo: color, forma de la portada,
// medidas, y lo de detrás. Las imágenes se traen por adelantado: al abrir tienen
// que estar.
function usarLibros(elegidos, fotos) {
  const [, repintar] = useState(0)
  const artes = useRef(new Map())
  useEffect(() => {
    let vale = true
    const listo = () => { if (vale) repintar(n => n + 1) }
    trasArranque(() => {
      for (const { entry } of elegidos) {
        const { cover_url: portada, spine_url: lomo } = entry.book, foto = fotos[entry.book.id]
        for (const url of [portada, lomo, foto]) if (url) { const img = new Image(); img.src = url; img.decode?.().catch(() => {}) }
        if (!portada) continue
        if (colorConocido(portada) === undefined) colorDePortada(portada, { ahora: true }).then(listo)
        if (!proporcionConocida(portada)) proporcionFoto(portada).then(listo)
        if (!foto && !artes.current.has(portada)) { artes.current.set(portada, null); difuminar(portada).then(a => { artes.current.set(portada, a); listo() }) }
      }
    })
    return () => { vale = false }
  }, [elegidos, fotos])
  return elegidos.map(x => {
    const { book } = x.entry
    const paleta = colorConocido(book.cover_url), color = paleta?.color || SIN_COLOR
    return {
      ...x, ...medidasReales(x.entry, x.tapa), color, fondo: oscurecer(color), letra: paleta?.luz >= 58 ? '#1b1517' : '#fff',
      forma: Math.min(.82, Math.max(.56, proporcionConocida(book.cover_url) || FORMA)),
      foto: fotos[book.id] || null, arte: artes.current.get(book.cover_url) || null,
    }
  })
}

// La portada del revés y en unos pocos píxeles, que al estirarse queda difuminada.
function difuminar(url) {
  return new Promise(res => {
    const img = new Image()
    if (new URL(url, location.href).origin !== location.origin) img.crossOrigin = 'anonymous'
    img.onerror = () => res(null)
    img.onload = () => {
      try {
        const l = document.createElement('canvas'), c = l.getContext('2d')
        l.width = 14; l.height = 21
        c.imageSmoothingQuality = 'high'
        c.translate(14, 0); c.scale(-1, 1)
        c.drawImage(img, 0, 0, 14, 21)
        res(l.toDataURL())
      } catch { res(null) }
    }
    img.src = url
  })
}
