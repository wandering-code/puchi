import { useLayoutEffect, useRef, useState } from 'react'
import { elPintor, loQueCuelga, sitioEnElLibro, traer } from './pintor'
import './marcapaginas.css'

// El marcapáginas de un libro quieto, visto de frente: asoma por encima de la
// portada y cuelga por debajo. Va detrás de ella, y de ahí sale (`fuera`).
// Es la misma pieza que en 3D, para que al levantar el libro no cambie nada.
const ANCHO = 80, ARRIBA = 44
export default function Asoma({ marca, alto, fuera }) {
  const raiz = useRef(null)
  const [lista, setLista] = useState(() => !!traer(marca).listo)
  useLayoutEffect(() => {
    let vale = true
    if (traer(marca).listo) setLista(true)
    else { setLista(false); traer(marca).promesa.then(m => { if (vale && m) setLista(true) }) }
    return () => { vale = false }
  }, [marca])
  const abajo = loQueCuelga(marca, alto) + marca.abajo.alto
  useLayoutEffect(() => {
    const caja = raiz.current, pintor = lista && elPintor()
    if (!pintor) return
    let antes = 0
    const pintar = () => {
      const W = caja.offsetWidth, H = caja.offsetHeight
      if (!H || H === antes) return
      antes = H
      const mm = H / alto, dpr = Math.min(3, devicePixelRatio || 1), nada = new DOMMatrix()
      const libro = { W, H, h: 20 * mm, q: 0, s: 0, b: 0, mm, alto }, medio = sitioEnElLibro(libro, .5)
      for (const [lienzo, mide, y] of [[caja.firstElementChild, ARRIBA, ARRIBA * mm + H / 2], [caja.lastElementChild, abajo, -H / 2]]) {
        Object.assign(lienzo.style, { width: `${ANCHO * mm}px`, height: `${mide * mm}px`, left: `${W / 2 + medio.x}px`, marginLeft: `${-ANCHO * mm / 2}px` })
        pintor.foto(lienzo, marca, { ancho: ANCHO * mm, alto: mide * mm, x: ANCHO * mm / 2 - medio.x, y, lejos: 0, dpr }, libro, .5, nada, nada)
      }
    }
    pintar()
    const mira = new ResizeObserver(pintar)
    mira.observe(caja)
    return () => mira.disconnect()
  }, [lista, marca, alto, abajo])
  return <span ref={raiz} aria-hidden className="marca" data-fuera={(lista && fuera) || undefined}><canvas /><canvas /></span>
}
