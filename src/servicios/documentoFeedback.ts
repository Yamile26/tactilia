/* El documento de feedback/{id}, sin uid ni marca de tiempo (funciones puras,
 * con pruebas). Debe cumplir firestore.rules. */

export const MAX_COMENTARIO = 500;

/** Un id nuevo para un formulario (20 caracteres, como los de Firestore) */
export function nuevoIdFeedback(): string {
  const letras = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const azar = crypto.getRandomValues(new Uint8Array(20));
  return Array.from(azar, (b) => letras[b % letras.length]).join("");
}

/** rating entero 1–5; comentario recortado a 500 y omitido si queda vacío */
export function documentoFeedback(datos: { modulo: string; rating: number; comentario: string }): {
  modulo: string;
  rating: number;
  comentario?: string;
} {
  const rating = Math.round(datos.rating);
  if (!(rating >= 1 && rating <= 5)) throw new RangeError("rating fuera de 1–5");
  const comentario = datos.comentario.trim().slice(0, MAX_COMENTARIO);
  return { modulo: datos.modulo, rating, ...(comentario ? { comentario } : {}) };
}
