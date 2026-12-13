/* Comportamiento compartido por las tres guías (A, B y C).
 * Lo visual vive en cada HTML; aquí solo hay lógica. */
import { crearFondo } from "../fondo/motor.ts";
import { decodificar } from "../lib/decodificar.ts";

/* Títulos con efecto «decodificar» (solo la guía oficial los marca): los de
 * la portada al cargar; los de cada módulo, la primera vez que aparece. */
const OPCIONES_TEXTO = { duracion: 900, caracteres: "01<>/{}" };
document.querySelectorAll("[data-decodificar]:not([data-decodificar='al-ver'])").forEach((el, i) =>
  decodificar(el, { ...OPCIONES_TEXTO, retraso: i * 70 }),
);
const alVer = new IntersectionObserver((entradas) => {
  for (const e of entradas) {
    if (!e.isIntersecting) continue;
    alVer.unobserve(e.target);
    decodificar(e.target, OPCIONES_TEXTO);
  }
}, { threshold: 0.6 });
document.querySelectorAll("[data-decodificar='al-ver']").forEach((el) => alVer.observe(el));

const raiz = document.documentElement;
const lienzo = document.querySelector("canvas.fondo");
const fondo = crearFondo(lienzo, { modo: raiz.dataset.fondo });
window.__fondo = fondo.stats; // para medir rendimiento desde fuera

const anuncio = document.getElementById("anuncio-general");
function anunciar(texto) {
  anuncio.textContent = "";
  // El cambio en otro cuadro hace que el lector lo anuncie aunque se repita
  requestAnimationFrame(() => (anuncio.textContent = texto));
}

/* Pantallas con cámara: el fondo baja a un 18 % y va más lento */
const sutiles = document.querySelectorAll("[data-fondo-sutil]");
const visibles = new Set();
const observador = new IntersectionObserver(
  (entradas) => {
    for (const e of entradas) {
      // Por proporción, no por isIntersecting: no todos los motores lo atan al umbral
      if (e.intersectionRatio >= 0.35) visibles.add(e.target);
      else visibles.delete(e.target);
    }
    fondo.setIntensidad(visibles.size ? 0.18 : 1);
  },
  { threshold: 0.35 },
);
for (const s of sutiles) observador.observe(s);

/* Pausar el fondo (WCAG 2.2.2: todo movimiento de más de 5 s se puede detener).
   Se recuerda entre visitas. */
const botonPausa = document.querySelector("[data-pausar-fondo]");
if (botonPausa) {
  const pintarPausa = () => {
    // Interruptor: el nombre no cambia ("Pausar fondo"), cambia aria-pressed
    botonPausa.setAttribute("aria-pressed", String(fondo.pausado));
  };
  try {
    if (localStorage.getItem("tactilia-fondo-pausado") === "1") fondo.setPausa(true);
  } catch {}
  pintarPausa();
  botonPausa.addEventListener("click", () => {
    fondo.setPausa(!fondo.pausado);
    try {
      localStorage.setItem("tactilia-fondo-pausado", fondo.pausado ? "1" : "0");
    } catch {}
    pintarPausa();
  });
}

/* iOS Safari no aplica :active sin un listener de toque */
document.addEventListener("touchstart", () => {}, { passive: true });

/* Vibración corta al tocar un botón habilitado */
document.addEventListener("click", (e) => {
  const boton = e.target.closest("button");
  if (boton && !boton.disabled && navigator.vibrate) navigator.vibrate(8);
});

/* Tarjetas de módulo: el fondo responde en el punto de la tarjeta */
for (const t of document.querySelectorAll("[data-modulo]")) {
  t.addEventListener("click", (e) => {
    const r = t.getBoundingClientRect();
    const x = e.clientX || r.left + r.width / 2;
    const y = e.clientY || r.top + r.height / 2;
    fondo.atraer(x, y);
    // Los enlaces navegan de verdad: no hace falta anunciar nada
    if (t.tagName !== "A") anunciar(t.dataset.anuncio || `${t.dataset.modulo}: en la app real, aquí se abre el módulo.`);
  });
}

/* Cámara: getUserMedia solo existe en contexto seguro (https o localhost) */
const botonCamara = document.querySelector("[data-activar-camara]");
const visor = document.querySelector("[data-visor]");
const avisoCamara = document.querySelector("[data-aviso-camara]");
let flujo = null;
let pendiente = false; // guarda contra la doble pulsación sin deshabilitar (no se pierde el foco)

function mostrarAviso(titulo, texto) {
  avisoCamara.hidden = false;
  avisoCamara.querySelector("strong").textContent = titulo;
  avisoCamara.querySelector("span").textContent = texto;
  anunciar(`${titulo}. ${texto}`);
}

function apagarCamara() {
  if (flujo) for (const p of flujo.getTracks()) p.stop();
  flujo = null;
  visor.querySelector("video")?.remove();
  visor.classList.remove("con-video");
  botonCamara.querySelector("[data-texto]").textContent = "Activar cámara";
}

botonCamara?.addEventListener("click", async () => {
  if (pendiente) return;
  if (flujo) {
    apagarCamara();
    anunciar("Cámara apagada.");
    return;
  }
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    mostrarAviso(
      "Esta dirección no permite usar la cámara",
      "El navegador solo la abre en páginas https o en localhost. El diseño sí se puede revisar aquí.",
    );
    return;
  }
  pendiente = true;
  botonCamara.setAttribute("aria-busy", "true");
  try {
    flujo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
    // Si el sistema u otra app corta la cámara, se vuelve al estado inicial
    for (const pista of flujo.getVideoTracks()) {
      pista.addEventListener("ended", () => {
        if (!flujo) return;
        apagarCamara();
        mostrarAviso("La cámara se cortó", "Otra app la está usando o el sistema la cerró. Vuelve a activarla.");
      });
    }
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.setAttribute("aria-label", "Imagen en directo de la cámara");
    video.srcObject = flujo;
    visor.prepend(video);
    await video.play();
    visor.classList.add("con-video");
    avisoCamara.hidden = true;
    botonCamara.querySelector("[data-texto]").textContent = "Apagar cámara";
    anunciar("Cámara activada.");
  } catch (err) {
    apagarCamara(); // también si getUserMedia funcionó y falló play(): no deja la cámara encendida
    if (err.name === "NotAllowedError") {
      mostrarAviso("La cámara está bloqueada", "Permite el acceso en los ajustes del navegador y vuelve a intentarlo.");
    } else if (err.name === "NotFoundError") {
      mostrarAviso("No encontramos una cámara", "Conecta una o prueba desde el teléfono.");
    } else {
      mostrarAviso("La cámara no respondió", "Ciérrala en otras apps y vuelve a intentarlo.");
    }
  } finally {
    pendiente = false;
    botonCamara.removeAttribute("aria-busy");
  }
});

/* Contador de fps opcional: añade ?fps a la dirección */
if (new URLSearchParams(location.search).has("fps")) {
  const caja = document.createElement("output");
  caja.className = "medidor";
  document.body.append(caja);
  setInterval(() => {
    const s = fondo.stats;
    caja.textContent = `UI ${s.fpsUI ? s.fpsUI.toFixed(0) : "…"} fps · fondo ${s.fps.toFixed(0)} fps · ${s.msDibujo.toFixed(1)} ms · nivel ${s.nivel} · ${s.elementos} el. · dpr ${s.dpr}`;
  }, 500);
}
