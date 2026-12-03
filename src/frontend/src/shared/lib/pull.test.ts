import { afterEach, describe, expect, it, vi } from 'vitest';
import { PULL_TRIGGER, watchPull } from './pull.ts';

let stop = () => {};
afterEach(() => { stop(); document.body.innerHTML = ''; });

function touch(type: string, el: Element, y = 0, x = 0) {
  const e = new Event(type, { bubbles: true });
  Object.defineProperty(e, 'touches', { value: type === 'touchend' ? [] : [{ clientX: x, clientY: y }] });
  el.dispatchEvent(e);
}
function drag(el: Element, dy: number, dx = 0) { touch('touchstart', el, 100); touch('touchmove', el, 100 + dy / 2, dx / 2); touch('touchmove', el, 100 + dy, dx); touch('touchend', el); }
function watch() { const release = vi.fn(); stop = watchPull({ move: () => {}, release }); return release; }
const add = (html: string) => { document.body.innerHTML = html; return document.body.querySelector('p')!; };

describe('pull down to refresh', () => {
  it('a long pull from the top reaches the trigger, a short one does not', () => {
    const el = add('<p>x</p>'), release = watch();
    drag(el, 220);
    expect(release.mock.lastCall![0]).toBeGreaterThanOrEqual(PULL_TRIGGER);
    drag(el, 60);
    expect(release.mock.lastCall![0]).toBeLessThan(PULL_TRIGGER);
  });
  it('ignores scrolling up and sideways swipes', () => {
    const el = add('<p>x</p>'), release = watch();
    drag(el, -200); drag(el, 40, 200);
    expect(release).not.toHaveBeenCalled();
  });
  it('does nothing inside a list that is scrolled down, or inside a sheet', () => {
    const release = watch();
    let el = add('<div><p>x</p></div>');
    Object.defineProperty(el.parentElement!, 'scrollTop', { value: 40 });
    drag(el, 220);
    el = add('<dialog open><p>x</p></dialog>');
    drag(el, 220);
    expect(release).not.toHaveBeenCalled();
  });
});
