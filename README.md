# Harf Bezan · حرف بزن

A course in colloquial Persian: build sentences from a few pieces, say them out loud before the answer appears, grammar focused, no memorising lists. The visual layer
colour-codes the pieces (negative / prefix / stem / ending) so the grammar shows up as a pattern.

**[Try it live](https://jkcog.github.io/harf-bezan/)**

<p>
  <img src="docs/screenshots/home.jpg" width="32%" alt="Lesson picker">
  <img src="docs/screenshots/teach.jpg" width="32%" alt="Teach step, colour-coded breakdown">
  <img src="docs/screenshots/prompt.jpg" width="32%" alt="Say-it-first prompt">
</p>

## Run it
    ./serve.sh            # then open http://localhost:8000
    # audio (optional but expected): see udio.py; --sample compares voices first

Static, no build step (plain ES modules).
Flow: teach beat -> say it aloud -> reveal -> "Got it" / "Not yet" (misses come back once at the end).
Settings: sound, build-sentences-from-blocks mode, blur transliteration (progress/settings in localStorage).

Run `npm test` after editing a lesson. It needs no install.

## Lessons
1. I want to… (want / can, go-come-eat, here/there) 2. Who (all persons) 3. Now and tomorrow (present as near future, dāram)
4. Yesterday (past) 5. Questions and requests (intonation, kojā/chi/cherā/key, mīsheh) 6. Must, need and joining sentences (bāyad, vali, chon, va, yā)
Each lessons/lNN.notes.md lists forms the drafter was unsure of: check those with a native speaker before publishing.
Audio: ~247 clips (a few steps use "voice": "farid"); run scripts/generate_audio.py once, it only generates missing files.

## Layout
- `index.html`, `app.js`, `style.css`  the viewer.
- `lessons/index.json` lists lesson ids; `lessons/l01.json`  lesson data. Steps are `teach`, `prompt` or `review`.
- `scripts/generate_audio.py`  edge-tts audio (same voice as noghteh); `--sample` compares Dilara vs Farid.
- `scripts/raise_questions.py`  gives yes/no question clips a rising ending; run it after `generate_audio.py`.
- `sentence.js`  rules about a step (accepted word orders, which questions rise), shared by the viewer and the tests.
- `audio/<step id>.mp3`  generated, keyed by stable step id (never renumber ids once published).
- `scripts/lexicon-audit.mjs`  checks every lesson word against [persian-core](https://github.com/jkcog/persian-core), and fails if any differ. Run `npm install && npm run lexicon-audit`. The live site doesn't need it.

## Conventions
- Colloquial spelling, with ZWNJ in می‌/نمی‌ (so TTS and rendering are right): می‌خوام, not می‌خواهم.
- Transliteration is always persian-core's: ā, ī and ū for long vowels, -eh for a final ه. CI fails if a lesson word differs from it.
- `orders` on a prompt lists other correct word orders as positions in `words`, e.g. `[[0, 2, 1]]`.
- Question marks go on the step's `fa` and `fin`, never on its `words`.
- Morpheme `parts` are shown in transliteration only; Persian script is displayed whole because
  splitting joined letters breaks their shaping.

## Next
1. Run `--sample`, listen, decide on voice(s) and whether any phrases need re-recording.
2. ~~Static viewer~~ done (v0). Ideas: slow audio, spaced repetition across lessons, a progress map.
3. Lesson 2: tense/person swaps (he/she/we) reusing the same slots.
