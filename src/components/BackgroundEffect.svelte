<script lang="ts">
import { createEffect } from '@/lib/effects';
import { EffectRunner } from '@/lib/effects/runner';
import type { EffectKind, PointerInput } from '@/lib/effects/types';
import type { BackgroundEffect } from '@/lib/model/appearance';

/** The effect the page runs (`runningEffect`); a prop named `effect` would shadow `$effect`. */
let { running }: { running: BackgroundEffect } = $props();

const kind = $derived(running === 'off' ? null : running);

/** The page's resolved theme: the theme menu's choice, or the system's for System. */
function prefersLight(): boolean {
  const theme = document.documentElement.dataset.theme;
  return theme ? theme === 'light' : !matchMedia('(prefers-color-scheme: dark)').matches;
}

let light = $state(prefersLight());

$effect(() => {
  const update = () => {
    light = prefersLight();
  };
  const observer = new MutationObserver(update);
  observer.observe(document.documentElement, { attributeFilter: ['data-theme'] });
  const media = matchMedia('(prefers-color-scheme: dark)');
  media.addEventListener('change', update);
  return () => {
    observer.disconnect();
    media.removeEventListener('change', update);
  };
});

function hueUnder(target: EventTarget | null): number | null {
  const tile = target instanceof Element ? target.closest<HTMLElement>('[data-hue]') : null;
  return tile ? Number(tile.dataset.hue) : null;
}

/** Runs one effect on the canvas until the canvas goes away: a new effect or palette brings a
    new canvas (the `#key` below). Off has no canvas, so it costs nothing. */
function run(canvas: HTMLCanvasElement, settings: { kind: EffectKind; light: boolean }) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const root = document.documentElement;
  const scene = createEffect(settings.kind, {
    light: settings.light,
    layer: () => document.createElement('canvas').getContext('2d'),
  });
  let ratio = 1;
  let fitted = false;
  const runner = new EffectRunner(
    (time, dt) => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      return scene.step(ctx, time, dt);
    },
    {
      request: (draw) => requestAnimationFrame(draw),
      cancel: (frame) => cancelAnimationFrame(frame),
    },
    (active) => canvas.toggleAttribute('data-active', active),
  );
  const fit = () => {
    ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(canvas.clientWidth * ratio);
    canvas.height = Math.round(canvas.clientHeight * ratio);
    scene.resize(canvas.clientWidth, canvas.clientHeight);
    fitted = true;
    runner.kick();
  };
  const send = (type: PointerInput['kind'], event: PointerEvent) => {
    if (!fitted) return;
    scene.pointer({
      kind: type,
      x: event.clientX,
      y: event.clientY,
      time: event.timeStamp,
      hue: hueUnder(event.target),
    });
    runner.kick();
  };
  const onMove = (event: PointerEvent) => send('move', event);
  const onDown = (event: PointerEvent) => send('down', event);
  const onLeave = (event: PointerEvent) => send('leave', event);
  const onVisibility = () => runner.setHidden(document.hidden);
  const observer = new ResizeObserver(fit);
  observer.observe(canvas);
  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('pointerdown', onDown, { passive: true });
  root.addEventListener('pointerleave', onLeave);
  document.addEventListener('visibilitychange', onVisibility);
  runner.setHidden(document.hidden);
  return {
    destroy() {
      observer.disconnect();
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      root.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('visibilitychange', onVisibility);
      runner.stop();
    },
  };
}
</script>

{#if kind}
  {#key `${kind} ${light}`}
    <canvas
      use:run={{ kind, light }}
      data-testid="background-effect"
      aria-hidden="true"
      class="pointer-events-none fixed inset-0 -z-10 size-full"
    ></canvas>
  {/key}
{/if}
