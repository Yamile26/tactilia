// Quiz antes/después, opinión y compartir, de punta a punta (en Filtros, con
// la imagen de ejemplo: no hace falta cámara). Usa el build de pruebas, donde
// Firestore se sustituye por una ruta local (/__feedback) y los eventos van a
// la consola; Google (Firebase, Analytics) queda bloqueado: nada sale a la red.
//
//   npm run build:pruebas && npm run test:cierre
import { spawn } from "node:child_process";
import { chromium } from "playwright-core";

const PUERTO = 4193;
const BASE = `http://localhost:${PUERTO}`;
const CAPTURAS = process.env.CAPTURAS || "/tmp";
const ANCHOS = [
  [360, 740],
  [414, 896],
  [768, 1024],
  [1024, 768],
  [1440, 900],
];
const fallos = [];
const comprobar = (ok, texto) => {
  console.log(`  ${ok ? "✓" : "✗"} ${texto}`);
  if (!ok) fallos.push(texto);
  return ok;
};

const servidor = spawn(
  process.execPath,
  ["node_modules/vite/bin/vite.js", "preview", "--outDir", "dist-pruebas", "--port", String(PUERTO), "--strictPort"],
  { stdio: "pipe" },
);
process.on("exit", () => servidor.kill()); // también si la prueba se cae
await new Promise((ok, mal) => {
  servidor.stdout.on("data", (d) => String(d).includes(String(PUERTO)) && ok());
  servidor.on("exit", () => mal(new Error("vite preview no arrancó (¿falta npm run build:pruebas?)")));
});
const nav = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });

/**
 * Página con: Firestore sustituido (/__feedback), Google bloqueado, sin Web
 * Share (salvo que se pida) y registro de eventos y de peticiones a Analytics.
 */
async function abrir({ w = 414, h = 896, almacen = true, share = false, intro = true, ruta = "/modulo/filtros" } = {}) {
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, serviceWorkers: "block" });
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: BASE });
  await ctx.addInitScript(
    ({ almacen, share, intro }) => {
      if (!almacen) Object.defineProperty(window, "localStorage", { get() { throw new DOMException("bloqueado", "SecurityError"); } });
      else if (intro) localStorage.setItem("tactilia-intro-vista-convolution", "1");
      if (!share) delete Navigator.prototype.share;
      window.__feedbackPrueba = async (doc) => {
        const r = await fetch("/__feedback", { method: "POST", body: JSON.stringify(doc) });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
      };
    },
    { almacen, share, intro },
  );
  const estado = { docs: [], retener: false, liberar: null, analytics: 0, eventos: [] };
  await ctx.route("**/__feedback", async (route) => {
    if (estado.retener) await new Promise((ok) => (estado.liberar = ok));
    estado.docs.push(JSON.parse(route.request().postData()));
    await route.fulfill({ status: 200, body: "ok" });
  });
  await ctx.route(/googleapis|google-analytics|googletagmanager|firebaseinstallations|gstatic/, (route) => {
    if (/collect|google-analytics|googletagmanager/.test(route.request().url())) estado.analytics++;
    return route.abort();
  });
  const pag = await ctx.newPage();
  pag.on("console", (m) => m.text().startsWith("[track]") && estado.eventos.push(m.text()));
  pag.on("pageerror", (e) => fallos.push(`error en la página: ${e}`));
  await pag.goto(`${BASE}${ruta}`);
  return { ctx, pag, estado };
}

const evento = (estado, nombre) => estado.eventos.filter((e) => e.includes(` ${nombre} `));

/** Responde el quiz que está en `donde`: un texto de opción por pregunta */
async function responder(donde, textos) {
  for (const t of textos) await donde.getByRole("radio", { name: t, exact: true }).check();
}
const BIEN = ["una tabla de números", "Lo combina con sus 8 vecinos, multiplicando por los números del filtro", "Números positivos y negativos que contrastan"];
const UNA_BIEN = ["una tabla de números", "Lo borra", "Todos ceros"];

/** Laboratorio con la imagen de ejemplo y el módulo completado (editar + filtro listo) */
async function completar(pag) {
  await pag.getByRole("button", { name: "Probar sin cámara" }).click();
  await pag.getByRole("button", { name: "Bordes", exact: true }).click();
  await pag.getByRole("button", { name: /^Restar 0,25/ }).click();
  await pag.locator(".cierre .quiz").waitFor({ timeout: 10_000 });
}

/** Medidas: sin desborde, nada fuera de la pantalla, objetivos ≥ 44 px */
const medir = (selector) => {
  const p = [];
  if (document.documentElement.scrollWidth > innerWidth + 1) p.push(`desborde horizontal ${document.documentElement.scrollWidth}`);
  for (const raiz of document.querySelectorAll(selector)) {
    for (const el of raiz.querySelectorAll("h2, p, legend, label, li, button, a, textarea")) {
      const b = el.getBoundingClientRect();
      if (!b.width) continue;
      if (b.right > innerWidth + 1 || b.left < -1) p.push(`fuera: ${el.textContent.slice(0, 25)}`);
      if (el.matches("button, a, .quiz__opcion, .estrella") && (b.height < 43.5 || b.width < 43.5)) p.push(`pequeño: ${el.textContent.trim().slice(0, 20)} ${Math.round(b.width)}×${Math.round(b.height)}`);
    }
  }
  return p;
};

// ---------- A. Flujo completo: quiz previo, completar, quiz final, opinión con fallo de red, compartir ----------
console.log("\nA. Flujo completo (414 px, sin consentimiento, sin Web Share)");
{
  const { ctx, pag, estado } = await abrir();
  const pre = pag.locator(".quiz").first();
  await pre.waitFor();
  comprobar((await pre.locator("h2").textContent()) === "Antes de empezar: 3 preguntas rápidas", "aparece el quiz previo tras la intro");
  comprobar(await pre.getByRole("button", { name: "Saltar" }).isVisible(), "con botón «Saltar»");
  comprobar((await pag.getByText("Cada píxel guarda un número").count()) === 0, "el previo no muestra explicaciones");
  await pre.getByRole("button", { name: "Listo, empezar" }).click();
  comprobar(await pag.getByRole("alert").filter({ hasText: "Te falta" }).isVisible(), "sin responder todo, avisa (role=alert) y no avanza");
  await responder(pre, UNA_BIEN);
  await pre.getByRole("button", { name: "Listo, empezar" }).click();
  await pag.getByRole("button", { name: "Probar sin cámara" }).waitFor();
  comprobar(evento(estado, "quiz_pre_score").some((e) => e.includes('"score":1') && e.includes('"total":3')), "quiz_pre_score con score 1 de 3");

  await completar(pag);
  const post = pag.locator(".cierre .quiz");
  comprobar((await post.locator("h2").textContent()) === "Ahora, las mismas 3 preguntas", "al completar aparece el quiz final");
  await responder(post, BIEN);
  await post.getByRole("button", { name: "Ver mi resultado" }).click();
  const titulo = pag.locator(".quiz--resultado h2");
  await titulo.waitFor();
  comprobar((await titulo.textContent()) === "Pasaste de 1/3 a 3/3", `resultado: «${await titulo.textContent()}»`);
  comprobar(await pag.evaluate(() => document.activeElement?.closest(".quiz--resultado") !== null), "el foco va al resultado");
  comprobar((await pag.locator(".quiz__porque").count()) === 3, "explicación de cada respuesta, solo después del final");
  comprobar(evento(estado, "quiz_post_score").some((e) => e.includes('"score":3') && /"seconds":\d+/.test(e)), "quiz_post_score con score 3 y seconds");

  // Opinión: sin estrellas avisa; con teclado se eligen 4
  const fb = pag.locator(".feedback");
  await fb.getByRole("button", { name: "Enviar" }).click();
  comprobar(await fb.getByRole("alert").filter({ hasText: "Elige de 1 a 5" }).isVisible(), "sin estrellas: avisa");
  await fb.getByRole("radio", { name: /^1 estrella/ }).focus();
  for (let i = 0; i < 3; i++) await pag.keyboard.press("ArrowRight");
  comprobar(await fb.getByRole("radio", { name: /^4 estrellas/ }).isChecked(), "flechas del teclado: 4 estrellas");
  await fb.getByRole("textbox").fill("Me gustó ver los bordes.");

  // Sin conexión: mensaje claro y nada enviado
  await ctx.setOffline(true);
  await fb.getByRole("button", { name: "Enviar" }).click();
  const aviso = fb.locator('.feedback__error[tabindex="-1"]');
  await aviso.waitFor();
  comprobar((await aviso.textContent()).startsWith("No hay conexión") && estado.docs.length === 0, `sin conexión: «${await aviso.textContent()}»`);
  await pag.waitForTimeout(100);
  comprobar(await aviso.evaluate((el) => el === document.activeElement && !el.hasAttribute("role")), "el aviso recibe el foco (y no se lee dos veces)");
  // Vuelve la conexión, pero el servidor no contesta: avisa a los 12 s
  await ctx.setOffline(false);
  estado.retener = true;
  await fb.getByRole("button", { name: "Reintentar" }).click();
  await pag.waitForTimeout(300);
  comprobar((await fb.getByRole("button", { name: "Ahora no" }).getAttribute("aria-disabled")) === "true", "mientras se envía, «Ahora no» no cierra");
  await fb.getByRole("button", { name: "Ahora no" }).click({ force: true }); // force: Playwright esperaría a que deje de estar aria-disabled
  comprobar(await fb.isVisible(), "…y el formulario sigue ahí");
  await aviso.filter({ hasText: "Está tardando" }).waitFor({ timeout: 20_000 });
  comprobar(true, "sin respuesta: «Está tardando más de lo normal…»");
  comprobar(
    await fb.evaluate((f) => f.querySelector("fieldset").disabled && f.querySelector("textarea").readOnly && f.querySelector("input[type=radio]").matches(":disabled")),
    "con el envío en cola, estrellas y comentario quedan fijos (el reintento envía lo mismo)",
  );
  // Contesta, y el reintento no duplica
  estado.retener = false;
  estado.liberar?.();
  await fb.getByRole("button", { name: "Reintentar" }).click();
  await pag.getByText("¡Gracias por tu opinión!").waitFor();
  await pag.waitForTimeout(300);
  const d = estado.docs;
  comprobar(d.length === 1, `se guardó ${d.length} documento (sin duplicar al reintentar)`);
  comprobar(
    d[0]?.modulo === "convolution" && d[0]?.rating === 4 && d[0]?.comentario === "Me gustó ver los bordes." && d[0]?.version === 1,
    `documento: ${JSON.stringify(d[0])}`,
  );
  comprobar(evento(estado, "feedback_sent").some((e) => e.includes('"rating":4')), "feedback_sent con rating 4");

  // Compartir sin Web Share: copiar enlace y WhatsApp
  await pag.getByRole("button", { name: "Compartir TáctilIA" }).click();
  await pag.getByRole("button", { name: "Copiar enlace" }).click();
  await pag.getByRole("button", { name: "¡Copiado!" }).waitFor();
  await pag.getByRole("button", { name: "Copiar enlace" }).waitFor({ timeout: 5000 });
  const copiado = await pag.evaluate(() => navigator.clipboard.readText());
  comprobar(copiado.endsWith("https://tactilia.vercel.app/?utm_source=share") && copiado.startsWith("Aprendí cómo ve"), `copiado: «${copiado}»`);
  const wa = await pag.getByRole("link", { name: /WhatsApp/ }).getAttribute("href");
  comprobar(wa.startsWith("https://wa.me/?text=") && decodeURIComponent(wa).includes("utm_source=share"), "enlace de WhatsApp con el texto y el enlace");
  const [emergente] = await Promise.all([ctx.waitForEvent("page"), pag.getByRole("link", { name: /WhatsApp/ }).click()]);
  await emergente.close();
  comprobar(evento(estado, "share_clicked").some((e) => e.includes('"method":"copy"')) && evento(estado, "share_clicked").some((e) => e.includes('"method":"whatsapp"')), "share_clicked con copy y whatsapp");

  comprobar(estado.eventos.length > 0 && estado.eventos.every((e) => e.includes("descartado: sin consentimiento")), `sin consentimiento: ${estado.eventos.length} eventos, todos descartados`);
  comprobar(estado.analytics === 0, "ninguna petición a Analytics");
  await ctx.close();
}

// ---------- B. Saltar el quiz y «Ahora no» ----------
console.log("\nB. Saltar el quiz y «Ahora no» (360 px)");
{
  const { ctx, pag, estado } = await abrir({ w: 360, h: 740 });
  await pag.getByRole("button", { name: "Saltar" }).click();
  await pag.getByRole("button", { name: "Probar sin cámara" }).waitFor();
  comprobar(evento(estado, "quiz_skipped").length === 1, "quiz_skipped");
  await completar(pag);
  await responder(pag.locator(".cierre .quiz"), UNA_BIEN);
  await pag.getByRole("button", { name: "Ver mi resultado" }).click();
  comprobar((await pag.locator(".quiz--resultado h2").textContent()) === "Obtuviste 1/3", "sin previo: «Obtuviste 1/3»");
  comprobar((await pag.locator(".quiz__explicacion:not([data-bien])").count()) === 2 && (await pag.getByText("La correcta:").count()) === 2, "las incorrectas muestran la correcta");
  await pag.getByRole("button", { name: "Ahora no" }).click();
  await pag.waitForTimeout(200);
  comprobar(estado.docs.length === 0 && (await pag.evaluate(() => document.activeElement?.classList.contains("cierre__gracias"))), "«Ahora no»: no se envía nada y el foco no se pierde");
  // Al volver, el previo no se repite (quedó recordado)
  await pag.reload();
  await pag.getByRole("button", { name: "Probar sin cámara" }).waitFor();
  comprobar((await pag.locator(".quiz").count()) === 0, "segunda visita: el quiz previo no se repite");
  await ctx.close();
}

// ---------- C. Sin localStorage ----------
console.log("\nC. Sin localStorage");
{
  const { ctx, pag, estado } = await abrir({ almacen: false });
  await pag.getByRole("button", { name: "Entendido, empezar" }).click();
  await responder(pag.locator(".quiz"), BIEN);
  await pag.getByRole("button", { name: "Listo, empezar" }).click();
  await completar(pag);
  await responder(pag.locator(".cierre .quiz"), BIEN);
  await pag.getByRole("button", { name: "Ver mi resultado" }).click();
  comprobar((await pag.locator(".quiz--resultado h2").textContent()) === "Pasaste de 3/3 a 3/3", "el previo de esta visita se usa aunque no se pueda guardar");
  await pag.getByRole("radio", { name: /^5 estrellas/ }).check();
  await pag.getByRole("button", { name: "Enviar" }).click();
  await pag.getByText("¡Gracias por tu opinión!").waitFor();
  comprobar(estado.docs.length === 1 && !("comentario" in estado.docs[0]), "se envía sin comentario (el campo no va)");
  await pag.reload();
  await pag.getByRole("button", { name: "Entendido, empezar" }).click();
  comprobar(await pag.locator(".quiz").isVisible(), "al volver se ofrece otra vez (no hay dónde recordarlo)");
  await ctx.close();
}

// ---------- D. app_open con utm_source: solo tras aceptar las métricas ----------
console.log("\nD. app_open (portada con ?utm_source=share)");
{
  const { ctx, pag, estado } = await abrir({ ruta: "/?utm_source=share" });
  await pag.getByRole("button", { name: "Compartir TáctilIA" }).waitFor();
  await pag.waitForTimeout(500);
  comprobar(evento(estado, "app_open").length === 0, "sin consentimiento: app_open no se registra");
  await pag.getByRole("button", { name: "Aceptar" }).click();
  await pag.waitForTimeout(300);
  comprobar(evento(estado, "app_open").some((e) => !e.includes("descartado") && e.includes('"source":"share"')), "al aceptar: app_open {source: share}");
  await pag.reload();
  await pag.getByRole("button", { name: "Compartir TáctilIA" }).waitFor();
  await pag.waitForTimeout(500);
  comprobar(evento(estado, "app_open").length === 1, "al recargar no se cuenta otra vez");
  await ctx.close();
}

// ---------- E. Medidas en 5 anchos: quiz previo, y resultado + opinión + compartir ----------
console.log("\nE. Medidas");
for (const [w, h] of ANCHOS) {
  const { ctx, pag } = await abrir({ w, h });
  await pag.locator(".quiz").waitFor();
  const p1 = await pag.evaluate(medir, ".quiz");
  await pag.screenshot({ path: `${CAPTURAS}/cierre-pre-${w}.png`, fullPage: true });
  await pag.getByRole("button", { name: "Saltar" }).click();
  await completar(pag);
  await responder(pag.locator(".cierre .quiz"), UNA_BIEN);
  await pag.getByRole("button", { name: "Ver mi resultado" }).click();
  await pag.getByRole("button", { name: "Compartir TáctilIA" }).click();
  const p2 = await pag.evaluate(medir, ".cierre");
  // Con las imágenes fijas arriba: lo enfocado en el cierre no queda tapado
  const tapados = await pag.evaluate(() => {
    const fija = document.querySelector(".filtros__vista");
    const out = [];
    for (const el of document.querySelectorAll(".cierre :is(h2[tabindex], input, textarea, button, a)")) {
      el.focus();
      const b = (el.closest("label") ?? el).getBoundingClientRect();
      const f = fija.getBoundingClientRect();
      // Solo si se cruzan también en horizontal: en pantalla ancha las imágenes van en otra columna
      const cruzan = b.left < f.right - 1 && b.right > f.left + 1;
      if (getComputedStyle(fija).position === "sticky" && cruzan && b.top < f.bottom - 1 && b.bottom > f.top) out.push(el.textContent.trim().slice(0, 20) || el.getAttribute("name") || el.tagName);
    }
    return [...new Set(out)];
  });
  if (tapados.length) p2.push(`tapado por las imágenes fijas al enfocarlo: ${tapados.join(", ")}`);
  await pag.locator(".cierre").screenshot({ path: `${CAPTURAS}/cierre-final-${w}.png` });
  comprobar(p1.length + p2.length === 0, `${w}×${h}: ${[...p1, ...p2].join("; ") || "sin desborde, cortes ni objetivos pequeños"}`);
  await ctx.close();
}

// Portada: el botón de compartir
for (const [w, h] of [ANCHOS[0], ANCHOS[4]]) {
  const { ctx, pag } = await abrir({ w, h, ruta: "/" });
  const b = await pag.getByRole("button", { name: "Compartir TáctilIA" }).boundingBox();
  comprobar(b && b.height >= 44 && b.x >= 0 && b.x + b.width <= w, `portada ${w}: «Compartir TáctilIA» de ${Math.round(b?.width)}×${Math.round(b?.height)}`);
  await pag.screenshot({ path: `${CAPTURAS}/portada-${w}.png`, fullPage: true });
  await ctx.close();
}

await nav.close();
servidor.kill();
console.log(fallos.length ? `\n${fallos.length} FALLOS` : "\nTodo bien");
process.exit(fallos.length ? 1 : 0);
