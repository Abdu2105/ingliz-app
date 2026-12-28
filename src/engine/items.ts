/** Scheduler items: every word, hand-written exercise, letter and sound gets one FSRS card. */

/** `text` marks questions of a reading lesson: logged like items, but never given a card. */
export type ItemKind = 'word' | 'exercise' | 'letter' | 'sound' | 'text';

type Prefix = 'w' | 'x' | 'l' | 's' | 't';

/** Stable storage key, e.g. "w:hello", "x:u01l1b1", "l:a", "s:th". */
export type ItemKey = `${Prefix}:${string}`;

const PREFIX: Record<ItemKind, Prefix> = { word: 'w', exercise: 'x', letter: 'l', sound: 's', text: 't' };
const KIND: Record<string, ItemKind> = { w: 'word', x: 'exercise', l: 'letter', s: 'sound', t: 'text' };

export function itemKey(kind: ItemKind, id: string): ItemKey {
  return `${PREFIX[kind]}:${id}`;
}

export function isKind(key: string, kind: ItemKind): boolean {
  return key.startsWith(`${PREFIX[kind]}:`);
}

export function parseItemKey(key: string): { kind: ItemKind; id: string } {
  const i = key.indexOf(':');
  const kind = KIND[key.slice(0, i)];
  if (i < 1 || !kind) throw new Error(`bad item key: ${key}`);
  return { kind, id: key.slice(i + 1) };
}
