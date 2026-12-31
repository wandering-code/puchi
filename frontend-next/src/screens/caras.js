// Las mismas diez ilustraciones que la Puchi anterior (ahora en /v1), para
// que una cuenta creada aquí se vea igual allí.
//
// Lo que se GUARDA es siempre `/avatars/x.svg` desde la raíz, que es donde
// las sirve nginx para las dos Puchis (esta versión ya vive en la raíz, así
// que `guardar` y `ver` coinciden; se mantienen separados por si la app
// vuelve a vivir bajo un subpath en algún despliegue).
export const CARAS = [
  ['cat-surprised', 'Gato sorprendido'],
  ['dog-happy', 'Perro feliz'],
  ['panda-sleepy', 'Panda dormido'],
  ['octopus-cool', 'Pulpo con gafas'],
  ['owl-drowsy', 'Búho despistado'],
  ['frog-nervous', 'Rana nerviosa'],
  ['potato-happy', 'Patata feliz'],
  ['ghost-cheeky', 'Fantasma burlón'],
  ['cactus-cool', 'Cactus con gafas'],
  ['egg-happy', 'Huevo frito feliz'],
].map(([id, label]) => ({
  id,
  label,
  guardar: `/avatars/${id}.svg`,
  ver: `${import.meta.env.BASE_URL}avatars/${id}.svg`,
}))

// El color acompaña al nombre por toda la app (quién escribió cada mensaje,
// quién propuso un libro), así que conviene que se distingan entre sí más que
// que sean bonitos por separado.
export const COLORES = [
  '#b5603c', '#c2874a', '#3f6b52', '#4b7fa8',
  '#60a5fa', '#8b6bb1', '#c2528a', '#7a6f63',
]

// A cuánto se guarda la foto. 512 va sobrado para un avatar que se ve a 56px
// como mucho, y evita subir cuatro megas de una foto de móvil.
const LADO = 512

// Recorta la foto a un cuadrado por el centro y la reduce, en el propio
// navegador. No es el recortador con el que se elige el encuadre a mano que
// tiene la Puchi actual: se coge el centro, que es donde está la cara en
// prácticamente cualquier foto de perfil. Lo otro es una pantalla entera con
// su gesto de arrastrar y pellizcar, y no vale la pena para esto.
export function recortarCuadrada(fichero) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(fichero)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      const lado = Math.min(img.width, img.height)
      const lienzo = document.createElement('canvas')
      lienzo.width = LADO
      lienzo.height = LADO
      lienzo.getContext('2d').drawImage(
        img,
        (img.width - lado) / 2, (img.height - lado) / 2, lado, lado,
        0, 0, LADO, LADO,
      )
      lienzo.toBlob(b => (b ? resolve(b) : reject(new Error('sin blob'))), 'image/jpeg', 0.9)
    }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('no carga')) }
    img.src = url
  })
}
