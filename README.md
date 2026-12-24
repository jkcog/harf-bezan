# Harf Bezan · حرف بزن

A course in colloquial Persian: build sentences from a few pieces, say them out loud before the answer appears, grammar focused, no memorising lists. The visual layer
colour-codes the pieces (negative / prefix / stem / ending) so the grammar shows up as a pattern.

**[Try it live](https://jkcog.github.io/harf-bezan/)**

<p>
  <img src="docs/screenshots/home.jpg" width="32%" alt="Home page: the words harf bezan with the be- piece in blue, and three variations">
  <img src="docs/screenshots/teach.jpg" width="32%" alt="A lesson step with each piece of the sentence coloured">
  <img src="docs/screenshots/listen.jpg" width="32%" alt="A hands-free lesson, showing the answer as it is spoken">
</p>

## Run it
    ./serve.sh            # then open http://localhost:8000

Static, no build step (plain ES modules).
Settings: sound, build-sentences-from-blocks mode, blur transliteration (progress/settings in localStorage).

Run `npm test` after editing a lesson. It needs no install.

## Lessons
The course follows the Michel Thomas idea: a small set of pieces, added one at a time, that combine into almost anything. Nothing is set to memorise. Every lesson reuses the ones before it.

1. I want to… 2. Who is it? 3. Now and tomorrow 4. Yesterday 5. Questions and requests 6. Must, need and joining sentences
7. It is, it isn't, it was 8. I have, I need, I like 9. This, that, it and you 10. Speak, work, think, call 11. My friend, our house 12. If, when and that

`lessons/lNN.notes.md` lists forms to check with a native speaker. **Lessons 7 to 12 have not been checked by one yet.** To get them checked, send someone `check.html` (https://jkcog.github.io/harf-bezan/check.html). They go through a lesson, mark what sounds odd or wrong, and copy their notes back to you.

## Ways to use it
- **On screen:** hear a new piece, say it, then build sentences before the answer appears.
- **Record yourself:** an option in settings. It plays your answer next to the right one, and keeps nothing.
- **Hands free:** one recording per lesson. A teacher asks in English, leaves a gap to answer, then the Persian is said twice. It plays with the phone locked, and can be downloaded.
- **Warm-up:** sentences come back after 1, 3, 7, 16 and 35 days. Missed ones come back at once.
- **Build your own sentence:** 240 sentences, all with sound.
- It works offline after the first visit (`sw.js`), and can be added to a phone's home screen. Phones keep the recordings they have played, so change `CACHE` in `sw.js` whenever a recording is replaced.

## Sound
| What | Voice | Made by |
| --- | --- | --- |
| Lessons 1 to 6 | Dilara, from edge-tts | `scripts/generate_audio.py` |
| Lessons 7 to 12, and the builder | Piper `fa_IR-ganji_adabi` | `scripts/clip-list.mjs`, then persian-core's `voice/speak.py` |
| Hands-free lessons | The clips above, with Piper `en_GB-cori-high` as the teacher | `scripts/make_tracks.py` |

persian-core's voice reads the Latin spelling, not the Persian script, so it can't guess a vowel wrong. Run `scripts/raise_questions.py` after making clips, so yes/no questions rise at the end. A real recording can replace any clip: save it as `audio/<step id>.mp3` and run `make_tracks.py` again.

## Layout
- `index.html`, `app.js`, `style.css`, `fonts/`: the app. `sw.js` and `manifest.webmanifest` make it work offline.
- `lessons/index.json` lists the lessons, and `lessons/lNN.json` holds each one. Steps are `teach`, `prompt` or `review`.
- `sentence.js`: rules about a step (accepted word orders, which questions rise, the pieces of a word).
- `builder.js`: the sentences behind "Build your own", and which lesson unlocks each option.
- `warmup.js`: which sentences are due.
- `audio/<step id>.mp3`: one clip per step. Never renumber an id once it's published.
- `scripts/lexicon-audit.mjs`: checks every lesson word against [persian-core](https://github.com/jkcog/persian-core), and fails if any differ. Run `npm install && npm run lexicon-audit`. The live site doesn't need it.

## Conventions
- Colloquial spelling, with ZWNJ in می‌/نمی‌ (so TTS and rendering are right): می‌خوام, not می‌خواهم.
- Transliteration is always persian-core's: ā, ī and ū for long vowels, -eh for a final ه. CI fails if a lesson word differs from it.
- `orders` on a prompt lists other correct word orders as positions in `words`, e.g. `[[0, 2, 1]]`.
- Question marks go on the step's `fa` and `fin`, never on its `words`.
- Lessons give `parts` in Latin letters. Roles are `neg`, `prefix`, `stem`, `ending` (who, whose, it, is) and `link` (the small sounds that join words: -e, -ye, -o, -ī).
- `pieces()` in `sentence.js` finds the same pieces in the Persian spelling, so both can be coloured. Letters stay joined because every piece shares one font and only the colour changes.

## Look
- Colour is only for grammar: red for not, blue for mī- and be-, orange for who, green for the small sounds that join words. Everything else is black or white.
- Square corners, no shadows. Progress is drawn with the diamond dots of Persian letters.
- Small orange text on white uses the darker `--ending-small`, because the bright orange is too pale to read.
- Fonts are in `fonts/`: Vazirmatn 900 for Persian, Barlow Semi Condensed 400 and 600 for Latin. Both use the Open Font License.
