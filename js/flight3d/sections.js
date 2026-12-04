// Blank placeholder section pages for the 3D flight (shades of blue). Replace the markup in
// `fill()` with the real content once the design is final.
const SHADES = [
  ['#e6f2ff', '#9ec9f7'], // 01 About
  ['#d3e7fd', '#7fb2f0'], // 02 Experience
  ['#c1dbfb', '#5f98e6'], // 03 Skills
  ['#aecff8', '#4584dc'], // 04 Education
  ['#9cc3f4', '#2f6fd0'], // 05 Projects
];

export class SectionPage {
  constructor(root, onNext) {
    this.el = root.querySelector('.f3d-section');
    this.tag = this.el.querySelector('.f3d-sec-tag');
    this.body = this.el.querySelector('.f3d-sec-body');
    this.btn = this.el.querySelector('.f3d-sec-next');
    this.isOpen = false;
    this.btn.addEventListener('click', () => onNext());
  }

  /** Placeholder content. Swap this for the real page markup later. */
  fill(dest) {
    this.tag.textContent = `${dest.num} · ${dest.title}`;
    this.body.innerHTML = '';
  }

  open(i, dest, nextLabel, sx, sy) {
    const [a, b] = SHADES[i % SHADES.length];
    this.el.style.setProperty('--sec-a', a);
    this.el.style.setProperty('--sec-b', b);
    this.el.style.setProperty('--cx', `${Math.round(sx)}px`);
    this.el.style.setProperty('--cy', `${Math.round(sy)}px`);
    this.fill(dest);
    this.btn.innerHTML = `Take off <span>${nextLabel}</span> <i aria-hidden="true">&rarr;</i>`;
    this.isOpen = true;
    this.el.setAttribute('aria-hidden', 'false');
    // next frame so the clip-path transition runs from the circle at the plane
    requestAnimationFrame(() => this.el.classList.add('is-open'));
    setTimeout(() => this.btn.focus({ preventScroll: true }), 700);
  }

  close(instant = false) {
    this.isOpen = false;
    this.el.setAttribute('aria-hidden', 'true');
    this.el.classList.toggle('is-instant', instant);
    this.el.classList.remove('is-open');
    if (instant) requestAnimationFrame(() => this.el.classList.remove('is-instant'));
  }
}
