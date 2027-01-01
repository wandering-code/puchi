import { useEffect, useState } from 'react'
import { api } from '../../platform/api'
import { StarRating } from './piezas'

// La media de lectores de fuera de Puchi (#143, backend/valoraciones.py), en
// la ficha de cualquier libro: los guardados van por su id y los de la
// búsqueda, que aún no lo tienen, por título, autor e ISBN.
//
// La línea reserva su sitio desde el principio y solo se funde al llegar: nada
// de lo de debajo se mueve. `lista` es para no pedir nada mientras el libro
// vuela hasta la ficha.
const recordadas = new Map()

export default function NotaDeFuera({ libro, id = null, lista = true, className = '' }) {
  const consulta = (id
    ? new URLSearchParams({ book_id: id })
    : new URLSearchParams(Object.entries({ title: libro.title, author: libro.author, isbn: libro.isbn }).filter(([, v]) => v))
  ).toString()
  const [llegada, setLlegada] = useState(null)   // { consulta, nota }
  const nota = llegada?.consulta === consulta ? llegada.nota : recordadas.get(consulta)

  useEffect(() => {
    if (!lista || recordadas.has(consulta)) return
    let vigente = true
    api(`/external-rating?${consulta}`)
      .then(r => { recordadas.set(consulta, r); if (vigente) setLlegada({ consulta, nota: r }) })
      // No se recuerda: la próxima vez que se abra se vuelve a probar.
      .catch(() => { if (vigente) setLlegada({ consulta, nota: { fallo: true } }) })
    return () => { vigente = false }
  }, [consulta, lista])

  return (
    <div className={`min-h-[24px] ${className}`}>
      <p className="flex flex-wrap items-center gap-x-2 text-[15px] leading-6 text-ink-dim transition-opacity duration-300" style={{ opacity: nota ? 1 : 0 }}>
        {nota?.rating ? (
          <>
            <StarRating rating={nota.rating} size={15} />
            <b className="font-semibold text-ink">{nota.rating.toLocaleString('es', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</b>
            <span>{nota.votes.toLocaleString('es', { useGrouping: 'always' })} {nota.votes === 1 ? 'voto' : 'votos'} en {nota.source}</span>
          </>
        ) : nota?.fallo ? 'Ahora no se puede ver la nota de otros lectores' : 'Sin notas de otros lectores'}
      </p>
    </div>
  )
}
