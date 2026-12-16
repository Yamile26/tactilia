/* Contadores de acciones para la misión guiada: el módulo llama a contar("x")
 * cuando la persona hace algo y la guía compara con lo que había al empezar. */
import { useCallback, useState } from "react";

export function useCuentas<K extends string>(claves: readonly K[]): [Record<K, number>, (k: K) => void] {
  const [cuentas, setCuentas] = useState(() => Object.fromEntries(claves.map((k) => [k, 0])) as Record<K, number>);
  const contar = useCallback((k: K) => setCuentas((c) => ({ ...c, [k]: c[k] + 1 })), []);
  return [cuentas, contar];
}
