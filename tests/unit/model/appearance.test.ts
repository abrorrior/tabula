import { describe, expect, it } from 'vitest';
import {
  DEFAULT_APPEARANCE,
  EFFECT_CHOICES,
  effectAllowed,
  parseAppearance,
  runningEffect,
} from '@/lib/model/appearance';

describe('parseAppearance', () => {
  it('reads a valid stored value', () => {
    expect(
      parseAppearance(
        '{"tileStyle":"panorama","perRow":5,"titles":"below","width":"full","effect":"trail"}',
      ),
    ).toEqual({
      tileStyle: 'panorama',
      perRow: 5,
      titles: 'below',
      width: 'full',
      effect: 'trail',
    });
  });

  it('falls back field by field', () => {
    expect(parseAppearance('{"perRow":8,"titles":"below","width":"huge"}')).toEqual({
      tileStyle: 'classic',
      perRow: 3,
      titles: 'below',
      width: 'wide',
      effect: 'off',
    });
    expect(parseAppearance('{"perRow":"4","titles":1}')).toEqual(DEFAULT_APPEARANCE);
    expect(parseAppearance('{"perRow":0}')).toEqual(DEFAULT_APPEARANCE);
  });

  it('accepts one to seven tiles per row', () => {
    expect(parseAppearance('{"perRow":1}').perRow).toBe(1);
    expect(parseAppearance('{"perRow":7}').perRow).toBe(7);
  });

  it('reads a missing or unknown tile style as Classic and keeps the other choices', () => {
    expect(parseAppearance('{"perRow":5}').tileStyle).toBe('classic');
    expect(parseAppearance('{"tileStyle":"Panorama"}').tileStyle).toBe('classic');
    expect(
      parseAppearance('{"tileStyle":"cube","perRow":5,"titles":"hover","width":"normal"}'),
    ).toEqual({ tileStyle: 'classic', perRow: 5, titles: 'hover', width: 'normal', effect: 'off' });
  });

  it('gives the defaults for nothing, broken JSON, or a non-object', () => {
    expect(parseAppearance(null)).toEqual(DEFAULT_APPEARANCE);
    expect(parseAppearance('{oops')).toEqual(DEFAULT_APPEARANCE);
    expect(parseAppearance('[4]')).toEqual(DEFAULT_APPEARANCE);
    expect(parseAppearance('"wide"')).toEqual(DEFAULT_APPEARANCE);
  });

  it('defaults to today’s look', () => {
    expect(DEFAULT_APPEARANCE).toEqual({
      tileStyle: 'classic',
      perRow: 3,
      titles: 'picture',
      width: 'wide',
      effect: 'off',
    });
  });
});

describe('background effect', () => {
  it('reads every effect, in the panel’s order', () => {
    expect(EFFECT_CHOICES).toEqual(['off', 'spotlight', 'magnet', 'stars', 'trail', 'horizon']);
    for (const effect of EFFECT_CHOICES) {
      expect(parseAppearance(JSON.stringify({ effect })).effect).toBe(effect);
    }
  });

  it('reads a missing, unknown or mistyped effect as Off and keeps the other choices', () => {
    expect(parseAppearance('{"perRow":5}').effect).toBe('off');
    expect(parseAppearance('{"effect":"Ripples"}').effect).toBe('off');
    expect(parseAppearance('{"effect":"Magnet"}').effect).toBe('off');
    expect(parseAppearance('{"effect":3,"perRow":5}')).toEqual({
      ...DEFAULT_APPEARANCE,
      perRow: 5,
    });
  });

  it('allows Horizon only with Panorama, every other effect with both styles', () => {
    for (const effect of EFFECT_CHOICES) {
      expect(effectAllowed(effect, 'panorama')).toBe(true);
      expect(effectAllowed(effect, 'classic')).toBe(effect !== 'horizon');
    }
  });

  it('runs a stored Horizon as Off in Classic, and everything else as chosen', () => {
    expect(runningEffect({ ...DEFAULT_APPEARANCE, effect: 'horizon' })).toBe('off');
    expect(runningEffect({ ...DEFAULT_APPEARANCE, tileStyle: 'panorama', effect: 'horizon' })).toBe(
      'horizon',
    );
    expect(runningEffect({ ...DEFAULT_APPEARANCE, effect: 'stars' })).toBe('stars');
    expect(runningEffect(DEFAULT_APPEARANCE)).toBe('off');
  });
});
