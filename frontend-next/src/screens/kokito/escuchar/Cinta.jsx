import { IconLibroFisico, IconPausa, IconPlay } from '../../../ui/icons'

// PRUEBA (#129): el audiolibro en la ficha, con el estilo «Biblioteca». Una
// cinta de casete con por dónde vas escrito a mano en la etiqueta, y debajo
// las teclas. La cinta pasa de una bobina a la otra según lo escuchado, y
// suena = gira. Los mismos gestos que el bloque de siempre: la cinta abre el
// reproductor, la tecla solo pone a sonar. Estilos en index.css (.cinta).

// Lo que abulta la cinta en una bobina, de vacía (0) a llena (1): crece con la
// raíz, como de verdad (lo que se reparte es el área, no el radio).
const VACIA = 17
const LLENA = 41
const radio = f => Math.sqrt(VACIA ** 2 + (LLENA ** 2 - VACIA ** 2) * f)

const Bobina = ({ x }) => (
  <span className="cinta-bobina" style={{ left: `${(x / 300) * 100}%` }}>
    <svg viewBox="-16 -16 32 32" className="block h-full w-full">
      <circle r="15" fill="#efe4cb" />
      <circle r="15" fill="none" stroke="#b9a883" strokeWidth="1" />
      <circle r="9.5" fill="#1a110c" />
      {[0, 60, 120, 180, 240, 300].map(a => (
        <rect key={a} x="-1.5" y="-10" width="3" height="5" rx=".8" fill="#efe4cb" transform={`rotate(${a})`} />
      ))}
    </svg>
  </span>
)

export default function Cinta({ titulo, detalle, fraccion = 0, sonando, onVista, onPlay, etiquetaPlay, onLeer, etiquetaLeer }) {
  // «Vas por «El tres» · 62 % del libro»: cada mitad en su renglón.
  const corte = detalle.lastIndexOf(' · ')
  const f = Math.max(0, Math.min(1, fraccion || 0))
  return (
    <div className={`cinta ${sonando ? 'cinta-suena' : ''}`}>
      <button type="button" onClick={onVista} className="cinta-caja" aria-label={`${titulo}: ${detalle}. Abrir el reproductor`}>
        <svg viewBox="0 0 300 186" className="block w-full" aria-hidden>
          <defs>
            <linearGradient id="cinta-plastico" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#6a4638" /><stop offset=".06" stopColor="#4d3027" /><stop offset="1" stopColor="#38211a" />
            </linearGradient>
            <linearGradient id="cinta-brillo" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#fff" stopOpacity=".2" /><stop offset=".35" stopColor="#fff" stopOpacity=".03" /><stop offset="1" stopColor="#fff" stopOpacity="0" />
            </linearGradient>
            <clipPath id="cinta-etiqueta"><rect x="15" y="12" width="270" height="128" rx="5" /></clipPath>
            <clipPath id="cinta-ventana"><rect x="64" y="78" width="172" height="46" rx="23" /></clipPath>
          </defs>
          <rect x="1" y="1" width="298" height="184" rx="11" fill="url(#cinta-plastico)" stroke="#1d0f0a" strokeWidth="1.2" />
          {/* El grosor de abajo, por donde asoma la cinta */}
          <path d="M58 185 68 149h164l10 36" fill="#432921" stroke="#24130d" strokeWidth="1.2" />
          <path d="M69 150h162" stroke="#fff" strokeOpacity=".14" />
          {[[96, 172, 4.5], [204, 172, 4.5], [128, 168, 3], [172, 168, 3]].map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} fill="#160c08" />)}
          {[[9, 9], [291, 9], [9, 177], [291, 177]].map(([x, y]) => (
            <g key={`${x}${y}`} transform={`translate(${x} ${y})`}>
              <circle r="3.6" fill="#a98f63" /><path d="M-2.2-2.2 2.2 2.2M2.2-2.2-2.2 2.2" stroke="#3a2614" strokeWidth="1" />
            </g>
          ))}
          {/* La etiqueta: papel con sus renglones y las franjas de color */}
          <g clipPath="url(#cinta-etiqueta)">
            <rect x="15" y="12" width="270" height="128" fill="#f7efda" />
            <path d="M52 40h222M52 64h222" stroke="#4669a0" strokeOpacity=".3" />
            <rect x="15" y="72" width="270" height="20" fill="#8a2e22" />
            <rect x="15" y="92" width="270" height="18" fill="#c9862f" />
            <rect x="15" y="110" width="270" height="15" fill="#4f6b4c" />
          </g>
          <rect x="23" y="21" width="20" height="20" rx="2" fill="none" stroke="#2b2118" strokeWidth="1.5" />
          <text x="33" y="36.5" textAnchor="middle" fontSize="15" fontWeight="800" fill="#2b2118" fontFamily="var(--font-display)">A</text>
          <text x="24" y="136" fontSize="7" letterSpacing="1.4" fontWeight="700" fill="#5b4936">AUDIOLIBRO</text>
          <text x="276" y="136" fontSize="7" letterSpacing="1.2" fontWeight="700" textAnchor="end" fill="#5b4936">PUCHI · ESTÉREO</text>
          {/* La ventana, con la cinta en cada bobina */}
          <rect x="64" y="78" width="172" height="46" rx="23" fill="#e9dbbd" />
          <g clipPath="url(#cinta-ventana)">
            <rect x="64" y="78" width="172" height="46" fill="#2a1b14" />
            <circle cx="103" cy="101" r={radio(1 - f)} fill="#6b4028" stroke="#8a5a3a" strokeWidth=".8" />
            <circle cx="197" cy="101" r={radio(f)} fill="#6b4028" stroke="#8a5a3a" strokeWidth=".8" />
          </g>
          <rect x="64" y="78" width="172" height="46" rx="23" fill="url(#cinta-brillo)" stroke="#24130d" strokeWidth="2" />
        </svg>
        <Bobina x={103} />
        <Bobina x={197} />
        <span className={`cinta-letra ${corte < 0 ? 'cinta-letra-seguida' : ''}`}>
          {corte < 0 ? detalle : <><span>{detalle.slice(0, corte)}</span><span>{detalle.slice(corte + 3)}</span></>}
        </span>
      </button>
      {(onPlay || onLeer) && (
        <div className="cinta-teclas">
          {onLeer && (
            <button type="button" onClick={onLeer} aria-label={etiquetaLeer} title={etiquetaLeer} className="tecla w-[72px] shrink-0">
              <IconLibroFisico className="h-5 w-5" />
            </button>
          )}
          {onPlay && (
            <button type="button" onClick={onPlay} aria-pressed={sonando} className="tecla tecla-roja flex-1">
              {sonando ? <IconPausa className="h-4 w-4" /> : <IconPlay className="h-4 w-4" />}
              {etiquetaPlay}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
