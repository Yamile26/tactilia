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
| `modulo_abierto` | `modulo`: `filtros`, `camara`, `entrenar`, `dibujo` o `temperatura` | Se toca una tarjeta de la portada |
| `fondo_pausado` | `pausado`: `true` o `false` | Se pulsa «Pausar fondo» |
| `module_started` | `module`: `convolution` o `knn` | Se entra a un módulo |
| `camera_permission` | `result`: `granted`, `denied`, `no_camera`, `in_use`, `unsupported` o `error` | Se pide la cámara |
| `preset_used` | `preset`: id del filtro listo | Convolución: se aplica un filtro listo |
| `class_added` | `classes`: cuántas clases hay ahora (3 como mucho) | k-NN: se pulsa «Añadir clase». Se empieza con dos (A y B), así que mide quién usa la tercera |
| `examples_added` | `total`: ejemplos guardados entre todas las clases | k-NN: se suelta «Mantén pulsado para enseñar» (o termina la ráfaga) |
| `k_changed` | `value`: k, de 1 a 10 | k-NN: se cambia k. Se envía tras 0,6 s sin cambios, no uno por paso del deslizador |
| `module_completed` | `module`, `seconds` desde que se entró | Una vez por visita. Convolución: editar la cuadrícula y usar un filtro listo. k-NN: dos clases con 5 ejemplos o más y una predicción vista |
| `intro_viewed` | `module`: `convolution` o `knn` | Se muestra la introducción del módulo: sola la primera vez (o en cada visita sin localStorage) o al reabrirla |
| `intro_dismissed` | `module`, `seconds` que estuvo abierta | Se cierra con «Entendido, empezar» o Escape |
| `intro_reopened` | `module` | Se pulsa «Ver instrucciones» (si ya estaba abierta, no cuenta) |

Para añadir un evento, decláralo en la interfaz `EventosTactilIA`, que tipa sus datos.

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
