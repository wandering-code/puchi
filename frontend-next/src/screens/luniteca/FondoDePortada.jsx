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

export default function FondoDePortada({ url }) {
  const ref = useRef(null)
  useLayoutEffect(() => {
    const destino = ref.current
    let vigente = true
    const pintar = () => {
      const de = hechas.get(url)
      destino.width = de.width; destino.height = de.height
      destino.getContext('2d').drawImage(de, 0, 0)
      destino.dataset.lista = ''
    }
    delete destino.dataset.lista // que no asome la del libro anterior
    if (!url) return
    if (hechas.has(url)) { pintar(); return }
    const img = new Image()
    const lista = () => {
      if (!vigente || !img.naturalWidth) return
      if (hechas.size > 40) hechas.delete(hechas.keys().next().value)
      hechas.set(url, difuminar(img))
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
  }, [url])
  return <canvas ref={ref} aria-hidden />
}
