// Brand data for the alternative career view: palette, card face artwork and the detail-scene copy.
// Company facts come from ../data.js (CAREERS). Anything not in data.js is left EMPTY on purpose (see `details`): empty
// sections are simply not rendered, so nothing is invented. Fill in `projects` / `achievements` yourself.
import * as THREE from 'three';
import { CAREERS } from '../data.js';

// Drop authentic logo files (SVG or PNG, transparent background) into assets/logos/ and list them here.
// Until then the card face uses a clean typographic stand-in, drawn on a canvas.
export const LOGO_FILES = { mckinsey: null, maersk: null, accenture: null, viasat: null, garrett: null };
// e.g. mckinsey: './assets/logos/mckinsey.svg'

// Real photos on the card faces (portrait 1024x1424 crops in assets/cards/). Remove an entry to fall back to the pastel artwork.
export const PHOTOS = { mckinsey: 'McKinsey', maersk: 'Maersk', accenture: 'Accenture', viasat: 'Viasat', garrett: 'Garrett' };   // file name (any case, .jpg/.jpeg/.png/.webp) inside assets/cards/
const photoCandidates = (n) => { const out = []; for (const nm of [n, n.toLowerCase()]) for (const ext of ['jpg', 'png', 'jpeg', 'webp', 'JPG', 'PNG']) out.push(`./assets/cards/${nm}.${ext}`); return [...new Set(out)]; };
const LABELS = { mckinsey: 'McKinsey & Company', maersk: 'Maersk', accenture: 'Accenture', viasat: 'Viasat', garrett: 'Garrett' };
const HEAD = "'Cabinet Grotesk','Satoshi','Helvetica Neue',Arial,sans-serif";

const byName = (n) => CAREERS.find((c) => c.company.startsWith(n));
const mk = (id, n, extra) => ({ id, ...byName(n), ...extra });

export const BRANDS = [
  mk('mckinsey', 'McKinsey', {
    short: 'McKinsey & Company', accent: '#2bd6ff', bg: '#d6e6ff', bg2: '#9fbdf5', rim: 0x7f9fd6, ink: '#0b2a55',
    details: {
      responsibilities: ['Travel & expense management for a global firm, on Concur.', 'Payables processing and reconciliation in SAP FI.'],
      projects: [], achievements: [], skills: ['Concur', 'SAP FI', 'Accounts Payable', 'Travel & Expense'],
    },
  }),
  mk('maersk', 'A.P.', {
    short: 'Maersk', accent: '#7fd4f0', bg: '#c9f1f6', bg2: '#86d4e3', rim: 0x6bb8c9, ink: '#0d5573',
    details: {
      responsibilities: ['Finance operations for a global shipping network.', 'Payables, receivables and month-end support.'],
      projects: [], achievements: [], skills: ['Accounts Payable', 'Accounts Receivable', 'Month-end close'],
    },
  }),
  mk('accenture', 'Accenture', {
    short: 'Accenture', accent: '#c58bff', bg: '#e8d6ff', bg2: '#c7a2ff', rim: 0xa57fe0, ink: '#40096e',
    details: {
      responsibilities: ['Process-driven accounting work in SAP.', 'Accuracy, controls and turnaround.'],
      projects: [], achievements: [], skills: ['SAP', 'Process controls', 'Accounting'],
    },
  }),
  mk('viasat', 'Viasat', {
    short: 'Viasat', accent: '#35e0ff', bg: '#d5d9ff', bg2: '#a3acff', rim: 0x8a95e6, ink: '#1b2a80',
    details: {
      responsibilities: ['Accounts payable, accounts receivable and travel & expense management.', 'Working on SAP FI and Concur.'],
      projects: [], achievements: [], skills: ['SAP FI', 'Concur', 'Accounts Payable', 'Accounts Receivable', 'Travel & Expense'],
    },
  }),
  mk('garrett', 'Garrett', {
    short: 'Garrett – Advancing Motion', accent: '#ff3b2f', bg: '#ffdad4', bg2: '#f5a79d', rim: 0xd98c84, ink: '#2a2a30',
    details: {
      responsibilities: ['Accounts payable, accounts receivable and travel & expense management.', 'Advancing finance operations.'],
      projects: [], achievements: [], skills: ['SAP FI', 'Concur', 'Finance operations'],
    },
  }),
];

// ---- card face artwork (canvas -> texture) -------------------------------------------------------------------------
const TW = 1024, TH = Math.round(1024 * 3.2 / 2.3);
const SANS = "'Inter Tight','Helvetica Neue',Arial,sans-serif", COND = "'Anton',Impact,sans-serif", SERIF = "'Instrument Serif','Cormorant Garamond',Georgia,serif", MONO = "'IBM Plex Mono',ui-monospace,monospace";

function spaced(x, text, cx, cy, ls) {   // canvas letterSpacing is not universal: draw glyph by glyph
  const w = [...text].map((c) => x.measureText(c).width), tot = w.reduce((a, b) => a + b, 0) + ls * (text.length - 1);
  let px = cx - tot / 2; [...text].forEach((c, i) => { x.fillText(c, px, cy); px += w[i] + ls; });
}
function star(x, cx, cy, R, r, n) { x.beginPath(); for (let i = 0; i < n * 2; i++) { const a = (i * Math.PI) / n - Math.PI / 2, rr = i % 2 ? r : R; x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } x.closePath(); }

const grad = (x, b) => { const g = x.createLinearGradient(0, 0, TW * 0.6, TH); g.addColorStop(0, b.bg); g.addColorStop(1, b.bg2); x.fillStyle = g; x.fillRect(0, 0, TW, TH); };
const PAINT = {   // soft pastel faces, one hue per company (derived from each brand's colour)
  mckinsey(x, b) {
    grad(x, b); x.strokeStyle = 'rgba(60,110,210,.38)'; x.lineWidth = 2.5;
    for (let k = 0; k < 14; k++) { x.beginPath(); for (let i = 0; i <= 40; i++) { const u = i / 40, px = u * TW, py = TH * 0.82 + (k - 7) * 9 + Math.sin(u * 5 + k * 0.07) * (60 - k * 2) * Math.sin(u * 3.1); i ? x.lineTo(px, py) : x.moveTo(px, py); } x.stroke(); }
    x.fillStyle = b.ink; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = `400 150px ${SERIF}`; x.fillText('McKinsey', TW / 2, TH * 0.42); x.font = `italic 400 74px ${SERIF}`; x.fillText('& Company', TW / 2, TH * 0.42 + 100);
  },
  maersk(x, b) {
    grad(x, b); x.strokeStyle = 'rgba(255,255,255,.75)'; x.lineWidth = 3.5;
    for (let k = 0; k < 9; k++) { x.beginPath(); for (let i = 0; i <= 40; i++) { const u = i / 40, py = TH * (0.7 + k * 0.035) + Math.sin(u * 7 + k) * 14; i ? x.lineTo(u * TW, py) : x.moveTo(u * TW, py); } x.stroke(); }
    x.fillStyle = b.ink; star(x, TW / 2, TH * 0.34, 120, 46, 8); x.fill();
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `400 150px ${COND}`; spaced(x, 'MAERSK', TW / 2, TH * 0.56, 14);
  },
  accenture(x, b) {
    grad(x, b); x.strokeStyle = 'rgba(255,255,255,.5)'; x.lineWidth = 3;
    for (let k = 0; k < 6; k++) { const o = k * 70; x.beginPath(); x.moveTo(TW - 330 + o, TH * 0.66 - 230); x.lineTo(TW + 40 + o, TH * 0.66); x.lineTo(TW - 330 + o, TH * 0.66 + 230); x.stroke(); }
    x.fillStyle = b.ink; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `700 142px ${SANS}`; x.fillText('accenture', TW / 2, TH * 0.46);
    const w = x.measureText('accenture').width, ax = TW / 2 + w / 2 - 26, ay = TH * 0.46 - 120;
    x.lineWidth = 16; x.strokeStyle = b.ink; x.lineCap = 'square'; x.beginPath(); x.moveTo(ax - 18, ay - 26); x.lineTo(ax + 18, ay); x.lineTo(ax - 18, ay + 26); x.stroke();
  },
  viasat(x, b) {
    grad(x, b); x.strokeStyle = 'rgba(255,255,255,.7)'; x.lineWidth = 3;
    for (let k = 0; k < 5; k++) { x.beginPath(); x.ellipse(TW * 0.5, TH * 0.78, 200 + k * 95, 70 + k * 30, -0.25, Math.PI * 1.05, Math.PI * 1.95); x.stroke(); }
    x.fillStyle = b.ink; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `800 132px ${SANS}`; spaced(x, 'VIASAT', TW / 2, TH * 0.42, 10);
    x.fillStyle = '#ffffff'; x.beginPath(); x.arc(TW * 0.5, TH * 0.3, 14, 0, 7); x.fill();
  },
  garrett(x, b) {
    grad(x, b); x.fillStyle = '#ee5a4e'; x.fillRect(0, 0, 26, TH);
    x.strokeStyle = 'rgba(120,125,135,.4)'; x.lineWidth = 3; x.beginPath(); x.arc(TW * 0.62, TH * 0.74, 230, 0, 7); x.stroke();
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; x.beginPath(); x.moveTo(TW * 0.62 + Math.cos(a) * 60, TH * 0.74 + Math.sin(a) * 60); x.lineTo(TW * 0.62 + Math.cos(a + 0.5) * 230, TH * 0.74 + Math.sin(a + 0.5) * 230); x.stroke(); }
    x.fillStyle = b.ink; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `400 150px ${COND}`; spaced(x, 'GARRETT', TW / 2, TH * 0.4, 8);
    x.fillStyle = '#d6322a'; x.font = `500 34px ${MONO}`; spaced(x, 'ADVANCING MOTION', TW / 2, TH * 0.4 + 96, 10);
  },
};

function paintPhoto(x, brand, index, photo) {
  const k = Math.max(TW / photo.width, TH / photo.height), w = photo.width * k, h = photo.height * k;
  x.drawImage(photo, (TW - w) / 2, (TH - h) / 2, w, h);                       // cover-fit the photo
  let g = x.createLinearGradient(0, TH * 0.5, 0, TH); g.addColorStop(0, 'rgba(10,10,14,0)'); g.addColorStop(1, 'rgba(10,10,14,.78)'); x.fillStyle = g; x.fillRect(0, TH * 0.5, TW, TH * 0.5);
  g = x.createLinearGradient(0, 0, 0, TH * 0.22); g.addColorStop(0, 'rgba(10,10,14,.38)'); g.addColorStop(1, 'rgba(10,10,14,0)'); x.fillStyle = g; x.fillRect(0, 0, TW, TH * 0.22);
  x.fillStyle = '#fff'; x.textAlign = 'left'; x.textBaseline = 'alphabetic';
  let fs = 104; const label = LABELS[brand.id] || brand.short;
  x.font = `800 ${fs}px ${HEAD}`; while (x.measureText(label).width > TW - 128 && fs > 50) { fs -= 4; x.font = `800 ${fs}px ${HEAD}`; }
  x.fillText(label, 64, TH - 168);
  x.globalAlpha = 0.9; x.font = `700 32px ${HEAD}`; x.fillText(brand.role, 64, TH - 108);
  x.globalAlpha = 0.7; x.font = `500 28px ${HEAD}`; x.fillText(brand.date, 64, TH - 64);
  x.globalAlpha = 0.85; x.font = `700 30px ${HEAD}`; x.fillText(String(index + 1).padStart(2, '0'), 64, 96); x.globalAlpha = 1;
}

function paint(brand, index, img, photo) {
  const c = document.createElement('canvas'); c.width = TW; c.height = TH; const x = c.getContext('2d');
  if (photo) { paintPhoto(x, brand, index, photo); return c; }
  PAINT[brand.id](x, brand);
  if (img) {   // authentic logo supplied: centred, contained, on the card's own pastel
    const maxW = TW * 0.66, maxH = TH * 0.2, k = Math.min(maxW / img.width, maxH / img.height);
    x.fillStyle = brand.bg; x.fillRect(TW * 0.12, TH * 0.3, TW * 0.76, TH * 0.24);
    x.drawImage(img, TW / 2 - (img.width * k) / 2, TH * 0.42 - (img.height * k) / 2, img.width * k, img.height * k);
  }
  x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.fillStyle = brand.ink; x.globalAlpha = 0.75;
  x.font = `500 30px ${MONO}`; x.fillText(String(index + 1).padStart(2, '0'), 64, 96); x.fillText(brand.role.toUpperCase(), 64, TH - 96);
  x.globalAlpha = 0.5; x.font = `500 26px ${MONO}`; x.fillText(brand.date.toUpperCase(), 64, TH - 56); x.globalAlpha = 1;
  return c;
}

/** Returns `copies` textures that share ONE canvas and ONE GPU upload (clones share their Source), so duplicate cards cost no extra
 *  memory yet each has its own repeat / offset (needed for the per-card hover parallax). Stand-in artwork is drawn immediately and
 *  repainted when fonts / an authentic logo file arrive. */
export function makeCardTextures(brand, index, maxAniso = 8, copies = 1) {
  let photo = null;
  const canvas = paint(brand, index, null, null);
  const base = new THREE.CanvasTexture(canvas); base.colorSpace = THREE.SRGBColorSpace; base.anisotropy = maxAniso;
  const all = [base];
  for (let k = 1; k < copies; k++) { const t = base.clone(); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso; t.needsUpdate = true; all.push(t); }
  const redraw = (img) => { const c = paint(brand, index, img, photo); canvas.getContext('2d').drawImage(c, 0, 0); all.forEach((t) => { t.needsUpdate = true; }); };
  const url = LOGO_FILES[brand.id];
  const fontsOk = document.fonts ? Promise.all(["400 40px 'Instrument Serif'", "400 40px 'Anton'", "700 40px 'Inter Tight'", "500 40px 'IBM Plex Mono'", "800 40px 'Cabinet Grotesk'", "700 40px 'Cabinet Grotesk'", "500 40px 'Cabinet Grotesk'"].map((f) => document.fonts.load(f))).catch(() => {}) : Promise.resolve();
  const pname = PHOTOS[brand.id];
  if (pname) {   // try each likely file name until one loads (case / extension differences are common)
    const tries = photoCandidates(pname), next = () => {
      const u = tries.shift(); if (!u) return console.warn('Card photo not found in assets/cards/ for', pname);
      const pi = new Image(); pi.onload = () => { photo = pi; fontsOk.then(() => redraw(null)); }; pi.onerror = next; pi.src = u;
    }; next();
  }
  fontsOk.then(() => {
    if (!url) return redraw(null);
    const img = new Image(); img.onload = () => redraw(img); img.onerror = () => { console.warn('Logo not found:', url); redraw(null); }; img.src = url;
  });
  return all;
}
export const makeCardTexture = (brand, index, maxAniso = 8) => makeCardTextures(brand, index, maxAniso, 1)[0];