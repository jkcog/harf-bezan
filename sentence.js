// Rules about a single lesson step. No DOM here, so the tests can import it.

const QUESTION_WORDS = ['کجا', 'کجاست', 'چی', 'چیه', 'چرا', 'کی', 'کیه'];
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
  yeh: 'ه', st: 'ست', esh: 'ش', et: 'ت',
};
// Small sounds that join words. After a consonant, -e isn't written at all.
const LINKS = { '-e': '', '-ye': 'ی', o: 'و', ī: 'ی' };

// Lessons give the pieces of a word in Latin letters only. This finds the same
// pieces in the Persian spelling, in reading order. A word with no pieces, or
// one that doesn't line up, comes back whole.
export function pieces(word) {
  const whole = [{ fa: word.fa, role: 'plain' }];
  let rest = word.fa;
  const parts = word.parts ?? [];
  const at = parts.findIndex(p => p.role === 'stem' || p.role === 'plain');
  if (at < 0) return whole;

  const back = [];
  for (const p of parts.slice(at + 1).reverse()) {
    let fa = p.role === 'link' ? LINKS[p.fin] : ENDINGS[p.fin];
    if (fa == null || !rest.endsWith(fa)) return whole;
    if (fa && rest.at(-fa.length - 1) === ZWNJ) fa = ZWNJ + fa;
    rest = rest.slice(0, rest.length - fa.length);
    back.unshift({ fa, role: p.role });
  }

  const front = [];
  for (const p of parts.slice(0, at)) {
    let fa = FRONT[p.fin];
    if (!fa || !rest.startsWith(fa)) return whole;
    if (rest[fa.length] === ZWNJ) fa += ZWNJ;
    rest = rest.slice(fa.length);
    front.push({ fa, role: p.role });
  }
  if (!rest) return whole;
  return [...front, { fa: rest, role: parts[at].role }, ...back];
}

// The word without my/your/his, it/you on the end, or a joining sound, which is
// the form persian-core lists. ketābo gives ketāb, bebīnamesh gives bebīnam.
export function bare(word) {
  const parts = word.parts ?? [];
  const keep = parts.findLastIndex(p => p.role !== 'link' && !['esh', 'et'].includes(p.fin)) + 1;
  if (!parts.length || keep === parts.length) return { fa: word.fa, fin: word.fin };
  const fa = pieces(word).slice(0, keep).map(p => p.fa).join('');
  return { fa, fin: parts.slice(0, keep).map(p => p.fin).join('') };
}
