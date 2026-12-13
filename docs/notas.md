# Notas de diseño: TáctilIA

## Lo que quiero
- Estética futurista, colores medio oscuros (no negro plano: fondos profundos tipo azul noche).
- Fondo dinámico, nunca estático: líneas finas que ondulan lento (referencia: ondas-carga.png) y/o una red de nodos conectados que reacciona al dedo.
- Identidad de "red neuronal": nodos + líneas finas + un punto de luz de acento (referencia: logo-ai-pioneers.png).
- Un acento principal azul/cian luminoso, con degradados suaves.
- Líneas finas (1 a 1.5 px), mucho aire, pocas cajas pesadas.
- Al tocar, los nodos/ondas responden.

## Lo que NO quiero
- Diseño plano, estático o de plantilla genérica.
- Fondos negros sin vida.
- Tarjetas pesadas con mucho borde y sombra.
- Lo que no me gustó del diseño actual (guia-visual.html): se siente estático y poco futurista.

## Restricciones técnicas (no negociables)
- Mobile-first, objetivos táctiles de 44 px.
- Contraste alto: texto legible sobre el fondo animado. Verifica con scripts/contraste.py.
- Fondo animado en Canvas, ligero: máx. ~30 nodos en móvil, apuntar a 60 fps y bajar calidad automáticamente si cae.
- Respetar prefers-reduced-motion (fondo casi estático).
- Dentro de los módulos con cámara, el fondo debe ser muy sutil y no competir con el video.
- Fuentes locales (@fontsource), sin CDN.
- Sin librerías pesadas para el fondo: Canvas 2D simple.

## Referencias
- docs/referencias/logo-ai-pioneers.png: red de nodos con líneas finas, degradado azul y punto de luz.
- docs/referencias/ondas-carga.png: fondo casi negro con líneas finas que ondulan lento.
- docs/referencias/spotify.png: (pendiente: qué rescatar, te lo digo yo).

## Dirección elegida: C, «Faro» (con ajustes)
Guía oficial: guia-visual.html (sistema de diseño completo). Tokens en src/estilos/tokens.css. Las propuestas A, B y C quedan como archivo (guia-visual-a/b/c.html).

### Fondo (motor en src/fondo/motor.ts, componente <FondoAnimado />)
- Red arriba, ondas abajo y un punto de luz que sigue al dedo.
- Vivo sin tocar: las ondas ondulan y respiran todo el tiempo (amplitud y altura con fase distinta por línea). Los nodos derivan despacio y además oscilan cada uno a su ritmo, así que las líneas entre ellos se estiran y acortan.
- Al tocar: los nodos cercanos se atraen y se iluminan, un pulso sale del punto tocado y la luz vuela hacia el dedo.
- El fondo se dibuja siempre a 30 fps, con movimiento completo o reducido. La interfaz sigue a la frecuencia de la pantalla (60 fps o más). Decidido el 2026-12-12: a 30 fps, el movimiento lento del fondo se ve igual de fluido y el uso de CPU baja a la mitad en gama media.
- Modo ligero automático: si la interfaz baja de 40 fps durante 2 s, el fondo pasa a la mitad de nodos y líneas. Si aun así no llega, baja la resolución.
- Movimiento reducido (prefers-reduced-motion): el fondo no se congela.
  - Ondas y nodos siguen al 15 % de la velocidad normal, sin pulsos ni destellos.
  - El texto aparece directo, el cursor no parpadea y las transiciones se anulan.
  - Para probar cada modo: ?motion=on (completo) y ?motion=reduced (reducido). La fuente única del modo es src/lib/movimiento.ts, que lo deja en <html data-movimiento>. El CSS usa ese atributo y no la media query.
- Botón «Pausar fondo» (WCAG 2.2.2), que se recuerda entre visitas.
- Pantallas con cámara: el fondo baja al 18 %.

### Tipografía
- JetBrains Mono (400 y 700): títulos, botones, etiquetas, números y nombres de módulo.
- IBM Plex Sans (400 y 600): texto largo.
- Instaladas con @fontsource, solo el subconjunto latino y solo esos pesos, con font-display: swap.
- Detalles de código:
  - Cada módulo lleva su concepto de ML como línea de consola: `> convolución`, `> clasificación`, `> transferencia`, `> muestreo`.
  - El logotipo termina en un cursor de bloque que parpadea unos 5 s y luego queda fijo (nada parpadea más de 5 s).
  - Cifras tabulares.
  - Efecto «decodificar» (<TextoDecodificado />, núcleo en src/lib/decodificar.ts, adaptado de ericts-text-decode): solo en el logo y en los nombres de módulo, 900 ms, caracteres 01<>/{}. Nunca en párrafos.

### Reglas de contraste sobre el fondo animado
- Todo texto sobre el lienzo va en un `.velo` o sobre un fondo opaco.
- Los controles con contorno y el anillo de foco llevan un halo del color de fondo.
- scripts/contraste.py comprueba el texto contra el peor caso: el lienzo a alfa 1 detrás del velo.

## Stack (decidido el 2026-12-12)
- Vite + React 19 + TypeScript (estricto). Sin Tailwind ni shadcn: CSS normal con variables (src/estilos/tokens.css, base.css, componentes.css y pantallas.css).
- Rutas: react-router-dom. PWA: vite-plugin-pwa. Datos y métricas: Firebase. Gráficos: d3. Modelos: @tensorflow/tfjs, @tensorflow-models/mobilenet y @tensorflow-models/knn-classifier.
- Los componentes de 21st.dev (React + Tailwind + shadcn) se adaptan: se conservan la estructura y el comportamiento, las clases de Tailwind pasan a CSS propio con nuestros tokens, y `cn` no hace falta.
- El fondo sigue siendo Canvas 2D sin librerías. El motor (src/fondo/motor.ts) no depende de React. <FondoAnimado /> solo lo monta y desmonta, y su destruir() quita todas las escuchas.
