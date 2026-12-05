import { ICON } from './icons';

/** End of the day: the screen slowly turns to a starry night with a moon. */
export class SleepOverlay {
  private readonly el: HTMLDivElement;

  constructor(parent: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'sleep';
    this.el.setAttribute('role', 'img');
    this.el.setAttribute('aria-label', 'Metro ide spať');
    let stars = '';
    for (let i = 0; i < 40; i++) {
      const x = (i * 37) % 100;
      const y = (i * 53) % 70;
      stars += `<i style="left:${x}%;top:${y}%;animation-delay:${(i % 7) * 0.4}s"></i>`;
    }
    this.el.innerHTML = `<div class="stars">${stars}</div><div class="moon">${ICON.moon}</div><div class="sleepy-train">${ICON.sleepyTrain}</div>`;
    this.el.hidden = true;
    parent.appendChild(this.el);
  }

  show(): void {
    this.el.hidden = false;
    // Next frame so the fade-in transition runs.
    requestAnimationFrame(() => requestAnimationFrame(() => this.el.classList.add('on')));
  }

  hide(): void {
    this.el.classList.remove('on');
    this.el.hidden = true;
  }
}
