# Kotoba Line — Japanese from JLPT N5 to N2

A browser app: kana, spaced-repetition flashcards, five games, grammar lessons with drills,
graded reading, listening dialogues and speaking practice. No framework, no build step for the
app itself: `app/` is static files (ES modules + JSON) that any static host can serve.

## The consistency rule
There is one table per kind of thing, and every module reads from it:

| Table | Built from | Used by |
|---|---|---|
| `app/data/vocab.json` | JLPT word lists + `content/vocab-fixes.json` | flashcards, all games, dictionary, word pop-ups, sentence tokens |
| `app/data/kanji.json` | KANJIDIC2 (JLPT N5–N2 kanji) | kanji grid, kanji cards, furigana "auto" mode |
| `app/data/n5.json` | `content/n5/*.txt` | grammar, drills, Particle Pop, Sentence Builder, reading, listening, speaking |

* Sentences are written in a token notation (`{食べる:食べ}ます`). The build resolves every token to a
  vocab entry and derives the furigana from that entry's reading, so a word can't be read one way in a
  flashcard and another way in a story. Kanji outside a token fails the build.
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
```
The source word and kanji lists are vendored in `sources/` so a build is reproducible offline.
`tools/fetch_sources.py` refreshes them from upstream.

`build-report.txt` lists every warning: words whose kanji are above the word's level, kanji outside the
N5–N2 set (always shown with furigana) and every hand-set reading (`[四人|よにん]`) for review.

## Adding a level (N4 next)
1. Create `content/n4/grammar.txt`, `sentences.txt`, `stories.txt` in the same format as N5.
2. In `tools/build.py`, call `build_level(4)` and write `n4.json`; in `app/js/core.js` load it into `D.lv[4]`.
3. Run the build until it reports 0 errors. Words above the content's level are warnings.

## Sources and licences
* Vocabulary: [open-anki-jlpt-decks](https://github.com/jamsinclair/open-anki-jlpt-decks) (MIT), from
  Jonathan Waller's JLPT lists (tanos.co.uk, CC BY). JLPT has published no official lists since 2010,
  so levels are community estimates.
* Kanji: KANJIDIC2 © EDRDG, CC BY-SA 4.0, via [kanji-data](https://github.com/davidluzgouveia/kanji-data).
  Only KANJIDIC fields are used (no WaniKani fields). `sources/kanji/kanjidic.json` and `app/data/kanji.json`
  are CC BY-SA 4.0; see `sources/kanji/LICENSE.md`.
* Grammar, sentences, readings, dialogues: written for this project.
* No licence has been chosen for the app code yet.

## Speech
* Text to speech: the browser's `speechSynthesis` with a Japanese voice. Quality depends on the device
  (Chrome/Edge/Safari usually have one; some Linux/Android setups don't).
* Speech to text: the Claude artifact's `dictation` capability when it runs on claude.ai in Chromium or the
  desktop app, else the browser's `SpeechRecognition` when hosted elsewhere, else self-rating.
