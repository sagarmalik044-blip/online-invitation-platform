import json, os
spike = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
d = json.load(open(os.path.join(spike, "evidence", "raw", "easyocr.json"), encoding="utf-8"))
run = [r for r in d["runs"] if r["sample"] == "d_whatsapp"][0]
items = sorted(run["items"], key=lambda i: (i["y0"], i["x0"]))
for it in items:
    if 800 <= it["y0"] <= 1200:
        print(f"y={it['y0']:4d}-{it['y1']:4d} x={it['x0']:4d}-{it['x1']:4d} c={it['conf']:.2f} {it['text']!r}")
