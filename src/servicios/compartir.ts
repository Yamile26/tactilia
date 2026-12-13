/* TáctilIA · compartir la app. */

export const URL_COMPARTIR = "https://tactilia.vercel.app/?utm_source=share";
export const TEXTO_COMPARTIR =
  "Aprendí cómo ve una computadora tocando el algoritmo con mi cámara. Pruébalo gratis en TáctilIA:";

export const enlaceWhatsApp = () => `https://wa.me/?text=${encodeURIComponent(`${TEXTO_COMPARTIR} ${URL_COMPARTIR}`)}`;

export const hayCompartirNativo = () => typeof navigator !== "undefined" && typeof navigator.share === "function";

/**
 * Hoja de compartir del sistema. «ok»: se compartió; «cancelado»: la persona
 * la cerró; «no»: no hay o falló (se ofrecen copiar y WhatsApp).
 */
export async function compartirNativo(): Promise<"ok" | "cancelado" | "no"> {
  if (!hayCompartirNativo()) return "no";
  try {
    await navigator.share({ title: "TáctilIA", text: TEXTO_COMPARTIR, url: URL_COMPARTIR });
    return "ok";
  } catch (e) {
    return e instanceof DOMException && e.name === "AbortError" ? "cancelado" : "no";
  }
}

/** Copia el enlace (con el texto). false si el portapapeles no está disponible */
export async function copiarEnlace(): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(`${TEXTO_COMPARTIR} ${URL_COMPARTIR}`);
    return true;
  } catch {
    return false;
  }
}
