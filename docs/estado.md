# Estado de TáctilIA

Última actualización: 2026-12-12.

## Stack
- **Base:** Vite 8 + React 19 + TypeScript (estricto), **sin Tailwind ni shadcn**. Los estilos son CSS normal con variables.
- **Dependencias:** react-router-dom, vite-plugin-pwa, firebase, d3, @tensorflow/tfjs, @tensorflow-models/mobilenet y @tensorflow-models/knn-classifier.
- **Fuentes:** locales con @fontsource: JetBrains Mono (400 y 700) e IBM Plex Sans (400 y 600).
- **Firebase:** proyecto `tactilia`, con Auth anónima, Firestore y Analytics.

## Hecho

### Diseño
- **Dirección visual C («Faro») aprobada.** Las decisiones están en `docs/notas.md`.
- **Sistema de diseño** en `src/estilos/`:
  - `tokens.css`, `base.css`, `componentes.css` y `pantallas.css`.
  - La guía completa es `guia-visual.html`.
  - Las propuestas A, B y C quedan archivadas.
- **Contraste:** `scripts/contraste.py`, 43 de 43.

### App
- **`<FondoAnimado />`:**
  - Canvas 2D dibujado siempre a 30 fps, mientras la interfaz va a 60.
  - Modo ligero si la interfaz baja de 40 fps durante 2 s.
  - Se detiene con la pestaña oculta y va lento con movimiento reducido.
  - Herramientas: `?fps` y `?motion=on|reduced`.
  - Botón «Pausar fondo», que se recuerda entre visitas.
- **`<TextoDecodificado />`:** el texto real va en sr-only y no hay saltos de maquetación.
- **Portada:** cinco tarjetas. «Filtros en vivo» es la única disponible. Las otras cuatro se ven como «Próximamente»: no son enlaces y no reciben foco. Una dirección `/modulo/…` sin módulo lleva a la portada, así que no hay rutas rotas.
- **«Dibuja un número»** ahora se etiqueta «red neuronal», para no repetir «convolución».
- **PWA:**
  - Manifiesto e íconos.
  - Service worker con precache de 954 KB (incluye Auth y Firestore).
  - Funciona sin conexión.

### Módulo «Filtros en vivo» (convolución), en `src/experimentos/filtros/`
- **Carga diferida:** se carga solo al entrar (unos 7 KB comprimidos).
- **Pantalla previa:**
  - Explica qué hace el módulo y que el video se procesa en el dispositivo, sin grabarse ni enviarse.
  - Botón «Activar cámara».
  - Errores con su aviso: permiso denegado, sin cámara, cámara ocupada, cámara cortada y navegador no compatible (por ejemplo, sin https).
  - «Probar sin cámara» usa una imagen de ejemplo, para quien no puede o no quiere usar la cámara.
- **Cámara (`useCamara.ts`):**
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
- **Revisión de accesibilidad y errores** (una ronda, 7 hallazgos, todos corregidos):
  - la cámara ya no se enciende si la pestaña se oculta mientras se espera el permiso;
  - los errores de cámara se muestran dentro del laboratorio, con el foco en «Intentar de nuevo», sin perder el filtro editado;
  - un permiso que llega tarde ya no saca de la imagen de ejemplo;
  - − y + no pierden el foco al llegar al límite;
  - las imágenes solo quedan fijas arriba si la pantalla tiene alto suficiente;
  - congelar ya no se anuncia dos veces.
- **Probar en el teléfono:** `npm run dev:https`. El certificado es propio, así que el navegador avisa una vez. La cámara exige https fuera de localhost.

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
- **Pantallas de los módulos:** ¿Qué ve la cámara? (k-NN con MobileNet, el siguiente), Entrena tu modelo (transferencia), Dibuja un número (red neuronal) y Ajusta la temperatura (muestreo).
- **Filtros en vivo:** probarlo en teléfonos reales, de gama media y baja. Las mediciones son en un móvil emulado.
  - Al entrar en las de cámara, usar `useFondoSutil()`.
- **Activar el filtro de tráfico interno** en GA4 (opción A de `docs/analytics.md`).
- **Restringir la clave web** a los dominios permitidos (Google Cloud → Credenciales).
- **App Check (reCAPTCHA Enterprise),** para que solo la app pueda escribir en Firestore.
- **Limpieza de usuarios anónimos inactivos:** hoy se acumulan sin límite. Se puede activar en Identity Platform o con una tarea programada.
- **Privacidad con menores:** revisar con el colegio la política de privacidad y el consentimiento de madres, padres o tutores para estudiantes menores de edad. En Perú aplica la Ley 29733 de protección de datos personales.
- **Pruebas automáticas en el repo:** las verificaciones con Playwright (fondo, texto, consentimiento, PWA) se corrieron fuera del repositorio. Conviene pasarlas a `tests/` y a CI.
- **og:image absoluta:** hoy es relativa. En Vercel se completa sola con el dominio de producción; si no, definir `VITE_SITIO_URL`.
- **Publicación en Vercel:** `vercel.json` ya está listo (ver «Despliegue»). Falta crear el proyecto en Vercel, cargar las variables `VITE_FIREBASE_*` y añadir el dominio final a la restricción de la clave web.

## Despliegue (Vercel)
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

## Cómo verlo
- `npm run dev -- --host` abre la app en `/` y la guía en `/guia-visual.html`.
- Herramientas de prueba en la dirección:
  - `?fps`: los fps de la interfaz y los del fondo.
  - `?motion=on` y `?motion=reduced`: fuerzan el modo de movimiento.
  - `?nivel=N`: fuerza un nivel de calidad del fondo.
  - `?tester=1`: marca tus visitas como de prueba.
  - `window.__filtros`, dentro del módulo: los fps y los ms por cuadro del filtro.
- `npm run build` incluye la comprobación de tipos con `tsc`.
- Para publicar las reglas: `npx firebase-tools deploy --only firestore:rules`.
