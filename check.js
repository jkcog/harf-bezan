// A page to send to a Persian speaker. They go through the sentences of one
// lesson, say what sounds wrong, and copy their notes back. Nothing is sent
// anywhere: answers stay in their browser until they copy them.
import { report } from './report.js';

const app = document.getElementById('app');
const KEY = 'hb_check';
const saved = (() => { try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; } })();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* private mode */ } };

const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids.filter(k => k != null));
  return e;
};

const ANSWERS = { fine: 'Sounds natural', odd: 'Understandable, but odd', wrong: 'Wrong', voice: 'Only the voice is wrong' };
let playing = null;

const ids = await (await fetch('lessons/index.json')).json();
const lessons = await Promise.all(ids.map(async id => (await fetch(`lessons/${id}.json`)).json()));
const linesOf = lesson => {
  const seen = new Set();
  return lesson.steps.flatMap(s => s.items ?? [s]).filter(s => !seen.has(s.fa) && seen.add(s.fa));
};
const written = s => s.words.map(w => w.fa + (w.pause ? '،' : '')).join(' ') + (/\?$/.test(s.fin) ? '؟' : '');
const english = s => s.en.replace(/^(How do you say|Say):\s*/, '').replace('??', '?');

let current = lessons.find(l => l.id === new URLSearchParams(location.search).get('lesson')) ?? lessons.find(l => l.id === 'l07') ?? lessons[0];

function line(s) {
  const row = el('div', { className: 'line' });
  const draw = () => {
    const answer = saved[s.id];
    const note = answer && answer.said !== 'fine'
      ? el('input', { value: answer.note ?? '', placeholder: 'What would you say instead?', ariaLabel: 'What would you say instead?', oninput: e => { answer.note = e.target.value; save(); } })
      : null;
    row.replaceChildren(
      el('p', { className: 'fa', lang: 'fa', dir: 'rtl' }, written(s)),
      el('p', {}, `${english(s)} (${s.fin})`),
      el('div', { className: 'options' },
        el('button', { className: 'option', onclick: () => { playing?.pause(); playing = new Audio(`audio/${s.audio}.mp3`); playing.play().catch(() => {}); } }, 'Listen'),
        ...Object.entries(ANSWERS).map(([said, label]) => el('button', {
          className: `option${answer?.said === said ? ' on' : ''}`, ariaPressed: String(answer?.said === said),
          onclick: () => { saved[s.id] = { ...answer, said }; save(); draw(); count(); },
        }, label))),
      ...(note ? [note] : []));
  };
  draw();
  return row;
}

const done = el('p', { className: 'note' });
function count() {
  const lines = linesOf(current);
  done.textContent = `${lines.filter(s => saved[s.id]).length} of ${lines.length} checked in this lesson.`;
}

function render() {
  const out = el('textarea', { readOnly: true, hidden: true, ariaLabel: 'Your notes' });
  app.replaceChildren(
    el('h1', {}, 'Does this sound like something you would say?'),
    el('p', { className: 'say' }, 'Harf Bezan teaches everyday spoken Persian. The sentences were written with the help of a computer, and the voice is a computer too, so both need checking by someone who grew up speaking it. Go by what you would say to a friend, not by what is correct in a book.'),
    el('div', { className: 'options' }, ...lessons.map((l, n) => el('button', {
      className: `option${l === current ? ' on on-stem' : ''}`, ariaPressed: String(l === current), onclick: () => { current = l; render(); },
    }, String(n + 1)))),
    el('h2', {}, `Lesson ${lessons.indexOf(current) + 1}: ${current.title}`),
    done,
    el('div', {}, ...linesOf(current).map(line)),
    el('h2', {}, 'When you’ve finished'),
    el('p', {}, 'Copy your notes and send them back to whoever sent you this page.'),
    el('div', { className: 'actions' }, el('button', {
      className: 'primary',
      onclick: async e => {
        out.value = report(lessons, saved, linesOf);
        out.hidden = false;
        try { await navigator.clipboard.writeText(out.value); e.target.textContent = 'Copied'; } catch { out.select(); }
      },
    }, 'Copy my notes')),
    out);
  count();
}
render();
