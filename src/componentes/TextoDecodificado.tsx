import { useLayoutEffect, useRef, type ComponentProps } from "react";
import { animarDecodificado, type OpcionesDecodificar } from "../lib/decodificar";
import { useMovimientoReducido } from "../lib/useMovimientoReducido";

type Props = Omit<ComponentProps<"span">, "children"> &
  OpcionesDecodificar & {
    children: string;
  };

/**
 * Texto que aparece «decodificándose» (adaptado de ericts-text-decode).
 * Solo para títulos cortos: logo y nombres de módulo, nunca párrafos.
 *
 * - El texto real está en .solo-lector: el lector de pantalla lee solo eso.
 * - Una copia invisible fija el tamaño y la capa animada va encima en la misma
 *   celda: el efecto no cambia ni el ancho ni el alto.
 * - La capa la escribe solo el efecto (React no pone texto en ella), así React
 *   nunca pelea con las mutaciones; useLayoutEffect la llena antes de pintar.
 * - Con movimiento reducido el texto aparece directo.
 */
export function TextoDecodificado({ children, duracion, caracteres, retraso, className, ...props }: Props) {
  const capa = useRef<HTMLSpanElement>(null);
  const reducido = useMovimientoReducido();

  useLayoutEffect(() => {
    if (!capa.current) return;
    return animarDecodificado(capa.current, children, { duracion, caracteres, retraso });
  }, [children, duracion, caracteres, retraso, reducido]);

  return (
    <span {...props} className={className ? `decodificar ${className}` : "decodificar"}>
      <span className="solo-lector">{children}</span>
      <span className="decodificar__medida" aria-hidden="true">
        {children}
      </span>
      <span className="decodificar__capa" aria-hidden="true" ref={capa} />
    </span>
  );
}
