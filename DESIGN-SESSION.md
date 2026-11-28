# Ingliz tili o'rganish app — dizayn suhbati (grilling)

Boshlangan: 2026-11-26. Maqsad: avval nimalar qilinishini aniqlash, keyin Claude Code uchun prompt yozish.
Holat: **Dizayn tugadi (2026-11-28, Q1–Q37). CLAUDE.md, docs/ va prompts/ yozildi.** Endi asosiy manba — `CLAUDE.md` + `docs/` (inglizcha); bu fayl faqat tarix.

**Qanday ishlatish:** `ingliz-app` papkasida Claude Code oching va yozing: "prompts/1-dvigatel.md ni bajar". Tugab, telefonda tekshirgach — yangi sessiyada `prompts/2-kontent.md`, keyin `prompts/3-sayqal.md`.

**Suhbatda so'ralmagan, men tanlagan standartlar** (docs/ da, o'zgartirish mumkin): oʻ/gʻ uchun U+02BB va tutuq uchun U+02BC; kun 04:00 da boshlanadi; har bir so'z = bitta FSRS kartasi, yo'nalish barqarorlikka qarab (yangi → tanlash, 7+ kun → yozish); o'quvchi faqat inglizcha yozadi; bo'lim testi ≥ 80%; "Easy" chegarasi 3 s / 6 s; Lighthouse ≥ 90.

## Kelishilgan qarorlar (2-bosqich, 2026-11-28)
Q8–Q16 — hammasi tavsiya bo'yicha qabul qilindi (pastdagi ro'yxat). Q14: GitHub akkaunti **bor** → GitHub Pages.

## Kelishilgan qarorlar (1-bosqich)

| # | Qaror |
|---|-------|
| Q1 | Interfeys **o'zbek tilida (lotin)**. Asosiy o'quvchi — 0 dan boshlayotgan tanish; muallif (ingliz tilini biladi) birga takrorlaydi. |
| Q2 | MVP ko'nikmalari: alifbo/tovushlar → lug'at (flashcard + spaced repetition) → oddiy grammatika. Audio — brauzer TTS (speechSynthesis). Gapirishni tekshirish keyinroq. |
| Q3 | **Gibrid**: asos statik (tekin, oflayn), AI keyinroq ixtiyoriy. Kontent fayldan yuklanadi yoki ochiq tekin manbalardan olinadi. |
| Q4 | **PWA** (asosiy ekranga qo'shiladi), keyin kerak bo'lsa Capacitor bilan APK. |
| Q5 | Promptni **Claude Code** bajaradi. |
| Q6 | Kuniga 10–15 daqiqa, qisqa darslar, streak, kunlik maqsad, spaced repetition. |
| Q7 | Progress **faqat telefonda** (localStorage/IndexedDB), login yo'q, JSON eksport/import. |

## 2-bosqich savollari (hammasi qabul qilindi)

- **Q8 Ikki kishi**: har kim o'z telefonida, "Natijamni ulashish" tugmasi (Telegram'ga qisqa hisobot). ➡️ B
- **Q9 O'qituvchi sifatida kontent qo'shish**: kontent `data/` papkasida JSON — kompyuterda tahrirlanadi. ➡️ B (app ichida "o'qituvchi rejimi" keyinroq)
- **Q10 MVP hajmi**: faqat A1 (alifbo, 300–500 so'z, 15–20 grammatika mavzusi), tuzilma A2+ ga tayyor. ➡️ A
- **Q11 Mashq turlari**: flashcard, test (EN↔UZ), tinglab tanlash, yozish, gap tuzish, juftlash, harf/tovushlar — hammasi. Talaffuz en-US, sozlamada en-GB. ➡️ hammasi
- **Q12 Dizayn**: toza + yengil o'yin elementlari (streak, XP, darslar yo'li), avto qorong'i rejim, katta tugmalar. ➡️ C
- **Q13 AI MVP'dami**: yo'q, keyingi versiyada; kodda joyi qoldiriladi. ➡️ A
- **Q14 Hosting**: GitHub Pages (akkaunt bo'lsa), aks holda Netlify Drop. ➡️ A/B
- **Q15 Texnologiya**: Vite + TypeScript + vite-plugin-pwa, framework'siz. (Sof HTML/JS — agar ko'p qo'lda tahrirlansa.) ➡️ B
- **Q16 Kontent tayyorlash**: CEFR-J A1 so'z ro'yxati (+NGSL), o'zbekcha tarjima/tushuntirishni build paytida Claude yozadi, misollar Tatoeba'dan (+Claude), muallif `review.csv` orqali tasdiqlaydi, "Mualliflar va manbalar" ekrani. Murojaat "siz", faqat lotin, kirill harflarini skript tekshiradi. ➡️ A

## 3-bosqich savollari (hammasi qabul qilindi, 2026-11-28)
- **Q17 O'quv dasturi tuzilmasi**: 0-bo'lim alifbo/tovushlar; keyin ~25–30 mavzuli bo'lim, har biri 3–5 dars; dars = 4–6 yangi so'z + mashqlar (~5–8 daq). Grammatika bo'limga bog'langan. ➡️ ha
- **Q18 SRS algoritmi**: FSRS (`ts-fsrs`, MIT), baho mashq natijasidan avtomatik (xato=Again, to'g'ri=Good, tez=Easy). ➡️ ha
- **Q19 Kunlik sessiya**: "Boshlash" → avval takrorlash (max 20), keyin yangi dars. Kunlik maqsad 5/10/15 daq, standart 10. ➡️ ha
- **Q20 Streak**: maqsad bajarilsa kun hisoblanadi; haftasiga 1 avtomatik "muzlatish". ➡️ ha
- **Q21 Eslatmalar**: MVP'da push yo'q. ➡️ ha
- **Q22 Darslarni ochish**: chiziqli; sozlamada yashirin "hammasini ochish". Placement test yo'q. ➡️ ha
- **Q23 Grammatika berilishi**: o'zbekcha qisqa karta (3–6 gap, 2–4 misol, o'zbek tili bilan taqqoslash) + mashqlar. ➡️ ha
- **Q24 Talaffuz yozuvi**: IPA + taxminiy o'zbekcha o'qilish (sozlamada o'chiriladi, A1 oxirida standart o'chiq). Alifbo + o'zbeklarga qiyin ~12 tovush. ➡️ ha
- **Q25 Yozma javob tekshirish**: katta-kichik harf/tinish/bo'shliq e'tiborsiz; 1 harf xato → "deyarli to'g'ri" (qabul, ko'rsatiladi); bir nechta qabul qilinadigan javob. ➡️ ha
- **Q26 Repo va litsenziya**: ochiq GitHub repo `ingliz-app`; kod MIT, `data/` CC BY-SA 4.0. ➡️ ha
- **Q27 Sifat/deploy**: Vitest (SRS, tekshiruv, saqlash), kontent validatsiya skripti, GitHub Actions → Pages. ➡️ ha

## 4-bosqich savollari (qabul qilindi, 2026-11-28; Q34 = **Android, Samsung** → asosiy nishon Chrome Android, Samsung Internet ham ishlashi kerak; TTS yo'q bo'lsa "Google Speech Services" o'rnatish yo'riqnomasi)
- **Q28 Ekranlar/navigatsiya**: pastki 4 tab — Bosh (yo'l + Boshlash), Lug'at, Grammatika, Profil (statistika, ulashish, zaxira, sozlamalar, mualliflar). Dars/natija — to'liq ekran. ➡️ ha
- **Q29 Onboarding**: 3 ekran — xush kelibsiz + ism, kunlik maqsad, ovoz tekshiruvi (inglizcha TTS ovozi yo'q bo'lsa — o'rnatish yo'riqnomasi). ➡️ ha
- **Q30 XP**: to'g'ri javob +1, dars tugashi +5, xatosiz dars +5. Reyting yo'q. ➡️ ha
- **Q31 JSON sxema**: words.json / units/*.json / grammar/*.json / sounds.json / credits.json; so'z mashqlari avtomatik generatsiya, gap tuzish va grammatika mashqlari qo'lda saqlanadi. ➡️ ha
- **Q32 Kontent pipeline**: content:fetch → content:build → review:export (review.csv) → review:import; ilovaga faqat `approved` so'zlar kiradi; xom manbalar repoga kirmaydi. ➡️ ha
- **Q33 Prompt bosqichlari**: 3 ta prompt (1: dvigatel + 2 namuna bo'lim + deploy; 2: kontent pipeline + to'liq A1; 3: sayqal) + repo'da CLAUDE.md. ➡️ ha
- **Q34 O'quvchi telefoni**: Android yoki iPhone? (iOS: faqat Safari orqali o'rnatish, saqlash cheklovlari) — **fakt, foydalanuvchi aytadi**
- **Q35 Ulashish formati**: Web Share API orqali qisqa matn (streak, bugungi daqiqa, so'zlar soni, qiyin so'zlar). ➡️ ha
- **Q36 Nomi va ikonka**: nom tanlash ("Inglizcha" tavsiya), oddiy SVG ikonka. ➡️ ha
- **Q37 Zaxira eslatmasi**: Profil'da "oxirgi zaxira: N kun oldin", 14 kunda bir eslatma; eksport fayli Telegram'ga ulashiladi; navigator.storage.persist(). ➡️ ha

## Muhit faktlari (tekshirilgan)
- Windows 11, Node v22.13.0, git 2.47.1. `gh` (GitHub CLI) o'rnatilmagan.

## Ochiq manbalar tadqiqoti (2026-11-26)

**So'z ro'yxati**
- CEFR-J Wordlist v1.6 (A1–B2) — tekin, iqtibos bilan ("CEFR-J Wordlist Version 1.6, Tono Laboratory, TUFS"). https://www.cefr-j.org/download.html
- NGSL 1.2 (2809 so'z) — CC BY-SA 4.0. https://www.newgeneralservicelist.com
- **Qo'shib bo'lmaydi**: Oxford 3000/5000, Cambridge EVP, SUBTLEX, Forvo.

**O'zbekcha tarjima** — eng zaif joy
- Tatoeba: inglizchaga bog'langan ~577 o'zbekcha gap (CC BY 2.0 FR).
- Wiktionary/kaikki.org: ~7200 so'zda o'zbekcha tarjima, CC BY-SA, ma'nolar tartibsiz, lotin/kirill aralash.
- OPUS: shovqinli, A1 uchun yaroqsiz. FreeDict/Apertium: en-uz juftligi yo'q.
- Xulosa: tarjimani LLM yozadi + ikki tilli odam ko'rib chiqadi (A1 uchun bir necha kunlik ish).
- Tekshirish kerak bo'lgan 4 xavf: noto'g'ri ma'no, ruscha o'zlashma vs o'zbekcha so'z, sen/siz, kirill harflari.

**Misol gaplar**: Tatoeba inglizcha gaplari (CC BY 2.0 FR, har bir gapga havola bilan iqtibos).

**Audio**: asosan TTS; alifbo/tovushlar uchun Lingua Libre (Wikimedia Commons, CC BY-SA, `Category:Lingua_Libre_pronunciation-eng`). Tatoeba audio — faqat CC BY / CC BY-SA belgilanganlari.

**IPA**: Wiktionary (kaikki) IPA, zaxira — CMUdict (BSD uslubida, ARPAbet → IPA).

**Grammatika**: Open Oregon "A Digital Workbook for Beginning ESOL" (CC BY) — inglizcha, o'zbekchaga qayta yozish kerak. LibreTexts ESL (CC BY-NC).

**Mavjud ochiq app'lar**: LibreLingo (AGPL, arxivlangan, en/uz kursi yo'q) — faqat kurs formati g'oyasi.

**Eslatma**: CC BY-SA ma'lumotdan yasalgan JSON ham CC BY-SA bo'ladi — ma'lumot fayllarini kod litsenziyasidan alohida saqlash va credits ekrani qilish.

## Davom ettirish
Yangi sessiyada: "ingliz-app dizayn suhbatini davom ettiramiz" deb, tepadagi "Qanday ishlatish" bo'yicha prompts/ dagi navbatdagi promptni bajaring.
