import { cargarLetras } from './letras'

// El arranque: el splash de index.html tapa la app hasta que lo que se va a ver
// está entero, y entonces se quita de una vez. Antes se veía llegar por partes:
// los huecos, luego los libros, las portadas una a una, el color de la cabecera.
//
// No hay una lista de cosas que esperar en cada pantalla: se mira lo que hay a
// la vista. Mientras quede un hueco latiendo, una imagen a medias o un lomo sin
// pintar, se espera. Con un tope: sin red, o con una muy lenta, se entra igual.
const TOPE = 4000
const splash = document.getElementById('splash')
let abierto = !splash
const despues = []
const esperas = new Set()

export const arrancado = () => abierto

// Para cuando la app ya se vea (o ahora, si ya se ve): lo que no corre prisa y
// solo le quitaría red y procesador a lo que se está esperando.
export function trasArranque(fn) {
  if (abierto) fn()
  else despues.push(fn)
}

// Que no se quite el splash hasta que acabe `promesa` (o pase `ms`).
export function esperarA(promesa, ms = TOPE) {
  if (abierto) return
  const p = Promise.race([promesa, new Promise(ok => setTimeout(ok, ms))]).catch(() => {}).finally(() => esperas.delete(p))
  esperas.add(p)
}

function aLaVista(e) {
  const r = e.getBoundingClientRect()
  return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth
}

const visibles = () => [...document.images].filter(i => !splash.contains(i) && aLaVista(i))

// Las letras de la app, pedidas a propósito: el navegador no las pide hasta que
// maqueta un texto que las usa, y se veían los títulos aparecer después.
let letras = false
function pedirLetras() {
  const ya = () => { letras = true }
  cargarLetras(document.documentElement.dataset.diseno).then(ya, ya)
}

function entera() {
  const raiz = document.getElementById('root')
  if (!raiz?.childElementCount || esperas.size || !letras) return false
  if (visibles().some(i => !i.complete)) return false
  // .cabecera-leyendo con libros y sin su color todavía.
  if ([...raiz.querySelectorAll('.cabecera-leyendo')].some(c => c.querySelector('.mesa') && !c.querySelector('.cabecera-tono'))) return false
  return ![...raiz.querySelectorAll('.animate-pulse, [data-lomo-vacio]')].some(aLaVista)
}

export function iniciarArranque() {
  if (abierto) return
  pedirLetras()
  let seguidas = 0
  const mirar = async () => {
    // Dos veces seguidas: entre que llegan los datos y se montan sus imágenes
    // hay un momento en que no falta nada.
    seguidas = entera() ? seguidas + 1 : 0
    if (seguidas < 2 && performance.now() < TOPE) { setTimeout(mirar, 50); return }
    // Descargada no es pintada: que estén ya listas para el primer fotograma.
    await Promise.race([
      Promise.all(visibles().filter(i => i.complete).map(i => i.decode().catch(() => {}))),
      new Promise(ok => setTimeout(ok, 250)),
    ])
    await new Promise(ok => { requestAnimationFrame(() => requestAnimationFrame(ok)); setTimeout(ok, 100) })
    abierto = true
    splash.style.pointerEvents = 'none'
    const quitar = () => splash.remove()
    // Animado, el logo se acerca mientras se va. Va en .splash-logo y lo de
    // crecer en .splash-capas: si la app está lista a medio crecer, no se
    // espera ni hay un tirón, un movimiento sigue dentro del otro.
    const vivo = splash.classList.contains('splash-vivo')
    const duration = vivo ? 300 : 180
    if (vivo) splash.querySelector('.splash-logo').animate([{ transform: 'scale(1)' }, { transform: 'scale(1.5)' }], { duration, easing: 'cubic-bezier(.4, 0, .7, .6)', fill: 'forwards' })
    splash.animate([{ opacity: 1 }, { opacity: 0 }], { duration, easing: vivo ? 'ease-in-out' : 'ease-out', fill: 'forwards' }).onfinish = quitar
    setTimeout(quitar, 500)
    despues.splice(0).forEach(fn => fn())
  }
  mirar()
}
