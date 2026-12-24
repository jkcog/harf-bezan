import assert from 'node:assert/strict';
import test from 'node:test';
import { SIZE, due, pick, record } from '../warmup.js';

const DAY = 86400000;
const steps = Array.from({ length: 12 }, (_, i) => ({ id: `s${i}`, fa: `sentence ${i}` }));

test('a sentence never tried is not due', () => {
  assert.deepEqual(due({}, steps, 0), []);
});

test('right answers come back later each time, and a miss comes back now', () => {
  let boxes = record({}, 's0', true, 0);
  assert.equal(due(boxes, steps, DAY - 1).length, 0);
  assert.equal(due(boxes, steps, DAY).length, 1);
  boxes = record(boxes, 's0', true, DAY);
  assert.equal(due(boxes, steps, 3 * DAY).length, 0);
  assert.equal(due(boxes, steps, 4 * DAY).length, 1);
  assert.equal(due(record(boxes, 's0', false, 0), steps, 0).length, 1);
});

test('missed sentences come first, and a warm-up stays short', () => {
  let boxes = {};
  for (const s of steps) boxes = record(boxes, s.id, true, 0);
  boxes = record(boxes, 's7', false, 0);
  const picked = pick(boxes, steps, 2 * DAY);
  assert.equal(picked[0].id, 's7');
  assert.equal(picked.length, SIZE);
});

test('the same sentence in two lessons is asked once', () => {
  const twins = [{ id: 'a', fa: 'x' }, { id: 'b', fa: 'x' }];
  const boxes = record(record({}, 'a', false, 0), 'b', false, 0);
  assert.equal(due(boxes, twins, 0).length, 1);
});
