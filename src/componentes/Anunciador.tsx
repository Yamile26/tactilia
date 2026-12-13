import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";

const Contexto = createContext<(texto: string) => void>(() => {});

/** Región viva única para anuncios al lector de pantalla */
export function ProveedorAnuncios({ children }: { children: ReactNode }) {
  const [texto, setTexto] = useState("");
  const cuadro = useRef(0);
  const anunciar = useCallback((nuevo: string) => {
    setTexto("");
    cancelAnimationFrame(cuadro.current);
    // El cambio en otro cuadro hace que el lector lo anuncie aunque se repita
    cuadro.current = requestAnimationFrame(() => setTexto(nuevo));
  }, []);
  return (
    <Contexto.Provider value={anunciar}>
      {children}
      <p className="solo-lector" aria-live="polite">
        {texto}
      </p>
    </Contexto.Provider>
  );
}

export const useAnunciar = () => useContext(Contexto);
