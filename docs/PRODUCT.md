# Product and UI

App name on the home screen: **Inglizcha**. Icon: simple SVG, "Aa" on a coloured background, exported to the PWA icon sizes (including maskable).

## Navigation

Four bottom tabs:

1. **Bosh**: header with streak 🔥, XP and the daily-goal ring; below it the lesson path (units in order, each lesson shown as locked, open or done; units waiting for content approval read "Tayyorlanmoqda"); a large **Boshlash** button.
2. **Lug'at**: words the learner has met, with search, a play button, a status per word (yangi / o'rganilmoqda / yodlangan) and a qiyin filter.
3. **Grammatika**: explanation cards for the grammar topics covered so far, re-readable at any time.
4. **Profil**:
   - statistics;
   - **Natijamni ulashish**;
   - backup (export/import, "Oxirgi zaxira: N kun oldin");
   - settings;
   - **Mualliflar va manbalar**;
   - the version number (hidden unlock, see `docs/LEARNING.md`).

Lessons, reviews, unit tests and their result screens are full screen with the tab bar hidden. A ✕ exits after the confirmation "Chiqsangiz, bu dars saqlanmaydi".

## Onboarding (first launch)

1. Welcome screen and the learner's name (used in the share message).
2. Daily goal: 5 / 10 / 15 minutes.
3. Voice check: play "Hello". With no English voice, show the TTS setup steps from `docs/LEARNING.md`.

Afterwards, offer "Bosh ekranga qo'shish" using `beforeinstallprompt` when the browser supports it, and show manual steps otherwise.

## Gamification

Light-touch. Motivation for one beginner, not competition.
- **XP**: +1 per correct answer, +5 per finished lesson, +5 more for a lesson with no mistakes. No leaderboards or leagues.
- **Streak**: a day counts when the daily goal is met. One **muzlatish** per ISO week is applied automatically to a single missed day; it does not accumulate.
- **Results**: a lesson result screen shows XP earned, accuracy, and the words to watch.

## Sharing

**Natijamni ulashish** uses the Web Share API, so the learner can pick Telegram. Without it, the text is copied and a toast confirms. The text looks like this:

```
📚 {ism} — ingliz tili
🔥 {streak} kun ketma-ket · bugun {daqiqa} daq
✅ {soni} soʻz oʻrganildi
⚠️ Qiyin soʻzlar: {up to 3 qiyin words}
```

## Backup

Progress exists only on the phone, so the app protects it.
- **Export**: a versioned JSON file (`inglizcha-zaxira-YYYY-MM-DD.json`) shared through the Web Share API (to Telegram "Saved Messages"), or downloaded as a fallback.
- **Import**: validate the file, show what it contains, and replace progress only after confirmation.
- **Reminder**: show a gentle reminder when the last backup is 14+ days old.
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
