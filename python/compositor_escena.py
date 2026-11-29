#!/usr/bin/env python3
"""
COMPOSITOR LIBRE DE ESCENAS PARA EL EDITOR IA DE CIPHER STUDIO.

Genera un MP4 con número EXACTO de fotogramas (`frames`, a 30 fps) para cubrir un hueco exacto
[tInicio, tFin] sin mover jamás la voz ni descuadrar el export.

Modos soportados:
  - collage     : múltiples imágenes entrando rápido por toda la pantalla con marco, sombra y
                  ángulo ligero (estilo collage / motion denso).
  - rafaga      : cortes ultrarrápidos a pantalla completa con micro-zoom (estilo ráfaga/impacto).
  - orden       : cuadrícula ordenada donde cada imagen entra en su casilla con pop suave.
  - sobre_video : tarjetas de imagen entrando encima del vídeo de fondo real en ese tramo.
"""

from __future__ import annotations

import json
import math
import os
import random
import subprocess
import sys
from pathlib import Path
from typing import Any

from PIL import Image, ImageDraw, ImageFilter, ImageOps


def ease_out_back(t: float) -> float:
    t = max(0.0, min(1.0, t))
    c1 = 1.70158
    c3 = c1 + 1.0
    return 1.0 + c3 * ((t - 1.0) ** 3) + c1 * ((t - 1.0) ** 2)


def ease_out_cubic(t: float) -> float:
    t = max(0.0, min(1.0, t))
    return 1.0 - (1.0 - t) ** 3


def cover_crop(img: Image.Image, w: int, h: int) -> Image.Image:
    return ImageOps.fit(img.convert("RGB"), (w, h), method=Image.Resampling.LANCZOS)


def cargar_imagenes(lista: list[dict[str, Any]]) -> list[Image.Image]:
    imgs: list[Image.Image] = []
    for item in lista:
        ruta = item.get("ruta") if isinstance(item, dict) else str(item)
        if not ruta or not os.path.exists(ruta):
            continue
        try:
            im = Image.open(ruta)
            im = ImageOps.exif_transpose(im).convert("RGB")
            if im.width >= 60 and im.height >= 60:
                imgs.append(im)
        except Exception:
            continue
    return imgs


def crear_tarjeta_rgba(
    img: Image.Image,
    tw: int,
    th: int,
    borde: int = 8,
    angulo: float = 0.0,
) -> Image.Image:
    """Crea una tarjeta RGBA con borde blanco limpio, sombra suave y rotación opcional."""
    foto = cover_crop(img, tw, th).convert("RGBA")
    cw = tw + borde * 2
    ch = th + borde * 2
    tarjeta = Image.new("RGBA", (cw, ch), (245, 245, 247, 255))
    tarjeta.paste(foto, (borde, borde))

    # Margen para sombra y rotación
    pad = 28
    lienzo = Image.new("RGBA", (cw + pad * 2, ch + pad * 2), (0, 0, 0, 0))
    sombra = Image.new("RGBA", (cw, ch), (0, 0, 0, 155))
    lienzo.paste(sombra, (pad + 8, pad + 12))
    lienzo = lienzo.filter(ImageFilter.GaussianBlur(radius=10))
    lienzo.alpha_composite(tarjeta, (pad, pad))

    if abs(angulo) > 0.2:
        lienzo = lienzo.rotate(angulo, resample=Image.Resampling.BICUBIC, expand=True)
    return lienzo


def fondo_oscuro_suave(imgs: list[Image.Image], w: int, h: int) -> Image.Image:
    if imgs:
        base = cover_crop(imgs[0], w // 4, h // 4).filter(ImageFilter.GaussianBlur(radius=14))
        base = base.resize((w, h), Image.Resampling.BILINEAR)
        oscuro = Image.new("RGB", (w, h), (10, 12, 18))
        return Image.blend(base, oscuro, 0.72)
    return Image.new("RGB", (w, h), (12, 14, 20))


def extraer_frames_video_fondo(
    video_path: str,
    inicio: float,
    frames: int,
    w: int,
    h: int,
    fps: int,
) -> list[Image.Image]:
    """Extrae exactamente `frames` fotogramas RGB del vídeo de fondo si se usa modo `sobre_video`."""
    if not video_path or not os.path.exists(video_path):
        return []
    cmd = [
        "ffmpeg",
        "-v", "error",
        "-ss", f"{max(0.0, inicio):.3f}",
        "-i", video_path,
        "-frames:v", str(frames),
        "-vf", f"fps={fps},scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h},format=rgb24",
        "-f", "rawvideo",
        "-pix_fmt", "rgb24",
        "-",
    ]
    proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    raw = proc.stdout
    frame_bytes = w * h * 3
    salida: list[Image.Image] = []
    n = len(raw) // frame_bytes
    for i in range(min(frames, n)):
        chunk = raw[i * frame_bytes : (i + 1) * frame_bytes]
        salida.append(Image.frombytes("RGB", (w, h), chunk))
    return salida


def plan_posiciones_collage(n: int, w: int, h: int, rng: random.Random) -> list[tuple[int, int, int, int, float]]:
    """
    Reparte `n` tarjetas por TODA la pantalla sin dejar huecos feos:
    primero cubre cuadrantes/zonas clave y luego añade capas dinámicas al centro y bordes.
    Devuelve [(cx, cy, tw, th, angulo), ...].
    """
    vertical = h > w
    # Puntos ancla bien distribuidos por toda la pantalla
    if vertical:
        anclas = [
            (0.28, 0.18), (0.74, 0.22), (0.30, 0.44), (0.72, 0.48),
            (0.28, 0.72), (0.74, 0.76), (0.50, 0.30), (0.50, 0.58),
            (0.50, 0.84), (0.24, 0.32), (0.76, 0.62), (0.50, 0.46),
        ]
    else:
        anclas = [
            (0.20, 0.28), (0.50, 0.25), (0.80, 0.28), (0.22, 0.72),
            (0.50, 0.74), (0.78, 0.72), (0.36, 0.48), (0.64, 0.50),
            (0.18, 0.50), (0.82, 0.50), (0.50, 0.48), (0.34, 0.26),
        ]

    plan: list[tuple[int, int, int, int, float]] = []
    for i in range(n):
        ax, ay = anclas[i % len(anclas)]
        jx = rng.uniform(-0.05, 0.05)
        jy = rng.uniform(-0.04, 0.04)
        cx = int(max(0.14, min(0.86, ax + jx)) * w)
        cy = int(max(0.12, min(0.88, ay + jy)) * h)
        if vertical:
            tw = int(w * rng.uniform(0.42, 0.56))
            th = int(tw * rng.uniform(0.68, 0.92))
        else:
            tw = int(w * rng.uniform(0.26, 0.36))
            th = int(tw * rng.uniform(0.62, 0.82))
        angulo = rng.uniform(-7.5, 7.5)
        plan.append((cx, cy, tw, th, angulo))
    return plan


def plan_posiciones_orden(n: int, w: int, h: int) -> list[tuple[int, int, int, int]]:
    """Cuadrícula limpia para modo `orden` (hasta 6 u 8 casillas visibles)."""
    vertical = h > w
    if vertical:
        cols, rows = (2, 3) if n >= 5 else (2, 2)
    else:
        cols, rows = (3, 2) if n >= 5 else (2, 2)
    margen_x = int(w * 0.06)
    margen_y = int(h * 0.08)
    gap = int(min(w, h) * 0.025)
    cw = (w - margen_x * 2 - gap * (cols - 1)) // cols
    ch = (h - margen_y * 2 - gap * (rows - 1)) // rows
    casillas: list[tuple[int, int, int, int]] = []
    for i in range(n):
        idx = i % (cols * rows)
        r = idx // cols
        c = idx % cols
        x = margen_x + c * (cw + gap)
        y = margen_y + r * (ch + gap)
        casillas.append((x + cw // 2, y + ch // 2, cw - 12, ch - 12))
    return casillas


def pegar_centrado(base: Image.Image, overlay: Image.Image, cx: int, cy: int, escala: float = 1.0) -> None:
    if escala <= 0.02:
        return
    ov = overlay
    if abs(escala - 1.0) > 0.015:
        nw = max(2, int(overlay.width * escala))
        nh = max(2, int(overlay.height * escala))
        ov = overlay.resize((nw, nh), Image.Resampling.BILINEAR)
    x = cx - ov.width // 2
    y = cy - ov.height // 2
    base.paste(ov, (x, y), ov)


def renderizar(spec: dict[str, Any]) -> dict[str, Any]:
    w = int(spec.get("width", 1080))
    h = int(spec.get("height", 1920))
    fps = int(spec.get("fps", 30))
    frames = max(3, int(spec.get("frames", 90)))
    modo = str(spec.get("modo", "collage")).strip().lower()
    salida = str(spec["salida"])
    dir_muestras = str(spec.get("dirMuestras", ""))
    ritmo = float(spec.get("ritmo", 0) or 0)

    imgs = cargar_imagenes(spec.get("imagenes") or [])
    if not imgs:
        raise RuntimeError("No se pudo cargar ninguna imagen válida para componer la escena.")

    rng = random.Random(42 + len(imgs) * 7 + frames)
    Path(salida).parent.mkdir(parents=True, exist_ok=True)
    if dir_muestras:
        Path(dir_muestras).mkdir(parents=True, exist_ok=True)

    # Preparar activos según modo
    fondo_fijo = fondo_oscuro_suave(imgs, w, h)
    frames_video: list[Image.Image] = []
    if modo == "sobre_video" and isinstance(spec.get("videoFondo"), dict):
        vf = spec["videoFondo"]
        frames_video = extraer_frames_video_fondo(
            str(vf.get("ruta", "")),
            float(vf.get("inicioEnVideo", 0.0)),
            frames,
            w,
            h,
            fps,
        )

    # Pre-construir elementos del modo
    tarjetas: list[tuple[Image.Image, int, int, int]] = []  # (rgba, cx, cy, frame_inicio)
    full_frames_rafaga: list[Image.Image] = []
    frames_por_foto = max(4, int(round((ritmo if ritmo > 0 else 0.30) * fps)))

    if modo == "rafaga":
        # Pre-ajustar imágenes a tamaño un 8% mayor para hacer micro-zoom fluido
        zw, zh = int(w * 1.08), int(h * 1.08)
        full_frames_rafaga = [cover_crop(im, zw, zh) for im in imgs]
    elif modo == "orden":
        paso = max(6, int(round((ritmo if ritmo > 0 else max(0.25, (frames / fps) / max(len(imgs), 4))) * fps)))
        n_total = min(max(len(imgs), 4), max(4, frames // paso + 1))
        posiciones = plan_posiciones_orden(n_total, w, h)
        for i in range(n_total):
            cx, cy, tw, th = posiciones[i]
            card = crear_tarjeta_rgba(imgs[i % len(imgs)], tw, th, borde=6, angulo=0.0)
            tarjetas.append((card, cx, cy, i * paso))
    else:
        # collage o sobre_video
        paso_def = max(0.18, min(0.38, (frames / fps) / max(len(imgs), 6)))
        paso = max(4, int(round((ritmo if ritmo > 0 else paso_def) * fps)))
        n_total = min(18, max(len(imgs), frames // paso + 1))
        posiciones = plan_posiciones_collage(n_total, w, h, rng)
        for i in range(n_total):
            cx, cy, tw, th, ang = posiciones[i]
            if modo == "sobre_video":
                tw = int(tw * 0.85)
                th = int(th * 0.85)
            card = crear_tarjeta_rgba(imgs[i % len(imgs)], tw, th, borde=8, angulo=ang)
            tarjetas.append((card, cx, cy, i * paso))

    # Abrir tubería FFmpeg para sacar MP4 con fotogramas EXACTOS
    ff_cmd = [
        "ffmpeg",
        "-y",
        "-v", "error",
        "-f", "rawvideo",
        "-pix_fmt", "rgb24",
        "-s", f"{w}x{h}",
        "-r", str(fps),
        "-i", "-",
        "-frames:v", str(frames),
        "-c:v", "libx264",
        "-preset", "veryfast",
        "-crf", "18",
        "-pix_fmt", "yuv420p",
        "-movflags", "+faststart",
        "-an",
        salida,
    ]
    proc = subprocess.Popen(ff_cmd, stdin=subprocess.PIPE, stderr=subprocess.PIPE)
    assert proc.stdin is not None

    indices_muestra = {
        max(0, min(frames - 1, int(frames * 0.25))),
        max(0, min(frames - 1, int(frames * 0.55))),
        max(0, min(frames - 1, int(frames * 0.88))),
    }
    rutas_muestras: list[str] = []

    try:
        for f in range(frames):
            if modo == "rafaga":
                idx = (f // frames_por_foto) % len(full_frames_rafaga)
                local_t = (f % frames_por_foto) / max(1, frames_por_foto)
                src = full_frames_rafaga[idx]
                # Micro-zoom suave del 100% al 106%
                z = 1.0 + 0.06 * ease_out_cubic(local_t)
                cw = int(w / z)
                ch = int(h / z)
                x0 = max(0, (src.width - cw) // 2)
                y0 = max(0, (src.height - ch) // 2)
                frame_img = src.crop((x0, y0, x0 + cw, y0 + ch)).resize((w, h), Image.Resampling.BILINEAR)
            else:
                if modo == "sobre_video" and frames_video:
                    frame_img = frames_video[min(f, len(frames_video) - 1)].copy()
                else:
                    frame_img = fondo_fijo.copy()

                for card, cx, cy, f0 in tarjetas:
                    if f < f0:
                        continue
                    dt = f - f0
                    if dt < 6:
                        esc = 0.72 + 0.28 * ease_out_back(dt / 5.0)
                    else:
                        esc = 1.0
                    pegar_centrado(frame_img, card, cx, cy, esc)

            proc.stdin.write(frame_img.tobytes())

            if dir_muestras and f in indices_muestra:
                m_path = os.path.join(dir_muestras, f"muestra_{len(rutas_muestras) + 1}.jpg")
                mw = 480
                mh = max(2, int(round(h * (mw / w))))
                frame_img.resize((mw, mh), Image.Resampling.LANCZOS).save(m_path, "JPEG", quality=82)
                rutas_muestras.append(m_path)

        proc.stdin.close()
        err = proc.stderr.read().decode("utf-8", errors="replace") if proc.stderr else ""
        code = proc.wait()
        if code != 0:
            raise RuntimeError(f"FFmpeg falló ({code}): {err[:300]}")
    finally:
        if proc.poll() is None:
            proc.kill()

    return {
        "ok": True,
        "salida": salida,
        "frames": frames,
        "duracion": round(frames / fps, 4),
        "imagenesUsadas": len(imgs),
        "muestras": rutas_muestras,
    }


def main() -> None:
    spec_path = ""
    for arg in sys.argv[1:]:
        if arg.startswith("--spec="):
            spec_path = arg.split("=", 1)[1]
    if not spec_path or not os.path.exists(spec_path):
        print(json.dumps({"ok": False, "error": "Falta --spec=<archivo.json>"}))
        sys.exit(1)
    try:
        with open(spec_path, "r", encoding="utf-8") as fh:
            spec = json.load(fh)
        res = renderizar(spec)
        print(json.dumps(res, ensure_ascii=False))
    except Exception as exc:
        print(json.dumps({"ok": False, "error": str(exc)}, ensure_ascii=False))
        sys.exit(1)


if __name__ == "__main__":
    main()
