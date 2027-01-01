import { lazy, Suspense, useEffect, useState } from 'react'
import { useCapa } from '../../platform/capas'
import { IconEreader } from '../../ui/icons'
import { usarMiEpub } from './datos'

const traer = () => import('./Lector')
const Lector = lazy(traer)

// En la ficha de un libro del que has subido el EPUB. `muda`: la ficha de al
// lado, que solo se ve al pasar de un libro a otro.
export default function BotonLeer({ entry, muda = false, abierta = false, onActualizar }) {
  const epub = usarMiEpub(entry.book.id)
  const capa = useCapa()
  const [montado, setMontado] = useState(false)
  if (capa.abierta && !montado) setMontado(true)
  useEffect(() => { if (epub && abierta && !muda) traer().catch(() => {}) }, [epub, abierta, muda])
  if (!epub && !montado) return null
  return (
    <>
      <button
        type="button" data-pulsa="0.98" onClick={muda ? undefined : () => capa.abrir()}
        className="mt-5 flex h-14 w-full items-center justify-center gap-2.5 rounded-xl2 bg-accent text-[17px] font-bold text-on-accent"
      >
        <IconEreader className="h-5 w-5" />
        {epub?.frac > 0 ? 'Seguir leyendo' : 'Leer'}
      </button>
      {montado && (
        <Suspense fallback={null}>
          <Lector entry={entry} abierta={!!capa.abierta} onCerrar={() => capa.cerrar()} onFuera={() => setMontado(false)} onActualizar={onActualizar} />
        </Suspense>
      )}
    </>
  )
}
