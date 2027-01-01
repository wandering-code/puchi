import malla from './taza/malla.bin?url'
import color from './taza/color.webp'
import relieve from './taza/relieve.webp'
import info from './taza/malla.json'

// Los marcapáginas que hay para elegir. Cada uno sale de Blender (ver
// scripts/marcapaginas): una malla ligera en milímetros y dos texturas.
//
// Dos piezas y un cordón: lo de arriba asoma por encima del libro, lo de abajo
// cuelga. `cordon`, lo que mide entero; `asoma`, cuánto se ve por arriba. El resto
// va entre las hojas y lo que sobra sale por abajo.
//   ancla   dónde empieza el cordón en cada pieza
//   fisicas  si se mueve al girar el libro (los de cartón, no): a cuánto está el peso
//           de lo de abajo y de lo de arriba, desde donde sale el cordón
//   giro    hacia dónde mira, y `ladeo`, lo que se inclina
export const MARCAPAGINAS = [
  {
    id: 'taza', nombre: 'Café y lectura', detalle: 'Ganchillo, con su taza y su librito',
    archivos: { malla, color, relieve }, info,
    cordon: 250, asoma: 5, fisicas: { cuerpo: 24, alza: 17 },
    arriba: { pieza: 'taza', ancla: [0, -5, 0], giro: -18, ladeo: 6 },
    abajo: { pieza: 'libro', ancla: [1.5, 35.5, 0], giro: 0, ladeo: 9, alto: 42 },
  },
]
export const marcaDe = id => MARCAPAGINAS.find(m => m.id === id) || null
