# How Kotoba Line teaches, and the evidence behind it

The short version: no technique makes Japanese fast. The research shows how to lose less of what you study, and that is what the app is built around. The app's **Learn → How Kotoba Line teaches** page has the same content in plain language.

## What the evidence supports, and what the app does with it

| Technique | What the research found | What the app does |
|---|---|---|
| **Spaced repetition** | Spacing out practice beats massed practice for second-language learning across 48 experiments ([Kim & Webb 2022](https://eld.bl.uk/catalog/100152978253_0x000001), *Language Learning* 72(1)). | Flashcards, kanji and grammar points are scheduled with **FSRS-6**, which models each item's memory and shows it when recall is predicted to fall to the target (90% by default; 85–95% in Progress). |
| **A better scheduler than SM-2** | On 9,999 Anki collections (≈350 million reviews), FSRS-6 predicted recall better than SM-2 for 99.6% of users ([Expertium benchmark](https://expertium.github.io/Benchmark.html)). | `app/js/core.js` implements FSRS-6 with its published default weights; old SM-2 records are converted on first review. Grade buttons show the interval each grade would give. |
| **Retrieval practice with feedback** | Testing beat restudying (g = 0.50); recall tests beat recognition tests (0.61 vs 0.29); feedback raised the effect (0.73 vs 0.39) ([Rowland 2014](https://pubmed.ncbi.nlm.nih.gov/25150680/), *Psychological Bulletin*). | Cards ask for the answer first. **Type it** mode checks a typed reading (romaji or kana), and **Hear & Type** is dictation. Every game miss now shows the right answer and, for grammar, which point the sentence practises, and waits for **Next**. |
| **Guessing before you're taught** | Making a wrong guess and then seeing the answer improved later memory compared with studying the answer straight away ([Potts & Shanks 2014](https://discovery-pp.ucl.ac.uk/id/eprint/1399515), *JEP: General*). | New cards say "have a guess". An undrilled grammar point offers **Try it first**: three questions before the lesson, which don't count against the point. |
| **Successive relearning** | Practising each item until it is recalled correctly, and repeating that in later spaced sessions, raised course exam results by about a letter grade ([Rawson, Dunlosky & Sciartelli 2013](https://www.retrievalpractice.org/archive/2018/successive-relearning), *Educational Psychology Review*). | A missed card returns in the same session; a missed point in **Grammar review** returns once at the end of the session. Both then come back on later days. |
| **Blocked first, interleaved later** | For Spanish verb endings, interleaved practice beat blocked practice when the rules were introduced first and practice ran over two sessions (d = .53 and .79), but not when interleaving started on the first day ([Pan et al. 2019](https://sc-pan.github.io/pdf/PTLOR_2019W.pdf), *Journal of Educational Psychology*). | A **drill** practises one point. A drill at 70% or better puts the point into **Grammar review**, which mixes due points together, one sentence each, in spaced sessions. 80% clears a station point. |
| **Knowing the words before reading** | Readers reach adequate comprehension at about 95% of a text's words known and good comprehension at 98% ([Laufer & Ravenhorst-Kalovski 2010](https://nflrc.hawaii.edu/rfl/item/206), *Reading in a Foreign Language*). | Each reading and dialogue shows the share of its words you know, with marks at 95% and 98%, and **Learn the N new words first** turns the unknown ones into a flashcard set. Only dictionary words count (particles do not), so the figure is strict. |
| **Shadowing after understanding** | In a one-month class study, shadowing improved listening only for the group that shadowed after studying the text's words and meaning ([Hamada 2014](https://jalt-publications.org/tlt/articles/3537-effectiveness-pre-and-post-shadowing-improving-listening-comprehension-skills), *The Language Teacher*; no control group). | **Shadow it** appears after a story's questions are answered and plays each line, in the right voice, for you to repeat and check. |
| **Hearing new sound contrasts** | Training with many talkers taught Japanese listeners the English r/l contrast, with gains that carried over to new voices and lasted months (Lively, Pisoni, Yamada, Tohkura & Yamada 1994, *JASA*). For Japanese vowel length the evidence is weaker: training with fast sentences helped only on slow speech ([Hirata et al. 2006](https://www.isca-archive.org/interspeech_2006/hirata06_interspeech.html)). | **Sound Twins**: minimal pairs found in the word lists (long vowel, ー or small っ only, such as いえ/いいえ, まち/マッチ), played in varied voices and speeds, with **Hear both** after each answer. It is a short warm-up, not a core method. |
| **Gamification** | Small positive effects on learning (g = .49), motivation (.36) and behaviour (.25); game fiction helped behaviour most ([Sailer & Homner 2020](https://link.springer.com/article/10.1007/s10648-019-09498-w), *Educational Psychology Review*). | Rewards hang on a rail-journey story: grammar sections are **stations** on each level's line, the day's three quests are a **ticket** that gets punched, milestones and cleared stations earn **eki stamps**, XP sets a **rail rank**. There is no leaderboard. |

## What the app still can't do

- **Talk with you.** Conversation with people is where speaking and listening grow fastest. Use the app to build the words and grammar for it.
- **Native-speaker review.** Every sentence and story was written by Claude and checked by the build for consistency, not by a native speaker.
- **Audio quality.** All audio is the device's text-to-speech. Pitch accent and some readings can be off, and quality differs between devices.
- **Speech scoring.** The speaking check compares recognised text with the sentence. It catches missing words, not pronunciation detail.

## Where it lives in the code

- Scheduler: `app/js/core.js` (FSRS-6, `review`, `practice`, `queue`).
- Typed recall and romaji input: `app/js/study.js` (`readingMatches`, `romajiToKana`).
- Games, miss feedback, Sound Twins pairs: `app/js/games.js` (`blankQ`, `buildQ`, `twinPairs`).
- Pretests, grammar review, coverage, shadowing, the method page: `app/js/learn.js`.
- Stations, quests, stamps, ranks, celebrations: `app/js/fun.js`; sounds: `app/js/sfx.js` (synthesised, no audio files).
- Station names come from `# ---- ` section lines in each level's `content/n*/grammar.txt`; the build fails if a point sits outside a section.
