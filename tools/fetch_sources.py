#!/usr/bin/env python3
"""Refresh the vendored source data in sources/ from upstream. Run rarely, then rebuild and review
build-report.txt: vocab-fixes.json matches entries by expression|reading, so upstream edits can
make a fix stop matching (the build reports that as an error).

  sources/jlpt/n{5,4,3,2}.csv   open-anki-jlpt-decks (MIT)
  sources/kanji/kanjidic.json   KANJIDIC2 fields only (CC BY-SA 4.0), jouyou + JLPT kanji
Usage: python3 -I tools/fetch_sources.py
"""
import json, os, urllib.request
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
JLPT = 'https://raw.githubusercontent.com/jamsinclair/open-anki-jlpt-decks/main/src/{}.csv'
KANJI = 'https://raw.githubusercontent.com/davidluzgouveia/kanji-data/master/kanji.json'
def get(url): return urllib.request.urlopen(url, timeout=60).read()
if __name__ == '__main__':
    for l in ('n5', 'n4', 'n3', 'n2'):
        open(os.path.join(ROOT, f'sources/jlpt/{l}.csv'), 'wb').write(get(JLPT.format(l)))
    kd = json.loads(get(KANJI))
    keep = {}
    for ch, d in kd.items():
        if d.get('grade') or d.get('jlpt_new'):
            # only KANJIDIC-derived fields; the WaniKani fields in kanji-data are not redistributed
            keep[ch] = {k: d.get(k) for k in ('strokes', 'grade', 'freq', 'jlpt_new', 'meanings', 'readings_on', 'readings_kun')}
    with open(os.path.join(ROOT, 'sources/kanji/kanjidic.json'), 'w', encoding='utf-8') as f:
        json.dump(keep, f, ensure_ascii=False, separators=(',', ':'), sort_keys=True)
    print(len(keep), 'kanji')
