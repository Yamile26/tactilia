import { useRef, type KeyboardEvent, type PointerEvent } from "react";
import { KERNEL_MAX, KERNEL_MIN, KERNEL_PASO, ajustarValor, formatear, type Kernel } from "./kernel";

/** Píxeles de arrastre vertical por cada paso de 0,25 */
const PX_POR_PASO = 14;

const posicion = (i: number) => `fila ${Math.floor(i / 3) + 1}, columna ${(i % 3) + 1}`;

interface Props {
  kernel: Kernel;
  seleccion: number;
  alSeleccionar(i: number): void;
  alCambiar(i: number, valor: number): void;
}

/**
 * La cuadrícula 3×3 editable.
 * - Dedo o ratón: tocar una celda la elige; arrastrar hacia arriba sube su
 *   valor y hacia abajo lo baja (de 0,25 en 0,25, entre −2 y 2).
 * - Teclado: cada celda es un control deslizante (flechas, Re Pág/Av Pág, Inicio/Fin).
 * - Alternativa sin arrastre: botones − y + de 44 px sobre la celda elegida.
 */
export function CuadriculaKernel({ kernel, seleccion, alSeleccionar, alCambiar }: Props) {
  const arrastre = useRef<{ id: number; i: number; y0: number; v0: number } | null>(null);

  const bajar = (e: PointerEvent<HTMLDivElement>, i: number) => {
    alSeleccionar(i);
    e.currentTarget.setPointerCapture(e.pointerId);
    arrastre.current = { id: e.pointerId, i, y0: e.clientY, v0: kernel[i] };
  };
  const mover = (e: PointerEvent<HTMLDivElement>) => {
    const a = arrastre.current;
    if (!a || a.id !== e.pointerId) return;
    const pasos = Math.round((a.y0 - e.clientY) / PX_POR_PASO);
    const v = ajustarValor(a.v0 + pasos * KERNEL_PASO);
    if (v !== kernel[a.i]) alCambiar(a.i, v);
  };
  const soltar = () => (arrastre.current = null);

  const teclas = (e: KeyboardEvent<HTMLDivElement>, i: number) => {
    const v = kernel[i];
    const nuevo: Record<string, number> = {
      ArrowUp: v + KERNEL_PASO,
      ArrowRight: v + KERNEL_PASO,
      ArrowDown: v - KERNEL_PASO,
      ArrowLeft: v - KERNEL_PASO,
      PageUp: v + 1,
      PageDown: v - 1,
      Home: KERNEL_MIN,
      End: KERNEL_MAX,
    };
    if (!(e.key in nuevo)) return;
    e.preventDefault();
    const ajustado = ajustarValor(nuevo[e.key]);
    if (ajustado !== v) alCambiar(i, ajustado);
  };

  const v = kernel[seleccion];
  return (
    <div className="kernel" data-mision="cuadricula">
      <div className="kernel__rejilla" role="group" aria-label="Números del filtro, de −2 a 2">
        {kernel.map((valor, i) => (
          <div
            key={i}
            className="kernel__celda"
            role="slider"
            tabIndex={0}
            aria-label={`Número de la ${posicion(i)}`}
            aria-valuemin={KERNEL_MIN}
            aria-valuemax={KERNEL_MAX}
            aria-valuenow={valor}
            aria-valuetext={formatear(valor)}
            aria-orientation="vertical"
            data-seleccionada={i === seleccion || undefined}
            data-signo={valor > 0 ? "positivo" : valor < 0 ? "negativo" : "cero"}
            onFocus={() => alSeleccionar(i)}
            onPointerDown={(e) => bajar(e, i)}
            onPointerMove={mover}
            onPointerUp={soltar}
            onPointerCancel={soltar}
            onKeyDown={(e) => teclas(e, i)}
          >
            <span className="kernel__valor">{formatear(valor)}</span>
            <span
              className="kernel__barra"
              aria-hidden="true"
              style={valor >= 0 ? { left: "50%", width: `${(valor / KERNEL_MAX) * 40}%` } : { right: "50%", width: `${(-valor / KERNEL_MAX) * 40}%` }}
            />
          </div>
        ))}
      </div>

      <div className="kernel__acciones">
        <button
          className="boton boton--secundario boton--icono kernel__paso"
          type="button"
          aria-label={`Restar 0,25 al número de la ${posicion(seleccion)}`}
          aria-disabled={v <= KERNEL_MIN}
          onClick={() => v > KERNEL_MIN && alCambiar(seleccion, ajustarValor(v - KERNEL_PASO))}
        >
          −
        </button>
        <p className="kernel__elegida mono">
          {posicion(seleccion)}: <strong>{formatear(v)}</strong>
        </p>
        <button
          className="boton boton--secundario boton--icono kernel__paso"
          type="button"
          aria-label={`Sumar 0,25 al número de la ${posicion(seleccion)}`}
          aria-disabled={v >= KERNEL_MAX}
          onClick={() => v < KERNEL_MAX && alCambiar(seleccion, ajustarValor(v + KERNEL_PASO))}
        >
          +
        </button>
      </div>
    </div>
  );
}
