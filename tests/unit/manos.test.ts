// Capa de manos (src/manos/): filtro, gestos, geometría, ritmo y seguimiento.
// Ejecutar: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { OneEuro } from "../../src/manos/filtro.ts";
import { esPalma, esPuno, gesto, pellizco, razonPellizco, type Punto3 } from "../../src/manos/gestos.ts";
import { rectVideo, videoAEscena, ZOOM_COMPLETO, ZOOM_ESCENA } from "../../src/manos/geometria.ts";
import { carga, NIVELES, RITMO, ritmoInicial, siguienteRitmo, type EstadoRitmo } from "../../src/manos/ritmo.ts";
import { MS_GRACIA, Seguimiento, type Deteccion } from "../../src/manos/seguimiento.ts";
import { MODELO, VERSION_MEDIAPIPE, WASM } from "../../src/manos/recursos.ts";
import { readFileSync, statSync } from "node:fs";
import { createHash } from "node:crypto";

// ---------- Manos sintéticas ----------
// Muñeca abajo, dedos hacia arriba. Tamaño de mano (muñeca → nudillo medio): 0,2.
type Forma = { doblados?: boolean[]; pinza?: boolean; pulgarSobreDedos?: boolean };
function mano({ doblados = [false, false, false, false], pinza = false, pulgarSobreDedos = false }: Forma = {}, escala = 1, dx = 0, dy = 0): Punto3[] {
  const p: Punto3[] = [];
  p[0] = { x: 0.5, y: 0.9 };
  p[1] = { x: 0.42, y: 0.85 };
  p[2] = { x: 0.38, y: 0.8 };
  p[3] = { x: 0.35, y: 0.74 };
  p[4] = pulgarSobreDedos ? { x: 0.45, y: 0.72 } : pinza ? { x: 0.39, y: 0.63 } : { x: 0.33, y: 0.7 };
  [0.44, 0.5, 0.56, 0.62].forEach((x, i) => {
    const base = 5 + i * 4;
    p[base] = { x, y: 0.7 };
    if (doblados[i]) {
      p[base + 1] = { x, y: 0.63 };
      p[base + 2] = { x, y: 0.68 };
      p[base + 3] = { x, y: 0.74 };
    } else {
      p[base + 1] = { x, y: 0.62 };
      p[base + 2] = { x, y: 0.57 };
      p[base + 3] = { x, y: 0.52 };
    }
  });
  if (pinza) p[8] = { x: 0.4, y: 0.62 };
  // Escalar alrededor de la muñeca y desplazar
  return p.map((q) => ({ x: 0.5 + (q.x - 0.5) * escala + dx, y: 0.9 + (q.y - 0.9) * escala + dy }));
}
const ABIERTA = mano();
const PINZA = mano({ pinza: true });
const PUNO = mano({ doblados: [true, true, true, true], pulgarSobreDedos: true });

test("gestos: palma abierta, pellizco y puño se distinguen", () => {
  assert.equal(gesto(ABIERTA, pellizco(ABIERTA, false)), "palma");
  assert.equal(gesto(PINZA, pellizco(PINZA, false)), "pellizco");
  assert.equal(gesto(PUNO, pellizco(PUNO, false)), "puno");
  assert.ok(esPuno(PUNO) && !esPalma(PUNO));
  assert.ok(!esPuno(PINZA), "en el pellizco el índice sale por delante del nudillo: no es puño");
  // Dos dedos doblados: ni palma ni puño
  const media = mano({ doblados: [false, false, true, true] });
  assert.equal(gesto(media, pellizco(media, false)), "ninguno");
});

test("pellizco: el umbral es relativo al tamaño de la mano (cerca o lejos de la cámara)", () => {
  for (const escala of [0.4, 1, 1.6]) {
    assert.ok(Math.abs(razonPellizco(mano({ pinza: true }, escala)) - razonPellizco(PINZA)) < 1e-9);
    assert.equal(pellizco(mano({ pinza: true }, escala), false), true, `pinza a escala ${escala}`);
    assert.equal(pellizco(mano({}, escala), false), false, `abierta a escala ${escala}`);
  }
});

test("pellizco: histéresis (entra por debajo de 0,3; sale por encima de 0,45)", () => {
  // Mano con el pulgar a 0,38 tamaños de mano del índice: en la banda
  const m = mano({ pinza: true });
  const t = 0.2; // tamaño de mano
  m[4] = { x: m[8].x + 0.38 * t, y: m[8].y };
  assert.ok(Math.abs(razonPellizco(m) - 0.38) < 1e-9);
  assert.equal(pellizco(m, false), false, "en la banda, si no pellizcaba, sigue sin pellizcar");
  assert.equal(pellizco(m, true), true, "en la banda, si pellizcaba, sigue pellizcando");
});

test("pellizco: corrige el aspecto de la imagen (x se mide en unidades de alto)", () => {
  const m = mano({ pinza: true });
  const t = 0.2;
  m[4] = { x: m[8].x + (0.4 * t) / (4 / 3), y: m[8].y }; // 0,4 con aspecto 4:3 = 0,3 sin corregir
  assert.ok(Math.abs(razonPellizco(m, 4 / 3) - 0.4) < 1e-9);
  assert.equal(pellizco(m, false, 1), true, "sin corregir parecería un pellizco");
  assert.equal(pellizco(m, false, 4 / 3), false, "corregido, no lo es");
});

// ---------- Filtro One Euro ----------
function ruido(semilla: number) {
  let s = semilla;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647 - 0.5) * 2;
}

test("One Euro: con la mano quieta reduce el temblor a menos de la mitad", () => {
  const azar = ruido(3);
  const f = new OneEuro();
  const entrada: number[] = [];
  const salida: number[] = [];
  for (let i = 0; i < 300; i++) {
    const v = 0.5 + azar() * 0.01; // ±1 % de la pantalla, a 30 por segundo
    entrada.push(v);
    salida.push(f.filtrar(v, i / 30));
  }
  const desvio = (xs: number[]) => {
    const m = xs.reduce((a, b) => a + b, 0) / xs.length;
    return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length);
  };
  const de = desvio(entrada.slice(30));
  const ds = desvio(salida.slice(30));
  assert.ok(ds < de / 2, `temblor ${ds.toFixed(4)} vs ${de.toFixed(4)}`);
});

test("One Euro: al mover rápido casi no hay retraso", () => {
  const f = new OneEuro();
  let y = 0;
  for (let i = 0; i <= 15; i++) y = f.filtrar(i / 15, i / 30); // cruza la pantalla en 0,5 s
  assert.ok(1 - y < 0.08, `retraso al final: ${(1 - y).toFixed(3)} pantallas`);
});

// ---------- Geometría ----------
test("geometría: cover, ampliación y espejo", () => {
  const v = { ancho: 640, alto: 480 };
  const e = { ancho: 400, alto: 300 };
  const casi = (a: { x: number; y: number }, b: { x: number; y: number }) =>
    assert.ok(Math.abs(a.x - b.x) < 1e-9 && Math.abs(a.y - b.y) < 1e-9, `${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`);
  casi(videoAEscena({ x: 0.2, y: 0.7 }, v, e, { espejo: false, zoom: 1 }), { x: 0.2, y: 0.7 });
  casi(videoAEscena({ x: 0.2, y: 0.7 }, v, e, { espejo: true, zoom: 1 }), { x: 0.8, y: 0.7 });
  // Ampliado 1,25: el centro no se mueve y el 10 % del borde queda justo en el borde
  casi(videoAEscena({ x: 0.5, y: 0.5 }, v, e, { espejo: false }), { x: 0.5, y: 0.5 });
  casi(videoAEscena({ x: 0.1, y: 0.9 }, v, e, { espejo: false }), { x: 0, y: 1 });
  // Video vertical en escena apaisada: se recorta arriba y abajo
  const r = videoAEscena({ x: 0.5, y: 0.25 }, { ancho: 480, alto: 640 }, e, { espejo: false, zoom: 1 });
  casi(r, { x: 0.5, y: (300 - 640 * (400 / 480)) / 2 / 300 + (0.25 * 640 * (400 / 480)) / 300 });
});

// ---------- Ritmo adaptativo ----------
const correr = (e: EstadoRitmo, ms: number, fpsUi: number, desde: number, hasta: number) => {
  for (let t = desde; t <= hasta; t += 33) e = siguienteRitmo(e, { msInferencia: ms, fpsUi, ahora: t });
  return e;
};

test("ritmo: empieza a 30 por segundo con 320 px; un pico corto no lo baja", () => {
  assert.deepEqual(NIVELES[0], { fps: 30, ancho: 320 });
  const e = correr(ritmoInicial(), 40, 60, 0, 1000); // 40 ms × 30 = 120 % del hilo, pero solo 1 s
  assert.equal(e.nivel, 0);
  assert.equal(correr(e, 8, 60, 1033, 1500).malDesde, null, "si se recupera, se olvida");
});

test("ritmo: baja si la inferencia ocupa demasiado o la interfaz cae, y sube al recuperarse", () => {
  let e = correr(ritmoInicial(), 25, 60, 0, 1600); // 25 × 30 = 75 % del hilo
  assert.equal(e.nivel, 1);
  e = correr(ritmoInicial(), 5, 30, 0, 1600); // inferencia rápida, pero la interfaz a 30 fps
  assert.equal(e.nivel, 1);
  // Con un equipo muy lento llega al último nivel y no pasa de ahí
  e = correr(ritmoInicial(), 200, 20, 0, 20_000);
  assert.equal(e.nivel, NIVELES.length - 1);
  // Al recuperarse: tras 4 s buenos sube un nivel
  e = correr({ nivel: 2, malDesde: null, bienDesde: null }, 6, 60, 0, RITMO.msParaSubir - 100);
  assert.equal(e.nivel, 2);
  e = correr(e, 6, 60, RITMO.msParaSubir, RITMO.msParaSubir + 200);
  assert.equal(e.nivel, 1);
  assert.ok(carga(6, 0) < RITMO.cargaBuena);
});

// ---------- Seguimiento ----------
const det = (x: number, y: number, forma: Forma = {}): Deteccion => {
  const m = mano(forma, 1, x - 0.44, y - 0.52);
  return { mano: m, aspecto: 1, cursor: { x: m[8].x, y: m[8].y }, puntos: m };
};

test("seguimiento: cada mano conserva su id aunque el detector cambie el orden", () => {
  const s = new Seguimiento();
  const a = s.actualizar([det(0.2, 0.5), det(0.8, 0.5)], 0);
  const b = s.actualizar([det(0.81, 0.5), det(0.21, 0.5)], 33);
  const porId = (ps: typeof a) => Object.fromEntries(ps.map((p) => [p.id, p.x]));
  const ia = porId(a);
  const ib = porId(b);
  for (const id of Object.keys(ia)) assert.ok(Math.abs(ia[id] - ib[id]) < 0.05, `${id} saltó de ${ia[id]} a ${ib[id]}`);
  assert.equal(b.length, 2);
});

test("seguimiento: un cuadro perdido no corta el pellizco; una mano ausente se suelta tras la gracia", () => {
  const s = new Seguimiento();
  const p1 = s.actualizar([det(0.5, 0.5, { pinza: true })], 0);
  assert.equal(p1[0].activo, true);
  assert.equal(p1[0].fuente, "mano");
  const p2 = s.actualizar([], 50);
  assert.equal(p2.length, 1, "dentro de la gracia sigue ahí");
  assert.equal(p2[0].activo, true);
  assert.equal(s.actualizar([], MS_GRACIA + 10).length, 0, "pasada la gracia se suelta");
});

test("seguimiento: el puño no cuenta como pellizco aunque el pulgar toque el índice", () => {
  const s = new Seguimiento();
  const [p] = s.actualizar([det(0.5, 0.5, { doblados: [true, true, true, true], pulgarSobreDedos: true })], 0);
  assert.equal(p.gesto, "puno");
  assert.equal(p.activo, false);
});

// ---------- Archivos servidos desde nuestro dominio ----------
test("recursos: versión instalada, tamaño del wasm y hash del modelo coinciden con recursos.ts", () => {
  const raiz = new URL("../../", import.meta.url);
  const pkg = JSON.parse(readFileSync(new URL("node_modules/@mediapipe/tasks-vision/package.json", raiz), "utf8"));
  assert.equal(pkg.version, VERSION_MEDIAPIPE);
  for (const v of Object.values(WASM)) assert.equal(statSync(new URL(`node_modules/@mediapipe/tasks-vision/wasm/${v.binario}`, raiz)).size, v.bytesBinario);
  const modelo = readFileSync(new URL("public/modelos/hand-landmarker-f16-v1/hand_landmarker.task", raiz));
  assert.equal(modelo.length, MODELO.bytes);
  assert.equal(createHash("sha256").update(modelo).digest("hex"), MODELO.sha256);
});

test("ritmo: en el nivel más bajo con la interfaz lenta 3 s, queda agotado", () => {
  let e = { ...ritmoInicial(), nivel: NIVELES.length - 1 };
  e = siguienteRitmo(e, { msInferencia: 400, fpsUi: 17, ahora: 0 });
  assert.equal(e.agotado, false);
  e = siguienteRitmo(e, { msInferencia: 400, fpsUi: 17, ahora: 2000 });
  assert.equal(e.agotado, false);
  e = siguienteRitmo(e, { msInferencia: 400, fpsUi: 17, ahora: 3100 });
  assert.equal(e.agotado, true);
  // Si la interfaz se recupera, deja de estarlo
  e = siguienteRitmo(e, { msInferencia: 400, fpsUi: 50, ahora: 3200 });
  assert.equal(e.agotado, false);
  // En otro nivel, nunca
  let f = ritmoInicial();
  for (let t = 0; t < 1000; t += 100) f = siguienteRitmo(f, { msInferencia: 10, fpsUi: 20, ahora: t });
  assert.equal(f.agotado, false);
});

test("geometría: la mano y el dibujo usan el mismo rectángulo de video", () => {
  const video = { ancho: 640, alto: 480 };
  for (const escena of [{ ancho: 958, alto: 718.5 }, { ancho: 366, alto: 274.5 }, { ancho: 400, alto: 600 }]) {
    for (const zoom of [ZOOM_COMPLETO, ZOOM_ESCENA]) {
      const r = rectVideo(video, escena, zoom);
      // Las esquinas del cuadro caen en las esquinas del rectángulo donde se dibuja
      const a = videoAEscena({ x: 0, y: 0 }, video, escena, { espejo: false, zoom });
      const b = videoAEscena({ x: 1, y: 1 }, video, escena, { espejo: false, zoom });
      assert.ok(Math.abs(a.x * escena.ancho - r.x) < 1e-9 && Math.abs(a.y * escena.alto - r.y) < 1e-9);
      assert.ok(Math.abs(b.x * escena.ancho - (r.x + r.ancho)) < 1e-9 && Math.abs(b.y * escena.alto - (r.y + r.alto)) < 1e-9);
      // En espejo, el dibujo se voltea desde el borde derecho: x → ancho − x
      const m = videoAEscena({ x: 0.2, y: 0.5 }, video, escena, { espejo: true, zoom });
      assert.ok(Math.abs(m.x * escena.ancho - (escena.ancho - (r.x + 0.2 * r.ancho))) < 1e-9);
    }
  }
  // Pantalla ancha: escena con la proporción del video y zoom 1 → el cuadro entero, sin recorte
  const r = rectVideo(video, { ancho: 958, alto: 718.5 }, ZOOM_COMPLETO);
  assert.ok(Math.abs(r.x) < 1e-9 && Math.abs(r.y) < 1e-9 && Math.abs(r.ancho - 958) < 1e-9 && Math.abs(r.alto - 718.5) < 1e-9);
});
