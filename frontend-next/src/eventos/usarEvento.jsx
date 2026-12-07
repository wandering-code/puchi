import { useEffect, useSyncExternalStore } from 'react'
import { usarPreferencia } from '../platform/preferencias'
import { esAdmin, useAuth } from '../platform/auth'
import { aplicarEvento, decoracionGuardada, eventoActual, eventoPropioGuardado, ponerEventoPropio, suscribirEvento } from '.'

// { evento, motivo } de ahora (ver eventoActual en index.js). Cambia si el
// admin pone o quita uno, para todos o para él, con la app abierta.
export function usarEventoDeTemporada() {
  return useSyncExternalStore(suscribirEvento, eventoActual)
}

// La decoración de un evento, encendida o apagada. Va con la cuenta, una
// clave por evento (`decoracion_halloween`, `decoracion_navidad`…): apagar
// Halloween un año no apaga la Navidad. Por defecto, encendida.
export function usarDecoracion(evento) {
  const [valor, poner] = usarPreferencia(
    evento ? `decoracion_${evento.id}` : 'decoracion_ninguno',
    evento ? decoracionGuardada(evento) : false,
  )
  return [!!evento && valor !== false, poner]
}

// El evento que se está viendo ahora mismo, o null: sin evento puesto, o con
// su decoración apagada. Es lo que preguntan los adornos.
export function usarEvento() {
  const { evento } = usarEventoDeTemporada()
  const [puesta] = usarDecoracion(evento)
  return puesta ? evento : null
}

// El evento que el admin ve solo para él (Administración). Va con su cuenta,
// para que lo vea igual en el móvil y en el ordenador; null es "lo que diga
// lo general". Solo cuenta para el admin: si después entra otra persona en
// el mismo navegador, no hereda lo que él estuviera mirando.
export function usarEventoPropio() {
  const { player } = useAuth()
  const [valor, poner] = usarPreferencia('evento_propio', eventoPropioGuardado())
  return [player && !esAdmin(player) ? null : valor, poner]
}

// Lo llama App, una vez, como usarTema: en cuanto llega la cuenta, el
// documento tiene que reflejar lo que ella diga.
export function usarEventoEnDocumento() {
  const [propio] = usarEventoPropio()
  useEffect(() => { ponerEventoPropio(propio) }, [propio])
  const { evento } = usarEventoDeTemporada()
  const [puesta] = usarDecoracion(evento)
  useEffect(() => { aplicarEvento(evento, puesta) }, [evento, puesta])
}
