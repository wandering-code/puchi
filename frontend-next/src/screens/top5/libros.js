import { useEffect, useRef, useState } from 'react'
import { trasArranque } from '../../platform/arranque'
import { colorConocido, colorDePortada } from '../luniteca/colorPortada'
import { proporcionConocida, proporcionFoto } from '../luniteca/proporcionLomo'
import { oscurecer } from '../luniteca/estanteria'
import { medidasReales } from './datos'

const SIN_COLOR = '#4a3f44'
const FORMA = .655
// Abre al levantar el dedo, sin esperar al clic. Safari, en el iPhone, se lo come
// si entre que se toca y se suelta aparece algo con botones, y eso es justo lo que
// hace preparar(): había que tocar dos veces. Con ratón o teclado, el clic.
let desplazado = 0
if (typeof document !== 'undefined') document.addEventListener('scroll', () => { desplazado = performance.now() }, { capture: true, passive: true })
export function usarToque(abrir) {
  const dedo = useRef(null)
  return {
    onTouchStart: ev => {
      const t = ev.touches[0], ahora = performance.now()
      // Con la lista aún en marcha, el toque es para pararla.
      dedo.current = ev.touches.length > 1 || ahora - desplazado < 120 ? null : { x: t.clientX, y: t.clientY, ahora }
    },
    onTouchCancel: () => { dedo.current = null },
    onTouchEnd: ev => {
      const d = dedo.current, t = ev.changedTouches[0]
      dedo.current = null
      if (!d || !ev.cancelable || d.ahora < desplazado || Math.hypot(t.clientX - d.x, t.clientY - d.y) > 12 || performance.now() - d.ahora > 700) return
      ev.preventDefault()
      abrir()
    },
  }
}

// Todo lo que hace falta de cada uno para dibujarlo: color, forma de la portada,
// medidas, y lo de detrás. Las imágenes se traen por adelantado: al abrir tienen
// que estar.
export function usarLibros(elegidos, fotos) {
  const [, repintar] = useState(0)
  const artes = useRef(new Map())
  useEffect(() => {
    let vale = true
    const listo = () => { if (vale) repintar(n => n + 1) }
    trasArranque(() => {
      for (const { entry } of elegidos) {
        const { cover_url: portada, spine_url: lomo } = entry.book, foto = fotos[entry.book.id]
        for (const url of [portada, lomo, foto]) if (url) { const img = new Image(); img.src = url; img.decode?.().catch(() => {}) }
        if (!portada) continue
        if (colorConocido(portada) === undefined) colorDePortada(portada, { ahora: true }).then(listo)
        if (!proporcionConocida(portada)) proporcionFoto(portada).then(listo)
        if (!foto && !artes.current.has(portada)) { artes.current.set(portada, null); difuminar(portada).then(a => { artes.current.set(portada, a); listo() }) }
      }
    })
    return () => { vale = false }
  }, [elegidos, fotos])
  return elegidos.map(x => {
    const { book } = x.entry
    const paleta = colorConocido(book.cover_url), color = paleta?.color || SIN_COLOR
    return {
      ...x, ...medidasReales(x.entry, x.tapa), color, fondo: oscurecer(color), letra: paleta?.luz >= 58 ? '#1b1517' : '#fff',
      forma: Math.min(.82, Math.max(.56, proporcionConocida(book.cover_url) || FORMA)),
      foto: fotos[book.id] || null, arte: artes.current.get(book.cover_url) || null,
    }
  })
}

// La portada del revés y en unos pocos píxeles, que al estirarse queda difuminada.
function difuminar(url) {
  return new Promise(res => {
    const img = new Image()
    if (new URL(url, location.href).origin !== location.origin) img.crossOrigin = 'anonymous'
    img.onerror = () => res(null)
    img.onload = () => {
      try {
        const l = document.createElement('canvas'), c = l.getContext('2d')
        l.width = 14; l.height = 21
        c.imageSmoothingQuality = 'high'
        c.translate(14, 0); c.scale(-1, 1)
        c.drawImage(img, 0, 0, 14, 21)
        res(l.toDataURL())
      } catch { res(null) }
    }
    img.src = url
  })
}
