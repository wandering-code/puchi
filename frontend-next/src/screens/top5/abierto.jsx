import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { api } from '../../platform/api'
import { useCapa } from '../../platform/capas'
import { usarMiEpub } from '../lector/datos'
import { crearNumeracion, enElLibro, paginasDeLaFicha, porDondeSeAbre } from '../lector/numeracion'

const Lector = lazy(() => import('../lector/Lector'))

// Abrir en 3D el libro de una ficha, si has subido su EPUB. Las páginas se preparan
// en cuanto el libro ha salido de su sitio, y para cuando se toca «Abrir» ya están.
// Hojearlo no cuenta como leer: por dónde vas solo lo mueve el lector.
export function usarAbierto({ entry, tuyo, motor, activa, abierta }) {
  const epub = usarMiEpub(entry.book.id)
  const v = tuyo ? epub?.v : null, id = entry.book.id
  const capa = useCapa(), lector = useCapa()
  const [error, setError] = useState(null)
  const [desde, setDesde] = useState(null)
  const [intento, setIntento] = useState(0)
  const libreta = useRef(null), ficha = useRef(null)
  ficha.current = entry

  useEffect(() => {
    if (!v || !activa) return
    let vivo = true, empezar
    setError(null)
    // Mientras vuela no se le quita tiempo.
    const quieto = new Promise(k => { empezar = k }), reloj = setTimeout(empezar, 1000)
    libreta.current = (async () => {
      const [{ crearLibreta }, libro] = await Promise.all([import('./libreta'), api(`/epubs/book/${id}`), quieto])
      if (!vivo) return null
      const numeros = crearNumeracion(libro, paginasDeLaFicha(ficha.current).paginas, libro.page_anchors), traidos = new Map()
      const x = await crearLibreta({
        raiz: document.querySelector('.vitrina[data-sola][data-ve]') || document.body, forma: motor.current.forma(), docs: libro.docs.length,
        cargar: n => { if (!traidos.has(n)) traidos.set(n, api(`/epubs/book/${id}/doc/${n}?v=${libro.v}`).catch(e => { traidos.delete(n); throw e })); return traidos.get(n) },
        urlDe: p => `/api/epubs/book/${id}/image?path=${encodeURIComponent(p)}&v=${libro.v}`,
        numero: s => numeros.pagina(enElLibro(libro, s)), parte: s => (s ? enElLibro(libro, s) / libro.total : 0),
        empieza: porDondeSeAbre(libro, numeros, ficha.current),
      })
      if (!vivo) { x.quitar(); return null }
      // El motor de ahora: el de cuando se empezó puede no ser ya el mismo.
      motor.current.ponerLibreta(x)
      return x
    })()
    libreta.current.catch(e => { if (vivo) setError(e.message || 'No se ha podido abrir el libro.') })
    return () => { vivo = false; clearTimeout(reloj); libreta.current = null; motor.current?.ponerLibreta(null) }
  }, [v, id, activa, motor, intento])

  const abierto = !!capa.abierta
  useEffect(() => {
    if (!abierto) { motor.current?.abrirLibro(false); return }
    let vivo = true
    libreta.current?.then(x => { if (vivo && x) motor.current.abrirLibro(true) }).catch(() => { if (vivo) capa.cerrar() })
    return () => { vivo = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto, motor])

  // Lo que se avanza en el lector, al volver ya está en el libro.
  const reloj = useRef(0)
  const alLugar = l => {
    clearTimeout(reloj.current)
    reloj.current = setTimeout(async () => { const x = await libreta.current?.catch(() => null); if (x) { await x.abrirPor(l); motor.current?.redibujar() } }, 300)
  }
  if (!v) return null
  return {
    error, abierto, leyendo: !!lector.abierta, desde, alLugar,
    // Si antes ha fallado (sin red), se prueba otra vez.
    onAbrir: () => { if (!abierta) return; if (error) setIntento(n => n + 1); capa.abrir() },
    onCerrar: () => capa.cerrar(),
    // Un segundo toque mientras se abre no es querer leer.
    onLeer: async () => { if (!motor.current?.seLee()) return; const x = await libreta.current?.catch(() => null); if (!x) return; setDesde(x.donde()); lector.abrir() },
    cerrarLector: () => lector.cerrar(), fueraLector: () => setDesde(null),
  }
}

export function IrAlLector({ entry, leer, onActualizar }) {
  if (!leer.desde) return null
  return (
    <Suspense fallback={null}>
      <Lector entry={entry} desde={leer.desde} abierta={leer.leyendo} onCerrar={leer.cerrarLector} onFuera={leer.fueraLector} onActualizar={onActualizar} onLugar={leer.alLugar} />
    </Suspense>
  )
}
