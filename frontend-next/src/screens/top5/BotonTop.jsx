import { useAuth } from '../../platform/auth'
import { recordado } from '../../platform/memoria'
import HojaInferior, { useHoja } from '../luniteca/HojaInferior'
import { Pastilla } from '../luniteca/editores'
import { Cover } from '../luniteca/piezas'
import { CUANTOS, librosDelTop, usarMiTop } from './datos'

// En la ficha de un libro tuyo: meterlo en el top 5 o sacarlo. Con los cinco
// puestos ya ocupados, pregunta a cuál quita el sitio.
export default function BotonTop({ entry }) {
  const { player } = useAuth()
  const [top, guardar] = usarMiTop()
  const hoja = useHoja()
  // Los que ya no están en la estantería no ocupan sitio.
  const shelf = recordado(`luniteca:${player.id}`)
  const puestos = shelf ? librosDelTop(top, shelf) : []
  const vigentes = shelf ? top.filter(x => puestos.some(p => p.libro === x.libro)) : top
  const libro = entry.book.id
  const puesto = vigentes.findIndex(x => x.libro === libro)

  const tocar = () => {
    if (puesto >= 0) guardar(vigentes.filter(x => x.libro !== libro))
    else if (vigentes.length < CUANTOS) guardar([...vigentes, { libro }])
    else hoja.abrir()
  }
  return (
    <>
      <Pastilla onClick={tocar} color={puesto >= 0 ? 'var(--color-accent)' : undefined}>
        {puesto >= 0 ? `Número ${puesto + 1} de tu top 5` : 'Añadir a tu top 5'}
      </Pastilla>
      <HojaInferior abierta={hoja.abierta} titulo="¿A cuál le quita el sitio?" onCerrar={hoja.cerrar}>
        <ul>
          {puestos.map((p, i) => (
            <li key={p.libro}>
              <button
                className="flex w-full items-center gap-3.5 py-2 text-left"
                onClick={() => { guardar(vigentes.map(x => (x.libro === p.libro ? { libro } : x))); hoja.cerrar() }}
              >
                <b className="w-5 shrink-0 font-display text-xl">{i + 1}</b>
                <span className="w-10 shrink-0"><Cover url={p.entry.book.cover_url} enHueco /></span>
                <span className="min-w-0 flex-1 truncate font-semibold">{p.entry.book.title}</span>
              </button>
            </li>
          ))}
        </ul>
      </HojaInferior>
    </>
  )
}
