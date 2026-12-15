# Downloads manifest — OCR-SPIKE-1 (card `t_e231ee78`)

One row per downloaded artifact, under the project rule used for the prototype's assets and the
other spikes (`prototype/web/ASSET-MANIFEST.md`, `tests/spikes/*/DOWNLOADS.md`): **trusted source,
licence read, version pinned, Windows Defender scan, SHA-256 recorded**. This is the spike's own
manifest; nothing in it is a product dependency and `tooling/DOWNLOADS.md` was not touched.

Everything here is a throwaway spike tool under `tests/spikes/ocr/` (runtimes/models are git-ignored via
`tests/spikes/ocr/.gitignore`). **No account, key, payment, or real personal data was used.** Downloads
were made on 2026-12-15 from the sources below over HTTPS.

## 1. OCR engines and their models

| # | Artifact | Version | Source | Licence (read from the download) | Size | SHA-256 | Defender scan | Local path |
|---|---|---|---|---|---|---|---|---|
| 1 | Tesseract OCR for Windows (UB Mannheim build), installer `tesseract-ocr-w64-setup-5.4.0.20240606.exe` | 5.4.0.20240606 (`tesseract v5.4.0.20240606`, leptonica 1.84.1) | `https://github.com/UB-Mannheim/tesseract/releases/download/v5.4.0.20240606/tesseract-ocr-w64-setup-5.4.0.20240606.exe` | **Apache-2.0** — `LICENSE` fetched from the `5.4.0` tag (`evidence/licences/tesseract-5.4.0-LICENSE.txt`, 202 lines, Apache License 2.0 text) | 50,175,248 B (installer); installed tree **237.88 MB** | `c885fff6998e0608ba4bb8ab51436e1c6775c2bafc2559a19b423e18678b60c9` | `MpCmdRun.exe -Scan -ScanType 3 -File <installer> -DisableRemediation` → "found no threats", exit 0 | installed at `C:\Program Files\Tesseract-OCR` (installer ignored the `/D=` target and used its default; `tesseract.exe` 1,585,024 B) |
| 2 | `tessdata_best` language pack — `eng.traineddata` | tessdata_best `main` @ 2026-12-15 | `https://raw.githubusercontent.com/tesseract-ocr/tessdata_best/main/eng.traineddata` | **Apache-2.0** — `tessdata_best/README.md`: "All data in the repository are licensed under the Apache-2.0 License" (`evidence/licences/tessdata_best-README.md`) | 15,400,601 B | `8280aed0782fe27257a68ea10fe7ef324ca0f8d85bd2fd145d1c2b560bcb66ba` | `MpCmdRun -ScanType 3 -File tools\tessdata_best -DisableRemediation` → "found no threats", exit 0 | `tests/spikes/ocr/tools/tessdata_best/eng.traineddata` |
| 3 | `tessdata_best` — `hin.traineddata` | same | `.../hin.traineddata` | Apache-2.0 (same README) | 11,895,564 B | `bd2e65a2184af08a167b0be2439e91fa5edbc4394399ca2f692b843ae26e78d6` | same directory scan → no threats | `.../tessdata_best/hin.traineddata` |
| 4 | `tessdata_best` — `mar.traineddata` | same | `.../mar.traineddata` | Apache-2.0 | 13,437,670 B | `799405456528ffd688bc8173ea9179c0646120436ac35099dccb175c4c70f652` | same | `.../tessdata_best/mar.traineddata` |
| 5 | `tessdata_best` — `guj.traineddata` | same | `.../guj.traineddata` | Apache-2.0 | 8,515,761 B | `8cbb1d139b63434b9e1154a3b51930a74ec1c9a6251b95d86d74d7f1cd706ed6` | same | `.../tessdata_best/guj.traineddata` |
| 6 | `tessdata_best` — `ben.traineddata` | same | `.../ben.traineddata` | Apache-2.0 | 11,045,427 B | `1cd0129288d1f74f6661c35e638e487bd146a66bb732ecd9e011e48dcb0df623` | same | `.../tessdata_best/ben.traineddata` |
| 7 | `tessdata_best` — `tam.traineddata` | same | `.../tam.traineddata` | Apache-2.0 | 6,023,201 B | `4b9ce85987f629dd31eaf87443a1646452a43cdf91fcf05e017382ad595dcb9e` | same | `.../tessdata_best/tam.traineddata` |
| 8 | `tessdata_best` — `tel.traineddata` | same | `.../tel.traineddata` | Apache-2.0 | 9,098,795 B | `81b0a1cfaf8bbf0f87da72b8c348264c6f24130766f5c4ade733fc20c05aaccc` | same | `.../tessdata_best/tel.traineddata` |
| 9 | `configs/tsv` (Tesseract TSV output config, copied from the installed tree because `--tessdata-dir` replaces the config search path) | 5.4.0 build | `C:\Program Files\Tesseract-OCR\tessdata\configs\tsv` (one line: `tessedit_create_tsv 1`) | Apache-2.0 (part of #1) | 23 B | `59d079bb75d8b3d7c839a3564580cb559e362c93a9d70f234e421c0c3e767e04` | covered by the install | `.../tessdata_best/configs/tsv` |
| 10 | **EasyOCR** Python package | 1.7.2 | `https://pypi.org/project/easyocr/1.7.2/` (`pip install easyocr==1.7.2`) | **Apache-2.0** — `easyocr-1.7.2.dist-info/LICENSE` (`evidence/licences/easyocr-1.7.2-LICENSE.txt`, Apache 2.0 text); PyPI metadata `License: Apache License 2.0` | wheel 2,870,178 B; installed venv **1,012.19 MB** (torch 2.15.0, torchvision 0.29.2 + 22 other packages, exact list in `evidence/pip-freeze-easyocr.txt`) | wheel sha256 `5be12f9b0e595d44…` (PyPI JSON); full pinned freeze in evidence | pip installed from PyPI; real-time Defender protection on (`Get-MpComputerStatus`: RealTimeProtectionEnabled=True) | `tests/spikes/ocr/engines/venv-easyocr/` |
| 11 | EasyOCR detection weights `craft_mlt_25k.pth` | EasyOCR release `pre-v1.1.6` | `https://github.com/JaidedAI/EasyOCR/releases/download/pre-v1.1.6/craft_mlt_25k.zip` (URL declared in installed `easyocr/config.py`) | **Apache-2.0** as part of the EasyOCR project; the weights ship from the project's own GitHub releases and carry **no separate licence file** — this is recorded as a gap to re-check before production use | 83,152,330 B | `4a5efbfb48b4081100544e75e1e2b57f8de3d84f213004b14b85fd4b3748db17` | `MpCmdRun -ScanType 3 -File tools\easyocr-models -DisableRemediation` → "found no threats", exit 0 | `tests/spikes/ocr/tools/easyocr-models/craft_mlt_25k.pth` |
| 12 | EasyOCR recognition weights `english_g2.pth` | EasyOCR release `v1.3` | `https://github.com/JaidedAI/EasyOCR/releases/download/v1.3/english_g2.zip` (from `easyocr/config.py`) | same as #11 | 15,143,997 B | `e2272681d9d67a04e2dff396b6e95077bc19001f8f6d3593c307b9852e1c29e8` | same | `.../easyocr-models/english_g2.pth` |
| 13 | EasyOCR Devanagari recognition weights `devanagari.pth` | EasyOCR release `pre-v1.1.6` | `https://github.com/JaidedAI/EasyOCR/releases/download/pre-v1.1.6/devanagari.zip` (from `easyocr/config.py`) | same as #11 | 215,406,870 B | `1a8d0abb2032c0ec9d06639bc078b7686c10cf3b8193fe42a6382bc6846ae4a3` | same | `.../easyocr-models/devanagari.pth` |
| 14 | **PaddleOCR** + **PaddlePaddle** + **PaddleX** Python packages | paddleocr 3.8.0, paddlepaddle 3.3.1, paddlex 3.8.0 | `https://pypi.org/project/paddleocr/3.8.0/`, `https://pypi.org/project/paddlepaddle/3.3.1/` (`pip install paddlepaddle==3.3.1 paddleocr==3.8.0`) | **Apache-2.0** — `paddleocr-3.8.0.dist-info/LICENSE` + METADATA `License: Apache License 2.0` (`evidence/licences/paddleocr-3.8.0-LICENSE.txt`); paddlex 3.8.0 METADATA `License: Apache-2.0`; paddlepaddle METADATA `Apache Software License` | wheels: paddleocr 147,595 B, paddlepaddle cp312-win_amd64 104,794,793 B; installed venv **851.53 MB** (72 packages, exact list `evidence/pip-freeze-paddleocr.txt`) | wheel sha256s from PyPI JSON (paddlepaddle `324b5122cf3887df…`, paddleocr `50d4411047876b10…`); full freeze in evidence | pip from PyPI, Defender real-time protection on | `tests/spikes/ocr/engines/venv-paddleocr/` |
| 15 | PaddleOCR model `PP-OCRv6_medium_det` (en) | as fetched by paddlex 3.8.0 from HuggingFace (`PaddlePaddle/PP-OCRv6_medium_det`) | model card `README.md` in the download dir | **Apache-2.0** — model card frontmatter `license: apache-2.0` | 61,960,476 B (`inference.pdiparams`); dir ~62 MB | `85218d2e3d98f5a21c58b4220627be923a97aee5db3cc71f39536ab31ac53960` (`inference.pdiparams`) | `MpCmdRun -ScanType 3 -File tools\paddle-models -DisableRemediation` → "found no threats", exit 0 | `tests/spikes/ocr/tools/paddle-models/official_models/PP-OCRv6_medium_det/` |
| 16 | PaddleOCR model `PP-OCRv6_medium_rec` (en) | as fetched by paddlex 3.8.0 (`PaddlePaddle/PP-OCRv6_medium_rec`) | model card frontmatter | **Apache-2.0** (`license: apache-2.0`) | 76,465,087 B (`inference.pdiparams`) | `1b01c79a914587933f615569e75de54f2e638ebb5d3f3b3c1b38c24ede8c7319` | same | `.../official_models/PP-OCRv6_medium_rec/` |
| 17 | PaddleOCR model `PP-OCRv5_server_det` (used for `lang=hi`) | as fetched by paddlex 3.8.0 (`PaddlePaddle/PP-OCRv5_server_det`) | model card frontmatter | **Apache-2.0** (`license: apache-2.0`) | 87,932,887 B (`inference.pdiparams`) | `183146fe9d9910352f68482f623bcbbb9fa7b9e8fa1463b9ad288cef00524d2d` | same | `.../official_models/PP-OCRv5_server_det/` |
| 18 | PaddleOCR model `devanagari_PP-OCRv5_mobile_rec` (used for `lang=hi`) | as fetched by paddlex 3.8.0 (`PaddlePaddle/devanagari_PP-OCRv5_mobile_rec`) | model card frontmatter | **Apache-2.0** (`license: apache-2.0`) | 7,836,203 B (`inference.pdiparams`) | `719be7d20bfe9530e2deae324c999e9911087496bce5e70846767c448d023a01` | same | `.../official_models/devanagari_PP-OCRv5_mobile_rec/` |

PaddleOCR model dir total **224.69 MB** (4 models, 56 files); EasyOCR model dir **299.17 MB** (3 files);
`tessdata_best` **71.92 MB** (7 packs + tsv config).

## 2. Pipeline / sample-generation libraries (spike-local, nothing in the product lockfile)

| # | Package | Version | Source | Licence (read from the installed package) | Integrity | Size | Purpose |
|---|---|---|---|---|---|---|---|
| 19 | `pdfjs-dist` | 6.5.438 | `https://registry.npmjs.org/pdfjs-dist` (spike `package.json`; `pnpm install --ignore-workspace`) | **Apache-2.0** (`node_modules/pdfjs-dist/LICENSE`, `package.json` license) | lock sha512 `vg8Pw1x+AFKy4AMDvhuWl5cOYV8d698UoEANoFFhc79hqXDnZQqnOXoxw3HG907WHOg1JYOvLhP756boddFxpA==` | in spike `node_modules` (252.10 MB incl. playwright) | PDF text-layer extraction (pipeline step 1) |
| 20 | `libphonenumber-js` | 1.13.18 | `https://registry.npmjs.org/libphonenumber-js` | **MIT** (`package.json` license) | lock sha512 `2Llz3WJHYERXg0S23G9oSK2FX2eVDwjJlNiCaujI7CPedP44tFfChBv6f63hzuHQJnkIXoMOxQZ0M+XmEKjc3Q==` | — | Indian phone normalisation to E.164 (`IN`, ADR-011 §2) |
| 21 | `playwright` (dev only) | 1.65.2 | `https://registry.npmjs.org/playwright` | **Apache-2.0** (`package.json` license) | locked | — | Render the synthetic HTML samples (c, d, e, f) to PNG with the already-cached Chromium rev 1248; no browser download |
| 22 | `reportlab`, `pillow`, `numpy`, `psutil` (measurement venv `venv-tools`) | 4.4.4, 12.1.1, 2.4.2, 7.2.2 | PyPI (`pip install`) | reportlab BSD; pillow **MIT-CMU**; numpy BSD-3-Clause AND 0BSD AND MIT AND Zlib AND CC0-1.0; psutil BSD-3-Clause | pinned in `evidence/pip-freeze-tools.txt` | venv-tools **88.64 MB** | synthetic PDF/image generation and child-CPU timing only |

Spike lockfile `tests/spikes/ocr/pnpm-lock.yaml` SHA-256 `cf4ecf6c257d385f738b809070d962ce4c27e73c32546a901b88c1335372dcd3`;
`package.json` SHA-256 `974d3d7c1ff0115a58c286c8c390d361acfd7ce39ee2c14998bff3c3045244f4`.

## 3. Evidence files for this manifest

- `evidence/downloads-sha256.txt` — `sha256sum` of the Tesseract installer, 7 tessdata packs, tsv config.
- `evidence/model-sha256.txt` — `sha256sum` of the 3 EasyOCR `.pth` and 4 PaddleOCR `inference.pdiparams`.
- `evidence/pip-freeze-{easyocr,paddleocr,tools}.txt` — exact transitive pins installed.
- `evidence/licences/` — copied/fetched licence texts.
- `evidence/sizes.txt` — `tests/spikes/ocr/tools/collect_sizes.py` output (install sizes above).
- `evidence/langs-easyocr.txt`, `evidence/langs-paddle.txt` — language coverage probes.

Defender notes: `MpCmdRun -ScanType 3` without `-DisableRemediation` failed on this machine with
`hr = 0x80508023` ("MpScan() counter error") on the first try; every scan recorded above was run with
`-DisableRemediation` and printed "found no threats", exit 0. `Get-MpComputerStatus` showed
`RealTimeProtectionEnabled: True`, `AntivirusEnabled: True` (signature 1.467.5.0). Transitive pip/npm
dependencies were not individually Defender-scanned; they were installed from PyPI/npm over HTTPS into
spike-local venvs with pinned versions. This is a licence/origin/hash record, not a vulnerability sign-off
(`pip audit` / `pnpm audit` were not run for this spike).
