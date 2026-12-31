import { memo, startTransition, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence } from 'motion/react'
import { Presente } from '../platform/presente'
import { useAuth } from '../platform/auth'
import { useCapa, vueltaYaAnimada } from '../platform/capas'
import Inicio from './inicio/Inicio'
import Guia from './guia/Guia'
import Numeros, { NumerosDe } from './numeros/Numeros'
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
import { lugarDe, puedeVer, rutasDe } from './secciones'
import { llegaConElDedo, usarDeslizar } from './deslizar'
import IndicadorDeScroll from '../ui/IndicadorDeScroll'
import { useActualizarAlNavegar } from '../platform/actualizar'

export default function Shell() {
  const location = useLocation()
  const { player } = useAuth()
  const perfil = useCapa()
  const alta = useCapa()
  const zona = useRef(null)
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

  return (
    <AbrirPerfil.Provider value={perfil.abrir}>
      <div className="relative h-full w-full">
        <main ref={zona} className="relative h-full overflow-hidden">
          <Secciones location={location} player={player} zona={zona} />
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

// Las secciones puestas: la de ahora y, mientras sale, la de antes. Con una lista
// propia y no con AnimatePresence: cambiando dos veces muy seguidas se saltaba la
// de en medio y la última aparecía de golpe. Las nuevas van siempre al final y
// ninguna cambia de sitio en la lista: moverla en el DOM le quitaría el scroll.
//
// Va en memo: abrir el perfil o añadir un libro es estado de Shell, y no tiene
// que volver a pintar la Luniteca entera.
const Secciones = memo(function Secciones({ location, player, zona }) {
  const [puestas, poner] = useState([{ clave: location.pathname, location, primera: true }])
  const ahora = location.pathname
  if (puestas.find(x => x.clave === ahora)?.location !== location) {
    poner(puestas.some(x => x.clave === ahora)
      ? puestas.map(x => (x.clave === ahora ? { ...x, location, asoma: 0, cerca: 0 } : x))
      : [...puestas, { clave: ahora, location }])
  }
  const rutas = rutasDe(player), i = rutas.indexOf(ahora)
  // De qué lado queda una sección, si es vecina de la de ahora; si no, 0.
  const lado = useRef(null)
  lado.current = ruta => (i >= 0 && innerWidth < 900 && rutas.includes(ruta) && Math.abs(rutas.indexOf(ruta) - i) === 1 ? rutas.indexOf(ruta) - i : 0)
  // La que ya ha salido se queda guardada si es vecina, y volver no cuesta nada.
  const quitar = useCallback(clave => poner(l => l.flatMap(x => {
    if (x.clave !== clave) return [x]
    const cerca = lado.current(clave)
    return cerca ? [{ ...x, cerca }] : []
  })), [])
  // La de al lado, montada mientras se desliza el dedo hacia ella.
  const asomar = useCallback((ruta, lado) => poner(l => {
    // Si al final no se pasa, vuelve a quedarse preparada.
    if (!ruta) return l.map(x => (x.asoma ? { ...x, asoma: 0, cerca: x.asoma } : x))
    if (l.some(x => x.clave === ruta)) return l.map(x => (x.clave === ruta ? { ...x, asoma: lado, cerca: 0 } : x))
    return [...l, { clave: ruta, asoma: lado, location: { pathname: ruta, search: '', hash: '', state: null, key: 'asoma' } }]
  }), [])
  usarDeslizar(zona, rutas, ahora, asomar)

  // Las dos vecinas, preparadas mientras no se hace nada: montarlas al empezar el
  // gesto dejaba el dedo esperando. Están ya en su sitio, justo fuera de la
  // pantalla y con sus datos (y al día: ver platform/live). De una en una, para
  // no parar la pantalla de golpe.
  useEffect(() => {
    if (innerWidth >= 900) return
    const relojes = [rutas[i + 1], rutas[i - 1]].map((ruta, k) => setTimeout(() => startTransition(() => poner(l => {
      const quedan = l.filter(x => !x.cerca || lado.current(x.clave))
      if (i < 0 || !ruta || quedan.some(x => x.clave === ruta)) return quedan.length === l.length ? l : quedan
      return [...quedan, { clave: ruta, cerca: k ? -1 : 1, location: { pathname: ruta, search: '', hash: '', state: null, key: 'cerca' } }]
    })), 700 + k * 500))
    return () => relojes.forEach(clearTimeout)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ahora, player])
  return puestas.map(x => (
    <Pantalla key={x.clave} cerca={x.cerca} clave={x.clave} presente={x.clave === ahora} asoma={x.asoma} quitar={quitar} lugar={lugarDe(player, x.clave)}>
      {/* En la primera de la sesión nada anima su entrada: llega con la app. */}
      <AnimatePresence initial={!x.primera}><Rutas key="rutas" location={x.location} /></AnimatePresence>
    </Pantalla>
  ))
})

const Rutas = memo(function Rutas({ location }) {
  return (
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
      <Route path="/guia"       element={<Guia />} />
      <Route path="/quien/:id/numeros" element={<NumerosDe />} />
      <Route path="/numeros"    element={<Numeros />} />
      <Route path="*"           element={<Placeholder title="Nada por aquí" nota="Esa ruta no existe (todavía)." />} />
    </Routes>
  )
})

// La capa de una sección: a pantalla completa y con su propio scroll.
//
// Al cambiar de sección, la que estaba y la nueva se desplazan juntas, una
// pegada a la otra: hacia el lado que diga su sitio en la barra (en el
// ordenador, con la barra en vertical, hacia arriba o hacia abajo). Lo mueve
// todo la que llega, para que vayan en el mismo fotograma. Si se cambia otra vez
// a media animación, sigue desde donde esté.
const PASO = 440
const desplazada = e => {
  const t = getComputedStyle(e).transform
  if (t === 'none') return 0
  const m = new DOMMatrix(t)
  return m.m41 || m.m42
}
let ultima = null   // { lugar, nodo } de la que está puesta

function Pantalla({ clave, presente, asoma, cerca, quitar, lugar, children }) {
  const nodo = useRef(null)

  useLayoutEffect(() => {
    const yo = nodo.current
    if (cerca) { yo.getAnimations().forEach(a => a.cancel()); yo.style.transform = `translateX(${cerca * 100}%)`; return }
    if (!presente) {
      if (asoma) {
        yo.style.transform = `translate3d(${asoma * yo.offsetWidth}px,0,0)`
        return
      }
      // Se queda hasta que ha salido del todo.
      const reloj = setTimeout(() => quitar(clave), matchMedia('(prefers-reduced-motion: reduce)').matches || vueltaYaAnimada() ? 0 : PASO)
      return () => clearTimeout(reloj)
    }
    const antes = ultima
    if (antes?.nodo === yo) return
    ultima = { lugar, nodo: yo }
    yo.style.visibility = ''
    const otras = [...yo.parentElement.children].filter(e => e !== yo && e.matches('[data-seccion-app]'))
    if (llegaConElDedo(yo)) return
    if (!antes?.nodo.isConnected || !otras.length) return
    // Con el gesto de volver de iOS, el sistema ya ha enseñado el movimiento.
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || vueltaYaAnimada()) {
      for (const e of otras) e.style.visibility = 'hidden'
      return
    }
    const vertical = innerWidth >= 900
    const sentido = lugar >= antes.lugar ? 1 : -1
    const largo = vertical ? yo.offsetHeight : yo.offsetWidth
    const en = v => `translate${vertical ? 'Y' : 'X'}(${v}px)`
    // Si vuelve la que se estaba yendo, desde donde esté; si no, pegada a la otra.
    const sitios = otras.map(e => [e, desplazada(e)])
    const mio = desplazada(yo) || desplazada(antes.nodo) + sentido * largo
    const opciones = { duration: PASO, easing: 'cubic-bezier(.3,.9,.25,1)', fill: 'forwards' }
    for (const [e, x] of [...sitios, [yo, mio]]) {
      e.getAnimations().forEach(a => a.cancel())
      e.style.transform = ''
      const a = e.animate([{ transform: en(x) }, { transform: en(x - mio) }], opciones)
      // Quieta no puede tener transform: descolocaría lo que se pega arriba.
      if (e === yo) a.onfinish = () => a.cancel()
      // Con otra en su mismo sitio, manda la que llega.
      else if (e !== antes.nodo && Math.abs(x - mio) < largo - 1) e.style.visibility = 'hidden'
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presente, !!asoma && !presente, cerca])

  return (
    <div
      ref={nodo}
      data-seccion-app={cerca ? undefined : ''}
      data-scroll={presente ? 'pantalla' : undefined}
      aria-hidden={presente ? undefined : true}
      inert={!presente}
      // overflow-x-hidden: la pantalla nunca se arrastra de lado. Lo que asome
      // un poco por el borde (la luz de una vela de Halloween junto al filo)
      // se recorta ahí, en vez de convertirse en un scroll horizontal falso.
      // [overflow-anchor:none]: el anclaje de scroll de Chrome movía el
      // scroll por su cuenta al desplegar una sección y se peleaba con el
      // telón (ui/telon.js), que ya coloca lo de debajo: lo de abajo salía
      // disparado hacia arriba y volvía. Safari no lo tiene; así van igual.
      className="absolute inset-0 overflow-y-auto overflow-x-hidden overscroll-contain [overflow-anchor:none] con-barra px-5 pb-kb"
    >
      <Presente.Provider value={presente}>{children}</Presente.Provider>
      {/* Lo que la decoración de temporada pega a la página (src/eventos):
          se va con el scroll, como el contenido. */}
      <CapaDeContenido />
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
