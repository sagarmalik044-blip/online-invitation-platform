"""PaddleOCR 3.8.0 runner (CPU, oneDNN/mkldnn disabled): line boxes with wall/CPU seconds.

Run:  engines/venv-paddleocr/Scripts/python.exe scripts/engines/run_paddle.py \
          --jobs evidence/jobs.json --out evidence/raw/paddleocr.json
"""
import argparse
import json
import os
import time

HERE = os.path.dirname(os.path.abspath(__file__))
SPIKE = os.path.abspath(os.path.join(HERE, "..", ".."))
CACHE = os.path.join(SPIKE, "tools", "paddle-models")
os.environ["PADDLE_PDX_CACHE_HOME"] = CACHE
os.environ["PADDLE_PDX_DISABLE_MODEL_SOURCE_CHECK"] = "True"

import importlib.metadata as md


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--jobs", required=True)
    ap.add_argument("--out", required=True)
    args = ap.parse_args()
    jobs = json.load(open(args.jobs, encoding="utf-8"))

    from paddleocr import PaddleOCR
    models = {}
    out = {"engine": "paddleocr",
           "versions": {"paddleocr": md.version("paddleocr"), "paddlepaddle": md.version("paddlepaddle"), "paddlex": md.version("paddlex")},
           "config": {"device": "cpu", "enable_mkldnn": False, "doc_orientation": False, "doc_unwarping": False,
                      "textline_orientation": False, "model_source": "huggingface (default)", "cache": CACHE},
           "init": {}, "runs": []}
    print("paddleocr", out["versions"])

    def get_ocr(lang):
        if lang not in models:
            t0 = time.perf_counter()
            models[lang] = PaddleOCR(lang=lang, use_doc_orientation_classify=False, use_doc_unwarping=False,
                                     use_textline_orientation=False, enable_mkldnn=False)
            out["init"][lang] = round(time.perf_counter() - t0, 3)
            print(f"init lang={lang} seconds={out['init'][lang]}")
        return models[lang]

    for job in jobs:
        ocr = get_ocr(job["paddle_lang"])
        t0 = time.perf_counter(); c0 = time.process_time()
        res = list(ocr.predict(job["image"]))
        wall = time.perf_counter() - t0; cpu = time.process_time() - c0
        items = []
        model_names = []
        for page in res:
            d = dict(page)
            model_names = d.get("model_settings") or model_names
            texts = d.get("rec_texts", [])
            scores = d.get("rec_scores", [])
            polys = d.get("rec_polys", [])
            for i, text in enumerate(texts):
                text = str(text).strip()
                if not text:
                    continue
                poly = polys[i]
                xs = [int(p[0]) for p in poly]; ys = [int(p[1]) for p in poly]
                sc = float(scores[i]) if i < len(scores) else 0.0
                items.append({"text": text, "x0": min(xs), "y0": min(ys), "x1": max(xs), "y1": max(ys), "conf": round(sc, 4)})
        r = {"sample": job["sample"], "image": job["image"], "lang": job["paddle_lang"],
             "model_names": model_names,
             "wall_seconds": round(wall, 3), "cpu_seconds": round(cpu, 3), "items": items}
        out["runs"].append(r)
        print(f"{job['sample']:22s} lang={job['paddle_lang']:4s} items={len(items):4d} "
              f"wall={wall:6.2f}s cpu={cpu:6.2f}s")
    os.makedirs(os.path.dirname(args.out), exist_ok=True)
    with open(args.out, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
    print("wrote", args.out)


if __name__ == "__main__":
    main()
