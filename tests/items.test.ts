import { describe, expect, it } from 'vitest';
import { isKind, itemKey, parseItemKey } from '../src/engine/items';

describe('item keys', () => {
  it('round-trip through itemKey and parseItemKey', () => {
    expect(itemKey('word', 'hello')).toBe('w:hello');
    expect(parseItemKey('x:u01l1b1')).toEqual({ kind: 'exercise', id: 'u01l1b1' });
    expect(() => parseItemKey('hello')).toThrow();
  });

  it('isKind checks the prefix only', () => {
    expect(isKind('w:hello', 'word')).toBe(true);
    expect(isKind('x:w:odd', 'word')).toBe(false);
    expect(isKind('wx:hello', 'word')).toBe(false);
    expect(isKind('l:a', 'letter')).toBe(true);
  });
});
