import { usarPreferencia } from './preferencias'
import { aspectoGuardado } from './tema'
export { cargarLetras } from './letras'

// Los dos diseños de la app, que elige cada uno en Ajustes: «portadas», donde
// mandan las tapas, y «cantos», donde los libros se ven de canto, tumbados en
// una pila. Comparten todo lo que hace la app; cambia cómo se ve: variables y
// formas en cantos.css (:root[data-diseno="cantos"]) y, donde la composición es
// otra, las piezas de screens/cantos.
export function usarDiseno() {
  return usarPreferencia('diseno', aspectoGuardado('diseno'))[0]
}
export const usarCantos = () => usarDiseno() === 'cantos'
