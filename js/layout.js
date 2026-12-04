// (Legacy) skills-callout placement, unused since the VHS archive. Pure maths (no DOM / THREE) so overlap rules can be unit-tested.
// Panels are positioned around the card at different heights and "depths" (never a grid).

/** Each spec: which edge x refers to, x as a fraction of viewport width, vertical centre as a fraction of height. */
export const SPECS_DESKTOP = [
  { edge: 'left',  x: 0.065, cy: 0.545 }, // 1 Corporate Systems  – left of the card
  { edge: 'right', x: 0.965, cy: 0.15 }, // 2 Finance Operations – above / right
  { edge: 'left',  x: 0.09,  cy: 0.80 },  // 3 Business Rules     – low left
  { edge: 'right', x: 0.975, cy: 0.85 }, // 4 Travel Management – low right
];
export const SPECS_MOBILE = [
  { edge: 'left',  x: 0.04, cy: 0.185 },
  { edge: 'right', x: 0.96, cy: 0.235 },
  { edge: 'left',  x: 0.04, cy: 0.725 },
  { edge: 'right', x: 0.96, cy: 0.795 },
];
/** Relative depth of each panel (scale / parallax / shadow). 1 = card plane. */
export const PANEL_DEPTH = [1.0, 0.86, 1.1, 0.94];

export const isMobileLayout = (vw, vh = Infinity) => vw < 820 || vw < vh; // portrait viewports use the compact layout

/** sizes: [{w,h}] measured from the DOM. Returns [{x,y,w,h}] in viewport px, clamped inside the viewport. */
export function layoutPanels(vw, vh, sizes, mobile = isMobileLayout(vw, vh), margin = 14) {
  const specs = mobile ? SPECS_MOBILE : SPECS_DESKTOP;
  return sizes.map((s, i) => {
    const sp = specs[i];
    let x = sp.edge === 'left' ? sp.x * vw : sp.x * vw - s.w;
    let y = sp.cy * vh - s.h / 2;
    x = Math.max(margin, Math.min(vw - s.w - margin, x));
    y = Math.max(margin, Math.min(vh - s.h - margin, y));
    return { x, y, w: s.w, h: s.h };
  });
}

/** Closest point on the rectangle's border to point (px,py) – where a connector line attaches. */
export function nearestOnRect(r, px, py) {
  const cx = Math.max(r.x, Math.min(r.x + r.w, px)), cy = Math.max(r.y, Math.min(r.y + r.h, py));
  if (cx !== px || cy !== py) return { x: cx, y: cy }; // point is outside: clamped point is already on the border
  const d = [px - r.x, r.x + r.w - px, py - r.y, r.y + r.h - py], m = Math.min(...d);
  if (m === d[0]) return { x: r.x, y: py };
  if (m === d[1]) return { x: r.x + r.w, y: py };
  if (m === d[2]) return { x: px, y: r.y };
  return { x: px, y: r.y + r.h };
}

export const rectsOverlap = (a, b, pad = 0) => a.x < b.x + b.w + pad && a.x + a.w + pad > b.x && a.y < b.y + b.h + pad && a.y + a.h + pad > b.y;
