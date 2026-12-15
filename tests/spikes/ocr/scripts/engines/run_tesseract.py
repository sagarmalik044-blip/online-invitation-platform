"""Tesseract 5.4 runner: word boxes (TSV) for a list of jobs, with wall/CPU seconds.

Run:  engines/venv-tools/Scripts/python.exe scripts/engines/run_tesseract.py \
          --jobs evidence/jobs.json --out evidence/raw/tesseract.json
"""
import argparse
import json
import os
import subprocess
import sys
import time

import psutil

HERE = os.path.dirname(os.path.abspath(__file__))
SPIKE = os.path.abspath(os.path.join(HERE, "..", ".."))
TESS = r"C:\Program Files\Tesseract-OCR\tesseract.exe"
TESSDATA = os.path.join(SPIKE, "tools", "tessdata_best")


def version():
    out = subprocess.run([TESS, "--version"], capture_output=True, text=True)
    return out.stdout.splitlines()[0].strip() if out.stdout else "unknown"


def run_one(image, lang, psm):
    cmd = [TESS, image, "stdout", "--tessdata-dir", TESSDATA, "-l", lang, "--psm", str(psm), "tsv"]
    t0 = time.perf_counter()
    proc = psutil.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, encoding="utf-8", errors="replace")
    # Drain the pipes in a thread while sampling the child's CPU time (a blocked stdout pipe
    # deadlocks tesseract when the TSV is larger than the pipe buffer).
    import threading
    box = {}

    def _reader():
        box["stdout"], box["stderr"] = proc.communicate()

    th = threading.Thread(target=_reader, daemon=True)
    th.start()
    cpu = 0.0
    while th.is_alive():
        try:
            ct = proc.cpu_times()
            cpu = max(cpu, ct.user + ct.system)
        except psutil.Error:
            pass
        th.join(timeout=0.05)
    try:
        ct = proc.cpu_times()
        cpu = max(cpu, ct.user + ct.system)
    except psutil.Error:
        pass
    wall = time.perf_counter() - t0
    stdout, stderr = box.get("stdout", ""), box.get("stderr", "")
    if proc.returncode != 0:
        raise RuntimeError(f"tesseract failed rc={proc.returncode}: {stderr[:500]}")
    items = []
    for line in stdout.splitlines()[1:]:
        cols = line.split("\t")
        if len(cols) < 12:
            continue
        level = int(cols[0])
        if level != 5:
            continue
        text = cols[11].strip()
        if not text:
            continue
        left, top, w, h = int(cols[6]), int(cols[7]), int(cols[8]), int(cols[9])
        conf = float(cols[10]) / 100.0 if cols[10] not in ("-1", "") else 0.0
        items.append({"text": text, "x0": left, "y0": top, "x1": left + w, "y1": top + h, "conf": round(conf, 4)})
    return {"wall_seconds": round(wall, 3), "cpu_seconds": round(cpu, 3), "items": items}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--jobs", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--psm", type=int, default=6)
    args = ap.parse_args()
    jobs = json.load(open(args.jobs, encoding="utf-8"))
    out = {"engine": "tesseract", "version": version(), "tessdata": "tessdata_best",
           "config": {"psm": args.psm, "binary": TESS, "tessdata_dir": TESSDATA}, "runs": []}
    print("tesseract", out["version"], "psm", args.psm)
    for job in jobs:
        r = run_one(job["image"], job["tesseract_lang"], args.psm)
        r.update({"sample": job["sample"], "image": job["image"], "lang": job["tesseract_lang"]})
        out["runs"].append(r)
        print(f"{job['sample']:22s} lang={job['tesseract_lang']:8s} items={len(r['items']):4d} "
              f"wall={r['wall_seconds']:6.2f}s cpu={r['cpu_seconds']:6.2f}s")
    os.makedirs(os.path.dirname(args.out), exist_ok=True)
    with open(args.out, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
    print("wrote", args.out)


if __name__ == "__main__":
    main()
