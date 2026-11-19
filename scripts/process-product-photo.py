#!/usr/bin/env python3
"""
Estándar de foto de producto Caro Sáez: fondo crema de marca parejo, luz uniforme, formato 4:5, AVIF/WebP livianos.

Pensado para fotos hechas sobre papel blanco liso (cualquier cosa fuera del papel se reemplaza por crema).
NO recorta la joya (las cadenas finas se rompen con recortes automáticos): solo parejiza la luz del papel
y reemplaza el entorno. Uso:

  python3 scripts/process-product-photo.py foto.jpg salida/nombre --crop 0.1,0.15,0.9,0.85 [--width 1600] [--pad 0.0]

  --crop  x0,y0,x1,y1 en fracciones de la foto original (se amplía a 4:5 rellenando con crema)
  --width ancho final en px (alto = ancho*1.25)
Genera salida/nombre.avif y salida/nombre.webp (+ .jpg de revisión si --review).
Requiere: pillow, numpy, scipy, y sharp (node) o pillow-avif; si PIL no escribe AVIF usa `node scripts/to-avif.mjs`.
"""
import argparse, subprocess, sys, os
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

TARGET = np.array([0xF4, 0xED, 0xE3], dtype=np.float32)  # crema/arena de marca (entre sand y cream)

def load(path, max_side=2800):
    im = Image.open(path).convert("RGB")
    im.thumbnail((max_side, max_side), Image.LANCZOS)
    return np.asarray(im).astype(np.float32) / 255.0

def paper_mask(a):
    mx, mn = a.max(2), a.min(2)
    sat = (mx - mn) / (mx + 1e-4)
    cand = (sat < 0.16) & (mx > 0.45)
    cand = ndi.binary_opening(cand, iterations=2)
    lab, n = ndi.label(cand)
    if n == 0:
        raise SystemExit("no encuentro papel liso en la foto")
    sizes = ndi.sum(cand, lab, range(1, n + 1))
    paper = lab == (1 + int(np.argmax(sizes)))
    paper = ndi.binary_closing(paper, iterations=6)
    paper = ndi.binary_fill_holes(paper)          # cadenas/dijes quedan dentro del papel
    return paper

def illumination(a, paper):
    h, w, _ = a.shape
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    gold = ((r - b) > 0.12) | (a.max(2) > 0.97)
    gold = ndi.binary_dilation(gold, iterations=12)
    base = paper & ~gold
    # sombra del collar: se ignoran píxeles mucho más oscuros que la mediana del papel
    lum = a.mean(2)
    med = np.median(lum[base])
    base &= lum > med * 0.82
    sigma = max(h, w) / 18
    ill = np.zeros_like(a)
    wgt = ndi.gaussian_filter(base.astype(np.float32), sigma) + 1e-6
    for c in range(3):
        ill[..., c] = ndi.gaussian_filter(a[..., c] * base, sigma) / wgt
    return np.clip(ill, 0.15, 1.5)

def knee(x, k=0.78):
    """Comprime luces: evita que el dorado pulido (pluma, corazón) se queme."""
    return np.where(x < k, x, k + (1 - k) * np.tanh((x - k) / (1 - k)))

def flatten(a):
    paper = paper_mask(a)
    ill = illumination(a, paper)
    t = TARGET / 255.0
    flat = a / ill * t                                   # luz pareja + balance de blancos al crema
    # "papelidad": píxeles casi iguales al papel iluminado se llevan a crema exacto (sin ruido ni borde);
    # cadenas, dijes y sombras suaves (diferencia grande) se conservan
    delta = np.abs(a / ill - 1.0).max(2)
    keep = np.clip((delta - 0.05) / 0.10, 0, 1)
    keep = ndi.gaussian_filter(keep, 0.8)
    metal = (a[..., 0] - a[..., 2] > 0.10) | (a.max(2) > 0.93)
    metal = ndi.binary_dilation(metal, iterations=2)
    fx = np.where(metal[..., None], knee(flat * 0.93), flat)
    # nitidez local solo en lo conservado (detalle de eslabones y dije)
    blur = ndi.gaussian_filter(fx, (1.6, 1.6, 0))
    fx = np.clip(fx + (fx - blur) * 0.7, 0, 1)
    # saturación del dorado +10 %
    lum = fx.mean(2, keepdims=True)
    fx = np.clip(lum + (fx - lum) * np.where(metal[..., None], 1.10, 1.0), 0, 1)
    out = t + (fx - t) * keep[..., None]
    soft = ndi.gaussian_filter(ndi.binary_erosion(paper, iterations=14).astype(np.float32), 5)
    return out * soft[..., None] + t * (1 - soft[..., None])

def crop_pad(a, box, aspect=0.8):
    h, w, _ = a.shape
    x0, y0, x1, y1 = box
    x0, x1 = int(x0 * w), int(x1 * w); y0, y1 = int(y0 * h), int(y1 * h)
    c = a[max(y0, 0):min(y1, h), max(x0, 0):min(x1, w)]
    ch, cw, _ = c.shape
    tw, th = (cw, int(round(cw / aspect))) if cw / ch > aspect else (int(round(ch * aspect)), ch)
    canvas = np.empty((th, tw, 3), np.float32); canvas[:] = TARGET / 255.0
    oy, ox = (th - ch) // 2, (tw - cw) // 2
    canvas[oy:oy + ch, ox:ox + cw] = c
    # suaviza la costura si hubo relleno
    return canvas

def save(a, base, width, review):
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
    im = im.resize((width, int(round(width * 1.25))), Image.LANCZOS)
    os.makedirs(os.path.dirname(base) or ".", exist_ok=True)
    im.save(base + ".webp", "WEBP", quality=80, method=6)
    im.save(base + ".jpg", "JPEG", quality=90, optimize=True)
    return base

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("src"); ap.add_argument("out")
    ap.add_argument("--crop", default="0,0,1,1"); ap.add_argument("--width", type=int, default=1600)
    ap.add_argument("--review", action="store_true")
    ns = ap.parse_args()
    box = tuple(float(v) for v in ns.crop.split(","))
    a = flatten(load(ns.src))
    save(crop_pad(a, box), ns.out, ns.width, ns.review)
    print("ok", ns.out)
