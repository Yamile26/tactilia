/** Símbolo del sol, definido una vez y reutilizado con <use> */
export function DefinicionSol() {
  return (
    <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
      <symbol id="sol" viewBox="0 0 28 28">
        <circle cx="14" cy="14" r="4.5" style={{ fill: "var(--sol-nucleo)" }} />
        <path
          d="M14 2v4M14 22v4M2 14h4M22 14h4M5.5 5.5l2.8 2.8M19.7 19.7l2.8 2.8M5.5 22.5l2.8-2.8M19.7 8.3l2.8-2.8"
          style={{ stroke: "var(--c-luz)", strokeWidth: 1.5, strokeLinecap: "round", opacity: "var(--sol-rayos)" }}
        />
      </symbol>
    </svg>
  );
}

export function Sol() {
  return (
    <svg className="sol" aria-hidden="true">
      <use href="#sol" />
    </svg>
  );
}
