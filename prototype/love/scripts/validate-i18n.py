#!/usr/bin/env python3
"""LOVE-10 read-only dictionary validator: shape, placeholders, shared structural data,
forbidden/faith scans and placeholder-price safety for every src/content/<lang>.json."""
import json, os, re, sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'content')
EN = json.load(open(os.path.join(ROOT, 'site.json'), encoding='utf-8'))
LANGS = ['hi', 'mr', 'gu', 'bn', 'ta', 'te']
PLACEHOLDER = re.compile(r'\{(\w+)\}')
FORBIDDEN = ['loveinvite', 'Love Royal', 'Craft Your Royal', 'Cinematic Digital', '17 designs', '₹499', '₹2,499', '₹6,999', '278 verified', '4.9', 'Everything your guests need', 'See what others are saying', 'Handcrafted by our team', 'Choose your level of personalisation', 'Start my Invitation', 'Inside your invitation', 'Frequently Asked Questions', 'Most Popular']
FAITH = [r'\bdiyas?\b', r'\bdeepak\b', r'\bkalash(a)?\b', r'\bmarigolds?\b', r'\bswastik(a)?\b', r'\baum\b', r'\blotus(es)?\b', r'\bcrescent\b', r'\bstar of david\b', r'\bkhanda\b', r'\btrishul\b', r'\bganesh(a)?\b', 'ॐ|卐|卍|☪|✝|✡|☬|🕉|🪔|☸']


def shape(a, b, path=''):
    errs = []
    if type(a) is not type(b):
        return [f'{path}: type {type(a).__name__} vs {type(b).__name__}']
    if isinstance(a, dict):
        for k in sorted(set(a) - set(b)):
            errs.append(f'{path}.{k}: missing')
        for k in sorted(set(b) - set(a)):
            errs.append(f'{path}.{k}: extra')
        for k in set(a) & set(b):
            errs += shape(a[k], b[k], f'{path}.{k}')
    elif isinstance(a, list):
        if len(a) != len(b):
            errs.append(f'{path}: len {len(a)} vs {len(b)}')
        for i, (x, y) in enumerate(zip(a, b)):
            errs += shape(x, y, f'{path}[{i}]')
    return errs


def placeholders(a, b, path='', errs=None):
    errs = [] if errs is None else errs
    if isinstance(a, str):
        pa = set(PLACEHOLDER.findall(a))
        pb = set(PLACEHOLDER.findall(b))
        if pa != pb:
            errs.append(f'{path}: placeholders {sorted(pa)} vs {sorted(pb)}')
    elif isinstance(a, dict):
        for k in a:
            if k in b:
                placeholders(a[k], b[k], f'{path}.{k}', errs)
    elif isinstance(a, list):
        for i, (x, y) in enumerate(zip(a, b)):
            placeholders(x, y, f'{path}[{i}]', errs)
    return errs


def shared(d):
    pairs = [
        ('hero.stickers', EN['hero']['stickers'], d['hero']['stickers']),
        ('hero.stickersMobile', EN['hero']['stickersMobile'], d['hero']['stickersMobile']),
        ('templates ids/art', [(c['id'], c['art']) for c in EN['templates']['cards']], [(c['id'], c['art']) for c in d['templates']['cards']]),
        ('plans.price', EN['plans']['price'], d['plans']['price']),
        ('plans.currencySymbol', EN['plans']['currencySymbol'], d['plans']['currencySymbol']),
        ('plans ids', [c['id'] for c in EN['plans']['cards']], [c['id'] for c in d['plans']['cards']]),
        ('ratingValue', EN['sampleReviews']['ratingValue'], d['sampleReviews']['ratingValue']),
        ('ratingStars', EN['sampleReviews']['ratingStars'], d['sampleReviews']['ratingStars']),
        ('review stars', [i['stars'] for i in EN['sampleReviews']['items']], [i['stars'] for i in d['sampleReviews']['items']]),
        ('nav hrefs', [n['href'] for n in EN['nav']], [n['href'] for n in d['nav']]),
        ('footer hrefs', [[l[1] for l in c['links']] for c in EN['footer']['columns']], [[l[1] for l in c['links']] for c in d['footer']['columns']]),
    ]
    return [f'{name} differs from site.json' for name, a, b in pairs if a != b]


def main():
    bad = 0
    for lang in LANGS:
        p = os.path.join(ROOT, lang + '.json')
        d = json.load(open(p, encoding='utf-8'))
        errs = shape(EN, d) + placeholders(EN, d) + shared(d)
        text = json.dumps(d, ensure_ascii=False)
        hits = [f for f in FORBIDDEN if f.lower() in text.lower()]
        money = re.findall(r'₹\s?[\d,]+', text)
        faith = [pat for pat in FAITH if re.search(pat, text, re.I)]
        if hits: errs.append(f'forbidden strings: {hits}')
        if money: errs.append(f'rupee figures: {money}')
        if faith: errs.append(f'faith patterns: {faith}')
        print(f"{lang}: {os.path.getsize(p)} bytes, {'OK' if not errs else 'FAIL ' + str(len(errs))}")
        for e in errs[:25]:
            print('  -', e)
        bad += len(errs)
    print('RESULT', 'PASS' if bad == 0 else f'FAIL ({bad})')
    sys.exit(1 if bad else 0)


if __name__ == '__main__':
    main()
