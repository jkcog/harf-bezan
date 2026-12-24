# Yes/no questions to record

The edge-tts voice reads every question with a falling voice. `scripts/raise_questions.py` has redrawn the ending of these clips so they rise, which will do until someone records them.

To replace one, save the recording as `audio/<id>.mp3` for each id listed. `generate_audio.py` skips files that already exist, and `raise_questions.py` skips clips that already rise. Running `generate_audio.py --force` brings the falling versions back, so run `raise_questions.py` after it.

| Persian | transliteration | ids |
|---|---|---|
| می‌تونی اینجا بخوری؟ | mītūnī īnjā bokhorī? | l02-11, l02-39 |
| می‌تونه اونجا بیاد؟ | mītūneh ūnjā biyād? | l02-25 |
| می‌خوای بیای؟ | mīkhāy biyāy? | l05-03, l05-04 |
| می‌خوای اینجا بخوری؟ | mīkhāy īnjā bokhorī? | l05-07 |
| می‌خوای اونجا بری؟ | mīkhāy ūnjā berī? | l05-08 |
| میشه بیام؟ | mīsheh biyām? | l05-28, l05-29 |
| میشه اینجا بخورم؟ | mīsheh īnjā bokhoram? | l05-30, l05-31, l05-42 |
| لطفا میشه اینجا بخورم؟ | lotfan mīsheh īnjā bokhoram? | l05-32 |
| میشه اونجا برم؟ | mīsheh ūnjā beram? | l05-33 |
| می‌خواد اینجا بخوره؟ | mīkhād īnjā bokhoreh? | l05-36 |
| می‌خوایم اینجا بخوریم؟ | mīkhāym īnjā bokhorīm? | l05-39 |
| می‌خوای اونجا بخوری؟ | mīkhāy ūnjā bokhorī? | l05-43 |

Questions with کجا, چی, چرا or کی mostly fall in Persian, so those clips are left as they were.
