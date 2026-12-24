import assert from 'node:assert/strict';
import test from 'node:test';
import { report } from '../report.js';

const lesson = { id: 'l07', title: 'It is', steps: [{ id: 'l07-01', fa: 'خوب', fin: 'khūb' }, { id: 'l07-02', fa: 'خوبه', fin: 'khūbeh' }] };
const all = l => l.steps;

test('notes list only what needs a look, and count the rest', () => {
  const text = report([lesson], { 'l07-01': { said: 'fine' }, 'l07-02': { said: 'odd', note: 'I say khūbe' } }, all);
  assert.equal(text, 'l07 It is: 2 checked, 1 to look at\n- l07-02 خوبه (khūbeh): odd. I say khūbe');
});

test('says so when nothing was checked', () => {
  assert.equal(report([lesson], {}, all), 'Nothing checked yet.');
});
