// Quiz (barajar y puntuar), utm_source y el documento de feedback. Ejecutar: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { barajar, PREGUNTAS, puntuar } from "../../src/quiz/preguntas.ts";
import { documentoFeedback, MAX_COMENTARIO, nuevoIdFeedback } from "../../src/servicios/documentoFeedback.ts";
import { fuenteDeLaUrl } from "../../src/servicios/utm.ts";

/** Opciones por pregunta: 3, salvo «Recta con la mano» y «Bajar la montaña», con 4 */
const OPCIONES: Record<string, number> = { linear_regression: 4, gradient_descent: 4 };

test("cada módulo tiene 3 preguntas (de 3 o 4 opciones), con la correcta entre ellas y una explicación", () => {
  for (const [modulo, ps] of Object.entries(PREGUNTAS)) {
    const n = OPCIONES[modulo] ?? 3;
    assert.equal(ps.length, 3, modulo);
    // La correcta no siempre en el mismo lugar de la lista
    if (n === 4) assert.ok(new Set(ps.map((p) => p.opciones.findIndex((o) => o.id === p.correcta))).size > 1, modulo);
    for (const p of ps) {
      assert.equal(p.opciones.length, n, p.id);
      assert.ok(p.opciones.some((o) => o.id === p.correcta), p.id);
      assert.ok(p.explicacion.length > 20, p.id);
      assert.equal(new Set(p.opciones.map((o) => o.id)).size, n, p.id);
    }
  }
});

test("barajar: no pierde ni repite opciones, y cambia el orden según el azar", () => {
  const lista = ["a", "b", "c"];
  const ordenes = new Set<string>();
  let semilla = 1;
  const azar = () => ((semilla = (semilla * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 60; i++) {
    const r = barajar(lista, azar);
    assert.deepEqual([...r].sort(), lista);
    ordenes.add(r.join(""));
  }
  assert.equal(ordenes.size, 6, "salen las 6 permutaciones");
  assert.deepEqual(lista, ["a", "b", "c"], "no toca la original");
});

test("puntuar cuenta los aciertos; lo no respondido no suma", () => {
  const ps = PREGUNTAS.knn;
  assert.equal(puntuar(ps, { compara: "a", k1: "a", postura: "b" }), 3);
  assert.equal(puntuar(ps, { compara: "b", k1: "a" }), 1);
  assert.equal(puntuar(ps, {}), 0);
});

test("utm_source: se toma limpio y se rechaza lo raro", () => {
  assert.equal(fuenteDeLaUrl("?utm_source=share"), "share");
  assert.equal(fuenteDeLaUrl("?a=1&utm_source=WhatsApp"), "whatsapp");
  assert.equal(fuenteDeLaUrl("?utm_source=<script>"), null);
  assert.equal(fuenteDeLaUrl("?utm_source=" + "x".repeat(41)), null);
  assert.equal(fuenteDeLaUrl(""), null);
});

test("documento de feedback: rating entero 1–5, comentario ≤ 500 y opcional (como exigen las reglas)", () => {
  assert.deepEqual(documentoFeedback({ modulo: "knn", rating: 4, comentario: "  bien  " }), { modulo: "knn", rating: 4, comentario: "bien" });
  assert.deepEqual(documentoFeedback({ modulo: "knn", rating: 5, comentario: "   " }), { modulo: "knn", rating: 5 });
  assert.equal(documentoFeedback({ modulo: "knn", rating: 3, comentario: "x".repeat(800) }).comentario?.length, MAX_COMENTARIO);
  assert.throws(() => documentoFeedback({ modulo: "knn", rating: 0, comentario: "" }));
  assert.throws(() => documentoFeedback({ modulo: "knn", rating: 6, comentario: "" }));
  assert.ok(Number.isInteger(documentoFeedback({ modulo: "knn", rating: 4.2, comentario: "" }).rating));
});

test("id de feedback: 20 caracteres alfanuméricos y distintos", () => {
  const ids = new Set(Array.from({ length: 200 }, nuevoIdFeedback));
  assert.equal(ids.size, 200);
  for (const id of ids) assert.match(id, /^[A-Za-z0-9]{20}$/);
});
