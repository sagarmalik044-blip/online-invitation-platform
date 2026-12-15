#!/usr/bin/env python3
"""LOVE-6 LAUD-01 — clean derivatives for two reference images whose pixels carry the
reference's brand (OD-29 excludes their logo/wordmark).

Originals are never modified: this script only reads them and writes two new files.
  tdy-wa-link-clean.webp        : tdy-wa-link-beatriz.webp cropped to y 0..848
                                  (above the https://2.loveinvite.in/ line + LoveInvite logo at y>=856)
  stainedglass-strip-clean.jpg  : stainedglass-strip-780w.jpg cropped to y 0..CUT
                                  (above the RSVP/closing page and the "Made with love by Love Royal
                                   Invites" line at the bottom; CUT is the blank gap above the hotel card)
Run:  python scripts/clean-art.py
"""
import hashlib
import os
from PIL import Image
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ART = os.path.join(ROOT, "public", "art")

WA_SRC = "tdy-wa-link-beatriz.webp"
WA_DST = "tdy-wa-link-clean.webp"
WA_CUT = 848  # rows 788..852 are clear; the URL row starts at y=856, the logo box at ~y=848 in x>=905

STRIP_SRC = "stainedglass-strip-780w.jpg"
STRIP_DST = "stainedglass-strip-clean.jpg"
STRIP_CUT = 12900  # blank gap just above the hotel-card border (starts y~12915), ~100 px above 13000
STRIP_Q = 82


def sha(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def find_blank_rows(img, y0, y1):
    a = np.asarray(img.convert("L")).astype(int)
    rows = []
    for y in range(y0, y1):
        r = a[y]
        if int(r.max()) - int(r.min()) <= 3:
            rows.append(y)
    return rows


def main():
    wa = Image.open(os.path.join(ART, WA_SRC))
    assert wa.size == (1024, 1024), wa.size
    wa_crop = wa.crop((0, 0, wa.width, WA_CUT))
    out_wa = os.path.join(ART, WA_DST)
    wa_crop.save(out_wa, "WEBP", quality=90, method=6)

    st = Image.open(os.path.join(ART, STRIP_SRC))
    assert st.size == (780, 17432), st.size
    # verify the cut lands in a blank row range
    a = np.asarray(st.convert("L")).astype(int)
    around = {y: (int(a[y].max()) - int(a[y].min())) for y in range(STRIP_CUT - 5, STRIP_CUT + 6)}
    st_crop = st.crop((0, 0, st.width, STRIP_CUT))
    out_st = os.path.join(ART, STRIP_DST)
    st_crop.save(out_st, "JPEG", quality=STRIP_Q, progressive=True)

    print("around strip cut (y -> max-min luminance):", around)
    for name, p in [(WA_DST, out_wa), (STRIP_DST, out_st)]:
        im = Image.open(p)
        print(f"{name}: {im.size[0]}x{im.size[1]} {im.format} {os.path.getsize(p)} B sha256 {sha(p)}")
    print(f"source hashes (untouched): {WA_SRC} {sha(os.path.join(ART, WA_SRC))} | {STRIP_SRC} {sha(os.path.join(ART, STRIP_SRC))}")


if __name__ == "__main__":
    main()
