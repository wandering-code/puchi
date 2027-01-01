// Una página del EPUB impresa en un lienzo, para poder curvarla. Cada palabra va
// donde la ha puesto el navegador al repartir el texto (../lector/panel.js), así que
// es la misma página, con sus renglones y sus guiones.
const fuentes = new Map()
function fuenteDe(ctx, cs) {
  const clave = `${cs.fontStyle} ${cs.fontVariantCaps === 'small-caps' ? 'small-caps ' : ''}${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`
  if (!fuentes.has(clave)) {
    ctx.font = clave
    const m = ctx.measureText('x')
    fuentes.set(clave, { clave, sube: m.fontBoundingBoxAscent, mide: m.fontBoundingBoxAscent + m.fontBoundingBoxDescent })
  }
  return fuentes.get(clave)
}
const LETRA = /\p{L}/u
const seVe = c => c && c !== 'transparent' && !/^rgba\(.*, 0\)$/.test(c)

// Lo que no es texto pero se pinta: fondos y filetes. Se mira una vez por capítulo.
function adornos(p) {
  if (p.adornos) return p.adornos
  p.adornos = []
  for (const el of p.doc.querySelectorAll('*')) {
    const cs = getComputedStyle(el), lados = ['Top', 'Right', 'Bottom', 'Left'].map(l => (cs[`border${l}Style`] === 'none' ? 0 : parseFloat(cs[`border${l}Width`])))
    if (el.tagName !== 'IMG' && (seVe(cs.backgroundColor) || lados.some(Boolean))) p.adornos.push({ el, lados })
  }
  return p.adornos
}

// `escala`: píxeles del lienzo por cada uno de la página. `izquierda`: qué lado es,
// que el pliegue le cae al otro.
export function imprimir(lienzo, p, pag, { ancho, alto, escala, papel, izquierda, pie }) {
  lienzo.width = Math.round(ancho * escala); lienzo.height = Math.round(alto * escala)
  const ctx = lienzo.getContext('2d')
  ctx.setTransform(escala, 0, 0, escala, 0, 0)
  ctx.fillStyle = papel
  ctx.fillRect(0, 0, ancho, alto)
  if (p) {
    const caja = p.doc.getBoundingClientRect(), X = caja.left + pag * ancho, Y = caja.top
    const aqui = r => r.width > 0 && r.left - X > -1 && r.left - X < ancho - 1
    for (const { el, lados: [a, b, c, d] } of adornos(p)) {
      for (const r of el.getClientRects()) {
        if (!aqui(r)) continue
        const cs = getComputedStyle(el), x = r.left - X, y = r.top - Y
        if (seVe(cs.backgroundColor)) { ctx.fillStyle = cs.backgroundColor; ctx.fillRect(x, y, r.width, r.height) }
        if (a) { ctx.fillStyle = cs.borderTopColor; ctx.fillRect(x, y, r.width, a) }
        if (c) { ctx.fillStyle = cs.borderBottomColor; ctx.fillRect(x, y + r.height - c, r.width, c) }
        if (d) { ctx.fillStyle = cs.borderLeftColor; ctx.fillRect(x, y, d, r.height) }
        if (b) { ctx.fillStyle = cs.borderRightColor; ctx.fillRect(x + r.width - b, y, b, r.height) }
      }
    }
    ctx.globalCompositeOperation = 'multiply'
    for (const i of p.doc.querySelectorAll('img')) {
      const r = i.getBoundingClientRect()
      if (!aqui(r) || !i.naturalWidth) continue
      const k = Math.min(r.width / i.naturalWidth, r.height / i.naturalHeight), w = i.naturalWidth * k, h = i.naturalHeight * k
      try { ctx.drawImage(i, r.left - X + (r.width - w) / 2, r.top - Y + (r.height - h) / 2, w, h) } catch { /* una foto rota no deja sin página */ }
    }
    ctx.globalCompositeOperation = 'source-over'
    ctx.textBaseline = 'alphabetic'
    const r = document.createRange()
    for (const { nodo, a, b } of p.nodos) {
      if (a > pag || b < pag) continue
      const padre = nodo.parentElement, cs = getComputedStyle(padre)
      if (cs.visibility === 'hidden' && padre.style.visibility === 'hidden') continue
      const f = fuenteDe(ctx, cs), cambia = { uppercase: 'toLocaleUpperCase', lowercase: 'toLocaleLowerCase' }[cs.textTransform]
      const subraya = cs.textDecorationLine.includes('underline')
      ctx.fillStyle = cs.color
      const poner = (texto, c) => {
        if (!aqui(c)) return
        if (cambia) texto = texto[cambia]()
        // La capitular de ::first-letter no dice su tamaño: se saca de lo que ocupa.
        const k = Math.abs(c.height / f.mide - 1) > .15 ? c.height / f.mide : 1
        ctx.font = f.clave
        const mide = ctx.measureText(texto).width * k, x = c.left - X, y = c.top - Y + f.sube * k
        // Si no mide lo mismo que en la página, se ajusta a su hueco.
        ctx.save()
        ctx.translate(x, y)
        ctx.scale(k * (mide > 0 && Math.abs(mide - c.width) > .4 ? c.width / mide : 1), k)
        ctx.fillText(texto, 0, 0)
        ctx.restore()
        if (subraya) ctx.fillRect(x, y + 1.5, c.width, .7)
      }
      for (const m of nodo.data.matchAll(/\S+/g)) {
        const desde = m.index, hasta = desde + m[0].length
        r.setStart(nodo, desde); r.setEnd(nodo, hasta)
        const cajas = r.getClientRects()
        if (!cajas.length) continue
        if (cajas.length === 1) { poner(m[0], cajas[0]); continue }
        // Partida entre dos renglones, o entre dos páginas: letra a letra, a ver por dónde.
        let i = desde, primera = null, antes = null
        for (let j = desde; j <= hasta; j++) {
          let c = null
          if (j < hasta) { r.setStart(nodo, j); r.setEnd(nodo, j + 1); c = [...r.getClientRects()].findLast(x => x.width > 0); if (!c) continue }
          if (antes && (!c || Math.abs(c.top - antes.top) > antes.height * .5 || c.left < antes.left - 1)) {
            const trozo = nodo.data.slice(i, j), guion = c && LETRA.test(nodo.data[j - 1]) && LETRA.test(nodo.data[j])
            ctx.font = f.clave
            // Según el navegador, la caja de la última letra cuenta ya el guion o no.
            const ocupa = antes.right - primera.left, raya = ctx.measureText('-').width, dentro = guion && ocupa > ctx.measureText(trozo).width + raya * .5
            poner(guion ? `${trozo}-` : trozo, { left: primera.left, top: primera.top, width: ocupa + (guion && !dentro ? raya : 0), height: primera.height })
            i = j; primera = null
          }
          primera ||= c
          antes = c
        }
      }
    }
    for (const li of p.doc.querySelectorAll('li')) {
      const cs = getComputedStyle(li)
      if (cs.listStyleType === 'none') continue
      r.selectNodeContents(li)
      const c = r.getClientRects()[0]
      if (!c || !aqui(c)) continue
      const f = fuenteDe(ctx, cs), n = [...li.parentElement.children].filter(x => x.tagName === 'LI').indexOf(li) + (li.parentElement.start || 1)
      ctx.font = f.clave; ctx.fillStyle = cs.color; ctx.textAlign = 'right'
      ctx.fillText(li.parentElement.tagName === 'OL' ? `${n}.` : '•', c.left - X - 6, c.top - Y + f.sube)
      ctx.textAlign = 'left'
    }
    if (pie) {
      ctx.font = '12px ui-serif, "New York", Georgia, serif'; ctx.fillStyle = '#8a7a63'; ctx.textAlign = 'center'
      ctx.fillText(pie, ancho / 2, alto - 16)
      ctx.textAlign = 'left'
    }
  }
  // Hacia el pliegue la hoja se hunde un poco.
  const g = izquierda ? ctx.createLinearGradient(ancho, 0, 0, 0) : ctx.createLinearGradient(0, 0, ancho, 0)
  for (const [d, o] of [[0, .3], [.02, .19], [.05, .1], [.1, .04], [.17, 0], [.985, 0], [1, .05]]) g.addColorStop(d, `rgba(84, 58, 26, ${o})`)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, ancho, alto)
}
