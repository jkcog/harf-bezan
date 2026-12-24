// Rules about a single lesson step. No DOM here, so the tests can import it.

const QUESTION_WORDS = ['کجا', 'چی', 'چرا', 'کی'];
const EITHER_OR = 'یا';

export const isQuestion = step => step.fa.endsWith('؟');

// Only yes/no questions end on a rise. Questions with a question word mostly
// fall, and either/or questions are waiting on a native speaker's answer.
export function risesAtEnd(step) {
  if (!isQuestion(step)) return false;
  const words = step.fa.replace('؟', '').split(' ');
  return !words.some(w => w === EITHER_OR || QUESTION_WORDS.includes(w));
}

// `orders` lists other correct word orders as positions in `words`, so a
// spelling change never has to be repeated there.
export function wordOrders(step) {
  return [step.words, ...(step.orders ?? []).map(order => order.map(i => step.words[i]))];
}

export const spell = words => words.map(w => w.fin).join(' ');

export function isRightOrder(step, built) {
  return wordOrders(step).some(words => spell(words) === spell(built));
}

// ---------- pieces of a word ----------
const ZWNJ = '\u200c';
const FRONT = { ne: 'ن', na: 'ن', mī: 'می', mi: 'می', be: 'ب', bi: 'ب', bo: 'ب' };
const ENDINGS = {
  am: 'م', m: 'م', ī: 'ی', y: 'ی', d: 'د', eh: 'ه',
  īm: 'یم', ym: 'یم', īn: 'ین', yn: 'ین', an: 'ن', n: 'ن',
};

// Lessons give the pieces of a word in Latin letters only. This finds the same
// pieces in the Persian spelling, in reading order. A word with no pieces, or
// one that doesn't line up, comes back whole.
export function pieces(word) {
  const whole = [{ fa: word.fa, role: 'plain' }];
  let rest = word.fa;
  const front = [];
  const back = [];
  let stem = null;
  for (const p of word.parts ?? []) {
    if (p.role === 'stem' || p.role === 'plain') { stem = p; continue; }
    if (p.role === 'ending') {
      const fa = ENDINGS[p.fin];
      if (!fa || !rest.endsWith(fa)) return whole;
      rest = rest.slice(0, -fa.length);
      back.push({ fa, role: p.role });
      continue;
    }
    let fa = FRONT[p.fin];
    if (!fa || !rest.startsWith(fa)) return whole;
    if (rest[fa.length] === ZWNJ) fa += ZWNJ;
    rest = rest.slice(fa.length);
    front.push({ fa, role: p.role });
  }
  if (!stem || !rest) return whole;
  return [...front, { fa: rest, role: stem.role }, ...back];
}
