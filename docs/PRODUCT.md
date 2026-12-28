# Product and UI

App name on the home screen: **Inglizcha**. Icon: simple SVG, "Aa" on a coloured background, exported to the PWA icon sizes (including maskable).

## Navigation

Four bottom tabs:

1. **Bosh**: header with streak 🔥, XP and the daily-goal ring; below it the lesson path (units in order, each lesson shown as locked, open or done; units waiting for content approval read "Tayyorlanmoqda"). Only the unit the learner is working on is unfolded; every other unit folds to its title row with a ✓, lock or "Tayyorlanmoqda" badge and opens on tap. An unfolded unit that is not passed ends with the "Bilaman" buttons, to skip a known lesson or unit (one unit or three lessons a day, see `docs/LEARNING.md`). A large **Boshlash** button.
2. **Lug'at**: words the learner has met, with search, a play button, a status per word (yangi / o'rganilmoqda / yodlangan) and a qiyin filter; below, how many course words are still ahead.
3. **Grammatika**: explanation cards for the grammar topics covered so far, re-readable at any time; below, the topics still ahead, locked, each with the unit that opens it.
4. **Profil**:
   - statistics;
   - **Natijamni ulashish**;
   - backup (export/import, "Oxirgi zaxira: N kun oldin");
   - settings;
   - **Mualliflar va manbalar**;
   - a **Yangilanishni tekshirish** button;
   - the version: package version, build date and commit (hidden unlock, see `docs/LEARNING.md`).

Lessons, reviews, unit tests and their result screens are full screen with the tab bar hidden. A ✕ exits after the confirmation "Chiqsangiz, bu dars saqlanmaydi".

## Onboarding (first launch)

1. Welcome screen and the learner's name (used in the share message).
2. Daily goal: 5 / 10 / 15 minutes.
3. Voice check: play "Hello". With no English voice, show the TTS setup steps from `docs/LEARNING.md`.

Afterwards, offer "Bosh ekranga qo'shish" using `beforeinstallprompt` when the browser supports it, and show manual steps otherwise.

## Placement test

Bosh offers it on a card until the first lesson is done or the test is taken; Profil always has it, with the last result and, while that leaves units to skip, a button that shows the result and its choice again. It runs full screen: an intro, the questions (the answer is marked right or wrong and the next question follows by itself; "Bilmayman" skips one), then the level, the score per skill, and two buttons: start at the found unit, or study everything. The rules are in `docs/LEARNING.md`.

## Gamification

Light-touch. Motivation for one beginner, not competition.
- **XP**: +1 per correct answer, +5 per finished lesson, +5 more for a lesson with no mistakes. No leaderboards or leagues. A finished unit test earns the same as a lesson; reviews and practice earn only the +1 per correct answer. Skipping a lesson or unit ("Bilaman") earns nothing.
- **Streak**: a day counts when the daily goal is met. One **muzlatish** per ISO week is applied automatically to a single missed day; it does not accumulate. A freeze bridges a missed day only when the day before it was met; the frozen day keeps the streak alive but does not add to the count. Today never breaks the streak before it ends.
- **Results**: a lesson result screen shows XP earned, accuracy, and the words to watch.

## Sharing

**Natijamni ulashish** uses the Web Share API, so the learner can pick Telegram. Without it, the text is copied and a toast confirms. The text looks like this:

```
📚 {ism} — ingliz tili
🔥 {streak} kun ketma-ket · bugun {daqiqa} daq
✅ {darslar} ta dars · {harflar} harf, {tovushlar} tovush, {soʻzlar} soʻz oʻrganildi
⚠️ Qiyin soʻzlar: {up to 3 qiyin words}
```

- **No zeros.** A zero count is left out, and a line left with nothing is dropped, so the message after the very first lesson does not read "0, 0, 0". With no streak yet the second line is "⏱ Bugun {daqiqa} daq"; with no minutes today it loses the "bugun" part (or disappears).
  Example after the first letters lesson: `📚 Abdurahim — ingliz tili` / `⏱ Bugun 2 daq` / `✅ 1 ta dars · 4 harf oʻrganildi`.
- "dars" counts lessons finished (unit tests not included). Letters, sounds and words count the items met so far (items with a card).
- Minutes are whole minutes, rounded down.
- Without a name the first line is "📚 Ingliz tili". The qiyin line is left out when there are none.

## Backup

Progress exists only on the phone, so the app protects it.
- **Export**: versioned JSON saved as `inglizcha-zaxira-YYYY-MM-DD.txt` (`text/plain`), shared through the Web Share API (to Telegram "Saved Messages"), or downloaded as a fallback. It is `.txt` because Chrome on Android shares only allow-listed file types and `.json` is not one of them. Import accepts `.txt` and `.json`.
- **Import**: validate the file, show what it contains, and replace progress only after confirmation.
- **Reminder**: show a gentle reminder when the last backup is 14+ days old. With no backup yet, the 14 days count from the first finished or skipped lesson.
- **File format**: `{ app: "inglizcha", format: 1, exportedAt, data }`. A file from a newer format is refused with a request to update the app.
- **Import replaces everything**, settings included (name, goal, theme…), not only progress.
- **Persistent storage**: call `navigator.storage.persist()` after the first finished lesson.
- **Migrations**: the IndexedDB schema is versioned with migrations, so updates never lose progress.

## Settings

- Daily goal
- Accent (en-US / en-GB)
- uzRead on/off
- Theme (auto / light / dark)
- Sound effects on/off
- Learner name

## Visual design

- **Style**: clean and calm, with light game elements. The theme follows `prefers-color-scheme` unless overridden.
- **Layout**: mobile-first single column that works from 360 px wide.
- **Readability**: tap targets ≥ 48 px and body text ≥ 18 px. The learner may have weak eyesight and is new to apps like this.
- **Feedback**: right answers turn green and wrong ones red, each with a short message and an optional sound effect. Motion stays subtle and honours `prefers-reduced-motion`.
- **Fonts**: system font stack, nothing loaded from outside.

## Updates, offline and testing aids

- The service worker precaches every built file, including each `data/` JSON (bundled as a hashed asset, so a content change always ships as a new file). A new deploy downloads in the background and is applied (one reload) as soon as no lesson, review, test, results screen, sub page or onboarding is on screen; it never reloads the app under the learner (`src/app/update.ts`). The Profil button asks the server at once and says whether the app is up to date, is updating, or is offline.
- **Dev clock**: opening the app with `?devclock=N` shifts its clock N days forward (saved on the device, shown as a red badge); `?devclock=0` clears it. It ships in production builds so the owner can test reviews on a phone; learners never see it unless they type the parameter.
- `npm run e2e` drives the built app in local Chrome at 360×800 (light and dark) through the whole phase-1 flow; `scripts/e2e/pwa-check.mjs <url>` checks installability, precache and an offline reload.
