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
