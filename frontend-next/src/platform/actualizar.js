import { useEffect } from 'react'
import { hayCapasAbiertas } from './capas'

// Actualización automática y silenciosa, sin aviso ni botón (sustituye a
// ui/UpdatePrompt). El mismo planteamiento que Gastoenteritis:
//
// El service worker (vite-plugin-pwa en modo autoUpdate) instala y activa solo
// el build nuevo, pero la página abierta sigue con el JS viejo hasta recargar.
// Aquí se decide CUÁNDO recargar, en un momento en que no se note:
//   1. al salir de la app (pasa a segundo plano): al volver ya está la nueva;
//   2. al cambiar de sección: la recarga se confunde con el cambio;
//   3. recién abierta, si todavía no se ha tocado nada: así, al entrar en la
//      app después de un despliegue, se ve la versión nueva casi enseguida.
// Y nunca con algo a medias: una capa abierta (menú, ficha, hoja de añadir
// libro…), el foco en un campo de texto, una llamada, un audiolibro cargado,
// una petición que cambia datos todavía en vuelo o una descarga. Si en ese
// momento no se puede, se espera al siguiente.
//
// Además se busca versión nueva al volver a la app y cada 30 minutos: una PWA
// en el iPhone puede pasar días abierta en segundo plano sin pedirla.

const CADA = 30 * 60 * 1000
const ARRANQUE = 15 * 1000   // ventana del punto 3

let pendiente = false
let tocado = false
const cargadaEn = performance.now()
const ocupados = new Set()

// Algo que no se puede cortar con una recarga. Devuelve con qué soltarlo.
export function ocupar(motivo) {
  const marca = { motivo }
  ocupados.add(marca)
  return () => {
    if (!ocupados.delete(marca)) return
    // Se estaba esperando a esto con la app ya en segundo plano.
    if (document.visibilityState === 'hidden') aplicar()
  }
}

// Lo mismo mientras dure una promesa.
export async function mientras(motivo, fn) {
  const soltar = ocupar(motivo)
  try { return await fn() } finally { soltar() }
}

// Lo mismo mientras `activo` sea cierto, desde un componente.
export function useOcupado(activo, motivo) {
  useEffect(() => (activo ? ocupar(motivo) : undefined), [activo, motivo])
}

function seguro() {
  if (ocupados.size || hayCapasAbiertas()) return false
  const el = document.activeElement
  if (el instanceof HTMLElement && el.matches('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return false
  // Por si algo suena o graba sin haberse marcado (vídeo de la cámara, audio).
  for (const m of document.querySelectorAll('audio, video')) if (!m.paused && !m.ended) return false
  return true
}

function aplicar() {
  if (pendiente && seguro()) window.location.reload()
}

// Al cambiar de sección (desde el Shell, con la ruta). Corre ya con la
// sección nueva puesta en la URL, así que la recarga abre esa misma.
export function useActualizarAlNavegar(ruta) {
  useEffect(() => { aplicar() }, [ruta])
}

export async function iniciarActualizacion() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return

  for (const ev of ['pointerdown', 'keydown']) {
    window.addEventListener(ev, () => { tocado = true }, { capture: true, once: true, passive: true })
  }

  // Un trozo cargado a demanda (el lector de ISBN, el importador…) que ya no
  // existe: la pestaña sigue con el build viejo y el servidor ya solo tiene el
  // nuevo. La única salida es recargar; una sola vez por minuto, para no
  // entrar en bucle si fuera otra cosa.
  window.addEventListener('vite:preloadError', () => {
    const antes = Number(sessionStorage.getItem('recarga-por-trozo') || 0)
    if (Date.now() - antes < 60_000) return
    sessionStorage.setItem('recarga-por-trozo', String(Date.now()))
    window.location.reload()
  })

  const { registerSW } = await import('virtual:pwa-register')
  registerSW({
    immediate: true,
    // El build nuevo ya controla la página (autoUpdate). Sin esto, el plugin
    // recargaría al momento, en medio de lo que se esté haciendo.
    onNeedReload() {
      pendiente = true
      const recienAbierta = !tocado && performance.now() - cargadaEn < ARRANQUE
      if (document.visibilityState === 'hidden' || recienAbierta) aplicar()
    },
    onRegisteredSW(_url, reg) {
      if (!reg) return
      const buscar = () => { reg.update().catch(() => {}) }
      setInterval(buscar, CADA)
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') buscar()
        else aplicar()
      })
    },
  })
}
