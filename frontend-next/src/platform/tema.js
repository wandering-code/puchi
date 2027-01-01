// Claro u oscuro, para toda Puchi: Inicio, Luniteca, Actividad y Ajustes.
//
// El tema de verdad vive en la cuenta, como la vista y el resto de gustos
// (platform/preferencias.jsx): es de la persona, no del navegador, así que el
// móvil y el ordenador se ven igual. Pero la cuenta tarda en llegar —hay que
// pedirla al servidor—, y mientras tanto la app ya está pintada. De ahí la
// copia en localStorage: no manda, solo sirve para acertar en el primer
// fotograma y no soltar un fogonazo blanco al abrir con el oscuro puesto.

import { arrancado, trasArranque } from './arranque'

export const TEMAS = ['claro', 'oscuro']

const CLAVE = 'luni_tema'

// El color con el que iOS pinta la barra de estado y el fondo de la app
// instalada. Es una meta, no una variable CSS, así que hay que moverla a mano
// cuando cambia el tema; si no, la barra se queda del color del otro.
// Son exactamente los --color-bg de index.css: con otro tono, aunque sea un
// punto, la barra de estado se ve como una franja aparte sobre la cabecera, y
// el splash (index.html, imágenes de arranque de iOS) no casaría con la app.
const BARRA = { claro: '#ffffff', oscuro: 'var(--color-bg)' }

export function temaGuardado() {
  try {
    const v = localStorage.getItem(CLAVE)
    return TEMAS.includes(v) ? v : 'claro'
  } catch {
    // Safari en privado tira al leer localStorage.
    return 'claro'
  }
}

export function aplicarTema(tema) {
  const elegido = TEMAS.includes(tema) ? tema : 'claro'
  document.documentElement.dataset.tema = elegido
  pintarBarra()
  try { localStorage.setItem(CLAVE, elegido) } catch { /* ver arriba */ }
  return elegido
}

// Un evento de temporada (Halloween, Navidad… ver src/eventos) tiñe también la
// barra: si no, arriba del todo quedaría la franja crema de siempre sobre una
// app de otro color. Lo registra src/eventos al aplicarse; null es "ninguno".
let barraDelEvento = null
export function ponerBarraDelEvento(barra) {
  barraDelEvento = barra || null
  pintarBarra()
}

// La barra de estado sigue a lo que hay arriba del todo: el color del libro
// abierto o, en la Luniteca, el de la cabecera. Manda la ficha.
let barraDeFicha = null, barraDePantalla = null, barraDelLector = null
// Leyendo un EPUB, el color del papel, por encima de todo.
export function ponerBarraDelLector(color) { barraDelLector = color || null; pintarBarra() }
export function ponerBarraDeFicha(color) { barraDeFicha = color || null; pintarBarra() }
export function ponerBarraDePantalla(color) { barraDePantalla = color || null; pintarBarra() }

// Una hoja o una pantalla a medio subir oscurece lo de detrás: la barra también.
let velos = 0
export function oscurecerBarra() {
  velos++
  pintarBarra()
  return () => { velos--; pintarBarra() }
}

function pintarBarra() {
  // Con el splash puesto, la barra es la del splash (index.html).
  if (!arrancado()) return
  const tema = document.documentElement.dataset.tema === 'oscuro' ? 'oscuro' : 'claro'
  const color = conVelo(barraDelLector || barraDeFicha || barraDePantalla || barraDelEvento?.[tema] || BARRA[tema])
  if (color === pintada) return
  pintada = color
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color)
  ponerTestigo(color)
}
trasArranque(pintarBarra)

// Desde iOS 26 el iPhone no mira theme-color: toma el color de fondo del
// elemento fijo que haya arriba del todo, en el centro (WebKit,
// LocalFrameView::fixedContainerEdges). Sin uno puesto a propósito encontraba
// el <body>, que es fijo, y la franja se quedaba siempre blanca.
//
// Tiene que ser: hijo de <body>, de más de 10px de alto, de al menos el 90 % del
// ancho y con opacidad de 0,1 o más (la opacidad no cambia el color que toma,
// así que casi no se ve). La máscara transparente quita lo poco que se veía, que
// en la tablet era una franja sobre la ficha: WebKit no la tiene en cuenta ni
// para elegir el elemento ni para su color. Y uno NUEVO en cada cambio: solo vuelve a mirar cuando
// aparece o desaparece un elemento fijo, no cuando cambia de color.
const NADA = 'linear-gradient(transparent, transparent)'
let pintada = null, testigo = null
function ponerTestigo(color) {
  if (!('standalone' in navigator)) return   // solo iPhone y iPad
  const nuevo = document.createElement('div')
  nuevo.setAttribute('aria-hidden', 'true')
  nuevo.dataset.testigoBarra = ''
  Object.assign(nuevo.style, { position: 'fixed', top: 0, left: 0, right: 0, height: '12px', zIndex: 2147483647, pointerEvents: 'none', opacity: 0.11, backgroundColor: color, webkitMaskImage: NADA, maskImage: NADA })
  document.body.append(nuevo)
  testigo?.remove()
  testigo = nuevo
}

// El color ya resuelto (puede venir como var(--…)) y, si hay algo abierto
// encima, con su velo.
let lienzo = null
function conVelo(color) {
  const sonda = document.createElement('i')
  sonda.style.cssText = `display:none;color:${color}`
  document.body.append(sonda)
  const resuelto = getComputedStyle(sonda).color
  sonda.remove()
  lienzo ||= document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  lienzo.fillStyle = resuelto
  lienzo.fillRect(0, 0, 1, 1)
  if (velos > 0) {
    lienzo.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--color-velo').trim()
    lienzo.fillRect(0, 0, 1, 1)
  }
  const [r, g, b] = lienzo.getImageData(0, 0, 1, 1).data
  return `rgb(${r}, ${g}, ${b})`
}

// El cambio de tema, como encender y apagar la luz desde el propio botón.
//
// Al ENCENDER (vas a claro) la luz se abre desde el botón y llena la pantalla:
// se recorta la foto NUEVA, que va encima, con un círculo que crece.
// Al APAGAR (vas a oscuro) es al revés: la foto de ANTES —la clara— es la que
// va encima y se recoge hacia el botón hasta desaparecer, dejando ver lo
// oscuro que ya estaba debajo. Un círculo que crece en los dos casos se vería
// como "algo llega", no como una luz que se apaga.
//
// Lo hace la View Transitions API, que es la única forma de que se vea el
// contenido NUEVO apareciendo: el navegador guarda una foto de la pantalla de
// antes, aplica el cambio, y deja animar una encima de otra. Tapando con un
// color plano el contenido saldría de golpe al destaparlo.
//
// `alAplicar` va DENTRO de la transición a propósito, y esto es lo que la hace
// funcionar. Guardar la preferencia provoca un render de React, y su efecto
// vuelve a aplicar el tema; si eso pasa fuera, ocurre antes de que la
// transición saque la foto del "antes" —basta con que se cuele en un
// microtask— y entonces las dos fotos son idénticas: la animación corre
// entera sin que se vea absolutamente nada. Medido: al entrar en el callback
// el documento ya decía "oscuro".
//
// Si no hay View Transitions, o el sistema pide menos movimiento, el tema se
// aplica y ya. Es una gracia, no la funcionalidad: nunca debe impedir el
// cambio.
const DURACION = 520

export function cambiarDeTema(tema, origen, alAplicar = () => {}) {
  // Cuál de las dos fotos va encima depende de hacia dónde se va (ver arriba).
  conCirculo(origen, tema === 'oscuro' ? 'apagando' : 'encendiendo', () => { aplicarTema(tema); alAplicar() })
}

// El mismo círculo, para cualquier cambio que repinte la app entera de golpe:
// el tema y, también, encender o apagar la decoración de un evento de
// temporada (src/eventos). `aplicar` tiene que dejar el documento ya cambiado
// al volver —con flushSync si pasa por React—, por lo mismo que se explica
// arriba: si no, las dos fotos salen iguales y no se ve nada.
export function conCirculo(origen, gesto, aplicar) {
  const menosMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!document.startViewTransition || menosMovimiento || !origen) {
    aplicar()
    return
  }
  // Cuál de las dos fotos va encima lo decide el CSS a partir de esto, porque
  // el z-index de un ::view-transition-* no se puede poner desde JS.
  document.documentElement.dataset.transicion = gesto

  const transicion = document.startViewTransition(aplicar)
  transicion.ready.then(() => {
    const { x, y } = origen
    // El radio es hasta la esquina más lejana: si no, el círculo termina
    // antes de cubrir la pantalla y el último trozo cambia de golpe.
    const radio = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y),
    )
    const abierto = `circle(${radio}px at ${x}px ${y}px)`
    const cerrado = `circle(0px at ${x}px ${y}px)`
    const apagando = gesto === 'apagando'
    document.documentElement.animate(
      { clipPath: apagando ? [abierto, cerrado] : [cerrado, abierto] },
      {
        duration: DURACION,
        easing: 'cubic-bezier(0.32, 0.72, 0, 1)',
        // Apagando se recorta la foto de ANTES (la clara, que está encima) y
        // encendiendo la NUEVA. Siempre la de arriba: recortar la de abajo no
        // se vería, porque la otra la tapa entera.
        pseudoElement: apagando ? '::view-transition-old(root)' : '::view-transition-new(root)',
      },
    )
  }).catch(() => { /* si la transición se cancela, el tema ya está puesto */ })

  const limpiar = () => { delete document.documentElement.dataset.transicion }
  transicion.finished.then(limpiar, limpiar)
}

// ── El resto del aspecto ───────────────────────────────────────────────────
// Lo que no es el tema pero también se pinta desde :root: el color de acento,
// el grano del papel y el tamaño de las portadas en la cuadrícula. Igual que
// el tema: lo que manda es la cuenta (platform/preferencias, usarAspecto),
// pero se guarda una copia local para ponerlo antes del primer pintado
// (main.jsx) y que no se vea un instante el de por defecto.
//
// Los acentos: todos con más contraste que el rojo de por defecto, en claro
// y en oscuro, tanto como texto sobre la tarjeta como con el texto de un botón
// encima (calculado con la fórmula WCAG). Ninguno es verde: el verde es el de
// «leído», y la sección de «Leyendo» lleva el acento. Sus valores CSS viven en
// index.css (:root[data-acento=...]); estos solo pintan las muestras.
export const ACENTOS = [
  { id: 'terracota', nombre: 'Rojo', claro: '#b3202d', oscuro: '#f0525f' },
  { id: 'ocre',      nombre: 'Ocre',      claro: '#8a6118', oscuro: '#d9a54f' },
  { id: 'rosa',      nombre: 'Rosa',      claro: '#a8455a', oscuro: '#e58a9b' },
  { id: 'ciruela',   nombre: 'Ciruela',   claro: '#80496d', oscuro: '#c98fb6' },
  { id: 'azul',      nombre: 'Azul tinta', claro: '#3e5f8a', oscuro: '#86a8d4' },
  { id: 'pino',      nombre: 'Pino',      claro: '#2f6a6a', oscuro: '#6fb3ae' },
]

// Los colores que puede llevar cada sección de la estantería (Leyendo,
// Leídos, Por leer, Dropeados): el acento, los mismos seis de arriba y los
// tres de siempre de los estados (verde, gris y rojo). Sus valores en cada
// tema son variables --paleta-* de index.css.
export const COLORES_SECCION = [
  { id: 'acento', nombre: 'El de la app' },
  ...ACENTOS.map(a => ({ id: a.id, nombre: a.nombre, claro: a.claro, oscuro: a.oscuro })),
  { id: 'verde', nombre: 'Verde', claro: '#3f6b52', oscuro: '#6fae88' },
  { id: 'gris',  nombre: 'Gris',  claro: '#9a9184', oscuro: '#8d8375' },
  { id: 'rojo',  nombre: 'Teja',  claro: '#a4432b', oscuro: '#e07a5f' },
]
const IDS_SECCION = COLORES_SECCION.map(c => c.id)

export const ASPECTO = {
  acento:   { clave: 'luni_acento',   valores: ACENTOS.map(a => a.id), porDefecto: 'terracota' },
  diseno:   { clave: 'luni_diseno',   valores: ['portadas', 'cantos'], porDefecto: 'portadas' },
  portadas: { clave: 'luni_portadas', valores: ['pequenas', 'normales', 'grandes'], porDefecto: 'normales' },
  // El color de cada sección (data-color-reading, etc.). Por defecto, los de
  // siempre: Leyendo con el acento, Leídos en verde, Por leer en gris y
  // Dropeados en rojo; En pausa, en ocre.
  colorReading: { clave: 'luni_color_reading', valores: IDS_SECCION, porDefecto: 'acento' },
  colorPaused:  { clave: 'luni_color_paused',  valores: IDS_SECCION, porDefecto: 'ocre' },
  colorRead:    { clave: 'luni_color_read',    valores: IDS_SECCION, porDefecto: 'verde' },
  colorWant:    { clave: 'luni_color_want',    valores: IDS_SECCION, porDefecto: 'gris' },
  colorDropped: { clave: 'luni_color_dropped', valores: IDS_SECCION, porDefecto: 'rojo' },
}

const valido = (que, v) => (ASPECTO[que].valores.includes(v) ? v : ASPECTO[que].porDefecto)

export function aspectoGuardado(que) {
  try { return valido(que, localStorage.getItem(ASPECTO[que].clave)) } catch { return ASPECTO[que].porDefecto }
}

export function aplicarAspecto(que, valor) {
  const v = valido(que, valor)
  document.documentElement.dataset[que] = v
  if (que === 'diseno') pintarBarra()
  try { localStorage.setItem(ASPECTO[que].clave, v) } catch { /* Safari en privado */ }
  return v
}
