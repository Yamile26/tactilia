/* localStorage con red: en modo privado o con el almacenamiento bloqueado,
 * leer da null y guardar no hace nada (la app sigue, sin recordar). */

export function leerLocal(clave: string): string | null {
  try {
    return localStorage.getItem(clave);
  } catch {
    return null;
  }
}

export function guardarLocal(clave: string, valor: string): void {
  try {
    localStorage.setItem(clave, valor);
  } catch {
    /* sin almacenamiento: vale solo para esta visita */
  }
}
