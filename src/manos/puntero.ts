/* El «puntero»: lo que los módulos reciben, venga de la mano o del dedo.
 *
 * x e y están normalizados (0 a 1) sobre la escena que se ve, ya en espejo
 * como un selfie cuando la cámara es la frontal: mover la mano a la derecha
 * mueve el cursor a la derecha. «activo» es el pellizco (mano) o el dedo
 * apoyado (pantalla táctil). Así cada módulo funciona igual con manos o sin
 * cámara.
 */
import type { Gesto, Punto3 } from "./gestos";

export type FuentePuntero = "mano" | "tactil";

export interface Puntero {
  /** Estable mientras dura la mano o el toque («mano-3», «tactil-1») */
  id: string;
  x: number;
  y: number;
  activo: boolean;
  fuente: FuentePuntero;
  /** Solo para las manos: pellizco, palma abierta, puño o ninguno */
  gesto?: Gesto;
  /** Solo para las manos: los 21 puntos en coordenadas de la escena, para dibujarla */
  puntos?: Punto3[];
}

/** Los punteros se publican por cuadro, sin pasar por el estado de React (irían a 30 por segundo) */
export type OyentePunteros = (punteros: readonly Puntero[]) => void;
