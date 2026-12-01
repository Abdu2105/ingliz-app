/** Scheduler items: every word, hand-written exercise, letter and sound gets one FSRS card. */

export type ItemKind = 'word' | 'exercise' | 'letter' | 'sound';

/** Stable storage key, e.g. "w:hello", "x:u01l1b1", "l:a", "s:th". */
export type ItemKey = `${'w' | 'x' | 'l' | 's'}:${string}`;

const PREFIX: Record<ItemKind, 'w' | 'x' | 'l' | 's'> = { word: 'w', exercise: 'x', letter: 'l', sound: 's' };
const KIND: Record<string, ItemKind> = { w: 'word', x: 'exercise', l: 'letter', s: 'sound' };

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
