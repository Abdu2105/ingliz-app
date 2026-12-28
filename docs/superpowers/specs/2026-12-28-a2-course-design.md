# A2 course

Approved by the owner on 2026-12-28 (conversation in Uzbek): approach 1.

## Goal

A learner who finished A1 goes on in the same app, with the same lesson types, to A2: talk about the past, plans, experience and opinions, and understand short everyday texts.

## Approaches

1. **24 units, 504 words, 25 grammar topics, shipped in batches of 4 (recommended).** About the size of A1. Learners get new units as soon as a batch is approved.
2. A short A2: 12 units, about 250 words. Half the review work, but it leaves out part of A2 grammar and too much everyday vocabulary to call the level complete.
3. The whole CEFR-J A2 list (1,265 words not yet taught). Far too much to review and to learn at 10 to 15 minutes a day.

## Where the words come from

A1 teaches 454 words; CEFR-J lists 640 more A1 entries (some are spelling variants or grammar forms). The most useful of those come first here: of 504 words, 295 are CEFR-J A1 and 209 are A2. 404 are also in NGSL, the list of the most frequent English words. Every word was checked against CEFR-J and against the A1 course; none repeats.

## Units

| # | Title | Topic | Grammar | Words |
|---|---|---|---|---|
| 28 | Men haqimda | About me | I work. I am working now.; It's mine. Whose is it? (`present-two`, `mine-yours`) | 23 |
| 29 | Kun tartibi | A busy day | a book, the book (`a-the`) | 22 |
| 30 | Bolalik xotiralari | Childhood | Where did you go? (`past-questions`) | 22 |
| 31 | Rejalar va orzular | Plans and dreams | I am going to travel (`going-to`) | 20 |
| 32 | Solishtirish | Comparing things | bigger than, more difficult than (`comparatives`) | 22 |
| 33 | Tabiat | Nature | the biggest, the most beautiful (`superlatives`) | 19 |
| 34 | Oshxonada | Cooking | some milk, any milk (`some-any`) | 24 |
| 35 | Restoranda | At a restaurant | Could I have …? Would you like …? (`polite-requests`) | 22 |
| 36 | Sogʻliq va maslahat | Health and advice | You should rest. You shouldn't smoke. (`should`) | 22 |
| 37 | Qoidalar | Rules | must, mustn't, have to (`must-have-to`) | 20 |
| 38 | Uy-roʻzgʻor | The home | too small, big enough (`too-enough`) | 24 |
| 39 | Ertangi ob-havo | Weather and predictions | It will rain. It won't rain. (`will`) | 19 |
| 40 | Yoʻl topish | Finding the way | across, through, along, into (`movement-prepositions`) | 21 |
| 41 | Aeroport va sayohat | Travelling | I went there to buy … (`to-purpose`) | 22 |
| 42 | Kutilmagan voqea | Accidents and events | I was sleeping when … (`past-continuous`) | 19 |
| 43 | Ish joyi | At work | slowly, carefully, well (`adverbs-ly`) | 21 |
| 44 | Taʼlim | Studying | I could read when I was five (`could`) | 22 |
| 45 | Pul va xarid | Money and shopping | something, anything, nothing (`something-anything`) | 21 |
| 46 | Kino, musiqa, kitob | Films, music, books | the man who …, the book that … (`who-that`) | 21 |
| 47 | Sport | Sport | want to play, enjoy playing (`verb-to-ing`) | 21 |
| 48 | Dunyo boʻylab | Around the world | Have you ever been to …? (`perfect-ever`) | 18 |
| 49 | Yangiliklar | News | just, already, yet (`perfect-just-yet`) | 20 |
| 50 | Texnologiya | Technology | If it rains, I will stay (`if-will`) | 20 |
| 51 | Fikr va his-tuygʻular | Opinions and feelings | I think that …, although … (`i-think-that`) | 19 |

## Each unit

- 4 to 5 word lessons, the grammar inside them, 2 or 3 sentence exercises, one "Oʻqish va tinglash" lesson with the speaking step, and the unit test. All of these exist already.
- Texts are longer than in A1: 8 to 12 lines. They use only taught words and grammar; the existing test checks it.
- uzRead stays available, but switches itself off once after unit 27, as today.

## Batches

Units 28–31, 32–35, 36–39, 40–43, 44–47, 48–51. For each: draft, owner's review on the phone page, then ship. Only a batch that is being worked on is added to `plan.json` and `data/`, so learners do not see a long row of "Tayyorlanmoqda" units.

## Code changes first

- `placementAvailable` needs every unit to be playable, so one A2 draft would hide the placement test. It must look only at the units its stages cover.
- A learner who passes every stage must start at unit 28, not be told that there are no A2 lessons. "A1 toʻliq" stays as the level.
- The path shows where A1 ends and A2 begins.
- A2 placement stages are added after the last batch.

## Out of scope

B1, passive voice, second and third conditionals, "used to", reported speech, recorded audio.

## Word plan

- **28 Men haqimda:** age, address, first name, last name, life, hometown, married, nationality, foreign, neighbor, together, introduce, smile, laugh, both, each other, really, still, kind, personal, talk, use, number
- **29 Kun tartibi:** wake, brush, shower, clean, begin, end, hurry, busy, ready, daily, until, during, once, twice, almost, again, soon, bath, towel, soap, put, keep
- **30 Bolalik xotiralari:** childhood, remember, story, grow, become, die, move, build, break, catch, hide, jump, climb, toy, doll, fight, cry, hold, past, tree, little, let
- **31 Rejalar va orzular:** plan, dream, hope, future, decide, idea, maybe, wish, try, change, join, enjoy, invite, wedding, guest, bride, spend, need, show, action
- **32 Solishtirish:** easy, difficult, hard, different, same, similar, better, worse, than, more, less, light, heavy, thick, thin, wide, high, low, deep, weak, dangerous, safe
- **33 Tabiat:** hill, lake, forest, island, coast, field, sky, star, moon, earth, nature, land, stone, flower, grass, leaf, most, best, worst
- **34 Oshxonada:** salt, butter, cheese, onion, carrot, garlic, pepper, oil, honey, lemon, grape, knife, fork, spoon, plate, bowl, boil, fry, bake, mix, cut, add, some, any
- **35 Restoranda:** restaurant, menu, order, waiter, meal, dish, bill, delicious, sweet, fresh, salad, pizza, ice cream, dessert, snack, thirsty, full, empty, else, instead, choose, share
- **36 Sogʻliq va maslahat:** health, healthy, fever, stomach, toothache, dentist, patient, heart, blood, bone, back, neck, shoulder, knee, feel, lie, advice, pill, worry, exercise, care, mean
- **37 Qoidalar:** rule, smoke, noise, quiet, wrong, true, law, police, careful, important, necessary, possible, impossible, wait, line, polite, rude, follow, touch, allow
- **38 Uy-roʻzgʻor:** furniture, shelf, mirror, lamp, stair, upstairs, downstairs, roof, yard, oven, refrigerator, washing machine, dirty, dry, wet, tidy, enough, repair, broken, comfortable, apartment, rent, large, own
- **39 Ertangi ob-havo:** storm, fog, windy, cloudy, temperature, degree, probably, perhaps, sure, umbrella, ice, heat, cool, bright, dark, sunlight, tonight, later, look
- **40 Yoʻl topish:** across, through, along, into, out of, corner, traffic, traffic light, bus stop, cross, road, square, mosque, museum, theater, post office, police station, tower, stadium, opposite, far
- **41 Aeroport va sayohat:** flight, fly, passenger, arrive, suitcase, tourist, abroad, journey, tour, vacation, boat, ship, camp, miss, seat, pilot, return, pack, visitor, sightseeing, stay, carry
- **42 Kutilmagan voqea:** accident, fall, hit, drop, burn, fire, shout, steal, thief, escape, afraid, surprised, danger, while, emergency, alone, save, push, pull
- **43 Ish joyi:** business, company, manager, boss, customer, meeting, interview, experience, skill, earn, successful, secretary, lawyer, scientist, team, quickly, slowly, carefully, easily, badly, well
- **44 Taʼlim:** university, college, subject, math, science, history, art, exam, grade, dictionary, grammar, sentence, mistake, correct, explain, understand, practice, spell, repeat, knowledge, example, describe
- **45 Pul va xarid:** cost, cash, credit card, coin, sale, size, receipt, lend, borrow, rich, poor, free, market, wallet, department store, something, anything, nothing, everything, someone, everyone
- **46 Kino, musiqa, kitob:** actor, singer, musician, concert, novel, magazine, newspaper, guitar, piano, audience, character, popular, famous, boring, exciting, funny, favorite, interesting, radio, picture, hero
- **47 Sport:** match, win, lose, player, coach, goal, tennis, basketball, volleyball, ski, skate, competition, strength, athlete, medal, kick, throw, golf, club, point, step
- **48 Dunyo boʻylab:** ever, adventure, strange, culture, tradition, ancient, castle, palace, king, queen, festival, snake, elephant, unforgettable, desert, foreigner, place, great
- **49 Yangiliklar:** just, already, yet, news, report, recently, receive, letter, envelope, stamp, post, program, television, event, surprise, information, publish, article, topic, paper
- **50 Texnologiya:** if, website, online, technology, machine, screen, battery, file, click, copy, print, chat, download, invent, useful, video game, modern, digital camera, headphone, page
- **51 Fikr va his-tuygʻular:** agree, disagree, opinion, believe, reason, problem, solve, worried, nervous, excited, bored, lonely, upset, lucky, feeling, trust, secret, joke, although
