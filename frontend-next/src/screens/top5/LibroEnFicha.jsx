import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import './top5.css'
import { useCapa } from '../../platform/capas'
import { colorConocido } from '../luniteca/colorPortada'
import { useHoja } from '../luniteca/HojaInferior'
import { IrAlLector, usarAbierto } from './abierto'
import SelectorContraportada from './SelectorContraportada'
import Vitrina from './Vitrina'
import { usarContraportadas, usarMiTop } from './datos'
import { usarLibros, usarToque } from './libros'
import { porDonde } from '../marcapaginas/datos'

// La portada de una ficha: al tocarla, el libro sale de su sitio en 3D para
// cogerlo y darle la vuelta. Es la vitrina con un solo libro. En reposo sigue
// siendo la portada de siempre, que es donde aterriza el vuelo de abrir.
//
// `lista`: la ficha ya está quieta, y se puede levantar lo de 3D sin estorbar.
export default function LibroEnFicha({ entry, idQuien, tuyo, lista, marca, onActualizar, children }) {
  const [top] = usarMiTop()
  const tapa = tuyo ? top.find(x => x.libro === entry.book.id)?.tapa : undefined
  const elegidos = useMemo(() => [{ libro: entry.book.id, entry, tapa }], [entry, tapa])
  const fotos = usarContraportadas(idQuien)
  const capa = useCapa(false)
  const [fuera, setFuera] = useState(false)
  if (capa.abierta && !fuera) setFuera(true)
  const [levantado, setLevantado] = useState(false)
  useEffect(() => {
    if (!lista) { setLevantado(false); return }
    const reloj = setTimeout(() => (window.requestIdleCallback || setTimeout)(() => setLevantado(true)), 500)
    return () => clearTimeout(reloj)
  }, [lista])
  const motor = useRef(null), sitio = useRef(null)
  const sitioDe = useCallback(() => sitio.current?.firstElementChild, [])
  const foto = useHoja()
  const leer = usarAbierto({ entry, tuyo, motor, activa: fuera, abierta: !!capa.abierta })
  const abrir = () => { if (lista && !capa.abierta) capa.abrir() }
  return (
    <>
      <button
        ref={sitio} type="button" className="ficha-3d" data-fuera={fuera || undefined} aria-label={`Ver ${entry.book.title} en 3D`}
        onPointerDown={() => { if (lista) motor.current?.preparar() }} onClick={abrir} {...usarToque(abrir)}
      >
        {children}
      </button>
      {(levantado || fuera) && (
        <Suelto
          elegidos={elegidos} fotos={fotos} motor={motor} abierta={capa.abierta} pausada={!!foto.abierta || !!leer?.leyendo} leer={leer} sitioDe={sitioDe}
          onCerrar={() => capa.cerrar()} onFin={() => flushSync(() => setFuera(false))} onEditar={tuyo ? foto.abrir : null}
          sola={{ alTocar: () => capa.cerrar(), barra: colorConocido(entry.book.cover_url)?.color || null, marca: marca && { marca, donde: porDonde(entry) } }}
        />
      )}
      {leer && <IrAlLector entry={entry} leer={leer} onActualizar={onActualizar} />}
      {tuyo && levantado && <SelectorContraportada abierta={foto.abierta} libro={entry.book} onCerrar={foto.cerrar} />}
    </>
  )
}

function Suelto({ elegidos, fotos, ...resto }) {
  const libros = usarLibros(elegidos, fotos)
  return <Vitrina libros={libros} cantos={false} {...resto} />
}
