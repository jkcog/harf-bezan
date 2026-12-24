// Checks that every lesson word is spelled exactly as persian-core spells it.
// persian-core is the single source: if a spelling is wrong, fix it there.
//
// The builder makes forms persian-core doesn't list yet, so its words are only
// checked when persian-core has them.
//
// Usage: npm install && npm run lexicon-audit
import { readFileSync } from 'node:fs';
import { lookup } from 'persian-core';
import { ROWS, START, build, choose } from '../builder.js';
import { bare } from '../sentence.js';

const read = path => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url)));
const words = new Map(); // "fa|fin" -> { fa, fin, stepIds }

for (const id of read('lessons/index.json')) {
  for (const step of read(`lessons/${id}.json`).steps) {
    for (const item of [step, ...(step.items ?? [])]) {
      for (const { fa, fin } of (item.words ?? []).map(bare)) {
        const key = `${fa}|${fin}`;
        if (!words.has(key)) words.set(key, { fa, fin, stepIds: [] });
        words.get(key).stepIds.push(item.id);
      }
    }
  }
}

let problems = 0;
for (const { fa, fin, stepIds } of words.values()) {
  const spellings = lookup(fa).map(e => e.canonical);
  if (spellings.includes(fin)) continue;
  problems += 1;
  const expected = spellings.length ? `persian-core has ${spellings.join(' or ')}` : 'not in persian-core yet';
  console.log(`${fa} "${fin}": ${expected} (${stepIds.join(', ')})`);
}

const built = new Map();
const tryAll = (choice, [row, ...rest]) => {
  if (!row) { for (const w of build(choice).words) built.set(w.fa, w.fin); return; }
  for (const option of row.options) tryAll(choose(choice, row.key, option), rest);
};
tryAll(START, ROWS);
for (const [fa, fin] of built) {
  const spellings = lookup(fa).map(e => e.canonical);
  if (!spellings.length || spellings.includes(fin)) continue;
  problems += 1;
  console.log(`${fa} "${fin}": persian-core has ${spellings.join(' or ')} (builder.js)`);
}

console.log(`${words.size + built.size} words checked, ${problems} to fix`);
process.exitCode = problems ? 1 : 0;
