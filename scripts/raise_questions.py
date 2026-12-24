"""Give yes/no question clips a rising ending.

The edge-tts voices read every question with a falling, statement-like pitch.
This redraws the pitch over the last syllable of each yes/no question so it goes up.
Speed and voice are unchanged. A clip that already rises is left alone, so it is
safe to run again and will not touch real recordings that end on a rise.

Setup:  .venv/bin/pip install praat-parselmouth   (ffmpeg must also be installed)
Usage:  .venv/bin/python scripts/raise_questions.py            # fix what falls
        .venv/bin/python scripts/raise_questions.py --check    # report only
"""
import glob, json, math, os, subprocess, sys, tempfile

import numpy as np
import parselmouth
from parselmouth.praat import call

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
QUESTION_WORDS = {"کجا", "کجاست", "چی", "چیه", "چرا", "کی", "کیه"}
EITHER_OR = "یا"
FLOOR, CEILING = 75, 500
RISE = 6        # semitones above the clip's median at the very end
GLIDE = 0.20    # seconds the rise takes


def yes_no_questions():
    for path in sorted(glob.glob(os.path.join(ROOT, "lessons", "l*.json"))):
        with open(path, encoding="utf-8") as f:
            lesson = json.load(f)
        for step in lesson["steps"]:
            for item in step.get("items", [step]):
                fa = item.get("fa", "")
                words = set(fa.rstrip("؟").split())
                if fa.endswith("؟") and not words & QUESTION_WORDS and EITHER_OR not in words:
                    yield item["audio"], item["fin"]


def voiced(sound):
    pitch = sound.to_pitch(0.01, FLOOR, CEILING)
    f0 = pitch.selected_array["frequency"]
    keep = f0 > 0
    return pitch.xs()[keep], f0[keep]


def semitones(a, b):
    return 12 * math.log2(a / b)


def final_change(sound):
    """Semitones between the last 80 ms and the stretch just before it."""
    t, f0 = voiced(sound)
    end = t[-1]
    before = f0[(t > end - 0.35) & (t <= end - 0.12)]
    return semitones(np.median(f0[t > end - 0.08]), np.median(before))


def load(path, tmp):
    wav = os.path.join(tmp, "in.wav")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", path, "-ac", "1", wav], check=True)
    return parselmouth.Sound(wav)


def raise_ending(sound):
    t, f0 = voiced(sound)
    end, start = t[-1], t[-1] - GLIDE
    median = float(np.median(f0))
    low = float(np.interp(start, t, f0))
    high = min(median * 2 ** (RISE / 12), CEILING - 20)
    manipulation = call(sound, "To Manipulation", 0.01, FLOOR, CEILING)
    tier = call(manipulation, "Extract pitch tier")
    call(tier, "Remove points between", start, sound.xmax)
    for k in range(9):
        x = k / 8
        call(tier, "Add point", start + GLIDE * x, low * (high / low) ** (x ** 1.5))
    call([tier, manipulation], "Replace pitch tier")
    return call(manipulation, "Get resynthesis (overlap-add)")


def main():
    check = "--check" in sys.argv
    falling = 0
    with tempfile.TemporaryDirectory() as tmp:
        for audio_id, fin in yes_no_questions():
            path = os.path.join(ROOT, "audio", f"{audio_id}.mp3")
            sound = load(path, tmp)
            before = final_change(sound)
            if before > 1:
                print(f"{audio_id}  rises {before:+.1f}  {fin}")
                continue
            falling += 1
            if check:
                print(f"{audio_id}  FALLS {before:+.1f}  {fin}")
                continue
            out = os.path.join(tmp, "out.wav")
            raise_ending(sound).save(out, "WAV")
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", out, "-codec:a", "libmp3lame",
                            "-b:a", "48k", path], check=True)
            print(f"{audio_id}  {before:+.1f} -> {final_change(load(path, tmp)):+.1f}  {fin}")
    if check and falling:
        sys.exit(f"{falling} yes/no clips do not rise")


if __name__ == "__main__":
    main()
