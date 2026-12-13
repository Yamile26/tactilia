/* TáctilIA · consentimiento de métricas.
 *
 * Analytics está apagado por defecto: solo se activa si la persona pulsa
 * «Aceptar». La decisión se guarda en localStorage y se puede cambiar desde
 * el pie de página. Sin almacenamiento (modo privado), vale para esta visita.
 */
import { useSyncExternalStore } from "react";

export type DecisionMetricas = "aceptadas" | "rechazadas" | null;

const CLAVE = "tactilia-metricas";
const oyentes = new Set<() => void>();

function leer(): DecisionMetricas {
  try {
    const v = localStorage.getItem(CLAVE);
    return v === "aceptadas" || v === "rechazadas" ? v : null;
  } catch {
    return null;
  }
}

let decision: DecisionMetricas = leer();

export function decisionMetricas(): DecisionMetricas {
  return decision;
}

export function metricasAceptadas(): boolean {
  return decision === "aceptadas";
}

export function decidirMetricas(nueva: "aceptadas" | "rechazadas"): void {
  decision = nueva;
  try {
    localStorage.setItem(CLAVE, nueva);
  } catch {
    /* sin almacenamiento: la decisión vale solo para esta visita */
  }
  for (const fn of oyentes) fn();
}

export function alCambiarConsentimiento(fn: () => void): () => void {
  oyentes.add(fn);
  return () => {
    oyentes.delete(fn);
  };
}

export function useDecisionMetricas(): DecisionMetricas {
  return useSyncExternalStore(alCambiarConsentimiento, decisionMetricas, () => null);
}
