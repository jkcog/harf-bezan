// Harf Bezan: say it first, then reveal. No build step; serve this folder statically.

import { ROWS, START, build, choose, clipName, taughtIn } from './builder.js';
import { isQuestion, isRightOrder, pieces, risesAtEnd, spell, wordOrders } from './sentence.js';
import { due, pick, record } from './warmup.js';

const app = document.getElementById('app');
const status = document.getElementById('status');

const h = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    e.append(kid.nodeType ? kid : document.createTextNode(kid));
  }
  return e;
};

// ---------- persistence ----------
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
};
const settings = Object.assign({ blurFin: false, assemble: true, sound: true, record: false }, store.get('hb_settings', {}));
const saveSettings = () => store.set('hb_settings', settings);

// ---------- audio ----------
let current = null;
let audioMissing = false;

function stopAudio() { if (current) { current.pause(); current = null; } window.speechSynthesis?.cancel(); }

const hasPersianVoice = () => (window.speechSynthesis?.getVoices?.() ?? []).some(v => v.lang?.toLowerCase().startsWith('fa'));

function speak(fa) {
  const u = new SpeechSynthesisUtterance(fa);
  u.lang = 'fa-IR';
  speechSynthesis.speak(u);
}

function play(step) {
  if (!settings.sound || !step?.audio) return;
  stopAudio();
  const a = new Audio(`audio/${step.audio}.mp3`);
  current = a;
  const fallback = () => {
    if (current !== a) return;
    if (hasPersianVoice()) speak(step.fa);
    else if (!audioMissing) {
      audioMissing = true;
      render();
    }
  };
  a.addEventListener('error', fallback, { once: true });
  a.play().catch(() => { /* autoplay blocked or file missing: error handler covers missing */ });
}

// ---------- hearing yourself ----------
// Optional. Records one answer at a time, keeps it in memory only, and plays it
// next to the right one. Nothing is saved or sent.
const voice = { recorder: null, take: null, refused: false };

const canRecord = () => Boolean(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);

function dropTake() {
  if (voice.recorder?.state === 'recording') voice.recorder.stop();
  if (voice.take) URL.revokeObjectURL(voice.take);
  voice.recorder = null;
  voice.take = null;
}

async function startTake() {
  stopAudio();
  dropTake();
  try {
    const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
    const recorder = new MediaRecorder(mic);
    const bits = [];
    recorder.ondataavailable = e => bits.push(e.data);
    recorder.onstop = () => {
      mic.getTracks().forEach(t => t.stop());
      if (voice.recorder !== recorder) return;
      voice.recorder = null;
      voice.take = URL.createObjectURL(new Blob(bits, { type: recorder.mimeType }));
      render();
    };
    voice.recorder = recorder;
    recorder.start();
  } catch {
    voice.refused = true;
  }
  render();
}

// Yours first, then the course's, so the difference is easy to hear.
function compare(step) {
  stopAudio();
  const mine = new Audio(voice.take);
  current = mine;
  mine.addEventListener('ended', () => { if (current === mine) play(step); }, { once: true });
  mine.play().catch(() => {});
}

function recordButton() {
  if (!settings.record) return null;
  if (!canRecord()) return h('p', { class: 'note' }, 'This browser can’t record.');
  if (voice.refused) return h('p', { class: 'note' }, 'The microphone is turned off for this page. Allow it in your browser to record yourself.');
  if (voice.recorder) return h('button', { class: 'text', 'data-key': 'record', onclick: () => voice.recorder.stop() }, 'Recording. Tap to stop');
  return h('button', { class: 'text', 'data-key': 'record', onclick: startTake }, voice.take ? 'Record it again' : 'Record yourself');
}

// ---------- state ----------
const S = {
  view: 'home',      // home | step | done | builder | piece | listen
  lessons: [],
  lesson: null,
  queue: [],
  i: 0,
  phase: 'think',    // think | revealed
  total: 0,
  completed: new Set(),
  missed: new Set(),
  vocab: [],
  bank: [], built: [], hint: false, solvedByBuild: false,
  choice: { ...START },
  register: 'spoken',
  back: null,
  warmup: false,
  track: null,       // the lesson being listened to
  cue: -1,
};

async function load() {
  const ids = await (await fetch('lessons/index.json')).json();
  S.lessons = await Promise.all(ids.map(async id => (await fetch(`lessons/${id}.json`)).json()));
  render();
}

function flatten(lesson) {
  const q = [];
  for (const s of lesson.steps) {
    if (s.type === 'review') {
      q.push({ type: 'interlude', id: s.id, say: s.say });
      s.items.forEach(it => q.push({ ...it, type: 'prompt' }));
    } else q.push(s);
  }
  return q;
}

// Every sentence the course asks for, for finding clips and warm-ups.
const allSteps = () => S.lessons.flatMap(flatten).filter(s => s.fa);
const dueNow = () => due(store.get('hb_boxes', {}), allSteps());

function startWarmup() {
  const steps = pick(store.get('hb_boxes', {}), allSteps()).map(s => ({ ...s, type: 'prompt' }));
  begin({ title: 'Warm-up', steps }, true);
}

const startLesson = lesson => begin(lesson, false);

function begin(lesson, warmup) {
  S.lesson = lesson;
  S.warmup = warmup;
  S.queue = flatten(lesson);
  S.total = S.queue.filter(s => s.type !== 'interlude').length;
  S.completed = new Set();
  S.missed = new Set();
  const seen = new Map();
  for (const s of S.queue) for (const w of s.words || []) seen.set(w.fin, w);
  S.vocab = [...seen.values()];
  S.i = 0;
  S.view = 'step';
  enterStep();
  render();
  autoplayIfTeach();
}

function enterStep() {
  dropTake();
  S.phase = 'think'; S.hint = false; S.built = []; S.solvedByBuild = false;
  const step = S.queue[S.i];
  if (step?.type === 'prompt') {
    const answer = step.words.map(w => w.fin);
    const extra = S.vocab.filter(w => !answer.includes(w.fin)).sort(() => Math.random() - 0.5).slice(0, 2);
    const bank = [...step.words, ...extra].map((w, k) => ({ ...w, k }));
    for (let t = 0; t < 10; t++) {
      bank.sort(() => Math.random() - 0.5);
      if (bank.map(b => b.fin).join() !== answer.join()) break;
    }
    S.bank = bank;
  }
}

function autoplayIfTeach() { const s = S.queue[S.i]; if (s?.type === 'teach') play(s); }

function next() {
  stopAudio();
  S.i++;
  if (S.i >= S.queue.length) { finish(); return; }
  enterStep();
  render();
  autoplayIfTeach();
  window.scrollTo(0, 0);
}

function finish() {
  S.view = 'done';
  if (S.warmup) { render(); return; }
  const done = store.get('hb_done', {});
  done[S.lesson.id] = { at: Date.now(), missed: S.missed.size, total: S.total };
  store.set('hb_done', done);
  render();
}

function rate(step, good) {
  // The second go at a missed sentence doesn't count: it was only just shown.
  if (!step.retry) store.set('hb_boxes', record(store.get('hb_boxes', {}), step.id, good));
  if (good) S.completed.add(step.id);
  else {
    S.missed.add(step.id);
    if (!step.retry) S.queue.push({ ...step, retry: true });
  }
  next();
}

// ---------- views ----------
const HUB = 'https://jkcog.github.io/persian-resources/';
const go = view => () => { stopAudio(); dropTake(); leaveTrack(); S.view = view; render(); window.scrollTo(0, 0); };

function openPiece() {
  stopAudio();
  S.back = { view: S.view, y: window.scrollY };
  S.view = 'piece';
  render();
  window.scrollTo(0, 0);
}

function closePiece() {
  const { view, y } = S.back;
  S.view = view;
  render();
  window.scrollTo(0, y);
}

// Persian with each piece in its colour. The coloured spans are hidden from
// screen readers, which would read the letters one group at a time.
function persian(words, { question = false, tag = 'p', cls = '' } = {}) {
  return h(tag, { class: `fa ${cls}`, lang: 'fa', dir: 'rtl' },
    h('span', { class: 'sr' }, words.map(w => w.fa + (w.pause ? '،' : '')).join(' ') + (question ? '؟' : '')),
    h('span', { 'aria-hidden': 'true' }, words.map((w, n) => [
      n ? ' ' : null,
      h('span', { class: 'w' },
        (w.parts?.[0]?.fa ? w.parts : pieces(w)).map(p => h('span', { class: `is-${p.role}` }, p.fa)),
        w.pause ? '،' : null,
        question && n === words.length - 1 ? '؟' : null),
    ])));
}

const show = e => e.currentTarget.classList.add('show');
const blurred = () => (settings.blurFin ? ' blur' : '');

function latin(words, { question = false, cls = '' } = {}) {
  return h('p', { class: `fin ${cls}${blurred()}`, onclick: show }, words.map((w, n) => [
    n ? ' ' : null,
    h('span', { class: 'w' }, w.parts?.length ? w.parts.map(p => h('span', { class: `is-${p.role}` }, p.fin)) : w.fin),
    w.pause ? ',' : null,
    question && n === words.length - 1 ? '?' : null,
  ]));
}

function diamonds(filled, total, label) {
  return h('div', { class: 'diamonds', role: 'img', 'aria-label': label },
    Array.from({ length: total }, (_, n) => h('i', { class: n < filled ? 'on' : '' })));
}

function toggle(label, key, after) {
  return h('label', {},
    h('input', { type: 'checkbox', 'data-key': `set-${key}`, ...(settings[key] ? { checked: true } : {}), onchange: e => { settings[key] = e.target.checked; saveSettings(); after?.(); } }),
    label);
}

function settingsBar() {
  return h('div', { class: 'settings' },
    toggle('Play sound', 'sound', () => stopAudio()),
    toggle('Build sentences from blocks', 'assemble', () => render()),
    toggle('Blur the Latin letters', 'blurFin', () => render()),
    toggle('Record my answers, so I can compare', 'record', () => render()));
}

function top(name, right) {
  return h('div', { class: 'top' },
    h('h1', { class: 'sr' }, `Harf Bezan, ${name}`),
    h('p', {}, h('button', { class: 'text', onclick: go('home') }, 'harf bezan'), ` / ${name}`),
    right ?? null);
}

const listenBtn = step => h('button', { class: 'plain', onclick: () => play(step) }, 'Listen');

// ---------- home ----------
const p = (fa, fin, role) => ({ fa, fin, role });
const HARF = { fa: 'حرف', fin: 'harf', parts: [] };
// `fit` is the width of the phrase in ems, so it can fill the line exactly.
const FORMS = [
  { en: 'speak', fit: 3.6, word: [p('ب', 'be', 'prefix'), p('زن', 'zan', 'stem')] },
  { en: 'don’t speak', fit: 3.6, word: [p('ن', 'na', 'neg'), p('زن', 'zan', 'stem')] },
  { en: 'I speak', fit: 4.7, word: [p('می\u200c', 'mī', 'prefix'), p('زن', 'zan', 'stem'), p('م', 'am', 'ending')] },
  { en: 'let’s speak', fit: 4.2, word: [p('ب', 'be', 'prefix'), p('زن', 'zan', 'stem'), p('یم', 'īm', 'ending')] },
].map(f => ({ en: f.en, fit: f.fit, words: [HARF, { fa: f.word.map(x => x.fa).join(''), fin: f.word.map(x => x.fin).join(''), parts: f.word }] }));
const order = [0, 1, 2, 3];

function swap(n) {
  [order[0], order[n]] = [order[n], order[0]];
  render();
  const { words, en } = FORMS[order[0]];
  status.textContent = `${spell(words)} means ${en}`;
}

function hero() {
  const main = FORMS[order[0]];
  return h('header', { class: 'hero' },
    h('h1', { class: 'sr', 'data-focus': true, tabindex: '-1' }, 'Harf Bezan'),
    h('div', { class: 'giant', style: `--fit: ${main.fit}` }, persian(main.words)),
    h('div', { class: 'swap' },
      h('p', { class: 'lead' }, h('strong', {}, spell(main.words)), ` means ${main.en}.`, h('br'), 'Now change one piece.'),
      h('div', { class: 'forms' }, order.slice(1).map((f, i) =>
        h('button', { class: 'form', 'data-key': `form-${i}`, onclick: () => swap(i + 1) },
          h('span', { class: 'mean' }, FORMS[f].en, h('small', {}, spell(FORMS[f].words))),
          persian(FORMS[f].words, { tag: 'span' }))))));
}

function homeView() {
  const done = store.get('hb_done', {});
  const nextLesson = S.lessons.findIndex(l => !done[l.id]);
  const started = Object.keys(done).length > 0;
  const cta = nextLesson < 0
    ? h('button', { class: 'primary', onclick: go('builder') }, 'Build your own sentence')
    : h('button', { class: 'primary', onclick: () => startLesson(S.lessons[nextLesson]) },
      started ? `Start lesson ${nextLesson + 1}` : 'Say your first sentence');
  const finished = S.lessons.filter(l => done[l.id]).length;
  const waiting = dueNow().length;
  return h('div', { class: 'page' },
    hero(),
    h('div', { class: 'cta' }, cta,
      waiting ? h('button', { class: 'plain', onclick: startWarmup }, `Warm up first: ${Math.min(waiting, 8)} ${waiting === 1 ? 'sentence' : 'sentences'}`) : null),
    h('section', {},
      h('div', { class: 'heading' }, h('h2', {}, 'Lessons'), diamonds(finished, S.lessons.length, `${finished} of ${S.lessons.length} lessons finished`)),
      h('ol', { class: 'lessons' }, S.lessons.map((l, n) => h('li', {},
        h('button', { class: 'lesson', onclick: () => startLesson(l) },
          h('span', { class: 'num' }, n + 1),
          h('span', { class: 'about' }, h('strong', {}, l.title), h('span', {}, l.goal)),
          done[l.id] ? h('span', { class: 'score' }, `${done[l.id].total - done[l.id].missed} of ${done[l.id].total} right first time`) : null),
        h('button', { class: 'ear', 'aria-label': `Listen to lesson ${n + 1}, hands free`, onclick: () => openTrack(l) }, 'Listen'))))),
    h('section', {},
      h('h2', {}, 'Between lessons'),
      h('div', { class: 'more' },
        h('button', { onclick: () => openTrack(S.lessons[Math.max(0, nextLesson < 0 ? 0 : nextLesson)]) }, h('strong', {}, 'Listen and answer, hands free'), h('span', {}, 'For a walk or the washing-up. You hear the English, answer in the gap, then hear the Persian. It keeps going with your screen off.')),
        h('button', { onclick: go('builder') }, h('strong', {}, 'Build your own sentence'), h('span', {}, 'Change who, what and when, and watch the pieces move.')),
        h('button', { onclick: openPiece }, h('strong', {}, 'The two jobs of be-'), h('span', {}, 'It gives orders, and it follows want, can and must.')))),
    h('section', {},
      h('h2', {}, 'What the colours mean'),
      h('ul', { class: 'key' },
        h('li', {}, h('b', { class: 'is-neg' }, 'ne-'), 'not'),
        h('li', {}, h('b', { class: 'is-prefix' }, 'mī-'), 'it happens'),
        h('li', {}, h('b', { class: 'is-prefix' }, 'be-'), 'it’s wanted, or ordered'),
        h('li', {}, h('b', { class: 'is-stem' }, 'zan'), 'the verb itself'),
        h('li', {}, h('b', { class: 'is-ending' }, '-am'), 'who'),
        h('li', {}, h('b', { class: 'is-link' }, '-e'), 'joins two words')),
      settingsBar()),
    h('footer', {}, h('a', { href: HUB }, 'More free Persian tools')));
}

// ---------- lesson ----------
function glosses(step) {
  const words = step.words.filter(w => w.parts.some(x => x.gloss));
  if (!words.length) return null;
  return h('div', { class: `glosses${blurred()}`, onclick: show }, words.map(w =>
    h('div', { class: 'w' }, w.parts.map(x => {
      const inside = [h('b', { class: `is-${x.role}` }, x.fin), h('span', {}, x.gloss)];
      return ['be', 'bi', 'bo'].includes(x.fin) && x.role === 'prefix'
        ? h('button', { class: 'piece', 'aria-label': `${x.fin}: more about this piece`, onclick: e => { e.stopPropagation(); openPiece(); } }, inside)
        : h('div', { class: 'piece' }, inside);
    }))));
}

function answer(step) {
  const question = isQuestion(step);
  return h('div', { class: 'answer', role: 'group', 'aria-label': 'Answer', 'data-focus': S.phase === 'revealed', tabindex: '-1' },
    persian(step.words, { question, cls: 'big' }),
    latin(step.words, { question }));
}

function otherOrder(step) {
  const other = wordOrders(step)[1];
  if (!other) return null;
  return h('div', { class: 'also' },
    h('p', {}, 'Also right'),
    persian(other, { question: isQuestion(step) }),
    latin(other, { question: isQuestion(step) }));
}

const voiceTip = step => (risesAtEnd(step) ? h('p', { class: 'note' }, 'It’s a question, so let your voice rise at the end.') : null);

function stepTop() {
  const n = S.lessons.indexOf(S.lesson) + 1;
  const name = S.warmup ? 'warm-up' : `lesson ${n}`;
  const done = S.completed.size;
  return h('div', {},
    top(name, h('p', { 'aria-hidden': 'true' }, `${done} of ${S.total}`)),
    diamonds(Math.floor(12 * done / S.total), 12, `${done} of ${S.total} done`));
}

function teachView(step) {
  return h('div', { class: 'step' },
    step.say ? h('p', { class: 'say' }, step.say) : null,
    answer(step),
    h('h2', { 'data-focus': true, tabindex: '-1' }, step.en),
    voiceTip(step),
    glosses(step),
    step.note ? h('p', { class: 'note' }, step.note) : null,
    h('div', { class: 'actions' }, listenBtn(step),
      h('button', { class: 'primary', onclick: () => { S.completed.add(step.id); next(); } }, 'I said it')));
}

function interludeView(step) {
  return h('div', { class: 'step' },
    h('h2', { class: 'shout' }, 'Your turn'),
    h('p', { class: 'say', 'data-focus': true, tabindex: '-1' }, step.say),
    h('div', { class: 'actions' }, h('button', { class: 'primary', onclick: next }, 'Start')));
}

async function reveal(step, byBuild) {
  if (voice.recorder) {
    const { recorder } = voice;
    await new Promise(done => { recorder.addEventListener('stop', done, { once: true }); recorder.stop(); });
  }
  S.phase = 'revealed'; S.solvedByBuild = !!byBuild;
  render();
  play(step);
}

function checkBuild(step, slots) {
  if (isRightOrder(step, S.built.map(k => S.bank.find(b => b.k === k)))) { reveal(step, true); return; }
  status.textContent = 'Not that order. Try again.';
  slots.classList.add('wrong');
  slots.addEventListener('animationend', () => { S.built = []; render(); }, { once: true });
}

function block(w, attrs) {
  return h('button', { ...attrs, class: `block ${attrs.class ?? ''}` }, persian([w], { tag: 'span' }), h('small', {}, w.fin));
}

function blocks(step) {
  const slots = h('div', { class: 'slots' },
    S.built.length ? S.built.map(k => block(S.bank.find(b => b.k === k), { onclick: () => { S.built = S.built.filter(x => x !== k); render(); } }))
      : h('p', {}, 'Say it out loud, then tap the words in order.'));
  const full = S.built.length === step.words.length;
  return {
    full,
    slots,
    view: h('div', {}, slots, h('div', { class: 'bank' }, S.bank.map(w => block(w, {
      class: S.built.includes(w.k) ? 'used' : '',
      disabled: S.built.includes(w.k) || full,
      onclick: () => { S.built.push(w.k); render(); },
    })))),
  };
}

const ask = step => step.en.replace(/^How do you say:\s*/i, '').replace(/^Say:\s*/i, '').replace(/\?\??$/, isQuestion(step) ? '?' : '');

function promptView(step) {
  if (S.phase === 'revealed') {
    return h('div', { class: 'step' },
      S.solvedByBuild ? h('p', { class: 'prompt' }, 'That’s right.') : null,
      answer(step),
      h('h2', {}, ask(step)),
      voiceTip(step),
      otherOrder(step),
      voice.take ? h('button', { class: 'text', onclick: () => compare(step) }, 'Hear yourself, then the answer') : null,
      glosses(step),
      h('div', { class: 'actions' }, listenBtn(step),
        h('button', { class: 'again', title: 'Press N', onclick: () => rate(step, false) }, 'Not yet'),
        h('button', { class: 'good primary', title: 'Press Enter', onclick: () => rate(step, true) }, 'Got it')));
  }
  const b = settings.assemble ? blocks(step) : null;
  return h('div', { class: 'step' },
    h('p', { class: 'prompt' }, step.retry ? 'Once more, in Persian' : 'Say it in Persian'),
    h('h2', { class: 'shout', 'data-focus': true, tabindex: '-1' }, ask(step)),
    b ? b.view : h('p', {}, 'Say it out loud, then check.'),
    recordButton(),
    step.hint ? (S.hint ? h('p', { class: 'note' }, step.hint) : h('button', { class: 'text', onclick: () => { S.hint = true; render(); } }, 'Give me a hint')) : null,
    h('div', { class: 'actions' },
      h('button', { class: b?.full ? 'plain' : 'primary', onclick: () => reveal(step, false) }, 'Show me'),
      b?.full ? h('button', { class: 'primary', onclick: () => checkBuild(step, b.slots) }, 'Check') : null));
}

function warmDone() {
  const left = dueNow().length;
  return h('div', { class: 'step' },
    h('h1', { class: 'shout', 'data-focus': true, tabindex: '-1' }, 'You’re warmed up'),
    h('p', { class: 'say' }, `${S.total - S.missed.size} of ${S.total} right first time.${S.missed.size ? ' The ones you missed will come back sooner.' : ''}`),
    h('div', { class: 'actions' },
      h('button', { class: left ? 'plain' : 'primary', onclick: go('home') }, 'Home'),
      left ? h('button', { class: 'primary', onclick: startWarmup }, `${Math.min(left, 8)} more`) : null));
}

function doneView() {
  if (S.warmup) return warmDone();
  const first = S.total - S.missed.size;
  const n = S.lessons.indexOf(S.lesson);
  const after = S.lessons[n + 1];
  const finished = S.lessons.filter(l => store.get('hb_done', {})[l.id]).length;
  return h('div', { class: 'step' },
    diamonds(finished, S.lessons.length, `${finished} of ${S.lessons.length} lessons finished`),
    h('h1', { class: 'shout', 'data-focus': true, tabindex: '-1' }, `You finished “${S.lesson.title}”`),
    h('p', { class: 'say' }, `${first} of ${S.total} right first time.`),
    h('div', { class: 'more' },
      h('button', { onclick: go('builder') }, h('strong', {}, 'Build your own sentence'), h('span', {}, 'Change one piece at a time, using what you just learned.')),
      h('button', { onclick: () => openTrack(S.lesson) }, h('strong', {}, 'Hear it hands free'), h('span', {}, 'The same lesson as a recording, with gaps for you to answer.')),
      h('button', { onclick: () => startLesson(S.lesson) }, h('strong', {}, 'Do this lesson again'))),
    h('div', { class: 'actions' },
      h('button', { class: 'plain', onclick: go('home') }, 'Home'),
      after ? h('button', { class: 'primary', onclick: () => startLesson(after) }, `Start lesson ${n + 2}`) : null));
}

// ---------- listen and answer ----------
// One long recording per lesson, so the phone can lock and it carries on. `cues`
// says which sentence is playing, and whether its answer has been heard yet.
const tape = new Audio();
tape.preload = 'metadata';
let cues = [];

function leaveTrack() {
  if (!S.track) return;
  store.set('hb_tape', { ...store.get('hb_tape', {}), [S.track.id]: tape.ended ? 0 : tape.currentTime });
  tape.pause();
  S.track = null;
}

async function openTrack(lesson) {
  stopAudio();
  leaveTrack();
  S.track = lesson;
  S.view = 'listen';
  S.cue = -1;
  cues = [];
  tape.src = `audio/listen/${lesson.id}.mp3`;
  const from = store.get('hb_tape', {})[lesson.id] ?? 0;
  if (from > 5) tape.addEventListener('loadedmetadata', () => { tape.currentTime = from; }, { once: true });
  render();
  window.scrollTo(0, 0);
  const about = await fetch(`audio/listen/${lesson.id}.json`).then(r => r.json()).catch(() => null);
  if (S.track !== lesson) return;
  cues = about?.cues ?? [];
  followTape();
  if ('mediaSession' in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({ title: `${S.lessons.indexOf(lesson) + 1}. ${lesson.title}`, artist: 'Harf Bezan' });
    const does = { play: () => tape.play(), pause: () => tape.pause(), previoustrack: () => hop(-1), nexttrack: () => hop(1) };
    for (const [name, fn] of Object.entries(does)) navigator.mediaSession.setActionHandler(name, fn);
  }
}

// Where each sentence starts, so back and next move a whole sentence.
const starts = () => cues.filter(c => c[2] !== 'answer').map(c => c[0]);

function hop(way) {
  const now = tape.currentTime;
  const to = way > 0 ? starts().find(t => t > now + 0.2) : starts().findLast(t => t < now - 2.5) ?? 0;
  if (to != null) tape.currentTime = to;
}

function followTape() {
  const at = cues.findLastIndex(c => c[0] <= tape.currentTime + 0.05);
  if (S.view === 'listen' && at !== S.cue) { S.cue = at; render(); }
  const bar = app.querySelector('.tape progress');
  if (bar && tape.duration) bar.value = tape.currentTime / tape.duration;
}
tape.addEventListener('timeupdate', followTape);
for (const e of ['play', 'pause', 'ended']) tape.addEventListener(e, () => { if (S.view === 'listen') render(); });
window.addEventListener('pagehide', () => { if (S.track) store.set('hb_tape', { ...store.get('hb_tape', {}), [S.track.id]: tape.currentTime }); });

const minutes = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function listenView() {
  const n = S.lessons.indexOf(S.track);
  const after = S.lessons[n + 1];
  const [, id, part] = cues[S.cue] ?? [];
  const step = id && allSteps().find(s => s.id === id);
  const heard = step && part === 'answer';
  return h('div', { class: 'step' },
    top(`lesson ${n + 1}, hands free`, h('p', {}, tape.duration ? minutes(tape.duration) : '')),
    h('div', { class: 'tape' },
      h('progress', { max: 1, value: tape.duration ? tape.currentTime / tape.duration : 0, 'aria-label': 'How far through the recording you are' })),
    h('div', { class: 'stage' },
      tape.ended ? h('h2', { class: 'shout' }, `That’s lesson ${n + 1}`)
        : heard ? [persian(step.words, { question: isQuestion(step), cls: 'big' }), latin(step.words, { question: isQuestion(step) }), h('p', { class: 'say' }, ask(step))]
          : step && part === 'ask' ? [h('p', { class: 'prompt' }, 'Say it in Persian'), h('h2', { class: 'shout' }, ask(step))]
            : step ? h('h2', { class: 'shout' }, step.en)
              : [h('h2', { class: 'shout', 'data-focus': true, tabindex: '-1' }, S.track.title),
                h('p', { class: 'say' }, 'Answer out loud in every gap. If nothing comes, wait and you’ll hear it.')]),
    h('div', { class: 'actions deck' },
      h('button', { class: 'plain', 'data-key': 'back', onclick: () => hop(-1) }, 'Back one'),
      h('button', { class: 'primary', 'data-key': 'play', onclick: () => (tape.paused ? tape.play().catch(() => { status.textContent = 'This recording would not play.'; }) : tape.pause()) }, tape.paused ? 'Play' : 'Pause'),
      h('button', { class: 'plain', 'data-key': 'next', onclick: () => hop(1) }, 'Next one')),
    h('div', { class: 'more' },
      after ? h('button', { onclick: () => openTrack(after).then(() => tape.play()).catch(() => {}) }, h('strong', {}, `Lesson ${n + 2}`), h('span', {}, after.title)) : null,
      h('a', { href: `audio/listen/${S.track.id}.mp3`, download: `Harf Bezan ${n + 1}.mp3` }, h('strong', {}, 'Download it'), h('span', {}, 'An ordinary mp3, for any player.'))));
}

// ---------- build your own ----------
let clips = null;

// Some built sentences are in a lesson too. Those use the lesson's clip.
function clipFor(fa) {
  if (!clips) {
    clips = new Map();
    for (const l of S.lessons) for (const s of flatten(l)) if (s.audio && !clips.has(s.fa)) clips.set(s.fa, s);
  }
  return clips.get(fa);
}

function builderView() {
  const done = store.get('hb_done', {});
  const s = build(S.choice);
  const clip = clipFor(s.fa) ?? { fa: s.fa, audio: clipName(S.choice) };
  const locked = (row, option) => { const id = taughtIn(row, option); return id && !done[id] ? id : null; };
  const opened = Boolean(done.l01);
  const number = id => S.lessons.findIndex(l => l.id === id) + 1;

  return h('div', { class: 'step' },
    top('build your own'),
    persian(s.words, { cls: 'big' }),
    latin(s.words),
    h('h2', { 'data-focus': true, tabindex: '-1' }, s.en),
    opened ? null : h('p', { class: 'note' }, 'Finish lesson 1 first, and these pieces will be yours to change.'),
    h('div', { class: 'grid' }, ROWS.map(row => {
      const waiting = row.options.map(o => locked(row, o)).find(Boolean);
      return h('div', { class: 'row', role: 'group', 'aria-label': row.label },
        h('span', { class: 'name' }, row.label),
        h('div', { class: 'options' },
          row.options.filter(o => !locked(row, o)).map(o => {
            const on = S.choice[row.key] === o;
            const off = !opened || (row.key === 'when' && o === 'before' && S.choice.first === 'must');
            const role = row.key === 'who' ? 'ending' : row.key === 'does' && o !== 'do' ? 'neg' : 'stem';
            return h('button', {
              class: `option${on ? ` on on-${role}` : ''}`, 'aria-pressed': String(on), disabled: off && !on, 'data-key': `${row.key}-${o}`,
              onclick: () => {
                stopAudio();
                S.choice = choose(S.choice, row.key, o);
                render();
                const now = build(S.choice);
                status.textContent = `${now.en}. ${now.fin}`;
              },
            }, o);
          }),
          waiting && opened ? h('span', { class: 'later' }, `more after lesson ${number(waiting)}`) : null));
    })),
    h('p', { class: 'note' }, s.note),
    h('div', { class: 'actions' },
      listenBtn(clip),
      opened ? null : h('button', { class: 'primary', onclick: () => startLesson(S.lessons[0]) }, 'Start lesson 1')));
}

// ---------- be- ----------
const v = (...parts) => ({ fa: parts.map(x => x.fa).join(''), fin: parts.map(x => x.fin).join(''), parts });
const mi = p('می\u200c', 'mī', 'prefix');
const BE = {
  spoken: [
    { en: 'I want to go', words: [v(mi, p('خوا', 'khā', 'stem'), p('م', 'm', 'ending')), v(p('ب', 'be', 'prefix'), p('ر', 'r', 'stem'), p('م', 'am', 'ending'))] },
    { en: 'I can come', words: [v(mi, p('تون', 'tūn', 'stem'), p('م', 'am', 'ending')), v(p('ب', 'bi', 'prefix'), p('یا', 'yā', 'stem'), p('م', 'm', 'ending'))] },
    { en: 'I must eat', words: [v(p('باید', 'bāyad', 'stem')), v(p('ب', 'bo', 'prefix'), p('خور', 'khor', 'stem'), p('م', 'am', 'ending'))] },
  ],
  written: [
    { en: 'I want to go', words: [v(mi, p('خواه', 'khāh', 'stem'), p('م', 'am', 'ending')), v(p('ب', 'be', 'prefix'), p('رو', 'rav', 'stem'), p('م', 'am', 'ending'))] },
    { en: 'I can come', words: [v(mi, p('توان', 'tavān', 'stem'), p('م', 'am', 'ending')), v(p('ب', 'bi', 'prefix'), p('یای', 'yāy', 'stem'), p('م', 'am', 'ending'))] },
    { en: 'I must eat', same: true, words: [v(p('باید', 'bāyad', 'stem')), v(p('ب', 'bo', 'prefix'), p('خور', 'khor', 'stem'), p('م', 'am', 'ending'))] },
  ],
};
const ORDERS = [
  { en: 'speak!', words: FORMS[0].words },
  { en: 'eat!', words: [v(p('ب', 'bo', 'prefix'), p('خور', 'khor', 'stem'))] },
];

function pieceView() {
  const pair = x => h('li', {}, h('span', { class: 'mean' }, x.en, h('small', {}, spell(x.words) + (x.same ? ', the same in both' : ''))), persian(x.words, { tag: 'span' }));
  return h('div', { class: 'step' },
    top('be-'),
    h('p', { class: 'letter fa is-prefix', lang: 'fa', 'aria-hidden': 'true' }, 'بـ'),
    h('h2', { 'data-focus': true, tabindex: '-1' }, 'be- follows want, can and must'),
    h('p', {}, 'English says “want to go”. Persian says “I want that I go”, and be- is the “that” piece.'),
    h('div', { class: 'options tabs', role: 'group', 'aria-label': 'Spoken or written Persian' }, ['spoken', 'written'].map(o =>
      h('button', { class: `option${S.register === o ? ' on on-stem' : ''}`, 'aria-pressed': String(S.register === o), 'data-key': `reg-${o}`, onclick: () => { S.register = o; render(); } }, o))),
    h('ul', { class: 'pairs' }, BE[S.register].map(pair)),
    h('h2', {}, 'On its own, be- gives an order'),
    h('p', {}, 'Take the ending off and you’re telling someone to do it.'),
    h('ul', { class: 'pairs' }, ORDERS.map(pair)),
    h('p', { class: 'note' }, 'The vowel shifts to match the verb: be- in beram, bi- in biyām, bo- in bokhoram. In Persian letters it’s always the same one: ', h('span', { class: 'fa', lang: 'fa' }, 'ب')),
    h('div', { class: 'actions' }, h('button', { class: 'primary', onclick: closePiece }, S.back?.view === 'step' ? 'Back to the lesson' : 'Back')));
}

// A redraw throws the old buttons away. When the step moves on, focus goes to
// the new text so screen readers read it. Otherwise it goes back to the button
// that was pressed, or to the next useful one while building a sentence.
let lastPlace = null;

function placeFocus(key, byKeyboard) {
  const place = [S.view, S.i, S.phase].join();
  const moved = place !== lastPlace;
  const first = lastPlace === null;
  lastPlace = place;
  if (first) return;
  if (moved) {
    status.textContent = '';
    app.querySelector('[data-focus="true"], [data-focus=""]')?.focus({ preventScroll: true });
  } else if (key) {
    app.querySelector(`[data-key="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
  } else if (byKeyboard) {
    const full = S.phase === 'think' && S.built.length > 0 && !app.querySelector('.bank .block:enabled');
    app.querySelector(full ? 'button.primary' : '.bank .block:enabled')?.focus({ preventScroll: true });
  }
}

function render() {
  const old = document.activeElement;
  const byKeyboard = old instanceof HTMLButtonElement && old.matches(':focus-visible');
  const key = old?.dataset?.key;
  const step = S.view === 'step' ? S.queue[S.i] : null;
  const dark = S.view === 'home' || S.view === 'listen' || S.view === 'done' || step?.type === 'interlude';
  document.body.className = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]').content = dark ? '#0b0b0c' : '#ffffff';
  app.className = `view-${S.view}`;
  if (S.view === 'listen') app.replaceChildren(listenView());
  else if (S.view === 'home') app.replaceChildren(homeView());
  else if (S.view === 'done') app.replaceChildren(doneView());
  else if (S.view === 'builder') app.replaceChildren(builderView());
  else if (S.view === 'piece') app.replaceChildren(pieceView());
  else {
    app.replaceChildren(stepTop(),
      audioMissing && settings.sound ? h('p', { class: 'note' }, 'This clip would not play. You can carry on without it.') : '',
      step.type === 'teach' ? teachView(step) : step.type === 'interlude' ? interludeView(step) : promptView(step));
  }
  placeFocus(key, byKeyboard);
}

document.addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
  if (e.key.toLowerCase() === 'n') { document.querySelector('button.again')?.click(); return; }
  if (e.key === ' ' && S.view === 'listen' && !document.activeElement?.matches('button, a, input')) { e.preventDefault(); app.querySelector('[data-key="play"]').click(); return; }
  if (e.key !== 'Enter' || document.activeElement?.matches('button, a, input')) return;
  document.querySelector('button.primary')?.click();
});

load().catch(err => {
  app.append(h('div', { class: 'step' }, h('p', {}, 'The lessons would not load. Serve this folder with ./serve.sh instead of opening the file directly.'), h('p', { class: 'note' }, String(err))));
});

// Works offline after the first visit. Not on localhost, where it would hide edits.
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
