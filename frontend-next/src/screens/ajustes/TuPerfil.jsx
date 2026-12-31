import { useEffect, useState } from 'react'
import { esAdmin, useAuth } from '../../platform/auth'
import { api } from '../../platform/api'
import Avatar from '../../ui/Avatar'
import Desplegable from '../../ui/Desplegable'
import HojaInferior from '../luniteca/HojaInferior'
import ElegirCara from '../ElegirCara'
import { Campo } from '../Registro'
import { CARAS } from '../caras'

const PIN_VACIO = { ahora: '', nuevo: '', otra: '' }

// Tu nombre, tu cara, tu color y tu PIN. Se abre desde Ajustes y desde la hoja
// que sale al tocar tu cara.
export default function TuPerfil({ abierta, onCerrar }) {
  const { player, login } = useAuth()
  const [nombre, setNombre] = useState(player.name)
  const [color, setColor] = useState(player.color)
  const [cara, setCara] = useState(null)
  const [foto, setFoto] = useState(null)
  const [pin, setPin] = useState(PIN_VACIO)
  const [conPin, setConPin] = useState(false)
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)

  // Cada vez que se abre, lo que hay guardado.
  useEffect(() => {
    if (!abierta) return
    setNombre(player.name); setColor(player.color); setCara(CARAS.find(c => c.guardar === player.avatar_url) || null)
    setFoto(null); setPin(PIN_VACIO); setConPin(false); setError('')
    // Solo al abrir: mientras se edita manda lo de la hoja.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierta])

  // Quien administra Puchi lo hace por su nombre (ver esAdmin): cambiarlo le
  // quitaría la administración.
  const nombreFijo = esAdmin(player)
  const cambiarPin = (cual, v) => { setPin(p => ({ ...p, [cual]: v.replace(/\D/g, '').slice(0, 8) })); setError('') }
  const quierePin = conPin && !!(pin.ahora || pin.nuevo || pin.otra)

  async function guardar(ev) {
    ev.preventDefault()
    const limpio = nombre.trim()
    if (!limpio) return setError('Escribe un nombre')
    if (limpio.length > 30) return setError('El nombre es demasiado largo')
    if (quierePin && !pin.ahora) return setError('Escribe el PIN que tienes ahora')
    if (quierePin && !/^\d{4,8}$/.test(pin.nuevo)) return setError('El PIN nuevo tiene que ser de 4 a 8 números')
    if (quierePin && pin.nuevo !== pin.otra) return setError('Los dos PIN nuevos no coinciden')
    setGuardando(true); setError('')
    try {
      // El PIN, lo primero: es lo que más fácil falla, y así no se queda a medias.
      if (quierePin) { await api('/players/me/pin', { method: 'PATCH', body: { current_pin: pin.ahora, new_pin: pin.nuevo } }); setPin(PIN_VACIO); setConPin(false) }
      let fresco = await api('/players/me/profile', { method: 'PATCH', body: { name: limpio, color, ...(!foto && cara && { avatar_url: cara.guardar }) } })
      if (foto) {
        const datos = new FormData()
        datos.append('file', foto.blob, 'avatar.jpg')
        fresco = await api('/players/me/avatar', { method: 'POST', body: datos })
      }
      login({ ...fresco, token: player.token })
      onCerrar()
    } catch (e) {
      setError(e.message || 'No se ha podido guardar')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <HojaInferior
      abierta={abierta} onCerrar={onCerrar} titulo="Tu perfil"
      pie={<div className="w-full"><Desplegable abierto={!!error}><p role="alert" className="pb-3 text-center text-[15px] font-semibold text-danger">{error}</p></Desplegable><button type="submit" form="tu-perfil" disabled={guardando} data-pulsa="0.97" className="h-[52px] w-full rounded-xl2 bg-accent text-base font-semibold text-on-accent disabled:opacity-60">{guardando ? 'Guardando…' : 'Guardar'}</button></div>}
    >
      <form id="tu-perfil" onSubmit={guardar} noValidate>
        <div className="mb-5 flex items-center gap-4">
          <Avatar key={foto?.url || cara?.id || 'puesta'} jugador={{ ...player, color, avatar_url: foto?.url || cara?.guardar || player.avatar_url }} size={76} />
          <div className="min-w-0 flex-1">
            {nombreFijo
              ? <><p className="truncate text-xl font-bold">{player.name}</p><p className="mt-0.5 text-sm leading-snug text-ink-dim">Tu nombre no se puede cambiar: es el que te hace admin.</p></>
              : <Campo etiqueta="Nombre" valor={nombre} onCambiar={v => { setNombre(v); setError('') }} autoComplete="username" autoCapitalize="words" autoCorrect="off" />}
          </div>
        </div>
        <ElegirCara {...{ color, setColor, cara, setCara, foto, setFoto }} onError={setError} />
        <button type="button" aria-expanded={conPin} onClick={() => setConPin(v => !v)} className="h-11 text-[15px] font-semibold text-accent">{conPin ? 'Dejar el PIN como está' : 'Cambiar el PIN'}</button>
        <Desplegable abierto={conPin}>
          <div className="flex flex-col gap-3 pb-1 pt-1">
            {[['ahora', 'PIN de ahora', 'current-password'], ['nuevo', 'PIN nuevo (4 a 8 números)', 'new-password'], ['otra', 'Repite el PIN nuevo', 'new-password']].map(([id, dice, auto]) => (
              <Campo key={id} etiqueta={dice} valor={pin[id]} onCambiar={v => cambiarPin(id, v)} type="password" inputMode="numeric" autoComplete={auto} />
            ))}
          </div>
        </Desplegable>
      </form>
    </HojaInferior>
  )
}

// La fila que lo abre.
export function FilaTuPerfil({ onAbrir, className = '' }) {
  const { player } = useAuth()
  return (
    <button onClick={onAbrir} data-pulsa="0.98" className={`flex w-full items-center gap-3.5 text-left ${className}`}>
      <Avatar jugador={player} size={52} />
      <span className="min-w-0 flex-1"><b className="block truncate text-[17px] font-semibold">{player.name}</b><span className="text-[15px] text-ink-dim">Cambiar nombre, foto, color o PIN</span></span>
    </button>
  )
}
