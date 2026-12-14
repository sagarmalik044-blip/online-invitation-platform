# ART-1B — reference artwork for `prototype/love/public/art/`

**What this is.** The reference site's own artwork, downloaded on the owner's written decision **OD-29**
(`docs/orchestration/OWNER_DECISIONS.md`, 2026-12-13, *"Option B start kro"*) for the **local prototype only**.
Every reference row below is **third-party · owner-authorised (OD-29) · not licence-clean**; the exception is
`logo.svg` (row 50), InvitationHub's own mark.

**Brand inside pixels — cleaned by LOVE-6 (LAUD-01).** OD-29 excludes the reference's logo/wordmark and URL.
Two downloaded images carried them: `tdy-wa-link-beatriz.webp` (the `https://2.loveinvite.in/` link row and the
LoveInvite logo at the bottom, y ≥ 848) and `stainedglass-strip-780w.jpg` (the closing page whose footer reads
"Made with love by Love Royal Invites"). The originals stay untouched; the build references two clean crops
instead — `tdy-wa-link-clean.webp` (row 51) and `stainedglass-strip-clean.jpg` (row 52) — and the brand-bearing
originals (`tdy-wa-link-beatriz.webp`, `stainedglass-strip-780w.jpg`, `stainedglass-strip-390w.jpg`,
`loveinvite-stainedglass-strip-2k-v3.jpg`) are not referenced by any component or stylesheet. Regenerate the
crops with `python scripts/clean-art.py`.

**Gate OD-29 puts on this set:** these files may sit on the owner's own machine for approval. Before any public
launch, paid use or third-party viewing they must be replaced by our own artwork (**ART-2**) or a licence must be
obtained. Deployment cards (P5-14/P5-15/P5-16) must not promote an edge with this art on it until that replacement
is recorded. **Not covered by OD-29:** the reference's logo/wordmark, its copy or its code — none of those is here.

## Summary

| group | files | bytes | dimensions |
|---|---:|---:|---|
| template covers (`52 slide images/`) | 17 | 1,911,890 | 12 × 471×1022; 4 × 471×1024 (`37 38 39 40`); 1 × 459×1024 (`36`) |
| `covers/01..17.jpg` — byte-identical copies of those 17 covers (clean `/art/covers/` URLs) | 17 | 1,911,890 | same as the covers above |
| die-cut stickers | 6 | 517,378 | 402–480 px on the long side, transparent webp |
| phone / demo images | 6 | 1,348,334 | 1080×2166, 1024×1024, 660×132, 390×844, 2860×1689, 1800×1100 |
| textured strip (original) | 1 | 3,350,072 | 1170×26148 |
| strip derivatives (ART-1B, originals) | 2 | 1,719,042 | 780×17432 and 390×8716 |
| **downloaded total (unique reference files)** | **30** | **7,127,674** | |
| `logo.svg` — InvitationHub's own mark (ours) | 1 | 574 | 512×512 SVG (vector) |
| clean derivatives added by LOVE-6 (LAUD-01) | 2 | 1,122,239 | 1024×848 webp, 780×12900 jpeg |
| **present under `public/art/` (all 52 files, excluding `MANIFEST.md`)** | **52** | **11,881,419** | |

The 17 covers are exactly the `src` list of `html-templates.html` (the section's infinite track repeats each card twice;
the 34 `<img>` tags carry 17 unique `src` values). The live home page (`home_live.html`, fetched 2026-12-13) lists the
same 17. Sizes were measured with Pillow on the downloaded bytes and match `tokens.json` (471×1022 / 471×1024 /
459×1024). `src` (the displayed image) was taken, not the `data-highres` long-press variant — see “Not downloaded”.

## Provenance — which evidence file names each value

| group | named in |
|---|---|
| 17 covers | `html-templates.html` (34 `<img>` tags, 17 unique `src`, lines 26–234 and the repeated track 247–455); same 17 in `home_live.html` |
| 6 stickers | `home_live.html` lines 1048–1098 (`img src`, one per sticker) |
| `lace-hero-poster.webp` | `home_live.html` line 836 (preload), 1114 (hero background), 1118 (video poster) |
| `tdy-wa-reply-1Rcr_MbK.webp` | `html-inside.html` line 48; `home_live.html` line 838 (preload), 2143 |
| `tdy-wa-link-beatriz.webp` | `home_live.html` line 837 (preload); `html-how_it_works.html` line 1 |
| `tdy-draft-cover-DNth6W1k.webp`, `tdy-covers-sprite-CqUmcq6m.webp` | `html-how_it_works.html` line 1; `home_live.html` line 2326 (sprite) |
| `tdy-tx-wine-QuxhhHmO.webp` | `html-atelier.html` line 2; `home_live.html` line 2528 |
| `loveinvite-stainedglass-strip-2k-v3.jpg` | `html-inside.html` line 30 (declared 1170×26148); `home_live.html` line 2117 |
| **logo (not downloaded)** | `html-header.html` line 6 (`./logo.png`, 40×40 display) — excluded by OD-29 |

## Files

Rows 1–32: source `https://loveinvite.in/assets/...` over HTTPS, HTTP 200, downloaded one at a time with curl 8.23.0;
Defender = Windows Defender `MpCmdRun.exe -Scan -ScanType 3 -File <path>` on the final bytes, 2026-12-13 (UTC); all 32
exit 0, “no threats”. Rows 33–49 are byte-identical copies of the `52 slide images/` rows (same sha256, same scanned
bytes). Row 50 (`logo.svg`) is our own mark, scanned 2026-12-14, no threats. Rows 51–52 are crops derived locally from
rows 25 and 31 by `scripts/clean-art.py`, scanned 2026-12-14, no threats. sha256 is of the file as it sits in `public/art/`.

| # | file (relative to `public/art/`) | source URL / derivation | bytes | pixels | format | sha256 | Defender | date | rights |
|---:|---|---|---:|---|---|---|---|---|---|
| 1 | `52 slide images/41 Lucas Sophia Chateau Keyhole.jpg` | https://loveinvite.in/assets/52%20slide%20images/41%20Lucas%20Sophia%20Chateau%20Keyhole.jpg?v=20261129_v2 | 48,248 | 471×1022 | JPEG | `989af985b72d849454267916a494ff3ce20de5fb5b077cdbc8909e6e8f310401` | clean — no threats | 2026-12-13 | third-party · owner-authorised (OD-29) · not licence-clean |
| 2 | `52 slide images/42 Manpreet Jaspreet Anand Karaj.jpg` | https://loveinvite.in/assets/52%20slide%20images/42%20Manpreet%20Jaspreet%20Anand%20Karaj.jpg?v=20261129_v2 | 131,954 | 471×1022 | JPEG | `bfd2dad81875be0abdfac3ffe228ae9bc9fe3688a804c39ba6dad8bb62726931` | clean — no threats | 2026-12-13 | third-party · owner-authorised (OD-29) · not licence-clean |
| 3 | `52 slide images/43 Shivam Tanya Shubh Patrika.jpg` | https://loveinvite.in/assets/52%20slide%20images/43%20Shivam%20Tanya%20Shubh%20Patrika.jpg?v=20261129_v2 | 40,670 | 471×1022 | JPEG | `8f4e10b04ac1dad9a4db4cacd186fed84e550749a479c3e614d4892acd3cb199` | clean — no threats | 2026-12-13 | third-party · owner-authorised (OD-29) · not licence-clean |
| 4 | `52 slide images/44 Farhan Haniya Noor e Nikah.jpg` | https://loveinvite.in/assets/52%20slide%20images/44%20Farhan%20Haniya%20Noor%20e%20Nikah.jpg?v=20261129_v2 | 40,287 | 471×1022 | JPEG | `d05fb8adaa2032588e1b1c8ddc840c103ff34edea2f8fa6f0b803b77c8f85da3` | clean — no threats | 2026-12-13 | third-party · owner-authorised (OD-29) · not licence-clean |
| 5 | `52 slide images/45 Gaurav Harshita Jaipur Butterfly.jpg` | https://loveinvite.in/assets/52%20slide%20images/45%20Gaurav%20Harshita%20Jaipur%20Butterfly.jpg?v=20261129_v2 | 123,918 | 471×1022 | JPEG | `59a8170ad666250ba765a16da2245c479b865099160412ded5015215ab4ac81e` | clean — no threats | 2026-12-13 | third-party · owner-authorised (OD-29) · not licence-clean |
| 6 | `52 slide images/46 Ishaan Ananya Udaipur Velvet.jpg` | https://loveinvite.in/assets/52%20slide%20images/46%20Ishaan%20Ananya%20Udaipur%20Velvet.jpg?v=20261129_v2 | 41,252 | 471×1022 | JPEG | `3019fd5a002dbb099735e13fdf57436fe9bfc1302e21353f0f2a6f05cfe631a7` | clean — no threats | 2026-12-13 | third-party · owner-authorised (OD-29) · not licence-clean |
| 7 | `52 slide images/47 Karan Kajol Golden Leaf Seal.jpg` | https://loveinvite.in/assets/52%20slide%20images/47%20Karan%20Kajol%20Golden%20Leaf%20Seal.jpg?v=20261129_v2 | 72,362 | 471×1022 | JPEG | `1eda340773e20732a9e59cba98a109b8a9600b5e6147e93061e6f36fd506e7c9` | clean — no threats | 2026-12-13 | third-party · owner-authorised (OD-29) · not licence-clean |
| 8 | `52 slide images/48 Rita Nitin Leela Gates.jpg` | https://loveinvite.in/assets/52%20slide%20images/48%20Rita%20Nitin%20Leela%20Gates.jpg?v=20261129_v2 | 160,159 | 471×1022 | JPEG | `51b47ea4ac4f370138ddad9f80f6b9da894956a4bf5ac6e6758541ffa863f8e1` | clean — no threats | 2026-12-13 | third-party · owner-authorised (OD-29) · not licence-clean |
| 9 | `52 slide images/49 Sanaya Soham Ganesh Palace.jpg` | https://loveinvite.in/assets/52%20slide%20images/49%20Sanaya%20Soham%20Ganesh%20Palace.jpg?v=20261129_v2 | 151,855 | 471×1022 | JPEG | `63df70239653626208054f06f6c824cc102d13d4949f604e6008b740c3db3053` | clean — no threats | 2026-12-13 | third-party · owner-authorised (OD-29) · not licence-clean |
| 10 | `52 slide images/50 Ethan Lily Starry Serenade.jpg` | https://loveinvite.in/assets/52%20slide%20images/50%20Ethan%20Lily%20Starry%20Serenade.jpg?v=20261129_v2 | 46,813 | 471×1022 | JPEG | `6ef783436e42f78d7276fc32175a1cb9459bd435c1821d55f91d9e8dbb2cc054` | clean — no threats | 2026-12-13 | third-party · owner-authorised (OD-29) · not licence-clean |
| 11 | `52 slide images/51 Rohan Stuti Blush Peony.jpg` | https://loveinvite.in/assets/52%20slide%20images/51%20Rohan%20Stuti%20Blush%20Peony.jpg?v=20261129_v2 | 99,736 | 471×1022 | JPEG | `43352957300c56596b2b93863e0b1378509105adbbe7ca9eca4cd17fe18fb0d0` | clean — no threats | 2026-12-13 | third-party · owner-authorised (OD-29) · not licence-clean |
| 12 | `52 slide images/52 Ananya Aarav Moonlit Udaivilas.jpg` | https://loveinvite.in/assets/52%20slide%20images/52%20Ananya%20Aarav%20Moonlit%20Udaivilas.jpg?v=20261129_v2 | 226,799 | 471×1022 | JPEG | `a6bc3183067dbedc0668445e6f450a360a9e64a7833f3a65855003e0c74d6e9a` | clean — no threats | 2026-12-13 | third-party · owner-authorised (OD-29) · not licence-clean |
| 13 | `52 slide images/37 White Envelope Rose.jpg` | https://loveinvite.in/assets/52%20slide%20images/37%20White%20Envelope%20Rose.jpg?v=20261112_v5 | 86,150 | 471×1024 | JPEG | `7063f7e3fe80f3a8ab0714ea3cbd4d04299eda9df600a448238cee2430ab9532` | clean — no threats | 2026-12-13 | third-party · owner-authorised (OD-29) · not licence-clean |
| 14 | `52 slide images/38 Vikram Anjali Lotus.jpg` | https://loveinvite.in/assets/52%20slide%20images/38%20Vikram%20Anjali%20Lotus.jpg?v=20261112_v5 | 161,210 | 471×1024 | JPEG | `165c1f6aa5403e0d89276012fe9c4aea6b857f967338e4cfeeb562a483404bfa` | clean — no threats | 2026-12-13 | third-party · owner-authorised (OD-29) · not licence-clean |
| 15 | `52 slide images/36 Akshar Priya Mandir.jpg` | https://loveinvite.in/assets/52%20slide%20images/36%20Akshar%20Priya%20Mandir.jpg?v=20261112_v5 | 155,619 | 459×1024 | JPEG | `da15c52fe7c749e5564586a174de494620396bd67b841d5104b4301e9d5e4e91` | clean — no threats | 2026-12-13 | third-party · owner-authorised (OD-29) · not licence-clean |
| 16 | `52 slide images/39 Shiv Parvati Temple.jpg` | https://loveinvite.in/assets/52%20slide%20images/39%20Shiv%20Parvati%20Temple.jpg?v=20261112_v5 | 153,764 | 471×1024 | JPEG | `5a4c8d3e3179fd2534a35e7804c96da998bcb662811de68311f6b1a8c7dc9a47` | clean — no threats | 2026-12-13 | third-party · owner-authorised (OD-29) · not licence-clean |
| 17 | `52 slide images/40 Royal Velvet Gate.jpg` | https://loveinvite.in/assets/52%20slide%20images/40%20Royal%20Velvet%20Gate.jpg?v=20261112_v5 | 171,094 | 471×1024 | JPEG | `393755947b842a46ebd397507f5ed298a8b2296add97d869afe9c10aa66cfd52` | clean — no threats | 2026-12-13 | third-party · owner-authorised (OD-29) · not licence-clean |
| 18 | `lri-sticker-swans.webp` | https://loveinvite.in/assets/lri-sticker-swans.webp | 72,412 | 480×256 | WEBP | `8686c231e132ea52e5251cb16a94da21b1d850a496f2469bdda1e1df85a20fe2` | clean — no threats | 2026-12-13 | third-party · owner-authorised (OD-29) · not licence-clean |
| 19 | `lri-sticker-locket.webp` | https://loveinvite.in/assets/lri-sticker-locket.webp | 66,126 | 402×480 | WEBP | `4fda2457729a49cd00d27a202c2f501bd7c0ad90e4e3507e863e8bba436367a9` | clean — no threats | 2026-12-13 | third-party · owner-authorised (OD-29) · not licence-clean |
| 20 | `lri-sticker-envelope.webp` | https://loveinvite.in/assets/lri-sticker-envelope.webp | 107,390 | 480×411 | WEBP | `e318cff039079c25fdd3d5750a3962c71edbe3b9f423f07c3dcd116e509c32e6` | clean — no threats | 2026-12-13 | third-party · owner-authorised (OD-29) · not licence-clean |
| 21 | `lri-sticker-rings.webp` | https://loveinvite.in/assets/lri-sticker-rings.webp | 106,854 | 480×438 | WEBP | `c2a1cd65e402a5391ebcb28baa8092c59ae77e84269be9e4f6c1c07eeadd3eae` | clean — no threats | 2026-12-13 | third-party · owner-authorised (OD-29) · not licence-clean |
| 22 | `lri-sticker-bouquet.webp` | https://loveinvite.in/assets/lri-sticker-bouquet.webp | 93,560 | 404×480 | WEBP | `6574f3e1922d94c0ee990efa88ec6cfad0e4fca59abc3c87a68106e7766eb8e2` | clean — no threats | 2026-12-13 | third-party · owner-authorised (OD-29) · not licence-clean |
| 23 | `lri-sticker-villa.webp` | https://loveinvite.in/assets/lri-sticker-villa.webp | 71,036 | 480×249 | WEBP | `258430b4f8ed071db65902068875fdadc99c63f29f25fb2955ac84329f9eab0e` | clean — no threats | 2026-12-13 | third-party · owner-authorised (OD-29) · not licence-clean |
| 24 | `lace-hero-poster.webp` | https://loveinvite.in/assets/lace-hero-poster.webp | 314,744 | 1080×2166 | WEBP | `c2725d467a5b472d9da549410bc66bb5c8db4648021934864cda85b6be7bbbae` | clean — no threats | 2026-12-13 | third-party · owner-authorised (OD-29) · not licence-clean |
| 25 | `tdy-wa-link-beatriz.webp` | https://loveinvite.in/assets/tdy-wa-link-beatriz.webp?v=2031_v3 | 257,048 | 1024×1024 | WEBP | `2e987d853cac3506ad105b610cd8c8363785cd1a6b199e49af87a660ec331501` | clean — no threats | 2026-12-13 | third-party · owner-authorised (OD-29) · not licence-clean |
| 26 | `tdy-wa-reply-1Rcr_MbK.webp` | https://loveinvite.in/assets/tdy-wa-reply-1Rcr_MbK.webp | 7,814 | 660×132 | WEBP | `cf06404b7f02a5ee4876aeed8b1e3ade20ab873528627253dd77fcf6d0f1209c` | clean — no threats | 2026-12-13 | third-party · owner-authorised (OD-29) · not licence-clean |
| 27 | `tdy-draft-cover-DNth6W1k.webp` | https://loveinvite.in/assets/tdy-draft-cover-DNth6W1k.webp | 57,164 | 390×844 | WEBP | `89817f9bd1f27beb9954e0dd0d50f40ce671dac11e67430425bf6ffba3603d28` | clean — no threats | 2026-12-13 | third-party · owner-authorised (OD-29) · not licence-clean |
| 28 | `tdy-tx-wine-QuxhhHmO.webp` | https://loveinvite.in/assets/tdy-tx-wine-QuxhhHmO.webp | 201,772 | 1800×1100 | WEBP | `ea4eb78ca7efe241c31b62bbd2fdc08bad8bbc02c39e5bccb10f1799efb90964` | clean — no threats | 2026-12-13 | third-party · owner-authorised (OD-29) · not licence-clean |
| 29 | `tdy-covers-sprite-CqUmcq6m.webp` | https://loveinvite.in/assets/tdy-covers-sprite-CqUmcq6m.webp | 509,792 | 2860×1689 | WEBP | `2b40a5312f06ea0c6c59100914be5fcd18a123406f221e85880d6d9e40099d53` | clean — no threats | 2026-12-13 | third-party · owner-authorised (OD-29) · not licence-clean |
| 30 | `loveinvite-stainedglass-strip-2k-v3.jpg` | https://loveinvite.in/assets/loveinvite-stainedglass-strip-2k-v3.jpg?v=2031_v3 | 3,350,072 | 1170×26148 | JPEG | `b802759793f40d08023e31d604430d78feedce5466d563005ad580fead3104fb` | clean — no threats | 2026-12-13 | third-party · owner-authorised (OD-29) · not licence-clean |
| 31 | `stainedglass-strip-780w.jpg` | derived from derived from `loveinvite-stainedglass-strip-2k-v3.jpg` — Lanczos resize to 780 px wide, JPEG q82, progressive (2× the 390 px phone viewport) | 1,280,817 | 780×17432 | JPEG | `6f706bc6a6ec681ad8dff908ca8d83ce65190401e8489f70cfda1637cc594db8` | clean — no threats | 2026-12-13 | third-party · owner-authorised (OD-29) · not licence-clean |
| 32 | `stainedglass-strip-390w.jpg` | derived from derived from `loveinvite-stainedglass-strip-2k-v3.jpg` — Lanczos resize to 390 px wide, JPEG q82, progressive (1× the 390 px phone viewport) | 438,225 | 390×8716 | JPEG | `d16a029c94bdc522f5eeb364ba51964bc7a3d20fab636402407f785c3a985fd4` | clean — no threats | 2026-12-13 | third-party · owner-authorised (OD-29) · not licence-clean |
| 33 | `covers/01.jpg` | copy of `52 slide images/41 Lucas Sophia Chateau Keyhole.jpg` (byte-identical, same sha256); copied for clean `/art/covers/` URLs | 48,248 | 471×1022 | JPEG | `989af985b72d849454267916a494ff3ce20de5fb5b077cdbc8909e6e8f310401` | clean — no threats (same bytes as its `52 slide images/` row) | 2026-12-13 | third-party · owner-authorised (OD-29) · not licence-clean |
| 34 | `covers/02.jpg` | copy of `52 slide images/42 Manpreet Jaspreet Anand Karaj.jpg` (byte-identical, same sha256); copied for clean `/art/covers/` URLs | 131,954 | 471×1022 | JPEG | `bfd2dad81875be0abdfac3ffe228ae9bc9fe3688a804c39ba6dad8bb62726931` | clean — no threats (same bytes as its `52 slide images/` row) | 2026-12-13 | third-party · owner-authorised (OD-29) · not licence-clean |
| 35 | `covers/03.jpg` | copy of `52 slide images/43 Shivam Tanya Shubh Patrika.jpg` (byte-identical, same sha256); copied for clean `/art/covers/` URLs | 40,670 | 471×1022 | JPEG | `8f4e10b04ac1dad9a4db4cacd186fed84e550749a479c3e614d4892acd3cb199` | clean — no threats (same bytes as its `52 slide images/` row) | 2026-12-13 | third-party · owner-authorised (OD-29) · not licence-clean |
| 36 | `covers/04.jpg` | copy of `52 slide images/44 Farhan Haniya Noor e Nikah.jpg` (byte-identical, same sha256); copied for clean `/art/covers/` URLs | 40,287 | 471×1022 | JPEG | `d05fb8adaa2032588e1b1c8ddc840c103ff34edea2f8fa6f0b803b77c8f85da3` | clean — no threats (same bytes as its `52 slide images/` row) | 2026-12-13 | third-party · owner-authorised (OD-29) · not licence-clean |
| 37 | `covers/05.jpg` | copy of `52 slide images/45 Gaurav Harshita Jaipur Butterfly.jpg` (byte-identical, same sha256); copied for clean `/art/covers/` URLs | 123,918 | 471×1022 | JPEG | `59a8170ad666250ba765a16da2245c479b865099160412ded5015215ab4ac81e` | clean — no threats (same bytes as its `52 slide images/` row) | 2026-12-13 | third-party · owner-authorised (OD-29) · not licence-clean |
| 38 | `covers/06.jpg` | copy of `52 slide images/46 Ishaan Ananya Udaipur Velvet.jpg` (byte-identical, same sha256); copied for clean `/art/covers/` URLs | 41,252 | 471×1022 | JPEG | `3019fd5a002dbb099735e13fdf57436fe9bfc1302e21353f0f2a6f05cfe631a7` | clean — no threats (same bytes as its `52 slide images/` row) | 2026-12-13 | third-party · owner-authorised (OD-29) · not licence-clean |
| 39 | `covers/07.jpg` | copy of `52 slide images/47 Karan Kajol Golden Leaf Seal.jpg` (byte-identical, same sha256); copied for clean `/art/covers/` URLs | 72,362 | 471×1022 | JPEG | `1eda340773e20732a9e59cba98a109b8a9600b5e6147e93061e6f36fd506e7c9` | clean — no threats (same bytes as its `52 slide images/` row) | 2026-12-13 | third-party · owner-authorised (OD-29) · not licence-clean |
| 40 | `covers/08.jpg` | copy of `52 slide images/48 Rita Nitin Leela Gates.jpg` (byte-identical, same sha256); copied for clean `/art/covers/` URLs | 160,159 | 471×1022 | JPEG | `51b47ea4ac4f370138ddad9f80f6b9da894956a4bf5ac6e6758541ffa863f8e1` | clean — no threats (same bytes as its `52 slide images/` row) | 2026-12-13 | third-party · owner-authorised (OD-29) · not licence-clean |
| 41 | `covers/09.jpg` | copy of `52 slide images/49 Sanaya Soham Ganesh Palace.jpg` (byte-identical, same sha256); copied for clean `/art/covers/` URLs | 151,855 | 471×1022 | JPEG | `63df70239653626208054f06f6c824cc102d13d4949f604e6008b740c3db3053` | clean — no threats (same bytes as its `52 slide images/` row) | 2026-12-13 | third-party · owner-authorised (OD-29) · not licence-clean |
| 42 | `covers/10.jpg` | copy of `52 slide images/50 Ethan Lily Starry Serenade.jpg` (byte-identical, same sha256); copied for clean `/art/covers/` URLs | 46,813 | 471×1022 | JPEG | `6ef783436e42f78d7276fc32175a1cb9459bd435c1821d55f91d9e8dbb2cc054` | clean — no threats (same bytes as its `52 slide images/` row) | 2026-12-13 | third-party · owner-authorised (OD-29) · not licence-clean |
| 43 | `covers/11.jpg` | copy of `52 slide images/51 Rohan Stuti Blush Peony.jpg` (byte-identical, same sha256); copied for clean `/art/covers/` URLs | 99,736 | 471×1022 | JPEG | `43352957300c56596b2b93863e0b1378509105adbbe7ca9eca4cd17fe18fb0d0` | clean — no threats (same bytes as its `52 slide images/` row) | 2026-12-13 | third-party · owner-authorised (OD-29) · not licence-clean |
| 44 | `covers/12.jpg` | copy of `52 slide images/52 Ananya Aarav Moonlit Udaivilas.jpg` (byte-identical, same sha256); copied for clean `/art/covers/` URLs | 226,799 | 471×1022 | JPEG | `a6bc3183067dbedc0668445e6f450a360a9e64a7833f3a65855003e0c74d6e9a` | clean — no threats (same bytes as its `52 slide images/` row) | 2026-12-13 | third-party · owner-authorised (OD-29) · not licence-clean |
| 45 | `covers/13.jpg` | copy of `52 slide images/37 White Envelope Rose.jpg` (byte-identical, same sha256); copied for clean `/art/covers/` URLs | 86,150 | 471×1024 | JPEG | `7063f7e3fe80f3a8ab0714ea3cbd4d04299eda9df600a448238cee2430ab9532` | clean — no threats (same bytes as its `52 slide images/` row) | 2026-12-13 | third-party · owner-authorised (OD-29) · not licence-clean |
| 46 | `covers/14.jpg` | copy of `52 slide images/38 Vikram Anjali Lotus.jpg` (byte-identical, same sha256); copied for clean `/art/covers/` URLs | 161,210 | 471×1024 | JPEG | `165c1f6aa5403e0d89276012fe9c4aea6b857f967338e4cfeeb562a483404bfa` | clean — no threats (same bytes as its `52 slide images/` row) | 2026-12-13 | third-party · owner-authorised (OD-29) · not licence-clean |
| 47 | `covers/15.jpg` | copy of `52 slide images/39 Shiv Parvati Temple.jpg` (byte-identical, same sha256); copied for clean `/art/covers/` URLs | 153,764 | 471×1024 | JPEG | `5a4c8d3e3179fd2534a35e7804c96da998bcb662811de68311f6b1a8c7dc9a47` | clean — no threats (same bytes as its `52 slide images/` row) | 2026-12-13 | third-party · owner-authorised (OD-29) · not licence-clean |
| 48 | `covers/16.jpg` | copy of `52 slide images/40 Royal Velvet Gate.jpg` (byte-identical, same sha256); copied for clean `/art/covers/` URLs | 171,094 | 471×1024 | JPEG | `393755947b842a46ebd397507f5ed298a8b2296add97d869afe9c10aa66cfd52` | clean — no threats (same bytes as its `52 slide images/` row) | 2026-12-13 | third-party · owner-authorised (OD-29) · not licence-clean |
| 49 | `covers/17.jpg` | copy of `52 slide images/36 Akshar Priya Mandir.jpg` (byte-identical, same sha256); copied for clean `/art/covers/` URLs | 155,619 | 459×1024 | JPEG | `da15c52fe7c749e5564586a174de494620396bd67b841d5104b4301e9d5e4e91` | clean — no threats (same bytes as its `52 slide images/` row) | 2026-12-13 | third-party · owner-authorised (OD-29) · not licence-clean |
| 50 | `logo.svg` | drawn for this project by `scripts/gen-art.mjs` (InvitationHub's own mark; not a reference asset) | 574 | vector 512×512 viewBox | SVG | `fffb31ba57dc1967f527c99f0520ed8c936ffa9f6c88c4967974066fb027e0e6` | clean — no threats (scanned 2026-12-14) | 2026-12-13 | ours — no third-party content |
| 51 | `tdy-wa-link-clean.webp` | derived from `tdy-wa-link-beatriz.webp` (row 25) — crop to (0,0)–(1024,848), WebP quality 90 (`scripts/clean-art.py`); removes the reference link row `https://2.loveinvite.in/` and the LoveInvite logo at y≥848 | 164,280 | 1024×848 | WEBP | `cfea4174b08abe3cd4d4f71e4d3597887f03819d4ca322cb88d4f6201f07fcb7` | clean — no threats (scanned 2026-12-14) | 2026-12-14 | third-party · owner-authorised (OD-29) · not licence-clean |
| 52 | `stainedglass-strip-clean.jpg` | derived from `stainedglass-strip-780w.jpg` (row 31) — crop to (0,0)–(780,12900), JPEG q82 progressive (`scripts/clean-art.py`); removes the closing page and the "Made with love by Love Royal Invites" line at the bottom | 957,959 | 780×12900 | JPEG | `34d86968934bde7053b8f32defb585cfc60fd0ae4894252fd376f7f019391893` | clean — no threats (scanned 2026-12-14) | 2026-12-14 | third-party · owner-authorised (OD-29) · not licence-clean |

## Not downloaded (deliberate)

- **The logo / wordmark** — `/logo.png` (512×512) and every logo-like asset. OD-29 excludes it: the name and logo
  are ours (OD-28/L-31). The header mark stays InvitationHub's own (`logo.svg`, row 50, drawn by `scripts/gen-art.mjs`).
- **Their code and copy** — not touched; only image bytes are here.
- **The `* High Quality.jpg` variants** — 17 cover `data-highres` files plus `Alba Felipe Bespoke Invitation High
  Quality.jpg`, `WhatsApp RSVP Reply High Quality.jpg`, `WhatsApp Invitation Link High Quality.jpg` and
  `Draft Invitation Cover High Quality.jpg`. These are long-press / download targets, not the images the page displays;
  this card asked for the exact `src` list.
- **`/assets/lace-hero.mp4`** — the hero's background video. The card scopes artwork; the requested still
  (`lace-hero-poster.webp`) is here. A video is not needed to reproduce the poster state.
- **`tdy-giftcard-foil-mask-DUBVcTlL.png`** — a CSS `mask-image` in `tdy-story.css`, not an image the home page paints.
  Not part of the named set.
- **Their fonts** — open-source families, but font choice belongs to the build card; nothing font-like is downloaded here.

## The textured strip — which copy the build should use

`loveinvite-stainedglass-strip-2k-v3.jpg` is **1170×26148, 3,350,072 B** (3.19 MiB). It is used in exactly one place in
the markup: the inside-demo phone viewport `aspect-[390/844]` (`html-inside.html` line 27), i.e. a **maximum 390 CSS px
wide** window — the 1170 px source is 3× DPR for that one size.

- `stainedglass-strip-780w.jpg` — **780×17432, 1,280,817 B** (38.2 % of the original): 2× for the 390 px viewport.
- `stainedglass-strip-390w.jpg` — **390×8716, 438,225 B** (13.1 %): 1×, a low-bandwidth fallback (soft on retina).
- The original is kept **next to both derivatives**, untouched.

**Recommendation: the build uses `stainedglass-strip-clean.jpg` (row 52) since LOVE-6.** That file is the
780w derivative cropped to y 0–12900: the cut sits in the blank gap just above the hotel-card border (which
starts at y≈12915, ~100 px above the 13000 the audit named), so the closing page and the brand line
"Made with love by Love Royal Invites" at the bottom are gone. The 2k original, the 780w derivative and the
390w derivative stay untouched next to it; they still carry that brand footer in their pixels and are **not
referenced by the build** (LAUD-01). At the reference's own viewport the 780w size is visually
indistinguishable on a 2× phone and saves 2.07 MB; the 1170 px original stays available if the owner wants the exact
reference bytes. No other file was re-encoded.

## Build-integration notes

- Vite serves `public/` at `/`; these files are reachable as `/art/...`. The covers folder contains a space:
  `/art/52%20slide%20images/41%20Lucas%20Sophia%20Chateau%20Keyhole.jpg`.
- **`checks.mjs` F05 vs the strip's original filename:** F05 fails the build if the string `loveinvite` appears in shipped
  `.js`/`.css`/`.html`. Referencing the original `loveinvite-stainedglass-strip-2k-v3.jpg` from code would trip it;
  reference the derivative **`stainedglass-strip-780w.jpg`** instead (its name is ours). The original file itself may stay
  in `public/art/` — F05 does not scan image files or `MANIFEST.md`.
- **Shared folder:** LOVE-3's generator (`prototype/love/scripts/gen-art.mjs`) writes its own placeholders
  (`cover-*.svg`, `sticker-*.svg`, `logo.svg`) into this same `public/art/`. No filename clashes with this set. A clean/
  re-create of the folder deletes these files — that happened once at 2026-12-13 23:41 during LOVE-3's from-zero rebuild,
  and the set was re-placed afterwards. Coordinate before wiping the folder.
- **Third-party content is inside the pixels:** the covers carry the reference's template titles and couple names, the
  stained-glass strip carries a couple's names, venue and date, and the WhatsApp mockups carry a couple's messages and
  the reference's URL. OD-29 covers the artwork; do not lift those names or lines into our copy (L-31/OD-28).

## Verification run for this set

- 30/30 downloads returned HTTP 200 (per-file status in `ih-worktrees\art-1b-evidence\download_log.json`).
- 32/32 files opened with Pillow, `verify()` passed, dimensions measured as tabled above.
- 32/32 Defender scans exit 0, “no threats” (`scan_all.json`).
- Contact sheets (for the owner): `ih-worktrees\art-1b-evidence\contact-sheet-covers.png` (17 covers),
  `contact-sheet-stickers.png` (6 stickers), `contact-sheet-demo.png` (6 phone/demo images).

*Nothing here is committed. This folder does not make the templates section complete (L-39); OD-29 is a local-prototype
risk acceptance, not a licence.*
