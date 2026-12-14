/* Del cuadro de la cámara a la escena que se ve en pantalla. Función pura,
 * con pruebas (tests/unit/manos.test.ts).
 *
 * El video se muestra con object-fit: cover, ampliado ZOOM veces desde el
 * centro y, con la cámara frontal, en espejo (como un selfie). Un punto de la
 * mano (normalizado al cuadro) debe caer donde se ve en la escena: así el
 * cursor queda justo sobre la punta del dedo.
 *
 * La ampliación hace que la escena muestre solo el centro del cuadro: para
 * llegar a los bordes de la escena no hace falta sacar la mano de la cámara
 * (allí el detector la pierde).
 */

export interface Tamano {
  ancho: number;
  alto: number;
}

/** Cuánto se amplía el video desde el centro (1,25: se ve el 80 % central) */
export const ZOOM_ESCENA = 1.25;

export interface OpcionesEscena {
  espejo: boolean;
  zoom?: number;
}

/** Punto normalizado del cuadro de video → punto normalizado de la escena (puede caer fuera de 0–1) */
export function videoAEscena(p: { x: number; y: number }, video: Tamano, escena: Tamano, { espejo, zoom = ZOOM_ESCENA }: OpcionesEscena) {
  const escala = Math.max(escena.ancho / video.ancho, escena.alto / video.alto) * zoom;
  const anchoVisto = video.ancho * escala;
  const altoVisto = video.alto * escala;
  let x = ((escena.ancho - anchoVisto) / 2 + p.x * anchoVisto) / escena.ancho;
  const y = ((escena.alto - altoVisto) / 2 + p.y * altoVisto) / escena.alto;
  if (espejo) x = 1 - x;
  return { x, y };
}

export const limitar = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));
