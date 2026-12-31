import { useCallback, useRef } from 'react'

// De qué libro de la lista sale la ficha y a cuál vuelve. La animación en sí
// está en vuelo.js y la lanza PantallaFicha; aquí solo se recuerda qué se tocó.
//
// Lo usan las tres estanterías: la tuya, la de cualquiera y la del club.
//
// `libro.buscar()` da la portada (o el lomo) que se ve AHORA: la misma que se
// tocó o, si la lista se ha vuelto a pintar —al cambiar el estado desde la
// ficha el libro se va a otra sección—, la nueva. Cada libro de una lista
// lleva data-libro con el id de su entrada, y lo que vuela, data-tapa.
export function usarVuelo(ficha) {
  const tocado = useRef({ id: null, nodo: null, sinVuelo: true })

  const abrirLibro = useCallback((entrada, nodo) => {
    tocado.current = { id: entrada.id, nodo: nodo || null, sinVuelo: false }
    ficha.abrir(entrada)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ficha.abrir])

  // La ficha que llega en la URL sube sin más: no ha salido de ningún sitio.
  const abrirSinVuelo = useCallback(entrada => {
    tocado.current = { id: entrada.id, nodo: null, sinVuelo: true }
    ficha.abrir(entrada)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ficha.abrir])

  // Encima de algo que tapa la lista (la vitrina del top 5): sube y baja, y no
  // busca su sitio en la lista, que no se ve.
  const abrirEncima = useCallback(entrada => {
    tocado.current = { id: null, nodo: null, sinVuelo: true }
    ficha.abrir(entrada)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ficha.abrir])

  // Pasar a otro libro con la ficha ya abierta (sus sugerencias): al cerrar
  // vuelve al sitio del nuevo, si se ve; si no, la ficha baja.
  const cambiarSinVuelo = useCallback(entrada => {
    tocado.current = { id: entrada.id, nodo: null, sinVuelo: false }
    ficha.reemplazar(entrada)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ficha.reemplazar])

  const vuelo = useRef(null)
  vuelo.current ||= {
    alAbrir: () => !tocado.current.sinVuelo,
    buscar() {
      const { id, nodo } = tocado.current
      const tapaDe = n => (n.matches('[data-tapa]') ? n : n.querySelector('[data-tapa]'))
      if (nodo?.isConnected && nodo.dataset.libro === String(id)) return tapaDe(nodo)
      if (id == null) return null
      const todos = [...document.querySelectorAll(`[data-scroll="pantalla"] [data-libro="${id}"]`)].map(tapaDe).filter(Boolean)
      return todos.find(seVe) || todos[0] || null
    },
  }

  return { vuelo: vuelo.current, abrirLibro, abrirSinVuelo, abrirEncima, cambiarSinVuelo, cerrarFicha: ficha.cerrar }
}

const seVe = n => {
  const r = n.getBoundingClientRect()
  return r.width > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth
}
