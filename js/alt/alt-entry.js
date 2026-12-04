// Wires the alternative career view into the existing page WITHOUT touching main.js.
// Default is the original timeline. `?career=alt` (or the switch bottom-left) shows the semicircular card view instead;
// `?career=timeline` forces the original. Switching needs no reload. The 3D module is only downloaded when first needed.
const KEY = 'career-view';
const root = document.getElementById('experience');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
let alt = null, loading = null;

const read = () => {
  const q = new URLSearchParams(location.search).get('career');
  if (q === 'alt' || q === 'timeline') return q;
  try { return localStorage.getItem(KEY) === 'alt' ? 'alt' : 'timeline'; } catch { return 'timeline'; }
};
async function ensureAlt() {
  if (alt) return alt;
  loading ??= import('./career-alt.js').then(({ CareerAlt }) => (alt = new CareerAlt(root)));
  return loading;
}

// The overlay lives inside the pinned stage and is shown once the aircraft has flown the route (scroll progress window below).
const WIN = [0.495, 0.51, 0.595, 0.615], sm = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
let pin = null;
function follow() {
  if (!alt || !document.body.classList.contains('career-alt')) { root.style.opacity = 0; root.style.visibility = 'hidden'; return; }
  pin ||= window.ScrollTrigger?.getAll().find((t) => t.pin);
  if (!pin) return;
  const p = pin.progress, o = sm((p - WIN[0]) / (WIN[1] - WIN[0])) * (1 - sm((p - WIN[2]) / (WIN[3] - WIN[2])));
  root.style.opacity = o.toFixed(3); root.style.visibility = o > 0.004 ? 'visible' : 'hidden'; alt.setShown(o > 0.5);
}
window.gsap?.ticker.add(follow);

if (root && !reduce) {
  const bar = document.createElement('div'); bar.className = 'career-toggle'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Career section version');
  const mk = (m, label) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.dataset.mode = m; b.addEventListener('click', () => set(m, true)); return b; };
  bar.append(mk('timeline', 'Timeline'), mk('alt', 'Cards')); document.body.append(bar);

  async function set(m, scroll = false) {
    document.body.classList.toggle('career-alt', m === 'alt');
    bar.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === m)));
    try { localStorage.setItem(KEY, m); } catch {}
    const u = new URL(location.href); u.searchParams.set('career', m); history.replaceState(null, '', u);
    if (m === 'alt') {
      try { (await ensureAlt()).setActive(true); if (scroll) { pin ||= window.ScrollTrigger?.getAll().find((t) => t.pin); if (pin) scrollTo({ top: pin.start + (pin.end - pin.start) * 0.55, behavior: 'smooth' }); } }
      catch (e) { console.error('Alternative career view unavailable (WebGL?):', e); loading = null; alt = null; set('timeline'); return; }
    } else alt?.setActive(false);
    requestAnimationFrame(() => window.ScrollTrigger?.refresh());
  }
  set(read());
}
