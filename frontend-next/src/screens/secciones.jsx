import { esAdmin } from '../platform/auth'
import { CON_AUDIOLIBROS } from '../platform/variante'
import { IconActividad, IconAudiolibro, IconAuriculares, IconBooks, IconChat, IconClub, IconEscudo, IconHome, IconInfo, IconSettings } from '../ui/icons'

// Las secciones de la app, en un solo sitio.
//
// Vivían dentro de Shell.jsx, que era donde se pintaba el menú. Ahora las
// necesitan tres pantallas —el menú, la guía de Inicio y el selector de
// "con qué pantalla arranca Puchi" de Ajustes— y tenerlas en Shell obligaba a
// que Inicio importara de Shell, que a su vez importa Inicio: un ciclo que ni
// se lee bien ni conviene mantener.
//
// Y aquí está además quién puede ver qué, que es la parte que no se puede
// duplicar: si el menú y el selector de Ajustes usaran criterios distintos,
// alguien podría elegir como pantalla de arranque algo que luego no ve.

export const SECCIONES = [
  {
    to: '/',
    label: 'Inicio',
    Icon: IconHome,
    resumen: 'Lo que estás leyendo, tu año y lo último de los demás.',
  },
  {
    to: '/luniteca',
    label: 'Luniteca',
    Icon: IconBooks,
    resumen: 'Tu estantería: lo que lees, lo que has leído y lo que te queda.',
    puntos: [
      'Tres formas de mirarla: cuadrícula, lista y la estantería de lomos, con los libros de canto como en una balda de verdad.',
      'Buscar por título o autor, filtrar por género, carpeta, autor, páginas o nota, y ordenar a tu gusto.',
      'La ficha de cada libro: estado, fechas, carpeta y veces leído; lo que te costó y tus notas, que esas dos no las ve nadie más.',
      'Dónde lo llevas — físico, eReader o los dos — con la página de cada uno; muévela en cualquiera de los dos y la otra se ajusta sola.',
      'Para puntuar y para mover el progreso, mantén pulsado y arrastra — así no se toca sin querer al bajar por la lista.',
      'Añadir libros buscándolos (salen primero los que ya tiene alguien, con sus datos puestos) o a mano.',
      'La portada es tuya: cambiarla no se la cambia a los demás.',
    ],
  },
  {
    to: '/club',
    label: 'Club de lectura',
    corto: 'Club',
    Icon: IconClub,
    soloClub: true,
    resumen: 'La estantería del club, con lo que toca leer ahora.',
    puntos: [
      'La lectura actual, los libros propuestos y los que ya habéis leído, agrupados por año.',
      'Hasta qué página hay que llevar leído para la próxima quedada, a la vista en la tarjeta y en la ficha.',
      'Las sesiones de cada libro: cuándo fue, qué parte tocaba y qué se dijo.',
      'La puntuación de cada uno y la media del club, en los libros ya terminados.',
      'Proponer un libro puede cualquiera del club; elegir cuál se lee, el admin.',
    ],
  },
  {
    to: '/diskordkito',
    label: 'Diskordkito',
    corto: 'Chat',
    Icon: IconChat,
    soloClub: true,
    resumen: 'Hablar con el club, y con cada uno por separado.',
    puntos: [
      'Quién está conectado, lo primero de la pantalla: tocar una cara abre la conversación con esa persona.',
      'El canal de todo el club, y una conversación aparte con cada uno.',
      'Los mensajes te avisan estés en la pantalla que estés, no solo aquí dentro.',
    ],
  },
  {
    to: '/actividad',
    label: 'Comunidad',
    Icon: IconActividad,
    resumen: 'Qué lee cada uno, sus estanterías y lo último que ha pasado.',
    puntos: [
      'Desde aquí entras en la estantería de cualquiera: se ve y se maneja igual que la tuya, pero sin poder tocar nada suyo.',
      'Un libro que le veas a alguien te lo puedes guardar en la tuya sin salir de donde estás.',
    ],
  },
  {
    to: '/escuchar',
    label: 'Escuchar',
    Icon: IconAuriculares,
    soloKokito: true,
    resumen: 'Los audiolibros que ya se pueden escuchar.',
    puntos: [
      'Arriba, los que tienes en tu estantería, con lo que llevas escuchado.',
      'Debajo, el resto: añádelo a tu estantería con un toque y podrás escucharlo.',
      'En la Luniteca, «Filtrar» → «Con audiolibro» deja solo los tuyos que se pueden escuchar.',
    ],
  },
  {
    to: '/ajustes',
    label: 'Ajustes',
    Icon: IconSettings,
    resumen: 'Cómo se ve la app y con qué pantalla arranca.',
    puntos: [
      'Claro y oscuro. También está a un toque en tu cara, arriba a la derecha.',
      'El orden de las secciones de la estantería, su color y cuáles se ven.',
      'Con qué pantalla quieres que arranque Puchi.',
      'La decoración de temporada (Halloween, Navidad…), que viene puesta y se puede quitar.',
    ],
  },
  {
    to: '/guia',
    label: 'Guía',
    Icon: IconInfo,
    resumen: 'Qué se puede hacer en cada parte de Puchi.',
  },
  {
    to: '/audiolibros',
    label: 'Audiolibros',
    Icon: IconAudiolibro,
    soloAdmin: true,
    soloKokito: true,
    resumen: 'Preparar audiolibros: el EPUB, sus capítulos y con qué libros van.',
    puntos: [
      'Sube el EPUB y salen solos el título, el autor, la portada y los capítulos.',
      'Lo que no es la historia (cubierta, mapas, créditos…) sale ya apartado; repásalo y decide.',
      'Enlázalo con los libros del catálogo: quien tenga uno de ellos en su estantería podrá escucharlo.',
    ],
  },
  {
    to: '/admin',
    label: 'Administración',
    Icon: IconEscudo,
    soloAdmin: true,
    resumen: 'Quién entra en Puchi y quién está en el club.',
    puntos: [
      'Aprobar o rechazar las cuentas nuevas, y decidir de paso si entran en el club.',
      'Desactivar una cuenta (pierde el acceso pero conserva sus libros) o borrarla del todo.',
    ],
  },
]

// Las que esta persona puede ver. Es el ÚNICO sitio donde se decide: el menú,
// la guía y el selector de pantalla de arranque preguntan aquí.
//
// Lo de la pantalla es solo para no enseñar lo que no toca; quien de verdad lo
// impide es el backend (`require_club_member` y `require_admin` devuelven 403).
export function seccionesDe(player) {
  return SECCIONES.filter(s => (
    (!s.soloClub || !!player?.club_member) && (!s.soloAdmin || esAdmin(player)) && (!s.soloKokito || CON_AUDIOLIBROS)
  ))
}

// ¿Puede esta persona arrancar en esta ruta? Se usa al aplicar la pantalla de
// inicio guardada: alguien pudo elegir el club y dejar de ser del club después,
// y entonces su preferencia ya no vale y se vuelve a Inicio.
export function puedeVer(player, ruta) {
  return seccionesDe(player).some(s => s.to === ruta)
}

// Las cuatro de la barra de abajo: el club y su chat para quien está en él, y
// lo de los demás y los ajustes para quien no. El resto, en la hoja de perfil.
const EN_LA_BARRA = { club: ['/', '/luniteca', '/club', '/diskordkito'], solo: ['/', '/luniteca', '/actividad', '/ajustes'] }
export const rutasDe = player => EN_LA_BARRA[player?.club_member ? 'club' : 'solo']

export function deLaBarra(player) {
  return rutasDe(player).map(to => SECCIONES.find(s => s.to === to))
}

export function fueraDeLaBarra(player) {
  return seccionesDe(player).filter(s => !rutasDe(player).includes(s.to))
}

// De qué lado entra una pantalla: las de la barra están una al lado de otra, en
// su orden, y las demás, más allá de la última.
export function lugarDe(player, ruta) {
  // En el ordenador están todas en la columna, una debajo de otra.
  const i = (innerWidth >= 900 ? seccionesDe(player).map(s => s.to) : rutasDe(player)).indexOf(ruta)
  return i >= 0 ? i : ruta.endsWith('/numeros') ? 12 : ruta.startsWith('/quien/') ? 11 : 10
}
