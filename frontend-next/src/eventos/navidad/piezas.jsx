// Los dibujos de Navidad. Siluetas planas, con los colores de la paleta del
// evento (--nv-*, en navidad.css), para que cada pieza se vea bien con el
// tema claro y con el oscuro sin tener dos versiones.
//
// Aquí no hay velas: la luz de la Navidad es la de las bombillas (el árbol y
// la guirnalda). Todo es decoración: aria-hidden y sin poder tocarse (lo que
// se toca es el botón que las envuelve, en index.jsx).

const deco = { 'aria-hidden': true, focusable: 'false' }
const fundido = { transition: 'opacity 420ms cubic-bezier(0.22, 1, 0.36, 1)' }

// Una estrella de cinco puntas centrada en (cx, cy).
function estrella(cx, cy, r, dentro = 0.45) {
  let d = ''
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5
    const radio = i % 2 ? r * dentro : r
    d += `${i ? 'L' : 'M'}${(cx + radio * Math.cos(a)).toFixed(2)} ${(cy + radio * Math.sin(a)).toFixed(2)}`
  }
  return d + 'Z'
}

// Los colores de las bombillas, en este orden, una tras otra.
export const COLORES_LUZ = ['var(--nv-luz-1)', 'var(--nv-luz-2)', 'var(--nv-luz-3)', 'var(--nv-luz-4)']

// ── Árbol ───────────────────────────────────────────────────────────────
// Tres pisos de abeto, el tronco, la estrella y las bombillas. Las bombillas
// están dos veces: apagadas (siempre) y encendidas encima, que se funden con
// `encendida` y, encendidas, titilan cada una a su ritmo (.nv-titila).
const PISOS = [
  'M4 46.5L15.5 29H24.5L36 46.5Q20 50.5 4 46.5Z',
  'M8 34L16.5 18.5H23.5L32 34Q20 37.5 8 34Z',
  'M12 22.5L20 8L28 22.5Q20 25 12 22.5Z',
]
const BOMBILLAS = [
  [8.5, 44.5], [14.5, 46], [20.5, 46.8], [26.5, 46], [32, 44.2],
  [14, 38.5], [21, 40], [27.5, 38],
  [11.8, 32.4], [17.5, 34], [23.5, 33.8], [28.5, 32],
  [16.5, 26.5], [22.5, 27.5],
  [15.5, 20.8], [20, 21.8], [24.5, 20.6],
]
const ESTRELLA = estrella(20, 7.5, 4.6)

// Las bombillas encendidas van en dos capas aparte (pares e impares) que
// titilan solo con opacidad: así Safari mueve dos capas ya pintadas en vez de
// repintar el árbol en cada fotograma (ver .nv-titila en navidad.css).
function LucesArbol({ grupo, retraso }) {
  return (
    <span className="nv-titila absolute inset-0 block" style={{ animationDelay: `${retraso}s` }}>
      <svg {...deco} viewBox="0 0 40 56" className="block h-full w-full">
        {BOMBILLAS.map(([x, y], i) => i % 2 === grupo && (
          <circle key={i} cx={x} cy={y} r="1.6" fill={COLORES_LUZ[i % COLORES_LUZ.length]} />
        ))}
        {grupo === 0 && <path d={ESTRELLA} fill="var(--nv-estrella)" />}
      </svg>
    </span>
  )
}

export function Arbol({ className = '', style, encendida = true }) {
  return (
    <span className={`relative block ${className}`} style={style}>
      <svg {...deco} viewBox="0 0 40 56" className="absolute inset-0 block h-full w-full">
        <rect x="17" y="45" width="6" height="10" rx="1" fill="var(--nv-tronco)" />
        {PISOS.map((d, i) => <path key={i} d={d} fill="var(--nv-abeto)" />)}
        {/* La sombra del lado derecho de cada piso, para que no sea un recorte plano. */}
        <path d="M20 29H24.5L36 46.5Q28 48.5 20 48.8Z" fill="var(--nv-abeto-sombra)" />
        <path d="M20 18.5H23.5L32 34Q26 35.8 20 35.9Z" fill="var(--nv-abeto-sombra)" />
        <path d="M20 8L28 22.5Q24 23.8 20 23.9Z" fill="var(--nv-abeto-sombra)" />
        {BOMBILLAS.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="1.5" fill="var(--nv-luz-apagada)" />)}
        <path d={ESTRELLA} fill="var(--nv-estrella-apagada)" />
      </svg>
      <span className="absolute inset-0 block" style={{ ...fundido, opacity: encendida ? 1 : 0 }}>
        <LucesArbol grupo={0} retraso={0} />
        <LucesArbol grupo={1} retraso={-1.2} />
      </span>
    </span>
  )
}

// ── Regalo ──────────────────────────────────────────────────────────────
// Caja, tapa un poco más ancha, la cinta y el lazo. `papel` y `cinta` son
// colores (normalmente var(--nv-regalo-*)), para tener regalos distintos con
// el mismo dibujo.
// Sin `lazo`, para el de abajo de una pila: el de encima se apoya en la tapa.
export function Regalo({ className = '', style, papel = 'var(--nv-regalo-a)', cinta = 'var(--nv-cinta-a)', lazo = true }) {
  return (
    <svg {...deco} viewBox="0 0 30 30" className={className} style={style}>
      <rect x="3" y="13" width="24" height="17" rx="1" fill={papel} />
      <rect x="1.5" y="9" width="27" height="5.5" rx="1" fill={papel} />
      <rect x="1.5" y="9" width="27" height="5.5" rx="1" fill="rgba(0,0,0,0.12)" />
      <rect x="13" y="9" width="4" height="21" fill={cinta} />
      {lazo && <>
        <path d="M15 9.2C12 3.5 6 3.6 7.6 7.4C8.6 9.2 12.4 9.6 15 9.2Z" fill={cinta} />
        <path d="M15 9.2C18 3.5 24 3.6 22.4 7.4C21.4 9.2 17.6 9.6 15 9.2Z" fill={cinta} />
        <circle cx="15" cy="9" r="1.8" fill={cinta} />
      </>}
    </svg>
  )
}

// ── Gorro de Papá Noel ──────────────────────────────────────────────────
// Para el logo: la punta se vence hacia la derecha y acaba en la borla.
export function Gorro({ className = '', style }) {
  return (
    <svg {...deco} viewBox="0 0 40 32" className={className} style={style}>
      <path d="M6 26C7 16 13 6.5 22.5 5C29 4 33.5 8 35.5 14.5L32.4 15.6C31 12.5 29 11.2 27 11.8C28.6 16 30.4 21 31.5 26Z" fill="var(--nv-gorro)" />
      <path d="M22.5 5C29 4 33.5 8 35.5 14.5L32.4 15.6C31 12.5 29 11.2 27 11.8C25.5 9 24 7 22.5 5Z" fill="rgba(0,0,0,0.14)" />
      <rect x="3" y="22.5" width="31.5" height="7.5" rx="3.75" fill="var(--nv-borde)" />
      <circle cx="34.3" cy="15.4" r="3.8" fill="var(--nv-borde)" />
    </svg>
  )
}

// ── Acebo ───────────────────────────────────────────────────────────────
// Dos hojas con picos y tres bayas.
export function Acebo({ className = '', style }) {
  const hoja = 'M12 10C10.2 7 6.8 5.3 2.5 5.8C3.6 6.8 3.4 8 2.4 8.8C3.8 8.7 4.8 9.6 4.7 11C5.8 10.2 7 10.3 7.8 11.4C8.4 10.2 9.8 9.8 12 10Z'
  return (
    <svg {...deco} viewBox="0 0 24 16" className={className} style={style}>
      <path d={hoja} fill="var(--nv-hoja)" />
      <path d={hoja} fill="var(--nv-hoja)" transform="matrix(-1 0 0 1 24 0)" />
      <circle cx="10.6" cy="9.4" r="1.9" fill="var(--nv-baya)" />
      <circle cx="13.6" cy="9.6" r="1.9" fill="var(--nv-baya)" />
      <circle cx="12.1" cy="7.1" r="1.9" fill="var(--nv-baya)" />
    </svg>
  )
}

// ── Bombilla ────────────────────────────────────────────────────────────
// Una de las de la guirnalda: el casquillo arriba y la bombilla colgando.
// `luz`: solo el cristal encendido, para pintarlo en la capa que titila (la
// guirnalda pone las bombillas apagadas quietas y la luz encima).
const CRISTAL = 'M4 3C1.6 3 1 6.2 1.5 8.6C2 11 3 12.6 4 12.6C5 12.6 6 11 6.5 8.6C7 6.2 6.4 3 4 3Z'
export function Bombilla({ className = '', style, color, luz = false }) {
  return (
    <svg {...deco} viewBox="0 0 8 13" className={className} style={style}>
      {luz
        ? <path d={CRISTAL} fill={color} />
        : <>
            <path d={CRISTAL} fill="var(--nv-luz-apagada)" />
            <rect x="2.4" y="0.5" width="3.2" height="3.4" rx="0.7" fill="var(--nv-casquillo)" />
          </>}
    </svg>
  )
}

// ── Muñeco de nieve ─────────────────────────────────────────────────────
// Dos bolas, la bufanda, la nariz de zanahoria y los botones de carbón. Cada
// bola lleva su sombra a la derecha, que en el tema claro es lo que lo separa
// del fondo crema.
export function Muneco({ className = '', style }) {
  return (
    <svg {...deco} viewBox="0 0 30 44" className={className} style={style}>
      <circle cx="15" cy="32" r="11.5" fill="var(--nv-muneco)" />
      <path d="M15 20.5A11.5 11.5 0 0 1 15 43.5A9 11.5 0 0 0 15 20.5Z" fill="var(--nv-muneco-sombra)" />
      <circle cx="15" cy="13" r="8" fill="var(--nv-muneco)" />
      <path d="M15 5A8 8 0 0 1 15 21A6 8 0 0 0 15 5Z" fill="var(--nv-muneco-sombra)" />
      <rect x="7" y="18.6" width="16" height="3.6" rx="1.8" fill="var(--nv-regalo-a)" />
      <path d="M18 20.5L21 28.5L17.6 28.8L16 21Z" fill="var(--nv-regalo-a)" />
      <path d="M15 13.6L21.5 15L15 15.8Z" fill="var(--nv-zanahoria)" />
      <circle cx="12.4" cy="11" r="1" fill="var(--nv-carbon)" />
      <circle cx="17" cy="11" r="1" fill="var(--nv-carbon)" />
      <circle cx="15" cy="27" r="1.1" fill="var(--nv-carbon)" />
      <circle cx="15" cy="31.5" r="1.1" fill="var(--nv-carbon)" />
      <circle cx="15" cy="36" r="1.1" fill="var(--nv-carbon)" />
    </svg>
  )
}

// ── Bola de nieve ───────────────────────────────────────────────────────
// La esfera de cristal con un abeto y una casita dentro, sobre su peana de
// madera. Los copos de dentro van aparte (`copos`, el ref de su grupo) para
// que al agitarla vuelvan a caer (index.jsx).
export const COPOS_BOLA = [[9, 9], [14, 6.5], [20, 8.5], [11, 14], [18, 13], [22, 16], [8, 18], [15, 11]]
export function BolaNieve({ className = '', style, copos }) {
  return (
    <svg {...deco} viewBox="0 0 30 36" className={className} style={style}>
      <circle cx="15" cy="14.5" r="13" fill="var(--nv-cristal)" />
      <path d="M3.2 20Q15 16.5 26.8 20A13 13 0 0 1 3.2 20Z" fill="var(--nv-muneco)" />
      <path d="M10 20L13 12.5L16 20Z" fill="var(--nv-abeto)" />
      <path d="M11 16.5L13 10L15 16.5Z" fill="var(--nv-abeto)" />
      <rect x="17" y="16" width="5" height="4" fill="var(--nv-jengibre)" />
      <path d="M16.2 16.2L19.5 13.4L22.8 16.2Z" fill="var(--nv-regalo-a)" />
      <g ref={copos}>
        {COPOS_BOLA.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="0.9" fill="var(--nv-borde)" />)}
      </g>
      <path d="M8 6.5A9.5 9.5 0 0 1 13 4" fill="none" stroke="rgba(255,255,255,0.7)" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M5 28.5H25L27 35.5H3Z" fill="var(--nv-madera)" />
      <rect x="4.5" y="27" width="21" height="2.4" rx="1" fill="var(--nv-madera-oscura)" />
    </svg>
  )
}

// ── Casita de jengibre ──────────────────────────────────────────────────
// El tejado lleva el glaseado en el borde, y las ventanas y la puerta se
// encienden y se apagan (como el árbol: la luz encendida encima de la apagada).
export function Casita({ className = '', style, encendida = true }) {
  const ventanas = [[8.5, 19], [23.5, 19]]
  return (
    <svg {...deco} viewBox="0 0 36 34" className={className} style={style}>
      <rect x="5" y="15" width="26" height="19" fill="var(--nv-jengibre)" />
      <path d="M2 16.5L18 3L34 16.5Z" fill="var(--nv-jengibre-oscuro)" />
      <path d="M1 17L18 2.5L35 17" fill="none" stroke="var(--nv-glaseado)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="25" y="5" width="4" height="7" fill="var(--nv-jengibre-oscuro)" />
      {ventanas.map(([x, y], i) => <rect key={i} x={x - 3} y={y} width="6" height="6" rx="1" fill="var(--nv-ventana-apagada)" />)}
      <path d="M15 34V26.5A3 3 0 0 1 21 26.5V34Z" fill="var(--nv-ventana-apagada)" />
      <g style={{ ...fundido, opacity: encendida ? 1 : 0 }}>
        {ventanas.map(([x, y], i) => <rect key={i} x={x - 3} y={y} width="6" height="6" rx="1" fill="var(--nv-ventana)" />)}
        <path d="M15 34V26.5A3 3 0 0 1 21 26.5V34Z" fill="var(--nv-ventana)" />
      </g>
      {ventanas.map(([x, y], i) => <path key={i} d={`M${x} ${y}V${y + 6}M${x - 3} ${y + 3}H${x + 3}`} stroke="var(--nv-glaseado)" strokeWidth="0.9" />)}
      <circle cx="10" cy="29.5" r="1.3" fill="var(--nv-regalo-a)" />
      <circle cx="26" cy="29.5" r="1.3" fill="var(--nv-luz-4)" />
    </svg>
  )
}

// ── Tarro de bastones ───────────────────────────────────────────────────
// Tres bastones de caramelo (blanco con la raya roja a trazos) en un tarro de
// cristal con un lazo.
export function Bastones({ className = '', style }) {
  const bastones = ['M9 30V11Q9 6 12.5 6Q16 6 16 10', 'M14.5 30V8Q14.5 3 18 3Q21.5 3 21.5 7', 'M19 30V12.5Q19 8 15.6 8.2']
  return (
    <svg {...deco} viewBox="0 0 28 40" className={className} style={style}>
      {bastones.map((d, i) => (
        <g key={i}>
          <path d={d} fill="none" stroke="var(--nv-borde)" strokeWidth="2.8" strokeLinecap="round" />
          <path d={d} fill="none" stroke="var(--nv-regalo-a)" strokeWidth="2.8" strokeDasharray="2 2.4" />
        </g>
      ))}
      <path d="M5 18H23V36.5Q23 39.5 20 39.5H8Q5 39.5 5 36.5Z" fill="var(--nv-cristal)" />
      <path d="M5 18H23V36.5Q23 39.5 20 39.5H8Q5 39.5 5 36.5Z" fill="none" stroke="var(--nv-cristal-borde)" strokeWidth="1" />
      <rect x="4" y="16.5" width="20" height="3" rx="1.2" fill="var(--nv-cristal-borde)" />
      <rect x="5" y="25" width="18" height="3" fill="var(--nv-regalo-b)" />
      <path d="M8 22V34" stroke="rgba(255,255,255,0.6)" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  )
}

// ── Bolas de Navidad ────────────────────────────────────────────────────
// Tres bolas de árbol amontonadas, cada una con su casquillo y un brillo.
export function Bolas({ className = '', style }) {
  const bolas = [[9, 23, 7.5, 'var(--nv-regalo-a)'], [22, 24, 6.5, 'var(--nv-regalo-c)'], [15.5, 13.5, 6, 'var(--nv-regalo-b)']]
  return (
    <svg {...deco} viewBox="0 0 30 31" className={className} style={style}>
      {bolas.map(([cx, cy, r, color], i) => (
        <g key={i}>
          <rect x={cx - 1.8} y={cy - r - 2} width="3.6" height="3" rx="0.6" fill="var(--nv-casquillo)" />
          <circle cx={cx} cy={cy} r={r} fill={color} />
          <path d={`M${cx - r * 0.55} ${cy - r * 0.2}A${r * 0.6} ${r * 0.6} 0 0 1 ${cx - r * 0.1} ${cy - r * 0.62}`} fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="1.3" strokeLinecap="round" />
        </g>
      ))}
    </svg>
  )
}
