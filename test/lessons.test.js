import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { isRightOrder, risesAtEnd, spell, wordOrders } from '../sentence.js';

const root = new URL('../', import.meta.url);
const readJson = path => JSON.parse(readFileSync(new URL(path, root)));
const lessons = readJson('lessons/index.json').map(id => readJson(`lessons/${id}.json`));
const steps = lessons.flatMap(l => l.steps).flatMap(s => s.items ?? [s]).filter(s => s.fa);
const byId = id => steps.find(s => s.id === id);

test('step ids are unique and every step has its clip', () => {
  assert.equal(new Set(steps.map(s => s.id)).size, steps.length);
  for (const s of steps) assert.ok(existsSync(new URL(`audio/${s.audio}.mp3`, root)), s.id);
});

test('words add up to the sentence, and pieces add up to the word', () => {
  for (const s of steps) {
    assert.equal(s.words.map(w => w.fa).join(' '), s.fa.replace('؟', ''), s.id);
    assert.equal(spell(s.words), s.fin.replace('?', ''), s.id);
    for (const w of s.words) {
      if (w.parts.length) assert.equal(w.parts.map(p => p.fin).join(''), w.fin, s.id);
    }
  }
});

test('a question in English is marked as a question in Persian', () => {
  for (const s of steps) {
    const wrapped = /^(How do you say|Say):/.test(s.en);
    const english = wrapped ? s.en.endsWith('??') : s.en.endsWith('?');
    if (english) assert.ok(s.fa.endsWith('؟') && s.fin.endsWith('?'), s.id);
  }
});

test('other word orders use every word exactly once', () => {
  for (const s of steps) {
    const spelled = wordOrders(s).map(spell);
    assert.equal(new Set(spelled).size, spelled.length, s.id);
    for (const order of s.orders ?? []) {
      assert.deepEqual([...order].sort((a, b) => a - b), s.words.map((_, i) => i), s.id);
    }
  }
});

test('the same English never has two answers that reject each other', () => {
  const plain = en => en.replace(/^(How do you say|Say):\s*/, '').replace(/[?.]+$/, '').toLowerCase();
  const prompts = steps.filter(s => s.type !== 'teach');
  for (const a of prompts) {
    for (const b of prompts) {
      if (plain(a.en) === plain(b.en)) assert.ok(isRightOrder(a, b.words), `${a.id} rejects ${b.id}`);
    }
  }
});

test('here and there can go either side of go and come, but words cannot go anywhere', () => {
  const step = byId('l01-18');
  const [want, go, there] = step.words;
  assert.ok(isRightOrder(step, [want, go, there]));
  assert.ok(isRightOrder(step, [want, there, go]));
  assert.ok(!isRightOrder(step, [go, want, there]));
});

test('only yes/no questions are taught with a rising voice', () => {
  assert.ok(risesAtEnd(byId('l05-03')));
  assert.ok(risesAtEnd(byId('l02-11')));
  assert.ok(!risesAtEnd(byId('l05-11')), 'question word');
  assert.ok(!risesAtEnd(byId('l06-27')), 'either/or');
  assert.ok(!risesAtEnd(byId('l01-04')), 'statement');
});
