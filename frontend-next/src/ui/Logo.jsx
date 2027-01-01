import Adorno, { usarHayAdorno } from '../eventos/Adorno'

// El logo de Puchi (el perrito leyendo), el mismo de los iconos de la app. Lo
// genera scripts/iconos.py, con su propio fondo crema y las esquinas redondas:
// va bien sobre el tema claro y el oscuro.
//
// Si el evento de temporada trae algo para el logo (el sombrero de bruja en
// Halloween), se envuelve en una caja con las mismas medidas para colgárselo
// encima; sin evento, es la imagen sola de siempre.
export default function Logo({ className = '', grande = false }) {
  const conAdorno = usarHayAdorno('logo')
  const imagen = (clases) => (
    <img
      src={`${import.meta.env.BASE_URL}icons/${grande ? 'logo-grande.webp' : 'logo.png'}?v=2`}
      alt=""
      aria-hidden="true"
      draggable={false}
      className={`select-none object-contain ${clases}`}
    />
  )
  if (!conAdorno) return imagen(className)
  return (
    <span className={`relative inline-block shrink-0 ${className}`}>
      {imagen('h-full w-full')}
      <Adorno sitio="logo" />
    </span>
  )
}
