"""Generate synthetic OCR samples (a,b PDFs; c,d,e,f HTML shells) + ground-truth JSON.

Synthetic only: invented names, fictional sequential phone numbers 9000000001..72.
Run:  engines/venv-tools/Scripts/python.exe scripts/samples/gen_docs.py
"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SPIKE = os.path.abspath(os.path.join(HERE, "..", ".."))
SAMPLES = os.path.join(SPIKE, "samples")
HTML_DIR = os.path.join(HERE, "html")

from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas
from PIL import Image, ImageDraw, ImageFont, ImageFilter


def e164(printed: str) -> str:
    digits = re.sub(r"\D", "", printed)
    if digits.startswith("0"):
        digits = digits[1:]
    if digits.startswith("91") and len(digits) == 12:
        digits = digits[2:]
    assert len(digits) == 10 and digits[0] in "6789", printed
    return "+91" + digits


def write_gt(sample, extra=None):
    rows = []
    for i, (name, phone_printed, persons) in enumerate(sample["rows"], 1):
        row = {
            "id": i,
            "name": name,
            "phone_e164": e164(phone_printed),
            "phone_printed": phone_printed,
            "persons": persons,
        }
        rows.append(row)
    gt = {
        "sample": sample["key"],
        "file": sample["file"],
        "kind": sample["kind"],
        "synthetic": True,
        "required_fields": ["name", "phone"],
        "optional_fields": ["persons"],
        "language": sample["language"],
        "header_row": sample["header"],
        "rows": rows,
    }
    if extra:
        gt.update(extra)
    path = os.path.join(SAMPLES, sample["key"] + ".gt.json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(gt, f, ensure_ascii=False, indent=2)
        f.write("\n")
    return path


def make_typed_pdf(sample):
    """(a) Typed PDF with a real text layer — reportlab Helvetica."""
    path = os.path.join(SAMPLES, sample["file"])
    c = canvas.Canvas(path, pagesize=A4)
    c.setTitle(sample["title"])
    c.setFont("Helvetica-Bold", 16)
    c.drawString(60, 790, sample["title"])
    c.setFont("Helvetica", 10)
    c.drawString(60, 772, "Synthetic test data only - OCR-SPIKE-1 (card t_e231ee78)")
    cols = [60, 330, 500]
    y = 735
    c.setFont("Helvetica-Bold", 12)
    for x, h in zip(cols, sample["header"]):
        c.drawString(x, y, h)
    c.line(60, y - 4, 540, y - 4)
    c.setFont("Helvetica", 12)
    y -= 26
    for name, phone, persons in sample["rows"]:
        c.drawString(cols[0], y, name)
        c.drawString(cols[1], y, phone)
        c.drawString(cols[2], y, str(persons))
        y -= 26
    c.showPage()
    c.save()
    return path


def make_scanned_pdf_image(sample):
    """(b) Create the page as a raster image at 150 dpi (1240x1754), no text layer."""
    W, H = 1240, 1754
    img = Image.new("RGB", (W, H), (250, 249, 245))
    d = ImageDraw.Draw(img)
    f_title = ImageFont.truetype(r"C:\Windows\Fonts\arialbd.ttf", 44)
    f_sub = ImageFont.truetype(r"C:\Windows\Fonts\arial.ttf", 24)
    f_head = ImageFont.truetype(r"C:\Windows\Fonts\arialbd.ttf", 34)
    f_row = ImageFont.truetype(r"C:\Windows\Fonts\arial.ttf", 33)
    d.text((100, 110), sample["title"], font=f_title, fill=(20, 20, 20))
    d.text((100, 175), "Synthetic test data only - OCR-SPIKE-1 (card t_e231ee78)", font=f_sub, fill=(70, 70, 70))
    cols = [100, 560, 950]
    y = 290
    for x, h in zip(cols, sample["header"]):
        d.text((x, y), h, font=f_head, fill=(15, 15, 15))
    d.line((100, y + 50, 1140, y + 50), fill=(40, 40, 40), width=3)
    y += 85
    for name, phone, persons in sample["rows"]:
        d.text((cols[0], y), name, font=f_row, fill=(20, 20, 20))
        d.text((cols[1], y), phone, font=f_row, fill=(20, 20, 20))
        d.text((cols[2], y), str(persons), font=f_row, fill=(20, 20, 20))
        y += 78
    # light scanner grain
    import random
    rnd = random.Random(20261215)
    px = img.load()
    for _ in range(9000):
        x = rnd.randrange(W)
        yy = rnd.randrange(H)
        r, g, b = px[x, yy]
        delta = rnd.randint(-12, 8)
        px[x, yy] = (max(0, min(255, r + delta)), max(0, min(255, g + delta)), max(0, min(255, b + delta)))
    img = img.filter(ImageFilter.GaussianBlur(0.6))
    img_path = os.path.join(SAMPLES, "_b_scanned_page.png")
    img.save(img_path)
    pdf_path = os.path.join(SAMPLES, sample["file"])
    img.save(pdf_path, "PDF", resolution=150.0)
    return pdf_path


def html_page(sample):
    """HTML for c (printed page), e (devanagari), f (handwriting)."""
    if sample["key"] == "e_hinglish_devanagari":
        rows_html = "\n".join(
            f'<tr><td>{n}</td><td class="ph">{p}</td><td class="pp">{c}</td></tr>'
            for n, p, c in sample["rows"]
        )
        return f"""<!doctype html><html><head><meta charset="utf-8"><style>
@page {{ size: 1100px 1400px; margin: 0; }}
html,body {{ margin:0; padding:0; background:#fbfaf6; }}
body {{ width:1100px; height:1400px; font-family:"Nirmala UI","Arial",sans-serif; color:#111; }}
.wrap {{ padding:70px 70px; }}
h1 {{ font-size:44px; margin:0 0 6px 0; font-weight:700; }}
.sub {{ font-size:24px; color:#555; margin-bottom:36px; }}
table {{ border-collapse:collapse; width:100%; font-size:40px; }}
th {{ text-align:left; font-size:38px; font-weight:700; border-bottom:3px solid #222; padding:0 12px 12px 0; }}
td {{ padding:14px 12px 14px 0; }}
td.ph {{ font-family:"Arial",sans-serif; white-space:nowrap; }}
td.pp {{ font-family:"Arial",sans-serif; }}
</style></head><body><div class="wrap">
<h1>{sample['title']}</h1>
<div class="sub">Synthetic test data only - OCR-SPIKE-1 (card t_e231ee78)</div>
<table><thead><tr><th>{sample['header'][0]}</th><th>{sample['header'][1]}</th><th>{sample['header'][2]}</th></tr></thead>
<tbody>
{rows_html}
</tbody></table></div></body></html>"""

    if sample["key"] == "f_handwritten":
        rows = []
        for i, (n, p, c) in enumerate(sample["rows"], 1):
            rows.append(
                f'<div class="row"><span class="n">{n}</span><span class="dots"></span>'
                f'<span class="p">{p}</span><span class="c">{c}</span></div>'
            )
        return f"""<!doctype html><html><head><meta charset="utf-8"><style>
html,body {{ margin:0; padding:0; background:#fdfcf7; }}
body {{ width:1100px; height:1450px; font-family:"Ink Free","Segoe Print",cursive; color:#1c2f6b; }}
.wrap {{ padding:60px 62px; }}
h1 {{ font-size:50px; margin:0 0 4px 0; font-family:"Ink Free",cursive; }}
.sub {{ font-size:24px; color:#555; font-family:"Segoe UI",sans-serif; margin-bottom:30px; }}
.head {{ display:flex; font-size:38px; border-bottom:2px dashed #777; padding-bottom:8px; margin-bottom:18px; }}
.row {{ display:flex; align-items:baseline; font-size:40px; height:84px; }}
.row .n {{ width:430px; }}
.row .dots {{ flex:1; }}
.row .p {{ width:360px; }}
.row .c {{ width:70px; text-align:right; }}
.head .h1 {{ width:430px; }} .head .h2 {{ width:440px; }} .head .h3 {{ width:120px; text-align:right; }}
</style></head><body><div class="wrap">
<h1>Guest list</h1>
<div class="sub">Synthetic handwritten-style sample - OCR-SPIKE-1</div>
<div class="head"><span class="h1">Name</span><span class="h2">Phone</span><span class="h3">Persons</span></div>
{''.join(rows)}
</div></body></html>"""

    # printed page for c_printed_photo
    rows_html = "\n".join(
        f'<tr><td>{n}</td><td class="ph">{p}</td><td class="pp">{c}</td></tr>'
        for n, p, c in sample["rows"]
    )
    return f"""<!doctype html><html><head><meta charset="utf-8"><style>
html,body {{ margin:0; padding:0; background:#ffffff; }}
body {{ width:1100px; height:1420px; font-family:"Arial",sans-serif; color:#111; }}
.wrap {{ padding:64px 64px; }}
h1 {{ font-size:44px; margin:0 0 4px 0; font-weight:700; }}
.sub {{ font-size:22px; color:#666; margin-bottom:34px; }}
table {{ border-collapse:collapse; width:100%; font-size:38px; }}
th {{ text-align:left; font-size:36px; font-weight:700; border-bottom:3px solid #111; padding:0 10px 10px 0; }}
td {{ padding:15px 10px 15px 0; }}
td.ph {{ white-space:nowrap; }}
</style></head><body><div class="wrap">
<h1>{sample['title']}</h1>
<div class="sub">Synthetic test data only - OCR-SPIKE-1 (card t_e231ee78)</div>
<table><thead><tr><th>{sample['header'][0]}</th><th>{sample['header'][1]}</th><th>{sample['header'][2]}</th></tr></thead>
<tbody>
{rows_html}
</tbody></table></div></body></html>"""


def whatsapp_html(sample):
    """Chat screenshot: 3 messages carrying the 12 guest rows, plus noise (timestamps, header)."""
    rows = sample["rows"]
    groups = [rows[0:4], rows[4:8], rows[8:12]]
    senders = ["Meera (You)", "Rakesh", "Meera (You)"]
    times = ["10:42", "10:44", "10:47"]
    bubbles = []
    for gi, grp in enumerate(groups):
        lines = []
        for i, (name, phone, persons) in enumerate(grp):
            idx = gi * 4 + i + 1
            lines.append(f'{idx}. {name} — {phone} ({persons})')
        content = "<br>".join(lines)
        bubbles.append(f"""<div class="msg"><div class="sender">{senders[gi]}</div>
<div class="bubble"><div class="text">{content}</div><div class="time">{times[gi]}</div></div></div>""")
    return f"""<!doctype html><html><head><meta charset="utf-8"><style>
html,body {{ margin:0; padding:0; background:#e5ddd5; }}
body {{ width:760px; height:1400px; overflow:hidden; font-family:"Segoe UI","Arial",sans-serif; }}
.top {{ background:#075e54; color:#fff; padding:22px 24px; font-size:28px; font-weight:600; }}
.top small {{ display:block; font-size:18px; font-weight:400; opacity:.85; margin-top:4px; }}
.chat {{ padding:22px 18px; }}
.msg {{ margin-bottom:26px; }}
.sender {{ font-size:20px; color:#075e54; font-weight:600; margin:0 0 6px 10px; }}
.bubble {{ background:#ffffff; border-radius:14px; padding:16px 18px 10px 18px; width:660px; box-shadow:0 1px 1px rgba(0,0,0,.12); position:relative; }}
.msg:nth-child(2) .bubble {{ background:#dcf8c6; }}
.text {{ font-size:26px; line-height:1.62; color:#111; }}
.time {{ text-align:right; font-size:15px; color:#777; margin-top:6px; }}
</style></head><body>
<div class="top">Sharma Family Wedding<small>32 participants</small></div>
<div class="chat">{''.join(bubbles)}</div>
</body></html>"""


def main():
    os.makedirs(SAMPLES, exist_ok=True)
    os.makedirs(HTML_DIR, exist_ok=True)
    data = json.load(open(os.path.join(HERE, "samples-data.json"), encoding="utf-8"))
    for s in data["samples"]:
        gt_path = write_gt(s)
        key = s["key"]
        if key == "a_typed_pdf":
            make_typed_pdf(s)
        elif key == "b_scanned_pdf":
            make_scanned_pdf_image(s)
        elif key == "c_printed_photo":
            open(os.path.join(HTML_DIR, key + ".html"), "w", encoding="utf-8").write(html_page(s))
        elif key == "d_whatsapp":
            open(os.path.join(HTML_DIR, key + ".html"), "w", encoding="utf-8").write(whatsapp_html(s))
        elif key == "e_hinglish_devanagari":
            open(os.path.join(HTML_DIR, key + ".html"), "w", encoding="utf-8").write(html_page(s))
        elif key == "f_handwritten":
            open(os.path.join(HTML_DIR, key + ".html"), "w", encoding="utf-8").write(html_page(s))
        print("wrote", gt_path)


if __name__ == "__main__":
    main()
