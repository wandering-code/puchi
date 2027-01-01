import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, Reorder, useDragControls } from 'motion/react'
import HojaInferior, { useHoja } from '../luniteca/HojaInferior'
import { Cover } from '../luniteca/piezas'
import { buscarEn } from '../luniteca/shelf'
import { IconCamara, IconPlus, IconX } from '../../ui/icons'
import { loMismo } from '../../platform/memoria'
import SelectorContraportada from './SelectorContraportada'
import { CUANTOS, esTapaDura, librosDelTop, usarMisContraportadas } from './datos'

// Elegir el top 5: los puestos arriba, que se ordenan arrastrando, y debajo la
// estantería para añadir. Se guarda al cerrar la hoja, de una vez.
export default function EditorTop({ abierta, onCerrar, top, shelf, onCambiar }) {
  const [lista, setLista] = useState([])
  const [texto, setTexto] = useState('')
  const [fotografiado, setFotografiado] = useState(null)
  const hojaFoto = useHoja()
  const [fotos] = usarMisContraportadas()
  const alAbrir = useRef([])
  const ahora = useRef(null)
  ahora.current = { lista, onCambiar }

  useEffect(() => {
    if (!abierta) return
    const suyos = librosDelTop(top, shelf)
    alAbrir.current = limpia(suyos)
    setLista(suyos)
    setTexto('')
    return () => {
      const { lista, onCambiar } = ahora.current, nueva = limpia(lista)
      if (!loMismo(nueva, alAbrir.current)) onCambiar(nueva)
    }
    // Solo al abrir: mientras se edita manda lo de la hoja.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierta])

  const cambiar = (libro, x) => setLista(l => l.map(e => (e.libro === libro ? { ...e, ...x } : e)))
  const quitar = libro => setLista(l => l.filter(e => e.libro !== libro))
  const lleno = lista.length >= CUANTOS
  const candidatos = buscarEn(shelf || [], texto)
    .filter(e => e.status !== 'want_to_read' && !lista.some(x => x.libro === e.book.id))
    .sort((a, b) => (b.rating || 0) - (a.rating || 0) || a.book.title.localeCompare(b.book.title))

  return (
    <>
      <HojaInferior abierta={abierta} titulo={top.length ? 'Tu top 5' : 'Elige tus 5 favoritos'} onCerrar={onCerrar}>
        {lista.length > 0 && (
          <Reorder.Group axis="y" values={lista} onReorder={setLista} className="top5-puestos">
            <AnimatePresence initial={false}>
              {lista.map((x, i) => (
                <Puesto
                  key={x.libro} x={x} n={i + 1} conFoto={!!fotos[x.libro]}
                  onCambiar={c => cambiar(x.libro, c)} onQuitar={() => quitar(x.libro)}
                  onFoto={() => { setFotografiado(x.entry.book); hojaFoto.abrir() }}
                />
              ))}
            </AnimatePresence>
          </Reorder.Group>
        )}
        {lleno
          ? <p className="mt-4 text-[15px] text-ink-dim">Ya están los cinco. Para poner otro, quita uno.</p>
          : (
            <>
              <input
                value={texto} onChange={ev => setTexto(ev.target.value)} enterKeyHint="search"
                placeholder="Buscar en tu estantería" aria-label="Buscar en tu estantería"
                className={`h-12 w-full rounded-full bg-surface px-5 text-base outline-none ${lista.length ? 'mt-5' : ''}`}
              />
              <ul className="mt-2">
                {candidatos.slice(0, 40).map(e => (
                  <li key={e.id}>
                    <button className="flex w-full items-center gap-3.5 py-2 text-left" onClick={() => { setLista(l => [...l, { libro: e.book.id, entry: e }]); setTexto('') }}>
                      <span className="w-10 shrink-0"><Cover url={e.book.cover_url} enHueco /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{e.book.title}</span>
                        <span className="block truncate text-[15px] text-ink-dim">{[e.book.author, e.rating > 0 && `★ ${e.rating.toLocaleString('es')}`].filter(Boolean).join(' · ')}</span>
                      </span>
                      <IconPlus className="h-5 w-5 shrink-0 text-ink-dim" />
                    </button>
                  </li>
                ))}
              </ul>
              {!candidatos.length && <p className="mt-4 text-[15px] text-ink-dim">{texto ? 'No tienes ningún libro que se llame así.' : 'Aquí salen los libros que ya has empezado o leído.'}</p>}
            </>
          )}
      </HojaInferior>
      {fotografiado && <SelectorContraportada abierta={hojaFoto.abierta} libro={fotografiado} onCerrar={hojaFoto.cerrar} />}
    </>
  )
}

const limpia = lista => lista.map(({ libro, frase, tapa }) => ({ libro, ...(frase?.trim() ? { frase: frase.trim() } : {}), ...(tapa ? { tapa } : {}) }))

function Puesto({ x, n, conFoto, onCambiar, onQuitar, onFoto }) {
  const mandos = useDragControls()
  const [cogido, setCogido] = useState(false)
  const dura = esTapaDura(x.entry, x.tapa)
  return (
    <Reorder.Item
      value={x} dragListener={false} dragControls={mandos} className="top5-puesto" onDragStart={() => setCogido(true)} onDragEnd={() => setCogido(false)} data-cogido={cogido || undefined}
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: .15 } }}
      transition={{ type: 'spring', stiffness: 420, damping: 38 }}
    >
      {/* Se arrastra por aquí: el resto de la fila deja bajar por la hoja. */}
      <span className="top5-asa" data-propio onPointerDown={ev => { ev.preventDefault(); mandos.start(ev) }}>
        <b>{n}</b><span className="w-12"><Cover url={x.entry.book.cover_url} enHueco /></span>
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{x.entry.book.title}</p>
        <input
          value={x.frase || ''} onChange={ev => onCambiar({ frase: ev.target.value })} maxLength={90}
          placeholder="Una frase, si quieres" aria-label={`Una frase sobre ${x.entry.book.title}`}
          className="h-9 w-full bg-transparent text-base text-ink-dim outline-none placeholder:text-ink-mute"
        />
        <div className="flex gap-2">
          <button onClick={() => onCambiar({ tapa: dura ? 'blanda' : 'dura' })} aria-label={`Tapa ${dura ? 'dura' : 'blanda'}. Cambiar`}>Tapa {dura ? 'dura' : 'blanda'}</button>
          <button onClick={onFoto} aria-label="Foto de la contraportada"><IconCamara className="h-4 w-4" />{conFoto ? 'Contraportada puesta' : 'Contraportada'}</button>
        </div>
      </div>
      <button onClick={onQuitar} aria-label={`Quitar ${x.entry.book.title}`} className="top5-quitar"><IconX className="h-4 w-4" /></button>
    </Reorder.Item>
  )
}
