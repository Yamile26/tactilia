/* Pasos que comparten varias misiones (sin React: se prueban con node --test). */
import type { EstadoCamara } from "../camara/useCamara";
import type { PasoMision } from "./motor";

/** Lo mínimo que una misión necesita saber para su primer paso: con qué se juega */
export interface EstadoFuente {
  /** Lo que se eligió en la pantalla de permiso; «ninguna» mientras se ve */
  fuente: string;
  camara: EstadoCamara;
}

/**
 * Primer paso: elegir la cámara o la alternativa sin cámara. Sin cámara
 * (denegada, ocupada…), el paso cambia a la alternativa y la resalta.
 */
export function pasoFuente<E extends EstadoFuente>(idea: string, texto: string, pista: string, sinCamara: string): PasoMision<E> {
  return {
    id: "fuente",
    idea,
    texto,
    objetivo: '[data-mision="activar-camara"]',
    demo: "tocar",
    pistas: ["Busca el botón azul que dice «Activar cámara».", pista],
    hecho: (a) => a.fuente !== "ninguna",
    segun: (a) => (a.camara === "error" ? { texto: sinCamara, objetivo: '[data-mision="sin-camara"]', pistas: [] } : null),
  };
}
