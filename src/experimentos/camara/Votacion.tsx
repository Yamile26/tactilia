import type { CSSProperties } from "react";
import { nombreDe, type Clase, type Ejemplo } from "./TarjetaClase";
import type { Votacion } from "./votacion";

export const K_MIN = 1;
export const K_MAX = 10;

const dec = (x: number) => x.toLocaleString("es", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Ganadora y barras de votos por clase */
export function Veredicto({ votacion, clases }: { votacion: Votacion; clases: Clase[] }) {
  const ganadora = clases.find((c) => c.id === votacion.ganadora);
  const conEjemplos = clases.filter((c) => c.id in votacion.votos);
  return (
    <div className="veredicto knn__veredicto">
      <p className="texto-suave" id="titulo-veredicto">
        Lo que cree que es
      </p>
      <p className="veredicto__ganador" aria-labelledby="titulo-veredicto">
        <strong>{ganadora ? nombreDe(ganadora) : "—"}</strong>
      </p>
      <ol className="probabilidades" role="list" aria-label="Votos por clase">
        {conEjemplos.map((c) => {
          const v = votacion.votos[c.id];
          const gana = c.id === votacion.ganadora;
          return (
            <li key={c.id} className={`probabilidad${gana ? " es-ganadora" : ""}`}>
              <span className="probabilidad__etiqueta">
                {/* En la franja del móvil se ve la letra; el nombre queda para el lector */}
                <span className="clase__letra probabilidad__letra" aria-hidden="true">
                  {c.letra}
                </span>
                <span className="probabilidad__nombre">{nombreDe(c)}</span>
                {gana && <span className="solo-lector">, la ganadora</span>}
              </span>
              <span className="probabilidad__barra" aria-hidden="true">
                <span style={{ "--p": `${(v / votacion.k) * 100}%` } as CSSProperties} />
              </span>
              <span className="probabilidad__valor">
                {v}/{votacion.k}
                <span className="solo-lector"> votos</span>
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

interface PropsK {
  k: number;
  ejemplos: number;
  alCambiar(k: number): void;
}

/** Control de k: deslizador de 1 a 10 y botones − y + de 44 px */
export function ControlK({ k, ejemplos, alCambiar }: PropsK) {
  const pct = ((k - K_MIN) / (K_MAX - K_MIN)) * 100;
  return (
    <div className="deslizador knn__k" data-mision="control-k">
      <div className="deslizador__cabecera">
        <label htmlFor="control-k">k: cuántos vecinos votan</label>
        <output className="deslizador__valor" htmlFor="control-k" aria-hidden="true">
          {k}
        </output>
      </div>
      <div className="knn__k-fila">
        <button
          className="boton boton--secundario boton--compacto knn__paso"
          type="button"
          aria-label="Bajar k"
          aria-disabled={k <= K_MIN || undefined}
          onClick={() => k > K_MIN && alCambiar(k - 1)}
        >
          −
        </button>
        <input
          id="control-k"
          type="range"
          min={K_MIN}
          max={K_MAX}
          step={1}
          value={k}
          style={{ "--pct": `${pct}%` } as CSSProperties}
          onChange={(e) => alCambiar(Number(e.target.value))}
        />
        <button
          className="boton boton--secundario boton--compacto knn__paso"
          type="button"
          aria-label="Subir k"
          aria-disabled={k >= K_MAX || undefined}
          onClick={() => k < K_MAX && alCambiar(k + 1)}
        >
          +
        </button>
      </div>
      <div className="deslizador__extremos" aria-hidden="true">
        <span>{K_MIN}</span>
        <span>{K_MAX}</span>
      </div>
      {ejemplos > 0 && ejemplos < k && (
        <p className="knn__nota">
          Solo hay {ejemplos} {ejemplos === 1 ? "ejemplo" : "ejemplos"}: votan todos.
        </p>
      )}
    </div>
  );
}

interface PropsVecinos {
  votacion: Votacion;
  clases: Clase[];
  /** El ejemplo de cada fila del clasificador */
  filas: { clase: Clase; ejemplo: Ejemplo }[];
}

/** Los k vecinos más cercanos, del más parecido al menos: quién votó */
export function Vecinos({ votacion, filas }: PropsVecinos) {
  return (
    <>
      {votacion.empate && (
        <p className="knn__nota">Empate: gana la clase del vecino más cercano. Con k impar hay menos empates.</p>
      )}
      <ol
        className="vecinos"
        data-compacto={votacion.k > 4 || undefined}
        role="list" aria-label={`Los ${votacion.k} vecinos más cercanos, del más parecido al menos`}>
        {votacion.vecinos.map((v, i) => {
          const fila = filas[v.indice];
          if (!fila) return null;
          const gana = v.clase === votacion.ganadora;
          return (
            <li key={fila.ejemplo.id} className="vecino" data-gana={gana || undefined}>
              <span className="vecino__imagen">
                <img src={fila.ejemplo.miniatura} alt="" width={48} height={48} />
                <span className="clase__letra vecino__letra" aria-hidden="true">
                  {fila.clase.letra}
                </span>
              </span>
              <span className="vecino__texto">
                <span className="solo-lector">Vecino {i + 1}: </span>
                <span className="vecino__clase">{nombreDe(fila.clase)}</span>
                <span className="vecino__distancia mono">
                  <span aria-hidden="true">d = </span>
                  <span className="solo-lector">distancia </span>
                  {dec(Math.max(0, v.distancia))}
                </span>
              </span>
            </li>
          );
        })}
      </ol>
    </>
  );
}
