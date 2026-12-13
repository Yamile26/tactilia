import { createContext, useContext } from "react";
import type { ControlFondo } from "./motor";

export interface ContextoFondo {
  /** Control del motor; null hasta que <FondoAnimado /> monta su lienzo */
  control: ControlFondo | null;
  registrar(control: ControlFondo | null): void;
  pausado: boolean;
  setPausado(si: boolean): void;
}

export const FondoContexto = createContext<ContextoFondo | null>(null);

export function useFondo(): ContextoFondo {
  const ctx = useContext(FondoContexto);
  if (!ctx) throw new Error("useFondo() necesita estar dentro de <ProveedorFondo>");
  return ctx;
}
