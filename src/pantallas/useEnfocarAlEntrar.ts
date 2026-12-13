import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";

/**
 * Al cambiar de pantalla, lleva el foco a su título para que el lector de
 * pantalla anuncie dónde está. En la carga inicial no lo mueve: el router
 * marca la primera entrada del historial con key "default" (a prueba del
 * doble efecto de StrictMode).
 */
export function useEnfocarAlEntrar<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const { key } = useLocation();
  useEffect(() => {
    if (key === "default") return;
    ref.current?.focus();
  }, [key]);
  return ref;
}
