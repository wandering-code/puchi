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
// Por dónde se abre: donde se dejó y, si no se ha leído aquí, por la página de la ficha.
export const porDondeSeAbre = (libro, numeros, va) => libro.pos || (va > 1 ? enDocumento(libro, numeros.sitio(va)) : { doc: 0, car: 0 })

export function crearNumeracion(libro, paginasDelLibro) {
  const papel = libro.pages, ultima = papel.length ? papel[papel.length - 1][0] : 0
  const total = paginasDelLibro || ultima || Math.max(1, Math.round(libro.total / CARACTERES_POR_PAGINA))
  const enRango = n => Math.max(1, Math.min(total, n))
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
