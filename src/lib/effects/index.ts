import { Horizon } from './horizon';
import { Magnet } from './magnet';
import { Spotlight } from './spotlight';
import { Stars } from './stars';
import { Trail } from './trail';
import type { Effect, EffectKind, EffectOptions } from './types';

const MAKERS: Record<EffectKind, (options: EffectOptions) => Effect> = {
  spotlight: (options) => new Spotlight(options),
  magnet: (options) => new Magnet(options),
  stars: (options) => new Stars(options),
  trail: (options) => new Trail(options),
  horizon: (options) => new Horizon(options),
};

export function createEffect(kind: EffectKind, options: EffectOptions): Effect {
  return MAKERS[kind](options);
}
