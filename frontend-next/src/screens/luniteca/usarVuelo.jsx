import { useCallback, useMemo, useRef } from 'react'

// De qué libro de la lista sale la ficha y a cuál vuelve. La animación en sí
// está en vuelo.js y la lanza PantallaFicha; aquí solo se recuerda qué se tocó.
//
// Lo usan las tres estanterías: la tuya, la de cualquiera y la del club.
//
// `libro.buscar()` da la portada (o el lomo) que se ve AHORA: la misma que se
// tocó o, si la lista se ha vuelto a pintar —al cambiar el estado desde la
// ficha el libro se va a otra sección—, la nueva. Cada libro de una lista
// lleva data-libro con el id de su entrada, y lo que vuela, data-tapa.
//
// También recuerda en qué lista estaba el libro, para pasar al de al lado desde
// la ficha (`paso`, ver pasarLibro.js). Es la que se ve en la pantalla, en su
// orden: una sección, o un año de los leídos. Se queda como estaba al abrir la
// ficha: cambiarle el estado a un libro no te lleva a otra lista. Al final de un
// año no se salta al siguiente. `shelf`: de dónde salen los libros.
const LISTAS = '.seccion-lote, .mesa, .pila, .ano-meses, .pila-ano'
const sitiosDe = id => [...document.querySelectorAll(`[data-scroll="pantalla"] [data-libro="${id}"]`)]
function listaDe(id, nodo) {
  const n = nodo || sitiosDe(id).find(seVe) || sitiosDe(id)[0]
  const caja = n?.closest('[data-lista-libros]') || n?.closest(LISTAS)
  return caja ? [...new Set([...caja.querySelectorAll('[data-libro]')].map(e => e.dataset.libro))] : []
}

// Que el libro al que se ha pasado se vea en la lista de detrás, para que al
// cerrar vuelva a su sitio.
function traerALaVista(id) {
  const todos = sitiosDe(id)
  if (!todos.length || todos.some(seVe)) return
  const zona = todos[0].closest('[data-scroll="pantalla"]'), r = todos[0].getBoundingClientRect()
  zona.scrollTo({ top: zona.scrollTop + r.top + r.height / 2 - innerHeight / 2, behavior: 'instant' })
}

export function usarVuelo(ficha, shelf = null) {
  const tocado = useRef({ id: null, nodo: null, sinVuelo: true })
  const lista = useRef([])

  const abrirLibro = useCallback((entrada, nodo) => {
    tocado.current = { id: entrada.id, nodo: nodo || null, sinVuelo: false }
    lista.current = listaDe(entrada.id, nodo)
    ficha.abrir(entrada)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ficha.abrir])

  // La ficha que llega en la URL sube sin más: no ha salido de ningún sitio.
  const abrirSinVuelo = useCallback(entrada => {
    tocado.current = { id: entrada.id, nodo: null, sinVuelo: true }
    lista.current = listaDe(entrada.id)
    ficha.abrir(entrada)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ficha.abrir])

  // Encima de algo que tapa la lista (la vitrina del top 5): sube y baja, y no
  // busca su sitio en la lista, que no se ve.
  const abrirEncima = useCallback(entrada => {
    tocado.current = { id: null, nodo: null, sinVuelo: true }
    lista.current = []
    ficha.abrir(entrada)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ficha.abrir])

  // Pasar a otro libro con la ficha ya abierta (sus sugerencias): al cerrar
  // vuelve al sitio del nuevo, si se ve; si no, la ficha baja.
  const cambiarSinVuelo = useCallback(entrada => {
    tocado.current = { id: entrada.id, nodo: null, sinVuelo: false }
    lista.current = listaDe(entrada.id)
    ficha.reemplazar(entrada)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ficha.reemplazar])

  const paso = useMemo(() => {
    const entrada = id => shelf?.find(e => String(e.id) === String(id)) || null
    return {
      entrada,
      // El de al lado: lado 1, el siguiente; -1, el anterior.
      vecino(id, lado) {
        const ids = lista.current, i = ids.indexOf(String(id))
        if (i < 0) return null
        for (let j = i + lado; j >= 0 && j < ids.length; j += lado) { const e = entrada(ids[j]); if (e) return e }
        return null
      },
      ir(nueva) {
        tocado.current = { id: nueva.id, nodo: null, sinVuelo: false }
        ficha.reemplazar(nueva)
        traerALaVista(nueva.id)
      },
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shelf, ficha.reemplazar])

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

  return { vuelo: vuelo.current, abrirLibro, abrirSinVuelo, abrirEncima, cambiarSinVuelo, cerrarFicha: ficha.cerrar, paso }
}

const seVe = n => {
  const r = n.getBoundingClientRect()
  return r.width > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth
}
