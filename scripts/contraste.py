#!/usr/bin/env python3
"""Comprueba los contrastes de TáctilIA con la fórmula WCAG 2.x exacta.

Lee los colores de src/estilos/tokens.css (así nunca se desincroniza) y
calcula las celdas de la matriz con la misma mezcla que hace el navegador:
color-mix(in oklab, texto v%, pozo), convertida de vuelta a sRGB.

Uso: python3 scripts/contraste.py [archivo]   (sale con código 1 si algo no pasa)

Sin argumento lee src/estilos/tokens.css. Con argumento lee los tokens de ese
archivo (por ejemplo guia-visual-a.html, que los declara en su <style>).
Si el archivo declara --alfa-velo, comprueba también el texto sobre el peor
píxel que puede pintar el Canvas: --c-trazo o --c-luz a alfa 1, atenuado por
el velo que lleva detrás el texto (ver el bloque «Fondo animado»).
"""
import pathlib
import re
import sys

RAIZ = pathlib.Path(__file__).resolve().parent.parent
ARCHIVO = RAIZ / (sys.argv[1] if len(sys.argv) > 1 else "src/estilos/tokens.css")
TOKENS = ARCHIVO.read_text(encoding="utf-8")
C = {m[0]: m[1] for m in re.findall(r"--c-([\w-]+):\s*#([0-9a-fA-F]{6})", TOKENS)}
ALFA = {m[0]: float(m[1]) for m in re.findall(r"--alfa-([\w-]+):\s*([0-9.]+)", TOKENS)}


def hex_rgb(h):
    return [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]


def a_lineal(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def a_gamma(c):
    return 12.92 * c if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055


def luminancia(rgb):
    r, g, b = (a_lineal(x) for x in rgb)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contraste(a, b):
    la, lb = luminancia(a), luminancia(b)
    return (max(la, lb) + 0.05) / (min(la, lb) + 0.05)


# Matrices de Björn Ottosson (las que usa CSS Color 4 para oklab)
def srgb_a_oklab(rgb):
    r, g, b = (a_lineal(x) for x in rgb)
    l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b
    m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b
    s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b
    l, m, s = (v ** (1 / 3) for v in (l, m, s))
    return [
        0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
        1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
        0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
    ]


def oklab_a_srgb(lab):
    L, a, b = lab
    l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
    m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
    s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3
    rgb = [
        4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
        -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
        -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s,
    ]
    return [min(1, max(0, a_gamma(x))) for x in rgb]


def mezcla_oklab(a, b, t):
    """color-mix(in oklab, a t, b): t es la proporción de a (0 a 1)."""
    la, lb = srgb_a_oklab(a), srgb_a_oklab(b)
    return oklab_a_srgb([x * t + y * (1 - t) for x, y in zip(la, lb)])


def col(nombre):
    return hex_rgb(C[nombre])


def a_hex(rgb):
    return "#" + "".join(f"{round(x * 255):02x}" for x in rgb)


TEXTO, NO_TEXTO = 4.5, 3.0
filas = []


def revisar(uso, frente, fondo, minimo, n_frente, n_fondo):
    r = contraste(frente, fondo)
    filas.append((uso, n_frente, n_fondo, r, minimo))


# Texto sobre las tres superficies
for f in ("fondo", "superficie", "superficie-2"):
    revisar(f"Texto principal sobre {f}", col("texto"), col(f), TEXTO, "texto", f)
    revisar(f"Texto suave sobre {f}", col("texto-suave"), col(f), TEXTO, "texto-suave", f)
revisar("Ceros de la matriz", col("texto-tenue"), col("superficie-2"), TEXTO, "texto-tenue", "superficie-2")
# Módulo de filtros y teselas «Próximamente»
revisar("Concepto de tesela «Próximamente»", col("texto-tenue"), col("superficie"), TEXTO, "texto-tenue", "superficie")
revisar("Ceros del kernel y texto tenue sobre panel", col("texto-tenue"), col("superficie-2"), TEXTO, "texto-tenue", "superficie-2")
revisar("Marca del píxel elegido sobre fondo", col("luz"), col("fondo"), NO_TEXTO, "luz", "fondo")
revisar("Barra de valor negativo del kernel", col("texto-suave"), col("superficie-2"), NO_TEXTO, "texto-suave", "superficie-2")
revisar("Barra de valor positivo del kernel", col("acento"), col("superficie-2"), NO_TEXTO, "acento", "superficie-2")
revisar("Enlace de acento sobre fondo", col("acento"), col("fondo"), TEXTO, "acento", "fondo")
revisar("Enlace de acento sobre panel", col("acento"), col("superficie"), TEXTO, "acento", "superficie")
revisar("Texto del botón de acento", col("sobre-acento"), col("acento"), TEXTO, "sobre-acento", "acento")
if "acento-presionado" in C:
    revisar("Texto del botón presionado", col("sobre-acento"), col("acento-presionado"), TEXTO, "sobre-acento", "acento-presionado")
# Deshabilitado: WCAG no lo exige, pero aquí se pide que se siga leyendo
revisar("Texto deshabilitado sobre fondo", col("texto-tenue"), col("fondo"), TEXTO, "texto-tenue", "fondo")

# Contraste no textual (WCAG 1.4.11): contornos y partes de controles
revisar("Botón de acento sobre panel", col("acento"), col("superficie"), NO_TEXTO, "acento", "superficie")
revisar("Relleno del deslizador sobre pista", col("acento"), col("superficie-2"), NO_TEXTO, "acento", "superficie-2")
for f in ("fondo", "superficie", "superficie-2"):
    revisar(f"Borde de control sobre {f}", col("borde-fuerte"), col(f), NO_TEXTO, "borde-fuerte", f)
# El anillo tiene outline-offset de 3 px: nunca toca el control, lo rodea la superficie
for f in ("fondo", "superficie", "superficie-2"):
    revisar(f"Anillo de foco sobre {f}", col("texto"), col(f), NO_TEXTO, "texto", f)
revisar("Barra de probabilidad sobre pista", col("texto-suave"), col("superficie-2"), NO_TEXTO, "texto-suave", "superficie-2")
revisar("Borde del aviso sobre pozo", col("texto-suave"), col("superficie-2"), NO_TEXTO, "texto-suave", "superficie-2")

# ¿Qué ve la cámara? (k-NN)
revisar("Letra de clase (fondo sobre texto)", col("fondo"), col("texto"), TEXTO, "fondo", "texto")
revisar("Letra de vecino que no gana", col("texto"), col("superficie-2"), TEXTO, "texto", "superficie-2")
revisar("Nombre de clase vacío (placeholder)", col("texto-tenue"), col("superficie-2"), TEXTO, "texto-tenue", "superficie-2")
revisar("Borde de vecino de la ganadora", col("texto-suave"), col("superficie"), NO_TEXTO, "texto-suave", "superficie")
revisar("Clase que se está enseñando (borde luz)", col("luz"), col("superficie"), NO_TEXTO, "luz", "superficie")
revisar("Ganador de los votos sobre fondo", col("texto"), col("fondo"), TEXTO, "texto", "fondo")
revisar("Votos en la etiqueta sobre el video", col("texto-suave"), col("fondo"), TEXTO, "texto-suave", "fondo")
revisar("Nota (lento, WebGL, reintento) en panel", col("texto-suave"), col("superficie"), TEXTO, "texto-suave", "superficie")
revisar("«¿Qué es k-NN?» plegable", col("texto"), col("superficie"), TEXTO, "texto", "superficie")
revisar("«+N más» de las miniaturas", col("texto-suave"), col("superficie-2"), TEXTO, "texto-suave", "superficie-2")
revisar("Borde de «+N más»", col("texto-suave"), col("superficie"), NO_TEXTO, "texto-suave", "superficie")

# Introducción de los módulos
revisar("Intro: texto de los bloques y pasos", col("texto-suave"), col("superficie"), TEXTO, "texto-suave", "superficie")
revisar("Intro: número de paso (fondo sobre texto)", col("fondo"), col("texto"), TEXTO, "fondo", "texto")
revisar("Intro: iconos de los pasos", col("texto"), col("superficie"), NO_TEXTO, "texto", "superficie")
revisar("Intro: «Tu meta» y su borde", col("texto"), col("superficie"), TEXTO, "texto", "superficie")
revisar("«?» sobre el video (círculo opaco)", col("texto"), col("fondo"), TEXTO, "texto", "fondo")
revisar("Pie fijo de la intro: separador", col("borde-fuerte"), col("superficie"), NO_TEXTO, "borde-fuerte", "superficie")

# Quiz, opinión y compartir
revisar("Quiz: texto de la opción en su fila", col("texto"), col("superficie-2"), TEXTO, "texto", "superficie-2")
revisar("Quiz: contorno de la opción", col("borde-fuerte"), col("superficie"), NO_TEXTO, "borde-fuerte", "superficie")
revisar("Quiz: radio (azul faro) sobre la fila", col("acento"), col("superficie-2"), NO_TEXTO, "acento", "superficie-2")
revisar("Quiz: explicación (texto suave) en su caja", col("texto-suave"), col("superficie-2"), TEXTO, "texto-suave", "superficie-2")
revisar("Quiz: borde de la respuesta correcta", col("texto"), col("superficie"), NO_TEXTO, "texto", "superficie")
revisar("Estrella vacía (contorno)", col("texto-suave"), col("superficie"), NO_TEXTO, "texto-suave", "superficie")
revisar("Estrella elegida (luz)", col("luz"), col("superficie"), NO_TEXTO, "luz", "superficie")
revisar("Comentario: texto en el campo", col("texto"), col("superficie-2"), TEXTO, "texto", "superficie-2")
revisar("Nota «No escribas datos personales»", col("texto-suave"), col("superficie"), TEXTO, "texto-suave", "superficie")

# Página /privacidad: secciones sobre panel; aviso, estado de métricas e identificador en pozo
revisar("Privacidad: texto de las secciones", col("texto-suave"), col("superficie"), TEXTO, "texto-suave", "superficie")
revisar("Privacidad: énfasis (strong)", col("texto"), col("superficie"), TEXTO, "texto", "superficie")
revisar("Privacidad: enlace (correo) en sección", col("acento"), col("superficie"), TEXTO, "acento", "superficie")
revisar("Privacidad: aviso de datos personales", col("texto-suave"), col("superficie-2"), TEXTO, "texto-suave", "superficie-2")
revisar("Privacidad: barra del aviso (luz)", col("luz"), col("superficie-2"), NO_TEXTO, "luz", "superficie-2")
revisar("Privacidad: identificador (luz, mono)", col("luz"), col("superficie-2"), TEXTO, "luz", "superficie-2")
revisar("Privacidad: borde de las cajas", col("borde-fuerte"), col("superficie"), NO_TEXTO, "borde-fuerte", "superficie")

# Misiones guiadas (src/misiones/mision.css): barra sobre panel, resalte del control
revisar("Guía: instrucción", col("texto"), col("superficie"), TEXTO, "texto", "superficie")
revisar("Guía: idea y «Paso N de M»", col("texto-suave"), col("superficie"), TEXTO, "texto-suave", "superficie")
revisar("Guía: etiqueta «Pista»", col("sobre-acento"), col("luz"), TEXTO, "sobre-acento", "luz")
revisar("Guía: ✓ de paso hecho", col("sobre-acento"), col("luz"), TEXTO, "sobre-acento", "luz")
revisar("Guía: número de paso pendiente", col("texto-suave"), col("superficie"), TEXTO, "texto-suave", "superficie")
revisar("Guía: borde de la barra sobre fondo", col("borde-fuerte"), col("fondo"), NO_TEXTO, "borde-fuerte", "fondo")
revisar("Guía: borde de las marcas", col("borde-fuerte"), col("superficie"), NO_TEXTO, "borde-fuerte", "superficie")
revisar("Guía: marca del paso actual (luz)", col("luz"), col("superficie"), NO_TEXTO, "luz", "superficie")
for f in ("fondo", "superficie", "superficie-2"):
    revisar(f"Guía: resalte del control sobre {f}", col("luz"), col(f), NO_TEXTO, "luz", f)
revisar("Guía: «qué acaba de pasar», pregunta y resultado", col("texto"), col("superficie"), TEXTO, "texto", "superficie")
revisar("Guía: ✓ de «qué acaba de pasar» y «¡Bien pensado!» (luz)", col("luz"), col("superficie"), TEXTO, "luz", "superficie")
revisar("Guía: explicación del resultado", col("texto-suave"), col("superficie"), TEXTO, "texto-suave", "superficie")
revisar("Guía: etiquetas «Predice» y «Tu respuesta»", col("sobre-acento"), col("luz"), TEXTO, "sobre-acento", "luz")
revisar("Guía: franja del resultado (luz)", col("luz"), col("superficie"), NO_TEXTO, "luz", "superficie")
revisar("«Lo que descubriste»: puntos, frases y título", col("texto"), col("superficie"), TEXTO, "texto", "superficie")
revisar("«Lo que descubriste»: subtítulos", col("texto-suave"), col("superficie"), TEXTO, "texto-suave", "superficie")
revisar("«Lo que descubriste»: ✓ y franja (luz)", col("luz"), col("superficie"), NO_TEXTO, "luz", "superficie")
revisar("Intro: propósito y analogía", col("texto"), col("superficie"), TEXTO, "texto", "superficie")
revisar("Guía: demostración (luz sobre fondo)", col("luz"), col("fondo"), NO_TEXTO, "luz", "fondo")
revisar("Guía: demostración (dedo sobre fondo)", col("texto"), col("fondo"), NO_TEXTO, "texto", "fondo")
revisar("Guía: demostración (borde del botón)", col("borde-fuerte"), col("fondo"), NO_TEXTO, "borde-fuerte", "fondo")

# Recta con la mano: el gráfico va sobre el video de la cámara, con un velo
# del color de fondo (VELO_VIDEO en src/experimentos/recta/lienzo.ts). Peor
# caso: un píxel blanco del video. Lo que se ve encima son trazos y marcas
# (3:1); los números de los ejes van fuera del área de datos, sobre fondo opaco.
lienzo_recta = RAIZ / "src/experimentos/recta/lienzo.ts"
if lienzo_recta.exists() and "fondo" in C:
    velo = float(re.search(r"VELO_VIDEO = ([0-9.]+)", lienzo_recta.read_text(encoding="utf-8"))[1])
    blanco = [1.0, 1.0, 1.0]
    peor = [x * velo + y * (1 - velo) for x, y in zip(col("fondo"), blanco)]
    n = f"video blanco {a_hex(peor)}"
    revisar("Recta: la recta (acento) sobre el video", col("acento"), peor, NO_TEXTO, "acento", n)
    revisar("Recta: puntos y cursor de la mano (luz)", col("luz"), peor, NO_TEXTO, "luz", n)
    revisar("Recta: residuos y huesos de la mano", col("texto-suave"), peor, NO_TEXTO, "texto-suave", n)
    revisar("Recta: borde de las manijas y puntos de la mano", col("texto"), peor, NO_TEXTO, "texto", n)
    revisar("Recta: números de los ejes (fondo opaco)", col("texto-suave"), col("fondo"), TEXTO, "texto-suave", "fondo")
    # Pantalla ancha: los márgenes dejan ver el video con un velo más denso
    velo_m = float(re.search(r"VELO_MARGEN = ([0-9.]+)", lienzo_recta.read_text(encoding="utf-8"))[1])
    peor_m = [x * velo_m + y * (1 - velo_m) for x, y in zip(col("fondo"), blanco)]
    revisar("Recta ancha: números de los ejes sobre el video", col("texto-suave"), peor_m, TEXTO, "texto-suave", f"video blanco {a_hex(peor_m)}")
    revisar("Recta: medidor de cercanía sobre su pista", col("acento"), col("superficie-2"), NO_TEXTO, "acento", "superficie-2")
    revisar("Recta: error y mínimo en su caja", col("texto-suave"), col("superficie"), TEXTO, "texto-suave", "superficie")

# Bajar la montaña: la bolita, el rastro y la flecha van sobre el mapa de
# colores (COLORES_MAPA en src/experimentos/descenso/mapa.ts, del valle a la
# cima). Cada marca lleva un núcleo claro y una «funda» del color de fondo:
# en cada color del mapa, al menos una de las dos debe separarse 3:1 de él
# (en lo oscuro se ve el núcleo; en lo claro, la funda).
mapa_descenso = RAIZ / "src/experimentos/descenso/mapa.ts"
if mapa_descenso.exists() and "fondo" in C:
    texto_mapa = mapa_descenso.read_text(encoding="utf-8")
    paradas = [hex_rgb(h) for h in re.findall(r'"#([0-9a-fA-F]{6})"', re.search(r"COLORES_MAPA = \[([^\]]+)\]", texto_mapa)[1])]
    # Todo el degradado, como colorDeAltura (mezcla lineal en sRGB entre paradas), cada 0,5 %
    muestras = []
    for k in range(201):
        x = k / 200 * (len(paradas) - 1)
        i = min(len(paradas) - 2, int(x))
        f = x - i
        muestras.append([a + (b - a) * f for a, b in zip(paradas[i], paradas[i + 1])])
    for nucleo, uso in (("luz", "bolita y rastro (luz)"), ("texto", "flecha de bajada y estrella (texto)")):
        peor = min(muestras, key=lambda m: max(contraste(col(nucleo), m), contraste(col("fondo"), m)))
        mejor_de_dos = max(contraste(col(nucleo), peor), contraste(col("fondo"), peor))
        filas.append((f"Descenso: {uso} o su funda, sobre el mapa", f"{nucleo}/fondo", f"peor del mapa {a_hex(peor)}", mejor_de_dos, NO_TEXTO))
    revisar("Descenso: bolita (luz) sobre su funda", col("luz"), col("fondo"), NO_TEXTO, "luz", "fondo")
    revisar("Descenso: números de los ejes (fondo opaco)", col("texto-suave"), col("fondo"), TEXTO, "texto-suave", "fondo")
    revisar("Descenso: «tasa» entre las manos (pastilla)", col("texto"), col("fondo"), TEXTO, "texto", "fondo")
    revisar("Descenso: error, pasos y tasa en su caja", col("texto-suave"), col("superficie"), TEXTO, "texto-suave", "superficie")
    revisar("Descenso: aviso fuerte y su borde", col("texto"), col("superficie"), TEXTO, "texto", "superficie")
    revisar("Descenso: meta pendiente (contorno)", col("borde-fuerte"), col("superficie"), NO_TEXTO, "borde-fuerte", "superficie")
    revisar("Descenso: meta hecha (✓ sobre acento)", col("sobre-acento"), col("acento"), TEXTO, "sobre-acento", "acento")
    revisar("Descenso: meta hecha (marca sobre el panel)", col("acento"), col("superficie"), NO_TEXTO, "acento", "superficie")
    # El borde del mapa (contorno del área) sobre el margen
    revisar("Descenso: borde del área del mapa", col("borde-fuerte"), col("fondo"), NO_TEXTO, "borde-fuerte", "fondo")

# Fondo animado. Cota del peor caso: el lienzo pinta su color (trazo o luz)
# a alfa 1 (cubre núcleo del punto de luz, halo y cualquier apilado de
# trazos), y el texto lleva detrás un velo del color de fondo con opacidad
# --alfa-velo (clase .velo). Lo que llega del lienzo es, como mucho,
# 1 − velo. Canvas compone en sRGB, así que la mezcla es lineal en gamma.
# Supuestos que la página debe cumplir:
#   - todo texto sobre el lienzo va dentro de un .velo
#   - los controles con contorno llevan un halo de --c-fondo, y el anillo de
#     foco también (base.css), así que esos se miden contra el fondo (arriba)
if "velo" in ALFA:
    a = 1 - ALFA["velo"]
    for trazo in ("trazo", "luz"):
        if trazo not in C:
            continue
        pico = [x * a + y * (1 - a) for x, y in zip(col(trazo), col("fondo"))]
        nombre = f"pico {trazo} {a_hex(pico)}"
        revisar(f"Texto principal sobre el pico de {trazo}", col("texto"), pico, TEXTO, "texto", nombre)
        revisar(f"Texto suave sobre el pico de {trazo}", col("texto-suave"), pico, TEXTO, "texto-suave", nombre)
        # Sobre el lienzo, el acento solo va en texto grande (logo, cifras de 27 px o más)
        revisar(f"Acento grande sobre el pico de {trazo}", col("acento"), pico, NO_TEXTO, "acento", nombre)

# Celdas de la matriz: mismas reglas que guia.js (es-clara desde UMBRAL)
umbral = int(re.search(r"const UMBRAL_CLARA = (\d+)", (RAIZ / "src/guia.js").read_text(encoding="utf-8"))[1])
for v in range(10):
    # guia.js escribe --v con toFixed(2): se usa el mismo redondeo
    fondo_celda = mezcla_oklab(col("texto"), col("superficie-2"), round(v / 9, 2))
    if v == 0:
        n = "texto-tenue"
    elif v >= umbral:
        n = "sobre-claro"
    else:
        n = "texto"
    revisar(f"Matriz, valor {v}", col(n), fondo_celda, TEXTO, n, f"mezcla {a_hex(fondo_celda)}")

print(f"Tokens de {ARCHIVO.relative_to(RAIZ)}\n")
ancho = max(len(f[0]) for f in filas)
print(f"{'Uso':<{ancho}}  {'Frente':<13} {'Fondo':<20} {'Ratio':>7}  {'Mín':>4}  Resultado")
fallos = 0
for uso, nf, nb, r, m in filas:
    ok = r >= m
    fallos += not ok
    print(f"{uso:<{ancho}}  {nf:<13} {nb:<20} {r:>6.2f}:1  {m:>4}  {'pasa' if ok else 'NO PASA'}")
print(f"\n{len(filas) - fallos} de {len(filas)} pasan.")
sys.exit(1 if fallos else 0)
