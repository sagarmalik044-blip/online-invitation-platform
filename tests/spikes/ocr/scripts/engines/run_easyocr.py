"""EasyOCR 1.7.2 runner: word boxes for a list of jobs, with init/wall/CPU seconds.

Run:  engines/venv-easyocr/Scripts/python.exe scripts/engines/run_easyocr.py \
          --jobs evidence/jobs.json --out evidence/raw/easyocr.json
"""
import argparse
import json
import os
import time

HERE = os.path.dirname(os.path.abspath(__file__))
SPIKE = os.path.abspath(os.path.join(HERE, "..", ".."))
STORAGE = os.path.join(SPIKE, "tools", "easyocr-models")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--jobs", required=True)
    ap.add_argument("--out", required=True)
    args = ap.parse_args()
    jobs = json.load(open(args.jobs, encoding="utf-8"))

    import easyocr
    readers = {}
    out = {"engine": "easyocr", "version": "1.7.2",
           "config": {"gpu": False, "model_storage_directory": STORAGE, "paragraph": False},
           "init": {}, "runs": []}
    print("easyocr 1.7.2 gpu=False")
    for job in jobs:
        langs = job["easyocr_langs"]
        key = "+".join(langs)
        if key not in readers:
            t0 = time.perf_counter()
            readers[key] = easyocr.Reader(langs, gpu=False, model_storage_directory=STORAGE,
                                          download_enabled=True, verbose=False)
            out["init"][key] = round(time.perf_counter() - t0, 3)
            print(f"init reader[{key}] seconds={out['init'][key]}")
        reader = readers[key]
        t0 = time.perf_counter(); c0 = time.process_time()
        res = reader.readtext(job["image"], detail=1, paragraph=False)
        wall = time.perf_counter() - t0; cpu = time.process_time() - c0
        items = []
        for bbox, text, conf in res:
            xs = [int(p[0]) for p in bbox]; ys = [int(p[1]) for p in bbox]
            items.append({"text": text, "x0": min(xs), "y0": min(ys), "x1": max(xs), "y1": max(ys), "conf": round(float(conf), 4)})
        r = {"sample": job["sample"], "image": job["image"], "langs": langs,
             "wall_seconds": round(wall, 3), "cpu_seconds": round(cpu, 3), "items": items}
        out["runs"].append(r)
        print(f"{job['sample']:22s} langs={key:8s} items={len(items):4d} "
              f"wall={wall:6.2f}s cpu={cpu:6.2f}s")
    os.makedirs(os.path.dirname(args.out), exist_ok=True)
    with open(args.out, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
    print("wrote", args.out)


if __name__ == "__main__":
    main()
