#!/usr/bin/env python3
"""Flag vocab entries for a human to review: readings that can't be explained by the kanji's
KANJIDIC readings (typos, wrong entries, or legitimate special readings like 今日/きょう),
suspicious meanings, and spellings with rare kanji. It reads the built app/data/vocab.json, so
fixes in content/vocab-fixes.json are already applied.
Usage: python3 -I tools/audit_vocab.py [level ...]      (default: all levels)
"""
import json, os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KRE = re.compile(r'[㐀-鿿々]')
def hira(s): return ''.join(chr(ord(c) - 0x60) if 'ァ' <= c <= 'ヶ' else c for c in s)
kd = json.load(open(os.path.join(ROOT, 'sources/kanji/kanjidic.json'), encoding='utf-8'))
for ch, lv in json.load(open(os.path.join(ROOT, 'content/kanji-fixes.json'), encoding='utf-8'))['level'].items(): kd[ch]['jlpt_new'] = lv
DAK = dict(zip('かきくけこさしすせそたちつてとはひふへほ', 'がぎぐげござじずぜぞだぢづでどばびぶべぼ'))
HAN = dict(zip('はひふへほ', 'ぱぴぷぺぽ'))
def variants(r):
    out = {r}
    if r and r[0] in DAK: out.add(DAK[r[0]] + r[1:])
    if r and r[0] in HAN: out.add(HAN[r[0]] + r[1:])
    if len(r) > 1 and r[-1] in 'つちくきり': out.add(r[:-1] + 'っ')
    return out
def readings(ch):
    d = kd.get(ch)
    if not d: return set()
    rs = set()
    for r in (d.get('readings_on') or []) + (d.get('readings_kun') or []):
        r = hira(r.strip('-'))
        if '.' in r:
            stem, ok = r.split('.', 1); rs.update({stem, stem + ok})
            if ok: rs.update(stem + c for c in 'いきしちにひみりぎじびえけせてねへめれ')  # noun / stem forms (話す -> 話 はなし)
        else: rs.add(r)
    out = set()
    for r in rs: out |= variants(r)
    return {x for x in out if x}
def aligns(e, r):
    e = e.strip('～'); r = hira(r.strip('～'))
    memo = {}
    def go(i, j, prev):
        if i == len(e): return j == len(r)
        key = (i, j, prev)
        if key in memo: return memo[key]
        c = e[i]; ok = False
        if c == '々' and prev:
            ok = any(r.startswith(v, j) and go(i + 1, j + len(v), prev) for v in variants(prev))
        elif KRE.match(c):
            ok = any(r.startswith(v, j) and go(i + 1, j + len(v), v) for v in readings(c))
        else:
            ok = j < len(r) and hira(c) == r[j] and go(i + 1, j + 1, None)
        memo[key] = ok; return ok
    return go(0, 0, None)
if __name__ == '__main__':
    lv = [int(x) for x in sys.argv[1:]] or [5, 4, 3, 2]
    V = json.load(open(os.path.join(ROOT, 'app/data/vocab.json'), encoding='utf-8'))
    for l in lv:
        vs = [v for v in V if v['lv'] == l]
        bad = [v for v in vs if KRE.search(v['e']) and not aligns(v['e'], v['r'])]
        odd = [v for v in vs if re.search(r'--|\?|^\W|\bsee\b|[぀-鿿]', v['m']) or len(v['m']) > 90]
        rare = [v for v in vs if any(KRE.match(c) and (kd.get(c, {}).get('jlpt_new') in (None, 1)) for c in v['e'])]
        print(f'== N{l}: {len(vs)} words; reading not explained by kanji: {len(bad)}; odd meaning: {len(odd)}; rare kanji: {len(rare)}')
        print('-- readings:', '  '.join(f"{v['e']}={v['r']}" for v in bad))
        print('-- meanings:', '  '.join(f"{v['e']}={v['m']}" for v in odd))
        print('-- rare kanji:', '  '.join(f"{v['e']}({v['r']})" for v in rare))
