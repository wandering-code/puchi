import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { motion } from 'motion/react'
import { IconX } from '../../ui/icons'
import { useCapa } from '../../platform/capas'
import { useArrastreParaCerrar } from '../../ui/arrastre'
import { LLEGADA, SALIDA, enCss } from '../../ui/curvas'
import { oscurecerBarra } from '../../platform/tema'
import { enfocar } from '../../platform/viewport'

// La hoja que sube desde abajo, una sola para toda la app: filtros, estado,
// fechas, carpeta… Todo lo que hay que elegir se pide igual, en el mismo sitio
// y con el mismo gesto para cerrarlo, en vez de unas cosas en un panel y otras
// en un diálogo en mitad de la pantalla.
//
// Con el teclado fuera, la hoja entera sube encima de él (.hoja, en index.css).
// No se cuenta con que Safari suba la página: solo lo hace a veces.
//
// Si dentro hay un campo con `data-foco`, se enfoca CADA vez que se abre. No
// vale autoFocus: lo de dentro no se desmonta y solo actuaría la primera.
//
// En portal a <body>: quien la abre vive dentro de contenedores con scroll y
// transform propios, y desde ahí un elemento fijo no puede taparlo todo.
//
// SinHojas: lo que se pinta solo para verse (la ficha del libro de al lado, al
// pasar de uno a otro) no levanta las suyas, que no se pueden abrir.
export const SinHojas = createContext(false)
export default function HojaInferior(props) {
  return useContext(SinHojas) ? null : <Hoja {...props} />
}

function Hoja({ abierta, titulo, etiqueta, onCerrar, children, pie }) {
  const cuerpo = useRef(null)
  const arrastre = useArrastreParaCerrar(onCerrar, { umbral: 90, cuerpo: () => cuerpo.current })
  // El armazón de la hoja (portal, velo y panel) se queda montado y solo se
  // mueve. Construirlo dentro del propio toque costaba, medido en WebKit,
  // 19ms de hilo principal por apertura, frente a los 4ms del menú lateral,
  // que ya no monta nada al abrirse. Y no es el contenido: quitarle la mitad
  // apenas ahorraba 2ms, el gasto está en levantar el armazón.
  //
  // Lo de dentro sí espera al primer uso: montarlo desde el principio saldría
  // más caro de lo que ahorra, porque una ficha de libro lleva cuatro hojas
  // colgando (estado, fechas, carpeta, lecturas) que casi nunca se abren.
  const usada = useRef(false)
  if (abierta) usada.current = true
  useEffect(() => (abierta ? oscurecerBarra() : undefined), [abierta])

  // Igual que la pantalla completa: al abrirse vuelve arriba y no se deja
  // desplazar hasta que ha terminado de subir. Como tampoco se desmonta, si no
  // se reposiciona reaparece por donde se quedó la vez anterior.
  const [colocandose, setColocandose] = useState(false)
  useLayoutEffect(() => {
    if (!abierta) {
      // Con `inert` no basta para que el iPhone recoja el teclado.
      if (cuerpo.current?.contains(document.activeElement)) document.activeElement.blur()
      return
    }
    if (cuerpo.current) cuerpo.current.scrollTop = 0
    // Aquí y no más tarde: el iPhone solo saca el teclado dentro del toque.
    const campo = cuerpo.current?.querySelector('[data-foco]')
    if (campo) { enfocar(campo); campo.select() }
    // Si se cerró arrastrando, la capa de dentro se quedó donde se soltó
    // (ver abajo): se devuelve a su sitio ahora, que la hoja aún está fuera
    // de la pantalla y no se ve.
    arrastre.y.set(0)
    setColocandose(true)
    // Red de seguridad, y no un adorno: si el panel ya está donde tiene que
    // estar, no hay transición y nada avisa de que haya terminado, así que
    // sin esto el gesto se quedaba cortado PARA SIEMPRE. Pasaba justo en la
    // primera ficha que se abría en cada sesión, que es la que se monta ya
    // colocada; las siguientes sí animan y se desbloqueaban solas.
    const suelta = setTimeout(() => setColocandose(false), 600)
    return () => clearTimeout(suelta)
  }, [abierta])

  // El gesto de volver y Escape los gestiona useCapa (platform/capas.js).
  return createPortal(
    <>
          <motion.div
            // Mismo velo que la pantalla completa (ver PantallaInferior): lo
            // de detrás se reconoce sin competir con lo que hay delante. Sin
            // backdrop-blur, por lo mismo que allí.
            className="fixed inset-0 z-[60] bg-velo"
            initial={false}
            animate={{ opacity: abierta ? 1 : 0 }}
            transition={{ duration: 0.2 }}
            style={{ pointerEvents: abierta ? 'auto' : 'none' }}
            onClick={() => onCerrar()}
            aria-hidden
          />

          {/* Dos capas, cada una con un movimiento. La de fuera sube y baja
              la hoja con una transición CSS: la hace el navegador en la GPU,
              a la frecuencia de la pantalla —120 Hz en un iPhone Pro—, como
              el cambio de tema (ver enCss en ui/curvas.js). La de dentro
              sigue al dedo al arrastrar el asa. Antes eran la misma y Motion
              la movía desde JavaScript, fotograma a fotograma, que Safari
              deja a 60. */}
          <div
            role="dialog"
            aria-label={etiqueta || (typeof titulo === 'string' ? titulo : undefined)}
            className="hoja fixed inset-x-0 bottom-0 z-[60]"
            inert={!abierta}
            style={{
              transform: abierta ? 'translateY(calc(var(--sobre-teclado) * -1))' : 'translateY(100%)',
              transition: `transform ${enCss(abierta ? LLEGADA : SALIDA)}`,
              pointerEvents: 'none',
              willChange: 'transform',
            }}
            onTransitionEnd={ev => { if (ev.target === ev.currentTarget) setColocandose(false) }}
          >
          <motion.div
            className="hoja-panel flex flex-col rounded-t-xl3 bg-bg pb-safe nav:mx-auto nav:max-w-[560px]"
            ref={arrastre.panel}
            style={{ y: arrastre.y, pointerEvents: abierta ? 'auto' : 'none' }}
          >
            {/* El asa. Con el dedo, además, se cierra tirando desde cualquier
                punto si el contenido está arriba (ver ui/arrastre.js). */}
            <div
              {...arrastre.asa}
              className="flex shrink-0 cursor-grab justify-center pb-2 pt-3 active:cursor-grabbing"
            >
              <span className="h-[5px] w-10 rounded-full bg-ink/20" />
            </div>

            <div className="flex shrink-0 items-center gap-3 px-5 pb-3 pt-1">
              <h3 className="flex-1 font-display min-w-0 text-2xl font-bold tracking-[-0.02em]">{titulo}</h3>
              <button
                onClick={() => onCerrar()}
                aria-label="Cerrar"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface text-ink transition-colors active:bg-surface-2"
              >
                <IconX className="h-4 w-4" />
              </button>
            </div>

            <div
              ref={cuerpo}
              style={colocandose ? { touchAction: 'none' } : undefined}
              className="flex-1 overflow-y-auto overscroll-contain px-5 pb-4"
            >
              {usada.current && children}
            </div>

            {pie && (
              <div className="flex shrink-0 gap-2 border-t border-line px-5 pb-2 pt-3">{pie}</div>
            )}
          </motion.div>
          </div>
    </>,
    document.body,
  )
}

// La hoja usa el mecanismo de capas común, para que el gesto de volver cierre
// solo la de arriba cuando hay varias abiertas.
export const useHoja = useCapa
