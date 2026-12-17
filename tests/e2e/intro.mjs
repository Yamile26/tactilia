// La introducción de cada módulo: se abre sola la primera vez con el foco en
// «Entendido, empezar», se recuerda, se reabre con «Ver instrucciones» y, sin
// localStorage, se muestra en cada visita. También revisa que quepa sin
// cortes a 360, 414, 768, 1024 y 1440 px, con objetivos de 44 px.
//
//   npm run build && node tests/e2e/intro.mjs
import { spawn } from "node:child_process";
import { chromium } from "playwright-core";

const PUERTO = 4192;
const MODULOS = [
  { ruta: "/modulo/filtros", id: "convolution", empezar: "Activar cámara" },
  { ruta: "/modulo/camara", id: "knn", empezar: "Activar cámara" },
];
const ANCHOS = [
  [360, 740],
  [414, 896],
  [768, 1024],
  [1024, 768],
  [1440, 900],
];
const fallos = [];
const comprobar = (ok, texto) => {
  if (!ok) {
    console.log(`  ✗ ${texto}`);
    fallos.push(texto);
  }
  return ok;
};

const servidor = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--port", String(PUERTO), "--strictPort"], {
  stdio: "pipe",
});
process.on("exit", () => servidor.kill()); // también si la prueba se cae
await new Promise((ok, mal) => {
  servidor.stdout.on("data", (d) => String(d).includes(String(PUERTO)) && ok());
  servidor.on("exit", () => mal(new Error("vite preview no arrancó (¿falta npm run build?)")));
});
const nav = await chromium.launch({
  executablePath: process.env.CHROMIUM || undefined,
  args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
});

const enfocado = (pag) => pag.evaluate(() => document.activeElement?.textContent?.trim() || document.activeElement?.id);

/** Medidas: sin desborde, nada fuera de la pantalla, todo lo que se toca ≥ 44 px */
const medir = () => {
  const intro = document.querySelector(".intro");
  const p = [];
  if (document.documentElement.scrollWidth > innerWidth + 1) p.push(`desborde horizontal ${document.documentElement.scrollWidth}`);
  for (const el of intro.querySelectorAll("h3, p, li, button")) {
    const b = el.getBoundingClientRect();
    if (b.right > innerWidth + 1 || b.left < -1) p.push(`fuera: ${el.textContent.slice(0, 20)}`);
    if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== "visible") p.push(`cortado: ${el.textContent.slice(0, 20)}`);
  }
  for (const el of document.querySelectorAll(".intro button, .boton-instrucciones, .volver")) {
    const b = el.getBoundingClientRect();
    if (b.height < 43.5 || b.width < 43.5) p.push(`pequeño: ${el.textContent.trim() || el.className} ${Math.round(b.width)}×${Math.round(b.height)}`);
  }
  const boton = document.getElementById("boton-entendido").getBoundingClientRect();
  // Móvil: «Entendido» fijo al pie y a la vista; la barra del módulo en una sola línea
  const acciones = document.querySelector(".intro__acciones").getBoundingClientRect();
  if (innerWidth < 768 && boton.bottom > innerHeight + 1) p.push(`«Entendido» fuera de la vista (${Math.round(boton.bottom)})`);
  const barra = [...document.querySelector(".barra-modulo").children].map((e) => Math.round(e.getBoundingClientRect().top));
  if (innerWidth < 480 && Math.max(...barra) - Math.min(...barra) > 24) p.push(`la barra ocupa dos líneas`);
  // Al final, nada del texto queda detrás del botón fijo
  const ini = scrollY;
  scrollTo(0, document.documentElement.scrollHeight);
  const ultimo = intro.querySelector(".intro__bloque--meta p").getBoundingClientRect();
  const pie = document.querySelector(".intro__acciones").getBoundingClientRect();
  if (ultimo.bottom > pie.top + 1) p.push(`«Tu meta» queda detrás del botón fijo`);
  scrollTo(0, ini);
  return { p, pantallas: Math.round((intro.getBoundingClientRect().bottom + scrollY) / innerHeight * 100) / 100, acciones: Math.round(acciones.height), arriba: Math.round(intro.getBoundingClientRect().top), alto: Math.round(intro.getBoundingClientRect().height), botonAbajo: Math.round(boton.bottom), contenidoOculto: getComputedStyle(document.querySelector(".modulo__contenido")).display === "none" };
};

for (const m of MODULOS) {
  console.log(`\n${m.ruta}`);
  for (const [w, h] of ANCHOS) {
    const ctx = await nav.newContext({ viewport: { width: w, height: h }, serviceWorkers: "block" });
    // El quiz previo ya se respondió (tiene su prueba: cierre.mjs): tras la intro va la cámara
    await ctx.addInitScript((id) => localStorage.setItem(`tactilia-quiz-pre-${id}`, "saltado"), m.id);
    const pag = await ctx.newPage();
    // 1. Primera visita: se abre sola, con el foco en «Entendido, empezar»
    await pag.goto(`http://localhost:${PUERTO}${m.ruta}`);
    await pag.locator(".intro").waitFor();
    await pag.waitForTimeout(300);
    comprobar((await enfocado(pag)) === "Entendido, empezar", `${w}: foco al abrir en «Entendido, empezar» (está en «${await enfocado(pag)}»)`);
    const r = await pag.evaluate(medir);
    comprobar(r.p.length === 0, `${w}: ${r.p.join("; ")}`);
    // La lectura empieza arriba: el foco no desplaza la página hasta el botón
    comprobar(r.arriba >= 0 && r.arriba < h / 3, `${w}: el principio de la intro a la vista (empieza en ${r.arriba})`);
    comprobar(r.contenidoOculto === w < 768, `${w}: el módulo ${w < 768 ? "se oculta (pantalla completa)" : "sigue debajo (panel arriba)"}`);
    // Capturas del tamaño de la pantalla (fullPage cambia el alto de la ventana y descoloca lo fijo)
    const dir = process.env.CAPTURAS || "/tmp";
    await pag.screenshot({ path: `${dir}/intro-${m.id}-${w}.png` });
    if (w < 768) {
      await pag.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
      await pag.screenshot({ path: `${dir}/intro-${m.id}-${w}-final.png` });
      await pag.evaluate(() => scrollTo(0, 0));
    }
    console.log(`  ${w}×${h}: intro desde ${r.arriba} px, ${r.alto} px de alto; la página mide ${r.pantallas} pantallas; botón abajo en ${r.botonAbajo}, ${r.p.length ? "PROBLEMAS" : "ok"}`);

    if (w === 360 || w === 1440) {
      // 2. «Entendido, empezar»: se cierra, el foco va al título y el módulo está a mano
      await pag.getByRole("button", { name: "Entendido, empezar" }).click();
      comprobar((await pag.locator(".intro").count()) === 0, "se cierra");
      await pag.waitForTimeout(150); // el foco se mueve en el siguiente cuadro
      comprobar((await enfocado(pag)) !== undefined && (await pag.evaluate(() => document.activeElement.id)) === "titulo-modulo", `foco al título al cerrar (está en «${await pag.evaluate(() => document.activeElement.id || document.activeElement.tagName)}»)`);
      // (en k-NN aparece al terminar de cargar el modelo)
      const visible = await pag.getByRole("button", { name: m.empezar }).waitFor({ timeout: 90_000 }).then(() => true, () => false);
      comprobar(visible, `se ve «${m.empezar}»`);
      // 3. Recordada: al volver, no se abre sola
      await pag.reload();
      await pag.getByRole("button", { name: "Ver instrucciones" }).waitFor();
      await pag.waitForTimeout(500);
      comprobar((await pag.locator(".intro").count()) === 0, "segunda visita: no se abre sola");
      // 4. «Ver instrucciones» la reabre; Escape la cierra y el foco vuelve al botón
      await pag.getByRole("button", { name: "Ver instrucciones" }).click();
      await pag.waitForTimeout(200);
      comprobar((await enfocado(pag)) === "Entendido, empezar", "reabierta: foco en «Entendido, empezar»");
      await pag.keyboard.press("Escape");
      await pag.waitForTimeout(100);
      comprobar((await pag.locator(".intro").count()) === 0 && (await pag.evaluate(() => document.activeElement.id)) === "boton-instrucciones", "Escape cierra y el foco vuelve a «Ver instrucciones»");
    }
    await ctx.close();
  }
  // 5. Sin localStorage (bloqueado): se muestra en cada visita, sin errores
  const ctx = await nav.newContext({ viewport: { width: 414, height: 896 }, serviceWorkers: "block" });
  await ctx.addInitScript(() => {
    Object.defineProperty(window, "localStorage", { get() { throw new DOMException("bloqueado", "SecurityError"); } });
  });
  const pag = await ctx.newPage();
  const errores = [];
  pag.on("pageerror", (e) => errores.push(String(e)));
  await pag.goto(`http://localhost:${PUERTO}${m.ruta}`);
  await pag.getByRole("button", { name: "Entendido, empezar" }).click();
  await pag.reload();
  await pag.locator(".intro").waitFor({ timeout: 5000 }).catch(() => {});
  comprobar((await pag.locator(".intro").count()) === 1, "sin localStorage: se muestra otra vez al volver");
  comprobar(errores.length === 0, `sin localStorage: sin errores (${errores.join(" | ")})`);
  await ctx.close();
}

// 6. El «?» del laboratorio de Filtros: 44 px, con teclado abre la intro y el foco vuelve a él
for (const [w, h] of ANCHOS) {
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, serviceWorkers: "block" });
  await ctx.addInitScript(() => {
    localStorage.setItem("tactilia-intro-vista-convolution", "1");
    localStorage.setItem("tactilia-quiz-pre-convolution", "saltado");
  });
  const pag = await ctx.newPage();
  await pag.goto(`http://localhost:${PUERTO}/modulo/filtros`);
  await pag.getByRole("button", { name: "Probar sin cámara" }).click();
  const ayuda = pag.locator(".ayuda-video");
  await ayuda.waitFor();
  // Las dos cajas en el mismo cuadro: al entrar, la guía desplaza la página hasta el paso 2
  const { caja, imagen } = await pag.evaluate(() => {
    const caja = document.querySelector(".ayuda-video").getBoundingClientRect();
    const imagen = document.querySelector(".filtros__imagen").getBoundingClientRect();
    return { caja: caja.toJSON(), imagen: imagen.toJSON() };
  });
  comprobar(caja.width >= 44 && caja.height >= 44, `Filtros ${w}: «?» de ${caja.width}×${caja.height}`);
  comprobar(Math.abs(caja.x + caja.width - (imagen.x + imagen.width)) < 2 && Math.abs(caja.y - imagen.y) < 2, `Filtros ${w}: «?» en la esquina superior derecha de la imagen`);
  comprobar((await ayuda.getAttribute("aria-label")) === "Ver instrucciones", "«?» con etiqueta para lector");
  comprobar(await pag.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Filtros ${w}: sin desborde horizontal`);
  await ayuda.focus();
  await pag.keyboard.press("Enter");
  await pag.waitForTimeout(200);
  comprobar((await pag.locator(".intro").count()) === 1 && (await enfocado(pag)) === "Entendido, empezar", `Filtros ${w}: Enter en «?» abre la intro con el foco en «Entendido»`);
  await pag.keyboard.press("Escape");
  await pag.waitForTimeout(200);
  comprobar(await pag.evaluate(() => document.activeElement?.classList.contains("ayuda-video")), `Filtros ${w}: al cerrar, el foco vuelve al «?»`);
  console.log(`  Filtros ${w}: «?» ${caja.width}×${caja.height} en la esquina de la imagen de ${Math.round(imagen.width)}×${Math.round(imagen.height)}`);
  await ctx.close();
}

await nav.close();
servidor.kill();
console.log(fallos.length ? `\n${fallos.length} FALLOS` : "\nTodo bien");
process.exit(fallos.length ? 1 : 0);
