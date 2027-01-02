import { lazy, Suspense, useState } from 'react'
import { useCapa } from '../../platform/capas'
import HojaInferior from '../luniteca/HojaInferior'
import { cambiarSubrayado, quitarSubrayado, usarMiEpub, usarSubrayados } from './datos'
import HojaNota from './HojaNota'
import ListaSubrayados from './ListaSubrayados'

const Lector = lazy(() => import('./Lector'))

// En la ficha: lo que has subrayado de ese libro en el lector. Sigue aquí aunque se
// quite el EPUB. Tocar uno abre el libro por ahí.
export default function Subrayados({ entry, abierta, onActualizar }) {
  const id = entry.book.id
  const lista = usarSubrayados(id, abierta), epub = usarMiEpub(id)
  const hoja = useCapa(), nota = useCapa(), lector = useCapa()
  const [desde, setDesde] = useState(null)
  const ir = x => {
    // La hoja se va del historial antes de que entre el lector.
    window.addEventListener('popstate', () => { setDesde({ doc: x.doc, car: x.car }); lector.abrir() }, { once: true })
    hoja.cerrar()
  }
  if (!lista?.length && !desde && !hoja.abierta) return null
  return (
    <>
      {lista.length > 0 && (
        <button type="button" data-pulsa="0.98" onClick={() => hoja.abrir()} className="mt-3 block w-full rounded-xl2 bg-surface px-[17px] py-3.5 text-left">
          <span className="flex items-baseline justify-between gap-3 text-sm text-ink-dim"><span>Subrayados, que solo ves tú</span><span className="tabular-nums">{lista.length}</span></span>
          <span className="mt-1.5 line-clamp-3 text-base leading-relaxed">{lista[lista.length - 1].texto}</span>
        </button>
      )}
      <HojaInferior abierta={!!hoja.abierta} titulo="Subrayados" onCerrar={hoja.cerrar}>
        {lista.length ? <ListaSubrayados lista={lista} onIr={epub ? ir : null} onNota={x => nota.abrir(x)} onQuitar={x => quitarSubrayado(id, x.id).catch(() => {})} /> : <p className="py-4 text-[15px] text-ink-dim">Ya no queda ninguno.</p>}
      </HojaInferior>
      <HojaNota capa={nota} onGuardar={(x, note) => cambiarSubrayado(id, x.id, { note }).catch(() => {})} />
      {desde && (
        <Suspense fallback={null}>
          <Lector entry={entry} desde={desde} deLaFicha abierta={!!lector.abierta} onCerrar={() => lector.cerrar()} onFuera={() => setDesde(null)} onActualizar={onActualizar} />
        </Suspense>
      )}
    </>
  )
}
