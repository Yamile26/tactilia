// TáctilIA · modo de movimiento, una sola fuente para CSS, fondo y textos.
//
// Por defecto sigue prefers-reduced-motion. Para pruebas, la dirección lo
// fuerza: ?motion=on (movimiento completo) o ?motion=reduced (reducido).
// El modo queda en <html data-movimiento="completo|reducido">; el CSS usa ese
// atributo en lugar de la media query, así el forzado también lo respeta.
// (El <head> de la página fija el atributo antes de pintar con el mismo
// criterio; este módulo lo mantiene al día si cambia la preferencia.)

const consulta = matchMedia("(prefers-reduced-motion: reduce)");
const forzado = new URLSearchParams(location.search).get("motion");
const oyentes = new Set<(reducido: boolean) => void>();

/** "on" o "reduced" si la dirección lo fuerza; si no, null */
export const movimientoForzado: "on" | "reduced" | null =
  forzado === "on" || forzado === "reduced" ? forzado : null;

export function movimientoReducido(): boolean {
  if (movimientoForzado) return movimientoForzado === "reduced";
  return consulta.matches;
}

function aplicar() {
  document.documentElement.dataset.movimiento = movimientoReducido() ? "reducido" : "completo";
}

/** Llama a fn(reducido) cuando cambia la preferencia del sistema (no si está forzada) */
export function alCambiarMovimiento(fn: (reducido: boolean) => void): () => void {
  oyentes.add(fn);
  return () => {
    oyentes.delete(fn);
  };
}

consulta.addEventListener("change", () => {
  if (movimientoForzado) return;
  aplicar();
  for (const fn of oyentes) fn(movimientoReducido());
});

aplicar();
