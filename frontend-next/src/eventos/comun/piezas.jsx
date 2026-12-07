import './comun.css'

// Los dibujos que comparten varios eventos: la vela, su luz y su humo. Salieron
// de Halloween y los usa también la Navidad. Los colores vienen de variables
// --ev-* que define el CSS de cada evento (cera, llama, luz…), así cada uno
// pone su vela (la de Halloween, de cera vieja; la de Navidad, roja) con el
// mismo dibujo y el mismo movimiento.
//
//   --ev-cera, --ev-cera-sombra   la cera y sus goterones
//   --ev-mecha                    la mecha
//   --ev-llama, --ev-llama-centro la llama
//   --ev-halo, --ev-halo-medio    el resplandor (Luz)
//   --ev-humo                     el humo al apagar
//
// Todo es decoración: aria-hidden y sin poder tocarse (lo que se toca es el
// botón que las envuelve, en encendibles.jsx).

const deco = { 'aria-hidden': true, focusable: 'false' }

// ── Vela ────────────────────────────────────────────────────────────────
// Cera con un par de goterones, la mecha y la llama. La llama tiembla sola
// (.ev-llama: solo transform, desde su base). `alto` es el de la cera en
// unidades del dibujo, para tener velas de varios tamaños con el mismo dibujo.
export function Vela({ className = '', style, alto = 26, encendida = true }) {
  const arriba = 40 - alto
  return (
    <svg {...deco} viewBox="0 0 16 40" className={className} style={style}>
      <path
        d={`M3.5 ${arriba + 1.5}Q3.5 ${arriba} 5 ${arriba}H11Q12.5 ${arriba} 12.5 ${arriba + 1.5}V40H3.5Z`}
        fill="var(--ev-cera)"
      />
      {/* Los goterones, del tono de la sombra de la cera. */}
      <path
        d={`M3.5 ${arriba + 1}Q4.8 ${arriba + 2.5} 5 ${arriba + 6}Q5.2 ${arriba + 7.5} 6 ${arriba + 6}Q6.3 ${arriba + 3} 8 ${arriba + 2}Q9.6 ${arriba + 3} 9.8 ${arriba + 4.5}Q10 ${arriba + 5.5} 10.6 ${arriba + 4.5}Q11 ${arriba + 2} 12.5 ${arriba + 1}V${arriba}H3.5Z`}
        fill="var(--ev-cera-sombra)"
      />
      <path d={`M8 ${arriba}V${arriba - 2.2}`} stroke="var(--ev-mecha)" strokeWidth="0.9" strokeLinecap="round" />
      {/* Dos capas: la de fuera enciende y apaga (la llama prende con un
          estirón o se recoge hacia la mecha), la de dentro tiembla. */}
      <g
        style={{
          transformBox: 'fill-box',
          transformOrigin: '50% 100%',
          transform: encendida ? 'scale(1)' : 'scale(0.2, 0)',
          opacity: encendida ? 1 : 0,
          transition: encendida
            ? 'transform 420ms cubic-bezier(0.34, 1.7, 0.64, 1), opacity 160ms ease-out'
            : 'transform 200ms cubic-bezier(0.4, 0, 1, 1), opacity 200ms ease-in',
        }}
      >
      <g className="ev-llama">
        <path d={`M8 ${arriba - 1.6}C5.6 ${arriba - 3.6} 6.4 ${arriba - 7} 8 ${arriba - 10.5}C9.6 ${arriba - 7} 10.4 ${arriba - 3.6} 8 ${arriba - 1.6}Z`} fill="var(--ev-llama)" />
        <path d={`M8 ${arriba - 2}C7 ${arriba - 3.2} 7.3 ${arriba - 5} 8 ${arriba - 6.6}C8.7 ${arriba - 5} 9 ${arriba - 3.2} 8 ${arriba - 2}Z`} fill="var(--ev-llama-centro)" />
      </g>
      </g>
    </svg>
  )
}

// ── Luz ─────────────────────────────────────────────────────────────────
// El resplandor de una llama: un círculo de luz cálida que se desvanece hacia
// fuera y parpadea (.ev-halo, solo opacity). Va POR ENCIMA de lo de alrededor
// —los lomos vecinos— para que se vea que los ilumina; no se puede tocar.
// `x`/`y` es el centro, relativo a la caja que lo contiene.
//
// Nada de lo que la rodea en la estantería la recorta (ver Plegable en
// Luniteca.jsx): si cae junto al borde, asoma un poco sobre la tarjeta, como
// haría una luz de verdad.
export function Luz({ x = '50%', y = '50%', tam = 120, retraso = 0 }) {
  return (
    <span
      aria-hidden
      className="ev-halo pointer-events-none absolute rounded-full"
      style={{
        left: x, top: y, width: tam, height: tam, marginLeft: -tam / 2, marginTop: -tam / 2,
        background: 'radial-gradient(circle, var(--ev-halo) 0%, var(--ev-halo-medio) 32%, transparent 70%)',
        animationDelay: `${retraso}s`,
      }}
    />
  )
}

// ── Humo ────────────────────────────────────────────────────────────────
// Unas bocanadas que suben desde la mecha, se ensanchan, se ladean y se
// deshacen. Cada una es un círculo con un degradado que se desvanece hacia
// fuera, así que no tiene borde: se ve como humo, no como una raya. Se monta
// al apagar y se quita sola al acabar la última (onFin). Solo transform y
// opacity.
// Muchas, pequeñas y seguidas: juntas forman una estela que serpentea (cada
// una se va hacia un lado distinto) en vez de burbujas sueltas.
const BOCANADAS = Array.from({ length: 11 }, (_, i) => ({
  tam: 5 + (i % 3) * 1.5,
  espera: i * 65,
  deriva: `${(i % 2 ? 1 : -1) * (3 + (i % 4))}px`,
  dura: 1500 + (i % 3) * 180,
}))

export function Humo({ className = '', style, onFin }) {
  return (
    <span aria-hidden className={`pointer-events-none absolute ${className}`} style={{ width: 0, height: 0, ...style }}>
      {BOCANADAS.map((b, i) => (
        <span
          key={i}
          className="ev-bocanada absolute rounded-full"
          onAnimationEnd={i === BOCANADAS.length - 1 ? onFin : undefined}
          style={{
            width: b.tam, height: b.tam, left: -b.tam / 2, top: -b.tam / 2,
            background: 'radial-gradient(circle, var(--ev-humo) 0%, transparent 70%)',
            '--ev-deriva': b.deriva,
            animationDuration: `${b.dura}ms`,
            animationDelay: `${b.espera}ms`,
          }}
        />
      ))}
    </span>
  )
}
