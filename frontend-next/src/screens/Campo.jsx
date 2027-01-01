import { useState } from 'react'
import { motion } from 'motion/react'

// Un campo con etiqueta flotante: sube al enfocarlo o al haber algo escrito.
export default function Campo({ etiqueta, valor, onCambiar, mal = false, ...resto }) {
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
