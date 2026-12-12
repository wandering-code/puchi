import { createContext, useContext, useState, useEffect, useMemo } from 'react'
import { api } from './api'
import { olvidarTodo } from './memoria'

// Portado de frontend/src/utils/auth.jsx sin cambios de comportamiento.
// Comparte a propósito la clave de localStorage y la cookie de sesión con la
// Puchi anterior (ahora en /v1): las dos viven en el mismo origen, así que si
// ya has entrado en una no tienes que volver a entrar en la otra. El precio
// es que cerrar sesión en una la cierra en la otra — asumido mientras
// convivan las dos versiones.
const AuthContext = createContext(null)

// Solo en desarrollo: entrar sin pasar por el login, con la cuenta que diga
// .env.local (fuera del repo): VITE_AUTOLOGIN=nombre:pin. Sin esa línea no hace
// nada, y en el build desaparece entero.
async function entrarSolo() {
  if (!import.meta.env.DEV || !import.meta.env.VITE_AUTOLOGIN) return null
  const [nombre, pin] = import.meta.env.VITE_AUTOLOGIN.split(':')
  try {
    const cuenta = (await api('/players')).find(p => p.name.toLowerCase() === nombre.toLowerCase())
    const data = await api('/auth/login', { method: 'POST', body: { player_id: cuenta.id, pin } })
    return { ...data.player, token: data.token }
  } catch (e) {
    console.warn('El login automático ha fallado:', e)
    return null
  }
}

export function AuthProvider({ children }) {
  const [player, setPlayer] = useState(() => {
    const saved = localStorage.getItem('luni_player')
    return saved ? JSON.parse(saved) : null
  })
  // Con una sesión guardada se arranca YA con ella, sin esperar a /auth/me:
  // esa espera era un splash de ~480ms (medido con red lenta) en cada
  // apertura. La sesión se comprueba por detrás (abajo). El precio, asumido:
  // si la sesión ya no vale (la han cerrado desde fuera, algo raro), se ve la
  // app un momento antes de caer al login.

  function login(playerData) {
    localStorage.setItem('luni_player', JSON.stringify(playerData))
    setPlayer(playerData)
  }

  function logout() {
    localStorage.removeItem('luni_player')
    // Lo que recordaban las pantallas era de esta cuenta (platform/memoria).
    olvidarTodo()
    setPlayer(null)
  }

  // El jugador guardado en localStorage se queda congelado con los campos que
  // existieran el día que se guardó, y no se entera de que el admin le haya
  // aprobado o cambiado permisos. Al arrancar se revalida contra /auth/me (la
  // cookie sigue valiendo aunque el objeto guardado esté viejo) conservando el
  // token, que /auth/me no devuelve.
  useEffect(() => {
    if (!player) { entrarSolo().then(p => p && login(p)); return }
    // Solo se cierra la sesión si el servidor dice que ya no vale. Sin red
    // (escuchando un audiolibro descargado en el metro, #71) se sigue con la
    // cuenta guardada: antes, abrir la app sin conexión te echaba.
    fetch('/api/auth/me', { credentials: 'include' })
      .then(r => {
        if (r.ok) return r.json()
        throw Object.assign(new Error('sesión'), { fuera: [401, 403, 404].includes(r.status) })
      })
      .then(fresh => login({ ...fresh, token: player.token }))
      .catch(async e => {
        if (!e?.fuera) return
        const p = await entrarSolo()
        if (p) login(p); else logout()
      })
    // Solo al montar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <AuthContext.Provider value={{ player, login, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  return useContext(AuthContext)
}

// Para la app que se está yendo tras cerrar la sesión: durante su animación
// de salida sigue montada y se repinta, y sus pantallas dan por hecho que hay
// jugador (player.id). Con esto siguen viendo el último que hubo hasta que
// desaparecen. Pasó de verdad: con la sesión caducada en el servidor, la
// Luniteca se quedaba en blanco en vez de caer al login.
export function SesionAlSalir({ player, children }) {
  const ctx = useContext(AuthContext)
  const valor = useMemo(() => ({ ...ctx, player: ctx.player || player }), [ctx, player])
  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>
}

// Quién es el admin, en un solo sitio. El backend lo decide igual —por el
// nombre, no por un campo (`require_admin`, `current.name.lower() == "wander"`)—
// así que aquí se calca esa regla en vez de inventar otra que se
// desincronizaría. Lo de la pantalla es solo para no enseñar botones que van a
// devolver 403: quien manda sigue siendo el servidor.
export function esAdmin(player) {
  return player?.name?.toLowerCase() === 'wander'
}
