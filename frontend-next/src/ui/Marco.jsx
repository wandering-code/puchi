import { useImperativeHandle, useRef } from 'react'

// El marco (fondo y esquinas redondas) de una tarjeta que se pliega y
// se despliega, para que encoja y crezca con el telón (ui/Desplegable) en vez
// de quedarse con su tamaño hasta el final y cambiar de golpe.
//
// La altura no se anima (va en el hilo principal, a 60 en Safari): el marco
// son tres piezas por detrás del contenido. La de arriba, con sus esquinas,
// no se mueve; la de abajo, con las suyas, se desliza con lo que hay debajo
// (translate); y el tramo de en medio se estira o encoge (scaleY desde
// arriba). Todo
// transform, en la GPU, a la frecuencia de la pantalla.
//
// Se pone como primer hijo de una caja `relative isolate` sin fondo ni borde
// propios, y su `telon` se le pasa al Desplegable de dentro:
//
//   const marco = useRef(null)
//   <section className="relative isolate">
//     <Marco ref={marco} />
//     …
//     <Desplegable abierto={abierto} onTelon={t => marco.current?.telon(t)}>…</Desplegable>
//   </section>

const PIEZA = 'pointer-events-none absolute inset-x-0 -z-10 bg-[var(--hoja-suelta)]'
// El tramo de en medio se solapa un píxel con las otras dos, para que a mitad
// de camino no asome una raya entre piezas.
const SOLAPE = 1

export default function Marco({ ref, radio = 28 }) {
  const caja = useRef(null)
  const cuerpo = useRef(null)
  const pie = useRef(null)

  useImperativeHandle(ref, () => ({
    // Lo llama el Desplegable con lo que cambia de alto el contenido (con el
    // DOM ya abierto, abriendo o cerrando) y las mismas opciones de su
    // animación. Devuelve las animaciones, para que las quite a la vez que las
    // suyas.
    telon({ abriendo, delta, opciones }) {
      const alto = caja.current?.parentElement?.offsetHeight
      if (!alto || !cuerpo.current || !pie.current || delta < 0.5) return []
      const borde = radio - SOLAPE
      const tramo = Math.max(1, alto - 2 * borde)
      const plegado = `scaleY(${Math.max(0, alto - delta - 2 * borde) / tramo})`
      const subido = `translateY(${-delta}px)`
      const [desdeC, hastaC] = abriendo ? [plegado, 'none'] : ['none', plegado]
      const [desdeP, hastaP] = abriendo ? [subido, 'none'] : ['none', subido]
      return [
        cuerpo.current.animate([{ transform: desdeC }, { transform: hastaC }], opciones),
        pie.current.animate([{ transform: desdeP }, { transform: hastaP }], opciones),
      ]
    },
  }), [radio])

  const r = `${radio}px`
  return (
    <span ref={caja} aria-hidden className="contents">
      <span className={`${PIEZA} top-0`} style={{ height: r, borderRadius: `var(--r-marco, ${r}) var(--r-marco, ${r}) 0 0` }} />
      <span ref={cuerpo} className={`${PIEZA} origin-top`} style={{ top: radio - SOLAPE, bottom: radio - SOLAPE }} />
      <span ref={pie} className={`${PIEZA} bottom-0`} style={{ height: r, borderRadius: `0 0 var(--r-marco, ${r}) var(--r-marco, ${r})` }} />
    </span>
  )
}
