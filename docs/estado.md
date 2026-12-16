# Estado de TáctilIA

Última actualización: 2026-12-15.

**Resumen:** 4 módulos hechos y en producción (https://tactilia.vercel.app): «Filtros en vivo» (convolución), «¿Qué ve la cámara?» (k-NN), «Recta con la mano» (regresión lineal) y «Bajar la montaña» (descenso de gradiente). Faltan 3 (ver «Falta»).

## Stack
- **Base:** Vite 8 + React 19 + TypeScript (estricto), **sin Tailwind ni shadcn**. Los estilos son CSS normal con variables.
- **Dependencias:** react-router-dom, vite-plugin-pwa, firebase, d3, @tensorflow-models/mobilenet y @tensorflow-models/knn-classifier.
  - TensorFlow.js va por paquetes sueltos (`tfjs-core`, `tfjs-converter`, `tfjs-backend-webgl`, `tfjs-backend-cpu` y `tfjs-backend-wasm`), no el paquete completo `@tensorflow/tfjs`. Así no entran `tfjs-layers` ni `tfjs-data`, que no se usan.
- **Fuentes:** locales con @fontsource: JetBrains Mono (400 y 700) e IBM Plex Sans (400 y 600).
- **Firebase:** proyecto `tactilia`, con Auth anónima, Firestore y Analytics.

## Hecho

### Diseño
- **Dirección visual C («Faro») aprobada.** Las decisiones están en `docs/notas.md`.
- **Sistema de diseño** en `src/estilos/`:
  - `tokens.css`, `base.css`, `componentes.css` y `pantallas.css`.
  - La guía completa es `guia-visual.html`.
  - Las propuestas A, B y C quedan archivadas.
- **Contraste:** `scripts/contraste.py`, 109 de 109 (incluye «Recta», «Bajar la montaña» y las misiones guiadas).

### App
- **`<FondoAnimado />`:**
  - Canvas 2D dibujado siempre a 30 fps, mientras la interfaz va a 60.
  - Modo ligero si la interfaz baja de 40 fps durante 2 s.
  - Se detiene con la pestaña oculta y va lento con movimiento reducido.
  - Herramientas: `?fps` y `?motion=on|reduced`.
  - Botón «Pausar fondo», que se recuerda entre visitas.
- **`<TextoDecodificado />`:** el texto real va en sr-only y no hay saltos de maquetación.
- **Portada:** siete tarjetas. Hay cuatro disponibles: «Filtros en vivo», «¿Qué ve la cámara?», «Recta con la mano» y «Bajar la montaña». Las otras tres se ven como «Próximamente»: no son enlaces y no reciben foco. Una dirección `/modulo/…` sin módulo lleva a la portada, así que no hay rutas rotas.
- **«Dibuja un número»** ahora se etiqueta «red neuronal», para no repetir «convolución».
- **PWA:**
  - Manifiesto e íconos.
  - Service worker con precaché de 1.021 KB (incluye Auth y Firestore). TensorFlow.js y los pesos de MobileNet no entran: se guardan en caché la primera vez que se usan (ver «¿Qué ve la cámara?»).
  - Funciona sin conexión.

### Introducción de cada módulo (`src/componentes/Introduccion.tsx`)
Usuarios reales no entendían qué se esperaba de cada experimento.
- Tres bloques: «Qué vas a aprender», «Cómo se juega» (4 pasos numerados con iconos) y «Tu meta». Unas 92–94 palabras: unos 37–38 s de lectura a 150 palabras por minuto. Sin jerga sin explicar: «píxel», «clases» y «k» llevan su explicación entre paréntesis.
- **Móvil (< 768 px):** tarjeta que ocupa la pantalla; el módulo queda oculto debajo. Versión compacta (iconos de 20 px, números de 22 px, pasos en lista apretada, texto de 16 px). «Entendido, empezar» va fijo al pie de la pantalla, con fondo opaco, y el texto se desplaza por detrás. A 360×740 la página mide 1,03 pantallas en Filtros y 1,19 en k-NN; a 414×896, 1,0.
- **Pantalla ancha:** panel arriba (tres columnas; dos entre 768 y 1023 px) con el módulo visible debajo.
- Se abre sola solo la primera vez (`localStorage`, clave `tactilia-intro-vista-<módulo>`, con try/catch). Sin localStorage, se muestra en cada visita.
- «Entendido, empezar» (botón principal, ≥ 44 px) recibe el foco al abrir, sin desplazar la página: la lectura empieza arriba. También cierra con Escape. Al cerrar, el foco va al título del módulo (primera vez) o vuelve a «Ver instrucciones».
- **«Ver instrucciones»**, en la barra del módulo, siempre presente (también en la carga y en el laboratorio): la reabre. En pantallas de menos de 480 px queda como icono de 44 px (con su nombre para el lector) y el título pasa a dos líneas si hace falta.
- **«?» sobre el video, en el laboratorio de los dos módulos:** círculo de 32 px con área táctil de 44 px, arriba a la derecha (en Filtros, sobre la imagen «Original»; tocarlo no elige un píxel). Etiqueta «Ver instrucciones» para lector, alcanzable con el teclado. En k-NN no toca la etiqueta de la ganadora (abajo a la izquierda) y va dentro del video, sin añadir alto a la franja fija.
- Al cerrar una intro reabierta, el foco vuelve al botón que la abrió («Ver instrucciones» o «?»).
- Entrada con un desplazamiento corto; con movimiento reducido no hay animación.
- Eventos (solo con consentimiento): `intro_viewed`, `intro_dismissed(seconds)` e `intro_reopened`.
- **Verificado** (`tests/e2e/intro.mjs`) en los dos módulos a 360, 414, 768, 1024 y 1440 px: sin desborde ni cortes, objetivos ≥ 44 px, foco al abrir, «Entendido» a la vista sin desplazar en el móvil, «Tu meta» nunca queda detrás del pie fijo, barra en una línea, cierre, recordada al volver, reabrir, Escape y sin localStorage (se muestra otra vez, sin errores). El «?» de Filtros (5 anchos) y de k-NN (`knn-backends.mjs`, 3 backends): 44×44 en la esquina superior derecha, sin tocar la etiqueta de la ganadora; Enter lo abre y al cerrar el foco vuelve a él.

### Misiones guiadas (`src/misiones/`): en los 4 módulos
Los testers no sabían qué hacer. Ahora la guía da una instrucción a la vez y avanza sola cuando la persona hace la acción.
- **Motor** (`motor.ts`, sin React):
  - Cada paso tiene `hecho(actual, inicio)`, que mira el estado real del módulo. Nunca avanza por tiempo.
  - Los pasos se completan en orden: lo que se hizo antes de tiempo se marca al llegar a su paso.
  - `inicio` es el estado del módulo al empezar la guía. Así, «Ver la guía otra vez» pide acciones nuevas.
  - `espera(actual)` reemplaza la instrucción cuando el paso no se puede hacer (sin cámara, cargando). Mientras tanto no hay pistas.
  - `segun(actual)` da una variante del paso: otra instrucción, demostración, control o pistas. Se usa para la cámara frente al dedo (pellizco o tocar, palma o «Soltar») y para resaltar la alternativa sin cámara. `vistaPaso()` junta el paso con su variante.
  - `comunes.ts`: el primer paso compartido de Filtros, Recta y Descenso (cámara o alternativa).
  - Pistas: tras 8 s sin acción, 2 como mucho por paso, en orden y sin repetir. Cuentan como acción cualquier toque o tecla y cualquier cambio del estado del módulo.
- **Barra** (`BarraMision.tsx`, `mision.css`):
  - Fija al pie. Muestra el orbe, «Paso N de M» con ✓ en los pasos hechos, la idea, la instrucción y la pista. También «Explorar por mi cuenta» y «Saltar guía».
  - Publica su alto en `--alto-guia`. La página deja ese hueco abajo (`padding-bottom` y `scroll-padding-bottom`), así nada queda tapado.
  - En el móvil (< 768 px) es compacta: 25–28 % del alto a 360×740 (según el largo de los textos) y 19–21 % a 414×896. En pantalla ancha mide 158 px. Nunca tapa el video, el gráfico ni el mapa.
- **Resalte:** el control del paso recibe `data-mision-resalte`, un contorno de luz que late (fijo con movimiento reducido). Lleva `scroll-margin-bottom: 16px` para que el contorno no quede pegado a la barra. El control puede aparecer tarde (tras cargar), así que se vigila el DOM. Al cambiar de paso, la página se desplaza hasta el control con `block: "nearest"`, que respeta la franja fija del video y la barra. Nada se enfoca solo.
- **Orbe:** un SVG propio con el punto de luz y las ondas del símbolo, y dos ojos. Parpadea, mira hacia arriba cuando hay pista y sonríe al terminar.
- **Demostraciones** (`demos.ts`): dibujadas en canvas, en vueltas de 4 s. Hay siete: tocar, mantener, deslizar, arrastrar, pellizco, palma y tocar el lienzo (un punto de la imagen o del gráfico).
  - Hace 3 vueltas y se queda en la imagen fija con flechas. Tocarla la repite.
  - Con movimiento reducido solo se ve la imagen fija (`role="img"`).
- **Primera visita guiada; las siguientes, en modo libre** (`localStorage`: `tactilia-guia-<módulo>`, con try/catch; sin localStorage, cada visita es la primera).
  - La guía empieza tras la intro y el quiz previo. Se marca como vista al empezar.
  - «Ver la guía otra vez» aparece en las instrucciones reabiertas (desde «?» o «Ver instrucciones»).
- **Botones:**
  - «Saltar guía» la cierra.
  - «Explorar por mi cuenta» la esconde y deja «Seguir la guía». Mientras tanto, los pasos se siguen marcando.
  - Al terminar, una felicitación de 8 s (o «Cerrar»).
- **Accesibilidad:** región viva educada propia (no compite con los anuncios del módulo). Objetivos de 44 px. Funciona con teclado.
- **Eventos:** `guide_started`, `guide_step_completed`, `guide_hint_shown`, `guide_skipped` (con `exit_method`) y `guide_completed` (ver `docs/analytics.md`).
- **Textos:** todos están en `docs/guia-textos.md`. Una prueba comprueba que coincidan con el código y que ninguna frase pase de 12 palabras.
- **k-NN** (`src/experimentos/camara/mision.ts`), 4 pasos:
  1. Activar la cámara.
  2. 5 ejemplos más en A.
  3. 5 ejemplos más en B.
  4. Cambiar k.
- **Filtros** (`src/experimentos/filtros/mision.ts`), 5 pasos:
  1. Activar la cámara (o «Probar sin cámara»).
  2. Tocar un filtro listo.
  3. Cambiar un número de la cuadrícula.
  4. Congelar la imagen. Con la imagen de ejemplo ya está quieta: se marca solo.
  5. Tocar un píxel (o elegirlo con las flechas).
- **Recta** (`src/experimentos/recta/mision.ts`), 5 pasos:
  1. Activar la cámara o «Jugar con el dedo».
  2. Tener 5 puntos (también con «Datos de ejemplo»).
  3. Elegir «Mover recta» (con la mano, el puño de 1 s).
  4. Mover la recta (mano, dedo, controles o teclado).
  5. «Ajuste óptimo».
- **Descenso** (`src/experimentos/descenso/mision.ts`), 5 pasos:
  1. Activar la cámara o «Jugar con el dedo».
  2. Mover la bolita. Cuenta al soltar el arrastre (no en cada movimiento) o con las flechas.
  3. Soltarla (botón, palma o Enter). «Seguir» tras una pausa no cuenta como soltar.
  4. Cambiar la tasa. Con dos manos cuenta cuando se quedan quietas 1,5 s, como el evento `learning_rate_changed`.
  5. Soltarla con una tasa distinta de la vez anterior.
- **Cómo lo sabe cada módulo:** `useCuentas()` lleva contadores de las acciones de la persona (filtros tocados, números cambiados, recta movida…). El laboratorio también informa del estado que ya tenía (puntos, modo, imagen quieta). La guía compara con lo que había al empezar.
- **Verificado:**
  - `tests/unit/misiones.test.ts`: el motor (con variantes), el flujo de las 4 misiones y sus textos (en el doc, ≤ 12 palabras, 2 pistas distintas por paso y variante, idea con el nombre técnico al final; en k-NN, la idea del paso 1 es el propósito).
  - `tests/e2e/mision-knn.mjs` (`npm run test:mision-knn`, con el build de pruebas): flujo completo, saltar y explorar, pistas, movimiento reducido, 5 anchos, sin cámara y sin localStorage.
  - `tests/e2e/mision-filtros.mjs`, `mision-recta.mjs` y `mision-descenso.mjs` (`npm run test:mision-filtros`, etc.): lo mismo con el flujo propio de cada módulo, usando `tests/e2e/mision-comun.mjs`. Recta y Descenso hacen el flujo con el dedo y prueban aparte que, con la cámara, las instrucciones hablan del pellizco y de la palma.
  - `scripts/contraste.py`: filas «Guía».

### Capa de sentido sobre las misiones (los 4 módulos)
Los testers sabían qué hacer, pero no por qué. Encima de la guía hay ahora una capa que explica el sentido. Los textos están en `docs/guia-textos.md`, con frases de 15 palabras como mucho.
- **Propósito** (`Mision.proposito`): una frase con un ejemplo real. Va arriba en la intro (`ContenidoIntro.proposito`) y como idea del paso 1 (`vistaPaso` la pone).
- **Analogía** (`Mision.analogia`): el concepto central con un ejemplo cotidiano. El nombre técnico va al final, entre paréntesis. Está en la intro, en «Qué vas a aprender».
- **«Qué acaba de pasar»** (`PasoMision.logro`): al completar un paso, una frase de causa y efecto.
  - Dura unos 7 s y no se va mientras el puntero está sobre la barra. Ocupa el lugar de la idea; en el paso de la pregunta, va encima de ella.
  - Se anuncia en una región viva aparte (`data-mision-sentido`), con cada parte en su nodo: cuando se va, no se repite lo demás.
- **Predice antes de ver** (`PasoMision.prediccion`, una por misión):
  - Una pregunta con 2 o 3 botones en el paso clave. `correcta` es fija, porque es una regla del algoritmo. `resultado(actual)` lee el resultado real del módulo, en vivo.
  - Al responder: la tarjeta dice lo elegido, el resultado real y la explicación, sin nota. El foco pasa a la tarjeta, porque el botón desaparece.
  - «Seguir» la cierra y lleva el foco a la instrucción. Si el paso se hace sin responder, la pregunta se va: ya se vio la respuesta.
  - La respuesta correcta no depende de lo que la persona haga ni de lo que tenga delante. Una prueba unitaria la comprueba con el código del módulo:
    - **k-NN, paso 3:** ¿qué dirá con algo nuevo? Siempre «A o B». Se comprueba con `votar()`.
    - **Filtros, paso 2:** ¿de qué color se ve una pared lisa con «Bordes»? Negra, porque el kernel suma 0. Se comprueba con `convolucionar()` en 6 grises. El resultado sale cuando se aplica «Bordes» (cuenta `bordes`).
    - **Bajar la montaña, paso 3:** ¿qué hace al llegar al fondo? Se queda quieta. Se comprueba con `paso()` en cada mínimo y con 4 tasas. El resultado sale cuando el recorrido termina en «fondo»: el Laboratorio informa `final` con `alFinal`.
    - **Recta, paso 5:** tras el ajuste, ¿se puede bajar más el error? No. La prueba mueve la recta óptima al azar en 40 conjuntos de puntos. El resultado sale cuando el error llega al mínimo (`InfoLab` lleva `error` y `minimo`). Es el último paso: la tarjeta va con la felicitación.
- **Móvil:** mientras se ve la pregunta o el resultado, la demostración espera (vuelve después). Con el resultado, también espera la instrucción: una cosa a la vez.
  - Mientras la pregunta espera respuesta, en el móvil también espera la pista. Si las opciones no caben en una línea, su texto pasa a dos dentro del botón.
  - A 360×740, la barra con la pregunta mide como mucho 263 px (35 %: Recta, Bajar la montaña y k-NN con «qué pasó»; Filtros, 217 px). Con el resultado mide 190–209 px (26–28 %). En todos, el control resaltado se ve.
- **El control resaltado no queda tapado:** si la barra crece (la pregunta, o el resultado, que puede llegar tarde), la página vuelve a desplazarse hasta el control. También durante 4 s tras cambiar de paso, si algo aparece y empuja el control detrás de ella (como el aviso «Tu dispositivo va más lento»), la página vuelve a desplazarse hasta él. Usa `block: "nearest"`: si el control ya se ve, no se mueve nada. Después de esos 4 s no se toca el desplazamiento, para no mover la página mientras la persona explora.
- **«Lo que descubriste»** (`src/quiz/LoQueDescubriste.tsx`): en `Cierre`, justo antes del quiz final, cuando el módulo tiene `resumen`.
  - Tiene 3 puntos, «Dónde se usa en la vida real» y «La idea en una frase». «Cerrar» lleva el foco al título del quiz.
  - `recap_viewed` se envía una vez, cuando se ve al menos la mitad (IntersectionObserver).
- **Eventos:** `prediction_answered(module, step, correct)` y `recap_viewed(module)`. En GA4 hay que registrar una dimensión nueva: `Predicción acertada` (`correct`).
- **Verificado:**
  - `tests/unit/misiones.test.ts`: motor (propósito, logros, cuándo se ve la pregunta o el resultado) y textos en el doc con ≤ 15 palabras.
  - `tests/e2e/mision-knn.mjs`: el flujo completo, más la prueba `sentido` (que el logro se vaya solo, otra respuesta, sin responder, movimiento reducido y medidas a 360 px).
  - Filtros, Recta y Bajar la montaña: la prueba `sentido` común (`pruebaSentido` en `mision-comun.mjs`). Corre sin cámara, a 360×740, con la intro, y mide la barra con la pregunta y con el resultado. También prueba otra respuesta y no responder con movimiento reducido. «Lo que descubriste»: en `mision-filtros.mjs` (flujo completo, con `recap_viewed`) y en `recta.mjs` y `descenso.mjs` (al completar).
  - Filtros: en el móvil, el control resaltado ahora respeta el bloque fijo de las imágenes (`scroll-margin-top`).
  - `scripts/contraste.py`: filas nuevas de la guía, «Lo que descubriste» e intro.

### Quiz antes/después, opinión y compartir (`src/quiz/`, `Feedback.tsx`, `Compartir.tsx`)
- **Flujo de cada módulo:** intro → «Antes de empezar: 3 preguntas rápidas» (con «Saltar») → laboratorio → al completar el módulo, «Ahora, las mismas 3 preguntas» al final del laboratorio (aparece y se anuncia; no roba el foco a quien está jugando) → «Pasaste de X/3 a Y/3» con la explicación de cada respuesta → «¿Qué tal estuvo?» → «Compartir TáctilIA».
- **Quiz** (`preguntas.ts`, `Quiz.tsx`): 3 preguntas de 3 opciones por módulo, con radios nativos en `fieldset`/`legend` (teclado y lector tal cual), filas de 44 px o más, sin límite de tiempo, opciones barajadas en cada intento. Si falta responder, avisa (`role="alert"`) y lleva el foco a la primera sin responder. Las explicaciones solo aparecen en el resultado final; bien/mal se dice con texto y ✓/✗, no solo con color.
  - El previo se hace una vez por módulo y dispositivo (`localStorage`: puntuación o «saltado»). Sin localStorage se ofrece en cada visita, y el resultado de esa visita se usa igual. Si se saltó, el final dice «Obtuviste Y/3». El final, una vez por visita.
  - En k-NN el modelo se descarga mientras se responde el previo.
- **Opinión** (`Feedback.tsx`, `servicios/feedback.ts`): 1 a 5 estrellas (radios de 44 px; flechas del teclado; cada una con nombre: «4 estrellas: Bien»), comentario opcional de 500 caracteres como mucho, la nota «No escribas datos personales» y que se guarda solo al pulsar «Enviar», aunque no se hayan aceptado las métricas. «Enviar» y «Ahora no».
  - Firestore `feedback/{id}`: `{ uid, modulo, rating, comentario?, creadoEn: serverTimestamp(), version: 1 }`. El id lo elige el cliente una vez por formulario: reintentar no duplica (si el primer intento sigue en cola, se espera ese mismo; las reglas no dejan sobrescribir).
  - **Sin conexión:** «No hay conexión, así que no se envió…» y «Reintentar». Sin respuesta en 12 s: «Está tardando más de lo normal…». Si la sesión anónima falló al abrir sin conexión, se reintenta al enviar.
  - **Reglas** (`firestore.rules`, **publicadas**): solo `create`, con `request.auth != null`, `uid == request.auth.uid`, claves exactas (`hasOnly` y `hasAll`), `modulo` en `convolution`/`knn`/`linear_regression`/`gradient_descent`, `rating` entero 1–5, `comentario` texto ≤ 500 y opcional, `creadoEn == request.time`, `version == 1`; sin `read`, `update` ni `delete`. Identificadores en ASCII. **No se pudieron probar con el emulador** (necesita Java, que no está en este equipo): revisadas a mano contra el documento que envía la app.
- **Compartir** (`Compartir.tsx`): «Compartir TáctilIA» al final de cada módulo y en la portada. Con Web Share abre la hoja del sistema (título, texto y enlace); si no hay o falla, ofrece «Copiar enlace» (si el portapapeles falla, el texto queda seleccionado para copiarlo a mano) y «WhatsApp» (`https://wa.me/?text=…`). Texto: «Aprendí cómo ve una computadora tocando el algoritmo con mi cámara. Pruébalo gratis en TáctilIA:» + `https://tactilia.vercel.app/?utm_source=share`.
- **`app_open(source)`** al abrir con `?utm_source=…` (`servicios/origen.ts`); si aún no hay consentimiento, se envía si la persona acepta en esa visita.
- **Eventos** (solo con consentimiento): `quiz_pre_score`, `quiz_skipped`, `quiz_post_score`, `feedback_sent`, `share_clicked`, `app_open`. Detalle y cómo ver el antes/después en GA4: `docs/analytics.md`.
- **Verificado** (`tests/e2e/cierre.mjs`, 44 comprobaciones, con el build de pruebas: Firestore sustituido por una ruta local y Google bloqueado, nada sale a la red):
  - flujo completo con avisos de «te falta» y «elige estrellas», 4 estrellas con el teclado, comentario;
  - sin conexión (mensaje y nada enviado), sin respuesta (aviso a los 12 s) y reintento que guarda **un** documento con los campos exactos;
  - saltar el quiz («Obtuviste 1/3»), «Ahora no» (nada enviado, foco no perdido), el previo no se repite al volver;
  - sin localStorage (el previo de la visita cuenta; se ofrece otra vez al volver; opinión sin comentario no lleva el campo);
  - sin consentimiento: todos los eventos descartados y ninguna petición a Analytics, pero la opinión sí se envía; `app_open` solo tras «Aceptar»;
  - compartir sin Web Share: copiar (texto y enlace en el portapapeles) y WhatsApp;
  - medidas a 360, 414, 768, 1024 y 1440 px: sin desborde, cortes ni objetivos de menos de 44 px; nada del cierre queda tapado por las imágenes fijas de Filtros al enfocarlo.
- **El build de pruebas** (`npm run build:pruebas`, `VITE_PRUEBAS=1`, en `dist-pruebas/`) es el único que acepta el sustituto de Firestore; el build normal no lo incluye (comprobado en `dist/`).

### Módulo «Filtros en vivo» (convolución), en `src/experimentos/filtros/`
- **Carga diferida:** se carga solo al entrar (unos 7 KB comprimidos).
- **Pantalla previa** (`src/camara/PantallaPermiso.tsx`, compartida):
  - Explica qué hace el módulo y que el video se procesa en el dispositivo, sin grabarse ni enviarse.
  - Botón «Activar cámara».
  - Errores con su aviso: permiso denegado, sin cámara, cámara ocupada, cámara cortada y navegador no compatible (por ejemplo, sin https).
  - «Probar sin cámara» usa una imagen de ejemplo, para quien no puede o no quiere usar la cámara.
- **Cámara (`src/camara/useCamara.ts`, compartida con «¿Qué ve la cámara?»):**
  - Usa la frontal por defecto, en espejo.
  - «Cambiar cámara» aparece solo si hay más de una.
  - Se apaga al salir del módulo y al ocultar la pestaña; al volver a la pestaña se reactiva.
  - Si el permiso llega después de salir, ese flujo se apaga en el acto.
- **Procesado (`procesador.ts`):**
  - Lienzo de 160×120 en grises.
  - Convolución 3×3 con arreglos tipados; los bordes se replican.
  - Tope de 30 fps. Usa `requestVideoFrameCallback` cuando existe.
  - A la izquierda va el original y a la derecha el resultado. Se queda fijo arriba al desplazarse.
- **Cuadrícula editable (`CuadriculaKernel.tsx`):**
  - Arrastrar hacia arriba o hacia abajo cambia el número, en pasos de 0,25 entre −2 y 2.
  - Botones − y + de 44 px; teclado con flechas, Re Pág/Av Pág e Inicio/Fin (`role="slider"`).
  - «Restablecer» y la suma de los números, con lo que significa.
- **Filtros listos:** Identidad, Desenfoque, Nitidez, Bordes y Relieve, cada uno con una frase. Si el usuario los edita: «Filtro personalizado».
- **Congelar y tocar un píxel:**
  - Muestra el vecindario 3×3, cada vecino por su número, la suma y el valor que se ve (recortado a 0–255).
  - El vecindario se marca en las dos imágenes.
  - Con teclado: flechas, y Mayúsculas para saltar de 10 en 10. La cuenta se anuncia al lector de pantalla.
- **Eventos** (solo con consentimiento): `module_started`, `camera_permission` (granted, denied, no_camera, in_use, unsupported, error), `preset_used` y `module_completed`. Este último se envía una vez, tras editar la cuadrícula y usar un filtro listo.
- **Fondo:** sutil, y dibujado a 12 fps en las pantallas con cámara para dejarle la CPU al procesado.
- **Cierre:** «Esto es lo que hace la primera capa de una red que reconoce imágenes.» y el botón «Siguiente: ¿Qué ve la cámara?», que lleva a `/modulo/camara`.
- **Revisión de accesibilidad y errores** (una ronda, 7 hallazgos, todos corregidos):
  - la cámara ya no se enciende si la pestaña se oculta mientras se espera el permiso;
  - los errores de cámara se muestran dentro del laboratorio, con el foco en «Intentar de nuevo», sin perder el filtro editado;
  - un permiso que llega tarde ya no saca de la imagen de ejemplo;
  - − y + no pierden el foco al llegar al límite;
  - las imágenes solo quedan fijas arriba si la pantalla tiene alto suficiente;
  - congelar ya no se anuncia dos veces.
- **Probar en el teléfono:** `npm run dev:https`. El certificado es propio, así que el navegador avisa una vez. La cámara exige https fuera de localhost.

### Módulo «¿Qué ve la cámara?» (k-NN), en `src/experimentos/camara/`
Ruta `/modulo/camara`, tarjeta «> clasificación». MobileNet convierte cada cuadro en un vector de 256 números y k-NN lo compara con los ejemplos que guardó el usuario.

- **Modelo:** MobileNet v1, alpha 0,25, entrada de 224 px. Es la variante más ligera.
  - **Pesos en float16**, generados con `scripts/preparar-modelo.py` (descarga de TF Hub, licencia Apache 2.0). Pesan 935 KB, la mitad que los originales.
  - **Fidelidad:** en 20 imágenes, la similitud coseno con los vectores en float32 fue de 0,9998 como mínimo.
  - **Descartado, uint8:** pesaría 368 KB, pero la similitud cae a 0,64.
  - **Servidos desde `public/modelos/mobilenet-v1-025-f16/`**, sin CDN ni terceros. Si cambia el modelo, hay que cambiar el nombre de la carpeta, porque el service worker la guarda para siempre.
- **Carga diferida** (`motor.ts`, `useModelo.ts`):
  - TensorFlow.js va en el chunk `assets/tf-*.js` (852 KB, 222 KB con gzip). Solo se pide al entrar al módulo: la portada no hace ninguna petición de TensorFlow ni del modelo (verificado).
  - Los pesos se descargan en paralelo con las bibliotecas, con progreso por bytes.
  - **Pantalla de carga:** «Descargando el modelo, una sola vez», con barra (`role="progressbar"`) y fases: modelo, TensorFlow.js y «Preparando el modelo en tu dispositivo».
- **Backend:** WebGL. Si no hay, wasm: los binarios salen de nuestro dominio y se descargan solo si hace falta (chunk `tf-wasm-*`, 33 KB más 139 KB del `.wasm` con SIMD, con gzip). Como último recurso, cpu.
  - Sin WebGL se muestra un aviso: «adivina más despacio», y cómo activarla: «Ajustes del navegador > Sistema > Usar aceleración de hardware».
  - Para probar: `?backend=wasm` o `?backend=cpu`.
- **PWA:**
  - `tf-*.js`, los `.wasm` y `/modelos/` no van al precaché. El service worker los guarda la primera vez que se usan, con CacheFirst (cachés `tactilia-tf` y `tactilia-modelos`).
  - **Verificado:** la segunda visita no usa la red (0 KB), y sin conexión el módulo carga en unos 2 s desde la caché.
- **Permiso:** la misma pantalla previa que Filtros, que dice que ni las fotos ni lo aprendido salen del dispositivo ni se guardan en ningún servidor.
  - Errores: permiso denegado, sin cámara, ocupada, cortada y no compatible.
  - Sin alternativa de imagen de ejemplo: el módulo necesita ejemplos en vivo.
- **Clases:**
  - Empiezan dos («Clase A» y «Clase B»), y «Añadir clase» lleva a tres. Cada una tiene su letra como marca, que no depende solo del color.
  - El nombre se edita y vuelve a la letra si se deja vacío.
  - **«Mantén pulsado para enseñar»:** funciona con dedo, ratón o barra espaciadora/Enter mantenidas. Captura unos 5 ejemplos por segundo, con un máximo de 30 por clase, y muestra el contador y una miniatura de 48×48 por ejemplo.
    - Un toque corto (menos de 0,3 s) o un clic sin pulsación previa (lector de pantalla, switch) captura una ráfaga de unos 2,4 s: no hace falta poder mantener.
  - Se puede borrar una clase, o todo con confirmación.
  - Las imágenes y los vectores solo viven en memoria.
- **Predicción en vivo:**
  - Recorte cuadrado del centro, en espejo con la cámara frontal (como se ve).
  - Muestra la clase ganadora y barras de votos por clase («3/5»).
  - **Ritmo** (`ritmo.ts`, funciones puras con pruebas):
    - Con WebGL rápido: como mucho 10 por segundo; el intervalo es la duración media × 1,3.
    - **Lento** (wasm o cpu, que corren en el hilo de la interfaz, o una GPU de más de 250 ms): de 1 a 3 predicciones por segundo. El intervalo es la media × 1,5, como mínimo 333 ms y como máximo 2,5 s. Se muestra «Tu dispositivo va más lento: la predicción se actualiza unas 3 veces por segundo» (o «cada ~1,5 s»).
    - La primera inferencia (calentamiento: compila shaders o wasm) no entra en la media.
  - Cada cuadro espera su resultado. Sin eso, en una GPU lenta los cuadros se encolaban sin terminar: era un bug, corregido.
  - Todo va en `tf.tidy` o `dispose`.
- **El toque, k de 1 a 10:**
  - Deslizador con botones − y + de 44 px.
  - Al cambiar k, la votación se recalcula al instante con las similitudes del último cuadro, sin volver a pasar por la red.
  - Se ven los k vecinos más cercanos, cada uno con su miniatura, su clase, su letra y la distancia (1 − similitud coseno).
  - **Cómo se calcula:** `votacion.ts` usa las similitudes de `knn-classifier` y cuenta los votos igual que `predictClass()`. En 1.000 pruebas aleatorias coincidió en las 906 sin empate.
  - **Empates:** gana la clase del vecino más cercano. En `predictClass()` gana la clase creada antes. Con empate, se avisa: «Con k impar hay menos empates».
- **Texto** (3 frases): «te pareces a tus vecinos más cercanos», en un plegable «¿Qué es k-NN?» al final.
- **Disposición** (la cámara y la predicción siempre a la vista):
  - **Pantalla ancha (≥ 768 px):** dos columnas que empiezan a la misma altura.
    - **Izquierda, fija:** la cámara con la ganadora encima (esquina inferior, fondo opaco), «Lo que cree que es», la ganadora con ✓ y las barras de votos, «Cambiar cámara» y los avisos (lentitud, WebGL, errores). El video se achica para que la columna quepa; si aun así no cabe, se desplaza ella sola, nunca se corta.
    - **Derecha, la que se desplaza:** «Enséñale» (clases, «Añadir clase», «Borrar todo»), «Quién votó» (k y vecinos), «Siguiente: probar con un ejemplo difícil» y, al final, el plegable «¿Qué es k-NN?».
  - **Móvil (< 768 px):** una columna. La cámara queda fija arriba (36 % del alto) con la ganadora encima y las barras debajo; siguen «Cambiar cámara» y los avisos, «Enséñale», «Quién votó» y «Siguiente».
    - Solo es fija si la pantalla mide 560 px de alto o más. Con el teclado en pantalla (al editar un nombre) deja de ser fija, para que el campo no quede tapado.
    - Lo enfocado queda por debajo de la franja (`scroll-margin-top` con su alto real).
  - **Miniaturas:** dos filas como mucho. Se ven las más recientes y una casilla «+N más» con las que no caben, así «Mantén pulsado» y «Borrar» no se alejan con 30 ejemplos.
  - **«Quién votó» con k > 4:** filas bajas con miniatura, letra, nombre y distancia en una línea; una columna en el móvil y dos donde quepan (≥ 2 × 15rem).
  - **Verificado** a 360, 414, 768, 1024 y 1440 px (y 1280×650), con 0, 1 y 3 clases, una clase en 30/30, k = 10, un nombre largo y dos cámaras («Cambiar cámara» visible). Los 18 casos dan 0 problemas:
    - sin desborde horizontal, texto cortado, elementos tapados (comprobado con `elementFromPoint`), nada de la columna izquierda invadiendo la derecha, ni objetivos de menos de 44 px;
    - columnas a la misma altura (±2 px) y miniaturas en 2 filas como mucho;
    - con cada «Enseñar», «Borrar», nombre, k, −/+, «Siguiente» y el plegable enfocados, la cámara se ve y el control no queda tapado;
    - con teclado simulado (55 % del alto) en 360 y 414, el campo se ve entero.
- **Cierre:** el botón «Siguiente: probar con un ejemplo difícil» despliega un reto. Propone mostrar algo entre las dos primeras clases, con sus nombres, y comparar k = 1 con k = 10.
- **Ciclo de vida:**
  - **Al ocultar la pestaña:** se apaga la cámara y se liberan el modelo y el clasificador (quedan 0 tensores y 0 bytes, medido).
  - **Al volver:** se rehace el modelo desde los pesos en memoria, sin red, y se reconstruye el clasificador con lo enseñado.
  - **Al salir:** se libera todo.
- **Errores:**
  - Descarga fallida: «Reintentar», con el foco en él, y «Recargar la página».
  - Sin WebGL: wasm, y si no, cpu.
  - Ningún backend disponible: aviso.
  - **Vigilante del bucle de predicción** (corrige el aviso falso «El modelo dejó de responder»):
    - Límite por cuadro según el backend y lo medido: 8 × la inferencia típica, con un mínimo de 5 s (WebGL), 15 s (wasm) o 20 s (cpu). Durante el calentamiento no hay límite.
    - Un fallo o un cuadro sin respuesta: se descarta el cuadro y se reintenta solo, una vez («El modelo está tardando más de lo normal…»). Lo que llegue tarde del cuadro descartado se ignora.
    - El aviso sale solo si falla también el reintento, y dice qué pasó y qué hacer: «no responde» (colgado), «tuvo un error» o, solo si el error es de memoria, «se quedó sin memoria» (cierra otras pestañas o apps). Botón «Reiniciar el modelo», sin perder lo enseñado.
    - Al volver a la pestaña, rehacer el modelo también se reintenta una vez antes de avisar.
    - **Siempre a la consola,** también en producción: `[knn] falló la inferencia (backend …, intento N)` con el error, y `window.__knn.ultimoError`. Antes la causa solo se registraba en desarrollo.
- **Eventos** (solo con consentimiento): `module_started(knn)`, `camera_permission`, `class_added`, `examples_added(total)`, `k_changed(value)` y `module_completed(knn, seconds)`. El catálogo está en `docs/analytics.md`.
- **Accesibilidad:**
  - El foco va al título del laboratorio.
  - La ganadora se anuncia solo cuando cambia y se mantiene 1,5 s.
  - El efecto de k se anuncia: «k = 5: gana Mano con 4 de 5 votos».
  - Contraste: 69 de 69 (con la introducción, el «?», el quiz y la opinión).
- **Revisión de accesibilidad y errores** (agente B, una ronda): 9 hallazgos, todos corregidos (`docs/review-knn.md`).
  - Borrar una clase con la predicción en marcha ya no rompe el bucle.
  - El efecto de k ahora sí se anuncia.
  - El foco no cae al `<body>` al borrar, cancelar o reintentar.
  - La ráfaga se lanza con un toque corto.
  - Si MobileNet falla en WebGL, se pasa a wasm.
  - Ocultar y mostrar rápido la pestaña ya no deja dos modelos.
  - La ganadora se vuelve a anunciar tras borrar.
  - El margen bajo la franja fija se mide con su alto real.
- **Herramientas:** `window.__knn`, dentro del módulo, da backend, fps, ms por inferencia, intervalo, tensores y bytes.

### Capa de manos (`src/manos/`)
- **Qué es:** una capa reutilizable que convierte la mano (o el dedo) en punteros `{x, y, activo}` normalizados (0–1) y en espejo, como un selfie. Cualquier módulo puede usarla con `useManos` + `useTactil`.
- **Detector:** `@mediapipe/tasks-vision` 1.4.0 (versión exacta), HandLandmarker en modo VIDEO, 1 mano (2 opcional), delegado GPU con respaldo en CPU (si la GPU falla al crear o dos cuadros seguidos, se rehace en CPU).
- **En un Web Worker** (`trabajador.ts`): recibe `ImageBitmap` ya reducidos (`createImageBitmap` con `resizeWidth`), así el hilo principal solo copia el cuadro. Sin `OffscreenCanvas` (o Safari < 17) corre en el hilo principal con la variante clásica del wasm. `?hilo=principal` lo fuerza; `?delegado=cpu` fuerza CPU.
- **Archivos propios, nunca de una CDN:**
  - modelo `public/modelos/hand-landmarker-f16-v1/hand_landmarker.task` (7,8 MB, float16, sí va en el repo);
  - wasm en `public/modelos/mediapipe-vision-1.4.0/` (no va en el repo: lo copia de `node_modules` `scripts/preparar-manos.mjs`, que corre solo antes de `dev`, `build` y `build:pruebas`).
  - `npm run manos` descarga el modelo (si falta) y verifica su SHA-256; `--sin-red` solo verifica.
  - Si cambia la versión de MediaPipe o el modelo, cambia el nombre de su carpeta (`src/manos/recursos.ts`), así la caché nunca mezcla versiones.
- **PWA:** el modelo, el wasm y el JS de MediaPipe quedan fuera del precaché (no se descargan al instalar). Al usarlos se guardan en la caché `tactilia-manos` (CacheFirst): la segunda vez, sin red.
- **Carga diferida:** nada se descarga hasta pulsar «Activar cámara» en el módulo. La descarga muestra el progreso en MB; si falla: «Reintentar» o «Seguir con el dedo».
- **Puntero de la mano:** el cursor es la punta del índice (8); `activo` = pellizco, con umbral relativo al tamaño de la mano (distancia 4–8 / distancia 0–9, corregida por la proporción del video) e histéresis (entra < 0,30, sale > 0,45). Filtro One Euro sobre el cursor. Gestos: pellizco, palma abierta y puño (el puño gana al pellizco).
- **Ritmo:** como mucho 30 inferencias/s, entrada de 320 px de ancho; si el detector o la interfaz no dan abasto 1,5 s, baja: 24/s → 15/s a 256 px → 10/s. Vuelve a subir tras 4 s holgados. Un solo cuadro en vuelo.
- **Táctil:** `useTactil` da un puntero por dedo (eventos `pointer`), activo mientras está apoyado. El ratón también.
- **Dibujo:** los 21 puntos y el esqueleto (`dibujo.ts`), con un interruptor «Ver los puntos de la mano».
- **Privacidad y recursos:** pantalla previa al permiso: «El video nunca sale de tu teléfono». Al salir del módulo o al ocultar la pestaña se apaga la cámara y se cierra el worker (y con él el modelo). Al volver se rehace desde la memoria, sin descargar otra vez.
- **Herramientas:** `window.__manos` (modo, delegado, nivel, ancho de entrada, inferencias/s, ms por inferencia y por cuadro, fps de la interfaz, manos, calentamiento, último error).
- **Piezas de vista compartidas** (salieron de «Recta» al hacer «Bajar la montaña»): `EstadoManos.tsx` (+ `estado.css`, clase `manos-estado`: sin cámara, errores con «Intentar de nuevo»/«Reintentar» y «Seguir con el dedo», descarga con progreso, «Veo tu mano…») y `vista.ts` (`usePantallaAncha`, `useAspectoVideo`, `useVideoEspejo`, `useFondoQuieto`). «Recta» las usa igual que antes (`npm run test:recta` pasa).

### Módulo «Recta con la mano» (regresión lineal), en `src/experimentos/recta/`
- **Ruta:** `/modulo/recta`, tercera tarjeta de la portada. Flujo: introducción → quiz previo (3 preguntas de 4 opciones: qué mide el MSE, qué es la «mejor» recta, qué controla m; con el vocabulario del módulo: «Inclinación (m)», «Altura en x = 0 (b)», «Ajuste óptimo») → pantalla de permiso (o «Jugar con el dedo») → laboratorio → quiz final → opinión.
- **Gráfico** (lienzo con ejes 0–10, sobre el video con un velo del color del fondo):
  - Modo «Poner puntos»: pellizco o toque pone un punto; sobre un punto, lo quita (30 como mucho).
  - Modo «Mover recta»: una mano (o un dedo) arrastra la recta entera; con dos manos (o dos dedos), una fija el pivote y la otra la inclinación. Con el dedo también hay manijas: el centro mueve, el extremo inclina.
  - Un puño sostenido 1 s cambia de modo (una vez por puño).
- **Error en vivo:** MSE, el mínimo posible (mínimos cuadrados), un medidor de cercanía, la ecuación y los residuos como segmentos verticales punteados.
- **«Ajuste óptimo»:** anima la recta hasta la de mínimos cuadrados (0,9 s; al instante con movimiento reducido). Si faltan puntos, lo avisa (lector de pantalla incluido).
- **Se completa** con 5 puntos o más y la recta movida por la persona hasta menos de un 25 % sobre el mínimo (+0,1). «Ajuste óptimo» solo no cuenta.
- **Sin cámara, todo funciona:** dedo, ratón, teclado (en «Poner puntos», las flechas mueven una mira y Enter pone o quita; en «Mover recta», ↑↓ suben y bajan la recta y ←→ la inclinan; con Shift, pasos más grandes) y deslizadores de m y b con botones de 44 px.
- **Texto corto** sobre el error: qué es un residuo, por qué se elevan al cuadrado y por qué «mejor» es «menos error».
- **Eventos** (con consentimiento, `docs/analytics.md`): `module_started`, `camera_permission`, `points_added`, `line_moved` (`hand`, `touch` o `controls`), `best_fit_clicked`, `module_completed`.
- **Opinión:** se pide al final, como en los otros módulos (`linear_regression` está en `OPINION_ACEPTADA` y en la regla de `feedback` de `firestore.rules`). Funciona en producción cuando se publiquen esas reglas.
- **Pantalla ancha (≥ 900 px):** el escenario manda.
  - La cámara + el gráfico ocupan ~65 % del ancho (66 % a 1440×900, 62 % a 1280×720, donde un video 4:3 lo limita el alto) y caben enteros a la vista, con la proporción del video: se ve el cuadro entero (zoom 1), sin deformar ni recortar. Los márgenes de los ejes dejan ver el video con un velo (`VELO_MARGEN`, 0,8; números a 5,8:1).
  - En el móvil, como antes: el video ampliado 1,25 (se ve el centro, para llegar a los bordes del gráfico sin sacar la mano del cuadro).
  - El modo, «Ajuste óptimo», el error, los controles y el texto van en una columna lateral (~30 %), en el mismo orden. El escenario es sticky.
  - «Pantalla completa» (Fullscreen API, o `webkit` en iPad; sin ella, se simula cubriendo la ventana, y Escape la cierra). Dentro se ve el error encima del gráfico; el «?» se oculta (su diálogo quedaría fuera).
  - Con la cámara en pantalla ancha, el fondo animado se detiene (sin cambiar la preferencia de la persona).
- **El video se ve en su propio `<video>`, debajo del lienzo** (`object-fit: cover` + `scale(zoom)`, que es exactamente `rectVideo` de `geometria.ts`, lo mismo que usa la mano: el cursor coincide con el dedo). El lienzo es transparente y solo se redibuja cuando algo cambia (la mano, ~10 veces por segundo), no a cada cuadro de la cámara.
- **Diseño:** dirección C, objetivos de 44 px, contraste revisado con `scripts/contraste.py` (también los trazos sobre el peor píxel del video). En el móvil se ven el gráfico, el modo, «Ajuste óptimo» y el error sin desplazar (360×740 a 1440×900, probado).
- **Pruebas:** `tests/unit/manos.test.ts`, `tests/unit/recta.test.ts` (en `npm test`) y `npm run test:recta` (después de `npm run build:pruebas`), que usa una cámara falsa con la foto de una mano (`tests/e2e/recursos/`, Apache 2.0) y comprueba que el detector la ve, que todo se descarga de nuestro dominio, los eventos, el teclado, el movimiento reducido, ocultar la pestaña y salir, y el diseño en 5 anchos.
- **Herramientas:** `window.__recta()` da puntos, recta, error, mínimo y modo.
- **`?debug=1`** (p. ej. `/modulo/recta?debug=1`): panel fijo abajo, para leer en el celular sin `chrome://inspect`. Muestra estado del detector, delegado (GPU/CPU) y modo (worker o hilo), inferencias/s, fps de la interfaz, ms de la inferencia y del cuadro, nivel, manos, arranque, memoria (`performance.memory`: heap de JS del hilo principal, solo Chrome; no incluye el worker, y `navigator.deviceMemory`) y el último error (del detector, de la cámara o cualquier `console.error` o error de la página). No tapa los toques.

### Módulo «Bajar la montaña» (descenso de gradiente), en `src/experimentos/descenso/`
- **Ruta:** `/modulo/descenso`, cuarta tarjeta de la portada («> descenso de gradiente»). Flujo: introducción → quiz previo (3 preguntas de 4 opciones) → pantalla de permiso (o «Jugar con el dedo») → laboratorio → quiz final → opinión.
- **La idea:** el error es un paisaje. Un mapa de contornos de L(a, b) con a ∈ [−4, 4] y b ∈ [−3, 3] (4:3, como la escena): oscuro = poco error, claro = mucho, en 6 paradas del índigo al lavanda (`COLORES_MAPA`, `mapa.ts`) y 12 bandas con líneas de contorno.
- **Dos niveles** (`paisajes.ts`, funciones puras y deterministas):
  1. **Valle simple:** cuenco cuadrático alargado y girado 30°, mínimo 0 en (1, 0). Curvaturas 0,5 y 2,4: con tasa > 1/2,4 ≈ 0,42 se pasa del fondo; > 2/2,4 ≈ 0,83 diverge. Empieza abajo a la izquierda (−2,8; −2,2), desde donde los rebotes se ven dentro del mapa antes de salirse.
  2. **Varios valles:** tres pozos gaussianos sobre un cuenco suave. Mínimo global 0,10 en (1,84; −0,97); locales 0,86 en (−1,93; 1,35) y 1,09 en (−0,86; −1,83). Desde el inicio (−3,2; 2,5) cae siempre en un local (la lección); desde la derecha, en el global.
- **Fases:**
  - **Explora:** el puntero (pellizco o dedo apoyado) lleva la bolita; el error se ve en vivo y «Lo más bajo a ojo» guarda el mejor encontrado. Una flecha blanca marca hacia dónde baja más rápido (contra el gradiente), con largo según la pendiente.
  - **Suelta:** palma abierta sostenida 0,4 s, «Soltar» o Enter. Baja sola: punto − tasa × gradiente, 8 pasos por segundo, deslizándose entre paso y paso; se ve el rastro con un punto por paso, el error y el número de pasos. Puño sostenido 0,5 s, «Pausa» o Enter la detienen; «Seguir» continúa. «Reiniciar» la devuelve a donde se soltó.
  - **Termina** al llegar al fondo (gradiente < 0,01), tras 400 pasos o si se sale (más allá de 3 veces el mapa: mientras tanto se dibuja en el borde con una flecha hacia donde está, y su zigzag cruza el mapa).
- **Tasa de aprendizaje** (0,01 a 2, escala logarítmica, 0,20 al empezar; se ve siempre en la lectura): con **dos manos**, la distancia entre ellas (separadas = alta; entre 12 % y 75 % del ancho de la escena; se dibuja la línea entre las manos con «tasa 0,35»). Con dos manos no se agarra la bolita ni cuentan los gestos. **«Tasa con dos manos»:** encendida por defecto en escritorio (puntero fino y ≥ 900 px); en pantallas táctiles o estrechas, apagada (se usa el control deslizante y el detector sigue 1 mano, más liviano). El botón la cambia en los dos casos. Alternativa: control deslizante con − y + de 44 px. Cambiarla en marcha vale desde el siguiente paso: se siente al instante.
- **Avisos en palabras sencillas** (con ⚠ y borde, no solo color; también al lector de pantalla): «Rebota de un lado a otro: la tasa es alta. Si la subes más, se escapa», «¡Se salió del mapa! La tasa es demasiado alta: cada paso se pasa del fondo y cae más arriba del otro lado», «Avanza muy poquito en cada paso: la tasa es muy baja», «¡Llegó al fondo en N pasos!» y, en el nivel 2, «Se quedó en un valle que no es el más hondo: un mínimo local…», con una estrella en el mínimo global.
- **Meta** (lista con ✓, en el panel): llegar al fondo del valle simple, hacer que se salga con una tasa alta y soltarla en «Varios valles». Las tres completan el módulo.
- **Texto** «¿Qué es el gradiente?»: hacia dónde sube más rápido, por qué se va al revés, qué hace la tasa y qué es un mínimo local.
- **Cámara:** igual que «Recta»: pantalla previa, «Jugar con el dedo» siempre, detector en el worker, la cámara y el detector se liberan al ocultar la pestaña y al salir. La cámara se ve en chico abajo a la derecha del mapa (el mismo encuadre que ve el detector, con zoom 1,25), con «Ver la cámara» para ocultarla. Dos manos solo con «Tasa con dos manos» encendida (por defecto en escritorio, ver arriba). El mapa es opaco: el video no va debajo.
- **Rendimiento:** dos lienzos apilados. El mapa se pinta **una vez por nivel y tamaño** en un lienzo fuera de pantalla (`OffscreenCanvas`, o un `<canvas>` suelto) y se copia al visible solo cuando cambia el nivel o el tamaño (caché de un tamaño por nivel: volver al nivel 1 no lo repinta). En marcha solo se redibuja la capa de arriba (bolita, rastro, flecha, manos). Medido abajo («Rendimiento»).
- **Pantalla ancha (≥ 900 px):** mapa sticky a la izquierda (66 % del ancho a 1440×900, 62 % a 1280×720), panel a la derecha. «Pantalla completa» como en «Recta» (con error, pasos, tasa y fase encima). En el móvil (360×740 a 414×896), el mapa, «Soltar»/«Reiniciar» y el error se ven sin desplazar.
- **Sin cámara, todo funciona:** dedo o ratón, y teclado sobre el mapa (flechas mueven la bolita, Shift para pasos de 0,5; Enter o espacio sueltan y pausan).
- **Movimiento reducido:** 4 pasos por segundo y sin deslizarse entre uno y otro (la bolita salta de paso en paso).
- **Quiz:** 3 preguntas de **4 opciones** (las otras tienen 3) en `PREGUNTAS.gradient_descent`: qué hace el descenso de gradiente, qué pasa con una tasa muy alta y qué puede pasar con varios valles (mínimo local). Opciones barajadas en cada intento; las explicaciones solo tras el quiz final. Un módulo con la lista vacía se salta el quiz (`tieneQuiz`), por si hace falta en otro.
- **Opinión:** «¿Qué tal estuvo?» al final. `gradient_descent` está en `OPINION_ACEPTADA` y en la regla de `feedback` de `firestore.rules` (publicadas).
- **Eventos** (con consentimiento, `docs/analytics.md`): `module_started(gradient_descent)`, `camera_permission(result)`, `ball_released(level, learning_rate, source)`, `learning_rate_changed(value, source)`, `diverged(level, learning_rate, steps)`, `level_changed(level)`, `module_completed(gradient_descent, seconds)`.
- **Diseño:** dirección C, objetivos de 44 px, contraste en `scripts/contraste.py`: la bolita y el rastro llevan núcleo de luz y funda del color de fondo; en todo el degradado del mapa (muestreado cada 0,5 %) al menos uno de los dos pasa 3:1 (peor caso 3,84:1).
- **Pruebas:** `tests/unit/descenso.test.ts` (en `npm test`, 25 pruebas): gradiente analítico frente a numérico (diferencias centrales) en 500 puntos por nivel, determinismo, mínimos declarados (gradiente ~0, error, global primero, ninguno más en 300 inicios), convexidad del nivel 1, un paso, converge/rebota/diverge/lenta con sus tasas, mínimo local y global en el nivel 2, escala de la tasa, tasa con dos manos, geometría del mapa, colores y búfer del paisaje, y el control (dedo, pellizco, palma, puño, dos manos). `npm run test:descenso` (tras `npm run build:pruebas`): portada, el flujo con el dedo, teclado y movimiento reducido, la cámara falsa, 5 anchos y pantalla ancha y completa.
- **Herramientas:** `window.__descenso()` da nivel, bolita, fase, pasos, error, tasa, final, diagnóstico, metas, si quedó en un mínimo local, el origen del recorrido, y cuántas veces se pintó el mapa (y cuánto tardó) y la capa. `?debug=1` muestra el panel de depuración de las manos.

### Página de privacidad (`/privacidad`, `src/pantallas/Privacidad.tsx`)
- **Enlaces:** «Política de privacidad» en el pie de la portada, y «Qué guardamos y por qué» en el aviso de consentimiento (el mismo que reabre «Privacidad y métricas»).
- **Contenido** (revisado contra el código, solo lo real): quién la hace; qué se guarda en Firestore (`users/{uid}`: identificador anónimo y fechas de primera y última visita; `feedback/{id}`: estrellas, comentario y módulo, solo si se envía) con el aviso de no escribir datos personales; la cámara (todo en el dispositivo, modelos desde `/modelos/` de nuestro dominio); Analytics solo con «Aceptar», qué se mide y que no se mide nada personal; qué guarda el navegador (`localStorage` `tactilia-*`, la sesión anónima, la caché de la PWA); menores; cómo pedir el borrado y cuánto se conservan; fecha.
- **Métricas:** muestra si están activadas en este navegador y las cambia ahí mismo.
- **Visitarla no crea un identificador:** `App.tsx` inicia la sesión anónima (`iniciarSesion`) al entrar en cualquier ruta salvo `/privacidad`. Antes se iniciaba en `main.tsx` para todas, así que abrir solo esta página creaba un usuario anónimo. Si se llega desde otra pantalla con la sesión aún creándose, la página espera a que termine (`sesionEnCurso`) antes de decir si hay identificador.
- **Borrar datos:** muestra el identificador anónimo de este navegador (sin crear uno si no existe) con «Copiar identificador», para enviarlo por correo. El borrado se hace a mano en la consola de Firebase: `users/{uid}` y los `feedback` con ese `uid`. Las reglas no dejan borrar desde la app. Analytics no lleva el `uid` (no hay `setUserId`), así que esos datos no se pueden buscar por él.
- **Contacto:** `CORREO_CONTACTO` (ypdv.26@gmail.com). Con identificador, «Pedir el borrado por correo» abre un correo con el asunto y el identificador ya escritos.
- **Pendiente marcado en el código:** `PENDIENTE(revisión legal Ley 29733)` en la sección de menores.
- **Pruebas:** `npm run test:privacidad` (enlaces, contenido, que visitarla no crea un usuario anónimo y que la portada sí, títulos y foco, teclado, interruptor de métricas, 44 px y sin desborde en 5 anchos). Contraste: 7 pares nuevos en `scripts/contraste.py`.

### Logo oficial
- **Fuente:** `public/branding/logo-fuente.png`, un PNG de 2048×2048 con transparencia (sin fondo). No se sube al repo (`.gitignore`) y se quita de `dist/` al compilar; tampoco está en el precaché ni en el bundle.
- **Generación:** `npm run iconos` (`scripts/generar-iconos.mjs`, con sharp, sin servicios externos).
  - Solo recorta y escala de forma proporcional, sin recolorear, sobre el azul noche `#0d1033`.
  - Cada PNG se guarda con paleta si no se distingue del color real: error medio < 1,1 sobre 255, comparado a ojo con zoom.
- **Archivos:**

  | Archivo | Qué es | Peso |
  |---|---|---|
  | `icon-192.png` | símbolo completo | 4,9 KB |
  | `icon-512.png` | símbolo completo | 26,5 KB |
  | `icon-maskable-512.png` | lo opaco del símbolo dentro del círculo seguro (59 % × 67 %) | 20,9 KB |
  | `apple-touch-icon.png` | 180 px | 4,1 KB |
  | `favicon.ico` | 16 y 32 px solo con el «Ti» (las ondas no se leen a ese tamaño); 48 px con el símbolo completo | 3,6 KB |
  | `favicon-32.png` | solo el «Ti» | 0,5 KB |
  | `og-image.png` | 1200×630, símbolo y wordmark | 21,7 KB |
  | `src/assets/simbolo.png` | portada, 224 px para verse a 112 | 8,5 KB |

- **Portada:** el símbolo va sobre el h1 «TáctilIA», como en el logo oficial. Es decorativo (`alt=""`): el nombre lo dice el h1.
- **Lighthouse 11** (la 12 ya no audita PWA): PWA 1 de 1, instalable y con maskable válido.

### Firebase (verificado en el proyecto real)
- **`src/servicios/firebase.ts`:** lee `VITE_FIREBASE_*` de `.env.local`, que no se sube al repositorio. Sin configuración, la app funciona sin Firebase.
- **Sesión anónima** (`src/servicios/sesion.ts`): un usuario por navegador, recordado entre visitas.
- **Documento `users/{uid}`:** `{ creadoEn, ultimaVisita, version: 1 }`, sin datos personales.
- **`firestore.rules` publicadas:**
  - Cada usuario solo lee y crea su propio documento, con esos campos exactos.
  - Después, solo puede cambiar `ultimaVisita`.
  - Todo lo demás está cerrado.
- **Consentimiento de métricas:**
  - Aviso con «Aceptar» y «Ahora no».
  - Analytics apagado por defecto.
  - La decisión se guarda en `localStorage` y se cambia desde el pie.
  - Accesible: foco gestionado, botones de 44 px.
  - Solo aparece en la portada, así que nunca tapa la cámara.
- **Analytics** (`track()`):
  - Eventos `modulo_abierto` y `fondo_pausado`.
  - Sin señales de Google ni personalización de anuncios.
- **Modo tester** (`?tester=1` / `?tester=0`): propiedad de usuario `tester` y `traffic_type: "internal"`. Cómo filtrarlo: `docs/analytics.md`.

## Falta
- **Módulos por hacer (3 de 7):** Entrena tu modelo (transferencia, el siguiente), Dibuja un número (red neuronal) y Ajusta la temperatura (muestreo).
- **Filtros en vivo y ¿Qué ve la cámara?:** probarlos en teléfonos reales, de gama media y baja. Las mediciones son en un móvil emulado. En k-NN importa sobre todo la GPU real (ver «Rendimiento»).
  - Al entrar en las de cámara, usar `useFondoSutil()`.
- **Activar el filtro de tráfico interno** en GA4 (opción A de `docs/analytics.md`).
- **Restringir la clave web** a los dominios permitidos, entre ellos `tactilia.vercel.app` (Google Cloud → Credenciales).
- **App Check (reCAPTCHA Enterprise),** para que solo la app pueda escribir en Firestore. Además, hoy `feedback` no tiene límite por usuario: una sesión anónima podría crear muchos documentos.
- **Opinión, caso raro:** si se pierde la confirmación del servidor, el SDK reenvía la escritura. Eso cuenta como `update`, que las reglas niegan, así que la opinión queda guardada pero la app dice que falló. Ver `docs/review-cierre.md`, n.º 10.
- **Revisar con TalkBack o VoiceOver** que el aviso «¡Completaste el módulo!» de k-NN no quede tapado por los anuncios de clases y predicción.
- **Limpieza de usuarios anónimos inactivos:** hoy se acumulan sin límite. Se puede activar en Identity Platform o con una tarea programada.
- **Privacidad (página `/privacidad`):**
  - Confirmar la sección de menores con asesoría legal (`PENDIENTE(revisión legal Ley 29733)`).
  - Decidir un plazo de conservación. Hoy los datos se guardan «hasta que pidas borrarlos»; si se activa la limpieza de usuarios inactivos, actualizar la página. Revisar también la retención de datos configurada en GA4 (la página solo dice «un tiempo limitado»).
- **Privacidad con menores:** revisar con el colegio la política de privacidad y el consentimiento de madres, padres o tutores para estudiantes menores de edad. En Perú aplica la Ley 29733 de protección de datos personales.
- **Probar las reglas con el emulador** (`firebase emulators:start --only firestore`, necesita Java): ya están publicadas, pero solo se revisaron a mano.
- **Pruebas automáticas:** ya están en `tests/` las de k-NN, la intro y el cierre (`npm test`, `npm run test:e2e`, `npm run test:cierre`). Faltan las de fondo, texto, consentimiento y PWA, y llevarlas a CI.
- **k-NN en móvil apaisado de poco alto** (p. ej. 740×360): la franja no es fija, así que al enseñar la cámara puede salir de la vista.
- **og:image absoluta:** hoy es relativa. En Vercel se completa sola con el dominio de producción; si no, definir `VITE_SITIO_URL`.
- **Recta con la mano (en `main` desde 2026-12-14):**
  - Probar en teléfonos reales (lista en el mensaje de entrega): el detector en GPU real, la distancia de la mano, el pellizco con poca luz.
  - Comprobar que Vercel sirva comprimidos el modelo y el wasm de `public/modelos/` (el wasm baja de 14,8 a ~4,2 MB con gzip).
- **Bajar la montaña (en `main` desde 2026-12-14):**
  - Probar en teléfonos reales: la palma abierta y el puño con poca luz, la tasa con dos manos (¿se distinguen bien juntas?) y el costo de detectar 2 manos en gama baja.

## Despliegue (Vercel)
- **En producción:** https://tactilia.vercel.app (proyecto `tactilia`). Cada push a `main` se despliega solo.
- `vercel.json` compila con `npm run build` y publica `dist/`.
- **Rutas:** todas las rutas sin extensión (`/`, `/modulo/:id`, etc.) se reescriben a `/index.html`. Así funcionan al recargar o al abrir un enlace directo.
- **Archivos:** los que existen (`sw.js`, el manifiesto, los íconos, `guia-visual.html`) se sirven tal cual. Un asset que falta responde 404 en lugar del HTML, para que una versión vieja nunca ejecute HTML como JavaScript.
- **Caché:** `/sw.js` se revalida siempre, para que las actualizaciones de la PWA lleguen. `/assets/*` es inmutable, porque cada archivo lleva su hash.
- **Service worker:** sirve `index.html` para las navegaciones de la app (también sin conexión) y deja pasar las guías.
- **Probado** con un emulador de las reglas de Vercel: enlace directo y recarga en `/modulo/:id`, con y sin service worker, sin conexión, rutas desconocidas y guía.
- **Variables de entorno:** en Vercel hay que cargar las mismas `VITE_FIREBASE_*` de `.env.local`, en Settings → Environment Variables.

## Rendimiento

App en un móvil emulado de 360×740, sin GPU, 10 s por caso. CPU es el uso del hilo principal.

**Fondo dibujado a 30 fps** (antes, 60 en modo completo):

| Gama | Modo | Uso | Antes: UI y CPU | Ahora: UI y CPU |
|---|---|---|---|---|
| Media (CPU ×4) | completo | en reposo | 57 fps, 82 % | 60 fps, 41 % |
| Media (CPU ×4) | completo | con toques | 60 fps, 80 % | 60 fps, 50 % |
| Baja (CPU ×6) | completo | en reposo | 57 fps, 99 % | 59 fps, 68 % |
| Baja (CPU ×6) | completo | con toques | 49 fps, 99 % | 57 fps, 82 % |
| Media (CPU ×4) | reducido | con toques | 60 fps, 46 % | 60 fps, 50 % |
| Baja (CPU ×6) | reducido | con toques | 58 fps, 74 % | 60 fps, 73 % |

- El modo reducido ya dibujaba a 30 fps, así que no cambia; las diferencias que se ven son ruido de la medición.
- Con CPU ×20, el modo ligero entra solo y la interfaz vuelve a unos 57 fps.

**Filtros en vivo** (cámara simulada a 30 fps, filtro aplicado; «Proceso» es lo que tarda un cuadro):

| Gama | Filtro | Filtro en vivo | UI | Proceso por cuadro | CPU |
|---|---|---|---|---|---|
| Media (CPU ×4) | Identidad | 28 fps | 60 fps | 6,6 ms | 52 % |
| Media (CPU ×4) | Bordes | 30 fps | 60 fps | 8,0 ms | 49 % |
| Baja (CPU ×6) | Identidad | 25 fps | 60 fps | 11,3 ms | 64 % |
| Baja (CPU ×6) | Bordes | 25 fps | 60 fps | 11,7 ms | 66 % |

- Con el fondo a 30 fps, la gama baja ocupaba el 94–98 % de la CPU y la UI caía a 45–55 fps. Por eso, en el módulo el fondo dibuja a 12 fps.
- Con el fondo en pausa, la gama baja llega a 29–30 fps de filtro, con un 55 % de CPU.

**¿Qué ve la cámara?: carga en la primera visita.** Medida en un móvil emulado de 360×740, sin caché ni service worker, con gzip. Es el tiempo desde que se toca la tarjeta hasta «Activar cámara».

| Red | CPU ×1 | CPU ×4 |
|---|---|---|
| 4G (perfil de Lighthouse: 1,6 Mbps, 150 ms) | 8,0 s | 8,0 s |
| 4G rápido (9 Mbps, 60 ms) | 3,1 s | 3,6 s |

- **Se descargan 1.076 KB:**
  - pesos: 847 KB (casi no se comprimen);
  - TensorFlow.js: 215 KB;
  - módulo: 11 KB;
  - `model.json`: 2,5 KB.
- **Brotli,** que usa Vercel, reduce algo el JavaScript.
- **Segunda visita:** del service worker, 0 KB de red. Tarda de 0,9 a 1,2 s, porque calienta el modelo.

**¿Qué ve la cámara?: en marcha.** Cámara simulada, dos clases enseñadas y 10 s de muestra por caso. «UI» son los fps de la interfaz.

| Gama | Backend | Inferencias/s | ms por inferencia | UI |
|---|---|---|---|---|
| Media (CPU ×4) | WebGL* | 8,7 | 83 | 60 fps |
| Baja (CPU ×6) | WebGL* | 4,4–7,1 | 98–179 | 48–55 fps |
| Media (CPU ×4) | wasm | 6,9 | 50 | 51 fps |
| Baja (CPU ×6) | wasm | 4,5 | 72 | 44 fps |
| Media (CPU ×4) | cpu | 0,5 | 690 | 39 fps |
| Baja (CPU ×6) | cpu | 0,4 | 984 | 34 fps |

- **\* WebGL** aquí es SwiftShader, una GPU por software que corre en otro proceso. La emulación de CPU no la frena y comparte procesador con todo lo demás, así que estos números varían entre corridas y no representan la GPU de un teléfono real. Hay que medirlo en teléfonos reales.
- **wasm y cpu,** antes del ajuste al ritmo (× 3), llevaban la interfaz a 37 y 22 fps (wasm) y a 17 y 4 fps (cpu). Esta tabla es de antes del ritmo de 1–3 por segundo; ver la siguiente.

**¿Qué ve la cámara?: prueba de regresión del vigilante** (`npm run test:e2e`, móvil de 414×896 sin limitar la CPU; 3 clases × 30 ejemplos, k cambiado 6 veces, luego se borra una clase y sigue 10 s con 2 × 30):

| Backend | Calentamiento | ms por inferencia (3 / 2 clases) | Predicciones/s | Enseñar 30 | Error |
|---|---|---|---|---|---|
| WebGL* | 684 ms | 66 / 141 | 10,3 → 6,9 | 8,6–17,2 s | ninguno |
| wasm | 101 ms | 42 / 24 | 3,1 → 3,0 | 9,9–11,3 s | ninguno |
| cpu | 278 ms | 162 / 153 | 3,1 → 3,0 | 7,6–9,3 s | ninguno |
| cpu, CPU ×6 (otra corrida) | 1.110 ms | 900–970 | 0,7 (cada ~1,4 s) | 46 s | ninguno en 93 s enseñando + 39 s prediciendo |

- En los tres backends, además, se sabotean cuadros: uno de 4 s no da error; un fallo suelto se reintenta sin aviso; dos seguidos muestran «El modelo tuvo un error… Pulsa «Reiniciar el modelo»», que lo recupera. 62 tensores al final.
- **El aviso original no se pudo reproducir** (sin WebGL, con wasm y cpu, CPU ×6, 3 × 30, borrando clases, cambiando k, ocultando la pestaña). Antes salía ante cualquier excepción de un solo cuadro, sin reintento, culpaba siempre a la memoria, y la causa solo iba a la consola en desarrollo. Ahora la causa queda siempre en la consola: si vuelve a salir, el mensaje `[knn] …` dirá cuál es.
- **Memoria:**
  - 62 tensores, constantes durante 60 s: el modelo y los ejemplos, unos 1,8 MB.
  - El heap de JS, tras forzar la recolección de basura, varía de +0,2 a +0,7 MB en 60 s, que es ruido.
  - Con la pestaña oculta, 0 tensores.

**Recta con la mano: descarga** (la primera vez; después sale de la caché `tactilia-manos` del service worker, 0 KB de red):

| Archivo | Sin comprimir | gzip | brotli |
|---|---|---|---|
| Modelo `hand_landmarker.task` | 7,82 MB | 5,80 MB | 5,37 MB |
| wasm de MediaPipe (worker) | 14,75 MB | 4,20 MB | 2,91 MB |
| Cargador del wasm | 0,34 MB | 0,08 MB | 0,07 MB |
| Worker con MediaPipe | 0,16 MB | 0,05 MB | 0,04 MB |
| Módulo (JS + CSS) | 0,04 MB | 0,02 MB | 0,01 MB |
| **Total** | **23,1 MB** | **10,1 MB** | **8,4 MB** |

- Sin cámara («Jugar con el dedo») solo baja el módulo: 15 KB con gzip.
- El modelo casi no se comprime: cuesta lo mismo en cualquier servidor. El wasm sí: conviene comprobar que el servidor lo comprima.
- La variante del wasm para el hilo principal (respaldo, Safari < 17) pesa lo mismo y solo se descarga si hace falta.

**Recta con la mano: tamaño de la vista frente a costo** (cámara simulada, CPU sin limitar, delegado CPU, 12 s por caso, dos rondas). La entrada al detector no depende del tamaño en pantalla: 256–320 px de ancho siempre.

| Vista | Escena | Antes: ms inferencia, UI | Ahora: ms inferencia, UI |
|---|---|---|---|
| Móvil 414×896 | 366 px | 84–88 ms, 55 fps | 44–45 ms, 60 fps |
| Escritorio 1440×900 | 958 px | 200–207 ms, 29 fps | 58–59 ms, 60 fps |
| Pantalla completa 1920×1080 | 1440 px | 237–239 ms, 27 fps | 37–43 ms, 60 fps |

- **«Antes»** es el escenario grande con el video dibujado en el lienzo a 30 fps y el fondo animado: la vista grande sí le quitaba velocidad al detector (el hilo principal estaba libre, 4 %; lo que competía era pintar). Aislado a 1440×900: sin el fondo, 136 ms; sin dibujar el video, 147 ms; sin los dos, 111 ms.
- **«Ahora»**, con el `<video>` bajo el lienzo y el fondo quieto en pantalla ancha, la vista grande cuesta casi lo mismo que la del móvil, y el móvil también mejora.
- Aquí todo se pinta por software (SwiftShader): con una GPU real, pintar cuesta mucho menos; la diferencia debería ser menor aún.

**Recta con la mano: en marcha** (`node tests/e2e/medir-manos.mjs`). Móvil emulado de 360×740, DPR 2, cámara simulada con la foto de una mano, 4 s para asentarse (15 s si se pide GPU) y 10 s de muestra por caso. «ms»: inferencia en el worker / cuadro completo (con la reducción y el viaje). «Hilo principal»: ocupación del hilo de la interfaz. «CPU página»: el proceso entero (hilo principal + worker; > 100 % = más de un núcleo). «Memoria»: RSS del proceso / heap de JS del hilo principal.

| Gama | Fondo | Detector | Inferencias/s | ms | UI | Hilo principal | CPU página | Memoria |
|---|---|---|---|---|---|---|---|---|
| Media (CPU ×4) | completo | sin cámara (dedo) | — | — | 60 fps | 6 % | 86 % | 149 MB |
| Media (CPU ×4) | completo | worker, CPU | 9,4 | 94 / 100 | 51 fps | 22 % | 127 % | 374 MB |
| Media (CPU ×4) | ligero | worker, CPU | 9,6 | 92 / 98 | 52 fps | 22 % | 128 % | 381 MB |
| Media (CPU ×4) | completo | worker, GPU* sin respaldo | 3,0 | 393 / 401 | 17 fps | 8 % | 82 % | 357 MB |
| Media (CPU ×4) | completo | worker, pide GPU* → pasa a CPU | 10,0 | 79 / 85 | 56 fps | 20 % | 127 % | 353 MB |
| Media (CPU ×4) | completo | hilo principal, CPU | 7,1 | 148 / 161 | 7 fps | 101 % | 105 % | 337 MB |
| Baja (CPU ×6) | completo | sin cámara (dedo) | — | — | 60 fps | 9 % | 93 % | 146 MB |
| Baja (CPU ×6) | completo | worker, CPU | 6,7 | 147 / 161 | 38 fps | 31 % | 128 % | 367 MB |
| Baja (CPU ×6) | ligero | worker, CPU | 8,4 | 113 / 125 | 46 fps | 33 % | 135 % | 381 MB |
| Baja (CPU ×6) | completo | worker, GPU* sin respaldo | 2,9 | 406 / 419 | 17 fps | 12 % | 90 % | 345 MB |
| Baja (CPU ×6) | completo | worker, pide GPU* → pasa a CPU | 10,1 | 76 / 84 | 56 fps | 32 % | 136 % | 352 MB |
| Baja (CPU ×6) | ligero | worker, pide GPU* → pasa a CPU | 10,1 | 75 / 83 | 56 fps | 32 % | 137 % | 392 MB |
| Baja (CPU ×6) | completo | hilo principal, CPU | 5,0 | 219 / 234 | 5 fps | 102 % | 108 % | 334 MB |

- **En todos los casos con cámara, el ritmo termina en el último nivel** (10 inferencias/s a 256 px). Para mover una recta alcanza; el filtro One Euro suaviza el cursor entre detecciones.
- **El worker es lo que salva la interfaz:** la misma inferencia en el hilo principal deja la UI en 5–7 fps. Por eso el hilo principal es solo un respaldo (sin `OffscreenCanvas`, o Safari < 17).
- **\* GPU aquí es SwiftShader** (por software, en el proceso de la GPU): 400 ms por inferencia, y como comparte ese proceso con el dibujo de la página, traba la interfaz (17 fps). Por eso se añadió el respaldo: si en el último nivel la UI sigue por debajo de 30 fps durante 3 s, se rehace el detector en CPU. Con una GPU real debería ser mucho más rápido y el respaldo no debería saltar, pero no está medido: **hay que comprobarlo en teléfonos reales** (`window.__manos.delegado` y `ultimoError`).
- **Fondo completo frente a ligero:** en gama media no cambia (51 frente a 52 fps; el fondo ya dibuja a 12 fps en el módulo). En gama baja, el modo ligero da 8 fps más a la interfaz (46 frente a 38) y 1,7 inferencias/s más. Además, el fondo baja de nivel solo cuando hace falta.
- **Memoria:** el detector suma unos 200–240 MB al proceso (el wasm, el modelo y los búferes de la GPU o de XNNPACK, todo en el worker). El heap de JS del hilo principal no cambia (5–8 MB). Al ocultar la pestaña o salir del módulo se cierra el worker y se libera.
- **Calentamiento** (desde «Activar cámara», con los archivos ya en memoria): 2,3–5,7 s. Incluye pedir la cámara, crear el detector y la primera inferencia.
- **Límites de la medición:** la limitación de CPU de Chrome frena el hilo principal, pero no del todo al worker; por eso gama baja y media dan cifras parecidas en el worker. Sirve para comparar casos, no como cifra de un teléfono. La CPU del proceso de la GPU no se pudo leer (sale 0 %).

**Bajar la montaña** (`node tests/e2e/medir-descenso.mjs`, build de producción, 8 s por caso con la bolita corriendo todo el tiempo; móvil emulado 360×740 a DPR 2; cámara falsa con una mano, delegado CPU). «Mapa»: lo que tarda pintar el paisaje del nivel 1 / del 2, **una vez** (al entrar, al cambiar de nivel la primera vez o al cambiar de tamaño). «Repintes»: veces que se pintó el mapa durante la muestra.

| Caso | Mapa (una vez) | Repintes | Capa por dibujo | UI fps | Hilo principal | Detector | Heap JS |
|---|---|---|---|---|---|---|---|
| Móvil, CPU ×1, dedo | 27 / 31 ms | 0 | 0,13 ms | 60 | 6 % | — | 7 MB |
| Móvil, gama media (CPU ×4), dedo | 60 / 110 ms | 0 | 0,6 ms | 55 | 21 % | — | 6 MB |
| Móvil, gama baja (CPU ×6), dedo | 89 / 169 ms | 0 | 0,5–0,8 ms | 57–60 | 37–53 % | — | 5–6 MB |
| Móvil, gama media, cámara, 1 mano | 69 / 109 ms | 0 | 0,8 ms | 47 | 27 % | 8,8/s, 93 ms | 8 MB |
| Móvil, gama media, cámara, 2 manos | 66 / 131 ms | 0 | 0,7 ms | 35 | 26 % | 4,3/s, 218 ms | 7 MB |
| Móvil, gama baja, cámara, 1 mano | 92 / 175 ms | 0 | 1 ms | 42 | 44 % | 7,8/s, 113 ms | 9 MB |
| Móvil, gama baja, cámara, 2 manos | 139 / 175 ms | 0 | 0,9 ms | 43 | 45 % | 5,4/s, 181 ms | 7 MB |
| Escritorio 1440×900, DPR 1, dedo | 42 / 76 ms | 0 | 0,1 ms | 60 | 7 % | — | 6 MB |
| Escritorio 1440×900, DPR 2, dedo | 45 / 87 ms | 0 | 0,1 ms | 60 | 6 % | — | 6 MB |
| Pantalla 1920×1080, DPR 2, dedo | 44 / 84 ms | 0 | 0,1 ms | 60 | 6 % | — | 5 MB |
| Escritorio 1440×900, DPR 1, cámara, 2 manos | 83 / 90 ms | 0 | 0,15 ms | 31 | 5 % | 3,5/s, 247 ms | 6 MB |

- **El mapa nunca se repinta en marcha** (0 en todos los casos): en cada fotograma solo se dibuja la capa (bolita, rastro, manos), 0,1–1 ms.
- **Tope de píxeles del paisaje** (`MAX_PIXELES_PAISAJE`, 700.000): sin él, el nivel 2 a 1440×900 con DPR 2 tardaba **618 ms** (2,7 M de píxeles, 3 exponenciales cada uno). Ahora se calcula a menos densidad y se amplía suavizado: 87 ms, y a la vista no cambia (los colores son continuos). En el móvil no entra en juego.
- **Dos manos cuestan:** con la cámara viendo una sola mano, pedir 2 manos hace que MediaPipe busque la segunda en cada cuadro: la mitad de inferencias por segundo y 12 fps menos en gama media. Por eso «Tasa con dos manos» se puede apagar. Con las dos manos a la vista (el uso real) debería costar menos, porque las sigue en vez de buscarlas: hay que medirlo en un teléfono.
- **Descarga del módulo:** 32,8 KB de JS (11,8 KB con gzip) y 5,4 KB de CSS (1,6 KB). El detector es el mismo de «Recta» (si ya se usó, sale de la caché).
- El hilo principal del caso «gama baja, dedo» varía entre corridas (37–53 %): la emulación de CPU es ruidosa; la interfaz se mantuvo en 57–60 fps.

## Cómo verlo
- `npm run dev -- --host` abre la app en `/` y la guía en `/guia-visual.html`.
- Herramientas de prueba en la dirección:
  - `?fps`: los fps de la interfaz y los del fondo.
  - `?motion=on` y `?motion=reduced`: fuerzan el modo de movimiento.
  - `?nivel=N`: fuerza un nivel de calidad del fondo.
  - `?tester=1`: marca tus visitas como de prueba.
  - `window.__filtros`, dentro del módulo: los fps y los ms por cuadro del filtro.
  - `window.__knn`, dentro de «¿Qué ve la cámara?»: backend, inferencias por segundo, ms por inferencia, tensores y bytes.
  - `?backend=wasm` o `?backend=cpu`, en «¿Qué ve la cámara?»: fuerza el backend.
- `npm run build` incluye la comprobación de tipos con `tsc`.
- `npm test`: pruebas unitarias (ritmo, vigilante y votación de k-NN; quiz, `utm_source` y documento de opinión; gestos, filtro, ritmo y seguimiento de las manos; regresión e interacción de la recta; paisajes, gradientes, descenso y control de «Bajar la montaña»), con `node --test`.
- `?debug=1`, en «Recta con la mano»: panel de depuración en pantalla. `window.__manos` y `window.__recta()`; `?delegado=cpu` y `?hilo=principal` fuerzan el detector de manos.
- `npm run build && node tests/e2e/medir-manos.mjs [segundos]`: mide el detector de manos en un móvil emulado (gama media y baja).
- `npm run build:pruebas && npm run test:privacidad`: la página `/privacidad`.
- `npm run build:pruebas && npm run test:descenso`: «Bajar la montaña» de punta a punta. `npm run build && node tests/e2e/medir-descenso.mjs [segundos]`: sus mediciones. `window.__descenso()` dentro del módulo.
- **Chromium para las pruebas en este WSL:** al de Playwright le faltan `libnspr4`, `libnss3` y `libasound2`. Sin sudo, se bajaron con `apt-get download` y se extrajeron en `~/.local/chromium-libs/raiz/`: correr las pruebas con `LD_LIBRARY_PATH=$HOME/.local/chromium-libs/raiz/usr/lib/x86_64-linux-gnu`.
- `npm run build:pruebas && npm run test:cierre`: quiz, opinión y compartir de punta a punta (ver «Quiz antes/después…»).
- `npm run test:e2e` (tras `npm run build`): la introducción de los módulos (`tests/e2e/intro.mjs`) y k-NN de punta a punta en WebGL, wasm y cpu con la cámara falsa de Chromium. `npm run test:e2e -- wasm` prueba uno solo. Si no encuentra Chromium: `CHROMIUM=/ruta`.
- Para publicar las reglas: `npx firebase-tools deploy --only firestore:rules`.
- Para regenerar los pesos de MobileNet: `python3 scripts/preparar-modelo.py`.
