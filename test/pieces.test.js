import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { PEOPLE, ROWS, START, build, choose, taughtIn } from '../builder.js';
import { pieces } from '../sentence.js';

const read = path => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url)));
const lessons = read('lessons/index.json').map(id => read(`lessons/${id}.json`));
const words = lessons.flatMap(l => l.steps).flatMap(s => [s, ...(s.items ?? [])]).flatMap(s => s.words ?? []);

const choices = [];
for (const who of ROWS[0].options)
  for (const does of ROWS[1].options)
    for (const first of ROWS[2].options)
      for (const then of ROWS[3].options)
        for (const when of ROWS[4].options)
          if (first !== 'must' || when === 'now') choices.push({ who, does, first, then, when });

test('every lesson word splits into the same pieces in Persian as in Latin letters', () => {
  for (const w of words) {
    const split = pieces(w);
    assert.equal(split.map(p => p.fa).join(''), w.fa);
    if (w.parts.length) assert.deepEqual(split.map(p => p.role), w.parts.map(p => p.role), w.fin);
  }
});

test('a word that does not line up is left whole', () => {
  const word = { fa: 'برم', parts: [{ fin: 'mī', role: 'prefix' }, { fin: 'r', role: 'stem' }] };
  assert.deepEqual(pieces(word), [{ fa: 'برم', role: 'plain' }]);
});

test('built sentences spell words the way the lessons do', () => {
  const taught = new Map(words.map(w => [w.fa, w.fin]));
  let shared = 0;
  for (const choice of choices) {
    for (const w of build(choice).words) {
      if (!taught.has(w.fa)) continue;
      shared += 1;
      assert.equal(w.fin, taught.get(w.fa), w.fa);
    }
  }
  assert.ok(shared > 200);
});

test('every choice gives a different sentence', () => {
  assert.equal(new Set(choices.map(c => `${build(c).fa}|${build(c).en}`)).size, choices.length);
});

test('sentences read correctly', () => {
  const say = change => { const s = build({ ...START, ...change }); return [s.fa, s.fin, s.en]; };
  assert.deepEqual(say({ does: 'don’t' }), ['نمی‌خوام برم اونجا', 'nemīkhām beram ūnjā', 'I don’t want to go there']);
  assert.deepEqual(say({ who: 'she/he', first: 'can', when: 'before', then: 'speak' }), ['می‌تونست حرف بزنه', 'mītūnest harf bezaneh', 'She/he could speak']);
  assert.deepEqual(say({ who: 'they', does: 'don’t', first: 'must', then: 'eat' }), ['نباید بخورن', 'nabāyad bokhoran', 'They mustn’t eat']);
});

test('must goes back to now', () => {
  assert.equal(choose({ ...START, when: 'before' }, 'first', 'must').when, 'now');
});

test('the opening sentence only needs lesson 1', () => {
  for (const row of ROWS) assert.equal(taughtIn(row, START[row.key]), null);
  assert.equal(PEOPLE.length, 6);
});
