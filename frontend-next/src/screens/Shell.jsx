import { startTransition, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion, useIsPresent, useMotionValue } from 'motion/react'
import { cortar, volverASuSitio } from '../ui/volver'
import { useAuth } from '../platform/auth'
import { useCapa } from '../platform/capas'
import { LLEGADA, SALIDA, enCss } from '../ui/curvas'
import Inicio from './inicio/Inicio'
import Luniteca from './luniteca/Luniteca'
import Club from './club/Club'
import Diskordkito from './diskordkito/Diskordkito'
import Actividad from './actividad/Actividad'
import Perfil from './perfil/Perfil'
import Admin from './admin/Admin'
import Audiolibros from './kokito/audiolibros/Audiolibros'
import Escuchar from './kokito/escuchar/Escuchar'
import { CON_AUDIOLIBROS, ES_KOKITO } from '../platform/variante'
import { Campana } from './kokito/avisos/Avisos'
import Ajustes from './ajustes/Ajustes'
import Avatar from '../ui/Avatar'
import { usarPreferencia, usarTema } from '../platform/preferencias'
import { cambiarDeTema } from '../platform/tema'
import { IconLuna, IconMenu, IconSol } from '../ui/icons'
import Logo from '../ui/Logo'
import Adorno, { CapaDeContenido } from '../eventos/Adorno'
// El catálogo de secciones y quién puede ver cada una vive aparte: lo comparten
// el menú, la guía de Inicio y el selector de pantalla de arranque de Ajustes.
import { SECCIONES, puedeVer, seccionesDe } from './secciones'
import { useChat } from '../platform/chat'
import { usePendientes } from '../platform/pendientes'
import IndicadorDeScroll from '../ui/IndicadorDeScroll'
import { useActualizarAlNavegar } from '../platform/actualizar'

export default function Shell() {
  const location = useLocation()
  const menu = useCapa()
  usarPantallaDeArranque(location)
  // Si hay una versión nueva esperando, se carga al cambiar de sección.
  useActualizarAlNavegar(location.pathname)

  // El botón atrás de Android (y el gesto de volver) cierra el menú en vez de
  // salir de la app: instalada no hay barra de navegador que deshaga nada, y
  // salirse de golpe al querer cerrar un panel se siente roto. De que ese
  // "atrás" cierre solo la capa de arriba cuando hay varias abiertas se ocupa
  // useCapa (platform/capas.js).

  // Cerrar el menú AL NAVEGAR a una sección desde dentro. Aquí no se puede
  // tocar el historial: el router hace su propio pushState en el mismo clic y
  // el history.back() se aplicaría después, deshaciendo esa navegación — con
  // el efecto, visto en captura, de pulsar "Biblioteca" y acabar en "Inicio".
  // La entrada del menú se queda enterrada y sin efecto, porque que el menú
  // esté abierto es estado de React: volver a ella no lo reabre.
  //
  // En una transición, como la navegación: React Router hace la suya con
  // startTransition, así que un cierre urgente se pintaba antes que la
  // sección nueva y el menú, al irse, descubría un instante la pantalla
  // VIEJA (la Luniteca, que tarda en dar paso). En la misma transición se
  // aplican juntos: el menú se retira ya sobre la sección nueva.
  function cerrarMenuAlNavegar() {
    startTransition(() => menu.reemplazar(false))
  }

  const seccion = SECCIONES.find(s => s.to === location.pathname)
  const primeraRuta = useRef(location.pathname)
  const navegado = useRef(false)
  if (location.pathname !== primeraRuta.current) navegado.current = true

  // Las rutas van en un useMemo con la ubicación como única dependencia, y no
  // sueltas dentro del return, por una razón medible: que el menú esté abierto
  // es estado de este mismo componente, así que sin esto cada pulsación del
  // menú volvía a renderizar la Luniteca entera. Con 120 libros eso era una
  // tarea de ~85ms clavada en el primer frame de la animación, y el panel
  // entraba a tirones. Memoizado, el elemento es el mismo objeto entre
  // renders, React se salta ese subárbol y el menú se abre sin tocarlo.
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
    <div className="relative flex h-full w-full flex-col">
      {/* Fondo de un solo color, plano. La textura de papel la pone el fondo
          del documento (index.css), no una capa aquí: como capa costaba
          frames en cada animación que pasara por encima. */}
      <TopBar titulo={seccion?.label} onAbrirMenu={menu.abrir} />

      <main className="relative z-10 flex-1 overflow-hidden">
        {contenido}
        {/* En el móvil, el indicador de scroll propio: el de iOS se quedaba
            debajo de las barras pegadas (ver ui/IndicadorDeScroll). */}
        <IndicadorDeScroll />
      </main>

      {/* La decoración de temporada (src/eventos): por encima del contenido
          y por debajo de la barra de arriba y del menú, sin poder tocarse.
          Sin evento no pinta nada. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 z-[15] overflow-hidden"
        style={{ '--hw-arriba': 'calc(env(safe-area-inset-top, 0px) + 3.5rem)' }}
      >
        <Adorno sitio="fondo" />
        <Adorno sitio="cabecera" />
      </div>

      <MenuLateral abierto={menu.abierta} onCerrar={menu.cerrar} onNavegar={cerrarMenuAlNavegar} />
    </div>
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
      // pb-kb-fijo y no pb-kb: lo del teclado lo pone el hueco de abajo
      // (hueco-kb). Cambiar el padding de este scroller al abrir el teclado
      // obligaba a repintar entera la parte visible de la pantalla: con el
      // estilo Biblioteca, 100-150 ms justo al tocar la lupa. Cambiar el
      // alto de un hueco al final no repinta nada que se vea.
      className={`absolute inset-0 overflow-y-auto overflow-x-hidden overscroll-contain [overflow-anchor:none] px-5 pb-kb-fijo ${entra ? 'entra' : ''}`}
      // Un fundido con un pelín de subida, como el de antes: solo con
      // opacidad se veía demasiado seco. Ahora que la pantalla llega ya con
      // su contenido (platform/memoria) se lee como una transición, no como
      // cosas llegando.
      style={{ '--entra-desde': 'translateY(8px)', '--entra-dura': '220ms', visibility: presente ? undefined : 'hidden' }}
    >
      {children}
      <div aria-hidden className="hueco-kb" />
    </div>
  )
}

function TopBar({ titulo, onAbrirMenu }) {
  const { player } = useAuth()
  // Sin backdrop-blur: la cabecera es una fila aparte y el contenido no pasa
  // por debajo, así que solo emborronaba el fondo de papel. No se veía, y le
  // costaba GPU a todas las pantallas todo el rato.
  return (
    <header data-pieza="barra-app" className="relative z-20 shrink-0 border-b border-line bg-bg/85 pt-safe">
      <div className="flex h-14 items-center gap-3 px-3">
        <button
          onClick={onAbrirMenu}
          aria-label="Abrir menú"
          // 44px de lado: por debajo de eso, en el móvil se falla el toque.
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl2 text-ink transition-colors active:bg-surface-2"
        >
          <IconMenu className="h-6 w-6" />
        </button>
        {/* En /kokito la derecha lleva además la campana de avisos: un hueco
            igual aquí mantiene el título centrado. */}
        {CON_AUDIOLIBROS && <span aria-hidden className="w-11 shrink-0" />}

        {/* La sección actual, en el centro. Con el menú escondido detrás de un
            botón hace falta algo que diga dónde estás. */}
        {/* Los dos títulos a la vez en la misma celda de la rejilla, uno
            yéndose y otro llegando: con mode="wait" había un instante sin
            ninguno. */}
        <div className="grid min-w-0 flex-1 text-center">
          <AnimatePresence initial={false}>
            <motion.p
              key={titulo}
              className="col-start-1 row-start-1 truncate text-sm text-ink-dim"
              initial={{ opacity: 0, transform: 'translateY(4px)' }}
              animate={{ opacity: 1, transform: 'translateY(0px)' }}
              exit={{ opacity: 0, transform: 'translateY(-4px)' }}
              transition={{ duration: 0.18 }}
            >
              {titulo}
            </motion.p>
          </AnimatePresence>
          {/* En /kokito, a la vista siempre: es la misma app que la normal y
              sin esto no hay forma de saber en cuál se está. */}
          {ES_KOKITO && (
            <p className="truncate text-[10px] font-semibold uppercase leading-none tracking-[0.14em] text-accent">Kokito</p>
          )}
        </div>

        {/* Solo el avatar: quién eres se ve al desplegar el menú, y el nombre
            aquí competía con el título de la sección en un móvil estrecho.
            Va dentro de un hueco del mismo ancho que el botón de menú, para
            que el título quede centrado de verdad y no descuadrado. */}
        <div className={`flex h-11 shrink-0 items-center justify-end ${CON_AUDIOLIBROS ? 'w-[88px]' : 'w-11'}`}>
          {CON_AUDIOLIBROS && <Campana />}
          <Avatar jugador={player} size={36} />
        </div>
      </div>
    </header>
  )
}

function MenuLateral({ abierto, onCerrar, onNavegar }) {
  const { player } = useAuth()
  const secciones = useMemo(() => seccionesDe(player), [player])
  // Lo que pide atención sin tener que entrar a mirarlo: conversaciones sin
  // leer y cuentas esperando aprobación.
  const { sinLeer } = useChat() || {}
  const { cuantas: pendientes } = usePendientes()
  const cuantosEsperan = { '/diskordkito': sinLeer, '/admin': pendientes }
  // Lo que se ha arrastrado el panel. Si se cerró arrastrando, se quedó donde
  // se soltó: vuelve a su sitio al abrirse, con el panel aún fuera.
  const arrastreX = useMotionValue(0)
  const capaArrastre = useRef(null)
  const vueltaX = useRef(null)
  useLayoutEffect(() => { if (abierto) arrastreX.set(0) }, [abierto, arrastreX])
  // El panel se queda SIEMPRE montado y solo se mueve. Montarlo y desmontarlo
  // con AnimatePresence salía medido: la primera apertura de cada sesión
  // metía un frame de 50-67ms (33ms hasta en WebKit sin frenar la CPU) porque
  // construir el panel, el gesto de arrastre y la pastilla activa caía dentro
  // del propio gesto. Las siguientes aperturas iban finas; solo se notaba la
  // primera, que es justo la que se vive. Montado desde el principio y fuera
  // de pantalla, no hay nada que construir cuando se pulsa.
  //
  // Cerrado no debe existir para nadie más: sin pointer-events no se puede
  // tocar, e inert lo saca del tabulador y de los lectores de pantalla.
  return (
    <>
      {/* El velo se pinta con la tinta de la paleta, no con negro: sobre el
          crema, un negro puro corta demasiado. */}
      <motion.div
        className="fixed inset-0 z-40 bg-velo"
        initial={false}
        animate={{ opacity: abierto ? 1 : 0 }}
        transition={{ duration: 0.2 }}
        style={{ pointerEvents: abierto ? 'auto' : 'none' }}
        onClick={onCerrar}
        aria-hidden
      />

      {/* Dos capas, cada una con un movimiento: la de fuera entra y sale con
          una transición CSS (ver enCss en ui/curvas.js: la hace el navegador
          en la GPU, a la frecuencia de la pantalla, como el cambio de tema);
          la de dentro sigue al dedo al arrastrar. Antes eran la misma y
          Motion la movía desde JavaScript, que Safari deja a 60 fps. */}
      <aside
        role="dialog"
        aria-label="Menú"
        inert={!abierto}
        className="fixed inset-y-0 left-0 z-50 w-[78%] max-w-[320px]"
        // will-change fijo, no solo durante la animación: con el panel siempre
        // montado es una capa propia y pequeña, y en la traza bajó el pintado
        // de 92ms a 13ms por tanda de aperturas.
        style={{
          transform: abierto ? 'translateX(0%)' : 'translateX(-100%)',
          transition: `transform ${enCss(abierto ? LLEGADA : SALIDA)}`,
          pointerEvents: abierto ? 'auto' : 'none',
          willChange: 'transform',
        }}
      >
      <motion.div
        data-pieza="armario"
        className="relative flex h-full flex-col border-r border-line bg-surface pt-safe pb-safe pl-safe"
        ref={capaArrastre}
        style={{ x: arrastreX }}
        // Antes que Motion lea dónde empieza el arrastre (fase de captura).
        onPointerDownCapture={() => cortar(capaArrastre.current, arrastreX, vueltaX.current, 'x')}
        // Arrastrar hacia la izquierda para cerrarlo: es como se cierra un
        // panel así en cualquier app del móvil, y sin ello hay que apuntar
        // al velo con el pulgar. Solo hacia la izquierda (right: 0), para
        // que no se pueda separar del borde.
        drag="x"
        dragConstraints={{ left: -360, right: 0 }}
        dragElastic={0.08}
        dragMomentum={false}
        onDragEnd={(_, info) => {
          // O se ha arrastrado lo bastante, o se ha lanzado con fuerza: lo
          // segundo es lo que hace que un gesto rápido y corto también
          // cierre, que es como se maneja esto con el pulgar. Al cerrar, esta
          // capa se queda donde se soltó y es la de fuera la que se lleva el
          // panel desde ahí (sin salto); si no, vuelve a su sitio.
          if (info.offset.x < -70 || info.velocity.x < -420) onCerrar()
          else vueltaX.current = volverASuSitio(capaArrastre.current, arrastreX, 'x')
        }}
      >
      <Adorno sitio="menuFondo" />
      <div className="relative flex items-center gap-3 px-5 py-5">
        <Logo className="h-9 w-9" />
        <div className="min-w-0">
          <p className="font-display text-xl font-semibold leading-none tracking-[-0.02em]">Puchi</p>
          <Adorno sitio="menu" />
        </div>
      </div>

      <nav className="relative flex-1 overflow-y-auto overscroll-contain px-3">
        {secciones.map(({ to, label, Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            onClick={onNavegar}
            data-pieza="cajoncito"
            className="relative mb-1 flex h-12 items-center gap-3 rounded-xl2 px-3"
          >
            {({ isActive }) => (
              <>
                {/* layoutId: al cambiar de sección la pastilla se
                    desplaza de una entrada a otra en vez de aparecer y
                    desaparecer. */}
                {isActive && (
                  // Sin muelle: navegar cierra el menú en el mismo instante
                  // (cerrarMenuAlNavegar), así que esta pastilla nunca se ve
                  // deslizar limpia — se ve a medias, deformada por el
                  // transform de salida del panel. De golpe, el panel sale ya
                  // con la pastilla en su sitio y no hay dos movimientos
                  // compitiendo.
                  <span className="absolute inset-0 rounded-xl2 bg-accent-soft" />
                )}
                <Icon className={`relative h-5 w-5 ${isActive ? 'text-accent' : 'text-ink-mute'}`} />
                <span className={`relative text-[15px] ${isActive ? 'font-semibold text-accent' : 'text-ink-dim'}`}>
                  {label}
                </span>
                {/* Lo que espera en esa sección. Va en el menú y no solo dentro
                    de cada pantalla porque el sentido es enterarse SIN entrar:
                    una cuenta pendiente puede tirarse días esperando a que a
                    alguien le dé por mirar. */}
                {cuantosEsperan[to] > 0 && (
                  <span className="relative ml-auto flex h-5 min-w-[20px] items-center justify-center rounded-full bg-accent px-1.5 text-[11px] font-bold text-on-accent">
                    {cuantosEsperan[to]}
                  </span>
                )}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <div data-pieza="pie-armario" className="relative flex items-center gap-3 border-t border-line bg-surface px-5 py-4">
        <Avatar jugador={player} size={36} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-display font-semibold leading-tight">{player?.name}</p>
          <p className="text-xs text-ink-mute leading-tight">Sesión iniciada</p>
        </div>
        {/* Aquí y no en Ajustes: es lo único estético que se cambia sobre la
            marcha —según la hora, o la luz que haya— y desde el menú está a un
            toque desde cualquier pantalla. El resto de ajustes de aspecto se
            eligen una vez y se quedan, así que siguen en Ajustes. */}
        <BotonDeTema />
      </div>
      </motion.div>
      </aside>
    </>
  )
}

function Placeholder({ title, nota }) {
  return (
    <div className="py-8">
      <header data-pieza="cabecera">
      <h2 className="font-display text-[1.75rem] font-bold tracking-[-0.02em]">{title}</h2>
      <p className="mt-2 max-w-prose text-sm leading-relaxed text-ink-dim">{nota}</p>
      </header>
    </div>
  )
}

// Además de cerrar sesión, esta pantalla es el panel de diagnóstico del
// esqueleto: los valores que solo se pueden comprobar en el móvil de verdad
// (si la app va instalada, cuánto miden las safe areas, si el teclado se
// detecta) se ven aquí en vez de tener que adivinarlos desde el escritorio.
// Claro u oscuro, para toda Puchi. Va con la cuenta, así que se elige una vez
// y se ve igual en el móvil y en el ordenador.
//
// Un solo botón que alterna, no dos: en el pie del menú no hay sitio para un
// selector, y con dos temas "cambiar al otro" no tiene ninguna ambigüedad. El
// icono es el del tema al que se va, que es lo que hace que se entienda sin
// etiqueta.
//
// Dos opciones y no tres: no hay "seguir al sistema". Se puede añadir cuando
// haga falta —es leer prefers-color-scheme—, pero mientras el tema sea una
// elección explícita, lo que se ve es lo que se pidió.
function BotonDeTema() {
  const [tema, ponerTema] = usarTema()
  const oscuro = tema === 'oscuro'
  const Icon = oscuro ? IconSol : IconLuna
  // El tema nuevo entra por un círculo que se abre desde este botón, así que
  // hace falta saber dónde está.
  //
  // Guardar la preferencia va dentro de la transición, y con flushSync: si se
  // hace fuera, React aplica el tema antes de que se saque la foto del
  // "antes" y no se ve nada (ver cambiarDeTema). Y síncrono, para que el
  // icono ya esté cambiado en la foto del "después" en vez de saltar al final.
  const cambiar = e => {
    const caja = e.currentTarget.getBoundingClientRect()
    const siguiente = oscuro ? 'claro' : 'oscuro'
    cambiarDeTema(
      siguiente,
      { x: caja.left + caja.width / 2, y: caja.top + caja.height / 2 },
      () => flushSync(() => ponerTema(siguiente)),
    )
  }
  return (
    <motion.button
      data-pulsa="0.92"
      onClick={cambiar}
      aria-label={oscuro ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
      className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent"
    >
      {/* El icono no salta: el que se va gira y se apaga mientras el que llega
          entra girando. popLayout lo saca del flujo para que los dos ocupen el
          mismo sitio durante el relevo. */}
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={tema}
          // `transform` entero y no rotate/scale sueltos: así Motion se lo
          // deja al navegador (en la GPU) en vez de moverlo desde JavaScript.
          initial={{ opacity: 0, transform: 'rotate(-60deg) scale(0.6)' }}
          animate={{ opacity: 1, transform: 'rotate(0deg) scale(1)' }}
          exit={{ opacity: 0, transform: 'rotate(60deg) scale(0.6)' }}
          transition={{ duration: 0.22, ease: [0.32, 0.72, 0, 1] }}
        >
          <Icon className="h-[18px] w-[18px]" />
        </motion.span>
      </AnimatePresence>
    </motion.button>
  )
}
