# Métricas (Firebase Analytics / GA4)

## Cómo funciona
- **Consentimiento primero.** Analytics está apagado por defecto. Solo se carga, y solo deja cookies, si la persona pulsa «Aceptar» en el aviso de la portada.
  - Los eventos de antes de aceptar se descartan.
  - La decisión se guarda en `localStorage` (`tactilia-metricas`) y se cambia desde «Privacidad y métricas», en el pie de la portada.
- **Sin datos personales.** No se envían nombres, correos, textos, fotos ni dibujos. Están desactivadas las señales de Google y la personalización de anuncios.
- **Una sola puerta:** `track(evento, datos)`, en `src/servicios/analytics.ts`.

## Eventos

| Evento | Datos | Cuándo |
|---|---|---|
| `modulo_abierto` | `modulo`: `filtros`, `camara`, `recta`, `descenso`, `entrenar`, `dibujo` o `temperatura` | Se toca una tarjeta de la portada |
| `fondo_pausado` | `pausado`: `true` o `false` | Se pulsa «Pausar fondo» |
| `module_started` | `module`: `convolution`, `knn`, `linear_regression` o `gradient_descent` | Se entra a un módulo |
| `camera_permission` | `result`: `granted`, `denied`, `no_camera`, `in_use`, `unsupported` o `error` | Se pide la cámara |
| `preset_used` | `preset`: id del filtro listo | Convolución: se aplica un filtro listo |
| `class_added` | `classes`: cuántas clases hay ahora (3 como mucho) | k-NN: se pulsa «Añadir clase». Se empieza con dos (A y B), así que mide quién usa la tercera |
| `examples_added` | `total`: ejemplos guardados entre todas las clases | k-NN: se suelta «Mantén pulsado para enseñar» (o termina la ráfaga) |
| `k_changed` | `value`: k, de 1 a 10 | k-NN: se cambia k. Se envía tras 0,6 s sin cambios, no uno por paso del deslizador |
| `module_completed` | `module`, `seconds` desde que se entró | Una vez por visita. Convolución: editar la cuadrícula y usar un filtro listo. k-NN: dos clases con 5 ejemplos o más y una predicción vista. Recta: 5 puntos o más y la recta movida por la persona (mano, dedo, teclado o deslizadores) hasta un error a menos de un 25 % del mínimo. «Ajuste óptimo» por sí solo no cuenta. Descenso: las tres metas (la bolita llega al fondo del valle simple, se sale del mapa con una tasa alta y termina un recorrido en «Varios valles») |
| `points_added` | `total`: puntos que hay ahora (30 como mucho) | Recta: se ponen puntos (pellizco, toque, teclado o «Datos de ejemplo»). Se envía tras 1,5 s sin poner más |
| `line_moved` | `source`: `hand` (mano), `touch` (dedo o ratón) o `controls` (teclado y deslizadores) | Recta: se suelta la recta después de moverla. Se envía tras 1,5 s sin moverla |
| `best_fit_clicked` | `points`: cuántos puntos había | Recta: se pulsa «Ajuste óptimo» (también si faltan puntos: así se ve quién lo intenta antes de tiempo) |
| `ball_released` | `level` (1 o 2), `learning_rate` (la tasa, redondeada a 2 cifras), `source`: `hand` (palma abierta), `button` («Soltar» o «Seguir») o `keyboard` (Enter o espacio sobre el mapa) | Descenso: se suelta la bolita para que baje sola |
| `learning_rate_changed` | `value` (la tasa), `source`: `hands` (distancia entre las dos manos) o `slider` (control deslizante y sus botones − y +) | Descenso: se cambia la tasa. Se envía tras 1,5 s sin cambios, no uno por movimiento |
| `diverged` | `level`, `learning_rate`, `steps` (pasos hasta salirse) | Descenso: la bolita se sale del mapa (más allá de 3 veces su tamaño) porque la tasa es demasiado alta |
| `level_changed` | `level`: 1 (valle simple) o 2 (varios valles) | Descenso: se cambia de nivel |
| `guide_started` | `module`: `convolution`, `knn`, `linear_regression` o `gradient_descent` | Empieza la misión guiada: en la primera visita, al verse por primera vez (después de la intro y del quiz previo), o al pulsar «Ver la guía otra vez» |
| `guide_step_completed` | `module`, `step` (1, 2, 3…) | La guía detecta, con el estado real del módulo, que se hizo un paso. Si se hicieron varios de golpe, uno por paso, en orden |
| `guide_hint_shown` | `module`, `step` | Aparece una pista tras unos 8 s sin acción en ese paso. Como mucho 2 por paso |
| `guide_skipped` | `module`, `step` (el paso en que estaba), `exit_method`: `skip` («Saltar guía») o `explore` («Explorar por mi cuenta», que deja «Seguir la guía») | Se deja la guía. Con `explore` se puede seguir después: puede haber un `guide_completed` posterior |
| `guide_completed` | `module`, `seconds` desde `guide_started` | Se completan todos los pasos (una vez por vuelta de la guía) |
| `prediction_answered` | `module`, `step` (el paso de la guía con la pregunta), `correct`: `true` o `false` (si eligió lo que pasa de verdad) | Se toca una respuesta de «Predice antes de ver». Una pregunta por módulo y vuelta de la guía. No es nota: en pantalla no se puntúa. Pasos: Filtros 2, k-NN 3, Bajar la montaña 3, Recta 5 |
| `recap_viewed` | `module` | «Lo que descubriste» (antes del quiz final) se ve al menos a medias en pantalla. Una vez por visita. Si aparece abajo y no se llega a ver, no cuenta. Los 4 módulos |
| `intro_viewed` | `module`: `convolution`, `knn`, `linear_regression` o `gradient_descent` | Se muestra la introducción del módulo: sola la primera vez (o en cada visita sin localStorage) o al reabrirla |
| `intro_dismissed` | `module`, `seconds` que estuvo abierta | Se cierra con «Entendido, empezar» o Escape |
| `intro_reopened` | `module` | Se pulsa «Ver instrucciones» (si ya estaba abierta, no cuenta) |
| `quiz_pre_score` | `module`, `score` (aciertos), `total` (3) | Se responde el quiz previo («Listo, empezar»). Una vez por módulo y dispositivo (sin localStorage, en cada visita) |
| `quiz_skipped` | `module` | Se pulsa «Saltar» en el quiz previo |
| `quiz_post_score` | `module`, `score`, `total`, `seconds` desde que apareció el quiz final hasta que se respondió | Se responde el quiz final, que aparece al completar el módulo (una vez por visita) |
| `feedback_sent` | `module`, `rating` (1–5) | Se guarda la opinión. El comentario nunca va a Analytics: solo a Firestore (`feedback/{id}`), y solo al pulsar «Enviar», haya o no consentimiento de métricas |
| `share_clicked` | `module`: `convolution`, `knn`, `linear_regression`, `gradient_descent` o `home` (portada); `method`: `native` (hoja del sistema), `copy` o `whatsapp` | Se pulsa «Compartir TáctilIA» (con Web Share) o una de sus alternativas |
| `app_open` | `source`: el `utm_source` del enlace (p. ej. `share`) | La app se abre con `?utm_source=…`. Sin consentimiento al llegar, se envía si la persona acepta en esa misma visita |

En «Recta con la mano», el quiz tiene 4 opciones por pregunta (`total` sigue siendo 3) y `feedback_sent` lleva `module: linear_regression` (las reglas publicadas lo aceptan).

En «Bajar la montaña», el quiz tiene 4 opciones por pregunta (`total` sigue siendo 3: son 3 preguntas) y `feedback_sent` lleva `module: gradient_descent` (las reglas publicadas lo aceptan).

Para añadir un evento, decláralo en la interfaz `EventosTactilIA`, que tipa sus datos.

## Ver el quiz antes/después en GA4

Los parámetros de los eventos (`module`, `score`, `total`, `seconds`) solo aparecen en los informes si se registran como definiciones personalizadas. Se hace una vez:

1. **Administrar** → **Definiciones personalizadas** → **Crear dimensión personalizada**: nombre `Módulo`, alcance **Evento**, parámetro `module`.
2. En la pestaña **Métricas personalizadas** → **Crear métrica personalizada**, alcance **Evento**, unidad **Estándar**:
   - `Aciertos del quiz`, parámetro `score`;
   - `Preguntas del quiz`, parámetro `total`;
   - `Segundos del quiz`, parámetro `seconds` (unidad **Segundos**).
3. Espera entre 24 y 48 h: los datos anteriores al registro no se rellenan.

Para comparar antes y después:

1. **Explorar** → **Exploración libre**.
2. Dimensiones: `Nombre del evento` y `Módulo`. Métricas: `Recuento de eventos` y `Aciertos del quiz`.
3. Filtro: `Nombre del evento` coincide con la expresión regular `quiz_pre_score|quiz_post_score|quiz_skipped`.
4. Filas: `Módulo`; columnas: `Nombre del evento`. Valores: `Aciertos del quiz` y `Recuento de eventos`.
5. El promedio de aciertos es `Aciertos del quiz ÷ Recuento de eventos` de cada columna (sobre 3). Por ejemplo, en `knn`: 1,4 antes frente a 2,6 después.

Notas:
- Pre y post son poblaciones parecidas, pero no las mismas personas: quien salta el previo o no completa el módulo cuenta en un lado y no en el otro. `quiz_skipped` dice cuántos saltan.
- Para emparejar persona a persona haría falta exportar a BigQuery (vínculo gratuito en **Administrar** → **Vínculos de BigQuery**) y unir por `user_pseudo_id`.
- `feedback_sent` con la dimensión `Módulo` y una métrica personalizada `rating` da la valoración media. Los comentarios no están en GA4: se leen en la consola de Firebase → Firestore → `feedback`.

## Ver las misiones guiadas en GA4

Hay que registrar dos definiciones nuevas, además de `Módulo` y `Segundos del quiz` (ya registradas arriba):

1. **Administrar** → **Definiciones personalizadas** → **Crear dimensión personalizada**, alcance **Evento**:
   - `Paso de la guía`, parámetro `step`.
   - `Salida de la guía`, parámetro `exit_method`. (No `method`: ese ya está registrado como «Método de compartir».)
2. `seconds` de `guide_completed` usa la métrica `Segundos del quiz` (el mismo parámetro). Si prefieres otro nombre en los informes, puedes renombrarla a `Segundos`: GA4 la identifica por el parámetro, no por el nombre.

**Predice antes de ver y «Lo que descubriste».** Una dimensión nueva (`module` y `step` ya están registrados):

1. **Administrar** → **Definiciones personalizadas** → **Crear dimensión personalizada**, alcance **Evento**: `Predicción acertada`, parámetro `correct`. (No existe otro `correct`: no se mezcla con nada.)
2. `recap_viewed` no necesita nada nuevo: usa `Módulo`.

Para ver cuántos predicen bien: exploración libre, filas `Módulo`, columnas `Predicción acertada`, métrica `Recuento de eventos`, filtro `Nombre del evento` = `prediction_answered`. Para ver cuántos llegan a leer el resumen, compara `recap_viewed` con `quiz_post_score` por `Módulo`.

**Embudo de la guía.** En **Explorar** → **Exploración de embudo**:
1. Paso 1: `guide_started`.
2. Pasos siguientes: `guide_step_completed` con `Paso de la guía` = 1, 2, 3 y 4 (k-NN tiene 4 pasos; Filtros, Recta y Descenso tienen 5: añade el 5 y filtra por `Módulo`).
3. Último paso: `guide_completed`.
4. Desglose por `Módulo`.

**Dónde se atascan.** En una exploración libre:
- Filas: `Paso de la guía`.
- Columnas: `Nombre del evento`, filtrado a `guide_hint_shown|guide_skipped`.

Muchas pistas en un paso indican que su instrucción no se entiende.

## Modo tester: excluir tus pruebas

Abre la app una vez con `?tester=1` (por ejemplo, `http://localhost:5173/?tester=1`). Queda guardado en ese navegador (`localStorage`: `tactilia-tester`) y el pie de la portada muestra «Modo tester». Para quitarlo, abre la app con `?tester=0`. Hay que activarlo en cada navegador o teléfono con el que pruebes.

Con el modo activo:
- La **propiedad de usuario** `tester` vale `"1"`. Al resto de usuarios se les envía `"0"`.
- **Cada evento** lleva `traffic_type: "internal"`.

### Opción A: excluirlas de todos los informes (recomendada)

GA4 trae un filtro de «Tráfico interno» que descarta los eventos con `traffic_type = internal`.

1. En Google Analytics, ve a **Administrar** → **Recogida y modificación de datos** → **Filtros de datos**.
2. Abre el filtro **Internal Traffic**. Si no existe, crea uno nuevo de tipo **Tráfico interno**:
   - Operación: **Excluir**.
   - Nombre del parámetro: `traffic_type`.
   - Valor: `internal`.
3. Ponlo en estado **Prueba** y comprueba en **Informes** → **Tiempo real** que tus visitas aparecen con la dimensión «Nombre del filtro de prueba».
4. Cuando lo veas bien, cámbialo a **Activo**.

Desde ese momento, tus eventos ya no entran en los informes. Es permanente y no es retroactivo: lo anterior no se limpia y lo excluido no se recupera.

### Opción B: separarlas sin borrarlas

1. Ve a **Administrar** → **Definiciones personalizadas** → **Crear dimensión personalizada**:
   - Nombre: `Tester`.
   - Alcance: **Usuario**.
   - Propiedad de usuario: `tester`.
2. Espera entre 24 y 48 h a que aparezca en los informes.
3. Filtra o compara por esa dimensión:
   - En los informes: **Añadir comparación** → `Tester` = `0` (usuarios reales) frente a `1` (pruebas).
   - En **Explorar**: añade el filtro `Tester` no es igual a `1`.

Las dos opciones se pueden usar a la vez: A limpia los informes y B sirve en exploraciones.
