#!/usr/bin/env python3
"""Prepara MobileNet v1 (alpha 0.25, 224 px) para «¿Qué ve la cámara?».

Descarga el modelo de TF Hub (formato TF.js, licencia Apache 2.0), pasa los
pesos float32 a float16 y lo guarda en public/modelos/. Así:
  - pesa la mitad (1,87 MB → 0,94 MB) sin cambio visible en los vectores
    (comprobado en el navegador con 20 imágenes: similitud coseno mínima
    0,9998 con el original en float32);
  - se sirve desde nuestro dominio: nada de la app depende de terceros ni les
    avisa de quién la usa.
Los pesos no van al precaché de la PWA: el service worker los guarda la
primera vez que se usan (vite.config.ts, runtimeCaching).

Uso: python3 scripts/preparar-modelo.py
Si cambia el contenido, cambia también el nombre de la carpeta (DESTINO y
src/experimentos/camara/motor.ts): el service worker la cachea para siempre.
Solo usa la biblioteca estándar de Python.
"""
import json
import struct
import sys
import urllib.request
from pathlib import Path

ORIGEN = "https://tfhub.dev/google/imagenet/mobilenet_v1_025_224/classification/1"
DESTINO = Path(__file__).resolve().parent.parent / "public" / "modelos" / "mobilenet-v1-025-f16"
TAMANO = {"float32": 4, "int32": 4}


def bajar(nombre: str) -> bytes:
    with urllib.request.urlopen(f"{ORIGEN}/{nombre}?tfjs-format=file", timeout=60) as r:
        return r.read()


def main() -> int:
    modelo = json.loads(bajar("model.json"))
    grupos = modelo["weightsManifest"]
    datos = b"".join(bajar(ruta) for g in grupos for ruta in g["paths"])

    pesos, salida, i = [], bytearray(), 0
    for g in grupos:
        for w in g["weights"]:
            n = 1
            for d in w["shape"]:
                n *= d
            trozo = datos[i : i + n * TAMANO[w["dtype"]]]
            i += len(trozo)
            w = dict(w)
            if w["dtype"] == "float32":
                valores = struct.unpack(f"<{n}f", trozo)
                salida += struct.pack(f"<{n}e", *valores)
                w["quantization"] = {"dtype": "float16", "original_dtype": "float32"}
            else:
                salida += trozo
            pesos.append(w)
    if i != len(datos):
        print(f"Tamaño inesperado: {i} de {len(datos)} bytes", file=sys.stderr)
        return 1

    DESTINO.mkdir(parents=True, exist_ok=True)
    (DESTINO / "pesos.bin").write_bytes(salida)
    modelo["weightsManifest"] = [{"paths": ["pesos.bin"], "weights": pesos}]
    (DESTINO / "model.json").write_text(json.dumps(modelo, separators=(",", ":")))
    print(f"{DESTINO}: pesos {len(datos)} → {len(salida)} bytes")
    return 0


if __name__ == "__main__":
    sys.exit(main())
