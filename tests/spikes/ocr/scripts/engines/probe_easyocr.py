import json, os, sys, time
import easyocr

print("easyocr", easyocr.__version__ if hasattr(easyocr, "__version__") else "?")
from easyocr.config import all_lang_list
print("all_lang_list len:", len(all_lang_list), "has_hi:", "hi" in all_lang_list, "has_en:", "en" in all_lang_list)
storage = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "tools", "easyocr-models"))
os.makedirs(storage, exist_ok=True)
t0 = time.perf_counter()
reader = easyocr.Reader(["en"], gpu=False, model_storage_directory=storage, download_enabled=True, verbose=True)
init = time.perf_counter() - t0
print(f"init_seconds={init:.3f}")
img = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "samples", "c_printed_photo.jpg"))
t0 = time.perf_counter(); c0 = time.process_time()
res = reader.readtext(img, detail=1, paragraph=False)
wall = time.perf_counter() - t0; cpu = time.process_time() - c0
print(f"ocr_seconds wall={wall:.3f} cpu={cpu:.3f} n={len(res)}")
for r in res[:10]:
    print(r[1], round(r[2], 3), r[0])
