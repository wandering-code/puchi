import { createContext, useContext } from 'react'

// ¿Es esta la sección en la que se está, o la que se está yendo? (ver Shell)
export const Presente = createContext(true)
export const usarPresente = () => useContext(Presente)
