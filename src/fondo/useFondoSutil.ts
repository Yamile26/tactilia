import { useEffect } from "react";
import { useFondo } from "./contexto";

/** Pantallas con cámara: mientras la pantalla está montada, el fondo baja a un 18 % */
export function useFondoSutil(activo = true) {
  const { control } = useFondo();
  useEffect(() => {
    if (!control || !activo) return;
    control.setIntensidad(0.18);
    return () => control.setIntensidad(1);
  }, [control, activo]);
}
