/* El dedo (o el ratón) como puntero, con la misma forma que la mano: x e y
 * normalizados sobre el elemento y «activo» mientras está apoyado. Varios
 * dedos dan varios punteros (con dos dedos se mueve la recta entera).
 *
 * El elemento debe llevar `touch-action: none` para que el navegador no
 * desplace la página mientras se arrastra encima.
 */
import { useEffect, useRef, type RefObject } from "react";
import { limitar } from "./geometria";
import type { OyentePunteros, Puntero } from "./puntero";

export function useTactil(elemento: RefObject<HTMLElement | null>, alPunteros: OyentePunteros) {
  const oyente = useRef(alPunteros);
  oyente.current = alPunteros;

  useEffect(() => {
    const el = elemento.current;
    if (!el) return;
    const punteros = new Map<number, Puntero>();
    const publicar = () => oyente.current([...punteros.values()]);
    const leer = (e: PointerEvent, activo: boolean): Puntero => {
      const r = el.getBoundingClientRect();
      return {
        id: `tactil-${e.pointerId}`,
        x: limitar((e.clientX - r.left) / r.width),
        y: limitar((e.clientY - r.top) / r.height),
        activo,
        fuente: "tactil",
      };
    };

    const abajo = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      try {
        el.setPointerCapture(e.pointerId); // seguir el arrastre aunque salga del gráfico
      } catch {
        /* puntero sintético o ya soltado: sin captura, igual funciona */
      }
      punteros.set(e.pointerId, leer(e, true));
      publicar();
    };
    const mover = (e: PointerEvent) => {
      const antes = punteros.get(e.pointerId);
      // El ratón sin pulsar también se ve (cursor), los dedos solo apoyados
      if (!antes && e.pointerType !== "mouse") return;
      punteros.set(e.pointerId, leer(e, antes?.activo ?? false));
      publicar();
    };
    const arriba = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.type === "pointerup") punteros.set(e.pointerId, leer(e, false));
      else punteros.delete(e.pointerId);
      publicar();
    };
    const fuera = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const p = punteros.get(e.pointerId);
      if (p?.activo) return; // arrastrando con captura: sigue
      punteros.delete(e.pointerId);
      publicar();
    };

    el.addEventListener("pointerdown", abajo);
    el.addEventListener("pointermove", mover);
    el.addEventListener("pointerup", arriba);
    el.addEventListener("pointercancel", arriba);
    el.addEventListener("pointerleave", fuera);
    return () => {
      el.removeEventListener("pointerdown", abajo);
      el.removeEventListener("pointermove", mover);
      el.removeEventListener("pointerup", arriba);
      el.removeEventListener("pointercancel", arriba);
      el.removeEventListener("pointerleave", fuera);
      oyente.current([]);
    };
  }, [elemento]);
}
