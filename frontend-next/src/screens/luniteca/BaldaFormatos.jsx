// PRUEBA (#129): «Dónde lees este libro» con el estilo «Biblioteca». Las tres
// opciones, de pie en una balda: el tomo de papel, el lector, o los dos. La
// elegida se ilumina y su rótulo se pone de latón (.balda-formatos, index.css).

const Tomo = () => (
  <g>
    <path d="M8 4h38a3 3 0 0 1 3 3v70H8a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4z" fill="#8a2e22" />
    <path d="M4 8a4 4 0 0 1 4-4h5v73H8a4 4 0 0 1-4-4z" fill="#6c2018" />
    <path d="M13 4v73" stroke="#4d140d" strokeWidth="1" />
    <path d="M4 16h9M4 20h9M4 62h9M4 66h9" stroke="#d9b264" strokeWidth="1.4" />
    <rect x="18" y="10" width="26" height="61" rx="1" fill="none" stroke="#d9b264" strokeWidth="1.2" />
    <path d="M31 30l7 10-7 10-7-10z" fill="none" stroke="#d9b264" strokeWidth="1.2" />
    <circle cx="31" cy="40" r="2" fill="#d9b264" />
    <path d="M24 17h14M26 21h10M26 64h10" stroke="#d9b264" strokeWidth="1.2" />
    <path d="M46 4a3 3 0 0 1 3 3v70h-2z" fill="#fff" opacity=".14" />
  </g>
)
const Lector = () => (
  <g>
    <rect x="0" y="8" width="51" height="69" rx="5" fill="#26221f" />
    <rect x=".6" y="8.6" width="49.8" height="67.8" rx="4.6" fill="none" stroke="#fff" strokeOpacity=".18" />
    <rect x="5" y="13" width="41" height="53" rx="1" fill="#ddd8c8" />
    <path d="M15 20h21" stroke="#3b3732" strokeWidth="2" />
    <path d="M10 27h31M10 32h31M10 37h31M10 42h22M10 49h31M10 54h31M10 59h17" stroke="#6f6a60" strokeWidth="1.3" />
    <rect x="19" y="70" width="13" height="2.4" rx="1.2" fill="#544d46" />
  </g>
)

const OPCIONES = [
  { id: 'fisico', nombre: 'Físico', rotulo: 'Papel', ancho: 54, Dibujo: Tomo },
  { id: 'ereader', nombre: 'eReader', rotulo: 'eReader', ancho: 52, Dibujo: Lector },
  {
    id: 'ambos', nombre: 'Físico y eReader', rotulo: 'Los dos', ancho: 88,
    Dibujo: () => <><Tomo /><g transform="translate(38 14) scale(.82)"><Lector /></g></>,
  },
]

export default function BaldaFormatos({ formato, onElegir }) {
  return (
    <div className="balda-formatos">
      {OPCIONES.map(({ id, nombre, rotulo, ancho, Dibujo }) => (
        <button key={id} type="button" aria-label={nombre} aria-pressed={formato === id} onClick={() => onElegir(id)}>
          <svg viewBox={`0 0 ${ancho} 77`} width={ancho * 1.12} height={86} aria-hidden><Dibujo /></svg>
          <span>{rotulo}</span>
        </button>
      ))}
    </div>
  )
}
