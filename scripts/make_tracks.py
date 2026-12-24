"""Make the hands-free tracks: one mp3 per lesson, and the times of each sentence.

The teacher asks in English, leaves a gap long enough to answer, then the answer
is spoken twice with room to say it again.

    pip install piper-tts onnxruntime numpy
    python ../persian-core/voice/speak.py --get
    python scripts/make_tracks.py [l07 l08]

Needs ffmpeg, persian-core next to this folder, and Piper's en_GB-cori-high
voice (public domain) in ENGLISH_VOICE_DIR.
"""
import json
import os
import re
import subprocess
import sys

import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, '..', 'persian-core', 'voice'))
import speak  # noqa: E402

RATE = speak.RATE
OUT = os.path.join(ROOT, 'audio', 'listen')
# English words that are also Persian ones here. They only count as Persian
# next to a word that can't be English.
ALSO_ENGLISH = {'to', 'man', 'in', 'an', 'am', 'be', 'bar', 'na', 'o', 'a', 'say', 'not', 'far', 'did', 'bad', 'on', 'it'}
# Steps where one of those words is Persian on its own, or isn't.
PERSIAN_HERE = {'l02-26': {'man'}, 'l02-27': {'to'}, 'l05-06': {'na'}, 'l06-29': {'va', 'o'}}
ENGLISH_HERE = {'l12-24': {'to'}}
# The lessons talk about tapping, which makes no sense with your eyes elsewhere.
REWORDED = [(' before you tap', ' before you hear it'), (' out loud, then tap', ' out loud'), ('before you reveal it', 'before you hear it'),
            ('Say it with a little push on man. ', '')]
NUMBERS = 'one two three four five six seven eight nine ten eleven twelve'.split()


def read(path):
    with open(os.path.join(ROOT, path), encoding='utf-8') as f:
        return json.load(f)


LESSONS = [read(f'lessons/{i}.json') for i in read('lessons/index.json')]
ITEMS = [it for lesson in LESSONS for s in lesson['steps'] for it in s.get('items', [s])]
WORDS = {w['fin']: w for it in ITEMS for w in it['words']}
PERSIAN = {f.lower() for f in WORDS} | {p['fin'].strip('-').lower() for w in WORDS.values() for p in w['parts']} | {'bezan'}


def gap(seconds):
    return np.zeros(int(RATE * seconds), np.float32)


def level(wave, target=0.075):
    loud = wave[abs(wave) > 0.02]
    rms = float(np.sqrt((loud ** 2).mean())) if len(loud) else 1
    return np.clip(wave * target / rms, -0.95, 0.95).astype(np.float32)


class English:
    def __init__(self):
        import glob
        import onnxruntime
        from piper.phonemize_espeak import EspeakPhonemizer
        folder = os.environ['ENGLISH_VOICE_DIR']
        model = glob.glob(os.path.join(folder, '*.onnx'))[0]
        with open(model + '.json', encoding='utf-8') as f:
            config = json.load(f)
        self.ids, self.accent = config['phoneme_id_map'], config['espeak']['voice']
        self.phonemes = EspeakPhonemizer()
        self.model = onnxruntime.InferenceSession(model)
        self.kept = {}

    def __call__(self, text):
        if text not in self.kept:
            waves = []
            for sentence in self.phonemes.phonemize(self.accent, text):
                ids = [1, 0]
                for ch in sentence:
                    if ch in self.ids:
                        ids += self.ids[ch] + [0]
                ids.append(2)
                wave = self.model.run(None, {
                    'input': np.array([ids], np.int64),
                    'input_lengths': np.array([len(ids)], np.int64),
                    'scales': np.array([0.5, 1.08, 0.7], np.float32)})[0].squeeze()
                waves += [level(wave), gap(0.25)]
            self.kept[text] = np.concatenate(waves[:-1])
        return self.kept[text]


def clean(token):
    return token.strip('.,:;!?“”‘’"()\'').lower()


def is_persian(token):
    word = clean(token)
    if not word or word.endswith('’s') or not re.search('[aeiouāīū]', word):
        return False
    if re.search('[āīū]', word) or word.startswith('-') or word.endswith('-'):
        return True
    return word in PERSIAN and word not in ALSO_ENGLISH


def runs(text, step=None):
    """Split the teacher's words into [language, text] runs."""
    for old, new in REWORDED:
        text = text.replace(old, new)
    tokens = text.split()
    marks = [is_persian(t) or clean(t) in PERSIAN_HERE.get(step, ()) for t in tokens]
    for i, t in enumerate(tokens):  # beram o bokhoram, bā to
        after_persian = i and marks[i - 1] and tokens[i - 1][-1] not in '.,:;!?'
        if after_persian and clean(t) in ('to', 'man', 'o') and clean(t) not in ENGLISH_HERE.get(step, ()):
            marks[i] = True
    out = []
    for t, fa in zip(tokens, marks):
        new = not out or out[-1][0] != fa or (fa and out[-1][1][-1] in '.!?:')
        out.append([fa, t]) if new else out.__setitem__(-1, [fa, f'{out[-1][1]} {t}'])
    return out


def persian_text(text):
    words = []
    for t in text.split():
        end = '?' if t.rstrip('”').endswith('?') else ',' if t[-1] in ',;' else ''
        words.append((clean(t).strip('-') + end))
    return ' '.join(words)


def starts_with_piece(fin):
    parts = WORDS.get(fin, {}).get('parts')
    return bool(parts) and parts[0]['role'] in ('prefix', 'neg')


class Track:
    def __init__(self, english, persian):
        self.en, self.fa, self.waves, self.cues, self.at = english, persian, [], [], 0

    def add(self, wave):
        self.waves.append(wave)
        self.at += len(wave)

    def cue(self, step, part):
        self.cues.append([round(self.at / RATE, 1), step, part])

    def teacher(self, text, step=None):
        for fa, words in runs(text, step):
            if fa:
                self.add(gap(0.12))
                spoken = persian_text(words)
                verbs = [w for w in re.split('[ ,?]+', spoken) if starts_with_piece(w)]
                self.add(level(self.fa(speak.sentence(spoken, verbs), slow=1.2)))
                self.add(gap(0.22))
            elif re.search(r'\w', words):
                # Single consonants (-m, st) are read as letter names.
                words = re.sub(r"(?<![\w’'])-?([bcdfghjklmnpqrstvwxyz]{1,2})(?![\w’'])", lambda m: ' '.join(m[1].upper()), words)
                self.add(self.en(words))
                self.add(gap(0.1))


def clip(name):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', os.path.join(ROOT, 'audio', f'{name}.mp3'),
                          '-ar', str(RATE), '-ac', '1', '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return level(np.frombuffer(raw, np.float32))


def english_only(step):
    text = re.sub(r'^(How do you say|Say):\s*', '', step['en']).replace('??', '?')
    return re.sub(r"\s*\([^)]*\)", '', text).strip()


def ask(step):
    text = english_only(step)
    question = step['fa'].endswith('؟')
    text = text.rstrip('?.') + ('?' if question else '.')
    return ('Ask, ' if question else 'Say, ') + text[0].upper() + text[1:]


def make(lesson, english, persian):
    n = LESSONS.index(lesson)
    t = Track(english, persian)
    t.cue(None, 'intro')
    t.teacher(f'Harf bezan. Lesson {NUMBERS[n]}. {lesson["title"].rstrip("…")}.')
    if n == 0:
        t.teacher('I’ll ask you for something in Persian. Say it out loud in the gap, before you hear it. '
                  'Don’t try to remember anything. If you forget, that’s my job, not yours.')
    t.add(gap(1))
    for step in lesson['steps']:
        if step['type'] == 'review':
            t.cue(None, 'review')
            t.teacher(step['say'], step['id'])
            t.add(gap(1))
        for item in step.get('items', [step]):
            answer = clip(item['audio'])
            long = len(answer) / RATE
            if item['type'] == 'teach':
                t.cue(item['id'], 'say')
                t.teacher(item.get('say') or f'Next, {english_only(item)}. Listen, then say it.', item['id'])
                t.add(gap(1.2 + 1.3 * long))
            else:
                t.cue(item['id'], 'ask')
                t.add(english(ask(item)))
                t.add(gap(1.8 + 2.2 * long))
            t.cue(item['id'], 'answer')
            t.add(answer)
            t.add(gap(0.9 + 1.4 * long))
            t.add(answer)
            t.add(gap(1.3))
    t.cue(None, 'end')
    t.teacher(f'That’s the end of lesson {NUMBERS[n]}.')
    t.add(gap(0.5))
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, f'{lesson["id"]}.mp3')
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-',
                    '-metadata', f'title={n + 1}. {lesson["title"]}', '-metadata', 'album=Harf Bezan',
                    '-metadata', 'artist=Harf Bezan', '-metadata', f'track={n + 1}',
                    '-codec:a', 'libmp3lame', '-b:a', '32k', path],
                   input=np.concatenate(t.waves).tobytes(), check=True)
    with open(os.path.join(OUT, f'{lesson["id"]}.json'), 'w', encoding='utf-8') as f:
        json.dump({'seconds': round(t.at / RATE), 'cues': t.cues}, f, separators=(',', ':'))
    print(lesson['id'], f'{t.at / RATE / 60:.1f} min', f'{os.path.getsize(path) / 1e6:.1f} MB')


if __name__ == '__main__':
    want = sys.argv[1:] or [lesson['id'] for lesson in LESSONS]
    voices = English(), speak.Voice()
    for one in LESSONS:
        if one['id'] in want:
            make(one, *voices)
