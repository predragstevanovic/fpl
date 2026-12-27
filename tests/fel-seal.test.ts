import { expect, test } from 'vitest';
import { open, seal } from '../src/fel/seal.mjs';

test('only the right key opens the data, and it is unreadable without it', () => {
  const sealed = seal({ team: 'Vezenkov' }, 'right-key');
  expect(JSON.stringify(sealed)).not.toContain('Vezenkov');
  expect(open(sealed, 'right-key')).toEqual({ team: 'Vezenkov' });
  expect(open(sealed, 'wrong-key')).toBeNull();
  expect(open(sealed, '')).toBeNull();
});
