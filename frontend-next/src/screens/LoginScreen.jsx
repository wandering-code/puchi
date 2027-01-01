import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import './entrada/entrada.css'
import { useAuth } from '../platform/auth'
import { api } from '../platform/api'
import { ponerBarraDePantalla } from '../platform/tema'
import { ES_KOKITO } from '../platform/variante'
import { movimientoReducido } from '../ui/telon'
import { IconArrowLeft } from '../ui/icons'
import Avatar from '../ui/Avatar'
import Logo from '../ui/Logo'
import Adorno from '../eventos/Adorno'
import ElegirCara from './ElegirCara'
import { CARAS, COLORES } from './caras'
import Teclado, { Puntos } from './entrada/Teclado'

// Entrar y crear cuenta, una pregunta cada vez, con la forma de la ficha de un
// libro: arriba el color con el logo y debajo el papel.
//
// Nada se mueve al salir el teclado del iPhone: el nombre, lo único que se
// escribe con él, va siempre por encima de donde llega, y lo que tapa es hueco.
// El PIN lleva el suyo propio (entrada/Teclado.jsx).
//
// No se enseña la lista de cuentas en ningún momento: solo aparece la cara de
// quien escribe su nombre entero, o la de quien entró la última vez aquí.
//
// Crear la cuenta no da acceso: queda pendiente hasta que un admin la aprueba, y
// por eso acaba en una pantalla que lo explica. Va todo en una petición, foto
// incluida: el registro no abre sesión y después no habría forma de subirla.
const PASOS = ['quien', 'pin', 'nombre', 'cara', 'nuevo', 'otra', 'hecha']
const ATRAS = { pin: 'quien', nombre: 'quien', cara: 'nombre', nuevo: 'cara', otra: 'nuevo' }
const AZUL = '#3d4a73'   // el del libro del perrito

const ULTIMO = 'puchi_ultimo'
function ultimoAqui() {
  try { return JSON.parse(localStorage.getItem(ULTIMO)) || null } catch { return null }
}
function recordarAqui({ id, name, color, avatar_url, avatar_emoji }) {
  try { localStorage.setItem(ULTIMO, JSON.stringify({ id, name, color, avatar_url, avatar_emoji })) } catch { /* privado */ }
}
function olvidarAqui() {
  try { localStorage.removeItem(ULTIMO) } catch { /* privado */ }
}
const mismo = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase()

// El alto de la pantalla sin teclado. En Android la página se encoge al salir, y
// con ella se encogería el color de arriba y el campo se movería.
function usarAlto(nodo) {
  useLayoutEffect(() => {
    let alto = 0, ancho = 0
    const medir = () => {
      const caja = nodo.current.parentElement, h = caja.offsetHeight, w = caja.offsetWidth
      if (w === ancho && h <= alto && document.activeElement?.matches('input')) return
      alto = h; ancho = w
      nodo.current.style.setProperty('--alto', `${h}px`)
    }
    medir()
    const ro = new ResizeObserver(medir)
    ro.observe(nodo.current.parentElement)
    return () => ro.disconnect()
  }, [nodo])
}

export default function LoginScreen() {
  const { login } = useAuth()
  const [jugadores, setJugadores] = useState(null)
  const [conocido, setConocido] = useState(ultimoAqui)
  const [paso, setPaso] = useState(conocido ? 'pin' : 'quien')
  const [nombre, setNombre] = useState('')
  const [pin, setPin] = useState('')
  const [pin2, setPin2] = useState('')
  const [color, setColor] = useState(COLORES[0])
  const [cara, setCara] = useState(CARAS[0])
  const [foto, setFoto] = useState(null)          // { blob, url } si hay foto propia
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)

  const caja = useRef(null), pantalla = useRef(null), puntos = useRef(null)
  usarAlto(caja)

  // Quién es: a quien se recuerda, o el del nombre que se va escribiendo.
  const escrito = jugadores?.find(j => mismo(j.name, nombre)) || null
  const quien = conocido || escrito
  const creando = PASOS.indexOf(paso) >= 2
  const conCara = PASOS.indexOf(paso) >= 3
  const enBaldosa = creando ? (conCara ? { name: nombre, color, avatar_url: foto?.url || cara.ver } : null) : quien
  const tinte = `oklch(from ${enBaldosa?.color || AZUL} clamp(.3, l, .48) c h)`

  useEffect(() => {
    api('/players').then(lista => {
      setJugadores(lista)
      // Lo que se recordaba puede haber cambiado (otra foto) o ya no estar.
      const antes = ultimoAqui()
      if (!antes) return
      const fresco = lista.find(j => j.id === antes.id)
      if (fresco) { recordarAqui(fresco); setConocido(c => c && fresco) }
      else { olvidarAqui(); setConocido(null); setPaso(p => (p === 'pin' ? 'quien' : p)) }
    }).catch(() => {})
  }, [])

  useEffect(() => { ponerBarraDePantalla(tinte) }, [tinte])
  useEffect(() => () => ponerBarraDePantalla(null), [])

  // De un paso a otro, lo que se va sale por un lado mientras entra lo nuevo por
  // el otro. Lo que se va es una copia.
  const salida = useRef(null)
  function ir(a) {
    if (a === paso) return
    document.activeElement?.blur?.()
    if (!movimientoReducido()) salida.current = { copia: pantalla.current.cloneNode(true), lado: Math.sign(PASOS.indexOf(a) - PASOS.indexOf(paso)) }
    setError('')
    setPaso(a)
  }
  useLayoutEffect(() => {
    pantalla.current.scrollTop = 0
    const s = salida.current
    salida.current = null
    if (!s) return
    s.copia.inert = true
    s.copia.setAttribute('aria-hidden', 'true')
    s.copia.querySelectorAll('[id]').forEach(e => e.removeAttribute('id'))
    pantalla.current.after(s.copia)
    const como = { duration: 440, easing: 'cubic-bezier(.22,1,.3,1)', fill: 'both' }
    const fuera = s.copia.animate([{ transform: 'none' }, { transform: `translateX(${-100 * s.lado}%)` }], como)
    const dentro = pantalla.current.animate([{ transform: `translateX(${100 * s.lado}%)` }, { transform: 'none' }], como)
    fuera.onfinish = () => { s.copia.remove(); dentro.cancel() }
    return () => { s.copia.remove(); dentro.cancel() }
  }, [paso])

  const fallo = (texto, { sacudir = false } = {}) => {
    setError(texto)
    if (sacudir && !movimientoReducido()) puntos.current?.animate([0, -11, 9, -6, 4, 0].map(x => ({ transform: `translateX(${x}px)` })), { duration: 420, easing: 'ease-out' })
  }

  async function seguirConNombre(ev) {
    ev.preventDefault()
    if (!nombre.trim() || ocupado) return
    let lista = jugadores
    if (!lista) {
      setOcupado(true)
      try { lista = await api('/players'); setJugadores(lista) } catch { return fallo('No hay conexión. Prueba otra vez.') } finally { setOcupado(false) }
    }
    const esta = lista.some(j => mismo(j.name, nombre))
    if (!creando) return esta ? ir('pin') : fallo('No hay ninguna cuenta con ese nombre. Si la acabas de crear, falta que la aprueben.')
    if (esta) return fallo('Ese nombre ya está en uso')
    ir('cara')
  }

  async function entrar() {
    setOcupado(true); setError('')
    try {
      const datos = await api('/auth/login', { method: 'POST', body: { player_id: quien.id, pin } })
      recordarAqui(datos.player)
      login({ ...datos.player, token: datos.token })
    } catch (err) {
      setPin('')
      setOcupado(false)
      fallo(err.message || 'No hay conexión. Prueba otra vez.', { sacudir: true })
    }
  }

  async function crear() {
    if (pin !== pin2) { setPin2(''); return fallo('No coincide con el primero', { sacudir: true }) }
    setOcupado(true); setError('')
    try {
      const datos = new FormData()
      datos.append('name', nombre.trim())
      datos.append('pin', pin)
      datos.append('color', color)
      if (foto) datos.append('avatar_file', foto.blob, 'avatar.jpg')
      else datos.append('avatar_url', cara.guardar)
      const r = await fetch('/api/auth/register', { method: 'POST', body: datos })
      if (!r.ok) {
        const d = await r.json().catch(() => ({}))
        // El nombre lo tiene una cuenta sin aprobar, que no sale en la lista.
        if (r.status === 400) { ir('nombre'); setPin(''); setPin2('') }
        throw new Error(typeof d.detail === 'string' ? d.detail : 'No se ha podido crear la cuenta')
      }
      ir('hecha')
    } catch (err) {
      setError(err.message || 'No hay conexión. Prueba otra vez.')
    } finally {
      setOcupado(false)
    }
  }

  function volver() {
    if (paso === 'pin') { setConocido(null); if (conocido) setNombre('') }
    if (paso === 'pin' || paso === 'nuevo' || paso === 'cara') setPin('')
    setPin2('')
    ir(ATRAS[paso])
  }
  const cambiar = poner => v => { poner(v); setError('') }

  const aviso = <p className="entrada-aviso" role="alert">{error}</p>
  const contenido = {
    quien: () => (
      <form onSubmit={seguirConNombre} className="entrada-paso">
        <h1>Entra en Puchi</h1>
        <CampoNombre valor={nombre} onCambiar={cambiar(setNombre)} />
        <button className="entrada-seguir" data-pulsa="0.97" disabled={!nombre.trim() || ocupado}>Seguir</button>
        {aviso}
        <p className="entrada-pie">¿No tienes cuenta? <button type="button" onClick={() => ir('nombre')}>Crear una</button></p>
      </form>
    ),
    pin: () => (
      <div className="entrada-paso">
        <h1>Hola, {quien?.name}</h1>
        <Puntos cuantos={pin.length} refNodo={puntos} />
        {aviso}
        <Teclado valor={pin} onCambiar={cambiar(setPin)} onSeguir={entrar} ocupado={ocupado} textoSeguir={ocupado ? 'Entrando…' : 'Entrar'} />
      </div>
    ),
    nombre: () => (
      <form onSubmit={seguirConNombre} className="entrada-paso">
        <h1>¿Cómo te llamas?</h1>
        <CampoNombre valor={nombre} onCambiar={cambiar(setNombre)} />
        <button className="entrada-seguir" data-pulsa="0.97" disabled={!nombre.trim() || ocupado}>Seguir</button>
        {aviso}
        <p className="entrada-pie">Un admin tendrá que aprobar tu cuenta antes de que puedas entrar.</p>
      </form>
    ),
    cara: () => (
      <div className="entrada-paso">
        <h1>Elige tu cara</h1>
        <div className="mt-4"><ElegirCara {...{ color, setColor, cara, setCara, foto, setFoto }} onError={setError} /></div>
        {error && aviso}
        <button type="button" className="entrada-seguir entrada-seguir-pegado" data-pulsa="0.97" onClick={() => ir('nuevo')}>Seguir</button>
      </div>
    ),
    nuevo: () => (
      <div className="entrada-paso">
        <h1>Elige un PIN</h1>
        <Puntos cuantos={pin.length} refNodo={puntos} />
        <p className="entrada-aviso entrada-nota">De 4 a 8 números</p>
        <Teclado valor={pin} onCambiar={cambiar(setPin)} onSeguir={() => ir('otra')} textoSeguir="Seguir" />
      </div>
    ),
    otra: () => (
      <div className="entrada-paso">
        <h1>Repite el PIN</h1>
        <Puntos cuantos={pin2.length} refNodo={puntos} />
        {aviso}
        <Teclado valor={pin2} onCambiar={cambiar(setPin2)} onSeguir={crear} ocupado={ocupado} textoSeguir={ocupado ? 'Creando…' : 'Crear cuenta'} />
      </div>
    ),
    hecha: () => (
      <div className="entrada-paso">
        <h1>Cuenta creada, {nombre.trim()}</h1>
        <p className="mx-auto mt-4 max-w-[34ch] text-center text-[17px] leading-relaxed text-ink-dim">Ahora tiene que aprobarla un admin. Avísale: hasta entonces no podrás entrar.</p>
        <button type="button" className="entrada-seguir" data-pulsa="0.97" onClick={() => { setPin(''); setPin2(''); ir('quien') }}>Volver a la entrada</button>
      </div>
    ),
  }

  return (
    <div ref={caja} className="entrada" style={{ '--c': tinte }}>
      <div className="entrada-cartel">
        <Lomos />
        <div className="entrada-logo" data-con-cara={!!enBaldosa || undefined}>
          <Logo grande className="h-full w-full" />
          <span className="entrada-cara"><Cara jugador={enBaldosa} /></span>
        </div>
        {ATRAS[paso] && (
          <button type="button" onClick={volver} aria-label={paso === 'pin' && conocido ? `No soy ${conocido.name}` : 'Atrás'} data-pulsa="0.9" className="entrada-atras">
            <IconArrowLeft className="h-5 w-5" />{paso === 'pin' && conocido && <span>No soy yo</span>}
          </button>
        )}
      </div>
      <div className="entrada-papel">
        {/* La decoración de temporada, si la hay (src/eventos). */}
        <Adorno sitio="fondo" />
        <div ref={pantalla} className="entrada-pantalla">
          {ES_KOKITO && <p className="text-center text-sm text-ink-dim">Kokito · audiolibros</p>}
          {contenido[paso]()}
        </div>
      </div>
    </div>
  )
}

// Sin autocompletar: con «username» el iPhone pone encima del teclado la barra
// de contraseñas, que aquí no sirve de nada.
function CampoNombre({ valor, onCambiar }) {
  return (
    <label className="mandos-campo entrada-campo">
      <input
        value={valor}
        onChange={e => onCambiar(e.target.value)}
        placeholder="Tu nombre"
        aria-label="Tu nombre"
        maxLength={30}
        name="puchi-quien"
        autoComplete="off"
        autoCapitalize="words"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="next"
      />
    </label>
  )
}

// Se queda con la última cara mientras se encoge al irse.
function Cara({ jugador }) {
  const ultima = useRef(jugador)
  if (jugador) ultima.current = jugador
  return ultima.current && <Avatar jugador={ultima.current} size={76} className="!border-0" />
}

// La balda de detrás: lomos del mismo color que el fondo, más claros o más
// oscuros. [ancho, alto en %, luz]
const LOMOS = [[30, 62, 8], [22, 78, -10], [38, 54, 13], [26, 70, -5], [18, 84, 9], [34, 66, -12], [28, 74, 6], [44, 50, -7], [22, 80, 12], [30, 60, -11], [26, 72, 7], [36, 56, -6], [20, 82, 10], [32, 64, -9], [24, 76, 8], [40, 52, -12], [28, 68, 11], [20, 80, -6], [34, 58, 9], [26, 74, -10]]
function Lomos() {
  return (
    <div className="entrada-lomos" aria-hidden>
      {[...LOMOS, ...LOMOS].map(([ancho, alto, luz], i) => (
        <i key={i} style={{ width: ancho, height: `${alto}%`, background: `color-mix(in oklab, var(--c), ${luz > 0 ? '#fff' : '#000'} ${Math.abs(luz) * 1.5}%)` }} />
      ))}
    </div>
  )
}
