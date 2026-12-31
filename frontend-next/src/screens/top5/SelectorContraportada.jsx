import { useRef, useState } from 'react'
import { api } from '../../platform/api'
import { subirPortada } from '../luniteca/shelf'
import HojaInferior from '../luniteca/HojaInferior'
import RecortarFoto from '../luniteca/RecortarFoto'
import CamaraGuiada, { pedirSensores, proporcionEsperada } from '../luniteca/CamaraGuiada'
import { AccionesFoto, Actual } from '../luniteca/FotoLibro'
import BotonPeligro from '../../ui/BotonPeligro'
import { usarMisContraportadas } from './datos'

// La foto de la contraportada de un libro, que es lo que se ve al darle la vuelta
// en la vitrina del top 5. Se guarda en la cuenta y vale para todo el que tenga
// el libro (ver usarContraportadas).
//
// El archivo se sube por donde las portadas, que es lo que hay en el servidor;
// por eso SelectorPortada descarta las que son contraportadas. Y si el libro no
// tiene portada no se deja: el servidor pondría esta en su lugar.
export default function SelectorContraportada({ abierta, libro, onCerrar }) {
  const [mias, guardar] = usarMisContraportadas()
  const [pendiente, setPendiente] = useState(null)
  const [conCamara, setConCamara] = useState(false)
  const [subiendo, setSubiendo] = useState(false)
  const [error, setError] = useState(null)
  const archivo = useRef(null), camaraSistema = useRef(null)
  const url = mias[libro.id]

  const alElegirArchivo = ev => {
    const file = ev.target.files?.[0]
    ev.target.value = ''
    if (file) setPendiente({ file, deCamara: false })
  }

  async function alConfirmar(blob) {
    setPendiente(null)
    setSubiendo(true)
    setError(null)
    try {
      const { default_url: portada } = await api(`/books/${libro.id}/covers`)
      if (!portada) { setError('Ponle antes una portada al libro.'); return }
      const nueva = await subirPortada(libro.id, blob)
      await guardar({ ...mias, [libro.id]: nueva })
      onCerrar()
    } catch {
      setError('No se ha podido subir la foto.')
    } finally {
      setSubiendo(false)
    }
  }

  function quitar() {
    const { [libro.id]: _, ...resto } = mias
    guardar(resto)
  }

  return (
    <>
      <HojaInferior abierta={abierta && !pendiente && !conCamara} titulo="Contraportada" onCerrar={onCerrar}>
        <Actual
          muestra={url
            ? <img src={url} alt="" className="w-16 rounded-tapa" />
            : <span className="block w-16 rounded-tapa border border-dashed border-ink-mute/50" style={{ aspectRatio: 2 / 3 }} />}
          donde="por detrás"
          origen={url ? 'Tu foto' : 'Se compone sola'}
          nota={url ? 'La verá quien le dé la vuelta al libro en una vitrina.' : 'Con la sinopsis y los datos del libro. Si lo tienes en papel, puedes ponerle la suya.'}
        />
        <AccionesFoto tipo="contraportada" onCamara={() => { pedirSensores(); setConCamara(true) }} onGaleria={() => archivo.current?.click()} desactivado={subiendo} />
        {subiendo && <p className="mt-3 text-sm text-ink-mute">Subiendo…</p>}
        {error && <p className="mt-3 text-sm text-danger">{error}</p>}
        {url && !subiendo && <div className="mt-5"><BotonPeligro etiqueta="Quitar la foto" pregunta="¿Quitar la foto?" onConfirmar={quitar} /></div>}
      </HojaInferior>

      <input ref={archivo} type="file" accept="image/*" onChange={alElegirArchivo} className="hidden" />
      <input ref={camaraSistema} type="file" accept="image/*" capture="environment" onChange={alElegirArchivo} className="hidden" />
      <CamaraGuiada
        abierta={conCamara}
        tipo="portada"
        nombre="contraportada"
        libro={libro}
        onCerrar={() => setConCamara(false)}
        onFoto={file => { setConCamara(false); setPendiente({ file, deCamara: true }) }}
        onGaleria={() => { setConCamara(false); archivo.current?.click() }}
        onCamaraSistema={() => { setConCamara(false); camaraSistema.current?.click() }}
      />
      {pendiente && (
        <RecortarFoto
          file={pendiente.file}
          titulo="Encuadra la contraportada"
          instrucciones="Ajusta las esquinas a la contraportada · pellizca o usa la rueda para acercar"
          proporcionInicial={pendiente.deCamara ? proporcionEsperada('portada', libro) : 2 / 3}
          salidaMax={1100}
          onCancelar={() => setPendiente(null)}
          onConfirmar={alConfirmar}
        />
      )}
    </>
  )
}
