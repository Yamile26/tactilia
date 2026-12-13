import { useSyncExternalStore } from "react";
import { alCambiarMovimiento, movimientoReducido } from "./movimiento";

/** true si el movimiento está reducido (preferencia del sistema o ?motion=reduced) */
export function useMovimientoReducido(): boolean {
  return useSyncExternalStore(alCambiarMovimiento, movimientoReducido, () => false);
}
