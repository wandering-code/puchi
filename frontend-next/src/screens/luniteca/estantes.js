import { createContext, useContext } from 'react'
import { usarPreferencia } from '../../platform/preferencias'

// PRUEBA (rama prueba/estanteria-cozy): la estantería como mueble de madera.
// Va con el estilo «Biblioteca» (preferencia `estilo`, en Ajustes); con el de
// siempre, Lomos.jsx sigue con su degradado. Si no convence, se borra este
// archivo, las --mueble-* y el bloque [data-estilo] de index.css, y el
// selector de Ajustes.
export function usarEstilo() {
  const [estilo] = usarPreferencia('estilo', 'puchi')
  return estilo === 'biblioteca' ? 'biblioteca' : 'puchi'
}

// Dónde se ha puesto el estilo: la Luniteca lo da a lo que lleva dentro. El
// club y las demás estanterías no lo tienen, así que siguen como siempre.
export const EstiloContext = createContext('puchi')

// ¿Se viste de Biblioteca lo que se abre desde aquí? La ficha, las hojas y
// «añadir libro» se pintan en un portal, fuera de la Luniteca, pero el contexto
// sí les llega: con esto se ponen su data-estilo.
export function usarBiblioteca() {
  return useContext(EstiloContext) === 'biblioteca'
}

export function usarEstante() {
  return useContext(EstiloContext) === 'biblioteca' ? 'mueble' : 'actual'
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

// Dentro del mueble entero (.mueble-entero en index.css, que pone los
// costados, el fondo con su veta y el zócalo): aquí solo va lo de cada fila.
// Sin balda al final: debajo de la última fila va el tablón de la sección
// siguiente (separacion.jsx, FORMA_MUEBLE) o el zócalo del mueble.
export function estiloMueble(altoFila) {
  const P = altoFila + GRUESO          // una fila con su balda
  const B = altoFila                   // donde apoyan los libros, dentro de P
  const capas = []
  const capa = imagen => capas.push(imagen.replace(/\s+/g, ' '))

  // La veta de la balda, como la de los tablones: una tira transparente del
  // alto de una fila con la madera solo abajo, en la franja de la balda
  // (public/texturas/balda.png, hecha para P = 204). En overlay sobre el
  // degradado de debajo.
  capa("url('/texturas/balda.png')")

  // La balda: el tablero visto un poco desde arriba (más claro, donde
  // apoyan), el filo que coge la luz, el canto de frente y su borde de abajo.
  capa(`linear-gradient(to bottom,
    transparent 0 ${B - 4}px,
    var(--mueble-tablero) ${B - 4}px ${B}px,
    var(--mueble-canto-luz) ${B}px ${B + 1}px,
    var(--mueble-canto) ${B + 1}px ${B + GRUESO - 3}px,
    var(--mueble-canto-oscuro) ${B + GRUESO - 3}px ${P}px)`)

  // La sombra que la balda (o el tablón) de arriba echa sobre el fondo, y la
  // penumbra que se acumula abajo, donde el fondo se junta con el tablero.
  capa(`linear-gradient(to bottom,
    var(--mueble-sombra-arriba) 0,
    transparent 22px,
    transparent ${B - 34}px,
    var(--mueble-sombra-abajo) ${B - 4}px,
    transparent ${B - 4}px)`)

  // La luz de cada hueco: cálida, desde arriba, más intensa en el centro.
  capa('radial-gradient(ellipse 75% 85% at 50% 0%, var(--mueble-luz) 0, transparent 100%)')

  return {
    rowGap: GRUESO,
    padding: '0 4px',
    backgroundImage: capas.join(', '),
    backgroundSize: `360px ${P}px, 100% ${P}px, 100% ${P}px, 100% ${P}px`,
    backgroundPosition: '0 0',
    backgroundRepeat: 'repeat, repeat-y, repeat-y, repeat-y',
    backgroundBlendMode: 'overlay, normal, normal, normal',
  }
}
