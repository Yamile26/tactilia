/* TáctilIA · de dónde llegó la visita.
 *
 * Si la app se abre con ?utm_source=… (p. ej. desde «Compartir TáctilIA»),
 * registra app_open(source). Como todo evento, solo con consentimiento: si
 * la persona acepta las métricas más tarde en esta misma visita, se envía
 * entonces (una vez). utm_source se queda en la URL (GA4 lo toma como fuente
 * de tráfico), así que se recuerda en sessionStorage para no contar de nuevo
 * cada recarga. */
import { track } from "./analytics";
import { alCambiarConsentimiento, metricasAceptadas } from "./consentimiento";
import { fuenteDeLaUrl } from "./utm";

export function registrarOrigen(): void {
  const source = fuenteDeLaUrl(location.search);
  if (!source || yaContado()) return;
  const contar = () => {
    track("app_open", { source });
    try {
      sessionStorage.setItem(CLAVE, "1");
    } catch {
      /* sin sessionStorage: se cuenta en cada recarga */
    }
  };
  if (metricasAceptadas()) return contar();
  const quitar = alCambiarConsentimiento(() => {
    if (!metricasAceptadas()) return;
    quitar();
    contar();
  });
}

const CLAVE = "tactilia-origen-contado";
function yaContado(): boolean {
  try {
    return sessionStorage.getItem(CLAVE) === "1";
  } catch {
    return false;
  }
}
