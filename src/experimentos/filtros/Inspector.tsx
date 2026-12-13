import { formatear, type DetallePixel } from "./kernel";

/**
 * «Tocar un píxel»: el vecindario 3×3 del punto elegido, cada vecino por su
 * número del filtro y la suma, que es el nuevo valor del píxel.
 */
export function Inspector({ detalle, kernel }: { detalle: DetallePixel; kernel: readonly number[] }) {
  const { suma, visible } = detalle;
  const nota = suma < 0 ? " (menos de 0 se ve negro)" : suma > 255 ? " (más de 255 se ve blanco)" : "";
  return (
    <div className="inspector">
      <p className="inspector__posicion mono">
        Píxel x {detalle.x}, y {detalle.y}
      </p>
      <ol className="inspector__rejilla" role="list" aria-label="Cada vecino por su número del filtro">
        {detalle.vecinos.map((g, i) => (
          <li key={i} className="inspector__celda" data-centro={i === 4 || undefined}>
            <span className="inspector__muestra" style={{ background: `rgb(${g},${g},${g})` }} aria-hidden="true" />
            <span className="mono">
              {g} × {formatear(kernel[i])}
            </span>
            <span className="mono inspector__producto">= {formatear(detalle.productos[i])}</span>
          </li>
        ))}
      </ol>
      <p className="inspector__total mono">
        Suma: <strong>{formatear(Math.round(suma * 100) / 100)}</strong> → se ve <strong>{visible}</strong>
        {nota}
      </p>
    </div>
  );
}
