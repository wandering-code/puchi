import { useState } from 'react'
import { motion } from 'motion/react'
import { IconArrow, IconCheck } from '../ui/icons'
import Desplegable from '../ui/Desplegable'
import ElegirCara from './ElegirCara'
import { CARAS, COLORES } from './caras'

// Crear cuenta, sin pasar por la Puchi actual.
//
// Registrarse no da acceso: la cuenta queda PENDIENTE y no aparece siquiera en
// la pantalla de entrar hasta que el admin la aprueba (lo decide el backend, no
// esto). Por eso el final no es "ya estás dentro" sino una pantalla que explica
// qué pasa ahora — sin ella, quien se registra se queda mirando un formulario
// que no hace nada y piensa que ha fallado.
//
// Todo va en UNA petición multipart, incluida la foto. No es capricho: como el
// registro no emite sesión, después no hay forma de llamar a
// `POST /players/me/avatar`, que exige estar dentro.

export default function Registro({ onVolver }) {
  const [nombre, setNombre] = useState('')
  const [pin, setPin] = useState('')
  const [pin2, setPin2] = useState('')
  const [color, setColor] = useState(COLORES[0])
  const [cara, setCara] = useState(CARAS[0])
  const [foto, setFoto] = useState(null)          // { blob, url } si hay foto propia
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [hecho, setHecho] = useState(false)

  async function enviar(ev) {
    ev.preventDefault()
    const limpio = nombre.trim()
    if (!limpio) { setError('Escribe un nombre'); return }
    if (limpio.length > 30) { setError('El nombre es demasiado largo'); return }
    if (!/^\d{4,8}$/.test(pin)) { setError('El PIN tiene que ser de 4 a 8 dígitos'); return }
    if (pin !== pin2) { setError('Los dos PIN no coinciden'); return }

    setEnviando(true); setError('')
    try {
      // multipart y no JSON: la foto viaja en el mismo envío (ver arriba).
      const datos = new FormData()
      datos.append('name', limpio)
      datos.append('pin', pin)
      datos.append('color', color)
      if (foto) datos.append('avatar_file', foto.blob, 'avatar.jpg')
      else datos.append('avatar_url', cara.guardar)

      const r = await fetch('/api/auth/register', { method: 'POST', body: datos })
      if (!r.ok) {
        const d = await r.json().catch(() => ({}))
        throw new Error(d.detail || 'No se ha podido crear la cuenta')
      }
      setHecho(true)
    } catch (err) {
      setError(err.message || 'Error de conexión')
      setEnviando(false)
    }
  }

  if (hecho) return <Pendiente nombre={nombre.trim()} onVolver={onVolver} />

  return (
    <form onSubmit={enviar} className="mx-auto w-full max-w-sm">
      <div className="mb-6 text-center">
        <h1 className="font-display text-[2rem] font-bold leading-none tracking-[-0.02em]">Crear cuenta</h1>
        <p className="mt-2 text-sm text-ink-dim">Un admin tendrá que aprobarla antes de que puedas entrar.</p>
      </div>

      <ElegirCara {...{ color, setColor, cara, setCara, foto, setFoto }} onError={setError} />

      <div className="flex flex-col gap-3">
        <Campo etiqueta="Nombre" valor={nombre} onCambiar={v => { setNombre(v); setError('') }} autoComplete="username" autoCapitalize="words" autoCorrect="off" />
        <Campo
          etiqueta="PIN (4 a 8 números)"
          valor={pin}
          onCambiar={v => { setPin(v.replace(/\D/g, '').slice(0, 8)); setError('') }}
          type="password" inputMode="numeric" autoComplete="new-password"
        />
        <Campo
          etiqueta="Repite el PIN"
          valor={pin2}
          onCambiar={v => { setPin2(v.replace(/\D/g, '').slice(0, 8)); setError('') }}
          type="password" inputMode="numeric" autoComplete="new-password"
          // Se avisa en cuanto se ve que no cuadran, no al darle a crear: si el
          // aviso llega al final, hay que volver a escribir los dos.
          mal={pin2.length > 0 && pin.length > 0 && !pin.startsWith(pin2) && pin2.length <= pin.length}
        />
      </div>

      <Desplegable abierto={!!error}>
        <p className="mt-3 px-1 text-sm text-danger">
            {error}
          </p>
      </Desplegable>

      <motion.button
        type="submit"
        disabled={enviando}
        data-pulsa="0.97"
        className="mt-5 flex h-14 w-full items-center justify-center gap-2 rounded-xl2 bg-accent text-base font-semibold text-on-accent shadow-[0_10px_30px_-10px_var(--color-accent)] transition-colors disabled:bg-surface-2 disabled:text-ink-mute disabled:shadow-none"
      >
        {enviando ? 'Creando…' : 'Crear cuenta'}
        {!enviando && <IconArrow className="h-5 w-5" />}
      </motion.button>

      <button type="button" onClick={onVolver} className="mt-5 h-10 w-full text-sm text-ink-mute">
        Ya tengo cuenta
      </button>
    </form>
  )
}

// Lo que pasa después de crearla. No es un "¡listo!" y a otra cosa: la cuenta
// todavía no sirve para nada, y hay que decirlo claro.
function Pendiente({ nombre, onVolver }) {
  return (
    <motion.div
      className="mx-auto w-full max-w-sm text-center"
      initial={{ opacity: 0, transform: 'translateY(12px)' }}
      animate={{ opacity: 1, transform: 'translateY(0px)' }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
    >
      <motion.span
        className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-read/15 text-read"
        initial={{ transform: 'scale(0.5)' }}
        animate={{ transform: 'scale(1)' }}
        transition={{ type: 'spring', stiffness: 380, damping: 20, delay: 0.1 }}
      >
        <IconCheck className="h-8 w-8" />
      </motion.span>

      <h1 className="font-display text-[1.75rem] font-bold leading-tight tracking-[-0.02em]">
        Cuenta creada, {nombre}
      </h1>
      <p className="mt-3 text-[15px] leading-relaxed text-ink-dim">
        Ahora tiene que aprobarla el admin. Hasta entonces no podrás entrar — ni siquiera aparecerá
        tu nombre en la pantalla de acceso. Avísale y vuelve luego.
      </p>

      <button
        onClick={onVolver}
        className="mt-7 h-12 w-full rounded-xl2 border border-line text-[15px] text-ink-dim"
      >
        Volver a la pantalla de entrar
      </button>
    </motion.div>
  )
}

// Mismo campo con etiqueta flotante que la pantalla de entrar, para que las dos
// se sientan la misma pantalla y no dos formularios de apps distintas.
export function Campo({ etiqueta, valor, onCambiar, mal = false, ...resto }) {
  const [enfocado, setEnfocado] = useState(false)
  const arriba = enfocado || valor.length > 0
  return (
    <label className={`relative flex items-center rounded-xl2 border bg-surface/70 backdrop-blur-xl transition-colors focus-within:bg-surface ${
      mal ? 'border-danger' : 'border-line focus-within:border-accent/60'
    }`}>
      <motion.span
        className="pointer-events-none absolute left-4 origin-left text-ink-mute"
        animate={{ transform: arriba ? 'translateY(-12px) scale(0.78)' : 'translateY(0px) scale(1)', opacity: arriba ? 0.8 : 1 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      >
        {etiqueta}
      </motion.span>
      <input
        value={valor}
        onChange={e => onCambiar(e.target.value)}
        onFocus={() => setEnfocado(true)}
        onBlur={() => setEnfocado(false)}
        className="h-16 w-full bg-transparent px-4 pt-5 text-base text-ink outline-none"
        {...resto}
      />
    </label>
  )
}
