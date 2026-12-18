# Kotoba Line — Japanese from JLPT N5 to N2

A browser app: kana, spaced-repetition flashcards (FSRS-6), seven games, grammar lessons with drills and
spaced grammar review, graded reading, listening dialogues and speaking practice, on a rail-journey theme
(stations, a daily ticket, eki stamps). Home shows the level's grammar stations as a railway map, and Rin,
a little train car with a face, reacts on result screens. No framework, no build step for the app itself:
`app/` is static files (ES modules + JSON) that any static host can serve.

Four designs, switched in Settings > Design; the screens, lessons and progress are the same in all of them:

| Design | Look | Home's map |
|---|---|---|
| Sunset Pop (default) | warm clay buttons, rounded type | 3D toy railway island |
| Manga | ink outlines, screentone, speech bubbles, an answer burst | ink line map |
| Pixel Quest | retro game windows and pixel type, square-wave sounds | the 3D island drawn at a third of the resolution |
| Paper Craft | cut paper, washi tape, textbook handwriting | layered paper landscape |

Study text (cards, questions, sentences) stays in a plain textbook font in every design.

Which learning techniques it uses, and the research behind each one: [docs/LEARNING.md](docs/LEARNING.md).

| Level | Words | Grammar points | Example sentences | Readings + dialogues |
|---|---|---|---|---|
| N5 | 739 | 41 | 150 | 9 |
| N4 | 669 | 87 | 266 | 10 |
| N3 | 2,105 | 95 | 285 | 10 |
| N2 | 1,723 | 108 | 324 | 10 |

## The consistency rule
There is one table per kind of thing, and every module reads from it:

| Table | Built from | Used by |
|---|---|---|
| `app/data/vocab.json` | JLPT word lists + `content/vocab-fixes.json` (+ `content/extra-words.tsv`) | flashcards, all games, dictionary, word pop-ups, sentence tokens |
| `app/data/kanji.json` | KANJIDIC2 (JLPT N5–N2 kanji) | kanji grid, kanji cards, furigana "auto" mode |
| `app/data/n5.json` … `n2.json` | `content/n5/*.txt` … `content/n2/*.txt` | grammar, drills, Particle/Grammar Pop, Sentence Builder, reading, listening, speaking |

* Sentences are written in a token notation (`{食べる:食べ}ます`). The build resolves every token to a
  vocab entry and derives the furigana from that entry's reading, so a word can't be read one way in a
  flashcard and another way in a story. Kanji outside a token fails the build.
* Grammar titles, patterns, notes and drill choices use the same notation, so their kanji are checked too.
* Grammar examples are not written in the grammar file: every sentence tagged with a grammar id becomes
  that point's example, so the lesson and its drill show the same sentences.
* Progress is one record per item (`S.items[wordId]`). Flashcards, games, reading questions and
  speaking all write to that same record.
* Games never offer a wrong answer that is also right: distractors with the same reading, spelling
  or any shared English gloss are excluded.
* Audio speaks the kanji text, except words whose kanji have several readings (明日, 何, 一日 …):
  those are sent as our reading, so the voice matches the furigana.

## Build and run
```
python3 -I tools/build.py          # sources/ + content/ -> app/data/*.json and build-report.txt; exits 1 on any error
python3 -m http.server -d app 8000 # then open http://localhost:8000
node tests/smoke.mjs               # optional: headless play-through of every module (needs Playwright)
node tools/render_assets.mjs       # optional: re-render the 3D icons and Rin into app/img as WebP (needs Playwright)
FORMAT=png OUT=/tmp/art node tools/render_assets.mjs && python3 tools/skin_art.py /tmp/art
                                   # optional: remake the Manga, Pixel Quest and Paper Craft pictures in app/img/<design>/
```
Each design is a stylesheet scoped by `html[data-skin]`: `app/css/look.css` (Sunset Pop) and
`app/css/skin-manga.css`, `skin-pixel.css`, `skin-paper.css`; `app/js/skin.js` lists them. `look.css` is scoped
with `tools/scope_css.py`, which wraps selectors in `:where()` so their specificity does not change. A new kind
of element needs a look in each design; until it has one it shows the plain base style from `app/css/app.css`.
Home's 3D map loads three.js r170 from cdn.jsdelivr.net, pinned in `app/index.html`'s import map. Without
WebGL 2, or when the download fails, Home shows a flat SVG map of the same line instead. The smoke test
takes `WEBGL=1` (software WebGL) and `THREE=<local three.module.min.js>` to cover the 3D path offline, and
`SKIN=clay|manga|pixel|paper` to run in one design (it also switches designs once in Settings).
The source word and kanji lists are vendored in `sources/` so a build is reproducible offline.
`tools/fetch_sources.py` refreshes them from upstream.

`build-report.txt` lists every error and warning, every hand-set reading (`[四人|よにん]`), the extra words
and kanji outside the N5–N2 set that content uses (always shown with furigana), and words whose kanji are
above the word's level.

## Writing content
Each level is a folder `content/n<level>/` with `grammar.txt`, `sentences.txt` and `stories.txt`; the build
and the app pick up any level that has one. The notation is described at the top of `content/n5/sentences.txt`:

| Write | Means |
|---|---|
| `{食べる:食べ}ます` | the word 食べる, written 食べ here; the reading comes from the word table |
| `{事:こと}` | a kanji word written in kana |
| `{何@なに}` | one of a word's listed readings |
| `[四時\|よじ]` | a hand-set reading (number + counter); every one is listed in the report |
| `((は))`, `((に{対する:対し}て))` | what a drill blanks out; it must be one of the grammar point's `choices` |

* A sentence's first grammar tag is the point it teaches (and that a blank tests) and must be at the
  sentence's level; more tags may point at any level. `see:` in a grammar point links related points at any
  level. Links to points that aren't written yet are reported and left out, so levels can be written in any order.
* Grammar, sentence and story ids are unique across all levels.
* Words the content needs but the lists lack go in `content/extra-words.tsv` (shown as "Extra", not in any deck).
* Content uses words from its own level or easier ones; a harder word is reported (`uses 届く (N3) in N4 content`).
* Numbers and counters: the build fails when a number + counter would be read wrongly from the parts
  (九時 is くじ: write `{九@く}{～時}`; 一週間: `[一|いっ]{～週間}`; 三つ is one word, `{三つ}`).
* Japanese text takes full-width `？` and `！`; ASCII `?`/`!` after Japanese fails the build.
* Drills: every blank must be one of the point's `choices`, and every other choice must be wrong in that
  blank (wrong in meaning is fine, since the drill shows the English). Near-synonyms are never each other's
  distractors; where a second blank would be ambiguous, a sentence has one.
* Dialogues: speaker `A` is a woman (main voice) and `B` a man (second voice); questions call them
  女の人 and 男の人.
* Grammar points sit in sections: a `# ---- name` line starts one, and each section is a station on the
  level's line in the app. A point before the first section line fails the build.

## Fixing the word list
`content/vocab-fixes.json` holds every correction to the community list, applied in order: `drop`, `set`,
`add`, `kana` (normally written in kana; the kanji spelling is kept), `merge` (one word listed twice) and
`prefer` (default reading of an expression with several). Entries name a word by its source-list key.
Word ids come from that key, so a fix never orphans saved progress; when ids do change, `meta.idmap` tells the
app where saved progress moves. `python3 -I tools/audit_vocab.py 3 2` lists entries worth a human look.

## Sources and licences
* Vocabulary: [open-anki-jlpt-decks](https://github.com/jamsinclair/open-anki-jlpt-decks) (MIT), from
  Jonathan Waller's JLPT lists (tanos.co.uk, CC BY). JLPT has published no official lists since 2010,
  so levels are community estimates.
* Kanji: KANJIDIC2 © EDRDG, CC BY-SA 4.0, via [kanji-data](https://github.com/davidluzgouveia/kanji-data).
  Only KANJIDIC fields are used (no WaniKani fields). `sources/kanji/kanjidic.json` and `app/data/kanji.json`
  are CC BY-SA 4.0; see `sources/kanji/LICENSE.md`.
* Grammar, sentences, readings, dialogues: written for this project.
* 3D: [three.js](https://threejs.org) r170 (MIT), loaded from jsDelivr. The icons, Rin and the railway are
  modelled in code in `app/js/toy3d.js`; the PNGs in `app/img/` are rendered from it.
* No licence has been chosen for the app code yet.

## Speech
* Text to speech: the browser's `speechSynthesis` with a Japanese voice. Quality depends on the device
  (Chrome/Edge/Safari usually have one; some Linux/Android setups don't).
* Speech to text: the Claude artifact's `dictation` capability when it runs on claude.ai in Chromium or the
  desktop app, else the browser's `SpeechRecognition` when hosted elsewhere, else self-rating.
