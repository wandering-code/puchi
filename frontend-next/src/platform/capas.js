import { useCallback, useEffect, useRef, useState } from 'react'

// El gesto de volver del móvil cierra lo último que se abrió: una hoja, la
// ficha de un libro, el menú lateral. Cada una de esas "capas" mete una
// entrada en el historial al abrirse y la deshace al cerrarse.
//
// Dos cosas que hay que hacer bien, y que costaron un cierre inesperado de la
// ficha al cambiar de estado:
//
// 1. UN SOLO listener de popstate para todas, no uno por capa. El evento se
//    reparte a todos los que escuchan, así que con una hoja abierta encima de
//    la ficha, un solo "atrás" cerraba las dos.
// 2. Los back() que pedimos nosotros al cerrar con un botón NO deben cerrar
//    nada más al volver. Se llevan contados: cuando llega su popstate, se
//    consume y ahí acaba. Sin esto, cerrar una hoja con un doble toque (o con
//    el toque fantasma que Safari manda a veces detrás del primero) pedía dos
//    back seguidos y el segundo se llevaba por delante la ficha de debajo.
//
// El pushState va en abrir(), no en un efecto: un efecto puede ejecutarse dos
// veces (StrictMode lo hace a propósito en desarrollo) y meteríamos dos
// entradas por apertura.
const pila = []
let backsPropios = 0
let listenerPuesto = false

// Con el gesto de volver de iOS, el propio sistema ya ha enseñado cómo se va la
// pantalla: animarla otra vez sería verla irse dos veces.
let yaAnimada = false
export const vueltaYaAnimada = () => yaAnimada

function asegurarListener() {
  if (listenerPuesto) return
  listenerPuesto = true
  window.addEventListener('popstate', ev => {
    yaAnimada = !!ev.hasUAVisualTransition
    setTimeout(() => { yaAnimada = false }, 100)
    if (backsPropios > 0) { backsPropios--; return }
    const capa = pila[pila.length - 1]
    if (capa) capa.cerrar({ desdeHistorial: true })
  })
}

// ¿Hay alguna capa abierta (menú, ficha, hoja…)? Para no recargar la app
// por una actualización con algo a medias (platform/actualizar.js).
export function hayCapasAbiertas() {
  return pila.length > 0
}

export function useCapa(valorCerrado = false) {
  const [abierta, setAbierta] = useState(valorCerrado)
  const cerrando = useRef(false)

  const abrir = useCallback((valor = true) => {
    cerrando.current = false
    window.history.pushState({ capa: true }, '')
    setAbierta(valor)
  }, [])

  const cerrar = useCallback((opciones = {}) => {
    // Segunda llamada a cerrar antes de que se complete la primera: se ignora.
    if (cerrando.current) return
    cerrando.current = true
    setAbierta(valorCerrado)
    if (!opciones.desdeHistorial) {
      backsPropios++
      window.history.back()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Depende de SI está abierta, no de con qué: la ficha guarda aquí la
  // entrada del libro, y cada vez que esa entrada se refresca (un cambio en
  // el servidor, borrar una foto…) el efecto volvía a correr y la ficha se
  // apilaba otra vez ENCIMA de la hoja que tuviera abierta — y entonces
  // "atrás" o Escape cerraban la ficha entera en vez de la hoja.
  const estaAbierta = !!abierta
  useEffect(() => {
    if (!estaAbierta) return
    asegurarListener()
    const capa = { cerrar }
    pila.push(capa)
    // Escape hace lo mismo que el gesto de volver, y solo en la capa de arriba.
    const alPulsar = (ev) => { if (ev.key === 'Escape' && pila[pila.length - 1] === capa) cerrar() }
    window.addEventListener('keydown', alPulsar)
    return () => {
      window.removeEventListener('keydown', alPulsar)
      const i = pila.indexOf(capa)
      if (i >= 0) pila.splice(i, 1)
    }
  }, [estaAbierta, cerrar])

  // Refrescar el contenido de una capa ya abierta (la ficha se resincroniza
  // con la entrada fresca cuando cambia en el servidor) sin tocar el
  // historial: no es abrir ni cerrar nada, es el mismo sitio con otros datos.
  return { abierta, abrir, cerrar, reemplazar: setAbierta }
}
