/* ¿Ya se ofreció la guía de este módulo? La primera visita empieza guiada; las
 * siguientes, en modo libre (con «Ver la guía otra vez» en el «?»).
 * localStorage puede fallar (modo privado, bloqueado): entonces cada visita
 * cuenta como la primera, como en la introducción. */

const clave = (modulo: string) => `tactilia-guia-${modulo}`;

export function guiaVista(modulo: string): boolean {
  try {
    return localStorage.getItem(clave(modulo)) === "1";
  } catch {
    return false;
  }
}

export function marcarGuiaVista(modulo: string): void {
  try {
    localStorage.setItem(clave(modulo), "1");
  } catch {
    /* sin localStorage: se ofrecerá otra vez en la próxima visita */
  }
}
