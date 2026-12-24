// Chooses the sentences for a warm-up. No DOM here, so the tests can import it.
//
// Each sentence sits in a box. Getting it right moves it up a box, so it comes
// back later. Missing it sends it back to the start.

const DAY = 24 * 60 * 60 * 1000;
const DAYS = [0, 1, 3, 7, 16, 35];
export const SIZE = 8;

export function record(boxes, id, right, now = Date.now()) {
  const box = right ? Math.min(DAYS.length - 1, (boxes[id]?.box ?? 0) + 1) : 0;
  return { ...boxes, [id]: { box, due: now + DAYS[box] * DAY } };
}

// Everything due, the most overdue first, and never the same sentence twice.
export function due(boxes, steps, now = Date.now()) {
  const seen = new Set();
  return steps
    .filter(s => boxes[s.id]?.due <= now)
    .sort((a, b) => boxes[a.id].box - boxes[b.id].box || boxes[a.id].due - boxes[b.id].due)
    .filter(s => !seen.has(s.fa) && seen.add(s.fa));
}

export const pick = (boxes, steps, now) => due(boxes, steps, now).slice(0, SIZE);
