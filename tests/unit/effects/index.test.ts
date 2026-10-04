import { describe, expect, it } from 'vitest';
import { createEffect } from '@/lib/effects';
import type { EffectKind } from '@/lib/effects/types';
import { fakeContext, input } from './fake-canvas';

const KINDS: EffectKind[] = ['spotlight', 'magnet', 'stars', 'trail', 'horizon'];

describe('createEffect', () => {
  for (const kind of KINDS) {
    for (const light of [false, true]) {
      it(`${kind} (${light ? 'light' : 'dark'}) reacts to the pointer and a click`, () => {
        const effect = createEffect(kind, { light, layer: fakeContext });
        effect.resize(1000, 600);
        effect.pointer(input('move', 100, 100));
        effect.pointer(input('down', 100, 100));
        expect(effect.step(fakeContext(), 16, 16)).toBe(true);
      });
    }
  }
});
