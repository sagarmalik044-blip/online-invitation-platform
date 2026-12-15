import json, os
base = os.path.dirname(os.path.abspath(__file__))
t = json.load(open(os.path.join(base, "meta", "tess_releases.json"), encoding="utf-8"))
r = t[0]
for a in r["assets"]:
    print(a["name"], a["size"], a.get("digest"))
    print(a["browser_download_url"])
