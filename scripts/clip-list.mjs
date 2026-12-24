// Lists the clips the course still needs, in the form persian-core's voice reads.
//
//   node scripts/clip-list.mjs > clips.json
//   python ../persian-core/voice/speak.py --list clips.json audio/
//
// Add --all to list every clip, including the ones that already exist.
import { existsSync, readFileSync } from 'node:fs';
import { choices, build, clipName } from '../builder.js';
import { isQuestion } from '../sentence.js';

const root = new URL('../', import.meta.url);
const read = path => JSON.parse(readFileSync(new URL(path, root)));
const all = process.argv.includes('--all');

// A hyphen marks an ending the voice shouldn't stress. Words with a piece in
// front (mī-, be-, na-) are stressed on that piece.
function spoken(word) {
  const stem = word.parts.findIndex(p => p.role === 'stem');
  if (stem !== 0) return word.fin;
  const [first, ...rest] = word.parts;
  return rest.length ? `${first.fin}-${rest.map(p => p.fin.replace('-', '')).join('')}` : word.fin;
}

const clip = (id, words, question) => ({
  id,
  fa: words.map(w => w.fa).join(' '),
  say: words.map(spoken).join(' ') + (question ? '?' : ''),
  verbs: words.filter(w => ['prefix', 'neg'].includes(w.parts[0]?.role)).map(w => w.fin),
});

const clips = [];
for (const id of read('lessons/index.json')) {
  for (const step of read(`lessons/${id}.json`).steps.flatMap(s => s.items ?? [s])) {
    clips.push(clip(step.audio, step.words, isQuestion(step)));
  }
}
for (const choice of choices()) clips.push(clip(clipName(choice), build(choice).words, false));

console.log(JSON.stringify(clips.filter(c => all || !existsSync(new URL(`audio/${c.id}.mp3`, root))), null, 1));
