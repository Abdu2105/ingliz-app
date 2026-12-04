# Mark a lesson or unit as known ("Bilaman")

Approved by the owner on 2026-12-04 (conversation in Uzbek).

## Intent

The learner (or the owner, practising on their own phone) may already know a topic, such as the alphabet or greetings. They should be able to skip it instead of playing every lesson. Everything in a skipped lesson or unit counts as learned, and the path moves on.

## Goals

- Skip the next open lesson of a unit, or a whole unit (including a locked one, to jump ahead).
- Skipped items become "yodlangan" in Lugʻat and still come back once in reviews, so a wrong guess about what one knows corrects itself.
- Daily limit: **1 unit or up to 3 lessons per learning day** (the day starts at 04:00), from one shared budget of 3. A lesson costs 1, a unit costs 3. Lessons marked by a unit skip do not count separately.

## Non-goals and anti-goals

- No undo. A confirmation dialog guards each skip.
- Skipping is not study, so it gives no XP, no active time, no daily-goal progress and no streak.
- It must not clutter the path for a beginner: no per-lesson buttons.
- Mass skips must not dump hundreds of reviews on a single day.

## Approaches

1. **Two buttons at the bottom of each unfolded unit: "Bu darsni bilaman" and "Boʻlimni bilaman" (chosen).** The path stays clean, and repeated taps cover several lessons.
2. A "⋯" menu on every lesson node. This is more precise, but it adds 100+ extra controls on a phone screen. Rejected.
3. Answer A or B to "do skipped items come back?": **A was chosen** (they come back late). B (never) would leave a wrong guess unchecked forever.

## Design

- **Cards.** Every item of the skipped lesson(s) that has no card yet gets a "known" card: FSRS Review state, stability 21 days (`KNOWN_STABILITY_DAYS`), lastReview now, and a first review spread over 21–34 days (index mod 14), so a big skip does not land on one day. Items that already have a card are left alone, because real history beats a guess. `wordStatus` checks stability before reps, so a known card with reps 1 reads "yodlangan"; real cards cannot reach 21 days after one rating, so their status does not change.
- **Lesson record.** A skipped lesson is recorded with `times: 0`, `bestAccuracy: 0` and `doneAt` set to now. "Done" for the path, and the grammar topic in Grammatika opens. Playing it later works normally: `times` becomes 1.
- **Unit record.** A skipped unit gets `passedAt` set to now, `attempts: 0` and `bestScore: 0`. On the path, the score under the unit test is hidden when `attempts === 0`. A unit skip also skips every unfinished lesson in the unit. It does not trigger the uzRead auto-off, which stays tied to really passing the last A1 unit.
- **Daily budget.** The budget is derived from the records, with no new storage or schema change. Units skipped today (`passedAt` in today's learning day with `bestScore` below the 80% pass mark, so a unit whose test was failed before still counts) cost 3 each. Lessons skipped today (`times === 0` and `doneAt` today) whose unit was not skipped today cost 1 each. Remaining = 3 − used.
- **Which lesson "Bu darsni bilaman" skips.** It skips the unit's first lesson that is not done, and only when that lesson is open. The button is disabled when no lesson is open or the budget is below 1. "Boʻlimni bilaman" is shown for units that are not done and not "Tayyorlanmoqda", and it is disabled when the budget is below 3.
- **UI.** Both buttons sit inside the unfolded unit, below the unit test node. The lesson button shows the remaining count ("bugun yana N ta"). When the budget is spent, a muted line reads "Bugun oʻtkazib yuborish chegarasi tugadi. Ertaga yana mumkin." The confirmation says how many words, letters and sounds will be marked. All strings live in `src/i18n/uz.ts`.
- **Everything else counts as learned** (owner, 2026-12-04): skipped words show in Lugʻat, grammar opens, share text and stats count the lessons and items like any others. The only difference is no XP (and so no streak or active time), because nothing was studied in the app.

## Left to the builder

The exact Uzbek wording, the button styling within the existing design tokens, and the test layout. The engine logic is written test-first (`tests/`).
