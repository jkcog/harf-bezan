// The sentences behind "Build your own". No DOM here, so the tests can import it.

const MI = 'می\u200c';

export const PEOPLE = ['I', 'you', 'she/he', 'we', 'you all', 'they'];

// Endings per person, as [Persian, transliteration].
const AFTER_CONSONANT = [['م', 'am'], ['ی', 'ī'], ['ه', 'eh'], ['یم', 'īm'], ['ین', 'īn'], ['ن', 'an']];
const AFTER_VOWEL = [['م', 'm'], ['ی', 'y'], ['د', 'd'], ['یم', 'ym'], ['ین', 'yn'], ['ن', 'n']];
const PAST = [['م', 'am'], ['ی', 'ī'], null, ['یم', 'īm'], ['ین', 'īn'], ['ن', 'an']];

const FIRST = {
  want: { now: ['خوا', 'khā', AFTER_VOWEL], before: ['خواست', 'khāst', PAST] },
  can: { now: ['تون', 'tūn', AFTER_CONSONANT], before: ['تونست', 'tūnest', PAST] },
};

const THEN = {
  go: { front: 'be', stem: ['ر', 'r', AFTER_CONSONANT], after: ['اونجا', 'ūnjā'], en: 'go there' },
  come: { front: 'bi', stem: ['یا', 'yā', AFTER_VOWEL], after: ['اینجا', 'īnjā'], en: 'come here' },
  eat: { front: 'bo', stem: ['خور', 'khor', AFTER_CONSONANT], en: 'eat' },
  speak: { front: 'be', stem: ['زن', 'zan', AFTER_CONSONANT], before: ['حرف', 'harf'], en: 'speak' },
};

export const ROWS = [
  { key: 'who', label: 'who', options: PEOPLE, lesson: 'l02' },
  { key: 'does', label: 'do', options: ['do', 'don’t'] },
  { key: 'first', label: 'first', options: ['want', 'can', 'must'] },
  { key: 'then', label: 'then', options: Object.keys(THEN) },
  { key: 'when', label: 'when', options: ['now', 'before'], lesson: 'l04' },
];

export const START = { who: 'I', does: 'do', first: 'want', then: 'go', when: 'now' };

// Which lesson teaches an option. null means lesson 1 covers it.
export function taughtIn(row, option) {
  if (option === START[row.key]) return null;
  if (option === 'must') return 'l06';
  return row.lesson ?? null;
}

const word = parts => ({ fa: parts.map(p => p.fa).join(''), fin: parts.map(p => p.fin).join(''), parts });
const plain = ([fa, fin]) => word([{ fa, fin, role: 'plain' }]);
const ending = pair => (pair ? [{ fa: pair[0], fin: pair[1], role: 'ending' }] : []);

function firstWord({ first, when }, person, not) {
  if (first === 'must') {
    return word([...(not ? [{ fa: 'ن', fin: 'na', role: 'neg' }] : []), { fa: 'باید', fin: 'bāyad', role: 'stem' }]);
  }
  const [fa, fin, endings] = FIRST[first][when];
  return word([
    ...(not ? [{ fa: 'ن', fin: 'ne', role: 'neg' }] : []),
    { fa: MI, fin: 'mī', role: 'prefix' },
    { fa, fin, role: 'stem' },
    ...ending(endings[person]),
  ]);
}

function english({ who, first, then, when }, person, not) {
  const third = person === 2;
  const verb = {
    want: when === 'before' ? (not ? 'didn’t want to' : 'wanted to')
      : not ? `${third ? 'doesn’t' : 'don’t'} want to` : `${third ? 'wants' : 'want'} to`,
    can: when === 'before' ? (not ? 'couldn’t' : 'could') : not ? 'can’t' : 'can',
    must: not ? 'mustn’t' : 'must',
  }[first];
  const subject = who[0].toUpperCase() + who.slice(1);
  return `${subject} ${verb} ${THEN[then].en}`;
}

function note({ who, first, when }, person) {
  if (first === 'must') return 'bāyad never changes, so only the second verb says who. Its past works differently.';
  if (when === 'before') {
    return person === 2
      ? 'In the past, she/he has no ending on the first verb. The second verb stays as it was.'
      : 'Only the first verb moves to the past. The second stays as it was.';
  }
  return `“${who}” is said twice. Both endings move together.`;
}

export function build(choice) {
  const person = PEOPLE.indexOf(choice.who);
  const not = choice.does !== 'do';
  const { front, stem: [fa, fin, endings], before, after } = THEN[choice.then];
  const words = [
    firstWord(choice, person, not),
    ...(before ? [plain(before)] : []),
    word([{ fa: 'ب', fin: front, role: 'prefix' }, { fa, fin, role: 'stem' }, ...ending(endings[person])]),
    ...(after ? [plain(after)] : []),
  ];
  return {
    words,
    fa: words.map(w => w.fa).join(' '),
    fin: words.map(w => w.fin).join(' '),
    en: english(choice, person, not),
    note: note(choice, person),
  };
}

// "must" has no simple past, so picking it brings the sentence back to now.
export function choose(choice, key, option) {
  const nextChoice = { ...choice, [key]: option };
  if (nextChoice.first === 'must') nextChoice.when = 'now';
  return nextChoice;
}

export function choices() {
  let all = [START];
  for (const row of ROWS) all = all.flatMap(c => row.options.map(o => ({ ...c, [row.key]: o })));
  return all.filter(c => c.first !== 'must' || c.when === 'now');
}

// she/he-don’t-want-go-now becomes built/she-dont-want-go-now
export const clipName = c =>
  `built/${ROWS.map(r => c[r.key].replace('/he', '').replace('’', '').replace(' ', '-').toLowerCase()).join('-')}`;
