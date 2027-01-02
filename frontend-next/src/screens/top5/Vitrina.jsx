import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { IconCamara, IconPencil, IconX } from '../../ui/icons'
import { totalPages } from '../luniteca/shelf'
import { RELIEVE_LIBRO } from '../luniteca/piezas'
import { TIRAS, TIRAS_HOJAS, arrancarVitrina } from './motor'
import { ponerPapel } from './papel'
import { codigoDeBarras } from './datos'
import { usarToque } from './libros'
import { crearFisicas } from '../marcapaginas/fisicas'
import { elPintor, loQueCuelga, sitioEnElLibro, traer } from '../marcapaginas/pintor'
import '../marcapaginas/marcapaginas.css'

// La vitrina. Está montada y escondida desde antes de abrirse, que levantarla en
// el toque se notaba. Sale de la franja y avisa cuando los libros han vuelto a su
// sitio (`onFin`). El movimiento, entero, en motor.js. `motor`: para prepararla.
export default function Vitrina({ libros, cantos, abierta, pausada, sitioDe, onCerrar, onFin, onVerLibro, onEditar, directa, motor, sola = null, leer = null }) {
  const raiz = useRef(null)
  const [cual, setCual] = useState(0)
  const fin = useRef(onFin)
  fin.current = onFin
  // El color de una portada puede llegar con la vitrina ya abierta.
  const vivos = useRef(libros)
  vivos.current = libros

  const suelto = useRef(sola)
  const alBoton = () => (leer.abierto ? leer.onLeer : leer.onAbrir)(), toque = usarToque(alBoton)
  suelto.current = sola

  useLayoutEffect(() => {
    const m = arrancarVitrina({ raiz: raiz.current, leer: () => vivos.current, cantos, sitioDe, fondoDe: i => vivos.current[i].fondo, alPasar: setCual, alTerminar: () => fin.current(), sola: sola && { alTocar: () => suelto.current.alTocar(), barra: () => suelto.current.barra, ...conMarca(raiz, suelto) } })
    motor.current = m
    ponerPapel(raiz.current)
    return () => m.quitar()
    // Con otros libros es otra vitrina (la `key` de Top5).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useLayoutEffect(() => {
    if (abierta) motor.current.abrir(directa); else motor.current.cerrar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierta, motor])
  useEffect(() => { motor.current.parar(pausada) }, [pausada, motor])

  const libro = libros[cual]
  const nota = libro.entry.rating
  return createPortal(
    <div ref={raiz} role="dialog" aria-label={sola ? `${libro.entry.book.title}, en 3D` : 'Vitrina de favoritos'} inert={!abierta} className="vitrina" data-sola={sola ? '' : undefined} data-n={libros.length}>
      <div className="vit-fondo" /><div className="vit-luz" />
      <div className="vit-num" aria-hidden>{cual + 1}</div>
      <div className="vit-rueda">
        {libros.map((l, i) => [
          <div key={`s${i}`} className="vit-sombra"><i /></div>,
          <Libro key={i} libro={l} n={i + 1} cantos={cantos} sola={!!sola} />,
        ])}
      </div>
      <div className="vit-pieza"><div className="vit-pie">
        <p className="vit-puesto">Número {cual + 1}</p>
        <h2 data-largo={libro.entry.book.title.length > 30 || undefined}>{libro.entry.book.title}</h2>
        <p className="vit-autor">{[libro.entry.book.author, nota > 0 && `★ ${nota.toLocaleString('es')}`].filter(Boolean).join(' · ')}</p>
        {libro.frase && <p className="vit-frase">«{libro.frase}»</p>}
        <button data-pulsa="0.96" onClick={() => onVerLibro(libro.entry)}>Ver el libro</button>
      </div></div>
      <p className="vit-pista" aria-hidden>{leer?.error || (leer?.abierto ? 'Pasa las hojas con el dedo.' : `Gíralo, pellizca para acercarlo o toca para ${sola ? 'guardarlo' : 'soltarlo'}.`)}</p>
      {leer && (
        <div className="vit-leer" data-abierto={leer.abierto || undefined}>
          <button data-pulsa="0.96" aria-label={leer.abierto ? 'Leer aquí' : 'Abrir el libro'} onClick={alBoton} {...toque}><span>Abrir el libro</span><span>Leer aquí</span></button>
        </div>
      )}
      {onEditar && !leer?.abierto && <button className="vit-x vit-lapiz" aria-label={sola ? 'Foto de la contraportada' : 'Cambiar tu top 5'} data-pulsa="0.9" onClick={onEditar}>{sola ? <IconCamara className="h-5 w-5" /> : <IconPencil className="h-5 w-5" />}</button>}
      <button className="vit-x" aria-label={leer?.abierto ? 'Cerrar el libro' : 'Cerrar'} data-pulsa="0.9" onClick={leer?.abierto ? leer.onCerrar : onCerrar}><IconX className="h-5 w-5" /></button>
    </div>,
    document.body,
  )
}

// El marcapáginas del libro suelto: el lienzo se pone al empezar a dibujarlo y se
// quita al guardar el libro.
function conMarca(raiz, suelto) {
  const cual = () => { const m = suelto.current?.marca; return m && traer(m.marca).listo && elPintor() ? m : null }
  let fisicas = null
  return {
    // `abierto`: con el libro abierto, cuánto se ha corrido y dónde queda (libreta.js).
    marca(l, donde, M, G, v, calma, abierto) {
      const m = cual()
      if (!m || !raiz.current) return
      const pintor = elPintor()
      if (pintor.lienzo.parentNode !== raiz.current) { pintor.lienzo.className = 'marca-viva'; raiz.current.append(pintor.lienzo); fisicas = null }
      const puesto = abierto?.de(sitioEnElLibro(l, m.donde)) || null
      let pose = null
      if (m.marca.fisicas) {
        const s = puesto?.sitio || sitioEnElLibro(l, m.donde), mm = l.mm, enMm = y => [(s.x + (abierto?.corre || 0)) / mm, y / mm, s.z / mm]
        fisicas ||= crearFisicas({ cuelga: loQueCuelga(m.marca, l.alto), ...m.marca.fisicas })
        pose = fisicas.mover({ G, vuelta: v.ry, tras: [v.x / mm, v.y / mm, v.z / mm], arriba: enMm(-l.H / 2), abajo: enMm(l.H / 2), calma })
      }
      pintor.enVivo(m.marca, { ancho: innerWidth, alto: innerHeight, dpr: Math.min(3, devicePixelRatio || 1), ...donde }, l, m.donde, M, G, pose, puesto)
    },
    // Lo que cuelga, que la sombra del suelo tiene que quedar por debajo.
    bajo: l => { const m = cual(); return m ? (loQueCuelga(m.marca, l.alto) + m.marca.abajo.alto) * l.mm : 0 },
    recoger() { const p = suelto.current?.marca && elPintor(); if (p && p.lienzo.parentNode === raiz.current) p.soltar() },
  }
}

// Un libro, cara a cara. El orden importa: lo de más adentro primero (el papel de
// dentro de las tapas, las hojas, el grueso de las tapas y lo de fuera).
function Libro({ libro, n, cantos, sola }) {
  const { entry, dura, color, letra } = libro, b = entry.book
  const cara = c => ({ 'data-cara': c })
  return (
    <div className="vit-libro" data-dura={dura || undefined} style={{ '--c': color, '--tinta': letra }}>
      {dura && <><div {...cara('dentro')} className="vit-guarda" /><div {...cara('dentro2')} className="vit-guarda" /></>}
      {dura
        ? Array.from({ length: TIRAS_HOJAS }, (_, i) => <div key={i} {...cara(`hojas-${i}`)} className="vit-media"><span className="vit-hojas" /></div>)
        : <div {...cara('corte')} className="vit-hojas" />}
      <div {...cara('cabeza')} className="vit-hojas" data-tumbada /><div {...cara('pies')} className="vit-hojas" data-tumbada />
      {dura && ['canto-b', 'arriba-b', 'abajo-b', 'canto-a', 'arriba-a', 'abajo-a'].map(c => <div key={c} {...cara(c)} className="vit-grueso" />)}
      {dura
        ? <>
          {['cofia', 'cofia2'].map(c => <div key={c} {...cara(c)} className="vit-cofia"><i /><div><span className="vit-hojas" data-tumbada /></div></div>)}
          {['borde', 'borde2'].map(c => <div key={c} {...cara(c)} className="vit-borde" />)}
          {Array.from({ length: TIRAS }, (_, i) => <div key={i} {...cara(`tira-${i}`)} className="vit-tira"><Lomo b={b} /></div>)}
        </>
        : <div {...cara('lomo')}><Lomo b={b} /></div>}
      {cantos && <div {...cara('tapa')}><span className="vit-tapa">{n}&ensp;{b.title}</span></div>}
      <div {...cara('detras')} className="vit-detras">
        {libro.foto ? <img src={libro.foto} alt="" draggable={false} /> : <Contraportada libro={libro} />}
        <i />
      </div>
      <div {...cara('cara')} className="vit-cara" style={b.cover_url ? { backgroundImage: `url("${b.cover_url}")` } : undefined}>
        {!b.cover_url && <b>{b.title}</b>}
        <i /><i className="vit-brillo" />
        {sola && <i className="vit-relieve" style={{ background: b.cover_url ? RELIEVE_LIBRO : undefined }} />}
      </div>
    </div>
  )
}

function Lomo({ b }) {
  return (
    <div className="vit-lomo" style={b.spine_url ? { backgroundImage: `url("${b.spine_url}")` } : undefined}>
      {!(b.spine_url && b.spine_custom) && <span className="vit-rotulo"><b data-largo={b.title.length > 24 || undefined}>{b.title}</b><small>{b.author}</small></span>}
      <i />
    </div>
  )
}

// La contraportada de los que no tienen foto, compuesta como una de verdad: el
// dibujo de la portada sigue por detrás, muy difuminado, y encima el texto, quién
// lo escribe y el código de barras de su ISBN.
function Contraportada({ libro }) {
  const { entry, arte } = libro, b = entry.book
  const codigo = codigoDeBarras(b.isbn)
  const datos = [b.genre, totalPages(entry) && `${totalPages(entry)} páginas`, b.year].filter(Boolean)
  const sinopsis = b.synopsis?.trim()
  return (
    <>
      {arte && <span className="vit-arte" style={{ backgroundImage: `url(${arte})` }} />}
      <div className="vit-texto">
        <h3>{b.title}</h3>
        {sinopsis
          ? <div className="vit-sinopsis"><p>{sinopsis.slice(0, 1200).replace(/\s*\n\s*/g, '\n')}</p></div>
          : <p className="vit-solo">{b.author}</p>}
        <div className="vit-base">
          <div>{sinopsis && <strong>{b.author}</strong>}{datos.map(d => <span key={d}>{d}</span>)}</div>
          {codigo && (
            <figure>
              <svg viewBox="0 0 95 46" preserveAspectRatio="none" shapeRendering="crispEdges"><path d={codigo.trazo} /></svg>
              <figcaption>{codigo.numero}</figcaption>
            </figure>
          )}
        </div>
      </div>
    </>
  )
}
