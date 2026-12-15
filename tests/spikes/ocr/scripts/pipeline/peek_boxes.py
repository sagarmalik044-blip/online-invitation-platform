import json, sys, os
spike = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
for eng in ["tesseract", "easyocr"]:
    d = json.load(open(os.path.join(spike, "evidence", "raw", eng + ".json"), encoding="utf-8"))
    run = [r for r in d["runs"] if r["sample"] == "c_printed_photo"][0]
    print("==", eng, "items", len(run["items"]), "time", run.get("wall_seconds"), run.get("cpu_seconds"))
    items = sorted(run["items"], key=lambda i: (i["y0"], i["x0"]))
    for it in items[:40]:
        print(f"  y={it['y0']:4d}-{it['y1']:4d} x={it['x0']:4d}-{it['x1']:4d} c={it['conf']:.2f} {it['text']!r}")
