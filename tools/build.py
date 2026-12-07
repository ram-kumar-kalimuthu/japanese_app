#!/usr/bin/env python3
"""Build the app's data files from open datasets + hand-written content, and check consistency.

Inputs (vendored; refresh with tools/fetch_sources.py)
  sources/jlpt/n{5,4,3,2}.csv       open-anki-jlpt-decks (MIT; word lists derived from tanos.co.uk, CC BY)
  sources/kanji/kanjidic.json       KANJIDIC2 fields for jouyou + JLPT kanji (CC BY-SA 4.0)
  content/vocab-fixes.json          curated corrections
  content/n5/*.txt                  grammar, sentences, stories (hand-written, this project)
Outputs
  app/data/vocab.json, kanji.json, n5.json, meta.json
  build-report.txt                  every warning; the build fails on any error
Usage: python3 -I tools/build.py [--src-jlpt DIR] [--src-kanji FILE]
"""
import json, re, sys, os, zlib, csv, collections

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
JLPT = os.path.join(ROOT, 'sources/jlpt'); KANJI = os.path.join(ROOT, 'sources/kanji/kanjidic.json')
args = sys.argv[1:]
if '--src-jlpt' in args: JLPT = args[args.index('--src-jlpt') + 1]
if '--src-kanji' in args: KANJI = args[args.index('--src-kanji') + 1]

errors, warns = [], []
def err(m): errors.append(m)
def warn(m): warns.append(m)

KRE = re.compile(r'[㐀-鿿々豈-﫿]')
def has_kanji(s): return bool(KRE.search(s))
def is_kana(s): return bool(s) and all('぀' <= c <= 'ヿ' or c in 'ー～' for c in s)
def kata2hira(s): return ''.join(chr(ord(c) - 0x60) if 'ァ' <= c <= 'ヶ' else c for c in s)
def wid(e, r): return 'w' + format(zlib.crc32((e + '|' + r).encode()), 'x').zfill(8)

# ---------------------------------------------------------------- vocab
def load_vocab():
    out = {}
    for lv in (5, 4, 3, 2):
        for row in csv.DictReader(open(f'{JLPT}/n{lv}.csv', encoding='utf-8')):
            ex = [x.strip() for x in re.split('[;；]', row['expression']) if x.strip()]
            rd = row['reading']; suru = bool(re.search(r'[（(]\s*する\s*[)）]', rd))
            rd = re.sub(r'[（(]\s*する\s*[)）]', '', rd)
            rds = [x.strip() for x in re.split('[;；]', rd) if x.strip()]
            mean = row['meaning'].strip()
            if not ex or not rds or not is_kana(rds[0].replace(' ', '')) or ' ' in ex[0]:
                warn(f'vocab: skipped unusable source row {row["expression"]!r} / {row["reading"]!r}')
                continue
            e0, r0 = ex[0], rds[0]
            raw = f'{e0}|{r0}'
            if r0.endswith('する') and len(r0) > 2 and KRE.match(e0[-1]):  # 運転/うんてんする: a する noun, not a verb reading
                r0 = r0[:-2]; suru = True
            key = f'{e0}|{r0}'
            if key in out:
                out[key]['lv'] = max(out[key]['lv'], lv)  # keep the easiest level
                if raw != key: out[key]['legacy'].append(raw)
                continue
            ent = dict(e=e0, r=r0, m=mean, lv=lv, alt=ex[1:], ralt=rds[1:], src=key, legacy=[raw] if raw != key else [])
            if suru: ent['suru'] = 1
            if e0.startswith('～') or e0.endswith('～'): ent['affix'] = 1
            if re.match(r'^\(?to ', mean.lower()): ent['verb'] = 1
            out[key] = ent
    return out

vocab = load_vocab()
# Fixes always name an entry by its key in the source list (expression|reading as first listed there),
# never by a spelling a fix gave it, and they are applied in this order: drop, set, add, kana, merge.
fixes = json.load(open(os.path.join(ROOT, 'content/vocab-fixes.json'), encoding='utf-8'))
for k in fixes['drop']:
    if vocab.pop(k, None) is None: err(f'fixes: drop target {k} not found')
for f in fixes['set']:
    v = vocab.get(f['match'])
    if not v: err(f'fixes: set target {f["match"]} not found'); continue
    v.update(f['set'])
    if v.get('affix') == 0: v.pop('affix')
for a in fixes['add']:
    k = f'{a["e"]}|{a["r"]}'
    if k in vocab: err(f'fixes: add {k} already exists'); continue
    vocab[k] = dict(a, alt=a.get('alt', []), ralt=a.get('ralt', []), src=k)
for k in fixes.get('kana', []):  # usually written in kana: show the kana, keep the kanji spelling as an alternative
    v = vocab.get(k)
    if not v: err(f'fixes: kana target {k} not found'); continue
    if not has_kanji(v['e']): err(f'fixes: kana target {k} is already written in kana'); continue
    v['alt'] = [v['e']] + [a for a in v['alt'] if a != v['e']]
    v['e'] = v['r']
merged = []
for mg in fixes.get('merge', []):  # the same word listed twice: keep one entry, carry spellings, readings and the easier level over
    d, t = vocab.get(mg['drop']), vocab.get(mg['into'])
    if not d or not t or d is t: err(f'fixes: merge {mg["drop"]} -> {mg["into"]}: entry not found'); continue
    vocab.pop(mg['drop'])
    same_r = d['r'] == t['r'] or d['r'] in t['ralt']
    if mg.get('alt', True) and same_r:
        for s in [d['e']] + d['alt']:
            if has_kanji(s) and s != t['e'] and s not in t['alt']: t['alt'].append(s)
    if d['e'] == t['e'] and not same_r: t['ralt'].append(d['r'])
    t['lv'] = max(t['lv'], d['lv'])
    if d.get('suru'): t['suru'] = 1
    for k in ('m', 'lv'):
        if k in mg: t[k] = mg[k]
    merged.append((d, t))
# Words that content needs but the N5–N2 lists don't have (names, everyday words the lists missed).
# They are kept out of the level decks but have entries, readings and examples like any other word.
EXTRA = os.path.join(ROOT, 'content/extra-words.tsv')
if os.path.exists(EXTRA):
    for i, raw in enumerate(open(EXTRA, encoding='utf-8'), 1):
        s_ = raw.rstrip('\n')
        if not s_.strip() or s_.startswith('#'): continue
        parts = s_.split('\t')
        if len(parts) != 3: err(f'extra-words.tsv:{i}: expected expression<TAB>reading<TAB>meaning'); continue
        k = f'{parts[0]}|{parts[1]}'
        if k in vocab or any(v['e'] == parts[0] and v['r'] == parts[1] for v in vocab.values()):
            err(f'extra-words.tsv:{i}: {k} is already in the word list'); continue
        vocab[k] = dict(e=parts[0], r=parts[1], m=parts[2], lv=1, alt=[], ralt=[], src=k, x=1)
V = []
seen_ids, seen_er = {}, {}
for v in vocab.values():
    # ids come from the source key, so later spelling fixes never orphan anyone's progress
    v['id'] = wid(*v['src'].split('|', 1))
    if v['id'] in seen_ids: err(f'vocab id collision {v["e"]} / {seen_ids[v["id"]]["e"]}')
    seen_ids[v['id']] = v
    er = v['e'] + '|' + v['r']
    if er in seen_er: err(f'vocab: {er} is listed twice ({v["src"]}, {seen_er[er]["src"]}); merge them in vocab-fixes.json')
    seen_er[er] = v
    if not is_kana(v['r']): err(f'vocab {v["e"]}: reading {v["r"]} is not kana')
    # gloss keys: used at runtime so two words with the same meaning are never offered as wrong answers for each other
    g = []
    for part in re.split(r'[;,/]', re.sub(r'\([^)]*\)', '', v['m'].lower())):
        p = re.sub(r'^(to|a|an|the)\s+', '', part.strip()).strip(' .~-')
        if p and p not in g: g.append(p)
    v['g'] = g[:4]
    V.append(v)
# Old ids -> current ids, applied to saved progress by the app. Before 2026-12 an id was made from the entry's
# spelling and reading after fixes; a merged entry's progress moves to the entry it was merged into.
IDMAP = {}
for v in V:
    for old in [wid(v['e'], v['r'])] + [wid(*k.split('|', 1)) for k in v.get('legacy', [])]:
        if old != v['id'] and old not in seen_ids: IDMAP[old] = v['id']
for d, t in merged:
    if t['src'] not in vocab: err(f'fixes: merge target {t["src"]} was itself merged away; merge into the final entry'); continue
    for old in (wid(*d['src'].split('|', 1)), wid(d['e'], d['r'])):
        if old not in seen_ids: IDMAP[old] = t['id']
by_expr = collections.defaultdict(list)
for v in V:
    by_expr[v['e']].append(v)
    for a in v['alt']:
        if a != v['e']: by_expr[a].append(v)
AMBIG = {e for e, vs in by_expr.items() if len({x['r'] for x in vs}) > 1 or any(x['ralt'] for x in vs)}

# ---------------------------------------------------------------- kanji
kd = json.load(open(KANJI, encoding='utf-8'))
kfix = json.load(open(os.path.join(ROOT, 'content/kanji-fixes.json'), encoding='utf-8'))
for ch, lv in kfix['level'].items():
    if ch not in kd: err(f'kanji-fixes: {ch} not in kanjidic'); continue
    kd[ch]['jlpt_new'] = lv
K = {}
for ch, d in kd.items():
    if d.get('jlpt_new') in (2, 3, 4, 5):
        K[ch] = dict(c=ch, lv=d['jlpt_new'], s=d['strokes'], m=d['meanings'] or [],
                     on=d['readings_on'] or [], kun=d['readings_kun'] or [], f=d.get('freq'))
def klv(ch): return K[ch]['lv'] if ch in K else 1
vnotes = []  # informational, listed at the end of the report

for v in V:
    ks = [c for c in v['e'] if KRE.match(c)]
    if any(c not in K for c in ks):
        v['xk'] = 1  # contains a kanji outside the N5–N2 set: always shown with furigana
    v['klv'] = min([klv(c) for c in ks], default=6)
    if ks and v['klv'] < v['lv'] and not v.get('x'):
        vnotes.append(f'{v["e"]} is N{v["lv"]} but uses N{v["klv"]} kanji (shown with furigana in auto mode)')

for ch, k in K.items():
    ex = [v for v in V if ch in v['e'] and not v.get('affix')] or [v for v in V if ch in v['e']]  # counters like 冊 only appear in ～冊
    ex.sort(key=lambda v: (-(v['klv'] >= k['lv']), -v['lv'], len(v['e'])))
    k['ex'] = [v['id'] for v in ex[:6]]
    if not k['ex']: warn(f'kanji {ch} (N{k["lv"]}) has no example word in the vocab list')

# ---------------------------------------------------------------- content tokens
TOK = re.compile(r'\{([^{}]*)\}|\[([^\[\]|]+)\|([^\[\]]+)\]|\(\(([^()]*)\)\)')
IRREG = {'来る'}
free_ruby = collections.Counter()
outside = collections.Counter()     # kanji outside the N5–N2 set used in content (always shown with furigana)
extra_used = collections.Counter()  # words from content/extra-words.tsv used in content

def pick(expr, rd, level, where):
    cands = by_expr.get(expr) or by_expr.get('～' + expr) or by_expr.get(expr + '～') or []
    if not cands: err(f'{where}: "{expr}" is not in the vocab table'); return None
    if rd:
        c = [v for v in cands if v['r'].lstrip('～') == rd or rd in [x.lstrip('～') for x in v['ralt']]]
        if not c: err(f'{where}: "{expr}" has no reading {rd} (has {[v["r"] for v in cands]})'); return None
        return c[0]
    if len(cands) == 1: return cands[0]
    pref = fixes['prefer'].get(expr) or fixes['prefer'].get('～' + expr)
    c = [v for v in cands if pref and v['r'].lstrip('～') == pref]
    if len(c) == 1: return c[0]
    err(f'{where}: "{expr}" is ambiguous ({[v["r"] for v in cands]}); write {{{expr}@reading}}'); return None

def split_ruby(surface, reading):
    """Split 'お茶'/'おちゃ' into [['お',None],['茶','ちゃ']] so ruby sits only over kanji."""
    lead = 0
    while lead < len(surface) and not KRE.match(surface[lead]) and lead < len(reading) and surface[lead] == reading[lead]: lead += 1
    trail = 0
    while trail < len(surface) - lead and not KRE.match(surface[-1 - trail]) and trail < len(reading) - lead and surface[-1 - trail] == reading[-1 - trail]: trail += 1
    parts = []
    if lead: parts.append([surface[:lead], None])
    mid_s = surface[lead:len(surface) - trail]; mid_r = reading[lead:len(reading) - trail]
    if mid_s: parts.append([mid_s, mid_r if has_kanji(mid_s) else None])
    if trail: parts.append([surface[len(surface) - trail:], None])
    return parts

def word_token(body, level, where):
    m = re.fullmatch(r'([^@:]+)(?:@([^:]+))?(?::([^:]+)(?::([^:]+))?)?', body)
    if not m: err(f'{where}: bad token {{{body}}}'); return None
    expr, rd, surf, sread = m.groups()
    v = pick(expr, rd, level, where)
    if not v: return None
    e = v['e'].strip('～') if expr.strip('～') == v['e'].strip('～') else expr.strip('～')
    r = (rd or v['r']).strip('～')
    surf = surf or e
    if sread:
        if v['e'] not in IRREG: err(f'{where}: explicit reading only allowed for irregular verbs, not {v["e"]}'); return None
        reading = sread
    elif surf == e:
        reading = r
    elif has_kanji(e) and is_kana(surf):
        # a kanji word written in kana (こと for 事, わかります for 分かる): it must still start with the word's kana stem
        i = len(e)
        while i > 0 and not KRE.match(e[i - 1]): i -= 1
        stem_r = r[:len(r) - (len(e) - i)] if i < len(e) else r
        if not kata2hira(surf).startswith(stem_r): err(f'{where}: "{surf}" does not look like a form of {e} ({r})'); return None
        reading = surf
    else:
        # dictionary form e/r -> conjugated surface: strip okurigana, keep the stem reading
        i = len(e)
        while i > 0 and not KRE.match(e[i - 1]): i -= 1
        okuri = e[i:]; stem_e = e[:i]
        if not r.endswith(okuri): err(f'{where}: cannot align {e}/{r}'); return None
        stem_r = r[:len(r) - len(okuri)] if okuri else r
        if not stem_e:  # kana-only word: surface must share its first character
            if not surf or surf[0] != e[0]: err(f'{where}: "{surf}" does not look like a form of {e}')
            reading = surf
        elif not surf.startswith(stem_e):
            err(f'{where}: "{surf}" does not start with the stem "{stem_e}" of {e}'); return None
        else:
            tail = surf[len(stem_e):]
            if has_kanji(tail): err(f'{where}: "{surf}" adds kanji to {e}'); return None
            reading = stem_r + tail
    if not is_kana(reading): err(f'{where}: derived reading {reading!r} is not kana'); return None
    if v.get('x'): extra_used[v['e']] += 1
    elif v['lv'] < level: warn(f'{where}: uses {v["e"]} (N{v["lv"]}) in N{level} content')
    for c in surf:
        if KRE.match(c) and c not in K: outside[c] += 1
    tok = {'w': v['id'], 'p': split_ruby(surf, reading)}
    if v['e'] in AMBIG or e in AMBIG: tok['a'] = 1
    return tok


def is_tok(x): return isinstance(x, dict)
def parts_of(toks): return [p for x in toks for p in ([[x, None]] if isinstance(x, str) else x['p'])]

# numbers: joining the readings of a numeral and a counter is wrong where the sound changes (一週間 is いっしゅうかん, 三本 さんぼん)
NUM = set('一二三四五六七八九十百千万何')
ROWS = {'k': 'かきくけこ', 's': 'さしすせそ', 't': 'たちつてと', 'h': 'はひふへほ'}
P_ROW, B_ROW = dict(zip('はひふへほ', 'ぱぴぷぺぽ')), dict(zip('はひふへほ', 'ばびぶべぼ'))
GEM = {'一': ('いち', 'いっ', 'ksth'), '六': ('ろく', 'ろっ', 'kh'), '八': ('はち', 'はっ', 'sh'), '十': ('じゅう', 'じゅっ', 'ksth'), '百': ('ひゃく', 'ひゃっ', 'kh')}
DAYS = {'二': 'ふつか', '三': 'みっか', '四': 'よっか', '五': 'いつか', '六': 'むいか', '七': 'なのか', '八': 'ようか', '九': 'ここのか', '十': 'とおか', '二十': 'はつか'}
INNER = {('三', '百'): 'さんびゃく', ('何', '百'): 'なんびゃく', ('六', '百'): 'ろっぴゃく', ('八', '百'): 'はっぴゃく', ('三', '千'): 'さんぜん', ('何', '千'): 'なんぜん', ('八', '千'): 'はっせん'}
def tok_sr(t): return ''.join(s for s, _ in t['p']), ''.join(r or s for s, r in t['p'])
def is_num(t): return is_tok(t) and 'w' in t and tok_sr(t)[0] in NUM and (tok_sr(t)[0] != '何' or tok_sr(t)[1] == 'なん')
def row(c): return next((k for k, v in ROWS.items() if c in v), '')
def counter_reading(run, cs, cr):
    """The right reading of number + counter when it differs from the joined readings, else None."""
    ns = ''.join(tok_sr(t)[0] for t in run); last, lr = ns[-1], tok_sr(run[-1])[1]
    head = ''.join(tok_sr(t)[1] for t in run)[:-len(lr)]
    if cs == '人' and cr == 'にん': return {'一': 'ひとり', '二': 'ふたり'}.get(ns) or (head + 'よにん' if lr == 'よん' else None)
    if cs == '日': return DAYS.get(ns) or (head + 'よっか' if last == '四' and len(ns) > 1 else 'ついたち or いちにち' if ns == '一' else None)
    fix = {('時', 'じ'): {'よん': 'よ', 'なな': 'しち', 'きゅう': 'く'}, ('月', 'がつ'): {'よん': 'し', 'なな': 'しち', 'きゅう': 'く'},
           ('年', 'ねん'): {'よん': 'よ'}, ('円', 'えん'): {'よん': 'よ'}}.get((cs, cr), {})
    if lr in fix: return head + fix[lr] + cr
    if lr.endswith('ん') and last in '三何四' and cs == '分' and cr == 'ふん': return head + lr + 'ぷん'
    if lr.endswith('ん') and last in '三何' and cr[:1] in B_ROW: return head + lr + (P_ROW if cs in ('泊', '発') else B_ROW)[cr[0]] + cr[1:]
    if last in GEM and lr == GEM[last][0] and row(cr[:1]) and row(cr[:1]) in GEM[last][2]: return head + GEM[last][1] + P_ROW.get(cr[0], cr[0]) + cr[1:]
    return None
def check_numbers(toks, where):
    i = 0
    while i < len(toks):
        if not is_num(toks[i]): i += 1; continue
        j = i
        while j < len(toks) and is_num(toks[j]): j += 1
        run, nxt = toks[i:j], toks[j] if j < len(toks) else None
        for a, b in zip(run, run[1:]):
            if (tok_sr(a)[0], tok_sr(b)[0]) in INNER: err(f'{where}: {tok_sr(a)[0]}{tok_sr(b)[0]} reads {INNER[(tok_sr(a)[0], tok_sr(b)[0])]}; write it with free ruby')
        ns = ''.join(tok_sr(t)[0] for t in run)
        if isinstance(nxt, str) and nxt[:1] == 'つ': err(f'{where}: write {{{ns}つ}} as one word (it is not read {tok_sr(run[-1])[1]}つ)')
        elif isinstance(nxt, str) and nxt[:1] in 'かカヶケヵ' and ns[-1] in GEM and 'k' in GEM[ns[-1]][2]: err(f'{where}: {ns}{nxt[:1]} reads {GEM[ns[-1]][1]}{nxt[:1]}...; write the number with free ruby')
        elif is_tok(nxt) and 'w' in nxt:
            cs, cr = tok_sr(nxt); right = counter_reading(run, cs.lstrip('～'), cr.lstrip('～'))
            if right:
                c, r0 = cs.lstrip('～'), cr.lstrip('～')
                hint = '{一日@いちにち} or [一日|ついたち]' if c == '日' and ns == '一' else f'[{ns}|{right[:-len(r0)]}] before the counter' if right.endswith(r0) else f'[{ns}{c}|{right}]'
                err(f'{where}: {ns}{c} reads {right}, not {"".join(tok_sr(t)[1] for t in run)}{r0}; write {hint}')
        i = j

def parse_line(text, level, where, in_blank=False):
    toks, pos = [], 0
    for m in TOK.finditer(text):
        plain = text[pos:m.start()]
        if plain: toks.append(plain)
        pos = m.end()
        if m.group(1) is not None:
            if '|' in m.group(1): err(f'{where}: use [kanji|reading] for free ruby, not {{{m.group(1)}}}'); continue
            t = word_token(m.group(1), level, where)
            if t: toks.append(t)
        elif m.group(2) is not None:
            s, r = m.group(2), m.group(3)
            if not is_kana(r): err(f'{where}: free ruby reading {r!r} is not kana')
            for c in s:
                if KRE.match(c) and c not in K: outside[c] += 1
            free_ruby[f'{s}|{r}'] += 1
            toks.append({'p': [[s, r]], 'f': 1})
        else:
            b = m.group(4)
            if in_blank or not b.strip(): err(f'{where}: bad blank (({b}))'); continue
            # a blank may hold words: ((に{対する:対し}て)) is checked like the rest of the line
            inner = parse_line(b, level, where, in_blank=True)
            tok = {'b': surface_of(inner), 'p': parts_of(inner)}
            if any(is_tok(x) for x in inner): tok['t'] = inner
            toks.append(tok)
    tail = text[pos:]
    if tail: toks.append(tail)
    for a, b in zip(toks, toks[1:]):
        if isinstance(a, str) and a[-1:] in 'おご' and is_tok(b) and 'w' in b:
            pre = a[-1] + surface_of([b])
            if pre in by_expr: err(f'{where}: write {{{pre}}}: the word table has {pre} with its own reading')
    for t in toks:
        if isinstance(t, str):
            if has_kanji(t): err(f'{where}: kanji outside a token in "{t}" (its reading would be unchecked)')
            if re.search(r'[{}\[\]]|\(\(|\)\)', t): err(f'{where}: stray markup in "{t}"')
    check_numbers(toks, where)
    for i, t in enumerate(toks):  # Japanese text takes full-width ？ and ！ (the sentence builder strips only those)
        if isinstance(t, str):
            for m in re.finditer(r'[?!]', t):
                prev = t[m.start() - 1] if m.start() else (surface_of([toks[i - 1]])[-1:] if i else '')
                if prev and (is_kana(prev) or has_kanji(prev) or prev in '、。」'): err(f'{where}: use full-width ？/！ after Japanese text in "{t}"')
    return toks

def surface_of(toks): return ''.join(t if isinstance(t, str) else ''.join(s for s, _ in t['p']) for t in toks)
def tts_tok(t):  # surface, except words whose kanji have several readings: speak our reading so audio matches the furigana
    if isinstance(t, str): return t
    if 't' in t: return tts_of(t['t'])
    return ''.join((r or s) if (t.get('a') or t.get('f')) else s for s, r in t['p'])
def tts_of(toks): return ''.join(tts_tok(t) for t in toks)
def line(toks, en): return {'t': toks, 'en': en, 'tts': tts_of(toks), 'jp': surface_of(toks)}
def words_in(toks):
    for t in toks:
        if is_tok(t):
            if 'w' in t: yield t['w']
            if 't' in t: yield from words_in(t['t'])
def blanks_in(toks): return [t for t in toks if is_tok(t) and 'b' in t]

GFIELDS = ('title', 'meaning', 'form', 'note', 'choices', 'see')
def build_level(n):
    base = os.path.join(ROOT, f'content/n{n}')
    # grammar: "== id" then key: value lines; title, form, note and choices use the token notation
    G, cur, sec = [], None, ''
    for i, raw in enumerate(open(f'{base}/grammar.txt', encoding='utf-8'), 1):
        s = raw.rstrip('\n')
        if s.startswith('# ---- '): sec = s[7:].strip(); continue  # a section: one station on the level's line in the app
        if s.startswith('#') or not s.strip(): continue
        where = f'n{n}/grammar.txt:{i}'
        if s.startswith('== '):
            cur = {'id': s[3:].strip(), 'lv': n}; G.append(cur)
            if sec: cur['sec'] = sec
            else: err(f'{where}: grammar point before any "# ---- section" line')
            continue
        k, sep, val = s.partition(':')
        k, val = k.strip(), val.strip()
        if cur is None or not sep or k not in GFIELDS: err(f'{where}: unexpected line'); continue
        if k in cur: err(f'{where}: {k} given twice'); continue
        where = f'grammar {cur["id"]} {k}'
        if k == 'meaning': cur[k] = val
        elif k == 'see': cur[k] = [x.strip() for x in val.split(',') if x.strip()]
        elif k == 'choices':
            ch = [parse_line(x.strip(), n, where) for x in val.split(',') if x.strip()]
            cur['choices'] = [surface_of(t) for t in ch]
            if any(is_tok(x) for t in ch for x in t): cur['ch'] = ch
            if len(set(cur['choices'])) != len(ch): err(f'{where}: repeated choice')
        elif k == 'title':
            t = parse_line(val, n, where); cur['title'] = surface_of(t)
            if any(is_tok(x) for x in t): cur['ti'] = t
        else: cur[k] = parse_line(val, n, where)
    for g in G:
        for k in ('title', 'meaning', 'form', 'note'):
            if k not in g: err(f'grammar {g["id"]}: missing {k}')
    gmap = {g['id']: g for g in G}
    if len(gmap) != len(G): err(f'N{n} grammar: duplicate ids')
    # sentences: id | grammar ids (first one is this level's point the sentence teaches) | Japanese | English
    SS = []
    for i, raw in enumerate(open(f'{base}/sentences.txt', encoding='utf-8'), 1):
        s = raw.strip()
        if not s or s.startswith('#'): continue
        parts = [x.strip() for x in s.split(' | ')]
        if len(parts) != 4: err(f'n{n}/sentences.txt:{i}: expected 4 fields'); continue
        sid, gs, jp, en = parts
        where = f'sentence {sid}'
        g = [x.strip() for x in gs.split(',') if x.strip()]
        if not g or g[0] not in gmap: err(f'{where}: its first grammar tag must be an N{n} point (got {gs!r})'); continue
        SS.append(dict(id=sid, g=g, lv=n, **line(parse_line(jp, n, where), en)))
    for x in SS:
        gp, bl = gmap[x['g'][0]], blanks_in(x['t'])
        if bl and not gp.get('choices'): err(f'sentence {x["id"]}: has a blank but grammar {gp["id"]} has no choices')
        for t in bl:
            if gp.get('choices') and t['b'] not in gp['choices']:
                err(f'sentence {x["id"]}: blank (({t["b"]})) is not among {gp["id"]} choices {gp["choices"]}')
    for gp in G:
        gp['ex'] = [x['id'] for x in SS if gp['id'] in x['g']]
        if len(gp['ex']) < 2: warn(f'grammar {gp["id"]}: only {len(gp["ex"])} example sentence(s)')
        if gp.get('choices') and not any(blanks_in(x['t']) for x in SS if x['g'][0] == gp['id']):
            warn(f'grammar {gp["id"]}: has choices but no sentence with a blank to drill')
    # stories: reading passages and listening dialogues
    ST, cur = [], None
    for i, raw in enumerate(open(f'{base}/stories.txt', encoding='utf-8'), 1):
        s = raw.rstrip('\n')
        if s.startswith('#') or not s.strip(): continue
        where = f'n{n}/stories.txt:{i}'
        if s.startswith('== '):
            cur = {'id': s[3:].strip(), 'lv': n, 'lines': [], 'qs': []}; ST.append(cur); continue
        if cur is None: err(f'{where}: line before any block'); continue
        m = re.match(r'^(kind|title|en):\s*(.*)$', s)
        if m:
            cur[m.group(1)] = parse_line(m.group(2), n, where) if m.group(1) == 'title' else m.group(2); continue
        m = re.match(r'^(-|[AB]:|q:)\s*(.*)$', s)
        if not m: err(f'{where}: unexpected line'); continue
        tag, body = m.groups()
        parts = [x.strip() for x in body.split(' | ')]
        if tag == 'q:':
            if len(parts) != 3: err(f'{where}: question needs 3 fields'); continue
            opts = [o.strip() for o in parts[2].split(' / ')]
            ok = [j for j, o in enumerate(opts) if o.startswith('*')]
            if len(ok) != 1: err(f'{where}: question needs exactly one *correct option')
            cur['qs'].append(dict(q=line(parse_line(parts[0], n, where), parts[1]),
                                  o=[parse_line(o.lstrip('*'), n, where) for o in opts], a=ok[0] if ok else 0))
        else:
            if len(parts) != 2: err(f'{where}: line needs Japanese | English'); continue
            ln = line(parse_line(parts[0], n, where), parts[1])
            if tag != '-': ln['sp'] = tag[0]
            if blanks_in(ln['t']): err(f'{where}: blanks belong in sentences.txt, not in stories')
            cur['lines'].append(ln)
    for st in ST:
        if st.get('kind') not in ('reading', 'listening'): err(f'story {st["id"]}: kind must be reading or listening')
        if not st['qs']: warn(f'story {st["id"]}: no questions')
    return dict(level=n, grammar=G, sentences=SS, stories=ST)

LV = {n: build_level(n) for n in (5, 4, 3, 2) if os.path.isdir(os.path.join(ROOT, f'content/n{n}'))}

# ids are global: a link, a saved score or an example list can point at any level
ALLG = {}
for c in LV.values():
    for g in c['grammar']:
        if g['id'] in ALLG: err(f'grammar id {g["id"]} is used at N{ALLG[g["id"]]["lv"]} and N{g["lv"]}')
        ALLG[g['id']] = g
for kind in ('sentences', 'stories'):
    seen = {}
    for c in LV.values():
        for x in c[kind]:
            if x['id'] in seen: err(f'{kind[:-1]} id {x["id"]} is used at N{seen[x["id"]]} and N{c["level"]}')
            seen[x['id']] = c['level']
# links to grammar at other levels may point at points not written yet: report them and leave them out
for c in LV.values():
    for g in c['grammar']:
        if 'see' in g:
            miss = [x for x in g['see'] if x not in ALLG]
            for x in miss: warn(f'grammar {g["id"]}: see {x} is not written yet')
            g['see'] = [x for x in g['see'] if x in ALLG and x != g['id']]
            if not g['see']: del g['see']
    for x in c['sentences']:
        for t in x['g'][1:]:
            if t not in ALLG: warn(f'sentence {x["id"]}: grammar tag {t} is not written yet')
        x['g'] = [t for t in x['g'] if t in ALLG]

# a word's example sentences: its own level first, then the nearest levels
used = collections.defaultdict(list)
for c in LV.values():
    for x in c['sentences']:
        for w in words_in(x['t']):
            if x['id'] not in used[w]: used[w].append(x)

# ---------------------------------------------------------------- write
out = os.path.join(ROOT, 'app/data'); os.makedirs(out, exist_ok=True)
VO = []
for v in V:  # fixes can add or reword entries, so decide verb-ness (used to pick quiz distractors) from the final meaning
    if re.match(r'^\(?to ', v['m'].lower()): v['verb'] = 1
    else: v.pop('verb', None)
def rank(v):  # study order inside a level: words used in lessons first, then by how common their kanji are
    ks = [K[c]['f'] or 2500 for c in v['e'] if c in K]
    return (-v['lv'], -len(used.get(v['id'], [])), (sum(ks) / len(ks)) if ks else 1800, v['r'])
for v in sorted(V, key=rank):
    o = {k: v[k] for k in ('id', 'e', 'r', 'm', 'lv', 'g')}
    for k in ('alt', 'ralt'):
        if v.get(k): o[k] = v[k]
    for k in ('suru', 'affix', 'verb', 'xk', 'x'):
        if v.get(k): o[k] = 1
    if used.get(v['id']):
        o['ex'] = [x['id'] for x in sorted(used[v['id']], key=lambda x: (abs(x['lv'] - v['lv']) if v['lv'] > 1 else 0, -x['lv']))[:6]]
    VO.append(o)
sizes = {}
def dump(name, obj):
    txt = json.dumps(obj, ensure_ascii=False, separators=(',', ':'))
    with open(os.path.join(out, name), 'w', encoding='utf-8') as f: f.write(txt)
    sizes[name] = len(txt.encode('utf-8'))
dump('vocab.json', VO)
dump('kanji.json', sorted(K.values(), key=lambda k: (-k['lv'], k['f'] or 9999)))
for n, c in LV.items(): dump(f'n{n}.json', c)
for n in (5, 4, 3, 2):  # a level whose content was removed must not leave a stale file behind
    if n not in LV and os.path.exists(os.path.join(out, f'n{n}.json')): os.remove(os.path.join(out, f'n{n}.json'))
counts = collections.Counter(v['lv'] for v in V); kcounts = collections.Counter(k['lv'] for k in K.values())
meta = dict(
    vocab={**{f'N{l}': counts[l] for l in (5, 4, 3, 2)}, 'extra': counts[1]}, kanji={f'N{l}': kcounts[l] for l in (5, 4, 3, 2)},
    content={f'N{n}': dict(grammar=len(c['grammar']), sentences=len(c['sentences']), stories=len(c['stories'])) for n, c in LV.items()},
    files=sizes,
    checks=dict(errors=len(errors), warnings=len(warns), free_ruby=sum(free_ruby.values())),
    idmap=IDMAP,
    licenses=[
        'Vocabulary: open-anki-jlpt-decks by Jamie Sinclair (MIT), based on JLPT lists by Jonathan Waller, tanos.co.uk (CC BY). JLPT has published no official word lists since 2010, so levels are community estimates.',
        'Kanji: KANJIDIC2 by the Electronic Dictionary Research and Development Group, CC BY-SA 4.0, via kanji-data by David Gouveia. The kanji data file is shared under CC BY-SA 4.0.',
        'Grammar points, sentences, reading passages and dialogues: written for this app.'])
dump('meta.json', meta)
with open(os.path.join(ROOT, 'build-report.txt'), 'w', encoding='utf-8') as f:
    f.write(f'ERRORS ({len(errors)})\n' + '\n'.join(errors) + f'\n\nWARNINGS ({len(warns)})\n' + '\n'.join(warns))
    f.write('\n\nFREE RUBY (reading not derived from vocab; review by hand)\n' + '\n'.join(f'{k} x{c}' for k, c in free_ruby.most_common()))
    f.write('\n\nEXTRA WORDS USED (content/extra-words.tsv)\n' + '  '.join(f'{k} x{c}' for k, c in extra_used.most_common()))
    f.write('\n\nKANJI OUTSIDE THE N5–N2 SET USED IN CONTENT (always shown with furigana)\n' + '  '.join(f'{k} x{c}' for k, c in outside.most_common()))
    f.write(f'\n\nVOCAB NOTES ({len(vnotes)})\n' + '\n'.join(vnotes) + '\n')
print(json.dumps(meta['vocab']), json.dumps(meta['kanji']), json.dumps(meta['content']), f'errors={len(errors)} warnings={len(warns)}')
for e in errors[:80]: print('ERROR', e)
sys.exit(1 if errors else 0)
