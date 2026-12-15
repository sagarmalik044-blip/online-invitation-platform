import json, os, time

SPIKE = r"C:\Users\sagar\Downloads\New folder\tests\spikes\ocr"


def dir_size(p):
    total = 0
    n = 0
    if not os.path.exists(p):
        return {"path": p, "exists": False, "bytes": 0, "files": 0}
    for root, dirs, files in os.walk(p):
        for f in files:
            fp = os.path.join(root, f)
            try:
                total += os.path.getsize(fp)
                n += 1
            except OSError:
                pass
    return {"path": p, "exists": True, "bytes": total, "files": n}


targets = {
    "tesseract_install": r"C:\Program Files\Tesseract-OCR",
    "tessdata_best": os.path.join(SPIKE, "tools", "tessdata_best"),
    "venv_tools": os.path.join(SPIKE, "engines", "venv-tools"),
    "venv_easyocr": os.path.join(SPIKE, "engines", "venv-easyocr"),
    "venv_paddleocr": os.path.join(SPIKE, "engines", "venv-paddleocr"),
    "easyocr_models": os.path.join(SPIKE, "tools", "easyocr-models"),
    "paddle_models": os.path.join(SPIKE, "tools", "paddle-models"),
    "node_modules": os.path.join(SPIKE, "node_modules"),
}
out = {}
for k, p in targets.items():
    r = dir_size(p)
    r["mb"] = round(r["bytes"] / (1024 * 1024), 2)
    out[k] = r
    print(f"{k:18s} {r['mb']:9.2f} MB  files={r['files']}  exists={r['exists']}")

# model file sizes + sha256 computed by caller via sha256sum; list files here
for mk in ["easyocr_models", "paddle_models"]:
    base = targets[mk]
    print("\n" + mk + ":")
    for root, dirs, files in os.walk(base):
        dirs[:] = [d for d in dirs if d != ".cache"]
        for f in sorted(files):
            fp = os.path.join(root, f)
            rel = os.path.relpath(fp, base)
            print(f"  {os.path.getsize(fp):>12d}  {rel}")
