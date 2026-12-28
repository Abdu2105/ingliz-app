/** Renders one lesson step: flashcards, the grammar card, each exercise type and the match round. */
import type { App } from '../app/state';
import type { Word } from '../content/schema';
import { checkAnswer, type Outcome } from '../engine/answer';
import { parseItemKey, type ItemKey } from '../engine/items';
import type { Exercise, MatchPair, Step, TextLine } from '../engine/lesson';
import { shuffle } from '../engine/rng';
import { uz } from '../i18n/uz';
import { h } from './dom';
import { speakView } from './speak';
import { audioRow, playButton } from './voice';

export interface Answered {
  outcome: Outcome;
  given: string;
  expected: string;
  /** Text to speak when showing the correct answer. */
  speak: string;
}

export interface StepEnv {
  app: App;
  /** An exercise was answered. */
  answered(a: Answered): void;
  /** A non-exercise step (flashcard, grammar card, match round) is finished. */
  done(): void;
  /** Registers what to clean up when the step is left, by finishing it or leaving the lesson. */
  onLeave?(fn: () => void): void;
}

const ipaOf = (app: App, w: Word) => `/${app.settings.accent === 'gb' ? w.ipa.gb : w.ipa.us}/`;

function wordHeader(app: App, w: Word): HTMLElement[] {
  return [
    h('div', { class: 'hero', lang: 'en', text: w.en }),
    audioRow(app, w.en),
    h('div', { class: 'ipa', lang: 'en', text: ipaOf(app, w) }),
    app.settings.uzRead ? h('div', { class: 'uzread', text: `[${w.uzRead}]` }) : null,
  ].filter((x): x is HTMLElement => x !== null);
}

function continueButton(env: StepEnv, label: string = uz.lesson.gotIt): HTMLElement {
  return h('div', { class: 'lesson-foot' }, h('button', { class: 'btn primary block big', text: label, on: { click: () => env.done() } }));
}

// ---------------------------------------------------------------- introductions

function flashcard(item: ItemKey, env: StepEnv): HTMLElement {
  const { app } = env;
  const { kind, id } = parseItemKey(item);
  if (kind === 'word') {
    const w = app.course.words.get(id)!;
    const ex = w.examples[0];
    setTimeout(() => void app.speaker.speak(w.en), 250);
    return h(
      'div',
      { class: 'flash pop' },
      h('div', { class: 'prompt', text: uz.lesson.newWord }),
      ...wordHeader(app, w),
      h('div', { class: 'meaning', text: w.uz.join(', ') }),
      ex
        ? h(
            'div',
            { class: 'example' },
            h('div', { class: 'row' }, h('div', { class: 'en spacer', lang: 'en', text: ex.en }), playButton(app, ex.en)),
            h('div', { class: 'muted', text: ex.uz }),
          )
        : null,
      continueButton(env),
    );
  }
  if (kind === 'letter') {
    const l = app.course.letters.get(id)!;
    setTimeout(() => void app.speaker.speak(l.id.toUpperCase()), 250);
    return h(
      'div',
      { class: 'flash pop' },
      h('div', { class: 'prompt', text: uz.lesson.newLetter }),
      h('div', { class: 'letter-big', lang: 'en', text: `${l.id.toUpperCase()} ${l.id}` }),
      audioRow(app, l.id.toUpperCase()),
      h('p', null, h('b', { text: `${uz.lesson.letterName}: ` }), `/${l.nameIpa}/ — “${l.nameUz}”`),
      h('p', null, h('b', { text: `${uz.lesson.letterSound}: ` }), `/${l.soundIpa}/`),
      h('p', { class: 'muted', text: l.note }),
      h(
        'div',
        { class: 'example' },
        h(
          'div',
          { class: 'row' },
          h('div', { class: 'spacer' }, h('div', { class: 'en', lang: 'en', text: l.example.en }), h('div', { class: 'muted', text: `/${l.example.ipa}/ — ${l.example.uz}` })),
          playButton(app, l.example.en),
        ),
      ),
      continueButton(env),
    );
  }
  if (kind === 'sound') {
    const s = app.course.sounds.get(id)!;
    return h(
      'div',
      { class: 'pop' },
      h('div', { class: 'prompt', text: uz.lesson.newSound }),
      h('div', { class: 'hero', lang: 'en', text: s.ipa }),
      h('h2', { text: s.title }),
      h('p', { class: 'grammar-text', text: s.explanation }),
      h('h3', { text: uz.lesson.examples }),
      h(
        'ul',
        { class: 'ex-list' },
        s.examples.map((e) =>
          h('li', null, playButton(app, e.en), h('div', null, h('b', { lang: 'en', text: e.en }), ' ', h('span', { class: 'muted', text: `/${e.ipa}/ — ${e.uz}` }))),
        ),
      ),
      h('h3', { text: uz.lesson.pairs, style: { marginTop: '16px' } }),
      ...s.pairs.map((pair) =>
        h(
          'div',
          { class: 'pair-row' },
          pair.map((p) =>
            h(
              'button',
              { class: 'btn', on: { click: () => void app.speaker.speak(p.en) } },
              h('span', { lang: 'en', text: `▶ ${p.en}` }),
              h('span', { class: 'small muted', text: p.uz }),
            ),
          ),
        ),
      ),
      continueButton(env),
    );
  }
  throw new Error(`no flashcard for ${item}`);
}

export function grammarCard(app: App, topicId: string, footer?: HTMLElement, label = true): HTMLElement {
  const g = app.course.grammar.get(topicId)!;
  // The explanation goes through the Explainer seam (CLAUDE.md), so an AI-backed one can take over.
  const text = h('p', { class: 'grammar-text' });
  void app.explainer.explainGrammar(topicId).then(
    (t) => (text.textContent = t ?? g.explanation),
    () => (text.textContent = g.explanation),
  );
  return h(
    'div',
    { class: 'pop' },
    label ? h('div', { class: 'prompt', text: uz.lesson.grammar }) : null,
    h('h2', { lang: 'en', text: g.title }),
    text,
    h(
      'ul',
      { class: 'ex-list' },
      g.examples.map((e) =>
        h('li', null, playButton(app, e.en), h('div', null, h('div', { lang: 'en', text: e.en, style: { fontWeight: '600' } }), h('div', { class: 'muted', text: e.uz }))),
      ),
    ),
    footer ?? null,
  );
}

// ---------------------------------------------------------------- exercises

function optionsExercise(
  env: StepEnv,
  opts: { prompt: string; head: (HTMLElement | null)[]; options: string[]; answer: string; letters?: boolean; speak: string; label?: (o: string) => string; lang?: string },
): HTMLElement {
  const wrap = h('div', { class: 'options' + (opts.letters || opts.options.length === 2 ? ' grid2' : '') });
  const buttons = opts.options.map((o) => {
    const b = h('button', {
      class: 'option' + (opts.letters ? ' letter' : ''),
      lang: opts.lang,
      text: opts.label ? opts.label(o) : o,
      on: {
        click: () => {
          for (const x of buttons) x.disabled = true;
          const ok = o === opts.answer;
          b.classList.add(ok ? 'correct' : 'wrong');
          if (!ok) buttons[opts.options.indexOf(opts.answer)]?.classList.add('correct');
          env.answered({
            outcome: ok ? 'correct' : 'wrong',
            given: o,
            expected: opts.label ? opts.label(opts.answer) : opts.answer,
            speak: opts.speak,
          });
        },
      },
    });
    return b;
  });
  wrap.append(...buttons);
  return h('div', { class: 'pop' }, h('div', { class: 'prompt', text: opts.prompt }), ...opts.head.filter(Boolean), wrap);
}

function typeExercise(env: StepEnv, ex: Extract<Exercise, { type: 'typeUzEn' }>, speak: string): HTMLElement {
  const input = h('input', {
    class: 'text',
    type: 'text',
    lang: 'en',
    autocomplete: 'off',
    autocapitalize: 'off',
    autocorrect: 'off',
    spellcheck: false,
    enterkeyhint: 'done',
    placeholder: uz.lesson.typePlaceholder,
    'aria-label': uz.lesson.prompts.typeUzEn,
  });
  const check = h('button', { class: 'btn primary block big', text: uz.common.check, disabled: true });
  const submit = () => {
    if (!input.value.trim() || check.disabled) return;
    check.disabled = true;
    input.disabled = true;
    const r = checkAnswer(input.value, ex.accepted);
    input.classList.add(r.result === 'wrong' ? 'wrong' : 'correct');
    check.remove();
    env.answered({ outcome: r.result, given: input.value, expected: r.expected, speak });
  };
  input.addEventListener('input', () => (check.disabled = !input.value.trim()));
  input.addEventListener('keydown', (e) => e.key === 'Enter' && submit());
  check.addEventListener('click', submit);
  setTimeout(() => input.focus(), 50);
  return h(
    'div',
    { class: 'pop' },
    h('div', { class: 'prompt', text: uz.lesson.prompts.typeUzEn }),
    h('div', { class: 'hero uz', text: ex.uz }),
    input,
    h('div', { class: 'lesson-foot' }, check),
  );
}

function buildExerciseView(env: StepEnv, ex: Extract<Exercise, { type: 'build' }>): HTMLElement {
  const area = h('div', { class: 'answer-area', 'aria-label': uz.lesson.buildEmpty });
  const hint = h('span', { class: 'muted', text: uz.lesson.buildEmpty });
  area.append(hint);
  const bank = h('div', { class: 'tile-bank' });
  const placed: { word: string; bankTile: HTMLButtonElement; areaTile: HTMLButtonElement }[] = [];
  const check = h('button', { class: 'btn primary block big', text: uz.common.check, disabled: true });
  const refresh = () => {
    check.disabled = placed.length === 0;
    hint.style.display = placed.length ? 'none' : '';
  };
  for (const word of ex.tiles) {
    const bankTile = h('button', { class: 'tile', lang: 'en', text: word });
    bankTile.addEventListener('click', () => {
      if (bankTile.classList.contains('used') || check.dataset.locked) return;
      bankTile.classList.add('used');
      const areaTile = h('button', { class: 'tile pop', lang: 'en', text: word });
      const entry = { word, bankTile, areaTile };
      areaTile.addEventListener('click', () => {
        if (check.dataset.locked) return;
        placed.splice(placed.indexOf(entry), 1);
        areaTile.remove();
        bankTile.classList.remove('used');
        refresh();
      });
      placed.push(entry);
      area.append(areaTile);
      refresh();
    });
    bank.append(bankTile);
  }
  check.addEventListener('click', () => {
    if (!placed.length) return;
    check.dataset.locked = '1';
    const given = placed.map((p) => p.word).join(' ');
    const r = checkAnswer(given, ex.accepted);
    for (const p of placed) p.areaTile.classList.add(r.result === 'wrong' ? 'wrong' : 'correct');
    check.remove();
    env.answered({ outcome: r.result, given, expected: r.expected, speak: ex.accepted[0]! });
  });
  return h(
    'div',
    { class: 'pop' },
    h('div', { class: 'prompt', text: uz.lesson.prompts.build }),
    h('div', { class: 'hero uz', style: { fontSize: '1.4rem' }, text: ex.uz }),
    area,
    bank,
    h('div', { class: 'lesson-foot' }, check),
  );
}

function exerciseView(ex: Exercise, env: StepEnv): HTMLElement {
  const { app } = env;
  switch (ex.type) {
    case 'choiceEnUz': {
      setTimeout(() => void app.speaker.speak(ex.en), 200);
      return optionsExercise(env, {
        prompt: uz.lesson.prompts.choiceEnUz,
        head: [h('div', { class: 'hero', lang: 'en', text: ex.en }), h('div', { class: 'audio-row' }, playButton(app, ex.en))],
        options: ex.options,
        answer: ex.answer,
        speak: ex.en,
      });
    }
    case 'choiceUzEn':
      return optionsExercise(env, {
        prompt: uz.lesson.prompts.choiceUzEn,
        head: [h('div', { class: 'hero uz', text: ex.uz })],
        options: ex.options,
        answer: ex.answer,
        speak: ex.answer,
        lang: 'en',
      });
    case 'listen':
      setTimeout(() => void app.speaker.speak(ex.audio), 200);
      return optionsExercise(env, {
        prompt: uz.lesson.prompts.listen,
        head: [audioRow(app, ex.audio, 'huge')],
        options: ex.options,
        answer: ex.answer,
        speak: ex.audio,
        lang: 'en',
      });
    case 'typeUzEn': {
      const w = app.course.words.get(parseItemKey(ex.item).id);
      return typeExercise(env, ex, w?.en ?? ex.accepted[0]!);
    }
    case 'build':
      return buildExerciseView(env, ex);
    case 'sentence':
      if (ex.audio) return sentenceStep({ audio: ex.en, options: ex.options, answer: ex.answer }, env);
      return optionsExercise(env, {
        prompt: uz.lesson.prompts.sentenceRead,
        head: [h('div', { class: 'hero', lang: 'en', style: { fontSize: '1.4rem' }, text: ex.en })],
        options: ex.options,
        answer: ex.answer,
        speak: ex.en,
      });
    case 'passage': {
      const listen = ex.mode === 'listen';
      const all = ex.lines.map((l) => l.en).join(' ');
      if (listen) setTimeout(() => void app.speaker.speak(all), 200);
      return optionsExercise(env, {
        prompt: listen ? uz.lesson.prompts.passageListen : uz.placement.readingPrompt,
        head: [listen ? audioRow(app, all, 'huge') : textLines(app, ex.lines, false), h('p', { style: { fontWeight: '700' }, text: ex.question })],
        options: ex.options,
        answer: ex.answer,
        speak: '',
      });
    }
    case 'sound': {
      setTimeout(() => void app.speaker.speak(ex.audio), 200);
      const isLetter = ex.prompt !== 'pair';
      return optionsExercise(env, {
        prompt: uz.lesson.prompts[ex.prompt],
        head: [audioRow(app, ex.audio, 'huge')],
        options: ex.options,
        answer: ex.answer,
        letters: isLetter,
        speak: ex.audio,
        lang: 'en',
        ...(isLetter ? { label: (o: string) => `${o.toUpperCase()} ${o}` } : {}),
      });
    }
  }
}

// ---------------------------------------------------------------- reading lessons

/** A text line by line, each line playable; a dialogue names its speakers. */
function textLines(app: App, lines: TextLine[], translated: boolean): HTMLElement {
  const list = h(
    'ul',
    { class: 'ex-list' },
    lines.map((l) =>
      h(
        'li',
        null,
        app.speaker.hasVoice ? playButton(app, l.en) : null,
        h(
          'div',
          null,
          l.who ? h('div', { class: 'small muted', lang: 'en', text: l.who }) : null,
          h('div', { lang: 'en', style: { fontWeight: '600' }, text: l.en }),
          translated ? h('div', { class: 'muted', text: l.uz }) : null,
        ),
      ),
    ),
  );
  return h('div', { class: 'card' }, list);
}

function textView(step: Extract<Step, { kind: 'text' }>, env: StepEnv): HTMLElement {
  return h(
    'div',
    { class: 'pop' },
    h('div', { class: 'prompt', text: step.translated ? uz.lesson.prompts.textTranslated : uz.lesson.prompts.textRead }),
    textLines(env.app, step.lines, step.translated),
    continueButton(env, uz.common.continue),
  );
}

// ---------------------------------------------------------------- placement test

export function sentenceStep(q: { audio: string; options: string[]; answer: string }, env: StepEnv): HTMLElement {
  setTimeout(() => void env.app.speaker.speak(q.audio), 200);
  return optionsExercise(env, {
    prompt: uz.placement.sentencePrompt,
    head: [audioRow(env.app, q.audio, 'huge')],
    options: q.options,
    answer: q.answer,
    speak: q.audio,
  });
}

export function readingStep(q: { text: string; question: string; options: string[]; answer: string }, env: StepEnv): HTMLElement {
  return optionsExercise(env, {
    prompt: uz.placement.readingPrompt,
    head: [h('p', { class: 'card', lang: 'en', text: q.text }), h('p', { style: { fontWeight: '700' }, text: q.question })],
    options: q.options,
    answer: q.answer,
    speak: '',
  });
}

// ---------------------------------------------------------------- match round

function matchView(pairs: MatchPair[], env: StepEnv): HTMLElement {
  const { app } = env;
  const left = shuffle(pairs, Math.random);
  const right = shuffle(pairs, Math.random);
  let selectedLeft: { pair: MatchPair; btn: HTMLButtonElement } | null = null;
  let selectedRight: { pair: MatchPair; btn: HTMLButtonElement } | null = null;
  let matched = 0;
  const status = h('div');

  const tryMatch = () => {
    if (!selectedLeft || !selectedRight) return;
    const l = selectedLeft;
    const r = selectedRight;
    selectedLeft = selectedRight = null;
    l.btn.classList.remove('selected');
    r.btn.classList.remove('selected');
    if (l.pair === r.pair) {
      for (const b of [l.btn, r.btn]) {
        b.classList.add('matched');
        b.disabled = true;
      }
      matched++;
      if (matched === pairs.length) {
        status.replaceChildren(
          h('div', { class: 'feedback ok pop' }, h('div', { class: 'title', text: uz.lesson.matchDone }), h('button', { class: 'btn primary block big', text: uz.common.continue, on: { click: () => env.done() } })),
        );
      }
    } else {
      for (const b of [l.btn, r.btn]) {
        b.classList.add('wrong', 'shake');
        setTimeout(() => b.classList.remove('wrong', 'shake'), 600);
      }
    }
  };

  const col = (items: MatchPair[], side: 'en' | 'uz') =>
    h(
      'div',
      { class: 'col' },
      items.map((pair) => {
        const btn = h('button', { class: 'option', lang: side === 'en' ? 'en' : 'uz', text: side === 'en' ? pair.en : pair.uz });
        btn.addEventListener('click', () => {
          if (side === 'en') {
            void app.speaker.speak(pair.en);
            selectedLeft?.btn.classList.remove('selected');
            selectedLeft = { pair, btn };
          } else {
            selectedRight?.btn.classList.remove('selected');
            selectedRight = { pair, btn };
          }
          btn.classList.add('selected');
          tryMatch();
        });
        return btn;
      }),
    );

  return h('div', { class: 'pop' }, h('div', { class: 'prompt', text: uz.lesson.prompts.match }), h('div', { class: 'match' }, col(left, 'en'), col(right, 'uz')), status);
}

export function renderStep(step: Step, env: StepEnv): HTMLElement {
  switch (step.kind) {
    case 'flashcard':
      return flashcard(step.item, env);
    case 'grammar':
      return grammarCard(env.app, step.topicId, continueButton(env, uz.common.continue));
    case 'exercise':
      return exerciseView(step.exercise, env);
    case 'text':
      return textView(step, env);
    case 'speak':
      return speakView(step.lines, env);
    case 'match':
      return matchView(step.pairs, env);
  }
}
