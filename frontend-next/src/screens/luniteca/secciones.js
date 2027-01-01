import { useCallback, useMemo } from 'react'
import { usarPreferencia } from '../../platform/preferencias'

// Las secciones de la estantería propia, su orden y cuáles se ven. Las
// ocultas no se pintan (los libros siguen en la cuenta, solo no salen aquí).
export const SECCIONES_ESTANTERIA = [
  { id: 'reading', nombre: 'Leyendo' },
  { id: 'paused', nombre: 'En pausa' },
  { id: 'want', nombre: 'Por leer' },
  { id: 'read', nombre: 'Leídos' },
  { id: 'dropped', nombre: 'Dropeados' },
]
const IDS = SECCIONES_ESTANTERIA.map(x => x.id)

export function usarOrdenDeSecciones() {
  const [guardado, poner] = usarPreferencia('secciones', null)
  const valor = useMemo(() => {
    // Lo guardado, sin ids desconocidos ni repetidos. Las que falten (una
    // sección nueva), detrás de la que llevan delante de serie.
    const orden = [...new Set((guardado?.orden || []).filter(id => IDS.includes(id)))]
    IDS.forEach((id, i) => { if (!orden.includes(id)) orden.splice(i ? orden.indexOf(IDS[i - 1]) + 1 : 0, 0, id) })
    const ocultas = (guardado?.ocultas || []).filter(id => IDS.includes(id))
    return { orden, ocultas, visibles: orden.filter(id => !ocultas.includes(id)) }
  }, [guardado])
  const cambiar = useCallback(cambios => poner({ orden: valor.orden, ocultas: valor.ocultas, ...cambios }), [valor, poner])
  return [valor, cambiar]
}

// La cuenta de cada sección va en el color de su estado.
//
// Cada uno puede cambiar el de cada sección en Ajustes: las variables
// --color-seccion-* salen de index.css según lo elegido (ver COLORES_SECCION
// en platform/tema.js). Por defecto, los de siempre.
export const COLOR_DE_ESTADO = {
  reading: 'var(--color-seccion-reading)',
  paused:  'var(--color-seccion-paused)',
  read:    'var(--color-seccion-read)',
  want:    'var(--color-seccion-want)',
  dropped: 'var(--color-seccion-dropped)',
}
