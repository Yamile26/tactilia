// «Recta con la mano»: mínimos cuadrados, error, residuos e interacción.
// Ejecutar: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { crearGrafico } from "../../src/experimentos/recta/grafico.ts";
import { Interaccion, manijaPendiente, MS_PUNO } from "../../src/experimentos/recta/interaccion.ts";
import {
  cercaDelMinimo,
  corte,
  datosEjemplo,
  evaluar,
  M_MAX,
  MAX_PUNTOS,
  minimosCuadrados,
  mse,
  pendienteHacia,
  rectaDesdeMB,
  residuos,
  type Punto,
} from "../../src/experimentos/recta/regresion.ts";
import type { Puntero } from "../../src/manos/puntero.ts";

const casi = (a: number, b: number, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b}`);

test("mínimos cuadrados: recupera una recta exacta y su error es 0", () => {
  const puntos = [0, 1, 2, 3, 4].map((x) => ({ x, y: 2 * x + 1 }));
  const r = minimosCuadrados(puntos)!;
  casi(r.m, 2);
  casi(corte(r), 1);
  casi(mse(puntos, r), 0);
  assert.deepEqual(residuos(puntos, r).map((v) => Math.round(v * 1e9) / 1e9), [0, 0, 0, 0, 0]);
});

test("mínimos cuadrados: pasa por el centro de los datos y ninguna otra recta tiene menos error", () => {
  const puntos = datosEjemplo();
  const r = minimosCuadrados(puntos)!;
  const mx = puntos.reduce((s, p) => s + p.x, 0) / puntos.length;
  const my = puntos.reduce((s, p) => s + p.y, 0) / puntos.length;
  casi(evaluar(r, mx), my);
  const minimo = mse(puntos, r);
  for (const dm of [-0.3, -0.01, 0.01, 0.3])
    for (const db of [-0.5, -0.01, 0, 0.01, 0.5]) {
      const otra = { px: 0, py: corte(r) + db, m: r.m + dm };
      assert.ok(mse(puntos, otra) >= minimo, `m${dm} b${db}`);
    }
});

test("error cuadrático medio: el promedio de los residuos al cuadrado", () => {
  const puntos: Punto[] = [
    { x: 0, y: 1 },
    { x: 2, y: 1 },
    { x: 4, y: 7 },
  ];
  const r = { px: 0, py: 0, m: 1 }; // y = x
  assert.deepEqual(residuos(puntos, r), [1, -1, 3]);
  casi(mse(puntos, r), (1 + 1 + 9) / 3);
  assert.equal(mse([], r), 0);
});

test("mínimos cuadrados: sin dos x distintas no hay recta", () => {
  assert.equal(minimosCuadrados([]), null);
  assert.equal(minimosCuadrados([{ x: 1, y: 1 }]), null);
  assert.equal(minimosCuadrados([{ x: 3, y: 1 }, { x: 3, y: 5 }]), null);
});

test("pendiente hacia un punto: limitada y estable en la vertical", () => {
  casi(pendienteHacia({ x: 5, y: 5 }, { x: 7, y: 6 }, 0), 0.5);
  assert.equal(pendienteHacia({ x: 5, y: 5 }, { x: 5.01, y: 9 }, 0), M_MAX);
  assert.equal(pendienteHacia({ x: 5, y: 5 }, { x: 5.01, y: 1 }, 0), -M_MAX);
  assert.equal(pendienteHacia({ x: 5, y: 5 }, { x: 5, y: 5 }, 0.7), 0.7, "el mismo punto no cambia la pendiente");
  assert.ok(cercaDelMinimo(1.2, 1) && !cercaDelMinimo(1.5, 1) && cercaDelMinimo(0.09, 0));
});

// ---------- Interacción ----------
const g = crearGrafico(342, 270);
/** Un puntero en coordenadas de datos */
const en = (id: string, x: number, y: number, activo: boolean, extra: Partial<Puntero> = {}): Puntero => {
  const px = g.aPx({ x, y });
  return { id, x: px.x / g.ancho, y: px.y / g.alto, activo, fuente: "tactil", ...extra };
};

test("puntos: tocar pone un punto; tocar sobre él lo quita; hay un máximo", () => {
  const i = new Interaccion();
  let ev = i.procesar([en("a", 3, 4, true)], g, 0);
  assert.deepEqual(ev, [{ tipo: "punto", total: 1, quitado: false }]);
  casi(i.puntos[0].x, 3, 0.01);
  casi(i.puntos[0].y, 4, 0.01);
  i.procesar([en("a", 3, 4, true)], g, 16); // mantener apoyado no pone más
  i.procesar([], g, 32);
  assert.equal(i.puntos.length, 1);
  ev = i.procesar([en("b", 3.1, 4.1, true)], g, 48);
  assert.deepEqual(ev, [{ tipo: "punto", total: 0, quitado: true }]);
  i.procesar([], g, 60);
  for (let k = 0; k < MAX_PUNTOS; k++) i.ponerPunto({ x: k / 3, y: 1 });
  ev = i.procesar([en("c", 9, 9, true)], g, 70);
  assert.deepEqual(ev, [{ tipo: "lleno" }]);
});

test("recta: un dedo fija el punto por el que pasa y otro la pendiente; al soltar se avisa una vez", () => {
  const i = new Interaccion();
  i.cambiarModo("recta");
  i.procesar([en("a", 2, 3, true)], g, 0);
  casi(evaluar(i.recta, 2), 3, 0.02);
  i.procesar([en("a", 2, 3, true), en("b", 8, 6, true)], g, 16);
  casi(evaluar(i.recta, 2), 3, 0.02);
  casi(evaluar(i.recta, 8), 6, 0.02);
  casi(i.recta.m, 0.5, 0.01);
  const ev = i.procesar([], g, 32);
  assert.deepEqual(ev, [
    { tipo: "recta_soltada", fuente: "tactil" },
    { tipo: "recta_soltada", fuente: "tactil" },
  ]);
  assert.equal(i.movida, true);
});

test("recta: con un solo puntero, agarrar la manija de la pendiente gira la recta sin moverla", () => {
  const i = new Interaccion();
  i.cambiarModo("recta");
  const m = manijaPendiente(i.recta, g);
  i.procesar([en("a", m.x, m.y, true)], g, 0);
  assert.equal(i.agarreDe("a"), "pendiente");
  i.procesar([en("a", 8, 8, true)], g, 16);
  casi(i.recta.px, 5);
  casi(i.recta.py, 5);
  casi(i.recta.m, 1, 0.01);
});

test("mano: un puño sostenido 1 s cambia de modo, una sola vez por puño", () => {
  const i = new Interaccion();
  const puno = (t: number) => i.procesar([en("m", 5, 5, false, { fuente: "mano", gesto: "puno" })], g, t);
  assert.deepEqual(puno(0), []);
  assert.deepEqual(puno(MS_PUNO - 10), []);
  assert.deepEqual(puno(MS_PUNO), [{ tipo: "modo", modo: "recta" }]);
  assert.deepEqual(puno(MS_PUNO * 3), [], "sigue en puño: no vuelve a cambiar");
  i.procesar([en("m", 5, 5, false, { fuente: "mano", gesto: "palma" })], g, MS_PUNO * 3 + 10);
  puno(MS_PUNO * 4);
  assert.deepEqual(puno(MS_PUNO * 5), [{ tipo: "modo", modo: "puntos" }]);
});

test("gráfico: ida y vuelta entre datos y escena; la manija queda dentro del área", () => {
  const p = g.aPx({ x: 7, y: 2 });
  const d = g.aDatos(p.x / g.ancho, p.y / g.alto);
  casi(d.x, 7);
  casi(d.y, 2);
  for (const r of [
    { px: 9.5, py: 9.5, m: 1 },
    { px: 0.2, py: 9, m: -3 },
    { px: 5, py: 5, m: 10 },
  ]) {
    const q = g.aPx(manijaPendiente(r, g));
    assert.ok(q.x >= g.area.x - 1e-6 && q.x <= g.area.x + g.area.ancho + 1e-6, `x ${q.x}`);
  }
});

test("recta desde m y b: es la misma recta, con el pivote cerca del centro", () => {
  for (const [m, b] of [[0.5, 2], [-2, 14], [0, 3], [3, -4]]) {
    const r = rectaDesdeMB(m, b);
    casi(r.m, m);
    casi(corte(r), b, 1e-9);
    assert.ok(r.px >= 0 && r.px <= 10);
  }
});
