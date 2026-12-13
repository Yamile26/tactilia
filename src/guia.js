// TáctilIA · interacciones de la guía visual
import { movimientoReducido } from "./lib/movimiento.ts";

const vibrar = (ms = 8) => {
  if (navigator.vibrate && !reducirMovimiento()) navigator.vibrate(ms);
};

const reducirMovimiento = movimientoReducido; // respeta también ?motion=

// Bloqueo sin perder el foco: aria-disabled en lugar de disabled
const bloqueado = (boton) => boton.disabled || boton.getAttribute("aria-disabled") === "true";
function bloquear(boton, si) {
  if (si) boton.setAttribute("aria-disabled", "true");
  else boton.removeAttribute("aria-disabled");
  boton.classList.remove("esta-apretado");
}
const anuncioGeneral = document.getElementById("anuncio-general");

// Botones: vibración breve y estado apretado también con teclado.
// Vibra en click y no en pointerdown, que también salta al empezar un scroll.
document.querySelectorAll(".boton").forEach((boton) => {
  boton.addEventListener("click", () => {
    if (!bloqueado(boton)) vibrar();
  });
  boton.addEventListener("keydown", (e) => {
    if ((e.key === " " || e.key === "Enter") && !bloqueado(boton)) boton.classList.add("esta-apretado");
  });
  boton.addEventListener("keyup", () => boton.classList.remove("esta-apretado"));
  boton.addEventListener("blur", () => boton.classList.remove("esta-apretado"));
});

// ---------- Lienzo → matriz ----------
const LADO = 8;
// Desde este valor el número de la celda pasa a texto oscuro.
// scripts/contraste.py lee esta constante para comprobar cada valor.
const UMBRAL_CLARA = 4;
const lienzo = document.getElementById("lienzo");
const ctx = lienzo.getContext("2d", { willReadFrequently: true });
const matriz = document.getElementById("matriz");
const resumen = document.getElementById("resumen-matriz");
const anuncio = document.getElementById("anuncio-matriz");
const tinta = getComputedStyle(document.documentElement).getPropertyValue("--c-acento").trim();

const celdas = Array.from({ length: LADO * LADO }, () => {
  const celda = document.createElement("div");
  celda.className = "matriz__celda es-cero";
  celda.textContent = "0";
  matriz.append(celda);
  return celda;
});

function ajustarLienzo() {
  const ratio = window.devicePixelRatio || 1;
  const { width } = lienzo.getBoundingClientRect();
  const lado = Math.round(width * ratio);
  if (lienzo.width === lado) return;
  // Redimensionar borra el lienzo: copiamos lo dibujado y lo reescalamos
  const copia = document.createElement("canvas");
  copia.width = lienzo.width;
  copia.height = lienzo.height;
  if (copia.width) copia.getContext("2d").drawImage(lienzo, 0, 0);
  lienzo.width = lado;
  lienzo.height = lado;
  if (copia.width) ctx.drawImage(copia, 0, 0, lado, lado);
}

function leerMatriz() {
  const { width, height } = lienzo;
  if (!width) return;
  const datos = ctx.getImageData(0, 0, width, height).data;
  const paso = width / LADO;
  let conTinta = 0;
  for (let fila = 0; fila < LADO; fila++) {
    for (let col = 0; col < LADO; col++) {
      const x0 = Math.floor(col * paso);
      const y0 = Math.floor(fila * paso);
      const x1 = Math.floor((col + 1) * paso);
      const y1 = Math.floor((fila + 1) * paso);
      let suma = 0;
      let n = 0;
      // Muestreo cada 2 px: suficiente para un promedio y mucho más rápido
      for (let y = y0; y < y1; y += 2) {
        for (let x = x0; x < x1; x += 2) {
          suma += datos[(y * width + x) * 4 + 3];
          n++;
        }
      }
      const v = n ? suma / n / 255 : 0;
      const valor = Math.min(9, Math.round(v * 9 * 1.6));
      const celda = celdas[fila * LADO + col];
      celda.textContent = valor;
      celda.style.setProperty("--v", (valor / 9).toFixed(2));
      celda.classList.toggle("es-cero", valor === 0);
      celda.classList.toggle("es-clara", valor >= UMBRAL_CLARA);
      if (valor > 0) conTinta++;
    }
  }
  resumen.textContent = `${conTinta} de ${LADO * LADO}`;
  return conTinta;
}

// Solo un dedo dibuja: un segundo puntero se ignora para no unir ambos con una recta
let punteroActivo = null;
let ultimo = null;
let pendiente = false;

function punto(e) {
  const r = lienzo.getBoundingClientRect();
  const escala = lienzo.width / r.width;
  return { x: (e.clientX - r.left) * escala, y: (e.clientY - r.top) * escala };
}

function trazar(desde, hasta) {
  ctx.strokeStyle = tinta;
  ctx.fillStyle = tinta;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = lienzo.width * 0.075;
  ctx.beginPath();
  ctx.moveTo(desde.x, desde.y);
  ctx.lineTo(hasta.x, hasta.y);
  ctx.stroke();
}

function pedirLectura() {
  if (pendiente) return;
  pendiente = true;
  requestAnimationFrame(() => {
    pendiente = false;
    leerMatriz();
  });
}

lienzo.addEventListener("pointerdown", (e) => {
  if (punteroActivo !== null || !e.isPrimary) return;
  cancelarEjemplo();
  ajustarLienzo();
  punteroActivo = e.pointerId;
  lienzo.setPointerCapture(e.pointerId);
  ultimo = punto(e);
  trazar(ultimo, ultimo);
  vibrar(6);
  pedirLectura();
});

lienzo.addEventListener("pointermove", (e) => {
  if (e.pointerId !== punteroActivo) return;
  const actual = punto(e);
  trazar(ultimo, actual);
  ultimo = actual;
  pedirLectura();
});

const terminar = (e) => {
  if (e.pointerId !== punteroActivo) return;
  punteroActivo = null;
  const n = leerMatriz();
  anuncio.textContent = `${n} de ${LADO * LADO} casillas con tinta`;
};
lienzo.addEventListener("pointerup", terminar);
lienzo.addEventListener("pointercancel", terminar);

document.getElementById("borrar").addEventListener("click", () => {
  cancelarEjemplo();
  ctx.clearRect(0, 0, lienzo.width, lienzo.height);
  leerMatriz();
  anuncio.textContent = "Lienzo borrado";
});

// Un 3 de muestra en coordenadas de 0 a 1: permite ver la matriz sin dedo ni ratón
const TRES = [
  [0.3, 0.25], [0.4, 0.18], [0.55, 0.17], [0.66, 0.24], [0.66, 0.36], [0.56, 0.45],
  [0.45, 0.48], [0.6, 0.52], [0.7, 0.62], [0.69, 0.74], [0.58, 0.82], [0.43, 0.83], [0.3, 0.76],
];
const botonEjemplo = document.getElementById("ejemplo");
let animacionEjemplo = null;

// Borrar o volver a dibujar detiene el 3 que se está trazando
function cancelarEjemplo() {
  if (animacionEjemplo === null) return;
  clearInterval(animacionEjemplo);
  animacionEjemplo = null;
  bloquear(botonEjemplo, false);
}

botonEjemplo.addEventListener("click", () => {
  if (bloqueado(botonEjemplo)) return;
  ajustarLienzo();
  ctx.clearRect(0, 0, lienzo.width, lienzo.height);
  const puntos = TRES.map(([x, y]) => ({ x: x * lienzo.width, y: y * lienzo.height }));
  const fin = () => {
    animacionEjemplo = null;
    bloquear(botonEjemplo, false);
    const n = leerMatriz();
    anuncio.textContent = `Ejemplo dibujado: un 3. ${n} de ${LADO * LADO} casillas con tinta`;
  };
  if (reducirMovimiento()) {
    for (let i = 1; i < puntos.length; i++) trazar(puntos[i - 1], puntos[i]);
    fin();
    return;
  }
  // Animado, un tramo cada 45 ms, para que se vea cómo se llena la matriz
  bloquear(botonEjemplo, true);
  let i = 1;
  animacionEjemplo = setInterval(() => {
    trazar(puntos[i - 1], puntos[i]);
    leerMatriz();
    if (++i === puntos.length) {
      clearInterval(animacionEjemplo);
      fin();
    }
  }, 45);
});

ajustarLienzo();
new ResizeObserver(() => {
  ajustarLienzo();
  leerMatriz();
}).observe(lienzo);

// ---------- Deslizador ----------
const temperatura = document.getElementById("temperatura");
const valorTemperatura = document.getElementById("valor-temperatura");
const formato = new Intl.NumberFormat("es", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function pintarDeslizador() {
  const pct = ((temperatura.value - temperatura.min) / (temperatura.max - temperatura.min)) * 100;
  temperatura.style.setProperty("--pct", `${pct}%`);
  valorTemperatura.textContent = formato.format(temperatura.value);
}
temperatura.addEventListener("input", pintarDeslizador);
pintarDeslizador();

// ---------- Carga simulada ----------
const botonCargar = document.getElementById("cargar");
const cargaTexto = document.getElementById("carga-texto");
const cargaPct = document.getElementById("carga-pct");
const cargaBarra = document.getElementById("carga-barra");

botonCargar.addEventListener("click", () => {
  if (bloqueado(botonCargar)) return;
  bloquear(botonCargar, true);
  botonCargar.textContent = "Cargando…";
  cargaTexto.textContent = "Cargando modelo (2,1 MB)";
  let p = 0;
  const avance = setInterval(() => {
    p = Math.min(100, p + Math.ceil(Math.random() * 12));
    cargaBarra.style.setProperty("--p", `${p}%`);
    cargaBarra.setAttribute("aria-valuenow", p);
    cargaPct.textContent = `${p} %`;
    if (p === 100) {
      clearInterval(avance);
      cargaTexto.textContent = "Modelo listo";
      anuncioGeneral.textContent = "Modelo listo";
      // Estado "hecho" (borde sólido y ✓), no el punteado de "todavía no se puede".
      // Sigue con aria-disabled: el foco no se pierde y el lector dice "no disponible".
      botonCargar.innerHTML = '<span aria-hidden="true">✓ </span>Modelo cargado';
      botonCargar.classList.add("boton--hecho");
      bloquear(botonCargar, true);
      vibrar(12);
    }
  }, 160);
});
