// Iconos de línea, dibujados a mano y sin librería: un solo trazo de
// currentColor, 24×24, grosor 1.6. Nunca emoji — misma norma que la Puchi
// actual (los Icon* de LunitecaV3).
const base = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.6,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
}

export const IconHome = (p) => (
  <svg {...base} {...p}><path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5h-5v5H5a1 1 0 0 1-1-1z" /></svg>
)
export const IconBooks = (p) => (
  <svg {...base} {...p}><path d="M5 4h4v16H5zM11 4h3v16h-3z" /><path d="m16.5 5 3.2.8-3 15-3.2-.8z" /></svg>
)
// Actividad: dos siluetas, que es de lo que va la sección — lo que van
// leyendo los demás.
export const IconActividad = (p) => (
  <svg {...base} {...p}>
    <circle cx="9" cy="8" r="3" />
    <path d="M3.5 19a5.5 5.5 0 0 1 11 0" />
    <circle cx="17" cy="9.5" r="2.2" />
    <path d="M16 14.6a4.6 4.6 0 0 1 4.5 4.4" />
  </svg>
)
export const IconSettings = (p) => (
  <svg {...base} {...p}>
    <path d="M4 7h16M4 12h16M4 17h16" />
    <circle cx="9" cy="7" r="2" /><circle cx="15" cy="12" r="2" /><circle cx="8" cy="17" r="2" />
  </svg>
)
export const IconExit = (p) => (
  <svg {...base} {...p}><path d="M15 5V4a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1v-1" /><path d="M11 12h9m-3-3 3 3-3 3" /></svg>
)
export const IconMenu = (p) => (
  <svg {...base} {...p}><path d="M4 7h16M4 12h16M4 17h10" /></svg>
)
export const IconArrow = (p) => (
  <svg {...base} {...p}><path d="M5 12h13m-5-5 5 5-5 5" /></svg>
)
export const IconRefresh = (p) => (
  <svg {...base} {...p}><path d="M20 12a8 8 0 1 1-2.6-5.9" /><path d="M20 4v4h-4" /></svg>
)
export const IconZoom = (p) => (
  <svg {...base} {...p}><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.2 15.2 21 21M10.5 8v5M8 10.5h5" /></svg>
)
// Girar una foto un poco (RecortarFoto): un arco corto con flecha en cada
// extremo, no una vuelta entera como IconRefresh — aquí no se recarga nada,
// se inclina la imagen a un lado u otro.
export const IconRotate = (p) => (
  <svg {...base} {...p}>
    <path d="M7 5.5a8 8 0 1 1-3 6.2" />
    <path d="M6.5 2.8 7.2 5.6 4.4 6.3" />
  </svg>
)
export const IconInfo = (p) => (
  <svg {...base} {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v5" />
    <circle cx="12" cy="7.6" r="0.9" fill="currentColor" stroke="none" />
  </svg>
)
// Un libro físico: dos tapas que se abren en el lomo central, de perfil.
export const IconLibroFisico = (p) => (
  <svg {...base} {...p}>
    <path d="M4 5.3c2.2-1 5.2-1 8 .2 2.8-1.2 5.8-1.2 8-.2v13.4c-2.2-1-5.2-1-8 .2-2.8-1.2-5.8-1.2-8-.2z" />
    <path d="M12 5.5v13.4" />
  </svg>
)
// Un eReader: pantalla con líneas de texto, sin botones ni cámara — que no
// se confunda con un móvil.
export const IconEreader = (p) => (
  <svg {...base} {...p}>
    <rect x="6" y="3" width="12" height="18" rx="1.5" />
    <path d="M9 8h6M9 11.5h6M9 15h3.5" />
  </svg>
)
export const IconPaw = (p) => (
  <svg viewBox="0 0 64 64" fill="currentColor" aria-hidden="true" {...p}>
    <ellipse cx="32" cy="40" rx="16" ry="13" />
    <ellipse cx="13" cy="26" rx="7" ry="8.5" transform="rotate(-18 13 26)" />
    <ellipse cx="51" cy="26" rx="7" ry="8.5" transform="rotate(18 51 26)" />
    <ellipse cx="22" cy="12" rx="6" ry="7.5" transform="rotate(-8 22 12)" />
    <ellipse cx="42" cy="12" rx="6" ry="7.5" transform="rotate(8 42 12)" />
  </svg>
)

// ─── Luniteca ──────────────────────────────────────────────────────────────
export const IconSearch = (p) => (
  <svg {...base} {...p}><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4 4" /></svg>
)
export const IconFilter = (p) => (
  <svg {...base} {...p}><path d="M4 6h16M7 12h10M10 18h4" /></svg>
)
export const IconSort = (p) => (
  <svg {...base} {...p}><path d="M7 4v16m0 0-3-3m3 3 3-3M17 20V4m0 0-3 3m3-3 3 3" /></svg>
)
export const IconGrid = (p) => (
  <svg {...base} {...p}><rect x="4" y="4" width="6.5" height="6.5" rx="1" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1" /></svg>
)
export const IconList = (p) => (
  <svg {...base} {...p}><path d="M4 6h16M4 12h16M4 18h16" /></svg>
)
// Una hoja de cálculo: rejilla con la fila de encabezados marcada. Para
// distinguir "importar desde un Excel" de "importar desde Goodreads" sin
// depender del texto.
export const IconTabla = (p) => (
  <svg {...base} {...p}><rect x="3.5" y="4.5" width="17" height="15" rx="2" /><path d="M3.5 9h17M9.5 9v10.5M15 9v10.5" /></svg>
)
export const IconChevron = (p) => (
  <svg {...base} {...p}><path d="m6 9 6 6 6-6" /></svg>
)
// Un ojo abierto y el mismo tachado: si una sección se ve o no en la estantería.
export const IconOjo = (p) => (
  <svg {...base} {...p}><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" /><circle cx="12" cy="12" r="2.75" /></svg>
)
export const IconOjoTachado = (p) => (
  <svg {...base} {...p}><path d="M4 4l16 16M9.9 6.2A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-2.9 3.7M6.1 7.9A17 17 0 0 0 2.5 12s3.5 6.5 9.5 6.5a9.4 9.4 0 0 0 4-.9" /><path d="M10.1 10.1a2.75 2.75 0 0 0 3.8 3.8" /></svg>
)
export const IconX = (p) => (
  <svg {...base} {...p}><path d="m6 6 12 12M18 6 6 18" /></svg>
)
export const IconArrowLeft = (p) => (
  <svg {...base} {...p}><path d="M19 12H6m5-5-5 5 5 5" /></svg>
)

export const IconPencil = (p) => (
  <svg {...base} {...p}><path d="M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17z" /><path d="m14.5 6.5 3 3" /></svg>
)

// Cámara de fotos: para "hacer una foto" y no confundirla con la de vídeo.
export const IconCamara = (p) => (
  <svg {...base} {...p}>
    <path d="M4 8.5a1.5 1.5 0 0 1 1.5-1.5h2l1-2h7l1 2h2A1.5 1.5 0 0 1 20 8.5v9A1.5 1.5 0 0 1 18.5 19h-13A1.5 1.5 0 0 1 4 17.5z" />
    <circle cx="12" cy="12.5" r="3.5" />
  </svg>
)
// Las guías de la cámara: un marco partido en tercios.
export const IconRejilla = (p) => (
  <svg {...base} {...p}>
    <rect x="4" y="4" width="16" height="16" rx="1.5" />
    <path d="M9.33 4v16M14.67 4v16M4 9.33h16M4 14.67h16" />
  </svg>
)
// El nivel de burbuja: un tubo con su burbuja en medio.
export const IconNivel = (p) => (
  <svg {...base} {...p}>
    <rect x="3" y="9" width="18" height="6" rx="3" />
    <circle cx="12" cy="12" r="1.6" />
    <path d="M9 9v6M15 9v6" />
  </svg>
)
// La linterna del móvil, para fotos con poca luz.
export const IconLinterna = (p) => (
  <svg {...base} {...p}>
    <path d="M8 3h8v3l-2 3v11a1 1 0 0 1-1 1h-2a1 1 0 0 1-1-1V9L8 6z" />
    <path d="M8 6h8M12 12.5v2" />
  </svg>
)
// Una imagen dentro de un marco: para "elegir de la galería".
export const IconImagen = (p) => (
  <svg {...base} {...p}>
    <rect x="4" y="4.5" width="16" height="15" rx="1.5" />
    <circle cx="9" cy="9.5" r="1.4" />
    <path d="m5 16.5 4.5-4.5 3 3 2.5-2.5L20 17" />
  </svg>
)

export const IconPlus = (p) => (
  <svg {...base} {...p}><path d="M12 5v14M5 12h14" /></svg>
)

export const IconCheck = (p) => (
  <svg {...base} {...p}><path d="m5 13 4.5 4.5L19 7" /></svg>
)

// Flechas hacia dentro (plegar todo) o hacia fuera (desplegar todo).
export const IconPlegarTodo = ({ expandir = false, ...p }) => (
  <svg {...base} {...p}>
    {expandir
      ? <path d="M8 4 12 8l4-4M8 20l4-4 4 4M4 12h16" />
      : <path d="M8 8 12 4l4 4M8 16l4 4 4-4M4 12h16" />}
  </svg>
)

export const IconPila = (p) => (
  <svg {...base} {...p}>
    <rect x="4" y="5" width="16" height="4" rx="1" />
    <rect x="4" y="10" width="11" height="4" rx="1" />
    <rect x="4" y="15" width="14" height="4" rx="1" />
  </svg>
)

export const IconLomos = (p) => (
  <svg {...base} {...p}>
    <rect x="4" y="7" width="4" height="13" rx="1" />
    <rect x="10" y="4" width="4" height="16" rx="1" />
    <rect x="16" y="9" width="4" height="11" rx="1" />
  </svg>
)

// Sol y luna: el selector de tema (claro / oscuro) en Ajustes.
export const IconSol = (p) => (
  <svg {...base} {...p}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </svg>
)
export const IconLuna = (p) => (
  <svg {...base} {...p}>
    <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a7 7 0 1 0 10.5 10.5Z" />
  </svg>
)

// ─── Club y administración ─────────────────────────────────────────────────
// El club es un libro ABIERTO, no lomos: la Luniteca (IconBooks) son los
// libros que tienes, y el club es el que se está leyendo entre todos.
export const IconClub = (p) => (
  <svg {...base} {...p}>
    <path d="M12 6.5C10.4 5 7.4 4.4 4 5v13c3.4-.6 6.4 0 8 1.5 1.6-1.5 4.6-2.1 8-1.5V5c-3.4-.6-6.4 0-8 1.5z" />
    <path d="M12 6.5v13" />
  </svg>
)

// Administración: un escudo con su visto. Nada de engranajes, que ese es el
// gesto de Ajustes y no es lo mismo decidir quién entra que elegir un tema.
export const IconEscudo = (p) => (
  <svg {...base} {...p}>
    <path d="M12 3.2 19 6v5.4c0 4.4-2.9 7.6-7 9.4-4.1-1.8-7-5-7-9.4V6z" />
    <path d="m9 12 2.2 2.2L15.5 10" />
  </svg>
)

export const IconTrash = (p) => (
  <svg {...base} {...p}>
    <path d="M4 7h16M9.5 7V5.2a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1V7" />
    <path d="m6.5 7 .9 12.1a1 1 0 0 0 1 .9h7.2a1 1 0 0 0 1-.9L17.5 7" />
  </svg>
)

export const IconCalendario = (p) => (
  <svg {...base} {...p}>
    <rect x="4" y="5.5" width="16" height="14.5" rx="2" />
    <path d="M8 3v4M16 3v4M4 10.5h16" />
  </svg>
)

// El marcador de la lectura actual: la cinta que se deja puesta en el libro
// que el club está leyendo ahora mismo.
export const IconMarcador = (p) => (
  <svg {...base} {...p}><path d="M7 4h10v16l-5-4.2L7 20z" /></svg>
)

// Una diana: hasta dónde hay que llegar. La usa el club para marcar la página
// objetivo de la próxima quedada, donde solo caben un icono y un número.
export const IconObjetivo = (p) => (
  <svg {...base} {...p}>
    <circle cx="12" cy="12" r="8" />
    <circle cx="12" cy="12" r="3.6" />
    <circle cx="12" cy="12" r="1.1" fill="currentColor" stroke="none" />
  </svg>
)

// ─── Diskordkito ───────────────────────────────────────────────────────────
// Un bocadillo, que es lo que es. Sin la cola apuntando a ningún sitio: a
// tamaño de icono de menú, la cola solo ensucia la silueta.
export const IconChat = (p) => (
  <svg {...base} {...p}>
    <path d="M20 12.5c0 3.9-3.6 7-8 7-1 0-2-.2-2.9-.5L4 20.5l1.6-3.4A6.6 6.6 0 0 1 4 12.5c0-3.9 3.6-7 8-7s8 3.1 8 7z" />
  </svg>
)

// Enviar: la flecha que sale, no un avión de papel — el resto de iconos de la
// app son trazos simples y un avión canta como prestado de otra parte.
export const IconEnviar = (p) => (
  <svg {...base} {...p}><path d="M5 12h13m-6-6 6 6-6 6" /></svg>
)

// ─── Llamadas ──────────────────────────────────────────────────────────────
export const IconTelefono = (p) => (
  <svg {...base} {...p}>
    <path d="M7.5 4h-2a1.5 1.5 0 0 0-1.5 1.6c.4 8 6.4 14 14.4 14.4a1.5 1.5 0 0 0 1.6-1.5v-2a1.5 1.5 0 0 0-1.2-1.5l-2.3-.5a1.5 1.5 0 0 0-1.5.6l-.7 1a12 12 0 0 1-5.4-5.4l1-.7a1.5 1.5 0 0 0 .6-1.5l-.5-2.3A1.5 1.5 0 0 0 7.5 4z" />
  </svg>
)

// El de colgar es el mismo auricular girado, como en todos los teléfonos desde
// hace cuarenta años: no hace falta explicarlo.
export const IconColgar = (p) => (
  <svg {...base} {...p}>
    <path d="M2.8 13.2a15 15 0 0 1 18.4 0" />
    <path d="M6.6 12.1 5.2 15a1.3 1.3 0 0 1-1.6.7l-1.1-.4a1.3 1.3 0 0 1-.7-1.8l.9-1.7M17.4 12.1l1.4 2.9a1.3 1.3 0 0 0 1.6.7l1.1-.4a1.3 1.3 0 0 0 .7-1.8l-.9-1.7" />
  </svg>
)

export const IconVideoCamara = (p) => (
  <svg {...base} {...p}>
    <rect x="3" y="6.5" width="12.5" height="11" rx="2.5" />
    <path d="m15.5 11 5-2.6v7.2l-5-2.6z" />
  </svg>
)
export const IconVideoCamaraOff = (p) => (
  <svg {...base} {...p}>
    <path d="M8.5 6.5H13a2.5 2.5 0 0 1 2.5 2.5v1.2M15.5 14.6V15a2.5 2.5 0 0 1-2.5 2.5H5.5A2.5 2.5 0 0 1 3 15V9a2.5 2.5 0 0 1 1.6-2.3" />
    <path d="m15.5 11 5-2.6v7.2l-2.6-1.3M3.5 3.5l17 17" />
  </svg>
)

export const IconMicro = (p) => (
  <svg {...base} {...p}>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" />
  </svg>
)
export const IconMicroOff = (p) => (
  <svg {...base} {...p}>
    <path d="M15 5.8V6a3 3 0 0 0-6 0v5c0 .4.1.8.2 1.1M9.6 14.4A3 3 0 0 0 15 12.6V11" />
    <path d="M5.5 11.5a6.5 6.5 0 0 0 9.8 5.6M18.5 11.5a6.5 6.5 0 0 1-.6 2.7M12 18v3M3.5 3.5l17 17" />
  </svg>
)

// Encoger la llamada a una pastilla para seguir usando Puchi, y volver a ella.
export const IconEncoger = (p) => (
  <svg {...base} {...p}><path d="m7 10 5 5 5-5" /><path d="M5 5h14" /></svg>
)
// Auriculares: la sección de audiolibros.
export const IconCampana = (p) => (
  <svg {...base} {...p}>
    <path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z" />
    <path d="M10 20.5a2 2 0 0 0 4 0" />
  </svg>
)
export const IconAuriculares = (p) => (
  <svg {...base} {...p}>
    <path d="M4 15v-3a8 8 0 0 1 16 0v3" />
    <rect x="3.5" y="14" width="4" height="6" rx="1.5" />
    <rect x="16.5" y="14" width="4" height="6" rx="1.5" />
  </svg>
)
export const IconPlay = (p) => (
  <svg {...base} {...p}><path d="M8 5.5v13a.8.8 0 0 0 1.2.7l10.4-6.5a.8.8 0 0 0 0-1.4L9.2 4.8A.8.8 0 0 0 8 5.5z" /></svg>
)
export const IconPausa = (p) => (
  <svg {...base} {...p}><path d="M8 5v14M16 5v14" /></svg>
)
// Saltar 30 s atrás / adelante: flecha en arco con el número dentro.
export const IconAtras30 = (p) => (
  <svg {...base} {...p}>
    <path d="M4.5 9A8 8 0 1 1 4 13" /><path d="M4.5 4.5V9H9" />
    <text x="12.5" y="15.5" textAnchor="middle" fontSize="7" fill="currentColor" stroke="none" fontFamily="Figtree, sans-serif" fontWeight="600">30</text>
  </svg>
)
export const IconAdelante30 = (p) => (
  <svg {...base} {...p}>
    <path d="M19.5 9A8 8 0 1 0 20 13" /><path d="M19.5 4.5V9H15" />
    <text x="11.5" y="15.5" textAnchor="middle" fontSize="7" fill="currentColor" stroke="none" fontFamily="Figtree, sans-serif" fontWeight="600">30</text>
  </svg>
)
// Audiolibro: un libro abierto con el sonido saliendo de él. La sección del
// admin donde se preparan.
export const IconAudiolibro = (p) => (
  <svg {...base} {...p}>
    <path d="M12 9.5c-2-1.4-4.8-1.6-8-.8v10c3.2-.8 6-.6 8 .8 2-1.4 4.8-1.6 8-.8v-10c-3.2-.8-6-.6-8 .8z" />
    <path d="M12 9.5v10" />
    <path d="M9.5 5.2a3.6 3.6 0 0 1 5 0M7.6 3.2a6.4 6.4 0 0 1 8.8 0" />
  </svg>
)
// Subir un archivo: flecha hacia arriba saliendo de una bandeja.
export const IconSubir = (p) => (
  <svg {...base} {...p}><path d="M12 15V4M7.5 8.5 12 4l4.5 4.5" /><path d="M4.5 14v4.5a1.5 1.5 0 0 0 1.5 1.5h12a1.5 1.5 0 0 0 1.5-1.5V14" /></svg>
)
// Descargar: la flecha de subir, al revés.
export const IconBajar = (p) => (
  <svg {...base} {...p}><path d="M12 4v11M7.5 10.5 12 15l4.5-4.5" /><path d="M4.5 14v4.5a1.5 1.5 0 0 0 1.5 1.5h12a1.5 1.5 0 0 0 1.5-1.5V14" /></svg>
)
// Unir dos capítulos: dos caminos que se juntan en uno, hacia abajo.
export const IconUnir = (p) => (
  <svg {...base} {...p}><path d="M6.5 3.5v3.5c0 2.5 5.5 4 5.5 7v6" /><path d="M17.5 3.5v3.5c0 2.5-5.5 4-5.5 7" /><path d="m8.5 17 3.5 3.5 3.5-3.5" /></svg>
)
export const IconEnlace = (p) => (
  <svg {...base} {...p}>
    <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
    <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
  </svg>
)
// Capítulo anterior / siguiente: el triángulo con su tope.
export const IconPistaAnterior = (p) => (
  <svg {...base} {...p}><path d="M6.5 5.5v13" /><path d="M18 6.2v11.6a.7.7 0 0 1-1.1.6l-8.6-5.8a.7.7 0 0 1 0-1.2l8.6-5.8a.7.7 0 0 1 1.1.6z" /></svg>
)
export const IconPistaSiguiente = (p) => (
  <svg {...base} {...p}><path d="M17.5 5.5v13" /><path d="M6 6.2v11.6a.7.7 0 0 0 1.1.6l8.6-5.8a.7.7 0 0 0 0-1.2L7.1 5.6A.7.7 0 0 0 6 6.2z" /></svg>
)
export const IconCodigo = (p) => (
  <svg {...base} {...p}><path d="M3.5 7.5v-2a1.5 1.5 0 0 1 1.5-1.5h2M17 4h2a1.5 1.5 0 0 1 1.5 1.5v2M20.5 16.5v2A1.5 1.5 0 0 1 19 20h-2M7 20H5a1.5 1.5 0 0 1-1.5-1.5v-2M7.5 8v8M10.5 8v8M13.5 8v8M16.5 8v8" /></svg>
)
export const IconImportar = (p) => (
  <svg {...base} {...p}><path d="M4 6.5h10M4 11.5h7M4 16.5h6M17 10v8M13.8 15l3.2 3.2 3.2-3.2" /></svg>
)

export const IconTrofeo = (p) => (
  <svg {...base} {...p}><path d="M7.5 4h9v5.5a4.5 4.5 0 0 1-9 0zM7.5 5.5H4.2v1.2a3.3 3.3 0 0 0 3.4 3.3M16.5 5.5h3.3v1.2a3.3 3.3 0 0 1-3.4 3.3M12 14v3.2M8.6 20h6.8M9.8 20c0-1.7.9-2.8 2.2-2.8s2.2 1.1 2.2 2.8" /></svg>
)
