import { useEffect, useState } from 'react'

// PRUEBA (rama prueba/estanteria-cozy): estéticas distintas para la balda de
// la vista de estantería. Todo lo que cambia está aquí y en las variables
// --mueble-* de index.css; si no convence, se borra este archivo y Lomos.jsx
// vuelve a su degradado de siempre.
//
// Qué estética se ve: ?estante=actual|mueble en la URL (se queda guardada en
// este navegador) o, sin nada, la de por defecto de la prueba.
export const ESTANTES = ['actual', 'mueble']
const CLAVE = 'puchi_prueba_estante'
const POR_DEFECTO = 'mueble'

function leer() {
  try {
    const q = new URLSearchParams(location.search).get('estante')
    if (ESTANTES.includes(q)) localStorage.setItem(CLAVE, q)
    const g = localStorage.getItem(CLAVE)
    return ESTANTES.includes(g) ? g : POR_DEFECTO
  } catch { return POR_DEFECTO }
}

const oyentes = new Set()
export function ponerEstante(e) {
  try { localStorage.setItem(CLAVE, e) } catch { /* sin localStorage, solo esta sesión */ }
  oyentes.forEach(f => f(e))
}

export function usarEstante() {
  const [e, setE] = useState(leer)
  useEffect(() => { oyentes.add(setE); return () => oyentes.delete(setE) }, [])
  return e
}

// ── El mueble ────────────────────────────────────────────────────────────
//
// Una librería de madera: fondo en penumbra, baldas gruesas con su canto a la
// luz, la sombra que cada balda echa sobre el fondo, los laterales y una luz
// cálida que cae desde arriba en cada hueco, como de una lámpara.
//
// Todo son capas de fondo del contenedor, que se repiten fila a fila
// (background-size con el alto de una fila + repeat-y): ni un elemento ni una
// sombra difuminada por libro. En Safari de iOS lo caro es pintar sombras y
// filtros por cada lomo (ver la memoria de medir en el simulador); esto se
// pinta una vez por sección.
//
// Medidas: los libros apoyan en el borde de abajo de su fila (ALTO_FILA). El
// grosor de la balda va en el hueco ENTRE filas (row-gap = GRUESO), así que
// las filas siguen midiendo lo mismo y los adornos de temporada, que se
// miden contra ALTO_FILA, no se enteran.
export const GRUESO = 14     // lo que mide la balda por debajo de los libros
const LATERAL = 9            // el ancho de cada costado del mueble
const CORONA = 12            // la tabla de arriba

export function estiloMueble(altoFila) {
  const P = altoFila + GRUESO          // una fila con su balda
  const B = altoFila                   // donde apoyan los libros, dentro de P
  const capas = []
  const capa = (imagen, tamano = `100% ${P}px`, posicion = `0 ${CORONA}px`, repeticion = 'repeat-y') =>
    capas.push({ imagen, tamano, posicion, repeticion })

  // Costados: van en el padding (no tapan ningún libro) y en la capa de más
  // arriba, para que las baldas mueran contra ellos.
  const costado = lado => `linear-gradient(to ${lado}, var(--mueble-canto-oscuro) 0, var(--mueble-canto) 2px, var(--mueble-canto-luz) 4px, var(--mueble-canto) 7px, var(--mueble-canto-oscuro) 100%)`
  capa(costado('right'), `${LATERAL}px 100%`, 'left top', 'no-repeat')
  capa(costado('left'), `${LATERAL}px 100%`, 'right top', 'no-repeat')

  // La balda: el tablero visto un poco desde arriba (más claro, donde
  // apoyan), el filo que coge la luz, el canto de frente y su borde de abajo.
  capa(`linear-gradient(to bottom,
    transparent 0 ${B - 4}px,
    var(--mueble-tablero) ${B - 4}px ${B}px,
    var(--mueble-canto-luz) ${B}px ${B + 1}px,
    var(--mueble-canto) ${B + 1}px ${B + GRUESO - 3}px,
    var(--mueble-canto-oscuro) ${B + GRUESO - 3}px ${P}px)`)

  // La sombra que la balda de arriba echa sobre el fondo, y la penumbra que
  // se acumula abajo, donde el fondo se junta con el tablero.
  capa(`linear-gradient(to bottom,
    var(--mueble-sombra-arriba) 0,
    transparent 22px,
    transparent ${B - 34}px,
    var(--mueble-sombra-abajo) ${B - 4}px,
    transparent ${B - 4}px)`)

  // La sombra de los costados sobre el fondo, a lo largo de todo el mueble.
  capa(`linear-gradient(to right,
    transparent ${LATERAL}px,
    var(--mueble-sombra-lado) ${LATERAL}px,
    transparent ${LATERAL + 16}px,
    transparent calc(100% - ${LATERAL + 16}px),
    var(--mueble-sombra-lado) calc(100% - ${LATERAL}px),
    transparent calc(100% - ${LATERAL}px))`, '100% 100%', '0 0', 'no-repeat')

  // La luz de cada hueco: cálida, desde arriba, más intensa en el centro.
  capa(`radial-gradient(ellipse 75% 85% at 50% 0%, var(--mueble-luz) 0, transparent 100%)`)

  // El fondo del mueble: madera en penumbra con una veta vertical muy suave.
  capa(`repeating-linear-gradient(to right,
    transparent 0 23px,
    var(--mueble-veta) 23px 24px,
    transparent 24px 61px,
    var(--mueble-veta) 61px 63px,
    transparent 63px 97px)`, '100% 100%', '0 0', 'no-repeat')

  return {
    rowGap: GRUESO,
    padding: `${CORONA}px ${LATERAL + 4}px ${GRUESO + 4}px`,
    borderRadius: 6,
    backgroundColor: 'var(--mueble-fondo)',
    backgroundImage: capas.map(c => c.imagen.replace(/\s+/g, ' ')).join(', '),
    backgroundSize: capas.map(c => c.tamano).join(', '),
    backgroundPosition: capas.map(c => c.posicion).join(', '),
    backgroundRepeat: capas.map(c => c.repeticion).join(', '),
    // El mueble entero sobre la pared: una sola sombra por sección.
    boxShadow: 'var(--mueble-sombra-mueble)',
  }
}
