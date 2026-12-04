# Mark a Lesson or Unit as Known: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the learner skip the next open lesson of a unit, or a whole unit, marking its items as learned. The limit is 1 unit or 3 lessons per learning day.

**Architecture:** A pure engine module `src/engine/skip.ts` builds "known" FSRS cards and skip records, and derives today's skip budget from the lesson and unit records, with no new storage. `App` gets three methods that check the rules and write. The home path gets two buttons at the bottom of each unfolded unit.

**Tech Stack:** TypeScript strict, ts-fsrs, idb, Vitest (+ fake-indexeddb), plain DOM via `h()`.

**Spec:** `docs/superpowers/specs/2026-12-04-skip-known-design.md`

## Global Constraints

- Every learner-facing string goes in `src/i18n/uz.ts`, in Uzbek Latin, addressing the learner as **siz**, and uses `ʻ` U+02BB in `oʻ gʻ`.
- No schema or IndexedDB migration. Skip records must pass the existing `AppDataSchema` (backup import).
- Skipping gives no XP, no active time, no day answers and no streak, and it never triggers the uzRead auto-off.
- Budget: `SKIP_BUDGET = 3` per learning day (`dayKey`, which starts at 04:00). A lesson costs 1, a unit costs 3. Lessons marked by a unit skip cost nothing extra.
- A known card has stability 21 (`KNOWN_STABILITY_DAYS`). Its first review is `21 + (i % 14)` whole days after the skip, where `i` counts the new cards created by that skip.
- Existing cards are never changed by a skip.
- Code, comments and commit messages are in English. Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Done = `npm run check` green, and the UI exercised at 360×800.

## Review Focus

1. **A unit test failed earlier, then the unit is skipped.** The skip must still cost 3. So a skipped unit is recognised by `passedAt` being set with `bestScore < UNIT_TEST_PASS`, not by `attempts === 0` (test in Task 1).
2. **A skip at 03:30.** It belongs to the previous learning day, so the budget is back after 04:00 (test in Task 1).
3. **Records for content no longer in the course** (an id from an old backup). The budget derivation must ignore them and not throw (test in Task 1).
4. **A double tap or a second call.** A second `skipUnit` on the same day returns false and writes nothing, and the UI disables both buttons while a skip is saving (test in Task 2).
5. **A "Tayyorlanmoqda" (unplayable) or already passed unit.** It cannot be skipped and shows no buttons (tests in Tasks 1 and 2).

---

### Task 1: Engine: known cards, skip planning, daily budget

**Files:**
- Create: `src/engine/skip.ts`
- Modify: `src/engine/results.ts` (`wordStatus`: check `stability >= KNOWN_STABILITY_DAYS` before `reps <= 1`)
- Test: `tests/skip.test.ts` (fixture: `loadCourse(validRaw())` from `tests/fixtures/content.ts`; units `u00` [u00l1 letters a,b; u00l2 sound th], `u01` [u01l1 with extra u01l1b1; u01l2 word name + grammar], `u02` [u02l1])

**Interfaces:**
- Consumes: `newCard`, `reviewCard`, `Rating`, `CardRecord` (srs.ts); `KNOWN_STABILITY_DAYS`, `wordStatus` (results.ts); `UNIT_TEST_PASS` (lesson.ts); `dayKey` (daily.ts); `lessonState`, `PathOptions` (path.ts); `Progress`, `LessonRecord`, `UnitRecord` (progress.ts).
- Produces:
  - `SKIP_BUDGET = 3`, `SKIP_COST = { lesson: 1, unit: 3 } as const`
  - `knownCard(key: ItemKey, now: number, spread: number): CardRecord`
  - `planSkip(course: Course, p: Progress, lessonIds: string[], now: number): { cards: CardRecord[]; lessons: LessonRecord[] }`
  - `skippedUnitRecord(prev: UnitRecord | undefined, id: string, now: number): UnitRecord`
  - `skipBudgetLeft(course: Course, p: Progress, now: number): number`
  - `lessonToSkip(course: Course, p: Progress, unitId: string, opts?: PathOptions): string | null`
  - `canSkipUnit(course: Course, p: Progress, unitId: string): boolean`
  - `skipCounts(cards: CardRecord[]): { words: number; letters: number; sounds: number }`

- [ ] **Step 1: Write the failing tests** in `tests/skip.test.ts` (`T0 = new Date(2026, 2, 10, 12).getTime()`, `DAY = 86_400_000`):
  - `knownCard('w:hello', T0, 0)`: `state === State.Review`, `stability === 21`, `reps === 1`, `lapses === 0`, `lastReview === T0`, `introducedAt === T0`, `due === T0 + 21 * DAY`, and `wordStatus(card) === 'known'`. With `spread` 13 → `due === T0 + 34 * DAY`; with 14 → `T0 + 21 * DAY`.
  - `reviewCard(knownCard(...), Rating.Good, T0 + 21 * DAY)` does not throw and gives `stability > 21`.
  - `wordStatus` of a real card after one `Rating.Easy` from `newCard` is still `'new'` (status unchanged for real cards).
  - `planSkip(course, empty, ['u01l1'], T0)` returns one card per `course.lessons.get('u01l1')!.items` with `spread` 0,1,2… in item order, and `lessons` equal to `[{ id: 'u01l1', doneAt: T0, times: 0, bestAccuracy: 0 }]`.
  - `planSkip` leaves out an item that already has a card in `p.cards`, and a lesson already in `p.lessons`. Items shared by two lessons appear once.
  - `skippedUnitRecord(undefined, 'u01', T0)` → `{ id: 'u01', passedAt: T0, bestScore: 0, attempts: 0 }`. With prev `{ bestScore: 0.5, attempts: 2 }`, it keeps both and sets `passedAt: T0`.
  - `skipBudgetLeft`: empty → 3. One lesson record `times: 0, doneAt: T0` → 2. Unit `u01` `skippedUnitRecord` + its two lessons `times: 0` at T0 → 0. The same at `T0 - DAY` → 3. A unit with `passedAt: T0, bestScore: 0.9` (really passed) → 3. A skip record at 03:30 on day T0 checked at 05:00 the same date → 3. Lesson id `'gone'` with `times: 0` today → ignored (3). Unit skipped with prev `{ bestScore: 0.5, attempts: 2 }` → 0. Never below 0.
  - `lessonToSkip(course, empty, 'u00')` → `'u00l1'`. With u00l1 done → `'u00l2'`. With `u01` locked → `null` (and with `{ unlockAll: true }` → `'u01l1'`). With all lessons of u00 done → `null`.
  - `canSkipUnit`: `u01` while locked → true. A passed unit → false. An unplayable unit (fixture variant with an unapproved word, as `tests/lesson.test.ts` builds with `Loose`) → false.
  - `skipCounts` counts `w:`/`l:`/`s:` keys and ignores `x:`.

- [ ] **Step 2: Run `npx vitest run tests/skip.test.ts`.** Expected: FAIL (module not found).

- [ ] **Step 3: Implement `src/engine/skip.ts`** and the `wordStatus` reorder.
  - `knownCard`: start from `reviewCard(newCard(key, now), Rating.Easy, now)` (for a valid difficulty and Review state), then override `stability: KNOWN_STABILITY_DAYS`, `scheduledDays: 21 + (spread % 14)`, `due: now + scheduledDays * DAY`, `elapsedDays: 0`, `lastReview: now`.
  - Budget: a unit counts as skipped today when `passedAt !== undefined && bestScore < UNIT_TEST_PASS && dayKey(passedAt) === dayKey(now)` and the unit is in `course.units`. A lesson counts as skipped today when `times === 0`, `dayKey(doneAt)` is today, `course.lessons` has it, and its unit is not skipped today. `left = max(0, 3 - 3*units - lessons)`.
  - `lessonToSkip`: the unit's first lesson not in `p.lessons`, returned only when `lessonState(...) === 'open'`.
  - `canSkipUnit`: the unit exists, is `playable`, and has no `passedAt`.

- [ ] **Step 4: Run `npx vitest run tests/skip.test.ts tests/results.test.ts`.** Expected: PASS.

- [ ] **Step 5: Commit** `src/engine/skip.ts src/engine/results.ts tests/skip.test.ts` with "Engine: skip known lessons and units with a daily budget".

### Task 2: App: skip methods

**Files:**
- Modify: `src/app/state.ts`
- Test: `tests/appState.test.ts` (use its `makeApp`/`data` helpers; the App clock is `src/clock.ts`, so follow how the file already pins time)

**Interfaces:**
- Consumes: everything Task 1 produces.
- Produces, on `App`:
  - `skipBudgetLeft(): number`
  - `skipPreview(lessonIds: string[]): { words: number; letters: number; sounds: number }` (= `skipCounts(planSkip(...).cards)`)
  - `skipLesson(lessonId: string): Promise<boolean>`: false (writes nothing) unless the lesson is `lessonToSkip` of its unit and the budget is ≥ 1.
  - `skipUnit(unitId: string): Promise<boolean>`: false (writes nothing) unless `canSkipUnit` and the budget is ≥ 3. It plans every lesson of the unit, writes the cards, lesson records and `skippedUnitRecord`.
  - Both write through `repo.putCards`, `repo.putLesson`, `repo.putUnit`, update the in-memory maps, then `emit()`. They do not touch `meta.xp`, days, `firstLessonAt` or uzRead.

- [ ] **Step 1: Write the failing tests** in a `describe('skipping')` block:
  - `skipLesson('u00l1')` → true. `app.lessons.get('u00l1')!.times === 0`. Cards `l:a`, `l:b` exist with stability 21. `app.meta.xp` and `app.today()` are unchanged. `skipBudgetLeft() === 2`. After reloading via `repo.loadAll`, the same records are there.
  - `skipLesson('u00l2')` before u00l1 is done → false, nothing written.
  - Three lesson skips → the third returns true, then `skipBudgetLeft() === 0`, and a fourth returns false.
  - `skipUnit('u01')` (locked unit) → true. Both its lessons have `times: 0`. `units.get('u01')!.passedAt` is set. A second `skipUnit('u02')` the same day → false. After a lesson skip, `skipUnit` → false.
  - `skipUnit` on a unit whose test was failed before (`units: [{ id: 'u00', bestScore: 0.5, attempts: 1 }]`) → true, then `skipBudgetLeft() === 0`.
  - An existing card (e.g. `w:hello` with lapses 2) is the same object/values after `skipUnit('u01')`.
  - `skipUnit` on the last A1 unit leaves `settings.uzRead === true` and `meta.uzReadAutoOffDone === false`.
  - `exportData()` after skips passes `AppDataSchema.parse` (import keeps working).

- [ ] **Step 2: Run `npx vitest run tests/appState.test.ts`.** Expected: the new tests FAIL.
- [ ] **Step 3: Implement the four `App` methods.**
- [ ] **Step 4: Run `npm run check`.** Expected: green.
- [ ] **Step 5: Commit** `src/app/state.ts tests/appState.test.ts` with "App: skip a lesson or a unit as known".

### Task 3: Home UI, strings and docs

**Files:**
- Modify: `src/i18n/uz.ts` (`home` section), `src/ui/home.ts`, `src/ui/styles.css`, `docs/LEARNING.md` (Curriculum: a "Bilaman" paragraph), `docs/PRODUCT.md` (Bosh tab line + Gamification: skips give no XP)
- Test: `tests/i18n.test.ts` already checks the strings (run it). The UI is checked in a browser.

**Interfaces:**
- Consumes: `App.skipBudgetLeft`, `skipPreview`, `skipLesson`, `skipUnit` (Task 2); `lessonToSkip`, `canSkipUnit` (Task 1); `confirmDialog` (`src/ui/feedback.ts`).

- [ ] **Step 1: Add the strings** to `uz.home` (wording may be polished, keep the meaning):
  - `skipLesson: (left: number) => \`Bu darsni bilaman · bugun yana ${left} ta\``
  - `skipUnit: 'Boʻlimni bilaman'`
  - `skipLimit: 'Bugun oʻtkazib yuborish chegarasi tugadi. Ertaga yana mumkin.'`
  - `skipLessonTitle: (n: number) => \`${n}-darsni oʻtkazib yuborasizmi?\``, `skipUnitTitle: (title: string) => \`«${title}» boʻlimini oʻtkazib yuborasizmi?\``
  - `skipWhat: (c: { words: number; letters: number; sounds: number }) => string`, for example "12 soʻz, 2 harf oʻrganilgan deb belgilanadi." It leaves out zero counts, and with all zeros it says "Dars oʻrganilgan deb belgilanadi."
  - `skipNote: 'Ular keyinroq takrorlashda bir marta chiqadi. Bekor qilib boʻlmaydi.'`, `skipYes: 'Ha, bilaman'`, `skipNo: 'Yoʻq'`
- [ ] **Step 2: Render the actions in `renderHome`.** After the unit-test node of each unit where `canSkipUnit` is true, add `div.unit-actions` with:
  - the lesson button when `lessonToSkip` gives an id: `btn`, disabled when budget < 1;
  - the unit button: `btn`, disabled when budget < 3;
  - `p.small.muted` with `skipLimit` when the budget is 0.
  
  On click: `confirmDialog({ title, text: skipWhat(preview), extra: skipNote, yes: skipYes, no: skipNo })`. If confirmed, disable both buttons and call the App method. The App's `emit()` re-renders home. Also show the unit-test score only when `attempts > 0`.
- [ ] **Step 3: Style `.unit-actions`** in `styles.css`: a column with gap 8px, a top margin, full-width buttons, and tap targets ≥ 48px (reuse `.btn`, no new colours).
- [ ] **Step 4: Update `docs/LEARNING.md` and `docs/PRODUCT.md`** with the rules from the spec (budget, known cards, no XP, records with `times: 0` and a unit passed with `bestScore < 0.8`).
- [ ] **Step 5: Run `npm run check` and `npm run build`.** Expected: green.
- [ ] **Step 6: Check in a browser at 360×800**, light and dark (`npm run preview`, or the e2e driver's setup). Skip a lesson, then the unit, then reach the limit message. Confirm that Lugʻat shows the words as "yodlangan" and that Grammatika opens the topic. Take screenshots for the owner.
- [ ] **Step 7: Run `npm run e2e`.** Expected: passes (the path flow is not broken).
- [ ] **Step 8: Commit** with "Home: Bilaman buttons to skip a known lesson or unit".
