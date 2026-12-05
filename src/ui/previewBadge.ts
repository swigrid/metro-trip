/**
 * The preview's mark: a small flask in the top right corner, no text. It only
 * tells a grown-up that this is the preview, not the real game; it is not a
 * button (taps go through it).
 */
const FLASK =
  '<svg viewBox="0 0 48 48" aria-hidden="true">' +
  '<circle cx="24" cy="24" r="23" fill="#0f1834" fill-opacity="0.55"/>' +
  '<path d="M19 9h10M20.5 9v10L11.5 35a3 3 0 0 0 2.6 4.5h19.8a3 3 0 0 0 2.6-4.5L27.5 19V9" ' +
  'fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>' +
  '<path d="M15.6 29h16.8l3.2 6a1.6 1.6 0 0 1-1.4 2.4H13.8a1.6 1.6 0 0 1-1.4-2.4z" fill="#ffd23f"/>' +
  '<circle cx="21" cy="32.5" r="1.8" fill="#fff"/><circle cx="26.5" cy="25" r="1.4" fill="#ffd23f"/>' +
  '<circle cx="23" cy="20.5" r="1" fill="#ffd23f"/></svg>';

export function showPreviewBadge(parent: HTMLElement): HTMLElement {
  const el = document.createElement('div');
  el.className = 'preview-badge';
  el.innerHTML = FLASK;
  parent.appendChild(el);
  return el;
}
