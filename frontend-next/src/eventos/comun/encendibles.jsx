import { useLayoutEffect, useRef, useState } from 'react'
import { usarPreferencia } from '../../platform/preferencias'
import { usarEvento } from '../usarEvento'
import { Humo, Luz, Vela } from './piezas'

// ── Encender y apagar con un toque ──────────────────────────────────────
// Lo que un evento pone encendido (velas, calabazas, el arbolito…) se apaga y
// se enciende tocándolo, y se queda como lo dejaste: va con la cuenta (una
// lista de las apagadas en las preferencias, una por evento:
// `apagadas_halloween`, `apagadas_navidad`), así que también se ve igual en el
// móvil y en el ordenador.
//
// Cada pieza tiene una `clave` fija: la del libro detrás del que está (o la
// estantería, o "inicio"/"menu"). Si ese libro se quita, su pieza se va con él.
//
// `movimiento` es lo que hace la pieza al cambiar ({ apagar, encender, dura },
// fotogramas de Web Animations: solo transform). `alCambiar(sigue, refs)` es
// para lo demás (el humo de la vela, el fogonazo de la calabaza).
export function usarEncendida(clave, movimiento, alCambiar) {
  const evento = usarEvento()
  const [apagadas, ponerApagadas] = usarPreferencia(`apagadas_${evento?.id}`, [])
  const encendida = !apagadas.includes(clave)
  const pieza = useRef(null)
  const luz = useRef(null)
  const alternar = () => {
    const sigue = !encendida
    ponerApagadas(sigue ? apagadas.filter(c => c !== clave) : [...apagadas, clave])
    const m = movimiento
    pieza.current?.animate(sigue ? m.encender : m.apagar, { duration: m.dura, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' })
    alCambiar?.(sigue, { pieza, luz })
  }
  return { encendida, alternar, pieza, luz }
}

// El fogonazo al encender: la luz sale más grande y más fuerte y se asienta.
export function fogonazo(luz) {
  luz.current?.animate(
    [{ transform: 'scale(0.4)', opacity: 0 }, { transform: 'scale(1.35)', opacity: 1, offset: 0.4 }, { transform: 'scale(1)', opacity: 1 }],
    { duration: 700, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
  )
}

// La luz, que entra y sale con un fundido por encima de su propio parpadeo.
// Ocupa la caja de la pieza para que el fogonazo crezca desde su centro.
export function LuzQueSeApaga({ encendida, capa, ...props }) {
  return (
    <span
      ref={capa}
      className="pointer-events-none absolute inset-0"
      style={{ opacity: encendida ? 1 : 0, transition: `opacity ${encendida ? 520 : 260}ms ease-out` }}
    >
      <Luz {...props} />
    </span>
  )
}

// La clase del botón que envuelve cada pieza encendible.
export const tocable = 'pointer-events-auto relative block h-full w-full origin-bottom [touch-action:manipulation]'

// Vela — al apagar, la llama se recoge, la luz se va y sube humo; al
// encender, la llama prende con un estirón. Con un leve balanceo.
const MOVIMIENTO_VELA = {
  apagar: [{ transform: 'rotate(0deg)' }, { transform: 'rotate(-5deg)' }, { transform: 'rotate(3deg)' }, { transform: 'rotate(-1.5deg)' }, { transform: 'rotate(0deg)' }],
  encender: [{ transform: 'rotate(0deg)' }, { transform: 'rotate(3deg)' }, { transform: 'rotate(-2deg)' }, { transform: 'rotate(0deg)' }],
  dura: 520,
}

// `cera`: alto de la cera en unidades del dibujo (40 de alto); `h`/`w`, px.
export function VelaEncendible({ clave, cera = 26, h = 52, w = 21, retraso = 0 }) {
  const [humos, setHumos] = useState([])
  const { encendida, alternar, pieza, luz } = usarEncendida(clave, MOVIMIENTO_VELA, sigue => {
    if (!sigue) setHumos(hs => [...hs, Date.now()])
  })
  const arriba = 40 - cera
  const llama = Math.round(((arriba - 6) / 40) * h)   // centro de la llama, desde arriba
  const mecha = Math.round(((arriba - 2) / 40) * h)
  return (
    <span className="relative inline-block shrink-0" style={{ width: w, height: h }}>
      <LuzQueSeApaga capa={luz} encendida={encendida} x="50%" y={llama} tam={h * 2.4} retraso={retraso} />
      <button ref={pieza} type="button" onClick={alternar} aria-label={encendida ? 'Apagar la vela' : 'Encender la vela'} className={tocable}>
        <Vela alto={cera} encendida={encendida} className="h-full w-full" />
      </button>
      {humos.map(id => (
        <Humo key={id} onFin={() => setHumos(hs => hs.filter(x => x !== id))} className="left-1/2" style={{ top: mecha }} />
      ))}
    </span>
  )
}

// Lo que se apoya en la balda de la vista de lomos. `alto` es el de la fila
// (ALTO_FILA de Lomos.jsx): cada pieza ocupa una fila entera y se asienta
// abajo, como un libro más.
//
// La caja lleva z-index propio para que la luz se pinte por encima de los
// lomos de alrededor: es lo que hace que se vea que los ilumina. Ella misma no
// se puede tocar; lo que lleva dentro, sí.
export function Hueco({ alto, children }) {
  return (
    <div className="pointer-events-none relative z-[1] flex items-end gap-0.5 px-1" style={{ height: alto }}>
      {children}
    </div>
  )
}

// Para lo que va al final de la estantería (sitio `balda`): solo se ve si cabe
// detrás del último libro. Si no, abriría una balda nueva solo para ello, y
// una balda vacía con una calabaza (o un árbol) se ve como un hueco raro.
// Cuando no cabe se saca del reparto (absolute) y no se ve; se vuelve a mirar
// si cambia el ancho.
export function SoloSiCabe({ children }) {
  const caja = useRef(null)
  const [cabe, setCabe] = useState(true)
  useLayoutEffect(() => {
    const el = caja.current
    const padre = el?.parentElement
    if (!padre) return
    const medir = () => {
      const anterior = el.previousElementSibling
      if (!anterior) return setCabe(true)
      const estilo = getComputedStyle(padre)
      const hueco = parseFloat(estilo.columnGap) || 0
      const p = padre.getBoundingClientRect()
      const fin = anterior.getBoundingClientRect().right - p.left
      const libre = p.width - parseFloat(estilo.paddingRight || 0) - fin - hueco
      setCabe(libre >= el.offsetWidth)
    }
    medir()
    // No basta con vigilar la estantería: los lomos cambian de ancho cuando
    // llega su imagen, y la estantería puede seguir midiendo lo mismo. Pasaba
    // al abrir: con los anchos provisionales los libros ocupaban dos filas y
    // la calabaza cabía en la segunda; al llegar las imágenes cabían todos en
    // la primera y ella se quedaba sola abajo, sin que nada avisara (mismo
    // alto, mismo ancho). Así que se vigila también cada libro, y se vuelven
    // a vigilar si cambian (filtros, libros nuevos).
    const ro = new ResizeObserver(medir)
    const vigilar = () => {
      ro.disconnect()
      ro.observe(padre)
      for (const hijo of padre.children) if (hijo !== el) ro.observe(hijo)
    }
    vigilar()
    const mo = new MutationObserver(() => { vigilar(); medir() })
    mo.observe(padre, { childList: true })
    return () => { ro.disconnect(); mo.disconnect() }
  }, [])
  return (
    <div ref={caja} style={cabe ? undefined : { position: 'absolute', visibility: 'hidden' }}>
      {children}
    </div>
  )
}
