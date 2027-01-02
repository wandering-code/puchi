import { paginaEnLado, totalEreader, totalPages } from '../luniteca/shelf'

// Las páginas del libro, que no son las pantallas del lector: una pantalla con
// letra grande es media página, y la página no cambia al cambiar la letra.
//
// Si el EPUB trae la numeración del papel, esa; si no, el texto repartido entre
// las páginas que tiene el libro en Puchi. `g` es un carácter del libro entero.
const CARACTERES_POR_PAGINA = 1500

// Las mismas que enseña la ficha: en un libro que se lleva en eReader, las suyas.
export function paginasDeLaFicha(entry) {
  const lado = entry.reading_format === 'ereader' && totalEreader(entry) ? 'ereader' : 'fisico'
  return { lado, paginas: lado === 'ereader' ? totalEreader(entry) : totalPages(entry), va: entry.status === 'read' ? 0 : paginaEnLado(entry, lado) || 0 }
}
// Por dónde se abre: donde se dejó. Pero manda la ficha: si va por otra página es que
// se ha seguido en papel, y se abre por ahí.
export function porDondeSeAbre(libro, numeros, entry) {
  // La del servidor: la de la app puede no haberse enterado aún de lo último leído.
  const { va } = paginasDeLaFicha({ ...entry, ...libro.shelf })
  if (va > 1 && !(libro.pos && Math.abs(va - numeros.pagina(enElLibro(libro, libro.pos))) <= 1)) return enDocumento(libro, numeros.sitio(va))
  return libro.pos || { doc: 0, car: 0 }
}

// Un ajuste nuevo quita los que ya no cuadran con él: más adelante en el texto no
// puede ser una página de antes.
export function conAjuste(libro, ajustes, nuevo) {
  const g = enElLibro(libro, nuevo)
  return [...ajustes.filter(x => { const d = enElLibro(libro, x) - g; return d && Math.sign(d) === Math.sign(x.page - nuevo.page) }), nuevo]
    .sort((a, b) => enElLibro(libro, a) - enElLibro(libro, b))
}

// El valor en `x` de una línea quebrada que pasa por esos puntos.
function enLinea(puntos, x) {
  let i = 1
  while (i < puntos.length - 1 && puntos[i][0] <= x) i++
  const [[x0, y0], [x1, y1]] = [puntos[i - 1], puntos[i]]
  return x1 > x0 ? y0 + (x - x0) / (x1 - x0) * (y1 - y0) : y1
}

// El papel lleva páginas sin texto (portadilla, créditos, blancas), así que a partes
// iguales no cuadra. `ajustes`, [{ doc, car, page }]: en qué página de su libro está
// cada punto, dicho por quien lee. Entre uno y otro, se reparte.
function conAjustes(libro, papel, total, k, ajustes) {
  const base = papel.length ? papel.map(([p, g]) => [g, Math.max(1, p * k)]) : [[0, 1]]
  if (base[0][0] > 0) base.unshift([0, 1])
  base.push([libro.total, total + 1])
  const suyas = ajustes.map(a => [enElLibro(libro, a), a.page]), cambia = suyas.map(([g, p]) => [enLinea(base, g), p])
  if (cambia[0][0] > 1) cambia.unshift([1, 1])
  cambia.push([total + 1, total + 1])
  const puntos = [...base.map(([g, p]) => [g, enLinea(cambia, p)]), ...suyas].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const pagina = g => Math.max(1, Math.min(total, Math.floor(enLinea(puntos, g) + 1e-6)))
  return {
    total, pagina,
    // El primer carácter de la página.
    sitio: n => { let a = 0, b = libro.total; while (a < b) { const c = (a + b) >> 1; if (pagina(c) >= Math.min(n, total)) b = c; else a = c + 1 } return a },
  }
}

export function crearNumeracion(libro, paginasDelLibro, ajustes = []) {
  const papel = libro.pages, ultima = papel.length ? papel[papel.length - 1][0] : 0
  const total = paginasDelLibro || ultima || Math.max(1, Math.round(libro.total / CARACTERES_POR_PAGINA))
  const enRango = n => Math.max(1, Math.min(total, n))
  const validos = ajustes.filter(a => a.page <= total && a.doc < libro.docs.length)
  if (validos.length) return conAjustes(libro, papel, total, ultima ? total / ultima : 1, validos)
  if (!papel.length) {
    return {
      total,
      pagina: g => enRango(1 + Math.floor(g / libro.total * total)),
      sitio: n => Math.ceil((enRango(n) - 1) / total * libro.total),
    }
  }
  // La edición del EPUB puede tener otras páginas que la tuya: se pasan a las tuyas.
  const k = total / ultima
  return {
    total,
    pagina: g => {
      let a = 0, b = papel.length
      while (b - a > 1) { const c = (a + b) >> 1; if (papel[c][1] <= g) a = c; else b = c }
      return papel[a][1] > g ? 1 : enRango(Math.round(papel[a][0] * k))
    },
    sitio: n => (enRango(n) === 1 ? 0 : (papel.find(([p]) => Math.round(p * k) >= enRango(n)) || papel[papel.length - 1])[1]),
  }
}

// De un carácter del libro entero a (documento, carácter).
export function enDocumento(libro, g) {
  const i = libro.docs.findIndex(([desde, largo]) => g < desde + largo)
  return i < 0 ? { doc: libro.docs.length - 1, car: 0 } : { doc: i, car: g - libro.docs[i][0] }
}
export const enElLibro = (libro, { doc, car }) => libro.docs[doc][0] + Math.min(car, libro.docs[doc][1])

// En qué punto del índice se está: el último que ya ha empezado.
export function enElIndice(libro, { doc, car }) {
  let sale = -1
  libro.toc.forEach((x, i) => { if (x.doc < doc || (x.doc === doc && x.car <= car)) sale = i })
  return sale
}
