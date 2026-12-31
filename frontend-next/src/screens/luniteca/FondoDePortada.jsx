import { useLayoutEffect, useRef } from 'react'

// La portada, ampliada y muy difuminada, detrás de ella misma. Sin
// `filter: blur()`: se encoge a unos pocos puntos y se va doblando de tamaño, que
// da el mismo efecto y es un dibujo quieto, sin coste al moverse. Cada portada se
// hace una vez.
const hechas = new Map()
const lienzo = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h })

function difuminar(img) {
  let w = 12, h = 15, de = img
  // Primero a la mitad y a la mitad: de golpe a 12 puntos, el navegador se salta
  // casi toda la imagen y el color que sale es el de unos píxeles sueltos.
  for (let x = 96, y = 120; x >= w; x /= 2, y /= 2) { const c = lienzo(x, y); c.getContext('2d').drawImage(de, 0, 0, x, y); de = c }
  while (w < 192) {
    w *= 2; h *= 2
    const c = lienzo(w, h), g = c.getContext('2d')
    g.imageSmoothingQuality = 'high'
    g.drawImage(de, 0, 0, w, h)
    de = c
  }
  return de
}

// La portada a dos tintas, para «Cantos»: en gris y estampada sobre el color del
// libro. Se dibuja una vez y queda quieta; sin leer píxeles, que con las portadas
// de otros sitios no se puede.
const BORROSO = [1, 2, 3, 2] // cuánto se corre en cada pasada
function estampar(img, color) {
  const w = 720, h = 960, gris = lienzo(w, h), g = gris.getContext('2d')
  g.imageSmoothingQuality = 'high'
  // A lo ancho y algo más, y desde arriba: es donde suele estar el dibujo.
  const k = Math.max(w / img.naturalWidth, h / img.naturalHeight) * 1.18
  g.drawImage(img, (w - img.naturalWidth * k) / 2, -img.naturalHeight * k * 0.03, img.naturalWidth * k, img.naturalHeight * k)
  g.globalCompositeOperation = 'saturation'
  g.fillStyle = '#808080'
  g.fillRect(0, 0, w, h)
  // Un poco desenfocada, para que no compita con el título (Safari no tiene
  // `filter` en el lienzo): en pequeño, se promedia varias veces consigo misma
  // corrida unos puntos. Encogerla y estirarla sin más dejaba cuadritos.
  let borrosa = gris
  const reducir = n => {
    const paso = lienzo(w / n, h / n), p = paso.getContext('2d')
    p.imageSmoothingQuality = 'high'
    p.drawImage(borrosa, 0, 0, paso.width, paso.height)
    borrosa = paso
  }
  reducir(2); reducir(4)
  for (const d of BORROSO) {
    const paso = lienzo(w / 4, h / 4), p = paso.getContext('2d')
    ;[[0, 0], [d, d], [-d, d], [d, -d], [-d, -d]].forEach(([dx, dy], i) => { p.globalAlpha = 1 / (i + 1); p.drawImage(borrosa, dx, dy) })
    borrosa = paso
  }
  reducir(2)
  const c = lienzo(w, h), x = c.getContext('2d')
  x.imageSmoothingQuality = 'high'
  x.fillStyle = color
  x.fillRect(0, 0, w, h)
  x.globalCompositeOperation = 'hard-light'
  x.globalAlpha = 0.5
  x.drawImage(borrosa, 0, 0, w, h)
  x.globalCompositeOperation = 'multiply'
  x.globalAlpha = 0.55
  x.fillStyle = color
  x.fillRect(0, 0, w, h)
  return c
}

export function EstampaDePortada({ url, color }) {
  return <Dibujo url={url} clave={`${color}|${url}`} hacer={(img, nodo) => estampar(img, getComputedStyle(nodo).backgroundColor)} />
}

export default function FondoDePortada({ url }) {
  return <Dibujo url={url} clave={url} hacer={difuminar} />
}

function Dibujo({ url, clave, hacer }) {
  const ref = useRef(null)
  useLayoutEffect(() => {
    const destino = ref.current
    let vigente = true
    const pintar = () => {
      const de = hechas.get(clave)
      destino.width = de.width; destino.height = de.height
      destino.getContext('2d').drawImage(de, 0, 0)
      destino.dataset.lista = ''
    }
    delete destino.dataset.lista // que no asome la del libro anterior
    if (!url) return
    if (hechas.has(clave)) { pintar(); return }
    const img = new Image()
    const lista = () => {
      if (!vigente || !img.naturalWidth) return
      if (hechas.size > 24) hechas.delete(hechas.keys().next().value)
      hechas.set(clave, hacer(img, destino))
      pintar()
    }
    img.src = url
    if (img.complete) lista()
    else img.onload = () => {
      if (!vigente) return
      lista()
      destino.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 350, easing: 'ease-out' })
    }
    return () => { vigente = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave])
  return <canvas ref={ref} aria-hidden />
}
