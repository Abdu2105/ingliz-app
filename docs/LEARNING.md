# Learning engine

The learner starts from zero, studies 10–15 minutes a day, and needs the app to decide what to do next. Everything here serves that: short lessons, automatic scheduling, no decisions asked of the learner.

## Curriculum

- **Unit 0 — Alifbo va tovushlar** (`data/sounds.json`): the 26 letters (name, typical sound, example word), then 12 sounds that are hard for Uzbek speakers: /θ/, /ð/, /w/ vs /v/, /ɪ/ vs /iː/, /æ/ vs /e/, /ʊ/ vs /uː/, /ʌ/ vs /ə/, /ɜːr/, /ŋ/, /h/ (softer than Uzbek *x*), final voiced vs voiceless consonants (*bed/bet*), /ɑː/ vs /oʊ/. Minimal pairs (*ship/sheep*) are the main drill. Silent letters (*know, write*) have no sound lesson of their own.
- **Units 1…N** (25–30 themed units, ordered by everyday usefulness: greetings, numbers, family, colours, food, time, home, city…). Each unit has 3–5 **lessons** (2 for a small theme); a lesson introduces 4–6 new words (a few have 3) and takes 5–8 minutes. Short lessons are padded (see Lesson composition).
- **Grammar** (15–20 A1 topics) is attached to units: a unit links 0–2 grammar topics, taught where their vocabulary appears (e.g. *have/has* and *my/your* in the family unit).
- Each unit ends with a **unit test**: a mixed check over the unit's words and grammar. It asks one question per item, at most 20: when the unit teaches more, words, grammar sentences, letters and sounds keep their share and the items are drawn at random. Passing (≥ 80%) completes the unit; retries are unlimited.
- **Unlocking is linear**: a lesson opens when the previous one is done, a unit when the previous unit test is passed. Someone who already knows some English can take the placement test (below). A hidden "Hammasini ochish" switch (tap the version number in Profil 5 times) unlocks everything for content review. It still never shows unapproved content: a "Tayyorlanmoqda" unit stays closed.
- **"Bilaman" (skip what one knows)**: an unfolded unit that is not passed has two buttons below its unit test. "Bu darsni bilaman" marks the unit's next open lesson as known, and "Boʻlimni bilaman" marks the whole unit, even a locked one, as known (every unfinished lesson, plus the unit test as passed). There is one daily budget of 3 per learning day: a lesson costs 1 and a unit costs 3, so the limit is one unit or three lessons. Every item of a skipped lesson that has no card yet gets a *known* card (stability 21 days, so it is *yodlangan*), with its first review spread over 21–34 days. Existing cards are not touched. Skipped lessons are recorded with `times: 0`, and a skipped unit is passed with a `bestScore` below the pass mark. The budget is counted from those records, so nothing extra is stored. Skipped items count as learned everywhere (Lugʻat, Grammatika, stats, share text), but a skip gives no XP, study time or streak, and it never triggers the uzRead auto-off. A confirmation guards each skip; there is no undo (`src/engine/skip.ts`).
- **Levels**: units 1–27 are A1; A2 follows from unit 28 (`cefr` on units and words), and Bosh shows where a new level begins.

## Reading and listening lessons

Each of units 1–27 ends with one, "Oʻqish va tinglash" (added in batches; `composeReading` in `src/engine/lesson.ts`). It is a lesson with a `reading` block instead of words:

1. 5 sentences from the unit's approved examples: hear one, pick its Uzbek meaning.
2. The text by ear, with 2 questions.
3. The text in writing, each line playable, then 2 questions with the text in view.
4. The text with its translation.
5. "Endi siz ayting": 3 short lines of the text (`linesToSay`). The learner hears a line, records it, hears the model and themselves one after the other, and judges it: "Oʻxshadi" or "Yana urinaman". It is optional, can be skipped with one tap, and changes neither the score nor XP. The recording stays in memory (`src/audio/recorder.ts`, at most 10 s): never stored, never sent. Without an English voice or recording support the step is left out; when the microphone is refused, the learner just repeats aloud. Speech recognition is not used, because browsers send the sound to a server.

With no English voice the sentences are shown and all 4 questions come with the text. The lesson gives XP and study time like any other, but has no scheduler items: its questions (item kind `t:`) never get a card. A text that is not approved hides only its own lesson. In a unit already passed the lesson is open but optional.

## Placement test

"Daraja testi" (`src/engine/placement.ts`, stages and passages in `data/placement.json`) finds the unit to start from. It measures inside A1 only. A2 gets its own stages once all its units are there; until then a learner who passes every stage starts at the first A2 unit, if it is ready.

- **Stages**: units 1–5, 6–11, 12–17, 18–22, 23–27, easiest first. Each asks 10 questions: 3 words (choice), 3 listening (1 word, 2 sentences → Uzbek meaning), 2 grammar (`build`) and 2 about a short passage. With no English voice (the banner says so), or while the passage is not approved, word questions take the place of the missing ones.
- **Passing** takes 8 of 10. The third mistake in a stage ends the test; "Bilmayman" is a mistake. The learner starts at the first unit of the first stage not passed (unit 0 when none is).
- **Afterwards the learner chooses**: mark every earlier unit as learned, or study everything. Marking works like "Bilaman" but ignores the daily limit and does not use it up, and spreads the first reviews at about 10 a day from day 21. Skipped lessons can be replayed.
- No XP, study time, streak or card ratings; an abandoned test saves nothing; a finished one is saved before the choice, and Profil offers the result again while it leaves units to skip; it can be retaken at any time.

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
- Item keys carry a kind prefix: `w:` word, `x:` hand-written exercise, `l:` letter, `s:` sound. `t:` marks a question about a text: it is logged but never gets a card. Unit 0 letters and sounds are items too, so they come back in reviews.
- Short-term learning steps are off (`enable_short_term: false`) and interval fuzz is off, so a card's next review is always a whole number of days and tests are deterministic. Retrievability (for "weakest items") uses fractional elapsed days.
- **What gets rated**: in a lesson, every drilled item gets one rating (its worst outcome). The match round is not rated. Unit tests are never rated (they check, they do not schedule). Free practice is rated exactly like reviews.
- In reviews and practice, an item's first answer is committed to its card immediately, so leaving midway keeps those ratings. Later answers to the same item in that session do not change the card.
- **Lexicon status** in Lug'at: *yangi* while reps ≤ 1, *yodlangan* once stability ≥ 21 days, *oʻrganilmoqda* in between.

## Session

The home screen's single **Boshlash** button builds a session:
1. Due reviews, most overdue first, at most 20 items.
2. Then the next new lesson.
3. If nothing is due and no lesson is available, free practice on the weakest items.

The learner may keep going after the daily goal.

- **Daily goal**: 5/10/15 minutes (default 10), measured as *active time* in lessons, reviews, unit tests and free practice (all of it is study). The timer pauses when the page is hidden or after 60 s without input.
- **The day** starts at 04:00 local time, so late-evening study counts for that evening.

## Lesson composition

1. Introduce each new word with a flashcard.
2. Then 12–16 exercises, recognition before recall. Grammar lessons open with their explanation card. A letter lesson on a device with no English voice has about 8: its listening drills are dropped and it is not padded.
3. Finish with a match round.

Leaving mid-lesson discards the lesson (with a confirmation); reviews already answered keep their ratings.

- **Grammar attachment**: a lesson names its topic in a `grammar` field (the topic must also be listed in the unit's `grammar`). The grammar card is shown before the word flashcards, and the topic's exercises join the lesson's hand-written `extra` exercises.
- **Short lessons are padded**: when a lesson's own items give fewer than 12 exercises (e.g. a grammar lesson), recognition drills on words already met in the same unit fill the gap. The match round is padded the same way.
- Exercises are ordered so the same item never appears twice in a row.
- **Wrong answers are re-queued once**: in a lesson, just before the closing match round or translated text; in reviews and practice, at the end. Unit tests never re-queue.
- Unit 0 lessons: letter lessons drill letter name, listening and first letter of an example word; sound lessons teach two sounds each and drill every minimal pair from both sides (a lesson with few pairs hears some again to reach 12 exercises).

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
| `sentence` | hear a sentence (read it with no voice) → pick its Uzbek meaning |
| `passage` | hear or read the lesson's text → answer an Uzbek question about it (4 options) |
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
  - With no English voice, `listen` exercises are left out and replaced by choice exercises; the banner (collapsible inside lessons) offers a re-check.
  - A letter is spoken as its uppercase form (`"B"`), which engines read as the letter name rather than a word.
  - Voice choice prefers the exact accent, then any `en-*`; among equals, an on-device voice over a network one.
- Recorded audio (Lingua Libre) is not shipped. It may be added for unit 0 letters and sounds later (with per-file credits in `credits.json`, and the source listed only once files ship); today TTS covers everything.
