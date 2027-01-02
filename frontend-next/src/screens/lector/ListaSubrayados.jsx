import { IconPencil, IconTrash } from '../../ui/icons'
import { colorDe } from './colores'

// Lo subrayado de un libro, en el lector y en su ficha. `onIr`: a su página, si se
// sabe dónde está en el EPUB que hay puesto.
export default function ListaSubrayados({ lista, onIr, onNota, onQuitar }) {
  const boton = 'grid h-11 w-11 place-items-center text-ink-dim'
  return (
    <ul className="divide-y divide-line">
      {lista.map(x => (
        <li key={x.id} className="py-4">
          <button disabled={!onIr || x.doc == null} onClick={() => onIr(x)} className="block w-full border-l-[3px] pl-3 text-left text-[16px] leading-relaxed" style={{ borderColor: colorDe(x).punto }}>
            <span className="block whitespace-pre-line">{x.texto}</span>
          </button>
          {x.note && <button onClick={() => onNota(x)} aria-label="Cambiar la nota" className="mt-2.5 block w-full whitespace-pre-line rounded-xl bg-surface px-4 py-3 text-left text-[15px] leading-relaxed">{x.note}</button>}
          <div className="-mb-2 mt-1 flex items-center">
            <span className="flex-1 pl-[15px] text-[14px] tabular-nums text-ink-dim">{x.page ? `Página ${x.page}` : ''}</span>
            <button onClick={() => onNota(x)} disabled={x.id === 'nuevo'} aria-label={x.note ? 'Cambiar la nota' : 'Añadir una nota'} className={boton}><IconPencil className="h-[18px] w-[18px]" /></button>
            <button onClick={() => onQuitar(x)} disabled={x.id === 'nuevo'} aria-label="Quitar este subrayado" className={boton}><IconTrash className="h-[18px] w-[18px]" /></button>
          </div>
        </li>
      ))}
    </ul>
  )
}
