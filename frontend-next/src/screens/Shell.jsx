import { startTransition, useEffect, useMemo, useRef } from 'react'
import { Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, useIsPresent } from 'motion/react'
import { useAuth } from '../platform/auth'
import { useCapa } from '../platform/capas'
import Inicio from './inicio/Inicio'
import Luniteca from './luniteca/Luniteca'
import Club from './club/Club'
import Diskordkito from './diskordkito/Diskordkito'
import Actividad from './actividad/Actividad'
import Perfil from './perfil/Perfil'
import Admin from './admin/Admin'
import Audiolibros from './kokito/audiolibros/Audiolibros'
import Escuchar from './kokito/escuchar/Escuchar'
import { CON_AUDIOLIBROS } from '../platform/variante'
import Ajustes from './ajustes/Ajustes'
import { usarPreferencia } from '../platform/preferencias'
import Adorno, { CapaDeContenido } from '../eventos/Adorno'
import Techo, { AbrirPerfil } from './Techo'
import BarraInferior from './BarraInferior'
import HojaPerfil from './HojaPerfil'
import AltaDeLibros from './luniteca/AltaDeLibros'
// El catálogo de secciones y quién puede ver cada una vive aparte: lo comparten
// la barra, la hoja de perfil, la guía de Inicio y Ajustes.
import { puedeVer } from './secciones'
import IndicadorDeScroll from '../ui/IndicadorDeScroll'
import { useActualizarAlNavegar } from '../platform/actualizar'

export default function Shell() {
  const location = useLocation()
  const perfil = useCapa()
  const alta = useCapa()
  usarPantallaDeArranque(location)
  // Si hay una versión nueva esperando, se carga al cambiar de sección.
  useActualizarAlNavegar(location.pathname)

  // Cerrar la hoja de perfil AL NAVEGAR desde dentro no toca el historial: el
  // router hace su propio pushState en el mismo clic, y un history.back() se
  // aplicaría después y desharía la navegación. La entrada de la hoja queda
  // enterrada y sin efecto: volver a ella no la reabre.
  //
  // Y en una transición, como la navegación: urgente, se pintaba antes que la
  // sección nueva y la hoja, al irse, descubría un instante la vieja.
  const cerrarAlNavegar = () => startTransition(() => perfil.reemplazar(false))

  const primeraRuta = useRef(location.pathname)
  const navegado = useRef(false)
  if (location.pathname !== primeraRuta.current) navegado.current = true

  // Las rutas van en un useMemo con la ubicación como única dependencia, y no
  // sueltas dentro del return: abrir el perfil o añadir un libro es estado
  // de este mismo componente, y sin esto volvía a renderizar la Luniteca entera
  // (medido, ~85ms con 120 libros en el primer fotograma de la animación).
  const contenido = useMemo(() => (
    /* Cada ruta es su propia capa a pantalla completa con su scroll: así el
       scroll de una no arrastra al de la otra durante la transición. */
    // Sin mode="wait" y sin salida: la pantalla que se va desaparece al
    // momento y la nueva entra con un fundido corto. Con
    // "wait" la vieja tardaba 240ms en irse y después quedaba la pantalla
    // VACÍA otros 100-170ms antes de que asomara la nueva (medido en
    // capturas): era ese hueco, más que la animación, lo que se notaba.
    // AnimatePresence se queda por su initial={false}: lo que hay dentro de
    // la primera pantalla de la sesión no anima su entrada.
    <AnimatePresence initial={false}>
      <Pantalla key={location.pathname} entra={navegado.current}>
        <Routes location={location}>
          <Route path="/"           element={<Inicio />} />
          <Route path="/luniteca"   element={<Luniteca />} />
          {/* El club y la administración se montan siempre: cada una comprueba
              el permiso por su cuenta y explica por qué no, en vez de dejar la
              URL en un "esa ruta no existe" que no dice nada. */}
          <Route path="/club"       element={<Club />} />
          <Route path="/diskordkito" element={<Diskordkito />} />
          <Route path="/admin"      element={<Admin />} />
          <Route path="/actividad"  element={<Actividad />} />
          {/* La estantería de otra persona. Ruta propia para que el gesto de
              volver funcione y el enlace se pueda compartir. */}
          <Route path="/quien/:id"  element={<Perfil />} />
          {CON_AUDIOLIBROS && <Route path="/audiolibros" element={<Audiolibros />} />}
          {CON_AUDIOLIBROS && <Route path="/escuchar" element={<Escuchar />} />}
          <Route path="/ajustes"    element={<Ajustes />} />
          <Route path="*"           element={<Placeholder title="Nada por aquí" nota="Esa ruta no existe (todavía)." />} />
        </Routes>
        {/* Lo que la decoración de temporada pega a la página (src/eventos):
            se va con el scroll, como el contenido. */}
        <CapaDeContenido />
      </Pantalla>
    </AnimatePresence>
  ), [location])


  return (
    <AbrirPerfil.Provider value={perfil.abrir}>
      <div className="relative h-full w-full">
        <main className="relative h-full overflow-hidden">
          {contenido}
          {/* En el móvil, el indicador de scroll propio: el de iOS se quedaba
              debajo de las barras pegadas (ver ui/IndicadorDeScroll). */}
          <IndicadorDeScroll />
        </main>

        {/* La decoración de temporada (src/eventos): por encima del contenido,
            sin poder tocarse. Sin evento no pinta nada. */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 z-[15] overflow-hidden"
          style={{ '--hw-arriba': 'env(safe-area-inset-top, 0px)' }}
        >
          <Adorno sitio="fondo" />
          <Adorno sitio="cabecera" />
        </div>
      </div>

      <BarraInferior onNavegar={cerrarAlNavegar} onAnadir={alta.abrir} />
      <HojaPerfil abierta={perfil.abierta} onCerrar={perfil.cerrar} onNavegar={cerrarAlNavegar} />
      <AltaDeLibros abierta={alta.abierta} onCerrar={alta.cerrar} />
    </AbrirPerfil.Provider>
  )
}

// Con qué pantalla arranca Puchi. Se elige en Ajustes y va con la cuenta, así
// que acompaña a quien entra esté en el móvil o en el ordenador.
//
// Solo AL ABRIR la app, y solo si se ha entrado por la raíz: pulsar "Inicio"
// en el menú tiene que llevar a Inicio y no rebotar a otro sitio, y un enlace
// directo a un libro o a la estantería de alguien tiene que abrir eso.
//
// Con `replace` para no dejar Inicio enterrado en el historial: si no, el gesto
// de volver llevaría a la pantalla por la que se acaba de pasar de largo en vez
// de salir de la app.
function usarPantallaDeArranque(location) {
  const navegar = useNavigate()
  const { player } = useAuth()
  const [inicio] = usarPreferencia('inicio', '/')
  const yaColocado = useRef(false)

  useEffect(() => {
    if (yaColocado.current) return
    yaColocado.current = true
    if (location.pathname !== '/' || inicio === '/') return
    // La elección pudo quedarse obsoleta: alguien elige el club y deja de ser
    // del club después. Entonces no vale y se queda en Inicio.
    if (!puedeVer(player, inicio)) return
    navegar(inicio, { replace: true })
    // Solo al montar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
}

// La capa de una sección: a pantalla completa y con su propio scroll.
//
// La que se va deja de verse en el MISMO fotograma en que llega la nueva.
// AnimatePresence la conserva montada hasta un segundo render (y hasta que
// acaban las salidas de lo que lleva dentro, como la ficha premontada de la
// Luniteca); mientras, seguía pintada a opacidad 1 debajo de la nueva, que
// entra desde 0: los lomos, la barra y el árbol de la Luniteca asomaban a
// través del fundido. Medido con la CPU x4: ~250ms de Luniteca vieja encima de
// la Club entrando. Escondida con visibility, sus salidas siguen corriendo
// (y avisando de que han acabado) sin que se vean ni se puedan tocar, y deja
// de ser [data-scroll=pantalla] para que nadie la confunda con la nueva.
function Pantalla({ entra, children }) {
  const presente = useIsPresent()
  return (
    <div
      data-scroll={presente ? 'pantalla' : undefined}
      aria-hidden={presente ? undefined : true}
      inert={!presente}
      // La entrada va por CSS (.entra, en index.css), en la GPU.
      // La primera sección de la sesión no entra: llega con la app.
      // overflow-x-hidden: la pantalla nunca se arrastra de lado. Lo que asome
      // un poco por el borde (la luz de una vela de Halloween junto al filo)
      // se recorta ahí, en vez de convertirse en un scroll horizontal falso.
      // [overflow-anchor:none]: el anclaje de scroll de Chrome movía el
      // scroll por su cuenta al desplegar una sección y se peleaba con el
      // telón (ui/telon.js), que ya coloca lo de debajo: lo de abajo salía
      // disparado hacia arriba y volvía. Safari no lo tiene; así van igual.
      className={`absolute inset-0 overflow-y-auto overflow-x-hidden overscroll-contain [overflow-anchor:none] con-barra px-5 pb-kb ${entra ? 'entra' : ''}`}
      // Un fundido con un pelín de subida, como el de antes: solo con
      // opacidad se veía demasiado seco. Ahora que la pantalla llega ya con
      // su contenido (platform/memoria) se lee como una transición, no como
      // cosas llegando.
      style={{ '--entra-desde': 'translateY(8px)', '--entra-dura': '220ms', visibility: presente ? undefined : 'hidden' }}
    >
      {children}
    </div>
  )
}

function Placeholder({ title, nota }) {
  return (
    <>
      <Techo titulo={title} />
      <p className="mt-2 max-w-prose text-sm leading-relaxed text-ink-dim">{nota}</p>
    </>
  )
}
