/* TáctilIA · modo tester: marca este navegador como de pruebas para
 * separar sus eventos de las métricas reales.
 *
 *   ?tester=1  lo activa y lo recuerda (localStorage)
 *   ?tester=0  lo desactiva y lo olvida
 *
 * Con el modo activo, Analytics recibe la propiedad de usuario tester="1" y
 * cada evento lleva traffic_type="internal" (lo excluye el filtro de tráfico
 * interno de GA4). Cómo filtrarlo: docs/analytics.md.
 */
const CLAVE = "tactilia-tester";

function calcular(): boolean {
  const param = new URLSearchParams(location.search).get("tester");
  try {
    if (param === "1") localStorage.setItem(CLAVE, "1");
    if (param === "0") localStorage.removeItem(CLAVE);
    return localStorage.getItem(CLAVE) === "1";
  } catch {
    // Sin almacenamiento: vale solo mientras el parámetro esté en la dirección
    return param === "1";
  }
}

const tester = calcular();

export function esTester(): boolean {
  return tester;
}

if (import.meta.env.DEV && tester) console.info("[tester] Modo tester activo: tus eventos van marcados como internos.");
