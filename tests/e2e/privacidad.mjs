// Página /privacidad: enlaces (pie y aviso), contenido, accesibilidad,
// medidas (44 px, sin desborde) en 5 anchos y el interruptor de métricas.
// Google (Firebase, Analytics) queda bloqueado: nada sale a la red.
//
//   npm run build:pruebas && npm run test:privacidad
import { spawn } from "node:child_process";
import { chromium } from "playwright-core";

const PUERTO = 4196;
const BASE = `http://localhost:${PUERTO}`;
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
process.on("exit", () => servidor.kill());
await new Promise((ok, mal) => {
  servidor.stdout.on("data", (d) => String(d).includes(String(PUERTO)) && ok());
  servidor.on("exit", () => mal(new Error("vite preview no arrancó (¿falta npm run build:pruebas?)")));
});
const nav = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });

async function abrir({ w = 414, h = 896, ruta = "/", decision = null, movimiento = "no-preference" } = {}) {
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, serviceWorkers: "block", reducedMotion: movimiento });
  await ctx.addInitScript((d) => d && localStorage.setItem("tactilia-metricas", d), decision);
  const eventos = [];
  const registros = [];
  await ctx.route(/googleapis|google-analytics|googletagmanager|firebaseinstallations|gstatic/, (r) => {
    if (/identitytoolkit|accounts:signUp/.test(r.request().url())) registros.push(r.request().url());
    return r.abort();
  });
  const pag = await ctx.newPage();
  pag.on("console", (m) => m.text().startsWith("[track]") && eventos.push(m.text()));
  pag.on("pageerror", (e) => fallos.push(`error en la página: ${e}`));
  await pag.goto(BASE + ruta);
  return { ctx, pag, eventos, registros };
}

/** Medidas: sin desborde, objetivos interactivos ≥ 44 px de alto (y de ancho, salvo texto) */
const medir = (pag) =>
  pag.evaluate(() => {
    const p = [];
    if (document.documentElement.scrollWidth > innerWidth + 1) p.push(`desborde horizontal ${document.documentElement.scrollWidth}`);
    for (const el of document.querySelectorAll("main a, main button")) {
      const r = el.getBoundingClientRect();
      if (r.width === 0) continue;
      if (r.height < 44 || r.width < 44) p.push(`«${(el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 30)}» ${Math.round(r.width)}×${Math.round(r.height)}`);
      if (r.right > innerWidth + 1 || r.left < -1) p.push(`«${el.textContent?.trim().slice(0, 30)}» fuera de la pantalla`);
    }
    return p;
  });

// ---------------------------------------------------------------------------
console.log("A. Enlaces desde la portada");
{
  const { ctx, pag } = await abrir();
  // Primera visita: el aviso de consentimiento lleva su enlace
  const enAviso = pag.locator("#aviso-privacidad").getByRole("link", { name: "Qué guardamos y por qué" });
  comprobar(await enAviso.isVisible(), "el aviso de consentimiento enlaza a /privacidad");
  comprobar((await enAviso.getAttribute("href")) === "/privacidad", "con href /privacidad");
  const enPie = pag.locator("footer").getByRole("link", { name: "Política de privacidad" });
  comprobar(await enPie.isVisible(), "el pie enlaza a la política de privacidad");
  await pag.locator("#aviso-privacidad").getByRole("button", { name: "Ahora no" }).click();
  // «Privacidad y métricas» reabre el aviso, con el enlace
  await pag.getByRole("button", { name: "Privacidad y métricas" }).click();
  comprobar(await enAviso.isVisible(), "«Privacidad y métricas» reabre el aviso, con el enlace");
  await enAviso.click();
  await pag.waitForURL("**/privacidad");
  const h1 = pag.getByRole("heading", { level: 1, name: "Privacidad" });
  await h1.waitFor();
  comprobar(await pag.evaluate(() => document.activeElement?.id === "titulo-privacidad-pagina"), "al entrar, el foco va al título");
  await pag.getByRole("link", { name: "Volver al inicio" }).click();
  await pag.waitForURL(BASE + "/");
  comprobar(await pag.locator("#titulo-app").waitFor({ timeout: 5000 }).then(() => true, () => false), "«Volver al inicio» lleva a la portada");
  await ctx.close();
}

// ---------------------------------------------------------------------------
console.log("\nB. Contenido (solo lo que la app hace)");
{
  const { ctx, pag, registros } = await abrir({ ruta: "/privacidad" });
  await pag.getByRole("heading", { level: 1, name: "Privacidad" }).waitFor();
  const texto = await pag.locator("main").innerText();
  for (const [re, que] of [
    [/Yamile Del Aguila/, "quién la hace"],
    [/Perú/, "país"],
    [/ypdv\.26@gmail\.com/, "correo de contacto"],
    [/identificador anónimo/i, "identificador anónimo"],
    [/primera visita y de la última/, "fechas de visita"],
    [/estrellas \(de 1 a 5\)/, "opinión: estrellas"],
    [/no escribas tu nombre/i, "aviso de no escribir datos personales"],
    [/no se sube a ningún servidor|No se graba ni se sube/, "la cámara no sale del dispositivo"],
    [/nuestro propio sitio/, "modelos desde nuestro sitio"],
    [/apagadas.*hasta que pulsas «Aceptar»/s, "métricas solo con consentimiento"],
    [/Google Analytics/, "nombra Google Analytics"],
    [/quiz/, "eventos: quiz"],
    [/tiempo/, "eventos: tiempo"],
    [/No medimos nada personal/, "nada personal"],
    [/caché/, "caché de la app"],
    [/menores de 14 años/, "menores de 14 con permiso de un adulto"],
    [/envíanos el identificador/, "cómo pedir el borrado"],
    [/hasta que pidas borrarlos/, "cuánto tiempo se conservan"],
    [/Última actualización: \d+ de \w+ de \d{4}/, "fecha de actualización"],
  ])
    comprobar(re.test(texto), que);
  // Sin sesión guardada (y sin red a Google): no hay identificador que mostrar, y no se crea uno
  await pag.getByText("Este navegador no tiene un identificador guardado").waitFor({ timeout: 10_000 });
  comprobar(true, "sin sesión: dice que no hay datos que borrar (no crea un identificador)");
  comprobar(registros.length === 0, "no crea un usuario anónimo al visitar la página");
  comprobar(!/pronto publicaremos/.test(texto), "sin el texto provisional del correo");
  const correo = pag.locator("main").getByRole("link", { name: "ypdv.26@gmail.com" });
  comprobar((await correo.getAttribute("href")) === "mailto:ypdv.26@gmail.com", "el correo es un enlace mailto");
  // Control: al pasar a otra pantalla, la sesión anónima sí se inicia (no se apagó del todo)
  await pag.getByRole("link", { name: "Volver al inicio" }).click();
  await pag.waitForURL(BASE + "/");
  await pag.waitForTimeout(3000);
  comprobar(registros.length > 0, "al ir a la portada, sí intenta crear la sesión anónima");
  await ctx.close();
}

// ---------------------------------------------------------------------------
console.log("\nC. Accesibilidad");
{
  const { ctx, pag } = await abrir({ ruta: "/privacidad" });
  await pag.getByRole("heading", { level: 1 }).waitFor();
  const titulos = await pag.evaluate(() => [...document.querySelectorAll("main h1, main h2, main h3")].map((h) => Number(h.tagName[1])));
  comprobar(titulos.filter((n) => n === 1).length === 1, "un solo h1");
  comprobar(titulos.every((n, i) => i === 0 || n <= titulos[i - 1] + 1), `títulos sin saltos (${titulos.join(" ")})`);
  const sinNombre = await pag.evaluate(() =>
    [...document.querySelectorAll("main section[aria-labelledby]")].filter((s) => !document.getElementById(s.getAttribute("aria-labelledby"))?.textContent?.trim()).length,
  );
  comprobar(sinNombre === 0, "cada sección tiene nombre (aria-labelledby a su título)");
  comprobar((await pag.locator("html").getAttribute("lang")) === "es", "idioma es");
  comprobar((await pag.title()).length > 0, "título del documento");
  // Teclado: el tabulador recorre todo lo interactivo, con foco visible
  const interactivos = await pag.locator("main a:visible, main button:visible").count();
  let vistos = 0;
  let conAnillo = true;
  for (let i = 0; i < interactivos + 2; i++) {
    await pag.keyboard.press("Tab");
    const r = await pag.evaluate(() => {
      const el = document.activeElement;
      if (!el || !el.closest("main") || !el.matches("a, button")) return null;
      return getComputedStyle(el).outlineStyle !== "none";
    });
    if (r !== null) {
      vistos++;
      conAnillo &&= r;
    }
  }
  comprobar(vistos >= interactivos, `el tabulador llega a los ${interactivos} controles`);
  comprobar(conAnillo, "con anillo de foco visible");
  await ctx.close();
}

// ---------------------------------------------------------------------------
console.log("\nD. Métricas desde la página");
{
  const { ctx, pag } = await abrir({ ruta: "/privacidad", decision: "rechazadas" });
  const caja = pag.locator(".privacidad__caja").first();
  comprobar(/apagadas/.test(await caja.innerText()), "muestra el estado: apagadas");
  await pag.getByRole("button", { name: "Activar las métricas" }).click();
  comprobar(/activadas/.test(await caja.innerText()), "«Activar las métricas» las activa");
  comprobar((await pag.evaluate(() => localStorage.getItem("tactilia-metricas"))) === "aceptadas", "y se recuerda");
  await pag.getByRole("button", { name: "Apagar las métricas" }).click();
  comprobar((await pag.evaluate(() => localStorage.getItem("tactilia-metricas"))) === "rechazadas", "«Apagar las métricas» las apaga");
  await ctx.close();
}

// ---------------------------------------------------------------------------
console.log("\nE. Medidas (44 px, sin desborde) y enlace directo");
for (const [w, h] of ANCHOS) {
  const { ctx, pag } = await abrir({ w, h, ruta: "/privacidad", movimiento: "reduce" });
  await pag.getByRole("heading", { level: 1, name: "Privacidad" }).waitFor();
  const p = await medir(pag);
  comprobar(p.length === 0, `${w}×${h}: ${p.length ? p.join("; ") : "sin problemas"}`);
  await ctx.close();
}
{
  // Portada con el aviso abierto: el enlace nuevo y el del pie también miden 44 px
  const { ctx, pag } = await abrir({ w: 360, h: 740 });
  const p = await pag.evaluate(() =>
    [...document.querySelectorAll(".consentimiento a, footer a, footer button")].map((el) => {
      const r = el.getBoundingClientRect();
      return { t: el.textContent.trim(), w: Math.round(r.width), h: Math.round(r.height) };
    }),
  );
  comprobar(p.length >= 3 && p.every((x) => x.h >= 44 && x.w >= 44), `portada 360: ${p.map((x) => `«${x.t}» ${x.w}×${x.h}`).join(", ")}`);
  await ctx.close();
}

await nav.close();
console.log(fallos.length ? `\n${fallos.length} fallos:\n- ${fallos.join("\n- ")}` : "\nTodo bien");
process.exit(fallos.length ? 1 : 0);
