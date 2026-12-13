/** El valor de utm_source, limpio (letras, números, _ y -, hasta 40); null si no hay o no es válido */
export function fuenteDeLaUrl(busqueda: string): string | null {
  const v = new URLSearchParams(busqueda).get("utm_source")?.trim().toLowerCase();
  return v && /^[a-z0-9_-]{1,40}$/.test(v) ? v : null;
}
