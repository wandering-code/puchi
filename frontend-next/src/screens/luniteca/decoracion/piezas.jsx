import { useEffect, useState } from 'react'
import { Vela as DibujoVela } from '../../../eventos/comun/piezas'
import { PIEZAS_HALLOWEEN, PIEZAS_NAVIDAD } from './temporada'

// PRUEBA (rama prueba/estanteria-cozy): los dibujos de la decoración que cada
// uno coloca en su estantería (ver decoracion.jsx).
//
// Siluetas de colores planos con su lado en sombra y su brillo, como las de
// los eventos de temporada, para que convivan. Sin filtros ni degradados con
// id: un degradado de un <svg> que está en una sección plegada (display:none)
// deja sin color a los demás que usen el mismo id.
//
// El viewBox de cada dibujo es su tamaño en px a talla normal, y el pie está
// en el borde de abajo: es lo que apoya en la balda. `v` es la variante de
// color, `encendida` solo para las que dan luz.

const deco = { 'aria-hidden': true, focusable: 'false' }
const SOMBRA = 'rgba(24,10,2,.24)'
const BRILLO = 'rgba(255,244,220,.28)'
const LATON = '#c79a4b', LATON_C = '#ecd08a', LATON_O = '#8b6527'

function Svg({ w, h, children }) {
  return <svg {...deco} viewBox={`0 0 ${w} ${h}`} className="block h-full w-full overflow-visible">{children}</svg>
}

// Lo que se mueve al tocar la pieza. `a` es la animación (los fotogramas están
// en decoracion.css) y solo corre mientras la pieza lleva la clase
// .deco-toque; `o`, su eje, en unidades del dibujo; `r`/`x`, cuánto gira o se
// corre. `si`: solo al encender ('on') o al apagar ('off'). `oculto`: lo que
// en reposo no se ve (el corazón de la taza, las notas de la radio…).
function G({ a, o, r, x, si = '', oculto = false, children }) {
  return (
    <g
      className={`deco-g ${si && `deco-g-${si}`} ${oculto ? 'deco-oculto' : ''}`}
      style={{ '--g': a, transformOrigin: o, '--r': r == null ? undefined : `${r}deg`, '--x': x == null ? undefined : `${x}px` }}
    >
      {children}
    </g>
  )
}

// ── Plantas ─────────────────────────────────────────────────────────────
const MACETAS = ['#b5653f', '#e4d8c2', '#4f6b78', '#2f3b35']

// Una maceta con su borde: (x, y) es la esquina de arriba, `a` el ancho.
function Maceta({ x, y, a, h, v }) {
  const c = MACETAS[v % MACETAS.length]
  const m = a * 0.13
  return (
    <>
      <path d={`M${x + 2} ${y + 6}H${x + a - 2}L${x + a - m} ${y + h - 2}Q${x + a - m - 0.5} ${y + h} ${x + a - m - 3} ${y + h}H${x + m + 3}Q${x + m + 0.5} ${y + h} ${x + m} ${y + h - 2}Z`} fill={c} />
      <path d={`M${x + a * 0.64} ${y + 6}H${x + a - 2}L${x + a - m} ${y + h - 2}Q${x + a - m - 0.5} ${y + h} ${x + a - m - 3} ${y + h}H${x + a * 0.6}Z`} fill={SOMBRA} />
      <rect x={x} y={y} width={a} height="8" rx="1.8" fill={c} />
      <rect x={x} y={y} width={a} height="2.2" rx="1.1" fill={BRILLO} />
      <rect x={x + 2} y={y + 8} width={a - 4} height="2" fill={SOMBRA} />
    </>
  )
}

// Hojas de corazón: [x, y, giro, tamaño, tono]. La punta mira hacia arriba
// antes de girar, y (x, y) es donde nace.
const VERDES = ['#3f6b3c', '#5a8a4b', '#7aa65c', '#2e5231']
function Hoja({ x, y, g, t = 1, c = 0 }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${g}) scale(${t})`}>
      <path d="M0 0C-4 2 -9.5 -1 -9 -8C-8.6 -13.5 -3.5 -17 0 -22C3.5 -17 8.6 -13.5 9 -8C9.5 -1 4 2 0 0Z" fill={VERDES[c]} />
      <path d="M0 0C4 2 9.5 -1 9 -8C8.6 -13.5 3.5 -17 0 -22Z" fill="rgba(10,30,10,.2)" />
      <path d="M0 -1V-17" stroke="rgba(230,245,200,.35)" strokeWidth=".9" strokeLinecap="round" />
    </g>
  )
}
const HOJAS_POTOS = [
  [44, 52, -8, 1.15, 3], [30, 52, -48, 1.1, 3], [60, 52, 46, 1.1, 3],
  [38, 44, -24, 1.1, 0], [52, 44, 22, 1.15, 0], [22, 58, -86, 1.05, 0], [68, 58, 84, 1.05, 0],
  [45, 36, 4, 1, 1], [29, 60, -118, 0.95, 1], [63, 60, 120, 1, 1],
  [14, 68, -150, 0.95, 1], [11, 84, -170, 0.85, 2], [77, 68, 156, 0.9, 1], [80, 83, 186, 0.75, 2],
  [36, 56, -14, 0.85, 2], [54, 57, 30, 0.85, 2],
]
function Potos({ v }) {
  return (
    <Svg w={92} h={108}>
      <path d="M30 58C18 56 12 66 12 94M62 58C74 56 80 66 80 92" fill="none" stroke="#4f7a43" strokeWidth="1.6" />
      <Maceta x={25} y={64} a={42} h={44} v={v} />
      {HOJAS_POTOS.map(([x, y, g, t, c], i) => <G key={i} a={`deco-mece 1500ms ${i * 30}ms ease-in-out`} o={`${x}px ${y}px`} r={i % 2 ? 15 : -15}><Hoja x={x} y={y} g={g} t={t} c={c} /></G>)}
    </Svg>
  )
}

// Sansevieria: espadas altas con el filo amarillo.
const ESPADAS = [
  [39, 12, 22, 12], [28, 34, 8, 11], [50, 28, 64, 11], [33, 4, 34, 13], [45, 18, 50, 12], [39, 44, 41, 12],
]
function Sansevieria({ v }) {
  return (
    <Svg w={78} h={162}>
      {ESPADAS.map(([pie, arriba, punta, a], i) => {
        const b = 122, c = i % 2 ? '#4c7350' : '#3a5e42'
        const medio = (pie + punta) / 2 + (punta - pie) * 0.1, ym = (b + arriba) / 2
        const hoja = k => `M${pie - a / 2 + k} ${b}C${medio - a / 2 - 1 + k} ${ym + 18} ${medio - a / 2 + k} ${ym - 14} ${punta} ${arriba + k * 2.4}C${medio + a / 2 + 2 - k} ${ym - 14} ${medio + a / 2 + 1 - k} ${ym + 18} ${pie + a / 2 - k} ${b}Z`
        return (
          <G key={i} a={`deco-mece 1700ms ${i * 60}ms ease-in-out`} o={`${pie}px 122px`} r={i % 2 ? 6 : -6}>
            <path d={hoja(0)} fill="#c9c069" />
            <path d={hoja(1.7)} fill={c} />
            {[0.25, 0.4, 0.55, 0.7].map(t => {
              const y = b + (arriba - b) * t, x = pie + (punta - pie) * t * (0.75 + t * 0.25)
              return <path key={t} d={`M${x - a * 0.3} ${y}q${a * 0.15} -3 ${a * 0.3} 0t${a * 0.3} 0`} fill="none" stroke="rgba(190,215,170,.4)" strokeWidth="1.3" />
            })}
          </G>
        )
      })}
      <Maceta x={16} y={116} a={46} h={46} v={v + 1} />
    </Svg>
  )
}

// Helecho: frondas en arco con sus hojuelas, calculadas una vez.
const FRONDAS = (() => {
  const f = n => n.toFixed(1)
  return [
    [8, 78, 34, 22], [122, 76, 98, 20], [20, 40, 48, 12], [112, 42, 84, 10], [2, 56, 30, 10],
    [128, 54, 100, 8], [44, 14, 58, 20], [86, 12, 74, 20], [66, 4, 64, 24], [26, 90, 44, 40], [104, 92, 88, 40],
  ].map(([x, y, cx, cy], k) => {
    const x0 = 66, y0 = 70
    let hojas = '', tallo = `M${x0} ${y0}Q${cx} ${cy} ${x} ${y}`
    for (let i = 3; i <= 20; i++) {
      const t = i / 20, u = 1 - t
      const px = u * u * x0 + 2 * u * t * cx + t * t * x, py = u * u * y0 + 2 * u * t * cy + t * t * y
      const dx = 2 * u * (cx - x0) + 2 * t * (x - cx), dy = 2 * u * (cy - y0) + 2 * t * (y - cy)
      const l = Math.hypot(dx, dy) || 1, tx = dx / l, ty = dy / l
      const L = 9.5 * Math.sin(Math.PI * (0.18 + t * 0.78)) + 1.5
      for (const s of [1, -1]) {
        const ex = px + (-ty * s) * L + tx * L * 0.55, ey = py + (tx * s) * L + ty * L * 0.55
        hojas += `M${f(px - tx * 1.6)} ${f(py - ty * 1.6)}Q${f((px + ex) / 2 - tx * 2.4)} ${f((py + ey) / 2 - ty * 2.4)} ${f(ex)} ${f(ey)}Q${f((px + ex) / 2 + tx * 2.2)} ${f((py + ey) / 2 + ty * 2.2)} ${f(px + tx * 1.6)} ${f(py + ty * 1.6)}Z`
      }
    }
    return { hojas, tallo, c: ['#3c6a3f', '#4f8049', '#6a9a55'][k % 3] }
  })
})()
function Helecho({ v }) {
  return (
    <Svg w={132} h={112}>
      {FRONDAS.slice(0, 9).map((x, i) => <G key={i} a={`deco-mece 1600ms ${i * 45}ms ease-in-out`} o="66px 70px" r={i % 2 ? 7 : -7}><path d={x.tallo} fill="none" stroke="#345c35" strokeWidth="1.3" /><path d={x.hojas} fill={x.c} /></G>)}
      <Maceta x={45} y={68} a={42} h={44} v={v + 2} />
      {FRONDAS.slice(9).map((x, i) => <G key={i} a={`deco-mece 1600ms ${i * 45}ms ease-in-out`} o="66px 70px" r={i % 2 ? 7 : -7}><path d={x.tallo} fill="none" stroke="#345c35" strokeWidth="1.3" /><path d={x.hojas} fill={x.c} /></G>)}
    </Svg>
  )
}

function Cactus({ v }) {
  return (
    <Svg w={50} h={74}>
      <G a="deco-baila 1500ms ease-in-out" o="25px 50px">
      <path d="M18 50V20Q18 8 25 8Q32 8 32 20V50Z" fill="#5c8a5a" />
      <path d="M18 36H13Q8 36 8 30V25Q8 21.5 11 21.5Q14 21.5 14 25V29H18ZM32 32H36V22Q36 18 39 18Q42 18 42 22V32Q42 39 36 39H32Z" fill="#5c8a5a" />
      <path d="M27 8.4Q32 10 32 20V50H27ZM36 39H32V36Q39 36 39 30V18Q42 18 42 22V32Q42 39 36 39Z" fill="rgba(10,35,20,.2)" />
      <path d="M22 13V48M27.5 11V48" stroke="rgba(225,240,205,.4)" strokeWidth="1" strokeDasharray="1.2 4" strokeLinecap="round" />
      <G a="deco-florece 1500ms ease-in-out" o="25px 8px"><path d="M25 8C21 7 20 3 22 1.5C23 3 24 3.4 25 1C26 3.4 27 3 28 1.5C30 3 29 7 25 8Z" fill="#d9738a" /></G>
      </G>
      <Maceta x={10} y={46} a={30} h={28} v={v} />
    </Svg>
  )
}

function Suculenta({ v }) {
  const anillo = (n, r, a, l, c, giro) => Array.from({ length: n }, (_, i) => {
    const g = -90 + (i - (n - 1) / 2) * (190 / n) + giro
    return <path key={`${r}-${i}`} transform={`translate(25 25) rotate(${g}) translate(${r} 0)`} d={`M0 0C${l * 0.2} ${-a} ${l * 0.75} ${-a} ${l} 0C${l * 0.75} ${a} ${l * 0.2} ${a} 0 0Z`} fill={c} />
  })
  return (
    <Svg w={50} h={46}>
      <G a="deco-abre 1300ms 270ms ease-in-out" o="25px 25px">{anillo(9, 3, 4.6, 19, '#6d9484', 0)}</G>
      <G a="deco-abre 1300ms 180ms ease-in-out" o="25px 25px">{anillo(7, 2, 4.4, 15, '#8fb5a0', 6)}</G>
      <G a="deco-abre 1300ms 90ms ease-in-out" o="25px 25px">{anillo(5, 1, 3.8, 11, '#b4d0b6', 0)}</G>
      <G a="deco-abre 1300ms 0ms ease-in-out" o="25px 25px">{anillo(3, 0, 3, 7.5, '#dcb7b0', 0)}</G>
      <Maceta x={9} y={23} a={32} h={23} v={v + 1} />
    </Svg>
  )
}

// Un jarrón de cristal con flores secas.
const JARRONES = ['#8a5a2c', '#3f5f63', '#6d3a44']
function Flores({ v }) {
  const c = JARRONES[v % JARRONES.length]
  const espigas = [[34, 70, 14, 22, '#c9a877'], [36, 70, 30, 6, '#dcc39a'], [38, 70, 52, 12, '#c9a877'], [40, 70, 62, 34, '#dcc39a']]
  const ramas = [[35, 72, 6, 46], [37, 72, 42, 26], [38, 72, 66, 56]]
  return (
    <Svg w={72} h={140}>
      {ramas.map(([x, y, a, b], i) => (
        <G key={i} a={`deco-mece 1700ms ${i * 70}ms ease-in-out`} o="37px 72px" r={i % 2 ? 6 : -6}>
          <path d={`M${x} ${y}Q${(x + a) / 2} ${(y + b) / 2 + 6} ${a} ${b}`} fill="none" stroke="#7d7a52" strokeWidth="1.2" />
          {Array.from({ length: 8 }, (_, k) => {
            const t = k / 9
            return <circle key={k} cx={a + (x - a) * t * 0.75 + (k % 2 ? 2.6 : -2.6)} cy={b + (y - b) * t * 0.75} r={2.5 - t} fill={['#9b7fb0', '#b598c4', '#c98a6a'][i]} />
          })}
        </G>
      ))}
      {espigas.map(([x, y, a, b, col], i) => (
        <G key={i} a={`deco-mece 1700ms ${i * 70}ms ease-in-out`} o="37px 72px" r={i % 2 ? 6 : -6}>
          <path d={`M${x} ${y}Q${(x + a) / 2 + 2} ${(y + b) / 2} ${a} ${b + 14}`} fill="none" stroke="#a08a58" strokeWidth="1.2" />
          <path transform={`rotate(${(a - 37) * 0.9} ${a} ${b + 14})`} d={`M${a} ${b + 34}C${a - 8} ${b + 24} ${a - 6} ${b + 6} ${a} ${b - 4}C${a + 6} ${b + 6} ${a + 8} ${b + 24} ${a} ${b + 34}Z`} fill={col} />
          <path transform={`rotate(${(a - 37) * 0.9} ${a} ${b + 14})`} d={`M${a} ${b + 34}V${b + 2}M${a} ${b + 24}l-4 -6M${a} ${b + 24}l4 -6M${a} ${b + 15}l-3.5 -6M${a} ${b + 15}l3.5 -6`} stroke="rgba(110,75,30,.4)" strokeWidth=".9" fill="none" />
        </G>
      ))}
      {[[14, 42, -8, '#b598c4'], [30, 30, -14, '#dcc39a'], [46, 34, 12, '#9b7fb0'], [58, 50, 8, '#c98a6a'], [38, 24, 18, '#c9a877']].map(([x, y, dx, col], i) => (
        <G key={`p${i}`} oculto a={`deco-cae 1500ms ${i * 130}ms ease-in`} o={`${x}px ${y}px`} x={dx}><ellipse cx={x} cy={y} rx="3.4" ry="2" fill={col} /></G>
      ))}
      <path d="M30 70H44V84C56 90 60 102 58 118C57 130 52 140 46 140H28C22 140 17 130 16 118C14 102 18 90 30 84Z" fill={c} />
      <path d="M40 70H44V84C56 90 60 102 58 118C57 130 52 140 46 140H40C50 128 50 96 40 86Z" fill={SOMBRA} />
      <path d="M23 98C21 106 21 116 24 126" stroke={BRILLO} strokeWidth="3" strokeLinecap="round" fill="none" />
      <rect x="28" y="67" width="18" height="5" rx="2.5" fill={c} /><rect x="28" y="67" width="18" height="2" rx="1" fill={BRILLO} />
    </Svg>
  )
}

// ── Luz ─────────────────────────────────────────────────────────────────
function Palmatoria({ encendida }) {
  return (
    <span className="relative block h-full w-full">
      <span className="absolute" style={{ left: '28%', top: 0, width: '46%', height: '82%' }}>
        <DibujoVela alto={26} encendida={encendida} className="h-full w-full" />
      </span>
      <span className="absolute inset-0">
        <Svg w={52} h={78}>
          <path d="M18 60H34V65H18Z" fill={LATON} /><path d="M27 60H34V65H27Z" fill={SOMBRA} />
          <circle cx="46.5" cy="67" r="4" fill="none" stroke={LATON_O} strokeWidth="2.2" />
          <path d="M3 66H49Q47 76 38 78H14Q5 76 3 66Z" fill={LATON} />
          <path d="M28 66H49Q47 76 38 78H28Z" fill={SOMBRA} />
          <rect x="2" y="64.5" width="48" height="3" rx="1.5" fill={LATON_C} />
        </Svg>
      </span>
    </span>
  )
}

// Tres velas gruesas, de distinto alto, sobre una tabla.
function Velas({ encendida }) {
  return (
    <span className="relative block h-full w-full">
      {[[2, 64, 27], [33, 80, 33], [66, 56, 22]].map(([x, h, cera], i) => (
        <span key={i} className="absolute" style={{ left: `${x}%`, bottom: '6%', width: '32%', height: `${h + 14}%` }}>
          <svg {...deco} viewBox="0 0 24 60" preserveAspectRatio="xMidYMax meet" className="block h-full w-full overflow-visible">
            <rect x="2" y={60 - cera - 8} width="20" height={cera + 8} rx="2" fill="var(--ev-cera)" />
            <path d={`M15 ${60 - cera - 8}H20Q22 ${60 - cera - 8} 22 ${60 - cera - 6}V60H15Z`} fill="var(--ev-cera-sombra)" />
            <ellipse cx="12" cy={60 - cera - 7} rx="9" ry="2" fill="var(--ev-cera-sombra)" />
            <path d={`M12 ${60 - cera - 7}v-4`} stroke="var(--ev-mecha)" strokeWidth="1.1" strokeLinecap="round" />
            <g style={{ opacity: encendida ? 1 : 0, transition: 'opacity 220ms ease-out' }}>
              <g className="ev-llama" style={{ animationDelay: `${-i * 0.55}s` }}>
                <path transform={`translate(12 ${60 - cera - 10})`} d="M0 0C-3.4 -3 -2.4 -8 0 -13C2.4 -8 3.4 -3 0 0Z" fill="var(--ev-llama)" />
                <path transform={`translate(12 ${60 - cera - 10.4})`} d="M0 0C-1.6 -2 -1.2 -4.6 0 -7.4C1.2 -4.6 1.6 -2 0 0Z" fill="var(--ev-llama-centro)" />
              </g>
            </g>
          </svg>
        </span>
      ))}
      <span className="absolute inset-x-0 bottom-0" style={{ height: '8%' }}>
        <svg {...deco} viewBox="0 0 80 6" preserveAspectRatio="none" className="block h-full w-full"><rect width="80" height="6" rx="2" fill="#4a2f1d" /><rect width="80" height="1.8" rx=".9" fill="rgba(255,225,180,.3)" /></svg>
      </span>
    </span>
  )
}

const TULIPAS = [['#2f6b4a', '#58a37a'], ['#a8662a', '#e0a050'], ['#335a86', '#6c98c8'], ['#8a3038', '#c8646a']]
function Banquero({ v, encendida }) {
  const [apagada, viva] = TULIPAS[v % TULIPAS.length]
  return (
    <Svg w={112} h={124}>
      <path d="M53 40H59V112H53Z" fill={LATON} /><path d="M56.5 40H59V112H56.5Z" fill={SOMBRA} />
      <ellipse cx="56" cy="78" rx="5.5" ry="4" fill={LATON} /><ellipse cx="56" cy="77" rx="5" ry="1.6" fill={LATON_C} />
      <path d="M28 117Q30 110 50 109H62Q82 110 84 117V124H28Z" fill={LATON} />
      <path d="M58 109H62Q82 110 84 117V124H58Z" fill={SOMBRA} />
      <path d="M30 116Q36 111.5 50 111" stroke={LATON_C} strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <G a="deco-tiron 420ms ease-out"><path d="M72 36V60" stroke={LATON_C} strokeWidth="1" strokeDasharray="1.4 1.6" /><circle cx="72" cy="62" r="2.2" fill={LATON} /></G>
      {/* La luz que sale por debajo de la tulipa */}
      <path d="M14 40H98L106 74H6Z" fill="rgba(255,214,130,.3)" style={{ opacity: encendida ? 1 : 0, transition: 'opacity 300ms ease-out' }} />
      <path d="M6 40C8 20 24 8 40 8H72C88 8 104 20 106 40Z" fill={apagada} />
      <path d="M6 40C8 20 24 8 40 8H72C88 8 104 20 106 40Z" fill={viva} style={{ opacity: encendida ? 1 : 0, transition: 'opacity 300ms ease-out' }} />
      <path d="M78 8.6C90 11 104 22 106 40H88C88 26 84 15 78 8.6Z" fill={SOMBRA} />
      <path d="M16 32C19 22 28 14 40 13" stroke="rgba(255,255,255,.5)" strokeWidth="3" strokeLinecap="round" fill="none" />
      <rect x="4" y="38" width="104" height="4" rx="2" fill={LATON} /><rect x="4" y="38" width="104" height="1.6" rx=".8" fill={LATON_C} />
      <path d="M50 8Q50 2 56 2Q62 2 62 8Z" fill={LATON} /><circle cx="56" cy="2" r="2" fill={LATON_C} />
    </Svg>
  )
}

const FAROLES = ['#2b2926', '#7d5a2a', '#3a4a42']
function Farol({ v, encendida }) {
  const c = FAROLES[v % FAROLES.length]
  return (
    <Svg w={54} h={98}>
      <G a="deco-mece 1300ms ease-in-out" o="27px 98px" r={4}>
      <path d="M17 14Q17 2 27 2Q37 2 37 14" fill="none" stroke={c} strokeWidth="2.4" />
      <path d="M22 13H32V18H22Z" fill={c} /><path d="M8 32L19 18H35L46 32Z" fill={c} /><path d="M30 18H35L46 32H33Z" fill="rgba(0,0,0,.25)" />
      <rect x="11" y="32" width="32" height="54" fill="rgba(255,235,190,.16)" />
      <rect x="11" y="32" width="32" height="54" fill="rgba(255,190,90,.34)" style={{ opacity: encendida ? 1 : 0, transition: 'opacity 300ms ease-out' }} />
      <rect x="21" y="64" width="12" height="22" rx="1.5" fill="var(--ev-cera)" /><rect x="28" y="64" width="5" height="22" fill="var(--ev-cera-sombra)" />
      <g style={{ opacity: encendida ? 1 : 0, transition: 'opacity 220ms ease-out' }}><g className="ev-llama">
        <path d="M27 63C23 59.5 24.2 53 27 47C29.8 53 31 59.5 27 63Z" fill="var(--ev-llama)" /><path d="M27 62.4C25.2 60 25.6 57 27 54C28.4 57 28.8 60 27 62.4Z" fill="var(--ev-llama-centro)" />
      </g></g>
      <path d="M15 38V78" stroke="rgba(255,255,255,.4)" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M9 32H13V86H9ZM41 32H45V86H41Z" fill={c} /><rect x="7" y="31" width="40" height="3.4" rx="1" fill={c} />
      <path d="M6 86H48V93H50V98H4V93H6Z" fill={c} /><path d="M6 86H48V87.6H6Z" fill={BRILLO} />
      </G>
    </Svg>
  )
}

// ── Libros y sujetalibros ───────────────────────────────────────────────
const PALETAS = [
  ['#6b2a2a', '#2f4a3c', '#c2a06a', '#2c3c5a', '#7a4a26'],
  ['#31506b', '#a4572f', '#e0d2b4', '#4d3a5c', '#3c5a3e'],
  ['#8a6a3a', '#3a2c25', '#7c3b45', '#4a6a66', '#d0bc92'],
]
// Pila de libros tumbados, vistos por el lomo. [x, ancho, grueso]
// `vaiven`: cuánto se corre cada uno al tocar la pila.
function Pila({ v, libros, w, h, vaiven }) {
  const p = PALETAS[v % PALETAS.length]
  let y = h
  return (
    <Svg w={w} h={h}>
      {libros.map(([x, a, g], i) => {
        y -= g
        const claro = ['#c2a06a', '#e0d2b4', '#d0bc92'].includes(p[i % 5])
        const hilo = claro ? 'rgba(80,45,15,.55)' : 'rgba(240,208,140,.75)'
        return (
          <G key={i} a={`deco-desliza 1300ms ${i * 50}ms ease-in-out`} x={vaiven[i]}>
            <rect x={x} y={y} width={a} height={g - 0.6} rx="2.4" fill={p[i % 5]} />
            <path d={`M${x + 7} ${y}V${y + g - 0.6}M${x + 10} ${y}V${y + g - 0.6}M${x + a - 10} ${y}V${y + g - 0.6}M${x + a - 7} ${y}V${y + g - 0.6}`} stroke={hilo} strokeWidth="1" />
            <rect x={x + a * 0.3} y={y + g / 2 - 1.5} width={a * 0.4} height="2.4" rx="1.2" fill={hilo} />
            <rect x={x + 1} y={y + 0.8} width={a - 2} height={g * 0.22} rx="1.2" fill={BRILLO} />
            <rect x={x} y={y + g * 0.68} width={a} height={g * 0.32 - 0.6} rx="2" fill={SOMBRA} />
          </G>
        )
      })}
    </Svg>
  )
}
const Tumbados = ({ v }) => <Pila v={v} w={124} h={54} vaiven={[0, 17, -5]} libros={[[0, 122, 20], [8, 108, 15], [4, 112, 18]]} />
const Torre = ({ v }) => <Pila v={v + 1} w={116} h={96} vaiven={[0, 3, 6, 10, 14]} libros={[[0, 114, 22], [6, 106, 16], [2, 104, 20], [12, 92, 14], [6, 98, 23]]} />

const MARMOLES = ['#2f4a41', '#e2dbcd', '#4a2f2a', '#2b2d33']
function Sujetalibros({ v }) {
  return (
    <Svg w={58} h={92}>
      <path d="M0 4Q0 0 4 0H9Q12 0 12 4C12 48 26 74 54 78Q58 79 58 83V92H0Z" fill={MARMOLES[v % MARMOLES.length]} />
      <path d="M3 20C6 40 4 60 14 88M2 56C10 66 24 76 32 90" stroke="rgba(255,255,255,.22)" strokeWidth="1.1" fill="none" />
      <path d="M0 86H58V92H0Z" fill={SOMBRA} /><path d="M2 4V80" stroke={BRILLO} strokeWidth="2" strokeLinecap="round" />
      <G a="deco-rueda 2000ms ease-in-out" o="35px 54px">
      <circle cx="35" cy="54" r="16" fill={LATON} />
      <path d="M46.3 42.7A16 16 0 0 1 23.7 65.3A20 20 0 0 0 46.3 42.7Z" fill={LATON_O} opacity=".7" />
      <ellipse cx="29.5" cy="47" rx="5" ry="3.4" transform="rotate(-38 29.5 47)" fill="#fbeab8" />
      </G>
    </Svg>
  )
}

const BUHOS = ['#a77b52', '#5f7d86', '#d9cbb0']
function Buho({ v }) {
  const c = BUHOS[v % BUHOS.length]
  return (
    <Svg w={54} h={78}>
      <G a="deco-bota 1800ms ease-in-out" o="27px 78px">
      <path d="M6 10Q4 4 8 4Q14 6 18 9Q27 6 36 9Q40 6 46 4Q50 4 48 10Q52 18 51 34C51 58 44 76 27 76C10 76 3 58 3 34Q2 18 6 10Z" fill={c} />
      <path d="M14 34Q27 28 40 34C43 50 38 70 27 70C16 70 11 50 14 34Z" fill="rgba(255,246,224,.42)" />
      {[42, 50, 58].map((y, i) => <path key={y} d={`M${17 + i} ${y}q2.8 4 5.6 0t5.6 0t5.6 0`} fill="none" stroke="rgba(60,35,15,.4)" strokeWidth="1.3" />)}
      {[['M3 34C6 30 12 40 12 54Q12 62 9 64C4 56 3 44 3 34Z', '5px 35px', 48], ['M51 34C48 30 42 40 42 54Q42 62 45 64C50 56 51 44 51 34Z', '49px 35px', -48]].map(([d, o, r]) => (
        <G key={o} a="deco-aletea 1000ms 800ms ease-in-out" o={o} r={r}><path d={d} fill={c} /><path d={d} fill={SOMBRA} /></G>
      ))}
      <circle cx="17" cy="21" r="9" fill="#f6ecd4" /><circle cx="37" cy="21" r="9" fill="#f6ecd4" />
      <G a="deco-mira 1800ms ease-in-out">
      <circle cx="18" cy="21" r="4.8" fill="#2a1d13" /><circle cx="36" cy="21" r="4.8" fill="#2a1d13" />
      <circle cx="19.6" cy="19.3" r="1.5" fill="#fff" /><circle cx="37.6" cy="19.3" r="1.5" fill="#fff" />
      </G>
      <G oculto a="deco-parpadea 1800ms linear" o="27px 12px"><circle cx="17" cy="21" r="9.2" fill={c} /><circle cx="37" cy="21" r="9.2" fill={c} /><path d="M9 23Q17 28 25 23M29 23Q37 28 45 23" stroke="rgba(40,22,10,.6)" strokeWidth="1.4" fill="none" /></G>
      <path d="M27 23L23.6 28Q27 34 30.4 28Z" fill="#d99a3d" />
      <path d="M16 78Q16 73 20 73Q24 73 24 78ZM30 78Q30 73 34 73Q38 73 38 78Z" fill="#d99a3d" />
      </G>
    </Svg>
  )
}

// ── Objetos ─────────────────────────────────────────────────────────────
const MARES = [['#7fa3a0', '#d8c68e'], ['#3f6076', '#c9a866'], ['#d9c79c', '#9a6b3c']]
// Las tierras van en una tira que se repite y corre por detrás de un círculo:
// así gira de verdad. El recorte es de CSS (un <clipPath> necesitaría un id).
const VUELTA = 80
function Globo({ v }) {
  const [mar, tierra] = MARES[v % MARES.length]
  return (
    <span className="relative block h-full w-full">
      <span className="absolute inset-0">
        <Svg w={90} h={122}>
          <path d="M22 118Q24 108 40 107V90H50V107Q66 108 68 118V122H22Z" fill="#6b4327" /><path d="M46 90H50V107Q66 108 68 118V122H46Z" fill={SOMBRA} />
          <path d="M57.7 8.6A43 43 0 0 1 28.3 89.4" fill="none" stroke={LATON_O} strokeWidth="4.4" strokeLinecap="round" />
          <path d="M57.7 8.6A43 43 0 0 1 28.3 89.4" fill="none" stroke={LATON_C} strokeWidth="1.3" strokeLinecap="round" />
        </Svg>
      </span>
      <span
        className="absolute isolate block overflow-hidden rounded-full"
        style={{ left: `${6 / 0.9}%`, top: `${12 / 1.22}%`, width: `${74 / 0.9}%`, height: `${74 / 1.22}%`, background: mar, transform: 'rotate(20deg)' }}
      >
        <svg {...deco} viewBox={`6 12 ${VUELTA * 4} 74`} className="deco-g absolute left-0 top-0 block h-full max-w-none" style={{ width: `${VUELTA * 400 / 74}%`, '--g': 'deco-gira 3200ms cubic-bezier(.3, .1, .2, 1)' }}>
          {[0, 1, 2, 3].map(n => (
            <g key={n} transform={`translate(${n * VUELTA} 0)`} fill={tierra}>
              <path d="M18 28C26 18 36 20 40 25C44 30 38 33 36 38C34 43 28 40 25 46C22 51 27 54 31 58C36 63 32 70 30 78C24 74 25 66 22 60C16 54 8 52 8 44C9 37 13 32 18 28Z" />
              <path d="M50 24C58 18 68 24 73 32C78 40 79 46 78 52C73 50 70 46 66 48C62 50 66 56 64 62C61 70 56 74 53 68C51 62 54 58 50 54C45 51 44 45 48 41C51 38 47 33 46 30C46 27 48 25 50 24Z" />
            </g>
          ))}
        </svg>
        <svg {...deco} viewBox="6 12 74 74" className="absolute inset-0 block h-full w-full">
          <path d="M43 12V86M8 37Q43 45 78 37M8 61Q43 69 78 61M43 12Q18 49 43 86M43 12Q68 49 43 86" fill="none" stroke="rgba(60,35,15,.2)" strokeWidth="1" />
        </svg>
      </span>
      <span className="absolute inset-0">
        <Svg w={90} h={122}>
          <path d="M68 22A37 37 0 0 1 20 78A44 44 0 0 0 68 22Z" fill={SOMBRA} />
          <ellipse cx="27" cy="29" rx="8" ry="5" transform="rotate(-42 27 29)" fill="rgba(255,255,255,.4)" />
          <circle cx="56" cy="13" r="3" fill={LATON} /><circle cx="30" cy="85" r="3" fill={LATON} />
        </Svg>
      </span>
    </span>
  )
}

const MADERAS = ['#6b4327', '#3b281c', '#a3713f']
function RelojDeArena({ v }) {
  const c = MADERAS[v % MADERAS.length]
  return (
    <Svg w={46} h={74}>
      <G a="deco-voltea 2800ms ease-in-out" o="23px 37px">
      <path d="M11 8H35C36 24 26 30 26 37C26 44 36 50 35 66H11C10 50 20 44 20 37C20 30 10 24 11 8Z" fill="rgba(225,238,236,.42)" />
      <G a="deco-vacia 2800ms linear" o="23px 36px"><path d="M13.5 19H32.5C30 28 25 31 24 36H22C21 31 16 28 13.5 19Z" fill="#e0b76a" /></G>
      <G a="deco-chorro 2800ms linear"><path d="M22.6 36H23.4V58H22.6Z" fill="#e0b76a" /></G>
      <G a="deco-seva 2800ms linear"><path d="M12.4 66C13 60 19 55 23 53C27 55 33 60 33.6 66Z" fill="#e0b76a" /><path d="M23 53C27 55 33 60 33.6 66H25Z" fill="rgba(120,70,10,.25)" /></G>
      {/* La que se va juntando abajo, que al dar la vuelta es la de arriba, y
          el montoncito que queda al otro lado: así acaba como empezó. */}
      <G oculto a="deco-llena 2800ms linear" o="23px 55px"><path d="M32.5 55H13.5C16 46 21 43 22 38H24C25 43 30 46 32.5 55Z" fill="#e0b76a" /></G>
      <G oculto a="deco-resto 2800ms linear"><path d="M33.6 8C33 14 27 19 23 21C19 19 13 14 12.4 8Z" fill="#e0b76a" /></G>
      <path d="M14 12C14 20 17 25 20 29" stroke="rgba(255,255,255,.75)" strokeWidth="1.8" strokeLinecap="round" fill="none" />
      <path d="M5 8H8.4V66H5ZM37.6 8H41V66H37.6Z" fill={c} /><circle cx="6.7" cy="37" r="2.6" fill={c} /><circle cx="39.3" cy="37" r="2.6" fill={c} />
      <rect x="1" y="2" width="44" height="7" rx="2" fill={c} /><rect x="1" y="65" width="44" height="9" rx="2" fill={c} />
      <path d="M2 3H44V4.8H2ZM2 66H44V67.8H2Z" fill={BRILLO} /><path d="M28 2H43Q45 2 45 4V7Q45 9 43 9H28ZM28 65H43Q45 65 45 67V72Q45 74 43 74H28Z" fill={SOMBRA} />
      </G>
    </Svg>
  )
}

// Da la hora de verdad.
function Reloj({ v }) {
  const [ahora, setAhora] = useState(() => new Date())
  useEffect(() => { const id = setInterval(() => setAhora(new Date()), 30000); return () => clearInterval(id) }, [])
  const m = ahora.getMinutes(), hh = (ahora.getHours() % 12) * 30 + m / 2
  const c = MADERAS[v % MADERAS.length]
  return (
    <Svg w={76} h={84}>
      <path d="M9 78V38A29 29 0 0 1 67 38V78Z" fill={c} /><path d="M50 12A29 29 0 0 1 67 38V78H50Z" fill={SOMBRA} />
      <path d="M12 76V38A26 26 0 0 1 38 12" stroke={BRILLO} strokeWidth="2" fill="none" />
      <rect x="3" y="75" width="70" height="9" rx="2" fill={c} /><rect x="3" y="75" width="70" height="2.2" rx="1" fill={BRILLO} />
      <circle cx="38" cy="40" r="21.5" fill={LATON} /><circle cx="38" cy="40" r="18.5" fill="#f5ead0" />
      {Array.from({ length: 12 }, (_, i) => <path key={i} d={i % 3 ? 'M38 24.4V26.2' : 'M38 23.6V27'} transform={`rotate(${i * 30} 38 40)`} stroke="#3a2615" strokeWidth={i % 3 ? 1 : 1.8} />)}
      <G a="deco-vuelta 2200ms cubic-bezier(.5, 0, .2, 1)" o="38px 40px" r={360}><path d="M38 41.5V30.5" transform={`rotate(${hh} 38 40)`} stroke="#2a1d13" strokeWidth="2.4" strokeLinecap="round" /></G>
      <G a="deco-vuelta 2200ms cubic-bezier(.5, 0, .2, 1)" o="38px 40px" r={1080}><path d="M38 42.5V26.5" transform={`rotate(${m * 6} 38 40)`} stroke="#2a1d13" strokeWidth="1.5" strokeLinecap="round" /></G><circle cx="38" cy="40" r="2" fill={LATON_O} />
      <path d="M26 69H50" stroke={LATON} strokeWidth="1.6" strokeLinecap="round" /><G a="deco-desliza 2200ms ease-in-out" x={10}><circle cx="38" cy="69" r="2.4" fill={LATON_C} /></G>
    </Svg>
  )
}

const TAZAS = ['#e8dcc4', '#7c3b34', '#466a72', '#3c5a3e']
function Taza({ v }) {
  return (
    <Svg w={60} h={56}>
      <path className="deco-vapor" d="M20 20C16 15 24 12 20 5M30 18C26 12 34 9 30 1" fill="none" stroke="rgba(255,248,235,.6)" strokeWidth="2.2" strokeLinecap="round" />
      <G oculto a="deco-corazon 1900ms ease-out" o="25px 14px"><path d="M25 21C17 15 14 11 16.5 7C19 4 23.5 5 25 9C26.5 5 31 4 33.5 7C36 11 33 15 25 21Z" fill="#f0a3a0" /></G>
      <G a="deco-mece 1200ms ease-in-out" o="25px 56px" r={5}>
      <path d="M41 30H46Q53 30 53 36Q53 43 44 43H39" fill="none" stroke={TAZAS[v % TAZAS.length]} strokeWidth="3.6" />
      <path d="M8 24H42V36Q42 50 31 50H19Q8 50 8 36Z" fill={TAZAS[v % TAZAS.length]} /><path d="M31 24H42V36Q42 50 31 50H27Q33 44 31 24Z" fill={SOMBRA} />
      <ellipse cx="25" cy="24" rx="17" ry="3" fill="#5b351c" /><path d="M8 24A17 3 0 0 1 42 24" fill="none" stroke={BRILLO} strokeWidth="1.2" />
      <path d="M12 30V38" stroke="rgba(255,255,255,.45)" strokeWidth="2" strokeLinecap="round" />
      <path d="M1 50H49Q47 56 40 56H10Q3 56 1 50Z" fill={TAZAS[v % TAZAS.length]} /><path d="M27 50H49Q47 56 40 56H27Z" fill={SOMBRA} />
      </G>
    </Svg>
  )
}

// Un gato dormido, hecho un ovillo.
const GATOS = [['#c9803f', '#a4602a', '#f0d9b8'], ['#77777c', '#58585e', '#d8d5d0'], ['#2e2a2b', '#1f1c1d', '#4a4446'], ['#e6d8c2', '#b98d5e', '#fbf4e6']]
function Gato({ v }) {
  const [c, o, b] = GATOS[v % GATOS.length]
  return (
    <Svg w={112} h={58}>
      <g className="deco-respira">
        <path d="M6 44C4 22 28 4 60 4C92 4 110 24 108 44C107 54 100 58 90 58H22C12 58 7 54 6 44Z" fill={c} />
        <path d="M50 4.6L54 16M62 4L65 16M74 5.6L75 17M86 10L84 20" stroke={o} strokeWidth="4" strokeLinecap="round" />
        <path d="M96 18C108 28 112 50 100 56C98 57.6 94 58 90 58H60C88 56 100 40 96 18Z" fill={SOMBRA} />
      </g>
      <G a="deco-cola 2600ms ease-in-out" o="102px 46px">
      <path d="M102 46C106 58 88 58 70 57L44 56" fill="none" stroke={o} strokeWidth="9" strokeLinecap="round" />
      <path d="M50 56.2L44 56" stroke={b} strokeWidth="9" strokeLinecap="round" />
      </G>
      <G a="deco-cabeza 2600ms ease-in-out" o="27px 58px">
      <path d="M8 40L7 22Q7 19.6 9.4 21L19 27Q27 24.6 35 27L44 20.6Q46.4 19.4 46.4 22L46 40C46 52 38 58 27 58C16 58 8 52 8 40Z" fill={c} />
      <path d="M10.4 25.4L11 33L16.6 28.8ZM43.2 24.8L42.8 33L37 28.8Z" fill={b} opacity=".8" />
      <path d="M23.4 26V31M27 25.6V32M30.6 26V31" stroke={o} strokeWidth="1.9" strokeLinecap="round" />
      <ellipse cx="27" cy="48.6" rx="8" ry="5.6" fill={b} />
      <G a="deco-dormido 2600ms linear"><path d="M14 41Q17.4 44.4 21 41M33 41Q36.6 44.4 40 41" fill="none" stroke="#241712" strokeWidth="1.6" strokeLinecap="round" /></G>
      <G oculto a="deco-despierto 2600ms linear" o="27px 41px">
        <ellipse cx="17.5" cy="41" rx="4.3" ry="4" fill="#d9d06a" /><ellipse cx="36.5" cy="41" rx="4.3" ry="4" fill="#d9d06a" />
        <ellipse cx="17.5" cy="41" rx="1.5" ry="3.3" fill="#1c1210" /><ellipse cx="36.5" cy="41" rx="1.5" ry="3.3" fill="#1c1210" />
        <circle cx="18.6" cy="39.4" r=".9" fill="#fff" /><circle cx="37.6" cy="39.4" r=".9" fill="#fff" />
      </G>
      <G oculto a="deco-relame 2600ms ease-in-out" o="27px 48px"><path d="M24.2 49.2H29.8V51.4Q29.8 54.2 27 54.2Q24.2 54.2 24.2 51.4Z" fill="#e58b90" /><path d="M27 49.6V52" stroke="#b9575f" strokeWidth=".8" /></G>
      <path d="M25.2 45.4H28.8L27 47.6Z" fill="#c9737a" /><path d="M27 47.6V49M27 49Q25 51 23.4 49.6M27 49Q29 51 30.6 49.6" fill="none" stroke="#241712" strokeWidth="1" strokeLinecap="round" />
      </G>
    </Svg>
  )
}

// Un cuadrito apoyado, con tres paisajes.
const PAISAJES = [['#e9c99a', '#6f8f84', '#3f5f52', '#f6eac9'], ['#2d3d5c', '#4c5f7c', '#1f2a40', '#f3e6bd'], ['#dba58e', '#9a5f58', '#5c3a44', '#fbe3c0']]
const MARCOS = [LATON, '#4a2f1d', '#d8ccb4']
function Cuadro({ v }) {
  const [cielo, lejos, cerca, astro] = PAISAJES[v % 3]
  const m = MARCOS[v % 3]
  return (
    <Svg w={72} h={92}>
      <rect x="0" y="0" width="72" height="92" rx="2" fill={m} /><path d="M0 0H72L66 6H6L6 86L0 92Z" fill={BRILLO} /><path d="M72 0V92H0L6 86H66V6Z" fill={SOMBRA} />
      <rect x="6" y="6" width="60" height="80" fill="#f3ead6" /><rect x="12" y="13" width="48" height="66" fill={cielo} />
      <G a="deco-ocaso 3000ms ease-in-out"><circle cx="45" cy="30" r="7" fill={astro} /></G>
      <path d="M12 52L26 36L36 48L47 40L60 54V79H12Z" fill={lejos} /><path d="M12 64Q26 54 38 62T60 60V79H12Z" fill={cerca} />
      <path d="M22 62V50M22 50l-4 7h8ZM22 54l-5 8h10Z" fill={cerca} stroke={cerca} strokeWidth="1" />
      <G oculto a="deco-noche 3000ms ease-in-out">
        <rect x="12" y="13" width="48" height="66" fill="rgba(14,16,44,.6)" />
        {[[19, 21], [30, 27], [40, 19], [52, 25], [24, 34], [47, 34], [55, 17]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="1" fill="#fff6d8" />)}
      </G>
      <path d="M12 79L34 13H46L24 79Z" fill="rgba(255,255,255,.12)" />
    </Svg>
  )
}

const MAQUINAS = ['#2f3d3a', '#7c3430', '#39506a', '#26211e']
function Maquina({ v }) {
  const c = MAQUINAS[v % MAQUINAS.length]
  return (
    <Svg w={118} h={92}>
      <G a="deco-carro 1900ms linear">
      <G oculto a="deco-papel 1900ms linear"><rect x="32" y="-5" width="54" height="10" rx="1" fill="#f6eedb" /></G>
      <rect x="32" y="0" width="54" height="44" rx="1" fill="#f6eedb" /><path d="M38 9H74M38 15H80M38 21H66" stroke="rgba(50,30,15,.45)" strokeWidth="1.5" strokeLinecap="round" />
      <rect x="10" y="30" width="98" height="11" rx="5.5" fill="#1d1a18" /><rect x="10" y="31.4" width="98" height="3" rx="1.5" fill="rgba(255,255,255,.18)" />
      <rect x="3" y="31" width="9" height="9" rx="2" fill={LATON} /><rect x="106" y="31" width="9" height="9" rx="2" fill={LATON} />
      <G oculto a="deco-escribe 1900ms linear" o="38px 27px"><path d="M38 27H78" stroke="rgba(50,30,15,.6)" strokeWidth="1.5" /></G>
      </G>
      <path d="M22 39H96L102 60H16Z" fill={c} /><path d="M16 58H102L114 86Q115 92 109 92H9Q3 92 4 86Z" fill={c} />
      <path d="M22 39H96L96.8 42H21.2ZM16 58H102L103 60.6H15Z" fill={BRILLO} /><rect x="43" y="46" width="32" height="7" rx="1.5" fill={LATON} /><path d="M48 49.5H70" stroke="rgba(60,35,10,.6)" strokeWidth="1.4" />
      {[[66, 24, 8], [73.5, 20, 9], [81, 16, 10]].map(([y, x, n]) => Array.from({ length: n }, (_, i) => (
        <G key={`${y}-${i}`} a={`deco-tecla 190ms ${((i * 7 + y * 5) % 17) * 85}ms ease-out`}><circle cx={x + i * ((118 - 2 * x) / (n - 1))} cy={y} r="2.7" fill="#f3e7cb" stroke="rgba(20,10,5,.55)" strokeWidth=".9" /></G>
      )))}
      <rect x="34" y="85" width="50" height="3.6" rx="1.8" fill="#f3e7cb" /><path d="M90 60H102L114 86Q115 92 109 92H96Z" fill={SOMBRA} />
    </Svg>
  )
}

function Botella({ v }) {
  const vela = ['#f5ecd6', '#b8493c', '#e0b76a'][v % 3]
  return (
    <Svg w={128} h={62}>
      <path d="M12 50H34V62H8ZM78 50H100L104 62H78Z" fill="#5a3820" /><path d="M8 58H104V62H8Z" fill="#6b4327" />
      <path d="M4 30C4 14 10 8 22 8H82C92 8 96 18 104 20H116V36H104C96 38 92 52 82 52H22C10 52 4 46 4 30Z" fill="rgba(190,222,214,.36)" />
      <G a="deco-desliza 2200ms ease-in-out" x={1.5}><path d="M7 38Q20 34 32 38T58 38T84 37Q92 36 94 41C90 47 86 50 82 50H22C13 50 8 46 7 38Z" fill="#4f8592" /></G>
      <G a="deco-navega 2400ms ease-in-out" o="47px 42px">
      <path d="M28 34H66L60 43H34Z" fill="#6b3f22" /><path d="M28 34H66L65 36H29Z" fill="rgba(255,225,180,.4)" />
      <path d="M40 34V13M52 34V11" stroke="#3d2716" strokeWidth="1.4" />
      <path d="M41 14Q49 18 48.6 24H41ZM41 25Q48 28 47.6 32H41ZM53 12Q62 17 61.6 24H53ZM53 25Q60.6 28 60 32H53ZM39 15L30 32H39Z" fill={vela} />
      <path d="M52 11l6 -1.6l-6 -1.4Z" fill="#b8493c" />
      </G>
      <path d="M14 16Q18 12 28 12H74" stroke="rgba(255,255,255,.65)" strokeWidth="2.6" strokeLinecap="round" fill="none" />
      <path d="M103 20H117V36H103Z" fill="rgba(220,240,234,.3)" /><rect x="115" y="21.5" width="12" height="13" rx="2" fill="#b58a56" /><path d="M115 29H127V32.5Q127 34.500 125 34.500H115Z" fill={SOMBRA} />
    </Svg>
  )
}

const RADIOS = ['#7a4a28', '#9c3f35', '#4c6b62', '#d9c9a6']
function Radio({ v, encendida }) {
  const c = RADIOS[v % RADIOS.length]
  return (
    <Svg w={114} h={80}>
      {[[24, 0, -10], [54, 260, 9], [84, 520, -7], [40, 800, 11]].map(([x, t, dx]) => (
        <G key={x} si="on" oculto a={`deco-nota 1700ms ${t}ms ease-out`} o={`${x}px 0px`} x={dx}>
          <path d={`M${x} 0V-13L${x + 8} -15V-2`} fill="none" stroke={LATON_C} strokeWidth="2" /><ellipse cx={x - 2.6} cy="0" rx="3.2" ry="2.5" fill={LATON_C} /><ellipse cx={x + 5.4} cy="-2" rx="3.2" ry="2.5" fill={LATON_C} />
        </G>
      ))}
      <G si="on" a="deco-ritmo 420ms ease-in-out 5" o="57px 80px">
      <path d="M12 76H22V80H12ZM92 76H102V80H92Z" fill="#2a1d13" />
      <path d="M2 24Q2 4 22 4H92Q112 4 112 24V72Q112 77 107 77H7Q2 77 2 72Z" fill={c} /><path d="M88 4H92Q112 4 112 24V72Q112 77 107 77H88Z" fill={SOMBRA} />
      <path d="M6 26Q6 8 22 8H90" stroke={BRILLO} strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <rect x="10" y="14" width="56" height="54" rx="8" fill="#d8bf8e" /><path d="M14 22H62M14 28H62M14 34H62M14 40H62M14 46H62M14 52H62M14 58H62" stroke="rgba(90,55,20,.4)" strokeWidth="2" strokeLinecap="round" />
      <rect x="73" y="16" width="31" height="20" rx="3" fill="#3a2a1c" />
      <rect x="73" y="16" width="31" height="20" rx="3" fill="#f2c979" style={{ opacity: encendida ? 1 : 0.35, transition: 'opacity 300ms ease-out' }} />
      <path d="M77 26H100M78 22V25M83 22V25M88 22V25M93 22V25M98 22V25" stroke="#4a2f14" strokeWidth="1" /><G a="deco-desliza 1300ms ease-in-out" x={9}><path d="M86 19V33" stroke="#b8392c" strokeWidth="1.4" /></G>
      {[[80, 54, 7.5], [98, 54, 7.5]].map(([x, y, r]) => <g key={x}><circle cx={x} cy={y} r={r} fill={LATON} /><circle cx={x} cy={y} r={r - 2.4} fill={LATON_C} /><path d={`M${x} ${y}V${y - r + 2}`} stroke={LATON_O} strokeWidth="1.6" /></g>)}
      </G>
    </Svg>
  )
}

// ── El catálogo ─────────────────────────────────────────────────────────
// `w`/`h`: px a talla normal. `colores`: cuántas variantes tiene. `luz`:
// dónde está y cuánto alcanza (en partes del alto); con luz, se enciende y se
// apaga tocándola. `dura`: lo que tarda en hacer lo suyo al tocarla (ver G);
// `dice`, cómo se llama eso para quien no ve; `humo`, de dónde sale al apagar.
// `evento`: solo mientras ese evento de temporada está puesto.
export const GRUPOS = [
  { id: 'navidad', nombre: 'Navidad', evento: 'navidad' },
  { id: 'halloween', nombre: 'Halloween', evento: 'halloween' },
  { id: 'plantas', nombre: 'Plantas' }, { id: 'luces', nombre: 'Luces' },
  { id: 'libros', nombre: 'Libros' }, { id: 'objetos', nombre: 'Objetos' },
]
export const PIEZAS = {
  ...PIEZAS_NAVIDAD,
  ...PIEZAS_HALLOWEEN,
  potos:        { grupo: 'plantas', nombre: 'Potos', w: 92, h: 108, colores: 4, dura: 2100, dice: 'Mover el potos', Dibujo: Potos },
  sansevieria:  { grupo: 'plantas', nombre: 'Sansevieria', w: 78, h: 162, colores: 4, dura: 2100, dice: 'Mover la sansevieria', Dibujo: Sansevieria },
  helecho:      { grupo: 'plantas', nombre: 'Helecho', w: 132, h: 112, colores: 4, dura: 2200, dice: 'Mover el helecho', Dibujo: Helecho },
  cactus:       { grupo: 'plantas', nombre: 'Cactus', w: 50, h: 74, colores: 4, dura: 1600, dice: 'Hacer bailar al cactus', Dibujo: Cactus },
  suculenta:    { grupo: 'plantas', nombre: 'Suculenta', w: 50, h: 46, colores: 4, dura: 1700, dice: 'Abrir la suculenta', Dibujo: Suculenta },
  flores:       { grupo: 'plantas', nombre: 'Flores secas', w: 72, h: 140, colores: 3, dura: 2200, dice: 'Mover las flores', Dibujo: Flores },
  banquero:     { grupo: 'luces', nombre: 'Lámpara', w: 112, h: 124, colores: 4, luz: { x: '50%', y: '42%', tam: 2.1 }, dura: 500, Dibujo: Banquero },
  farol:        { grupo: 'luces', nombre: 'Farol', w: 54, h: 98, colores: 3, luz: { x: '50%', y: '56%', tam: 1.9 }, dura: 1400, Dibujo: Farol },
  palmatoria:   { grupo: 'luces', nombre: 'Vela', w: 52, h: 78, colores: 1, luz: { x: '51%', y: '14%', tam: 2 }, dura: 300, humo: [['51%', '26%']], Dibujo: Palmatoria },
  velas:        { grupo: 'luces', nombre: 'Tres velas', w: 88, h: 74, colores: 1, luz: { x: '50%', y: '22%', tam: 2.4 }, dura: 300, humo: [['18%', '42%'], ['49%', '22%'], ['82%', '53%']], Dibujo: Velas },
  sujetalibros: { grupo: 'libros', nombre: 'Sujetalibros', w: 58, h: 92, colores: 4, dura: 2100, dice: 'Empujar la bola', Dibujo: Sujetalibros },
  buho:         { grupo: 'libros', nombre: 'Búho', w: 54, h: 78, colores: 3, dura: 1900, dice: 'Despertar al búho', Dibujo: Buho },
  tumbados:     { grupo: 'libros', nombre: 'Libros tumbados', w: 124, h: 54, colores: 3, dura: 1500, dice: 'Mover los libros', Dibujo: Tumbados },
  torre:        { grupo: 'libros', nombre: 'Torre de libros', w: 116, h: 96, colores: 3, dura: 1600, dice: 'Mover la torre', Dibujo: Torre },
  globo:        { grupo: 'objetos', nombre: 'Globo terráqueo', w: 90, h: 122, colores: 3, dura: 3300, dice: 'Girar el globo', Dibujo: Globo },
  gato:         { grupo: 'objetos', nombre: 'Gato dormido', w: 112, h: 58, colores: 4, dura: 2700, dice: 'Despertar al gato', Dibujo: Gato },
  reloj:        { grupo: 'objetos', nombre: 'Reloj', w: 76, h: 84, colores: 3, dura: 2300, dice: 'Dar vueltas al reloj', Dibujo: Reloj },
  arena:        { grupo: 'objetos', nombre: 'Reloj de arena', w: 46, h: 74, colores: 3, dura: 2900, dice: 'Dar la vuelta al reloj de arena', Dibujo: RelojDeArena },
  taza:         { grupo: 'objetos', nombre: 'Taza', w: 60, h: 56, colores: 4, dura: 2000, dice: 'Tocar la taza', Dibujo: Taza },
  cuadro:       { grupo: 'objetos', nombre: 'Cuadro', w: 72, h: 92, colores: 3, dura: 3100, dice: 'Hacer de noche en el cuadro', Dibujo: Cuadro },
  maquina:      { grupo: 'objetos', nombre: 'Máquina de escribir', w: 118, h: 92, colores: 4, dura: 2000, dice: 'Escribir a máquina', Dibujo: Maquina },
  radio:        { grupo: 'objetos', nombre: 'Radio', w: 114, h: 80, colores: 4, luz: { x: '77%', y: '32%', tam: 0.9 }, dura: 2600, Dibujo: Radio },
  botella:      { grupo: 'objetos', nombre: 'Barco en botella', w: 128, h: 62, colores: 3, dura: 2500, dice: 'Mecer el barco', Dibujo: Botella },
}
