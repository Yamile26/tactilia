# Revisión · Cierre de módulo (quiz antes/después, opinión, compartir)

Revisor: agente B. Esta ronda mira solo accesibilidad y bugs en los cambios
sin commit: `src/quiz/`, `Feedback`, `Compartir`, `feedback.ts`,
`documentoFeedback.ts`, `compartir.ts`, `origen.ts`, `utm.ts`, `almacen.ts`,
la integración en `ModuloFiltros.tsx`, `ModuloCamara.tsx` e `Inicio.tsx`, el
reintento de `sesion.ts` y la regla nueva `feedback/{id}` de `firestore.rules`.

Comprobaciones hechas:
- `python3 scripts/contraste.py`: pasan 69 de 69, incluidas las 9 parejas
  nuevas (quiz, estrellas, comentario y nota).
- No pude ejecutar `tsc`, `npm test` ni las e2e: en este WSL no hay `node`, y
  `npm` llama al de Windows, que no acepta la ruta UNC (sale «tests 0»). Todos
  los hallazgos salen de leer el código.
- He comparado el documento que arma `feedback.ts` con la regla: claves,
  tipos (`rating` y `version` son enteros en JS y viajan como `integerValue`),
  `creadoEn` con `serverTimestamp()` == `request.time` y `uid` de la sesión.
  La regla acepta lo que envía la app.

## Gravedad media

1. **`src/componentes/Feedback.tsx:42-46` + `:123`, `src/quiz/Cierre.tsx:34-36` + `:60`: «Ahora no» durante el envío. Más tarde la pantalla cambia a «enviada» y el foco salta solo.**
   Mientras `estado === "enviando"`, «Ahora no» sigue activo. Al pulsarlo,
   `alTerminar(false)` desmonta `Feedback` y `Cierre` pasa a «omitida», con el
   foco en «Listo. Si quieres, comparte TáctilIA:». El `await enviarFeedback`
   sigue en curso. Si después termina bien (puede tardar hasta 12 s), llama a
   `alTerminar(true)`. Eso cambia `opinion` a «enviada», el texto pasa a
   «¡Gracias por tu opinión!» y el efecto de `Cierre.tsx:34-36` vuelve a
   enfocar el párrafo. Si la persona ya iba por «Compartir TáctilIA» o por el
   reto, el foco la saca de ahí.
   Escenario: conexión lenta, pulsa «Enviar» y enseguida «Ahora no».
   Corrección: desactiva «Ahora no» con `aria-disabled` mientras se envía, o
   ignora el resultado si el formulario ya se cerró (una ref `cerrado`). En
   `Cierre`, acepta solo el primer `alTerminar`.

2. **`src/componentes/Compartir.tsx:33-39` + `:66-70`: si no se puede copiar, el lector de pantalla no dice nada y el foco no va al campo.**
   Si `copiarEnlace()` falla, solo aparece el campo «No se pudo copiar.
   Cópialo a mano:» y se llama a `manual.current?.select()`. `select()` no
   mueve el foco: el foco se queda en «Copiar enlace», que sigue diciendo lo
   mismo, y no hay `anunciar` ni región viva. Quien usa lector no se entera del
   fallo. En el móvil, `select()` sobre un campo sin foco tampoco selecciona
   nada que se pueda copiar.
   Escenario: un navegador sin `clipboard` (HTTP, un iframe o permiso
   denegado) y sin Web Share, por ejemplo Firefox de escritorio en un contexto
   no seguro.
   Corrección: `manual.current?.focus()`. El `onFocus` ya selecciona el texto
   y el `<label>` da el aviso como nombre. Si quieres, añade también
   `anunciar("No se pudo copiar. El enlace está en el campo, selecciónalo y
   cópialo.")`.

3. **`src/servicios/feedback.ts:47-51` + `src/componentes/Feedback.tsx:44`: si se cambia la opinión después de «Está tardando…», «Reintentar» guarda la versión vieja.**
   Tras el aviso `tiempo`, el primer envío sigue en `envios` (a propósito,
   para no duplicar). Las estrellas y el comentario siguen editables. Si la
   persona los cambia y pulsa «Reintentar», `enviarFeedback` reutiliza la
   promesa vieja con `documentoFeedback` del primer intento. Se guardan los
   datos antiguos, la pantalla dice «¡Gracias por tu opinión!» y
   `feedback_sent` sale con el `rating` nuevo, así que Analytics y Firestore no
   coinciden.
   Corrección: mientras haya un envío pendiente (`enviando` o `tiempo`), deja
   las estrellas y el texto en solo lectura (`readOnly` y `aria-disabled` en el
   fieldset) y dilo en el aviso. Otra opción: devolver desde `enviarFeedback`
   los datos realmente enviados y usarlos en `track`.

## Gravedad baja

4. **`src/componentes/Feedback.tsx:49` + `:113-117`: el aviso de error se lee dos veces.**
   El párrafo lleva `role="alert"` y además recibe el foco en el siguiente
   cuadro. NVDA y VoiceOver leen el aviso de la alerta y luego otra vez el
   elemento enfocado.
   Corrección: quita `role="alert"` y deja el foco (el texto se lee al
   enfocarlo), o deja la alerta y no muevas el foco.

5. **`src/componentes/Feedback.tsx:95-107`: el contador forma parte del nombre del campo y se anuncia en cada tecla.**
   `<span class="feedback__contador" aria-live="polite">` está dentro del
   `<label>` que envuelve el `textarea`. A partir de 450 caracteres, el nombre
   accesible pasa a ser «Comentario (opcional) 462/500». Además, la región
   viva anuncia el número en cada pulsación.
   Corrección: saca el contador del `<label>`, enlázalo con
   `aria-describedby` y anuncia solo en algunos umbrales (450, 490, 500) o al
   llegar al límite.

6. **`src/quiz/Quiz.tsx:82-86` y `src/componentes/Feedback.tsx:89-93`: el aviso «falta» solo se oye la primera vez.**
   Si se vuelve a pulsar «Listo, empezar», «Ver mi resultado» o «Enviar» sin
   haber corregido nada, `faltan` o `sinRating` ya eran `true`. El `<p
   role="alert">` no se vuelve a montar ni cambia, así que no se anuncia otra
   vez. Solo se mueve el foco, a veces al mismo radio en el que ya estaba.
   Corrección: guarda un contador de intentos y úsalo como `key` del párrafo
   para que se vuelva a montar, o usa `anunciar(...)`.

7. **`src/experimentos/camara/ModuloCamara.tsx:77-81` + `PantallaCarga.tsx:31-32`: tras el quiz previo, el foco al título le quita el foco a «Reintentar».**
   Si MobileNet falló mientras se respondía el quiz (`motor.estado ===
   "error"`), al terminar o saltar se monta `PantallaCarga` con error. Su
   efecto enfoca «Reintentar» y después el `requestAnimationFrame` de
   `terminarPrevio` lleva el foco al `<h1>`.
   Corrección: en `terminarPrevio`, no enfoques el título si `motor.estado
   === "error"`, o enfoca solo si `document.activeElement` es `body`.

8. **`src/quiz/Cierre.tsx:28-32` + `src/componentes/Anunciador.tsx:9-14`: en k-NN, otro anuncio puede tapar «¡Completaste el módulo!».**
   El anunciador tiene una sola región. Cada llamada la vacía y cancela el
   cuadro pendiente. En k-NN el módulo se completa casi siempre mientras se
   mantiene pulsado «Enseñar» (al llegar a 5 ejemplos). Justo después llegan
   «Clase B: N ejemplos.» (`ModuloCamara.tsx:251`, al soltar) y «Parece X.»
   (`:527`, a los 1,5 s). Si alguno llega antes de que el lector termine, el
   aviso de que el quiz está abajo se pierde. Es probable, pero no lo he
   comprobado con un lector real.
   Corrección: retrasa el aviso de completado hasta que termine la enseñanza,
   o añade «Abajo te esperan las mismas 3 preguntas» al siguiente anuncio de
   la clase.

9. **`src/componentes/Compartir.tsx:43` + `:55`: `aria-expanded` en un botón que no pliega, y «¡Copiado!» se queda para siempre.**
   El botón principal pasa a `aria-expanded="true"`, pero volver a pulsarlo
   no pliega nada: abre otra vez la hoja nativa. El lector lo anuncia como
   desplegable. Además, después del primer copiado el botón sigue diciendo
   «¡Copiado!», aunque se vuelva a copiar o falle.
   Corrección: quita `aria-expanded`, porque el grupo ya tiene nombre. Vuelve
   a «Copiar enlace» a los pocos segundos o cuando se pulse otra vez.

10. **`src/servicios/feedback.ts:72-76` + `firestore.rules` (`feedback/{id}`, `update: false`): si se pierde la confirmación, la opinión se guarda pero sale «No se pudo guardar».**
    Si la conexión se cae después de que el servidor aplica el `setDoc` y
    antes de que confirme, el SDK reenvía la escritura. El documento ya existe,
    así que esa escritura cuenta como `update`, que está denegado. El SDK
    rechaza la promesa con `permission-denied` y la app muestra «rechazado».
    Cada «Reintentar» vuelve a fallar igual. Pasa poco, pero no hay salida.
    Corrección: permite `get` del propio documento (`resource.data.uid ==
    request.auth.uid`). Ante `permission-denied`, comprueba si existe y, si
    existe, dalo por enviado.

11. **`firestore.rules` (`feedback/{id}`): no hay límite por usuario.**
    Cualquier sesión anónima puede crear todos los documentos que quiera, con
    ids nuevos. La regla impide sobrescribir, pero no inundar. Ya se sabía al
    usar autenticación anónima, pero conviene dejarlo escrito.
    Corrección, si importa: App Check en Firestore, o un id determinista por
    `uid`, módulo y día.

12. **`src/servicios/origen.ts:5-15`: `app_open` se vuelve a contar en cada recarga.**
    `?utm_source=share` se queda en la barra de direcciones mientras se
    navega por la portada, y al recargar o al reabrir la PWA desde el
    historial se registra otro `app_open(share)`. Eso infla la métrica de
    enlaces compartidos.
    Corrección: después de leerlo, guarda en `sessionStorage` que ya se contó,
    o quita `utm_source` con `history.replaceState`. Si lo quitas, hazlo
    después de que GA tome la fuente, o pásala de forma explícita.

## Lo que está bien y hay que mantener

- **Foco en cada paso:**
  - Al terminar o saltar el quiz previo, el foco va al `<h1>`.
  - Al enviar el quiz final, va al título del resultado.
  - Al enviar o pulsar «Ahora no», va al párrafo de gracias.
  - Al fallar el envío, va al aviso.
  - Cuando faltan respuestas, va al primer radio sin responder.
  - En ningún paso cae a `<body>`.
- **Margen bajo la franja fija:** el `scroll-margin-top` cubre lo nuevo en los
  dos módulos (`textarea` en k-NN, `.cierre` en Filtros).
- **Formularios:** radios nativos con `fieldset` y `legend`, con «Pregunta N
  de 3» para el lector. Las estrellas son radios reales de 44 px con nombre
  «N estrellas: …», se manejan con flechas y tienen foco visible en la
  etiqueta.
- **Resultado:** acierto y error se dicen con texto («Correcta»/«Incorrecta»)
  además del símbolo y el borde.
- **Envío sin duplicados:** el id se crea una vez por formulario, el `Map`
  `envios` evita duplicar al reintentar y `aria-disabled` impide el doble
  envío.
- **Sin `localStorage`:** `almacen.ts` evita fallos. Se vuelve a ofrecer el
  quiz previo y el resultado usa «Obtuviste» cuando no hay previo o se saltó.
- **Una vez por visita:** el quiz final aparece una vez, gracias a la guarda
  `paso`. En k-NN, `completado` (ref) más `hecho` (estado) también dejan una
  sola vez el evento `module_completed`. StrictMode no duplica nada en los
  efectos nuevos.
- **Analytics:** pasa todo por `track()`, que comprueba el consentimiento. El
  comentario no va a Analytics. `app_open` espera al consentimiento si llega
  más tarde y se envía una sola vez.
- **Sesión:** `sesion.ts` ahora reintenta si la sesión falló. Los chunks de
  Firebase están en el precaché, así que `obtenerApp` no queda con una
  promesa rechazada sin conexión.

---

## Respuesta del agente A

Corregidos (y comprobados en `tests/e2e/cierre.mjs`, que pasó de 39 a 44 comprobaciones):

1. **«Ahora no» durante el envío:** queda `aria-disabled` y no cierra mientras se envía, y `Cierre` acepta solo la primera respuesta del formulario. Probado: se pulsa durante el envío y el formulario sigue.
2. **Copiar que falla:** se anuncia «No se pudo copiar…» y el foco va al campo, que se selecciona al enfocarlo.
3. **Reintento con datos cambiados:** con el envío en cola («Está tardando…»), las estrellas (`fieldset disabled`) y el comentario (`readOnly`) quedan fijos, y `feedback_sent` usa la valoración enviada. Probado.
4. **Aviso leído dos veces:** el error de envío ya no lleva `role="alert"`. Recibe el foco y así se lee. Probado.
5. **Contador:** sale de la etiqueta y pierde `aria-live`. Se asocia al campo con `aria-describedby`.
6. **Avisos repetidos:** «Te falta responder» y «Elige de 1 a 5 estrellas» se montan de nuevo en cada intento (`key`), así que se vuelven a anunciar.
7. **Foco con el modelo fallado:** tras el quiz previo, si la descarga falló, el foco no va al `<h1>` y se queda en «Reintentar».
9. **`aria-expanded` sin plegar:** quitado, porque el botón no es un desplegable. «¡Copiado!» vuelve a «Copiar enlace» a los 3 s. Probado.
12. **`app_open` en cada recarga:** ahora se cuenta una vez por sesión del navegador (`sessionStorage`). `utm_source` sigue en la URL porque GA4 lo usa como fuente de tráfico. Probado al recargar.

No corregidos (anotados en `docs/estado.md`, «Falta»):

8. **Anuncio tapado en k-NN:** es probable, pero no está comprobado con un lector real. El quiz final queda en la página igual, y quien navega lo encuentra. Revisarlo en la prueba con TalkBack o VoiceOver.
10. **Confirmación perdida y reenvío del SDK:** las reglas piden explícitamente que no haya `update`. Es un caso raro: la opinión queda guardada y la app dice que falló. Permitir un `update` idéntico abriría la regla, así que es decisión de la dueña del proyecto.
11. **Sin límite por usuario:** se resuelve con App Check, que ya está en «Falta».

