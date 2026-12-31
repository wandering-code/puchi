import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../platform/api'
import { useLiveUpdates } from '../../platform/live'
import { loMismo, recordado, recordar } from '../../platform/memoria'
import Avatar from '../../ui/Avatar'
import { IconChevron } from '../../ui/icons'
import { Cover } from '../luniteca/piezas'
import { progressPct, totalPages } from '../luniteca/shelf'

// Los demás y qué lee cada uno. Sale de sus estanterías, que ya las puede ver
// cualquiera; se guarda solo el resumen. Cuentas hay pocas: si llegaran a ser
// muchas, esto pide un endpoint propio en vez de una estantería por persona.
const CLAVE = 'comunidad:gente'

export function usarGente(yo) {
  const [gente, ponerGente] = useState(() => recordado(CLAVE) ?? null)
  const cargar = useCallback(async () => {
    try {
      const jugadores = (await api('/players')).filter(j => j.id !== yo.id)
      const este = String(new Date().getFullYear())
      const lista = await Promise.all(jugadores.map(async j => {
        const suyos = await api(`/shelf/personal?player_id=${j.id}`).catch(() => null)
        // Ya que está aquí, para que su estantería se abra al momento.
        if (suyos) recordar(`quien:${j.id}`, { ...recordado(`quien:${j.id}`), quien: j, shelf: suyos })
        return [j, suyos || []]
      })).then(todos => todos.map(([j, suyos]) => {
        const leyendo = suyos.filter(e => e.status === 'reading' || e.status === 'rereading')
          .sort((a, b) => (b.started_at || '').localeCompare(a.started_at || ''))
        return {
          jugador: { id: j.id, name: j.name, color: j.color, avatar_url: j.avatar_url, avatar_emoji: j.avatar_emoji },
          leyendo: leyendo.slice(0, 3).map(e => ({ id: e.id, titulo: e.book.title, tapa: e.book.cover_url, pct: totalPages(e) ? Math.round(progressPct(e)) : null })),
          cuantos: leyendo.length,
          esteAno: suyos.filter(e => e.status === 'read' && e.finished_at?.startsWith(este)).length,
          libros: suyos.length,
        }
      }))
      // Primero quien está leyendo algo; luego, quien más ha leído este año.
      lista.sort((a, b) => (b.cuantos > 0) - (a.cuantos > 0) || b.esteAno - a.esteAno || a.jugador.name.localeCompare(b.jugador.name))
      recordar(CLAVE, lista, { enDisco: true })
      ponerGente(previa => (loMismo(previa, lista) ? previa : lista))
    } catch { ponerGente(previa => previa || []) }
  }, [yo.id])
  useEffect(() => { cargar() }, [cargar])
  useLiveUpdates(['shelf', 'players'], cargar)
  return gente
}

export function Gente({ gente }) {
  if (gente === null) return <div aria-hidden className="space-y-2">{[0, 1, 2, 3].map(i => <div key={i} className="h-[84px] animate-pulse rounded-[24px] bg-surface-2" />)}</div>
  return (
    <div className="gente">
      {gente.map(({ jugador, leyendo, cuantos, esteAno, libros }) => (
        <Link key={jugador.id} to={`/quien/${jugador.id}`} data-pulsa="0.98" aria-label={`Estantería de ${jugador.name}`} style={{ '--persona': jugador.color }}>
          <Avatar jugador={jugador} size={48} />
          <span className="min-w-0 flex-1">
            <b className="block truncate font-semibold leading-tight">{jugador.name}</b>
            <span className="mt-0.5 line-clamp-2 text-[15px] leading-snug text-ink-dim">
              {cuantos === 0 ? (libros ? 'Ahora no lee nada' : 'Aún no tiene libros')
                : cuantos === 1 ? `${leyendo[0].titulo}${leyendo[0].pct != null ? ` · ${leyendo[0].pct} %` : ''}`
                  : `${leyendo[0].titulo} y ${cuantos - 1} más`}
            </span>
            {esteAno > 0 && <span className="mt-0.5 block text-[13px] text-ink-mute">{esteAno} {esteAno === 1 ? 'leído' : 'leídos'} este año</span>}
          </span>
          {leyendo.length > 0 && <span className="monton">{leyendo.map(l => <Cover key={l.id} url={l.tapa} priority realce={false} className="!rounded-[4px]" />)}</span>}
          <IconChevron className="h-4 w-4 shrink-0 -rotate-90 text-ink-mute" />
        </Link>
      ))}
    </div>
  )
}
