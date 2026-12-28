/** "Endi siz ayting": say a line aloud, then compare it with the model by ear. Optional, not marked. */
import { Recorder } from '../audio/recorder';
import type { TextLine } from '../engine/lesson';
import { uz } from '../i18n/uz';
import { h } from './dom';
import type { StepEnv } from './steps';
import { audioRow } from './voice';

export function speakView(lines: TextLine[], env: StepEnv): HTMLElement {
  const { speaker } = env.app;
  const own = new Audio();
  const line = h('div');
  const panel = h('div', { class: 'stack', role: 'status', 'aria-live': 'polite' });
  let index = 0;
  let url = '';
  /** A newer playback, or leaving, makes the running comparison stop. */
  let playing = 0;
  let noMic: string | null = null;

  const silence = () => {
    playing++;
    speaker.stop();
    own.pause();
  };
  const compare = async () => {
    silence();
    const mine = playing;
    await speaker.speak(lines[index]!.en);
    if (mine !== playing) return;
    own.src = url;
    // The browser may refuse to play; the button is there to try again.
    await own.play().catch(() => {});
  };
  // Playing the model by hand takes over from the comparison.
  line.addEventListener('click', () => (playing++, own.pause()), true);
  const recorder = new Recorder((u) => {
    url = u;
    showCompare();
  });
  env.onLeave?.(() => {
    silence();
    recorder.dispose();
  });

  const button = (text: string, cls: string, click: () => void) => h('button', { class: `btn block ${cls}`, text, on: { click } });
  const nextLine = () => {
    silence();
    index++;
    if (index < lines.length) showLine();
    else env.done();
  };
  const record = async () => {
    silence();
    panel.replaceChildren(h('p', { class: 'muted', text: uz.common.loading }));
    const result = await recorder.start();
    if (result === 'recording') {
      panel.replaceChildren(h('p', { class: 'rec-on', text: uz.lesson.speak.recording }), button(`⏹ ${uz.lesson.speak.stop}`, 'primary big', () => recorder.stop()));
    } else {
      noMic = uz.lesson.speak[result];
      showIdle();
    }
  };
  function showIdle(): void {
    if (noMic) panel.replaceChildren(h('p', { text: noMic }), button(uz.lesson.speak.said, 'primary big', nextLine));
    else
      panel.replaceChildren(
        h('p', { text: uz.lesson.speak.how }),
        button(`🎙 ${uz.lesson.speak.record}`, 'primary big', () => void record()),
        h('p', { class: 'small muted', text: uz.lesson.speak.private }),
      );
  }
  function showCompare(): void {
    panel.replaceChildren(
      h('p', { text: uz.lesson.speak.compare }),
      button(`▶ ${uz.lesson.speak.again}`, '', () => void compare()),
      button(uz.lesson.speak.retry, '', () => void record()),
      button(uz.lesson.speak.good, 'primary big', nextLine),
    );
    void compare();
  }
  function showLine(): void {
    const l = lines[index]!;
    line.replaceChildren(
      h('div', { class: 'small muted', text: uz.lesson.progress(index + 1, lines.length) }),
      h('div', { class: 'hero', lang: 'en', style: { fontSize: '1.4rem' }, text: l.en }),
      h('p', { class: 'muted', style: { textAlign: 'center' }, text: l.uz }),
      audioRow(env.app, l.en),
    );
    showIdle();
    const mine = playing;
    setTimeout(() => mine === playing && void speaker.speak(l.en), 250);
  }

  showLine();
  return h(
    'div',
    { class: 'pop' },
    h('div', { class: 'prompt', text: uz.lesson.prompts.speak }),
    line,
    panel,
    h('div', { class: 'lesson-foot' }, h('button', { class: 'btn link block', text: uz.lesson.speak.skip, on: { click: () => env.done() } })),
  );
}
