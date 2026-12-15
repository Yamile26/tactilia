// «Bajar la montaña»: paisajes, gradientes, descenso, tasa, mapa y control.
// Ejecutar: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { Control, MS_PALMA, MS_PUNO } from "../../src/experimentos/descenso/control.ts";
import {
  avanzar,
  diagnosticar,
  dondeTermino,
  fraccionDesdeTasa,
  MANOS,
  MAX_PASOS,
  nuevoRecorrido,
  paso,
  redondearTasa,
  simular,
  TASA,
  tasaDesdeFraccion,
  tasaDesdeManos,
} from "../../src/experimentos/descenso/descenso.ts";
import { altura, BANDAS, colorDeAltura, COLORES_MAPA, crearMapa, pintarPaisaje } from "../../src/experimentos/descenso/mapa.ts";
import { DOMINIO, gradienteNumerico, LAMBDA, normaGradiente, PAISAJES, type Punto } from "../../src/experimentos/descenso/paisajes.ts";
import type { Puntero } from "../../src/manos/puntero.ts";

const casi = (a: number, b: number, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b} (tol ${tol})`);

/** Generador pseudoaleatorio determinista (mulberry32) */
function azar(semilla: number) {
  let s = semilla >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const puntoAlAzar = (r: () => number): Punto => ({
  a: DOMINIO.aMin + r() * (DOMINIO.aMax - DOMINIO.aMin),
  b: DOMINIO.bMin + r() * (DOMINIO.bMax - DOMINIO.bMin),
});

for (const nivel of [1, 2] as const) {
  const P = PAISAJES[nivel];

  test(`nivel ${nivel}: el gradiente analítico coincide con el numérico en 500 puntos`, () => {
    const r = azar(nivel * 7);
    let peor = 0;
    for (let i = 0; i < 500; i++) {
      const p = puntoAlAzar(r);
      const g = P.gradiente(p);
      const n = gradienteNumerico((q) => P.error(q), p);
      const escala = Math.max(1, normaGradiente(g));
      peor = Math.max(peor, Math.abs(g.da - n.da) / escala, Math.abs(g.db - n.db) / escala);
    }
    assert.ok(peor < 1e-6, `diferencia relativa máxima ${peor}`);
  });

  test(`nivel ${nivel}: determinista (mismo punto, mismo valor)`, () => {
    const p = { a: 0.3, b: -1.7 };
    assert.equal(P.error(p), P.error({ ...p }));
    assert.deepEqual(P.gradiente(p), P.gradiente({ ...p }));
    assert.deepEqual(simular(P, P.inicio, 0.2).camino, simular(P, P.inicio, 0.2).camino);
  });

  test(`nivel ${nivel}: los mínimos declarados son puntos de gradiente ~0, con su error, y el global es el más bajo`, () => {
    for (const m of P.minimos) {
      assert.ok(normaGradiente(P.gradiente(m.p)) < 2e-3, `gradiente en ${JSON.stringify(m.p)}: ${normaGradiente(P.gradiente(m.p))}`);
      casi(P.error(m.p), m.error, 2e-4);
    }
    const global = P.minimos.filter((m) => m.global);
    assert.equal(global.length, 1);
    assert.equal(P.minimos[0].global, true, "el global va primero");
    assert.ok(P.minimos.every((m) => m.error >= global[0].error));
    assert.ok(global[0].error >= 0, "el error nunca es negativo");
  });

  test(`nivel ${nivel}: no hay otros mínimos que los declarados (descenso desde 300 inicios)`, () => {
    const r = azar(100 + nivel);
    for (let i = 0; i < 300; i++) {
      const fin = simular(P, puntoAlAzar(r), 0.1);
      if (fin.final !== "fondo") continue;
      assert.ok(dondeTermino(P, fin), `terminó en un mínimo no declarado: ${JSON.stringify(fin.camino.at(-1))}`);
    }
  });
}

test("nivel 1: un solo mínimo, en el centro del cuenco, con error 0", () => {
  const P = PAISAJES[1];
  assert.equal(P.minimos.length, 1);
  casi(P.error(P.minimos[0].p), 0);
  // El error crece al alejarse en cualquier dirección (convexo)
  const r = azar(3);
  for (let i = 0; i < 200; i++) {
    const p = puntoAlAzar(r);
    const q = puntoAlAzar(r);
    const medio = { a: (p.a + q.a) / 2, b: (p.b + q.b) / 2 };
    assert.ok(P.error(medio) <= (P.error(p) + P.error(q)) / 2 + 1e-12, "convexo");
  }
});

test("nivel 2: tres mínimos, dos locales", () => {
  assert.equal(PAISAJES[2].minimos.length, 3);
  assert.equal(PAISAJES[2].minimos.filter((m) => !m.global).length, 2);
});

test("un paso es punto − tasa × gradiente", () => {
  const P = PAISAJES[1];
  const p = { a: -1, b: 2 };
  const g = P.gradiente(p);
  const q = paso(P, p, 0.3);
  casi(q.a, p.a - 0.3 * g.da);
  casi(q.b, p.b - 0.3 * g.db);
  assert.ok(P.error(q) < P.error(p), "con una tasa razonable, el error baja");
});

test("nivel 1, tasa normal (0,2): llega al fondo, sin rebotar, con el error bajando en cada paso", () => {
  const P = PAISAJES[1];
  const r = nuevoRecorrido(P, P.inicio, 0.2);
  const vistos = new Set<string>();
  while (!r.final) {
    avanzar(P, r);
    vistos.add(diagnosticar(r));
  }
  assert.equal(r.final, "fondo");
  assert.ok(r.camino.length - 1 < 80, `${r.camino.length - 1} pasos`);
  assert.ok(!vistos.has("rebota"));
  for (let i = 1; i < r.errores.length; i++) assert.ok(r.errores[i] <= r.errores[i - 1] + 1e-12, `subió en el paso ${i}`);
  assert.equal(dondeTermino(P, r)?.global, true);
});

test("nivel 1, tasa demasiado alta: rebota y se sale del mapa (diverge)", () => {
  const P = PAISAJES[1];
  const limite = 2 / LAMBDA.empinada; // por encima de esto, diverge
  for (const tasa of [0.9, 1, 1.3]) {
    assert.ok(tasa > limite);
    const r = nuevoRecorrido(P, P.inicio, tasa);
    const vistos = new Set<string>();
    while (!r.final) {
      avanzar(P, r);
      vistos.add(diagnosticar(r));
    }
    assert.equal(r.final, "fuera", `tasa ${tasa}`);
    assert.ok(r.camino.length - 1 >= 4, `tasa ${tasa}: se ve rebotar unos pasos antes de salirse (${r.camino.length - 1})`);
    assert.ok(vistos.has("rebota"), `tasa ${tasa}: avisa que rebota antes`);
    assert.ok(r.errores.at(-1)! > r.errores[0], "termina más arriba de donde empezó");
  }
  assert.equal(simular(P, P.inicio, TASA.max).final, "fuera", "la tasa máxima diverge");
});

test("nivel 1, tasa muy baja: avanza apenas y se acaban los pasos", () => {
  const P = PAISAJES[1];
  const r = nuevoRecorrido(P, P.inicio, TASA.min);
  const vistos = new Set<string>();
  while (!r.final) {
    avanzar(P, r);
    vistos.add(diagnosticar(r));
  }
  assert.equal(r.final, "pasos");
  assert.equal(r.camino.length - 1, MAX_PASOS);
  assert.ok(vistos.has("lenta"));
});

test("nivel 2: desde el inicio cae en un mínimo local; desde otro lado, en el global", () => {
  const P = PAISAJES[2];
  for (const tasa of [0.05, 0.2, 0.45]) {
    const r = simular(P, P.inicio, tasa);
    assert.equal(r.final, "fondo");
    assert.equal(dondeTermino(P, r)?.global, false, `tasa ${tasa}: atascada en un mínimo local`);
  }
  const r = simular(P, { a: 3.2, b: 1.5 }, 0.2);
  assert.equal(dondeTermino(P, r)?.global, true);
});

test("nivel 2, tasa alta: rebota sin asentarse", () => {
  const P = PAISAJES[2];
  const r = nuevoRecorrido(P, P.inicio, 1);
  const vistos = new Set<string>();
  while (!r.final) {
    avanzar(P, r);
    vistos.add(diagnosticar(r));
  }
  assert.ok(vistos.has("rebota"));
  assert.notEqual(r.final, "fondo");
});

test("tasa: escala logarítmica de ida y vuelta, límites y redondeo", () => {
  casi(tasaDesdeFraccion(0), TASA.min);
  casi(tasaDesdeFraccion(1), TASA.max);
  casi(tasaDesdeFraccion(0.5), Math.sqrt(TASA.min * TASA.max));
  for (const t of [0.01, 0.05, 0.2, 0.8, 2]) casi(tasaDesdeFraccion(fraccionDesdeTasa(t)), t, 1e-12);
  assert.equal(tasaDesdeFraccion(-3), TASA.min);
  assert.equal(tasaDesdeFraccion(9), TASA.max);
  assert.equal(redondearTasa(0.2345), 0.23);
  assert.equal(redondearTasa(0.01234), 0.012);
  assert.equal(redondearTasa(1.456), 1.5);
  assert.equal(redondearTasa(50), TASA.max);
});

test("dos manos: separadas = tasa alta; juntas = baja; el aspecto cuenta", () => {
  const cerca = tasaDesdeManos({ x: 0.45, y: 0.5 }, { x: 0.55, y: 0.5 });
  const lejos = tasaDesdeManos({ x: 0.1, y: 0.5 }, { x: 0.9, y: 0.5 });
  assert.equal(cerca, TASA.min);
  assert.equal(lejos, TASA.max);
  const medio = tasaDesdeManos({ x: 0.3, y: 0.5 }, { x: 0.3 + (MANOS.cerca + MANOS.lejos) / 2, y: 0.5 });
  casi(medio, Math.sqrt(TASA.min * TASA.max), 1e-9);
  // Separadas en vertical la misma distancia física: misma tasa
  const h = tasaDesdeManos({ x: 0.2, y: 0.5 }, { x: 0.5, y: 0.5 }, 4 / 3);
  const v = tasaDesdeManos({ x: 0.5, y: 0.1 }, { x: 0.5, y: 0.1 + 0.3 * (4 / 3) }, 4 / 3);
  casi(h, v, 1e-9);
});

test("mapa: parámetros ↔ px de ida y vuelta; esquinas del dominio", () => {
  const m = crearMapa(400, 300);
  const p = { a: 1.25, b: -2 };
  const px = m.aPx(p);
  const q = m.aParametros(px.x / 400, px.y / 300);
  casi(q.a, p.a, 1e-9);
  casi(q.b, p.b, 1e-9);
  const sup = m.aPx({ a: DOMINIO.aMin, b: DOMINIO.bMax });
  casi(sup.x, m.area.x);
  casi(sup.y, m.area.y);
  assert.ok(m.dentro(px.x / 400, px.y / 300));
  assert.ok(!m.dentro(0.01, 0.99));
});

test("color: alturas 0–1, monótonas, paradas en los extremos", () => {
  for (const nivel of [1, 2] as const) {
    const P = PAISAJES[nivel];
    assert.equal(altura(P, P.minimos[0].error), 0);
    assert.equal(altura(P, P.techo * 10), 1);
    assert.ok(altura(P, P.techo / 2) > altura(P, P.techo / 4));
  }
  const hex = (c: number[]) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
  assert.equal(hex(colorDeAltura(0)), COLORES_MAPA[0]);
  assert.equal(hex(colorDeAltura(1)), COLORES_MAPA.at(-1));
});

test("pintarPaisaje: búfer del tamaño pedido, opaco, con líneas de contorno y más claro arriba", () => {
  const P = PAISAJES[1];
  const w = 160;
  const h = 120;
  const t0 = performance.now();
  const d = pintarPaisaje(P, w, h, "#0d1033");
  const ms = performance.now() - t0;
  assert.equal(d.length, w * h * 4);
  for (let i = 3; i < d.length; i += 4) assert.equal(d[i], 255);
  const brillo = (x: number, y: number) => d[(y * w + x) * 4] + d[(y * w + x) * 4 + 1] + d[(y * w + x) * 4 + 2];
  // El mínimo (1, 0) cae en el píxel (90, 60): más oscuro que una esquina
  assert.ok(brillo(90, 60) < brillo(2, 2));
  // Determinista
  assert.deepEqual(pintarPaisaje(P, w, h, "#0d1033"), d);
  // Las bandas producen líneas (píxeles distintos de su color puro): al menos BANDAS / 2 cambios en una fila
  let cambios = 0;
  for (let x = 1; x < w; x++) if (Math.floor(altura(P, P.error({ a: -4 + (x * 8) / w, b: 0 })) * BANDAS) !== Math.floor(altura(P, P.error({ a: -4 + ((x - 1) * 8) / w, b: 0 })) * BANDAS)) cambios++;
  assert.ok(cambios >= BANDAS / 2, `${cambios} contornos en una fila`);
  assert.ok(ms < 500, `${ms.toFixed(1)} ms para ${w}×${h}`);
});

// ---------- Control ----------
const mapa = crearMapa(400, 300);
const mano = (x: number, y: number, gesto: Puntero["gesto"], id = "mano-1"): Puntero => ({ id, x, y, activo: gesto === "pellizco", fuente: "mano", gesto });
const dedo = (x: number, y: number, id = "tactil-1"): Puntero => ({ id, x, y, activo: true, fuente: "tactil" });

test("control: el dedo sobre el mapa mueve la bolita; al levantarlo, fin del arrastre", () => {
  const c = new Control();
  const a = c.procesar([dedo(0.5, 0.5)], mapa, 0);
  assert.equal(a[0].tipo, "mover");
  assert.ok(c.agarrada());
  const p = (a[0] as { p: Punto }).p;
  const esperado = mapa.aParametros(0.5, 0.5);
  casi(p.a, esperado.a);
  const b = c.procesar([], mapa, 10);
  assert.deepEqual(b, [{ tipo: "fin_arrastre", fuente: "tactil" }]);
  assert.ok(!c.agarrada());
});

test("control: un dedo fuera del mapa (lejos) no agarra; arrastrado fuera, la bolita queda en el borde", () => {
  const c = new Control();
  assert.deepEqual(c.procesar([dedo(0.01, 0.99)], mapa, 0), []);
  c.procesar([dedo(0.5, 0.5, "tactil-2")], mapa, 0);
  const a = c.procesar([dedo(1, 0, "tactil-2")], mapa, 10);
  const p = (a[0] as { p: Punto }).p;
  assert.deepEqual(p, { a: DOMINIO.aMax, b: DOMINIO.bMax });
});

test("control: pellizco arrastra; palma sostenida suelta una vez; puño sostenido pausa", () => {
  const c = new Control();
  assert.equal(c.procesar([mano(0.5, 0.5, "pellizco")], mapa, 0)[0].tipo, "mover");
  assert.deepEqual(c.procesar([mano(0.5, 0.5, "ninguno")], mapa, 50), [{ tipo: "fin_arrastre", fuente: "mano" }]);
  assert.deepEqual(c.procesar([mano(0.5, 0.5, "palma")], mapa, 100), []);
  assert.deepEqual(c.procesar([mano(0.5, 0.5, "palma")], mapa, 100 + MS_PALMA - 1), []);
  assert.ok(c.progresoGesto(100 + MS_PALMA / 2)!.t > 0.4);
  assert.deepEqual(c.procesar([mano(0.5, 0.5, "palma")], mapa, 100 + MS_PALMA), [{ tipo: "soltar" }]);
  assert.deepEqual(c.procesar([mano(0.5, 0.5, "palma")], mapa, 2000), [], "una vez por gesto");
  c.procesar([mano(0.5, 0.5, "puno")], mapa, 3000);
  assert.deepEqual(c.procesar([mano(0.5, 0.5, "puno")], mapa, 3000 + MS_PUNO), [{ tipo: "pausar" }]);
  // Palma interrumpida antes de tiempo: no suelta
  c.procesar([mano(0.5, 0.5, "palma")], mapa, 5000);
  c.procesar([mano(0.5, 0.5, "ninguno")], mapa, 5200);
  assert.deepEqual(c.procesar([mano(0.5, 0.5, "palma")], mapa, 5300), []);
  assert.deepEqual(c.procesar([mano(0.5, 0.5, "palma")], mapa, 5300 + MS_PALMA - 50), []);
});

test("control: dos manos dan la tasa y no agarran ni hacen gestos", () => {
  const c = new Control();
  const a = c.procesar([mano(0.2, 0.5, "pellizco", "mano-1"), mano(0.8, 0.5, "palma", "mano-2")], mapa, 0);
  assert.equal(a.length, 1);
  assert.equal(a[0].tipo, "tasa");
  assert.ok(c.dosManos);
  const b = c.procesar([mano(0.2, 0.5, "pellizco", "mano-1"), mano(0.8, 0.5, "palma", "mano-2")], mapa, MS_PALMA * 3);
  assert.ok(!b.some((x) => x.tipo === "soltar" || x.tipo === "mover"));
  const lejos = (a[0] as { tasa: number }).tasa;
  const cerca = (c.procesar([mano(0.45, 0.5, "ninguno", "mano-1"), mano(0.55, 0.5, "ninguno", "mano-2")], mapa, 9000)[0] as { tasa: number }).tasa;
  assert.ok(lejos > cerca);
});
