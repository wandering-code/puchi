// Del dedo al texto y del texto a las cajas que se pintan debajo: la selección y los
// subrayados del lector (paginador.js). No es la selección del navegador: en el
// iPhone trae su propio menú y se pelea con el gesto de pasar página.
//
// Todo en caracteres del documento, [desde, hasta), como la posición y los marcadores.
const BLOQUE = 'p, li, h1, h2, h3, h4, h5, h6, blockquote, dd, dt, pre, td, th, figcaption, div, section, article'
const DE_PALABRA = /[\p{L}\p{N}\p{M}'’\u00ad-]/u
const bloqueDe = x => x.nodo.parentElement.closest(BLOQUE)
const todoEl = p => (p.todo ??= p.doc.textContent)
const izqDe = p => p.doc.getBoundingClientRect().left

// El carácter que hay debajo de un punto de la pantalla, o el más cercano. Null si
// ahí no hay texto (una ilustración).
export function enPunto(p, pagina, x, y, lejos = 40) {
  const { ancho } = p.con, izq = izqDe(p), r = document.createRange(), pag = c => Math.floor((c.left - izq + 1) / ancho)
  let caja = null, suyo = null, cerca = Infinity
  for (const k of p.nodos) {
    if (k.a > pagina || k.b < pagina) continue
    r.selectNodeContents(k.nodo)
    for (const c of r.getClientRects()) {
      if (!c.width || pag(c) !== pagina) continue
      const d = Math.max(0, c.top - y, y - c.bottom) * 6 + Math.max(0, c.left - x, x - c.right)
      if (d < cerca) { cerca = d; caja = c; suyo = k }
    }
  }
  if (!suyo || cerca > lejos * 6) return null
  const { nodo, desde } = suyo
  const antes = i => {
    for (; i < nodo.length; i++) {
      r.setStart(nodo, i); r.setEnd(nodo, i + 1)
      const c = r.getClientRects()[0]
      if (!c) continue
      if (pag(c) !== pagina) return pag(c) < pagina
      const medio = (c.top + c.bottom) / 2
      return medio < caja.top ? true : medio > caja.bottom ? false : c.left <= x
    }
    return false
  }
  let si = 0, no = nodo.length
  while (no - si > 1) { const c = (si + no) >> 1; if (antes(c)) si = c; else no = c }
  return desde + si
}

const sinBordes = (p, [a, b]) => {
  const t = todoEl(p)
  while (a < b && /\s/.test(t[a])) a++
  while (b > a && /\s/.test(t[b - 1])) b--
  return [a, b]
}
const donde = (p, car) => Math.max(0, p.nodos.findIndex(x => x.desde + x.nodo.length > car))

// El párrafo entero de un carácter, aunque siga en la página siguiente.
export function parrafo(p, car) {
  const i = donde(p, car), suyo = bloqueDe(p.nodos[i])
  let a = i, b = i
  while (a > 0 && bloqueDe(p.nodos[a - 1]) === suyo) a--
  while (b < p.nodos.length - 1 && bloqueDe(p.nodos[b + 1]) === suyo) b++
  return sinBordes(p, [p.nodos[a].desde, p.nodos[b].desde + p.nodos[b].nodo.length])
}

// Su palabra. No sale del párrafo: entre uno y otro puede no haber ni un espacio.
export function palabra(p, car) {
  const t = todoEl(p), [min, max] = parrafo(p, car)
  let a = Math.max(min, Math.min(car, max - 1)), b = a + 1
  if (DE_PALABRA.test(t[a])) {
    while (a > min && DE_PALABRA.test(t[a - 1])) a--
    while (b < max && DE_PALABRA.test(t[b])) b++
  }
  return [a, b]
}

// Lo que dice, con cada párrafo en su línea.
export function textoDe(p, a, b) {
  let sale = '', previo = null
  for (const x of p.nodos) {
    const de = Math.max(a, x.desde), hasta = Math.min(b, x.desde + x.nodo.length)
    if (de >= hasta) continue
    if (previo) sale += bloqueDe(previo) !== bloqueDe(x) || x.nodo.previousSibling?.nodeName === 'BR' ? '\n' : previo.desde + previo.nodo.length < x.desde ? ' ' : ''
    sale += x.nodo.data.slice(de - x.desde, hasta - x.desde).replace(/\s+/g, ' ')
    previo = x
  }
  return sale.replace(/\u00ad/g, '').replace(/ *\n */g, '\n').replace(/ +/g, ' ').trim()
}

// Una caja por renglón, desde la esquina del documento.
export function cajasDe(p, a, b) {
  const o = p.doc.getBoundingClientRect(), { ancho } = p.con, r = document.createRange(), sale = []
  for (const x of p.nodos) {
    const de = Math.max(a, x.desde), hasta = Math.min(b, x.desde + x.nodo.length)
    if (de >= hasta) continue
    r.setStart(x.nodo, de - x.desde); r.setEnd(x.nodo, hasta - x.desde)
    for (const c of r.getClientRects()) {
      if (!c.width) continue
      const n = { x: c.left - o.left, y: c.top - o.top, fx: c.right - o.left, fy: c.bottom - o.top }
      n.pag = Math.floor((n.x + 1) / ancho)
      const u = sale[sale.length - 1], medio = (n.y + n.fy) / 2
      // Una cursiva a mitad de renglón es otro trozo: se juntan, que dos encima se ven más oscuros.
      if (u && u.pag === n.pag && medio > u.y && medio < u.fy) { u.x = Math.min(u.x, n.x); u.fx = Math.max(u.fx, n.fx); u.y = Math.min(u.y, n.y); u.fy = Math.max(u.fy, n.fy) } else sale.push(n)
    }
  }
  return sale
}
