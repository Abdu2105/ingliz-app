# Inglizcha

Oʻzbek tilida soʻzlashuvchilar uchun ingliz tilini noldan (CEFR A1) oʻrgatadigan ilova. Telefonda internetsiz ishlaydi.

- **Sayt:** https://abdu2105.github.io/ingliz-app/
- **Kod:** MIT litsenziyasi (`LICENSE`).
- **Kurs mazmuni** (`data/`): CC BY-SA 4.0 (`data/LICENSE`).

Bu fayl repo egasi uchun. Koʻp ishni Claude Code bajaradi: unga oʻzbekcha nima kerakligini aytsangiz kifoya. Quyida har bir ish qanday bajarilishi yozilgan, shunda nima boʻlayotganini bilasiz yoki oʻzingiz qila olasiz.

## Kompyuterda tayyorlash (bir marta)

1. Node.js 22 va Git oʻrnatilgan boʻlsin.
2. Repo papkasida `npm install` ni ishga tushiring.
3. Asosiy buyruqlar:
   - `npm run dev` — ilovani kompyuterda ochadi (http://localhost:5173/ingliz-app/);
   - `npm run check` — tekshiruv: turlar, testlar va kontent. Har oʻzgarishdan keyin yashil boʻlishi kerak.

## Soʻz qoʻshish yoki oʻzgartirish

Kurs mazmuni `data/` papkasidagi JSON fayllarda turadi:

| Fayl | Ichida nima bor |
|---|---|
| `data/words.json` | barcha soʻzlar: maʼnosi, talaffuzi (IPA), oʻzbekcha oʻqilishi, misol gaplar |
| `data/units/NN-nom.json` | boʻlimlar va darslar: qaysi darsda qaysi soʻzlar |
| `data/grammar/*.json` | grammatika mavzulari: tushuntirish, misollar, mashqlar |
| `data/sounds.json` | 0-boʻlim: harflar, tovushlar, juft soʻzlar |
| `data/credits.json` | manbalar va mualliflar |

**Mavjud soʻzni tuzatish** (masalan, tarjima):
1. `data/words.json` da soʻzni toping va `uz`, `uzRead` yoki `examples` ni oʻzgartiring.
2. `npm run check` ni ishga tushiring.
3. Commit qiling va push qiling (pastda "Saytga chiqarish" boʻlimiga qarang).

Siz oʻzingiz tuzatgan soʻz `approved` holatida qolaveradi.

**Yangi soʻz qoʻshish:**
1. Soʻzni `scripts/content/plan.json` dagi kerakli boʻlimning `words` roʻyxatiga yozing.
2. `npm run content:build` ni ishga tushiring. Skript soʻzni `draft` holatida qoʻshadi, IPA va misol gaplarni manbalardan oladi.
   - Manbalar `sources/` papkasida boʻlishi kerak. Boʻlmasa, avval `npm run content:fetch` ni ishga tushiring.
3. Tarjima va oʻqilishni Claude yozadi yoki oʻzingiz yozasiz.
4. Soʻzni koʻrib chiqish raundidan oʻtkazing (pastdagi boʻlim).

**Muhim qoida:** ilova faqat `approved` holatidagi kontentni koʻrsatadi. Boʻlimdagi biror soʻz hali `draft` yoki `fix` boʻlsa, boʻlim oʻquvchiga "Tayyorlanmoqda" boʻlib koʻrinadi.

Toʻliq qoidalar `docs/CONTENT.md` da: fayl tuzilishi, oʻzbekcha yozuv qoidalari, uzRead jadvali.

## Koʻrib chiqish raundi

Yangi yoki tuzatilgan kontent (`draft`/`fix`) siz tasdiqlaganingizdan keyingina darsda chiqadi. Koʻrib chiqishning ikki yoʻli bor.

**1. Telefonda (qulayi shu).** Claudeʼga "koʻrib chiqish sahifasini tayyorla" deng.
- U `npm run review:page-json` bilan roʻyxatni tayyorlab, claude.aiʼda sahifa ochib beradi.
- Har qatorga "Toʻgʻri" yoki "Tuzatish" ni bosasiz. Tuzatish kerak boʻlsa, izoh yozasiz yoki oʻzbekcha matnni oʻzingiz tuzatasiz.
- Tugatgach "tugatdim" deysiz. Claude qarorlarni `npm run review:import-decisions` bilan `data/` ga qoʻllaydi.
- "Tuzatish" deb belgilanganlarni Claude qayta yozadi va keyingi raundda sizga yana koʻrsatadi.

**2. Excel yoki Google Sheetsʼda.**
1. `npm run review:export` — `review.csv` faylini yaratadi.
2. Faylni oching. `status` ustuniga `ok` yoki `fix` yozing, `comment` ga sababini yozing. `uz`, `uzRead`, `example_uz` ni toʻgʻridan-toʻgʻri tuzatsangiz ham boʻladi.
3. Faylni **"CSV UTF-8"** shaklida saqlang.
4. `npm run review:import` — qarorlarni `data/` ga yozadi.

Raund `draft` va `fix` qolmaguncha takrorlanadi. Shundan keyin saytga chiqariladi.

## Saytga chiqarish (deploy)

Saytga chiqarish `main` tarmogʻiga push qilish orqali boʻladi:

```
npm run check
git add -A
git commit -m "..."
git push
```

Pushʼdan keyin GitHub Actions oʻzi tekshiradi, build qiladi va GitHub Pagesʼga joylaydi. Bu taxminan 1–2 daqiqa oladi.
- Natijani repoʻning **Actions** sahifasida koʻrasiz.
- Tekshiruv yiqilsa, sayt oʻzgarmaydi: eski versiya ishlab turaveradi.

**Telefonga yangi versiya qanday yetib boradi:**
- Ilova yangi versiyani fonda yuklab oladi.
- Dars, takrorlash yoki test ochiq boʻlmagan paytda ilova bir marta qayta yuklanadi va yangi versiya ishga tushadi. Dars oʻrtasida hech qachon yangilanmaydi.
- Darhol tekshirish uchun: Profil → **Yangilanishni tekshirish**.
- Profil pastidagi versiya qatoridagi sana va commit qaysi versiya oʻrnatilganini koʻrsatadi.

## Oʻquvchi natijasini zaxiralash va tiklash

Natijalar faqat shu telefonda saqlanadi: akkaunt ham, server ham yoʻq. Telefon almashsa yoki brauzer maʼlumotlari tozalansa, zaxirasiz hammasi yoʻqoladi.

**Zaxira qilish:** Profil → **Zaxira faylini yaratish**.
- `inglizcha-zaxira-YYYY-MM-DD.txt` fayli tayyorlanadi.
- Ulashish oynasi ochiladi: faylni Telegramdagi "Saved Messages"ga yuboring.
- Ilova oxirgi zaxiradan beri koʻp kun oʻtsa, bosh sahifada oʻzi eslatadi.

**Tiklash:** Profil → **Zaxiradan tiklash** → faylni tanlang.
- Ilova fayldagi natijani (ism, soʻzlar, darslar, XP, sana) koʻrsatib, tasdiq soʻraydi.
- Tiklaganda hozirgi natija fayldagisi bilan almashtiriladi.

**Ehtiyot boʻling:** brauzer sozlamalarida sayt maʼlumotlarini ("Clear data") oʻchirmang, natija oʻchib ketadi.

## Sinov uchun yordamchi narsalar

- **Hamma darslarni ochish:** Profil pastidagi versiya qatorini 5 marta tez bosing. Bu koʻrib chiqish rejimi: hamma darslar ochiladi. Yana 5 marta bossangiz, oʻchadi.
- **Kompyuterda avtomatik sinovlar:**
  - `npm run e2e` — ilovani Chromeʼda boshidan oxirigacha oʻtkazadi;
  - `node scripts/e2e/ui-audit.mjs` — ekranlarni kontrast, tugma nomlari va toshib ketish boʻyicha tekshiradi.
  - Ikkalasi uchun avval `npm run build` va `npx vite preview` ni ishga tushiring.

## Qarorlar qayerda yozilgan

| Fayl | Mavzu |
|---|---|
| `CLAUDE.md` | asosiy qoidalar va hujjatlar xaritasi |
| `docs/PRODUCT.md` | ekranlar, XP va seriya, ulashish, zaxira, yangilanish |
| `docs/LEARNING.md` | kurs tuzilishi, takrorlash jadvali (FSRS), mashq turlari, javob tekshirish |
| `docs/CONTENT.md` | kontent fayllari, manbalar va litsenziyalar, koʻrib chiqish tartibi |
| `prompts/` | ilova qurilgan bosqichlar (1 — dvigatel, 2 — kontent, 3 — sayqal) |
| `DESIGN-SESSION.md` | dastlabki muhokama (faqat tarix uchun; `docs/` bilan farq qilsa, `docs/` toʻgʻri) |
