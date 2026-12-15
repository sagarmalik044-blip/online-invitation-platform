import json, os
base = os.path.dirname(os.path.abspath(__file__))
for name in ["paddleocr", "paddlepaddle", "easyocr"]:
    d = json.load(open(os.path.join(base, name + ".json"), encoding="utf-8"))
    info = d["info"]
    print("==", name, "latest:", info.get("version"), "license:", info.get("license"), "|", info.get("license_expression"))
    print("  requires_python:", info.get("requires_python"))
    ver = info["version"]
    files = d["releases"][ver]
    for f in files:
        fn = f["filename"]
        if name == "paddlepaddle":
            if "win_amd64" in fn and "cp312" in fn:
                print("   ", fn, f["size"], f["digests"]["sha256"][:16])
        else:
            print("   ", fn, f["size"], f["digests"]["sha256"][:16])
    vers = list(d["releases"].keys())
    print("  n versions:", len(vers), "last:", vers[-8:])

t = json.load(open(os.path.join(base, "tess_releases.json"), encoding="utf-8"))
for r in t[:3]:
    print("TESS RELEASE", r["tag_name"], r["published_at"], r["html_url"])
    for a in r["assets"]:
        print("   ", a["name"], a["size"], a["browser_download_url"])

td = json.load(open(os.path.join(base, "tessdata_contents.json"), encoding="utf-8"))
for f in td:
    if f["name"] in ["eng.traineddata", "hin.traineddata", "mar.traineddata", "guj.traineddata", "ben.traineddata", "tam.traineddata", "tel.traineddata"]:
        print("TESSDATA", f["name"], f["size"], f["download_url"])
