"""Post-process rendered HTML PNGs into the photo-style samples (c, f) and copy d, e as-is.
Run:  engines/venv-tools/Scripts/python.exe scripts/samples/postprocess.py
"""
import os
import random
import shutil
import numpy as np
from PIL import Image, ImageFilter, ImageEnhance

HERE = os.path.dirname(os.path.abspath(__file__))
SPIKE = os.path.abspath(os.path.join(HERE, "..", ".."))
SAMPLES = os.path.join(SPIKE, "samples")
RAW = os.path.join(SAMPLES, "_raw")


def perspective_coeffs(w, h, angle_deg=3.2, inset=26):
    """Slight in-plane rotation + keystone-like inset on the top edge."""
    a = np.deg2rad(angle_deg)
    ca, sa = np.cos(a), np.sin(a)
    # destination quad (approx): rotate corners about centre then inset top a bit
    cx, cy = w / 2.0, h / 2.0
    corners = [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]
    dst = []
    for i, (x, y) in enumerate(corners):
        rx, ry = x * ca - y * sa, x * sa + y * ca
        px, py = rx + cx, ry + cy
        if i in (0, 1):
            px += inset if i == 0 else -inset
            py += 30
        else:
            py -= 12
        dst.append((px, py))
    src = [(0, 0), (w, 0), (w, h), (0, h)]
    # solve PIL PERSPECTIVE coefficients mapping dst -> src
    A = []
    B = []
    for (x, y), (u, v) in zip(dst, src):
        A.append([x, y, 1, 0, 0, 0, -u * x, -u * y])
        B.append(u)
        A.append([0, 0, 0, x, y, 1, -v * x, -v * y])
        B.append(v)
    coeffs = np.linalg.solve(np.array(A, dtype=float), np.array(B, dtype=float))
    return tuple(coeffs.tolist())


def photo_effect(src_path, dst_path, angle, inset, seed, jpeg_q, blur=0.55):
    img = Image.open(src_path).convert("RGB")
    w, h = img.size
    # pad canvas so rotated page edges show a desk background
    pad = 90
    desk = Image.new("RGB", (w + 2 * pad, h + 2 * pad), (92, 86, 78))
    # perspective on the page itself (same size), then paste onto the desk
    coeffs = perspective_coeffs(w, h, angle_deg=angle, inset=inset)
    page = img.transform((w, h), Image.Transform.PERSPECTIVE, coeffs, resample=Image.Resampling.BICUBIC, fillcolor=(238, 235, 228))
    canvas = desk.copy()
    canvas.paste(page, (pad, pad))
    arr = np.asarray(canvas).astype(np.float32)
    H, W, _ = arr.shape
    # lighting gradient + vignette
    yy, xx = np.mgrid[0:H, 0:W]
    grad = 1.04 - 0.20 * (xx / W) - 0.10 * (yy / H)
    arr *= grad[..., None]
    # sensor noise
    rng = np.random.default_rng(seed)
    arr += rng.normal(0, 4.2, arr.shape)
    out = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    out = out.filter(ImageFilter.GaussianBlur(blur))
    out = ImageEnhance.Contrast(out).enhance(0.95)
    out.save(dst_path, "JPEG", quality=jpeg_q)
    return out.size


def main():
    # c: printed paper photo — slight angle/perspective + lighting + noise
    size = photo_effect(os.path.join(RAW, "c_printed_photo.png"), os.path.join(SAMPLES, "c_printed_photo.jpg"),
                        angle=3.4, inset=30, seed=20261215, jpeg_q=80)
    print("c_printed_photo.jpg", size)
    # f: handwritten note photo — slight angle, small blur/grain
    size = photo_effect(os.path.join(RAW, "f_handwritten.png"), os.path.join(SAMPLES, "f_handwritten.jpg"),
                        angle=1.8, inset=14, seed=20261216, jpeg_q=85, blur=0.75)
    print("f_handwritten.jpg", size)
    # d + e: plain screenshots
    shutil.copyfile(os.path.join(RAW, "d_whatsapp.png"), os.path.join(SAMPLES, "d_whatsapp.png"))
    shutil.copyfile(os.path.join(RAW, "e_hinglish_devanagari.png"), os.path.join(SAMPLES, "e_hinglish_devanagari.png"))
    print("copied d_whatsapp.png, e_hinglish_devanagari.png")


if __name__ == "__main__":
    main()
