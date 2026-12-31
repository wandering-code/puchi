// La barra de abajo se aparta mientras se escribe y mientras hay algo abierto a
// pantalla completa. Cómo y cuándo se mueve lo decide el CSS (.barra en
// index.css) a partir de dos atributos en <html>:
//
//   data-escribe          hay un campo con el foco.
//   data-ficha="abierta"  hay algo abierto encima: la barra se va.
//             "vuelve"    el libro vuelve a su sitio: la barra regresa cuando
//                         ya está llegando.
//             "deshace"   se ha cerrado a medio abrir: marcha atrás.
const raiz = document.documentElement

// Puede haber un libro abierto y, encima, otra pantalla (el reproductor): van
// aparte, para que al cerrar una no vuelva la barra por debajo de la otra.
let ficha = null, encima = 0
function pintar() {
  const como = ficha || (encima ? 'abierta' : null)
  if (como) raiz.dataset.ficha = como
  else delete raiz.dataset.ficha
}

export function ponerFicha(como) {
  ficha = como
  pintar()
}

export function algoEncima() {
  encima++
  pintar()
  return () => { encima--; pintar() }
}

export function ponerEscribe(si) {
  if (si) raiz.dataset.escribe = ''
  else delete raiz.dataset.escribe
}
