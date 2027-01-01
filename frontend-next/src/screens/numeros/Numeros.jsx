import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api } from '../../platform/api'
import { loMismo, recordado } from '../../platform/memoria'
import { IconArrowLeft } from '../../ui/icons'
import { usarMiEstanteria } from '../luniteca/miEstanteria'
import { FORMATO_LABEL } from '../luniteca/shelf'
import { anoDe, contar, curiosidades, esp, euros, gasto, leidosDe, resumen } from './calculos'

// «Tus números»: lo que Inicio resume en «Tu año», entero. Tocar un año deja
// solo lo de ese año en todo lo que va debajo de la gráfica.
export default function Numeros() {
  return <Pagina titulo="Tus números" shelf={usarMiEstanteria().shelf} />
}

// Los de otra persona, desde su perfil. Lo que gasta es cosa suya: el servidor
// ni siquiera manda sus precios.
export function NumerosDe() {
  const { id } = useParams()
  const antes = recordado(`quien:${id}`)
  const [de, ponerDe] = useState(antes || null)
  const [error, setError] = useState(null)
  useEffect(() => {
    let vigente = true
    Promise.all([api('/players'), api(`/shelf/personal?player_id=${id}`)])
      .then(([todos, shelf]) => { if (vigente) ponerDe(p => ({ quien: todos.find(j => j.id === Number(id)), shelf: loMismo(p?.shelf, shelf) ? p.shelf : shelf })) })
      .catch(e => { if (vigente) setError(e.message) })
    return () => { vigente = false }
  }, [id])
  return <Pagina ajeno titulo={de?.quien ? `Los números de ${de.quien.name}` : 'Sus números'} shelf={de?.shelf} error={de ? null : error} />
}

function Pagina({ titulo, shelf, ajeno = false, error }) {
  const navegar = useNavigate()
  return (
    <div className="numeros pb-6">
      <header className="flex items-center gap-3 pb-3 pt-[calc(env(safe-area-inset-top,0px)+var(--aire-techo,0px)+12px)] nav:pt-6">
        <button onClick={() => navegar(-1)} aria-label="Volver" data-pulsa="0.9" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface"><IconArrowLeft className="h-5 w-5" /></button>
        <h2 className="techo-titulo truncate font-display text-[1.625rem] font-bold leading-tight tracking-[-0.02em]">{titulo}</h2>
      </header>
      {shelf && <Todo shelf={shelf} ajeno={ajeno} />}
      {error && <p className="text-[17px] text-ink-dim">{error}</p>}
    </div>
  )
}

const FILAS = 5
const NOTAS = Array.from({ length: 10 }, (_, i) => (i + 1) / 2)

function Todo({ shelf, ajeno }) {
  const [elegido, elegir] = useState(null)
  const leidos = useMemo(() => leidosDe(shelf), [shelf])
  const anos = useMemo(() => {
    const con = leidos.map(e => anoDe(e.finished_at)).filter(Boolean)
    if (!con.length) return []
    const fin = Math.max(...con), ini = Math.max(Math.min(...con), fin - 9)
    return Array.from({ length: fin - ini + 1 }, (_, i) => ({ ano: ini + i, n: con.filter(a => a === ini + i).length }))
  }, [leidos])
  const libros = useMemo(() => (elegido ? leidos.filter(e => anoDe(e.finished_at) === elegido) : leidos), [leidos, elegido])
  const pagado = useMemo(() => gasto(shelf), [shelf])
  const curiosas = useMemo(() => curiosidades(shelf, elegido || anos.at(-1)?.ano, ajeno), [shelf, elegido, anos, ajeno])
  const { paginas, media } = resumen(libros)
  const sinFecha = leidos.filter(e => !e.finished_at).length
  const masAlto = Math.max(1, ...anos.map(a => a.n))
  const notas = NOTAS.map(v => ({ v, n: libros.filter(e => e.rating === v).length }))
  const masNotas = Math.max(1, ...notas.map(x => x.n))
  const cuando = elegido ? `en ${elegido}` : 'en total'

  return (
    <div className="numeros-columnas">
      {leidos.length === 0 ? <p className="text-[17px] text-ink-dim">{ajeno ? 'Todavía no ha terminado ningún libro.' : 'Cuando termines tu primer libro, aquí saldrán tus números.'}</p> : (
        <>
          <section className="num-caja num-ancha">
            <div className="ano-cifras" aria-live="polite">
              <p><b>{libros.length}</b>{libros.length === 1 ? 'libro' : 'libros'} {cuando}</p>
              <p><b>{esp(paginas)}</b>páginas</p>
              <p><b>{media || '–'}</b>nota media</p>
            </div>
            {anos.length > 0 && (
              <>
                <div className="num-anos" data-elegido={elegido ? '' : undefined}>
                  {anos.map(({ ano, n }) => (
                    <button key={ano} aria-pressed={elegido === ano} disabled={!n} aria-label={`${ano}: ${n} ${n === 1 ? 'libro' : 'libros'}`} onClick={() => elegir(e => (e === ano ? null : ano))}>
                      <span><b style={{ '--n': n / masAlto }}>{n}</b><i style={{ transform: `scaleY(${n / masAlto})` }} /></span>
                      <small>{anos.length > 7 ? `’${String(ano).slice(2)}` : ano}</small>
                    </button>
                  ))}
                </div>
                <p className="num-nota">{elegido ? 'Vuelve a tocar el año para verlos todos.' : 'Toca un año para ver solo ese.'}{sinFecha > 0 && ` ${sinFecha === 1 ? 'Hay 1 leído' : `Hay ${sinFecha} leídos`} sin fecha, que solo ${sinFecha === 1 ? 'cuenta' : 'cuentan'} en el total.`}</p>
              </>
            )}
          </section>
          <Reparto titulo="Géneros" todos={leidos} libros={libros} que={e => e.book.genre} falta="sin género" />
          <Reparto titulo="Autores" todos={leidos} libros={libros} que={e => e.book.author} />
          {leidos.some(e => e.rating > 0) && <section>
            <h3 className="titulo-inicio">{ajeno ? 'Sus notas' : 'Tus notas'}</h3>
            <div className="num-caja">
              <div className="num-anos num-notas">
                {notas.map(({ v, n }) => (
                  <div key={v} role="img" aria-label={`${v.toLocaleString('es')} estrellas: ${n}`}>
                    <span><b style={{ '--n': n / masNotas }}>{n || ''}</b><i style={{ transform: `scaleY(${n / masNotas})` }} /></span>
                    <small>{v % 1 ? '' : `${v}★`}</small>
                  </div>
                ))}
              </div>
            </div>
          </section>}
          <Reparto titulo={ajeno ? 'Dónde lee' : 'Dónde lees'} todos={leidos} libros={libros} que={e => FORMATO_LABEL[e.reading_format]} />
        </>
      )}
      {!ajeno && <section>
        <h3 className="titulo-inicio">Lo que gastas</h3>
        <div className="num-caja">
          {pagado.cuantos === 0 ? <p className="num-nota !mt-0">Pon el precio en la ficha de tus libros y aquí verás cuánto llevas.</p> : (
            <>
              <div className="ano-cifras">
                <p><b>{euros(pagado.total)}</b>en total</p>
                <p><b>{euros(pagado.total / pagado.cuantos)}</b>por libro</p>
              </div>
              <Barras filas={pagado.anos} />
              <p className="num-nota">{pagado.cuantos === 1 ? 'Cuenta el único libro' : `Cuentan los ${pagado.cuantos} libros`} con precio de los {shelf.length} que tienes. El año es aproximado: el de cuando empezaste cada libro o, si es anterior, el de cuando lo añadiste a Puchi.</p>
            </>
          )}
        </div>
      </section>}
      {curiosas.length > 0 && (
        <section>
          <h3 className="titulo-inicio">Curiosidades</h3>
          <ul className="num-caja num-curiosas">{curiosas.map(c => <li key={c}>{c}</li>)}</ul>
        </section>
      )}
    </div>
  )
}

// Las filas son siempre las mismas, elijas el año que elijas: cada barra crece o
// encoge desde donde estaba, y las que sobran se pliegan.
function Reparto({ titulo, todos, libros, que, falta }) {
  const deTodos = contar(todos, que)
  if (!deTodos.length) return null
  const hay = contar(libros, que), sin = libros.filter(e => !que(e)).length
  const cuantas = Math.min(FILAS, deTodos.length)
  const resto = hay.slice(FILAS).reduce((s, x) => s + x.n, 0)
  return (
    <section>
      <h3 className="titulo-inicio">{titulo}</h3>
      <div className="num-caja">
        <Barras filas={Array.from({ length: cuantas }, (_, i) => hay[i] || null)} />
        {(deTodos.length > FILAS || falta) && <p className="num-nota">{[resto > 0 && `${resto} más de otros`, falta && sin > 0 && `${sin} ${falta}`].filter(Boolean).join(' · ') || '\u00a0'}</p>}
      </div>
    </section>
  )
}

function Barras({ filas }) {
  const mas = Math.max(1, ...filas.map(f => f?.n || 0))
  return (
    <ul className="num-barras">
      {filas.map((f, i) => (
        <li key={i} aria-hidden={f ? undefined : true}>
          <div>
            <span>{f?.nombre || '\u00a0'}</span><b>{f ? f.dice || f.n : ''}</b>
            <i><i style={{ transform: `translateX(${(f ? f.n / mas : 0) * 100 - 100}%)` }} /></i>
          </div>
        </li>
      ))}
    </ul>
  )
}
