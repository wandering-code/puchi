// Un documento del EPUB repartido en páginas con las columnas de CSS: cada columna
// es una página y siguen hacia la derecha. Lo usan el lector (paginador.js) y el
// libro abierto en 3D (../top5/libreta.js).
//
// `m`, las medidas: { ancho, alto, lado, arriba, abajo, letra, interlineado, tinta,
// fondo, acento, fuente, mezcla }.
// La base va antes que los estilos del libro, y lo que no se negocia, después.
const BASE = `
:host { position: absolute; top: 0; contain: layout style; }
.doc { text-align: justify; hyphens: auto; -webkit-hyphens: auto; overflow-wrap: break-word; }
p { margin: 0 0 .5em; } h1, h2, h3, h4 { text-align: left; line-height: 1.2; hyphens: none; -webkit-hyphens: none; }
blockquote { margin: 1em 1.5em; } table { max-width: 100%; border-collapse: collapse; } pre { white-space: pre-wrap; }
`
const fijo = ({ ancho, alto, lado, arriba, abajo, letra, interlineado, tinta, fondo, acento, fuente, mezcla }) => `
.doc {
  box-sizing: border-box !important; width: ${ancho}px !important; height: ${alto}px !important; max-width: none !important;
  margin: 0 !important; padding: ${arriba}px ${lado}px ${abajo}px !important; border: 0 !important; float: none !important; display: block !important;
  columns: auto !important; column-width: ${ancho - 2 * lado}px !important; column-gap: ${2 * lado}px !important; column-fill: auto !important;
  font-size: ${letra}px !important; line-height: ${interlineado} !important; color: ${tinta}; background: ${fondo};
  orphans: 2; widows: 2; -webkit-text-size-adjust: 100%; text-size-adjust: 100%;
}
.doc * { line-height: inherit; max-width: 100%; }
.doc :is(h1, h2, h3, h4, h5, h6) { line-height: 1.2; break-after: avoid; break-inside: avoid; }
.doc :is(img) { max-height: ${Math.floor((alto - arriba - abajo) * .98)}px !important; object-fit: contain; break-inside: avoid; mix-blend-mode: ${mezcla}; }
.doc a { color: inherit; text-decoration: none; } .doc a[data-doc] { color: ${acento}; cursor: pointer; }
${fuente ? `.doc, .doc :not(pre, code, kbd, samp) { font-family: ${fuente} !important; }` : ''}
.senal { position: absolute; border-radius: 3px; background: ${acento}; opacity: 0; pointer-events: none; animation: senal 2.4s ease-out; }
/* Por debajo del texto y por encima del papel, que es el fondo del panel. */
.subrayado, .elegido { position: absolute; z-index: -1; border-radius: 3px; pointer-events: none; }
.elegido { background: ${acento}; opacity: .28; }
.connota { position: absolute; width: 8px; height: 8px; margin: -5px 0 0 -3px; border-radius: 50%; background: ${acento}; pointer-events: none; }
.tirador { position: absolute; z-index: 1; width: 2px; background: ${acento}; pointer-events: none; }
.tirador::after { content: ''; position: absolute; left: -6px; width: 14px; height: 14px; border-radius: 50%; background: ${acento}; }
.tirador[data-de="a"]::after { bottom: 100%; } .tirador[data-de="b"]::after { top: 100%; }
@keyframes senal { 0%, 60% { opacity: .35; } 100% { opacity: 0; } }
`

// `montar()` lo pone en la página, que sin estar puesto no se puede medir. `m()`
// da las medidas de ese momento. `tarde()`: ha llegado una foto que no se esperó.
export async function levantarPanel({ n, host, datos, urlDe, m, montar, tarde }) {
  const raiz = host.shadowRoot || host.attachShadow({ mode: 'open' })
  const fija = document.createElement('style'), libro = document.createElement('style'), base = document.createElement('style'), doc = document.createElement('div')
  base.textContent = BASE
  libro.textContent = datos.css
  doc.className = `doc ${datos.clase}`
  doc.lang = datos.lengua || 'es'
  doc.innerHTML = datos.html
  const p = { n, host, raiz, fija, doc, anclas: datos.anclas, x: 0, paginas: 1, nodos: [], con: null }
  const fotos = [...doc.querySelectorAll('img[data-res]')]
  for (const i of fotos) { i.draggable = false; i.src = urlDe(i.dataset.res) }
  raiz.replaceChildren(base, libro, fija, doc)
  montar?.()
  // Las fotos cambian el reparto: se esperan, pero no para siempre.
  if (fotos.length) {
    let pasado = false
    await Promise.race([Promise.all(fotos.map(i => i.decode().catch(() => {}))), new Promise(k => setTimeout(() => { pasado = true; k() }, 4000))])
    if (pasado && tarde) for (const i of fotos) if (!i.complete) i.addEventListener('load', () => { if (p.host.isConnected) tarde(p) }, { once: true })
  }
  await document.fonts?.ready
  medir(p, m())
  return p
}

export function medir(p, m) {
  if (p.con !== m) { p.fija.textContent = fijo(m); p.con = m }
  const izq = p.doc.getBoundingClientRect().left
  p.de = r => Math.max(0, Math.floor((r.left - izq + 1) / m.ancho))
  p.nodos = []
  let n = 0, ultima = 0
  const r = document.createRange(), paseo = document.createTreeWalker(p.doc, NodeFilter.SHOW_TEXT)
  while (paseo.nextNode()) {
    const nodo = paseo.currentNode, desde = n
    n += nodo.length
    if (!/\S/.test(nodo.data)) continue
    r.selectNodeContents(nodo)
    const cajas = r.getClientRects()
    if (!cajas.length) continue
    const a = p.de(cajas[0]), b = p.de(cajas[cajas.length - 1])
    p.nodos.push({ nodo, desde, a, b })
    ultima = Math.max(ultima, b)
  }
  for (const i of p.doc.querySelectorAll('img')) { const c = i.getBoundingClientRect(); if (c.width) ultima = Math.max(ultima, p.de(c)) }
  p.largo = n
  p.paginas = ultima + 1
}

// Un carácter del documento: su nodo y la caja donde está dibujado.
function caracter(p, car) {
  let i = p.nodos.findIndex(x => x.desde + x.nodo.length > car)
  if (i < 0) return null
  const r = document.createRange()
  for (; i < p.nodos.length; i++) {
    const { nodo, desde } = p.nodos[i]
    for (let c = Math.max(0, car - desde), tope = Math.min(nodo.length, c + 400); c < tope; c++) {
      r.setStart(nodo, c); r.setEnd(nodo, c + 1)
      const k = r.getClientRects()[0]
      if (k && /\S/.test(nodo.data[c])) return k
    }
  }
  return null
}

// Medir con el panel movido no importa: todo va contra su propio borde.
export function paginaDe(p, car) {
  const m = p.con
  if (!car) return 0
  const k = caracter(p, car)
  if (!k) return p.paginas - 1
  return Math.min(p.paginas - 1, Math.max(0, Math.floor((k.left - p.doc.getBoundingClientRect().left + 1) / m.ancho)))
}

// El primer carácter de una página.
export function primero(p, pag) {
  const m = p.con
  if (!pag) return 0
  const x = p.nodos.find(y => y.b >= pag)
  if (!x) return p.largo
  if (x.a >= pag) return x.desde
  const r = document.createRange(), izq = p.doc.getBoundingClientRect().left
  let no = 0, si = x.nodo.length
  while (si - no > 1) {
    const c = (si + no) >> 1
    r.setStart(x.nodo, c); r.setEnd(x.nodo, c + 1)
    const cajas = r.getClientRects(), k = cajas[cajas.length - 1]
    if (k && Math.floor((k.left - izq + 1) / m.ancho) >= pag) si = c; else no = c
  }
  return x.desde + si
}
