// Lo último que enseñó cada pantalla.
//
// Cada pantalla vuelve a pedir sus datos al montarse, y montarse es cada vez
// que se entra en ella desde el menú: volver a la Luniteca era verla vacía (la
// cabecera y las cajas) y luego rellenarse, aunque se acabara de estar allí.
// Con esto se pinta al instante con lo que ya había y se refresca por detrás,
// como cualquier app nativa: lo que haya cambiado entra en cuanto llega.
//
// Lo que se recuerda con `enDisco` sobrevive además a cerrar la app: así se
// abre ya con los libros puestos (#101). Lo nuevo se pide igual, y al abrir se
// le espera un momento (platform/arranque.js) para no enseñar lo viejo y
// cambiarlo a la vista. Todo se borra al cerrar sesión.
const PREFIJO = 'puchi_copia:'
const guardado = new Map()
const porEscribir = new Map()
let turno = 0

export function recordado(clave) {
  if (guardado.has(clave)) return guardado.get(clave)
  try {
    const texto = localStorage.getItem(PREFIJO + clave)
    if (!texto) return undefined
    const valor = JSON.parse(texto)
    guardado.set(clave, valor)
    return valor
  } catch { return undefined }
}

export function recordar(clave, valor, { enDisco = false } = {}) {
  if (valor == null) guardado.delete(clave)
  else guardado.set(clave, valor)
  if (!enDisco) return
  // Al disco con calma: puntuar arrastrando cambia el valor muchas veces.
  porEscribir.set(clave, valor)
  clearTimeout(turno)
  turno = setTimeout(escribir, 1000)
}

function escribir() {
  clearTimeout(turno)
  for (const [clave, valor] of porEscribir) {
    try {
      if (valor == null) localStorage.removeItem(PREFIJO + clave)
      else localStorage.setItem(PREFIJO + clave, JSON.stringify(valor))
    } catch {
      // Sin sitio: mejor sin copia que con una vieja.
      try { localStorage.removeItem(PREFIJO + clave) } catch { /* Safari privado */ }
    }
  }
  porEscribir.clear()
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') escribir() })

// ¿Ha llegado lo mismo que ya había? Entonces no hay que repintar nada.
export function loMismo(a, b) {
  return a === b || (!!a && !!b && JSON.stringify(a) === JSON.stringify(b))
}

export function olvidarTodo() {
  guardado.clear()
  porEscribir.clear()
  clearTimeout(turno)
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith(PREFIJO)) localStorage.removeItem(k)
  } catch { /* Safari privado */ }
}
