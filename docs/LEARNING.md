# Learning engine

The learner starts from zero, studies 10–15 minutes a day, and needs the app to decide what to do next. Everything here serves that: short lessons, automatic scheduling, no decisions asked of the learner.

## Curriculum

- **Unit 0 — Alifbo va tovushlar** (`data/sounds.json`): the 26 letters (name, typical sound, example word), then about 12 sounds that are hard for Uzbek speakers: /θ/ /ð/, /w/ vs /v/, /æ/ vs /e/, /ɪ/ vs /iː/, /ʊ/ vs /uː/, /ʌ/, /ɜː/, /ə/, /ŋ/, /h/ (softer than Uzbek *x*), final voiced vs voiceless consonants (*bed/bet*), silent letters (*know, write*). Minimal pairs (*ship/sheep*) are the main drill.
- **Units 1…N** (25–30 themed units, ordered by everyday usefulness: greetings, numbers, family, colours, food, time, home, city…). Each unit has 3–5 **lessons**; a lesson introduces 4–6 new words and takes 5–8 minutes.
- **Grammar** (15–20 A1 topics) is attached to units: a unit links 0–2 grammar topics, taught where their vocabulary appears (e.g. *have/has* and *my/your* in the family unit).
- Each unit ends with a **unit test**: a mixed check over the unit's words and grammar. Passing (≥ 80%) completes the unit; retries are unlimited.
- **Unlocking is linear**: a lesson opens when the previous one is done, a unit when the previous unit test is passed. No placement test. A hidden "Hammasini ochish" switch (tap the version number in Profil 5 times) unlocks everything for content review.
- The structure must accept A2+ units later without schema changes (`cefr` field on units and words).

## Items and spaced repetition

An **item** is anything the scheduler tracks: each word, and each hand-written sentence/grammar exercise (keyed by its id). One FSRS card per item, not per direction.

- `ts-fsrs` with default parameters, desired retention 0.9.
- A card is created when its item is first introduced in a lesson. The learner never rates themselves; the rating comes from the exercise outcome:
  - wrong → **Again**
  - almost right (see answer checking) → **Hard**
  - correct → **Good**
  - correct and fast → **Easy** (thresholds per exercise type, in one config object; start with 3 s for choice/listen, 6 s for typing)
- An item seen several times in one session gets one rating per session: its worst outcome.
- **Direction follows stability**: a young card is drilled with recognition (EN→UZ choice, listening); once stability passes a threshold (start at 7 days), recall exercises (UZ→EN typing, sentence building) take over.
- An item with ≥ 3 lapses is marked **qiyin**. Qiyin words appear in the share message and are filterable in Lug'at.

## Session

The home screen's single **Boshlash** button builds a session:
1. Due reviews, most overdue first, at most 20 items.
2. Then the next new lesson.
3. If nothing is due and no lesson is available, free practice on the weakest items.

The learner may keep going after the daily goal.

- **Daily goal**: 5/10/15 minutes (default 10), measured as *active time* in lessons and reviews. The timer pauses when the page is hidden or after 60 s without input.
- **The day** starts at 04:00 local time, so late-evening study counts for that evening.

## Lesson composition

1. Introduce each new word with a flashcard.
2. Then 12–16 exercises, recognition before recall. Grammar lessons open with their explanation card.
3. Finish with a match round.

Leaving mid-lesson discards the lesson (with a confirmation); reviews already answered keep their ratings.

## Exercise types

| type | prompt → answer |
|---|---|
| `flashcard` | introduce: word, IPA, uzRead, audio, Uzbek meaning, example sentence |
| `choiceEnUz` | English word → pick Uzbek meaning (4 options) |
| `choiceUzEn` | Uzbek meaning → pick English word (4 options) |
| `listen` | audio → pick the written English word (4 options); replay and slow replay |
| `typeUzEn` | Uzbek meaning → type the English word |
| `build` | Uzbek sentence → tap English word tiles into order (+2 distractor tiles) |
| `match` | 5 EN↔UZ pairs |
| `sound` | unit 0: hear a sound/word → pick the letter or the minimal-pair word |

- The learner only ever types English; Uzbek answers are always chosen, never typed.
- Distractors come from already-introduced words, preferring the same unit and part of speech.
- Word exercises are generated from `data/words.json`; only `build` and grammar exercises are hand-written in content files.

## Answer checking (typed and built answers)

Normalise both sides:
- lowercase, trim, collapse spaces;
- strip `. , ! ? ; :` and quotes;
- unify apostrophes (`' ’ ʼ ʻ` and backtick);
- expand contractions from a table (*I'm = I am*, *don't = do not*).

Then compare with every accepted answer (`acceptEn` for words, `accept` for sentences):
- exact match → **correct**;
- Damerau–Levenshtein distance 1, for answers of 4+ letters → **almost**: accepted, the correct spelling is shown, and the rating is Hard;
- anything else → **wrong**: show the correct answer and play its audio.

## Pronunciation display and audio

- **IPA** follows the accent setting (en-US default, en-GB optional).
- **uzRead** is an approximate reading in Uzbek Latin. It is on by default and can be turned off in settings. It switches off automatically once the learner completes the last A1 unit; the learner can turn it back on.
- **Audio** is browser `speechSynthesis`:
  - Pick a voice whose `lang` matches the accent setting; fall back to any `en-*` voice.
  - Rate 0.9 normal, 0.7 for slow replay.
  - Voices load asynchronously (`voiceschanged`), so wait for them before deciding that none exist.
  - With no English voice, show a Uzbek banner with Samsung steps: install or enable "Speech Services by Google" and select it under Settings → General management → Text-to-speech output. Confirm the exact menu path on the device.
- Recorded audio (Lingua Libre) may be used for unit 0 letters and sounds where available; TTS covers everything else.
