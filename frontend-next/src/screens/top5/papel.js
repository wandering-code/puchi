// El canto de las hojas: cientos de hojas juntas, ninguna del mismo tono ni del
// todo recta, los cuadernillos marcándose y alguna que se separa. Se dibuja una
// vez, con el ancho de trazo de una hoja de verdad a la escala de la vitrina, y
// vale para todos los libros: uno gordo enseña más hojas, no hojas más gordas.
const GRUESO = 120, LARGO = 400, NITIDEZ = 3
let papel = null

function pintar() {
  const w = GRUESO * NITIDEZ, h = LARGO * NITIDEZ
  // Siempre el mismo papel: el azar sale de una semilla.
  let semilla = 7
  const azar = () => { semilla = (semilla * 16807) % 2147483647; return semilla / 2147483647 }
  const hojas = Array.from({ length: w + 24 }, () => ({ tono: 0, fase: 0, onda: 0 }))
  let cuaderno = 0, deriva = 0
  for (let x = 0; x < hojas.length;) {
    const ancho = azar() < .6 ? 1 : 2, tono = (azar() - .5) * 17
    deriva = deriva * .93 + (azar() - .5) * 3
    const marca = (cuaderno += ancho) > 24 + azar() * 6 ? -20 : 0
    if (marca) cuaderno = 0
    const fase = azar() * 6.28, onda = 1 + azar() * 5
    for (let i = 0; i < ancho && x < hojas.length; i++) hojas[x++] = { tono: tono + deriva + marca, fase, onda }
  }
  const lienzo = document.createElement('canvas'), c = lienzo.getContext('2d')
  lienzo.width = w; lienzo.height = h
  const img = c.createImageData(w, h), d = img.data
  for (let y = 0; y < h; y++) {
    const t = y / h, tuerce = 12 + Math.sin(t * 5.1 + 1) * 1.6 + Math.sin(t * 13 + 2) * .6, ix = Math.floor(tuerce), k = tuerce - ix
    for (let x = 0; x < w; x++) {
      const a = hojas[x + ix], b = hojas[x + ix + 1], n = (azar() - .5) * 5
      const v = (a.tono + Math.sin(t * 9 + a.fase) * a.onda) * (1 - k) + (b.tono + Math.sin(t * 9 + b.fase) * b.onda) * k + n
      const p = (y * w + x) * 4
      d[p] = 234 + v; d[p + 1] = 225 + v * 1.03; d[p + 2] = 207 + v * 1.1; d[p + 3] = 255
    }
  }
  c.putImageData(img, 0, 0)
  // Las que se separan un poco: un hueco fino que se abre y se cierra.
  for (let i = 0; i < 46; i++) {
    const x = azar() * w, y = azar() * h, l = h * (.12 + azar() * .4), g = c.createLinearGradient(0, y - l / 2, 0, y + l / 2)
    g.addColorStop(0, 'rgb(92 72 44 / 0)'); g.addColorStop(.5, `rgb(92 72 44 / ${.16 + azar() * .24})`); g.addColorStop(1, 'rgb(92 72 44 / 0)')
    c.fillStyle = g
    c.fillRect(x, y - l / 2, 1 + azar(), l)
  }
  const tumbado = document.createElement('canvas'), q = tumbado.getContext('2d')
  tumbado.width = h; tumbado.height = w
  q.rotate(Math.PI / 2); q.scale(1, -1); q.drawImage(lienzo, 0, 0)
  const url = l => new Promise(res => l.toBlob(b => res(b ? `url("${URL.createObjectURL(b)}")` : null)))
  return Promise.all([url(lienzo), url(tumbado)])
}

export function ponerPapel(raiz) {
  papel ||= pintar().catch(() => [])
  papel.then(([pie, tumbado]) => {
    if (!pie || !tumbado) return
    raiz.style.setProperty('--hojas', pie)
    raiz.style.setProperty('--hojas-tumbadas', tumbado)
  })
}
