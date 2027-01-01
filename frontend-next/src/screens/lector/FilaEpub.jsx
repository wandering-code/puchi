import { useEffect, useRef, useState } from 'react'
import { api } from '../../platform/api'
import BotonPeligro from '../../ui/BotonPeligro'
import { quitarEpub, subirEpub, usarElDelAudiolibro, usarMiEpub } from './datos'

// Tu EPUB de este libro, en la edición. Se guarda en el momento, como la
// contraportada: no es un dato del libro, y solo lo ves tú.
export default function FilaEpub({ libroId }) {
  const epub = usarMiEpub(libroId)
  const campo = useRef(null)
  const [haciendo, setHaciendo] = useState(null)
  const [error, setError] = useState(null)
  const [audiolibro, setAudiolibro] = useState(false)
  useEffect(() => {
    let vivo = true
    api(`/epubs/book/${libroId}/audiobook`).then(d => { if (vivo) setAudiolibro(d.available) }).catch(() => {})
    return () => { vivo = false }
  }, [libroId])

  async function hacer(que, f) {
    setHaciendo(que); setError(null)
    try { await f() } catch (e) { setError(e.message) } finally { setHaciendo(null) }
  }
  const boton = 'h-12 w-full rounded-xl2 bg-surface px-4 text-[15px] font-semibold text-ink disabled:opacity-60'
  return (
    <section className="mt-6">
      <h3 className="mb-1.5 px-1 text-[13px] text-ink-dim">Leer en la app</h3>
      <input
        ref={campo} type="file" accept=".epub,application/epub+zip" className="hidden" aria-label="Archivo EPUB"
        onChange={ev => { const a = ev.target.files?.[0]; ev.target.value = ''; if (a) hacer('subir', () => subirEpub(libroId, a)) }}
      />
      {epub && (
        <p className="mb-2 rounded-xl2 bg-surface px-4 py-3 text-[15px] leading-snug">
          <strong className="font-semibold">{epub.title || 'EPUB sin título'}</strong>
          <span className="block text-[13px] text-ink-dim">{[epub.author, `${(epub.size / 1048576).toLocaleString('es', { maximumFractionDigits: 1 })} MB`].filter(Boolean).join(' · ')}</span>
        </p>
      )}
      <button type="button" data-pulsa="0.98" disabled={!!haciendo} onClick={() => campo.current.click()} className={boton}>
        {haciendo === 'subir' ? 'Subiendo…' : epub ? 'Cambiar el EPUB' : 'Subir el EPUB'}
      </button>
      {!epub && audiolibro && (
        <button type="button" data-pulsa="0.98" disabled={!!haciendo} onClick={() => hacer('audio', () => usarElDelAudiolibro(libroId))} className={`${boton} mt-2`}>
          {haciendo === 'audio' ? 'Preparándolo…' : 'Usar el que subiste para el audiolibro'}
        </button>
      )}
      {error && <p role="alert" className="mt-2 rounded-xl2 bg-danger/10 px-3.5 py-2.5 text-sm text-danger">{error}</p>}
      <p className="mt-2 px-1 text-xs leading-relaxed text-ink-dim">Solo lo ves tú. Los demás no pueden leerlo ni saben que está.</p>
      {epub && <div className="mt-2"><BotonPeligro etiqueta="Quitar el EPUB" pregunta="¿Seguro? Se pierden los marcadores." confirmar="Quitar" onConfirmar={() => hacer('quitar', () => quitarEpub(libroId))} /></div>}
    </section>
  )
}
