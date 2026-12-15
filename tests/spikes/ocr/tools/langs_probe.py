import sys
which = sys.argv[1]
launch = ["en", "hi", "mr", "gu", "bn", "ta", "te"]
if which == "easyocr":
    import easyocr
    from easyocr.config import all_lang_list
    print("easyocr", getattr(easyocr, "__version__", "1.7.2"), "languages:", len(all_lang_list))
    print("launch languages present:", [l for l in launch if l in all_lang_list])
    print("all:", ",".join(sorted(all_lang_list)))
elif which == "paddle":
    from paddleocr._utils import langs as L
    groups = {k: v for k, v in vars(L).items() if k.isupper() and isinstance(v, (set, frozenset))}
    allset = set()
    for k, v in groups.items():
        allset |= set(v)
    print("paddleocr 3.8.0 language groups:", {k: len(v) for k, v in groups.items()})
    print("total distinct lang codes:", len(allset))
    for l in launch:
        print(" ", l, "in groups:", [k for k, v in groups.items() if l in v])
