import { useEffect, useState } from 'react'

// Saca el color del lomo de la propia portada, para que el libro de la balda
// se parezca al que tienes en la mano.
//
// Se mira la FRANJA IZQUIERDA de la portada, no la imagen entera: en un libro
// real el lomo continúa por ahí, así que ese borde es lo más parecido que hay
// a su color. Un promedio de toda la portada saldría lavado (casi siempre
// tirando a gris) porque mezcla ilustración, cielo, tipografía y márgenes.
//
// Devuelve { color, luz } o null. `luz` es la luminosidad real de la franja
// (0-100), para decidir el color del texto que va encima.
//
// Solo funciona con portadas del MISMO ORIGEN: las que el servidor ya ha
// cacheado en /uploads. Con una de covers.openlibrary.org el navegador
// prohíbe leer los píxeles del canvas y salta la excepción — ahí se devuelve
// null y el lomo se queda con su color por defecto. Cuando esta vista se
// asiente, lo suyo es calcularlo en el servidor al cachear la portada y
// guardarlo con el libro; esto de aquí no haría falta.

const CACHE_MEMORIA = new Map()
const CLAVE = 'luni_colores_lomo2'

function cacheDisco() {
  try { return JSON.parse(localStorage.getItem(CLAVE) || '{}') } catch { return {} }
}

function guardarEnDisco(url, color) {
  try {
    const todo = cacheDisco()
    todo[url] = color
    // Un tope para no llenar el almacenamiento: con cientos de libros esto
    // crecería sin fin. Al pasarse, se empieza de cero — recalcular cuesta
    // unos milisegundos por portada.
    const claves = Object.keys(todo)
    if (claves.length > 500) return localStorage.setItem(CLAVE, JSON.stringify({ [url]: color }))
    localStorage.setItem(CLAVE, JSON.stringify(todo))
  } catch { /* modo privado o almacenamiento lleno: se queda en memoria */ }
}

function aHsl(r, g, b) {
  const rr = r / 255, gg = g / 255, bb = b / 255
  const max = Math.max(rr, gg, bb), min = Math.min(rr, gg, bb)
  const l = (max + min) / 2
  let h = 0, s = 0
  if (max !== min) {
    const d = max - min
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    if (max === rr) h = ((gg - bb) / d + (gg < bb ? 6 : 0)) / 6
    else if (max === gg) h = ((bb - rr) / d + 2) / 6
    else h = ((rr - gg) / d + 4) / 6
  }
  return { h: h * 360, s: s * 100, l: l * 100 }
}

// El color en el que está escrito el TÍTULO en la portada, para escribirlo
// igual en el lomo. Sin leer una sola letra y sin OCR:
//
//   1. Se cuantizan los colores en una rejilla gruesa. El grupo más numeroso
//      es el fondo.
//   2. De cada grupo se mira cuánto BORDE tiene por superficie. Aquí está la
//      gracia: una letra es un trazo fino, casi todo borde; un sol, una faja o
//      un cielo son manchas, casi todo interior. Sin esta cuenta, en una
//      portada ilustrada salía elegido el sol en vez del título.
//   3. Gana el que más resalte del fondo teniendo forma de letra.
//
// Aun así no sabe qué es una letra: si una portada lleva una filigrana fina y
// el título en un color plano, se equivocará. Es una aproximación, no una
// lectura.
function colorDelTitulo(ctx, ancho, alto) {
  const { data } = ctx.getImageData(0, 0, ancho, alto)
  const clave = i => (data[i] >> 5) * 10000 + (data[i + 1] >> 5) * 100 + (data[i + 2] >> 5)
  const grupos = new Map()
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      const i = (y * ancho + x) * 4
      if (data[i + 3] < 16) continue
      const k = clave(i)
      const g = grupos.get(k) || { n: 0, borde: 0, r: 0, g: 0, b: 0 }
      g.n++; g.r += data[i]; g.g += data[i + 1]; g.b += data[i + 2]
      // ¿toca algo que no sea de su color? Entonces es borde.
      const vecinos = [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]
      for (const [vx, vy] of vecinos) {
        if (vx < 0 || vy < 0 || vx >= ancho || vy >= alto) continue
        if (clave((vy * ancho + vx) * 4) !== k) { g.borde++; break }
      }
      grupos.set(k, g)
    }
  }
  const lista = [...grupos.values()]
    .map(g => ({ n: g.n, filo: g.borde / g.n, r: g.r / g.n, g: g.g / g.n, b: g.b / g.n }))
  if (lista.length < 2) return null
  lista.sort((a, b) => b.n - a.n)
  const total = lista.reduce((suma, g) => suma + g.n, 0)
  const fondo = lista[0]
  const luz = c => (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) / 255

  let mejor = null
  for (const g of lista.slice(1)) {
    const parte = g.n / total
    // Ni cuatro píxeles sueltos ni media portada.
    if (parte < 0.004 || parte > 0.30) continue
    const contraste = Math.abs(luz(g) - luz(fondo))
    if (contraste < 0.20) continue
    // Un texto ronda el 0,5 de borde por píxel; una mancha, menos de 0,2.
    if (g.filo < 0.42) continue
    const nota = contraste * g.filo
    if (!mejor || nota > mejor.nota) mejor = { ...g, nota, parte }
  }
  if (!mejor) return null
  return {
    r: Math.round(mejor.r), g: Math.round(mejor.g), b: Math.round(mejor.b),
    parte: +mejor.parte.toFixed(3), filo: +mejor.filo.toFixed(2),
  }
}

// Sin esperar: el color si ya se sabe (también si se sabe que no hay:
// null), o undefined si todavía hay que leer la portada. Lo usa el lomo para
// no pasar ni un fotograma por su color de reserva cuando el bueno ya está
// guardado. La copia del disco se lee UNA vez: con trescientos lomos
// montándose a la vez, parsear el localStorage en cada uno era carísimo.
let discoLeido = null
export function colorConocido(url) {
  if (!url) return null
  if (CACHE_MEMORIA.has(url)) return CACHE_MEMORIA.get(url)
  if (!discoLeido) discoLeido = cacheDisco()
  if (discoLeido[url] === undefined) return undefined
  CACHE_MEMORIA.set(url, discoLeido[url])
  return discoLeido[url]
}

// Las portadas que se están leyendo, para no leer la misma dos veces a la
// vez (la pedían a la vez la espera de la balda, el propio lomo y la
// precarga de la estantería), y dos filas por orden de llegada —lo que se
// va a ver ya, y lo demás— de pocas en pocas: con la estantería entera
// pidiendo a la vez, las portadas de los lomos de arriba llegaban tan tarde
// como las del fondo.
const leyendo = new Map()   // url → pedido
const urgentes = []
const normales = []
let enMarcha = 0
const A_LA_VEZ = 4

function leer(pedido) {
  enMarcha++
  leerColor(pedido.url).then(color => {
    CACHE_MEMORIA.set(pedido.url, color)
    guardarEnDisco(pedido.url, color)
    pedido.listo(color)
  }).finally(() => { leyendo.delete(pedido.url); enMarcha--; siguiente() })
}

function siguiente() {
  while (enMarcha < A_LA_VEZ && (urgentes.length || normales.length)) leer(urgentes.length ? urgentes.shift() : normales.shift())
}

// `urgente`: es de un lomo que se va a enseñar ya. `ahora`: es del libro que se
// está abriendo, y no espera ninguna fila.
export function colorDePortada(url, { urgente = false, ahora = false } = {}) {
  if (!url) return Promise.resolve(null)
  const sabido = colorConocido(url)
  if (sabido !== undefined) return Promise.resolve(sabido)
  const yaPedido = leyendo.get(url)
  if (yaPedido) {
    if (ahora) {
      for (const fila of [urgentes, normales]) if (fila.includes(yaPedido)) { fila.splice(fila.indexOf(yaPedido), 1); leer(yaPedido); break }
      return yaPedido.promesa
    }
    const i = normales.indexOf(yaPedido)
    if (urgente && i >= 0) urgentes.push(...normales.splice(i, 1))
    return yaPedido.promesa
  }
  const pedido = { url }
  pedido.promesa = new Promise(listo => { pedido.listo = listo })
  leyendo.set(url, pedido)
  if (ahora) { leer(pedido); return pedido.promesa }
  if (urgente) urgentes.push(pedido)
  else normales.push(pedido)
  siguiente()
  return pedido.promesa
}

function leerColor(url) {
  return new Promise(resolve => {
    const terminar = resolve
    const img = new Image()
    // Solo si viene de otro sitio: pedir una nuestra así la guarda el navegador
    // como otra distinta, y la siguiente portada igual tendría que bajarla otra
    // vez (volvía a la balda en blanco).
    if (new URL(url, location.href).origin !== location.origin) img.crossOrigin = 'anonymous'
    img.onerror = () => terminar(null)
    img.onload = () => {
      try {
        // Se dibuja SOLO el 14% izquierdo de la portada, estirado a un lienzo
        // diminuto: el navegador hace el promedio por nosotros al escalar, y
        // leer 4x16 píxeles es instantáneo.
        const lienzo = document.createElement('canvas')
        lienzo.width = 4
        lienzo.height = 16
        const ctx = lienzo.getContext('2d', { willReadFrequently: true })
        ctx.drawImage(img, 0, 0, Math.max(1, Math.round(img.width * 0.14)), img.height, 0, 0, 4, 16)
        const { data } = ctx.getImageData(0, 0, 4, 16)

        // La portada entera, aparte y en pequeño, para buscar el color del
        // título.
        const lienzoTitulo = document.createElement('canvas')
        // 96x144 y no menos: a la mitad los renglones se emborronan, el texto
        // deja de tener borde propio y la cuenta del filo no distingue nada.
        lienzoTitulo.width = 96
        lienzoTitulo.height = 144
        const ctxTitulo = lienzoTitulo.getContext('2d', { willReadFrequently: true })
        ctxTitulo.imageSmoothingEnabled = false
        ctxTitulo.drawImage(img, 0, 0, 96, 144)
        const tinta = colorDelTitulo(ctxTitulo, 96, 144)

        // Se promedia dando más peso a los píxeles con color: si no, cuatro
        // píxeles de margen blanco se llevan por delante el color real de la
        // franja.
        let r = 0, g = 0, b = 0, peso = 0
        for (let i = 0; i < data.length; i += 4) {
          // Los píxeles transparentes no cuentan. Sin esto, una portada con
          // alfa (un PNG recortado, un SVG) arrastraba la media al negro: el
          // tono salía bien pero la luminosidad se iba a 3 sobre 100, y con
          // ella la decisión de si el lomo es claro u oscuro.
          const alfa = data[i + 3] / 255
          if (alfa < 0.06) continue
          const max = Math.max(data[i], data[i + 1], data[i + 2])
          const min = Math.min(data[i], data[i + 1], data[i + 2])
          const p = (0.25 + (max - min) / 255) * alfa   // gris pesa poco, color pesa mucho
          r += data[i] * p; g += data[i + 1] * p; b += data[i + 2] * p; peso += p
        }
        // Portada entera transparente: no hay color que sacar.
        if (!peso) return terminar(null)
        const { h, s, l } = aHsl(r / peso, g / peso, b / peso)
        // Se lleva al rango de un lomo: ni un amarillo fluorescente ni un
        // blanco, que en una balda entera quedarían fatal y no dejarían leer
        // el título encima.
        const color = `hsl(${Math.round(h)} ${Math.round(Math.min(Math.max(s, 18), 55))}% ${Math.round(Math.min(Math.max(l, 24), 46))}%)`
        // La luz ORIGINAL de la franja, sin acotar: es la del fondo que se ve
        // de verdad (la portada estirada), y de ella depende si el título se
        // lee mejor en blanco o en negro. Hay portadas claras — la de "El
        // problema final" es gris azulado — donde el texto blanco se pierde.
        terminar({ color, luz: Math.round(l), tinta })
      } catch {
        // getImageData con una imagen de otro origen: no se puede leer.
        terminar(null)
      }
    }
    img.src = url
  })
}

// Leer por adelantado el color de un montón de portadas, para que los lomos no
// se vean "cargar" cuando aparecen.
//
// El color de un lomo sale de mirar su portada, y eso pide descargarla y leerla
// píxel a píxel. Hecho a la carta —cuando el lomo entra en pantalla— se veía
// llegar: bajabas y los lomos cambiaban de color delante de ti. Adelantándolo
// en cuanto se sabe qué libros hay, para cuando se abre la estantería ya están
// casi todos, y a la siguiente visita todos (quedan guardados).
//
// De pocas en pocas (la fila normal de colorDePortada): de golpe son
// trescientas imágenes a la vez, y en un móvil eso compite con lo que de
// verdad se está mirando.
export function precargarColores(urls) {
  for (const url of new Set((urls || []).filter(Boolean))) colorDePortada(url)
  return () => {}
}

// El tinte de una tarjeta con el color de la portada de su libro: el de las
// tarjetas de «Leyendo» en la estantería, y el de las vistas de añadir (#85),
// para que un libro se sienta como ESE libro y no como una fila más.
//
// Llega después (hay que descargar la portada y mirarla), así que la tarjeta
// nace neutra y se tiñe con un fundido (ver TinteDePortada) en vez de dar un
// salto de color. Si la portada es de un sitio que no deja leer sus píxeles
// (Google Books), se queda neutra: esto es un adorno, no puede romper nada.
export function usarTinteDePortada(url) {
  const paleta = usarPaletaDePortada(url)
  if (!paleta) return undefined
  return {
    backgroundColor: `color-mix(in srgb, ${paleta.color} var(--tinte-libro), var(--color-surface))`,
    borderColor: `color-mix(in srgb, ${paleta.color} var(--tinte-libro-borde), var(--color-line))`,
  }
}

// La caja de esas tarjetas. El tinte va en una capa aparte (TinteDePortada),
// que aparece con un fundido de opacidad.
export const TARJETA_TENIDA = 'relative isolate rounded-xl2 border border-line bg-surface'

// La paleta a secas ({ color, luz, tinta }), o null mientras no se sepa. Al
// cambiar de portada, la conocida sale en el mismo render: la ficha se abre ya
// con su color.
export function usarPaletaDePortada(url, ahora = false) {
  const [estado, setEstado] = useState(() => ({ url, paleta: colorConocido(url) || null }))
  const actual = estado.url === url ? estado : { url, paleta: colorConocido(url) || null }
  if (actual !== estado) setEstado(actual)
  useEffect(() => {
    let vigente = true
    colorDePortada(url, { urgente: true, ahora }).then(p => { if (vigente) setEstado({ url, paleta: p || null }) })
    return () => { vigente = false }
  }, [url, ahora])
  return actual.paleta
}
