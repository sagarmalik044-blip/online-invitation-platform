import os, time
cache = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "tools", "paddle-models"))
os.makedirs(cache, exist_ok=True)
os.environ["PADDLE_PDX_CACHE_HOME"] = cache
os.environ["PADDLE_PDX_DISABLE_MODEL_SOURCE_CHECK"] = "True"
import paddleocr
print("paddleocr module", paddleocr.__file__)
try:
    import importlib.metadata as md
    for p in ["paddleocr", "paddlepaddle", "paddlex"]:
        try:
            print(p, md.version(p), md.metadata(p).get("License"))
        except Exception as e:
            print(p, "err", e)
except Exception as e:
    print(e)

from paddleocr import PaddleOCR
cache = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "tools", "paddle-models"))
os.makedirs(cache, exist_ok=True)
os.environ.setdefault("PADDLE_PDX_CACHE_HOME", cache)
t0 = time.perf_counter()
ocr = PaddleOCR(lang="en", use_doc_orientation_classify=False, use_doc_unwarping=False, use_textline_orientation=False, enable_mkldnn=False)
print(f"init_seconds={time.perf_counter()-t0:.3f}")
img = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "samples", "c_printed_photo.jpg"))
t0 = time.perf_counter(); c0 = time.process_time()
res = ocr.predict(img)
wall = time.perf_counter() - t0; cpu = time.process_time() - c0
print(f"predict_seconds wall={wall:.3f} cpu={cpu:.3f} type={type(res)}")
res = list(res)
print("n results", len(res), type(res[0]) if res else None)
if res:
    r = res[0]
    print("keys:", list(r.keys())[:40] if hasattr(r, "keys") else dir(r)[:30])
    try:
        print("rec_texts:", r["rec_texts"][:8])
        print("rec_polys:", r["rec_polys"][:2])
        print("rec_scores:", r["rec_scores"][:5])
    except Exception as e:
        print("dict access err", e)
        print(str(r)[:1200])
