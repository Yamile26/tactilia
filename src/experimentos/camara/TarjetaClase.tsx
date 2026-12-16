import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

export const MAX_EJEMPLOS = 30;
/** Una pulsación más corta que esto no es «mantener»: lanza una ráfaga */
const TOQUE_CORTO_MS = 300;

export interface Ejemplo {
  id: number;
  /** Vector de MobileNet (256 números). Solo en memoria. */
  vector: Float32Array;
  /** Miniatura en data URL. Solo en memoria. */
  miniatura: string;
}

export interface Clase {
  id: string;
  letra: string;
  nombre: string;
  ejemplos: Ejemplo[];
}

export const nombreDe = (c: Clase) => c.nombre.trim() || `Clase ${c.letra}`;

interface Props {
  clase: Clase;
  /** Esta clase se está enseñando ahora */
  ensenando: boolean;
  /** Se puede enseñar (cámara y modelo listos) */
  disponible: boolean;
  puedeBorrar: boolean;
  alRenombrar(nombre: string): void;
  /** Empieza a capturar; `rafaga` = captura unos segundos sola (sin mantener) */
  alEmpezar(rafaga: boolean): void;
  alTerminar(): void;
  alBorrar(): void;
  /** Marca para la guía (data-mision del botón de enseñar) */
  marcaMision?: string;
}

/**
 * Una clase: nombre editable, botón «Mantén pulsado para enseñar» y las
 * miniaturas de sus ejemplos. Se mantiene con el dedo, el ratón o la barra
 * espaciadora. Un toque corto (menos de 0,3 s) o un clic sin pulsación previa
 * (lectores de pantalla, acceso por switch) captura una ráfaga de unos
 * segundos: así no hace falta poder mantener.
 */
export function TarjetaClase({ clase, ensenando, disponible, puedeBorrar, alRenombrar, alEmpezar, alTerminar, alBorrar, marcaMision }: Props) {
  const presionado = useRef(false); // hubo pointerdown/keydown antes del clic
  const desde = useRef(0); // cuándo empezó la pulsación
  const nombre = nombreDe(clase);
  const n = clase.ejemplos.length;
  const llena = n >= MAX_EJEMPLOS;
  const inactivo = !disponible || llena;

  const empezar = () => {
    presionado.current = true;
    desde.current = performance.now();
    if (!inactivo) alEmpezar(false);
  };
  /** Fin de una pulsación: si fue corta, sigue sola como ráfaga */
  const soltar = () => {
    if (!presionado.current) return;
    presionado.current = false;
    if (inactivo) return;
    if (performance.now() - desde.current < TOQUE_CORTO_MS) alEmpezar(true);
    else alTerminar();
  };
  const cancelar = () => {
    presionado.current = false;
    clicSinPresion.current = true;
    if (ensenando) alTerminar();
  };
  const clicSinPresion = useRef(true);
  const alPresionar = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    clicSinPresion.current = false;
    e.currentTarget.setPointerCapture(e.pointerId);
    empezar();
  };
  const alTecla = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== " " && e.key !== "Enter") return;
    e.preventDefault(); // sin clic sintético: el clic es para la ráfaga
    clicSinPresion.current = false;
    if (!e.repeat) empezar();
  };
  const alSoltarTecla = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== " " && e.key !== "Enter") return;
    e.preventDefault();
    clicSinPresion.current = true; // el teclado no genera clic: se rearma aquí
    soltar();
  };
  const alClic = () => {
    // Clic sin pulsación previa (lector de pantalla, switch): ráfaga
    if (clicSinPresion.current && !inactivo) alEmpezar(true);
    clicSinPresion.current = true;
  };

  const idAyuda = `ayuda-${clase.id}`;
  return (
    <li className="panel clase" data-ensenando={ensenando || undefined}>
      <div className="clase__cabecera">
        <span className="clase__letra" aria-hidden="true">
          {clase.letra}
        </span>
        <label className="solo-lector" htmlFor={`nombre-${clase.id}`}>
          Nombre de la clase {clase.letra}
        </label>
        <input
          id={`nombre-${clase.id}`}
          className="clase__nombre"
          type="text"
          value={clase.nombre}
          maxLength={24}
          autoComplete="off"
          spellCheck={false}
          placeholder={`Clase ${clase.letra}`}
          onChange={(e) => alRenombrar(e.target.value)}
        />
      </div>

      <button
        className="boton clase__ensenar"
        type="button"
        data-mision={marcaMision}
        aria-disabled={inactivo || undefined}
        aria-describedby={idAyuda}
        data-activo={ensenando || undefined}
        onPointerDown={alPresionar}
        onPointerUp={soltar}
        onPointerCancel={cancelar}
        onLostPointerCapture={soltar}
        onKeyDown={alTecla}
        onKeyUp={alSoltarTecla}
        onBlur={cancelar}
        onClick={alClic}
        onContextMenu={(e) => e.preventDefault()}
      >
        {llena ? "Clase llena" : ensenando ? "Enseñando…" : "Mantén pulsado para enseñar"}
      </button>
      <p className="clase__ayuda" id={idAyuda}>
        <span className="mono clase__contador">
          {n}/{MAX_EJEMPLOS}
        </span>{" "}
        {llena
          ? "ejemplos: ya no caben más."
          : !disponible
            ? "ejemplos. Espera a que la cámara y el modelo estén listos."
            : "ejemplos. Unos 5 por segundo mientras mantienes pulsado (o la barra espaciadora). Un toque corto captura unos 2 segundos."}
      </p>

      {n > 0 && <Miniaturas ejemplos={clase.ejemplos} etiqueta={`${n} ejemplos de ${nombre}`} />}

      {puedeBorrar && (
        <button className="boton boton--secundario boton--compacto clase__borrar" type="button" onClick={alBorrar}>
          Borrar {nombre}
        </button>
      )}
    </li>
  );
}

const LADO_MINI = 48;
const FILAS_MINI = 2;

/**
 * Las miniaturas, en dos filas como mucho: así «Mantén pulsado» y «Borrar»
 * no se alejan con 30 ejemplos. Si no caben, se ven las más recientes y una
 * casilla «+N más».
 */
function Miniaturas({ ejemplos, etiqueta }: { ejemplos: Ejemplo[]; etiqueta: string }) {
  const lista = useRef<HTMLUListElement>(null);
  const [columnas, setColumnas] = useState(0);
  useEffect(() => {
    const el = lista.current;
    if (!el) return;
    const medir = () => {
      const hueco = parseFloat(getComputedStyle(el).columnGap) || 0;
      setColumnas(Math.max(1, Math.floor((el.clientWidth + hueco) / (LADO_MINI + hueco))));
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const caben = columnas ? columnas * FILAS_MINI : ejemplos.length;
  const ocultas = ejemplos.length > caben ? ejemplos.length - (caben - 1) : 0;
  const vistas = ocultas ? ejemplos.slice(ocultas) : ejemplos;
  return (
    <ul className="clase__miniaturas" ref={lista} aria-label={etiqueta}>
      {ocultas > 0 && (
        <li className="clase__mas" aria-hidden="true">
          <span>+{ocultas}</span>
          <span>más</span>
        </li>
      )}
      {vistas.map((e) => (
        <li key={e.id}>
          <img src={e.miniatura} alt="" width={LADO_MINI} height={LADO_MINI} />
        </li>
      ))}
    </ul>
  );
}
