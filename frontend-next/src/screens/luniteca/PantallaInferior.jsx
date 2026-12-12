import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { usarNodoQuieto, usarPantallaOcupada, usarPantallaQuieta } from '../../ui/quieto'
import { LLEGADA, SALIDA, enCss } from '../../ui/curvas'
import { createPortal } from 'react-dom'
import { motion, usePresence } from 'motion/react'
import { useArrastreParaCerrar } from '../../ui/arrastre'
import { FONDO_REBOTE, TINTE } from './panel'
import { usarBiblioteca } from './estantes'

// Una pantalla completa que sube desde abajo: la ficha de un libro y añadir
// libro. Es la hermana mayor de HojaInferior — misma llegada y mismo gesto para
// cerrar, pero ocupando casi todo el alto en vez de lo que mida su contenido.
//
// Se usa para lo que tiene mucho dentro o cambia de tamaño mientras se usa: una
// hoja que crece y encoge según lo que enseñe da un salto cada vez, y eso se
// nota (pasó con las pestañas de Buscar y A mano).
//
// NO lleva su propio AnimatePresence: quien la usa la monta dentro del suyo, y
// así la animación de salida funciona al desmontarla.

// Lo que se deja ver de la pantalla de debajo, arriba del todo. No llega al
// borde a propósito: esa franja recuerda que lo de abajo sigue ahí y que esto
// se cierra, igual que las hojas del propio iPhone. En un móvil con notch se
// usa el alto de la zona segura, que ya deja el hueco justo bajo la barra de
// estado.
const HUECO = 'max(2rem, env(safe-area-inset-top))'

export default function PantallaInferior({
  abierta = true, onCerrar, cabecera, children, pie = null,
  aparicion = 'subir', visible = true, refCuerpo = null, desdeAbajo = false,
  // Por defecto 50. El reproductor de audiolibros va a 55: se abre desde la
  // ficha de un libro, que también es una PantallaInferior, y tiene que
  // quedar encima aunque esté montado antes en la página.
  nivel = 50,
  // Para quien pone arriba una cabecera teñida (añadir libro, #85): la
  // franja del asa va del mismo tinte, y el rebote de iOS al tirar hacia
  // abajo estando arriba no enseña el fondo claro (ver más abajo).
  cabeceraTenida = false,
}) {
  // `aparicion`: 'subir' es la de siempre. 'fundido' es para cuando el libro ya
  // ha volado hasta aquí desde la estantería: la pantalla no puede subir
  // también, porque entonces la portada se movería mientras el libro aterriza
  // sobre ella.
  const subiendo = aparicion === 'subir'
  // PRUEBA: con el estilo «Biblioteca», el panel es un mueble: el asa, un
  // tirador de latón en un canto de madera, y dentro, papel (panel-biblio en
  // index.css).
  const biblio = usarBiblioteca()
  // Igual que HojaInferior y que el menú lateral: el armazón se queda montado
  // y solo se mueve. Quien la usa la mantiene montada con la última ficha que
  // se abrió, así que al abrir la siguiente no hay que levantar nada.
  const aVista = abierta && visible
  // Con 'fundido' la pantalla ya está en su sitio desde el primer fotograma
  // aunque no se vea: así se puede medir dónde cae su portada mientras el libro
  // todavía está volando hacia ella.
  // El gesto de cerrar va solo en el asa. Si estuviera en todo el panel, Motion
  // le pondría touch-action al elemento que contiene el scroll y el contenido
  // no se podría desplazar con el dedo (ver ui/arrastre.js).
  const arrastre = useArrastreParaCerrar(onCerrar, { umbral: 110 })
  const cuerpo = useRef(null)
  // Quien la usa puede querer el nodo del scroll (la conversación del chat lo
  // necesita para irse al último mensaje cuando llega uno nuevo). Se le pasa
  // por aquí en vez de que lo busque en el documento a ciegas.
  const ponerCuerpo = (nodo) => {
    cuerpo.current = nodo
    if (refCuerpo) refCuerpo.current = nodo
  }
  // Mientras la ficha va de un sitio a otro —subiendo o bajando— no se
  // desplaza nada: ni ella ni la pantalla de debajo. Un scroll a media
  // animación se ve como un tirón, y con el libro volando además lo deja
  // aterrizando donde ya no hay nada.
  //
  // Y al abrirse llega siempre por arriba: como ya no se desmonta al cerrarla,
  // sin esto la siguiente (o la misma otra vez) aparecía por donde se hubiera
  // quedado.
  // ¿Nace ya abierta? La ficha vive premontada y cerrada, así que no debe
  // animar nada al montarse (initial={false}); pero "añadir libro" se monta
  // en el momento de abrirse, y con initial={false} aparecía plantada en su
  // sitio, sin subir. Cada una necesita un arranque distinto.
  const nacioAbierta = useRef(abierta)
  // Y el arranque de la que nace abierta no se confía a `initial`: las
  // pantallas van dentro de un <AnimatePresence initial={false}> (App.jsx,
  // Shell.jsx), y Motion arrastra ese `false` a TODO lo que se monte después
  // dentro de la pantalla con la que arrancó la app. Si arrancabas en la
  // Luniteca, la primera ficha de la sesión aparecía de golpe, opaca, en vez
  // de fundirse mientras el libro vuela (medido: opacidad 1 desde el primer
  // fotograma; entrando desde otra pantalla, se fundía bien). Así que la que
  // nace abierta pinta su primer fotograma en el punto de partida —abajo, o
  // transparente— y arranca hacia su sitio en el siguiente, llegue como llegue.
  const [estreno, setEstreno] = useState(nacioAbierta.current)
  useEffect(() => {
    if (!estreno) return
    const id = requestAnimationFrame(() => setEstreno(false))
    return () => cancelAnimationFrame(id)
  }, [estreno])
  // ¿Sigue montada, o quien la usa la está quitando? La ficha vive premontada
  // y esto vale siempre true; "añadir libro" sí se monta y se desmonta, y es
  // lo que avisa de que se está yendo para que baje en vez de desaparecer.
  //
  // Al quitarla, AnimatePresence espera a que se llame a `quitar`: la bajada
  // es una transición CSS y Motion no sabe cuándo acaba (ver el panel).
  const [presente, quitar] = usePresence()
  useEffect(() => {
    if (presente || !quitar) return
    // Red de seguridad por si la transición no llega a correr (ya estaba abajo).
    const id = setTimeout(quitar, SALIDA.duration * 1000 + 150)
    return () => clearTimeout(id)
  }, [presente, quitar])
  const arriba = presente && abierta && !(estreno && subiendo)
  // Subiendo, el panel llega con su curva y se ve entero todo el rato: aparece
  // al abrir y se apaga cuando ya ha salido de la pantalla. Con el libro
  // volando no se mueve: se planta donde toca de un fotograma para otro,
  // todavía transparente, y lo que se ve es el fundido, que es largo y empieza
  // algo después de arrancar el vuelo, para que la ficha vaya apareciendo
  // mientras el libro sube. Al cerrarse así, se espera a que el fundido acabe
  // antes de aparcarla abajo. Y al quitarla del todo, baja.
  const transicion = !presente
    ? `transform ${enCss(SALIDA)}`
    : subiendo
      ? `transform ${enCss(abierta ? LLEGADA : SALIDA)}, opacity 0s linear ${abierta ? 0 : 0.32}s`
      : `transform 0s linear ${abierta ? 0 : 0.34}s, opacity 0.34s ease-out ${aVista ? 0.14 : 0}s`

  const [moviendose, setMoviendose] = useState(false)
  const estrenada = useRef(false)
  const colchon = useRef(null)
  // Al acabar la animación se espera un pelín antes de devolver el gesto. Sin
  // esto iba muy justo —medido: la ficha se quedaba quieta a 448ms y el gesto
  // volvía a 481ms—, y basta con que el muelle asiente un poco más lento para
  // que se pueda desplazar la ficha mientras todavía se está colocando.
  const soltarConCalma = () => {
    clearTimeout(colchon.current)
    colchon.current = setTimeout(() => setMoviendose(false), 140)
  }
  useLayoutEffect(() => {
    // El primer render no es un movimiento: la ficha nace donde le toca.
    if (!estrenada.current) { estrenada.current = true; if (!abierta) return }
    // Al abrirse llega siempre por el principio… salvo un chat, donde el
    // principio es el final: lo último dicho es lo que se viene a leer.
    if (abierta && cuerpo.current) {
      cuerpo.current.scrollTop = desdeAbajo ? cuerpo.current.scrollHeight : 0
    }
    // Si se cerró arrastrando, la capa de dentro se quedó donde se soltó (ver
    // el panel, abajo): vuelve a su sitio ahora, con la pantalla aún fuera.
    if (abierta) arrastre.y.set(0)
    clearTimeout(colchon.current)
    setMoviendose(true)
    // Red de seguridad, y no un adorno: si el panel ya está donde tiene que
    // estar, no hay transición y nada avisa de que haya terminado, así que
    // sin esto el gesto se quedaba cortado PARA SIEMPRE. Pasaba justo en la
    // primera ficha que se abría en cada sesión, que es la que se monta ya
    // colocada; las siguientes sí animan y se soltaban solas.
    const suelta = setTimeout(() => setMoviendose(false), 900)
    return () => { clearTimeout(suelta); clearTimeout(colchon.current) }
  }, [abierta])
  // Mientras se va tampoco se desplaza nada: es el mismo movimiento que al
  // cerrarla desde dentro, y allí ya se bloqueaba.
  usarPantallaQuieta(moviendose || !presente)
  // Y tampoco se desplaza mientras haya algo más en marcha —el libro volando,
  // sin ir más lejos—, que acaba después que ella.
  const ocupada = usarPantallaOcupada()
  const quieta = moviendose || ocupada || !presente
  usarNodoQuieto(cuerpo, quieta)

  return createPortal(
    <>
      {/* La franja que queda a la vista, oscurecida: lo de detrás se reconoce
          pero no compite con lo que hay delante. */}
      <motion.div
        // Sin backdrop-blur: bajo el velo oscuro casi no se notaba, y en el
        // iPhone desenfocar la pantalla entera cuesta GPU en cada fotograma.
        className="fixed inset-0 bg-velo"
        initial={false}
        animate={{ opacity: abierta && !estreno ? 1 : 0 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.25 }}
        style={{ pointerEvents: abierta ? 'auto' : 'none', zIndex: nivel }}
        onClick={() => onCerrar()}
        aria-hidden
      />

      {/* Dos capas, cada una con un movimiento (lo mismo que HojaInferior).
          La de fuera sube, baja y se funde con transiciones CSS, que hace el
          navegador en la GPU a la frecuencia de la pantalla —120 Hz en un
          iPhone Pro—, como el cambio de tema (ver enCss en ui/curvas.js). La
          de dentro sigue al dedo al arrastrar el asa. Con Motion se movía
          desde JavaScript, fotograma a fotograma, y Safari deja eso a 60.

          Las dos propiedades llevan SIEMPRE su regla. Antes se animaba solo
          una según el modo, y como el modo cambia al cerrarse (el vuelo acaba
          y se vuelve a 'subir'), la ficha se aparcaba abajo recuperando la
          opacidad, y la siguiente que llegaba con vuelo se veía un fotograma
          abajo del todo antes de plantarse en su sitio. */}
      <div
        data-panel="pantalla"
        className={`fixed inset-x-0 bottom-0 ${biblio ? 'caja-biblio' : ''}`}
        style={{
          zIndex: nivel,
          top: HUECO,
          pointerEvents: abierta && presente ? 'auto' : 'none',
          willChange: 'transform',
          transform: arriba ? 'translateY(0%)' : 'translateY(100%)',
          opacity: aVista && !(estreno && !subiendo) ? 1 : 0,
          transition: transicion,
        }}
        inert={!abierta || !presente}
        onTransitionEnd={ev => {
          if (ev.target !== ev.currentTarget) return
          if (!presente) quitar?.()
          else soltarConCalma()
        }}
      >
      <motion.div
        data-estilo={biblio ? 'biblioteca' : undefined}
        className={`flex h-full flex-col bg-bg sombra-panel ${biblio ? 'panel-biblio' : 'rounded-t-[28px] border-t border-line'}`}
        ref={arrastre.panel}
        style={{ y: arrastre.y }}
      >
        {/* El asa ya no necesita apartarse de la zona segura: el panel entero
            empieza por debajo de ella. */}
        <div {...arrastre.asa} className={`flex shrink-0 cursor-grab justify-center pb-1 pt-2 active:cursor-grabbing ${biblio ? 'asa-biblio' : cabeceraTenida ? `rounded-t-[28px] ${TINTE}` : ''}`}>
          <span className="h-1 w-10 rounded-full bg-line" />
        </div>

        {/* Con cabecera teñida, lo mismo que en la Luniteca (ver usarPanel):
            el rebote de iOS al tirar hacia abajo enseña el fondo de la zona
            que se desplaza, no lo que hay encima, así que ese fondo es del
            tinte en su mitad de arriba y el contenido lleva el suyo propio
            (también bajo las esquinas redondeadas de la cabecera). */}
        <div
          ref={ponerCuerpo}
          className={`flex-1 overflow-y-auto overscroll-contain ${biblio ? 'fondo-biblio' : ''}`}
          style={cabeceraTenida && !biblio ? { background: FONDO_REBOTE } : undefined}
        >
          {cabeceraTenida || biblio ? (
            <div className={`min-h-full ${biblio ? 'papel-biblio' : 'bg-bg'}`}>
              {cabecera}
              {children}
            </div>
          ) : (
            <>
              {cabecera}
              {children}
            </>
          )}
        </div>

        {/* El pie va FUERA del scroll: lo usa la conversación del chat para
            dejar el campo de escribir pegado abajo mientras los mensajes se
            desplazan por detrás. Dentro del scroll se iría con ellos, que es
            justo lo que no se quiere de un campo de escribir. */}
        {pie && <div className="shrink-0">{pie}</div>}
      </motion.div>
      </div>
    </>,
    document.body,
  )
}
