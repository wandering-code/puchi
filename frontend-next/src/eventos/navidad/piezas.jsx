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

export function Arbol({ className = '', style, encendida = true }) {
  return (
    <svg {...deco} viewBox="0 0 40 56" className={className} style={style}>
      <rect x="17" y="45" width="6" height="10" rx="1" fill="var(--nv-tronco)" />
      {PISOS.map((d, i) => <path key={i} d={d} fill="var(--nv-abeto)" />)}
      {/* La sombra del lado derecho de cada piso, para que no sea un recorte plano. */}
      <path d="M20 29H24.5L36 46.5Q28 48.5 20 48.8Z" fill="var(--nv-abeto-sombra)" />
      <path d="M20 18.5H23.5L32 34Q26 35.8 20 35.9Z" fill="var(--nv-abeto-sombra)" />
      <path d="M20 8L28 22.5Q24 23.8 20 23.9Z" fill="var(--nv-abeto-sombra)" />
      {BOMBILLAS.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="1.5" fill="var(--nv-luz-apagada)" />)}
      <path d={ESTRELLA} fill="var(--nv-estrella-apagada)" />
      <g style={{ ...fundido, opacity: encendida ? 1 : 0 }}>
        {BOMBILLAS.map(([x, y], i) => (
          <circle
            key={i} cx={x} cy={y} r="1.6"
            className="nv-titila"
            fill={COLORES_LUZ[i % COLORES_LUZ.length]}
            style={{ animationDelay: `${-((i * 0.53) % 2.4)}s` }}
          />
        ))}
        <path d={ESTRELLA} fill="var(--nv-estrella)" className="nv-brilla" />
      </g>
    </svg>
  )
}

// ── Regalo ──────────────────────────────────────────────────────────────
// Caja, tapa un poco más ancha, la cinta y el lazo. `papel` y `cinta` son
// colores (normalmente var(--nv-regalo-*)), para tener regalos distintos con
// el mismo dibujo.
export function Regalo({ className = '', style, papel = 'var(--nv-regalo-a)', cinta = 'var(--nv-cinta-a)' }) {
  return (
    <svg {...deco} viewBox="0 0 30 30" className={className} style={style}>
      <rect x="3" y="13" width="24" height="17" rx="1" fill={papel} />
      <rect x="1.5" y="9" width="27" height="5.5" rx="1" fill={papel} />
      <rect x="1.5" y="9" width="27" height="5.5" rx="1" fill="rgba(0,0,0,0.12)" />
      <rect x="13" y="9" width="4" height="21" fill={cinta} />
      <path d="M15 9.2C12 3.5 6 3.6 7.6 7.4C8.6 9.2 12.4 9.6 15 9.2Z" fill={cinta} />
      <path d="M15 9.2C18 3.5 24 3.6 22.4 7.4C21.4 9.2 17.6 9.6 15 9.2Z" fill={cinta} />
      <circle cx="15" cy="9" r="1.8" fill={cinta} />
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
// Una de las de la guirnalda: el casquillo arriba y la bombilla colgando. Con
// el color encendido encima del apagado, que titila (.nv-titila).
export function Bombilla({ className = '', style, color, retraso = 0 }) {
  const cristal = 'M4 3C1.6 3 1 6.2 1.5 8.6C2 11 3 12.6 4 12.6C5 12.6 6 11 6.5 8.6C7 6.2 6.4 3 4 3Z'
  return (
    <svg {...deco} viewBox="0 0 8 13" className={className} style={style}>
      <path d={cristal} fill="var(--nv-luz-apagada)" />
      <path d={cristal} fill={color} className="nv-titila" style={{ animationDelay: `${retraso}s` }} />
      <rect x="2.4" y="0.5" width="3.2" height="3.4" rx="0.7" fill="var(--nv-casquillo)" />
    </svg>
  )
}
