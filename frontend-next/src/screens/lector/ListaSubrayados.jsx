import { IconTrash } from '../../ui/icons'

// Lo subrayado de un libro, en el lector y en su ficha. `onIr`: a su página, si se
// sabe dónde está en el EPUB que hay puesto.
export default function ListaSubrayados({ lista, onIr, onQuitar }) {
  return (
    <ul className="divide-y divide-line">
      {lista.map(x => {
        const va = onIr && x.doc != null
        return (
          <li key={x.id} className="flex items-start gap-1 py-1">
            <button disabled={!va} onClick={() => onIr(x)} className="min-w-0 flex-1 py-3 text-left">
              <span className="block whitespace-pre-line border-l-[3px] border-accent pl-3 text-[16px] leading-relaxed">{x.texto}</span>
              {x.page && <span className="mt-1.5 block pl-[15px] text-[14px] tabular-nums text-ink-dim">Página {x.page}</span>}
            </button>
            <button onClick={() => onQuitar(x)} aria-label="Quitar este subrayado" className="grid h-11 w-11 shrink-0 place-items-center text-ink-dim"><IconTrash className="h-[18px] w-[18px]" /></button>
          </li>
        )
      })}
    </ul>
  )
}
