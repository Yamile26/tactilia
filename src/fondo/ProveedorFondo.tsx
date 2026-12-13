import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { FondoContexto } from "./contexto";
import type { ControlFondo } from "./motor";

const CLAVE_PAUSA = "tactilia-fondo-pausado";

function leerPausa(): boolean {
  try {
    return localStorage.getItem(CLAVE_PAUSA) === "1";
  } catch {
    return false;
  }
}

/** Comparte el fondo con toda la app y recuerda la pausa entre visitas (WCAG 2.2.2) */
export function ProveedorFondo({ children }: { children: ReactNode }) {
  const [control, registrar] = useState<ControlFondo | null>(null);
  const [pausado, setPausadoEstado] = useState(leerPausa);

  useEffect(() => {
    control?.setPausa(pausado);
  }, [control, pausado]);

  const setPausado = useCallback((si: boolean) => {
    setPausadoEstado(si);
    try {
      localStorage.setItem(CLAVE_PAUSA, si ? "1" : "0");
    } catch {
      /* modo privado sin almacenamiento: la pausa vale solo para esta visita */
    }
  }, []);

  const valor = useMemo(() => ({ control, registrar, pausado, setPausado }), [control, pausado, setPausado]);
  return <FondoContexto.Provider value={valor}>{children}</FondoContexto.Provider>;
}
