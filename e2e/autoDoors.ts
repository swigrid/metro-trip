/**
 * For tests that only ride along: plays the child at every station and taps
 * the door button whenever it shows, so the train does not wait there forever.
 * Use with `page.addInitScript(autoDoors)`.
 */
export function autoDoors(): void {
  setInterval(() => {
    const b = document.querySelector('.doorbtn:not([hidden])');
    b?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
  }, 400);
}
