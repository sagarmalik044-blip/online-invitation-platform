### Table 1 — field-level accuracy per engine × sample (required fields: name, phone; persons where present)

| Engine | Sample | Names correct/total | Phones correct/total | Persons correct/total | Wrong values N/P/Per | Missed N/P/Per | Core acc. % (name+phone) | Wall s | CPU s |
|---|---|---|---|---|---|---|---|---|---|
| pdfjs text layer (no OCR) | a typed PDF | 12/12 | 12/12 | 12/12 | 0/0/0 | 0/0/0 | 100.0 | — | — |
| tesseract | a typed PDF (text layer) | 12/12 (100.0%) | 12/12 (100.0%) | 12/12 | 0/0/0 | 0/0/0 | **100.0** | — |
| tesseract | b scanned PDF | 12/12 (100.0%) | 12/12 (100.0%) | 12/12 | 0/0/0 | 0/0/0 | **100.0** | 2.31 | 1.09 |
| tesseract | c printed photo | 12/12 (100.0%) | 12/12 (100.0%) | 12/12 | 0/0/0 | 0/0/0 | **100.0** | 2.42 | 1.19 |
| tesseract | d WhatsApp screenshot | 11/12 (91.7%) | 12/12 (100.0%) | 12/12 | 1/0/0 | 0/0/0 | **95.8** | 2.32 | 1.63 |
| tesseract | e Hinglish/Devanagari | 12/12 (100.0%) | 12/12 (100.0%) | 12/12 | 0/0/0 | 0/0/0 | **100.0** | 4.01 | 1.80 |
| tesseract | f handwritten | 4/12 (33.3%) | 0/12 (0.0%) | 0/12 | 6/10/0 | 2/2/12 | **16.7** | 3.35 | 1.58 |
| **tesseract** | **OCR path b–f (incl. handwritten)** | **51/60 (85.0%)** | **48/60 (80.0%)** | **48/60** | 7/10/0 | 2/2/12 | **82.5%** | **14.42** | **7.28** |
| easyocr | a typed PDF (text layer) | 12/12 (100.0%) | 12/12 (100.0%) | 12/12 | 0/0/0 | 0/0/0 | **100.0** | — |
| easyocr | b scanned PDF | 12/12 (100.0%) | 12/12 (100.0%) | 12/12 | 0/0/0 | 0/0/0 | **100.0** | 13.46 | 62.70 |
| easyocr | c printed photo | 12/12 (100.0%) | 12/12 (100.0%) | 11/12 | 0/0/0 | 0/0/1 | **100.0** | 19.68 | 99.27 |
| easyocr | d WhatsApp screenshot | 12/12 (100.0%) | 12/12 (100.0%) | 12/12 | 0/0/0 | 0/0/0 | **100.0** | 14.01 | 64.22 |
| easyocr | e Hinglish/Devanagari | 11/12 (91.7%) | 12/12 (100.0%) | 5/12 | 1/0/0 | 0/0/7 | **95.8** | 28.85 | 152.31 |
| easyocr | f handwritten | 0/12 (0.0%) | 0/12 (0.0%) | 0/12 | 0/0/0 | 12/12/12 | **0.0** | 19.29 | 100.84 |
| **easyocr** | **OCR path b–f (incl. handwritten)** | **47/60 (78.3%)** | **48/60 (80.0%)** | **40/60** | 1/0/0 | 12/12/20 | **79.2%** | **95.3** | **479.34** |
| paddleocr | a typed PDF (text layer) | 12/12 (100.0%) | 12/12 (100.0%) | 12/12 | 0/0/0 | 0/0/0 | **100.0** | — |
| paddleocr | b scanned PDF | 12/12 (100.0%) | 12/12 (100.0%) | 12/12 | 0/0/0 | 0/0/0 | **100.0** | 135.51 | 516.83 |
| paddleocr | c printed photo | 12/12 (100.0%) | 12/12 (100.0%) | 12/12 | 0/0/0 | 0/0/0 | **100.0** | 217.77 | 729.69 |
| paddleocr | d WhatsApp screenshot | 11/12 (91.7%) | 12/12 (100.0%) | 12/12 | 1/0/0 | 0/0/0 | **95.8** | 142.50 | 484.05 |
| paddleocr | e Hinglish/Devanagari | 10/12 (83.3%) | 12/12 (100.0%) | 12/12 | 2/0/0 | 0/0/0 | **91.7** | 785.20 | 2602.78 |
| paddleocr | f handwritten | 8/12 (66.7%) | 12/12 (100.0%) | 12/12 | 4/0/0 | 0/0/0 | **83.3** | 188.69 | 754.70 |
| **paddleocr** | **OCR path b–f (incl. handwritten)** | **53/60 (88.3%)** | **60/60 (100.0%)** | **60/60** | 7/0/0 | 0/0/0 | **94.2%** | **1469.66** | **5088.05** |

### Table 2 — gate view: pipeline overall including the text-layer path for sample (a)

| Engine | a–f all 6 samples (core name+phone) | Name acc. | Phone acc. | a–e (handwritten excluded) core | Name acc. (a–e) | Phone acc. (a–e) | Clears 98 % on a–e? |
|---|---|---|---|---|---|---|---|
| tesseract | 123/144 (85.42%) | 87.50% | 83.33% | 119/120 (**99.17%**) | 98.33% | 100.00% | **yes** |
| easyocr | 119/144 (82.64%) | 81.94% | 83.33% | 119/120 (**99.17%**) | 98.33% | 100.00% | **yes** |
| paddleocr | 137/144 (95.14%) | 90.28% | 100.00% | 117/120 (**97.50%**) | 95.00% | 100.00% | **no** |

Text-layer baseline on (a): names 12/12, phones 12/12, persons 12/12, core 100.0%. Side check — the same PDF through Tesseract OCR instead of the text layer: name 11/12, phone 12/12, persons 12/12, core 95.83 % (1 wrong name: "Ananya Iyer" read as "Ananya lyer"); the text layer is both exact and faster.
