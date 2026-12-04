// About -> Map bridge.
//
// ONE scroll-linked GSAP timeline drives the whole hand-off, so it reverses smoothly when scrolling back:
//   1. the short red underline under "~ Pawan" extends into a curve that tracks the map's Intro pin,
//   2. the topographic texture fades in behind the curve and a sand-coloured bleed removes the seam
//      between the About section and the top of the map,
//   3. once the curve lands on Intro, the existing dotted route is revealed (mask) through
//      Experience -> Skills -> Education -> Contact, each label appearing as the route reaches its pin.
//
// Scroll geometry (in viewport heights):
//   [ pre ][ 1: About pin releases and the map rises ][ lead: map pinned, route reveals ] -> master flight starts
// `lead` is borrowed from the front of the master map timeline (see main.js: LEAD).
import * as C from "./choreo.js";
import { drawTopo } from "./topo.js";

const NS = "http://www.w3.org/2000/svg";
const { clamp, smooth } = C;
const f1 = (n) => n.toFixed(1);

/** Marks of the bridge timeline, in viewport heights from the start of the bridge. Pure: unit-testable. */
export function planBridge(mobile, leadH) {
  const pre = mobile ? 0.1 : 0.2; // extra scroll while About is still pinned (curve starts leaving the bio)
  const land = pre + 1; // the map's top edge reaches the top of the viewport and pins
  return {
    pre,
    land,
    total: land + leadH,
    draw: [0, land - (mobile ? 0.2 : 0.08)], // shorter curve + shorter scroll on mobile
    topo: [pre + 0.1, land - 0.2], // topographic texture fades in behind the curve
    bleed: [land, land + 0.4 * leadH], // seam blend lets go once the seam has scrolled away
    rho: [land + 0.04 * leadH, land + 0.88 * leadH], // dotted route reveal
    fade: [land + 0.88 * leadH, land + leadH], // curve hands over to the route / flight
  };
}

/** Smooth S-curve from the underline's right end `a` to the Intro pin `b` (viewport px). Pure. */
export function curvePath(a, b, vw, mobile) {
  const dy = Math.max(b.y - a.y, 140);
  const bow = mobile ? -0.05 * vw : Math.min(0.2 * vw, 0.24 * dy);
  const c1 = {
    x: a.x + (mobile ? 36 : 70 + Math.abs(bow)), // leaves the underline heading right, as a continuation of it
    y: a.y + dy * 0.03,
  };
  const c2 = { x: b.x + bow * (mobile ? 1 : 0.8), y: b.y - dy * 0.4 }; // lands on the pin coming from above
  return `M${f1(a.x)} ${f1(a.y)}C${f1(c1.x)} ${f1(c1.y)} ${f1(c2.x)} ${f1(c2.y)} ${f1(b.x)} ${f1(b.y)}`;
}

/** Polyline of the existing route from Intro to the end + where (0..1 along it) each stop sits. Pure. */
export function routeSamples(W, H, N = 420) {
  const u0 = C.STOP_U[0];
  const set = new Set();
  for (let k = 0; k <= N; k++) set.add(Math.min(1, u0 + ((1 - u0) * k) / N));
  C.STOP_U.forEach((u) => set.add(u));
  const us = [...set].sort((p, q) => p - q);
  const cum = [];
  let len = 0,
    prev = null,
    d = "";
  us.forEach((u, k) => {
    const p = C.routeAt(u),
      x = p.x * W,
      y = p.y * H;
    if (prev) len += Math.hypot(x - prev.x, y - prev.y);
    cum.push(len);
    d += (k ? "L" : "M") + f1(x) + " " + f1(y);
    prev = { x, y };
  });
  const rho = C.STOP_U.map((u) =>
    u <= u0 ? 0 : cum[us.indexOf(u)] / (len || 1),
  );
  return { d, rho, len };
}

/** Sand gradient at the top of the map (under the paper grain, so it matches the About's grain). */
function ensureBleed(rwBg) {
  let el = rwBg.querySelector(".rw-bleed");
  if (!el) {
    el = document.createElement("div");
    el.className = "rw-bleed";
    el.setAttribute("aria-hidden", "true");
    const paper = rwBg.querySelector(".rw-paper");
    if (paper) rwBg.insertBefore(el, paper);
    else rwBg.append(el);
  }
  return el;
}

export function createAboutBridge(o) {
  const {
    journey,
    track,
    stopEls,
    rwSvg,
    rwRoute,
    rwBg,
    rwTopo,
    rwGrid,
    mobile,
    leadH,
    leadPx,
  } = o;
  const ul = document.querySelector(".ed-sig-ul");
  const gsap = window.gsap,
    ScrollTrigger = window.ScrollTrigger;
  if (!gsap || !ScrollTrigger || !journey || !track || !ul) return null;
  if (!rwSvg || !rwRoute || !rwBg || !stopEls.length) return null;

  const bleed = ensureBleed(rwBg);

  // ---- overlay: the curve lives above both sections, because it has to cross the seam ----
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", "br-curve");
  svg.setAttribute("aria-hidden", "true");
  const curve = document.createElementNS(NS, "path");
  const tip = document.createElementNS(NS, "circle");
  tip.setAttribute("class", "br-tip");
  tip.setAttribute("r", "4.5");
  svg.append(curve, tip);
  document.body.append(svg);

  // ---- route reveal: the existing dotted route is masked, so its look and dash animation are untouched ----
  let defs = rwSvg.querySelector("defs");
  if (!defs) {
    defs = document.createElementNS(NS, "defs");
    rwSvg.insertBefore(defs, rwSvg.firstChild);
  }
  const mask = document.createElementNS(NS, "mask");
  mask.setAttribute("id", "rwRouteMask");
  mask.setAttribute("maskUnits", "userSpaceOnUse");
  const reveal = document.createElementNS(NS, "path");
  reveal.setAttribute("fill", "none");
  reveal.setAttribute("stroke", "#fff");
  reveal.setAttribute("stroke-width", "28");
  reveal.setAttribute("stroke-linecap", "butt");
  reveal.setAttribute("stroke-linejoin", "round");
  reveal.setAttribute("pathLength", "1");
  reveal.style.strokeDasharray = "1 1";
  mask.append(reveal);
  defs.append(mask);
  rwRoute.setAttribute("mask", "url(#rwRouteMask)");

  // ---- state driven by the single timeline ----
  const P = { draw: 0, topo: 0, bleed: 1, rho: 0, fade: 1 };
  let rho = C.STOP_U.map(() => 0);
  const plan = planBridge(mobile(), leadH);

  function drawCurve() {
    const r = ul.getBoundingClientRect();
    const dot = stopEls[0].querySelector("i")?.getBoundingClientRect();
    if (!r.width || !dot || !dot.width) return false;
    const a = { x: r.right, y: r.top + r.height / 2 };
    const b = { x: dot.left + dot.width / 2, y: dot.top + dot.height / 2 };
    curve.setAttribute("d", curvePath(a, b, innerWidth, mobile()));
    const len = curve.getTotalLength();
    curve.style.strokeDasharray = f1(len);
    curve.style.strokeDashoffset = f1(len * (1 - P.draw));
    if (P.draw < 0.995) {
      const pt = curve.getPointAtLength(len * P.draw);
      tip.setAttribute("cx", f1(pt.x));
      tip.setAttribute("cy", f1(pt.y));
      tip.style.opacity = "1";
    } else tip.style.opacity = "0";
    return true;
  }

  function apply() {
    const in3d = document.body.classList.contains("mode-3d");
    const shown = !in3d && P.draw > 0.002 && P.fade > 0.002 && drawCurve();
    svg.style.visibility = shown ? "visible" : "hidden";
    svg.style.opacity = P.fade.toFixed(3);

    if (rwTopo) rwTopo.style.opacity = P.topo.toFixed(3);
    if (rwGrid) rwGrid.style.opacity = P.topo.toFixed(3);
    bleed.style.opacity = P.bleed.toFixed(3);
    reveal.style.strokeDashoffset = (1 - P.rho).toFixed(4);

    stopEls.forEach((el, i) => {
      // Intro appears when the curve lands on it; the others as the dotted route reaches them.
      const rv =
        i === 0
          ? smooth((P.draw - 0.9) / 0.1)
          : clamp((P.rho - (rho[i] - 0.05)) / 0.05);
      el.style.opacity = rv.toFixed(3);
      el.style.visibility = rv < 0.02 ? "hidden" : ""; // "" (not "visible") so a hidden parent still hides it
      el.style.translate = `0 ${((1 - rv) * 10).toFixed(1)}px`;
    });
  }

  // ---- the one timeline ----
  const abs = (el) => el.getBoundingClientRect().top + window.scrollY;
  const tl = gsap.timeline({
    defaults: { ease: "none" },
    onUpdate: apply,
    scrollTrigger: {
      trigger: journey,
      // starts `pre` before the About pin releases; ends where the master flight begins
      start: () =>
        abs(journey) + journey.offsetHeight - innerHeight * (1 + plan.pre),
      end: () => abs(track) + leadPx(),
      scrub: mobile() ? 0.25 : 0.6,
      invalidateOnRefresh: true,
      onRefresh: apply,
    },
  });
  const span = (m) => m[1] - m[0];
  tl.fromTo(
    P,
    { draw: 0 },
    { draw: 1, duration: span(plan.draw), ease: "sine.inOut" },
    plan.draw[0],
  )
    .fromTo(P, { topo: 0 }, { topo: 1, duration: span(plan.topo) }, plan.topo[0])
    .fromTo(
      P,
      { bleed: 1 },
      { bleed: 0, duration: span(plan.bleed) },
      plan.bleed[0],
    )
    .fromTo(P, { rho: 0 }, { rho: 1, duration: span(plan.rho) }, plan.rho[0])
    .fromTo(P, { fade: 1 }, { fade: 0, duration: span(plan.fade) }, plan.fade[0])
    .set({}, {}, plan.total);

  return {
    tl,
    apply,
    /** Call after the map is laid out / resized (W, H = stage size in px). */
    layout(W, H) {
      const r = routeSamples(W, H);
      reveal.setAttribute("d", r.d);
      rho = r.rho;
      mask.setAttribute("x", "-20");
      mask.setAttribute("y", "-20");
      mask.setAttribute("width", String(W + 40));
      mask.setAttribute("height", String(H + 40));
      apply();
    },
    /** Finish the scrub smoothing after a programmatic scroll jump. */
    settle() {
      tl.scrollTrigger?.getTween?.()?.progress(1);
    },
  };
}

// ---- Reduced motion: the finished map and its links are simply there, no scroll choreography ----
const sideOf = (st) =>
  st.lab[0] < 0 ? "a-l" : st.lab[0] > 0 ? "a-r" : st.lab[1] < 0 ? "a-t" : "a-b";

export function renderStaticMap(stage, links) {
  const q = (s) => stage.querySelector(s);
  const svg = q("#rwSvg"),
    route = q("#rwRoute"),
    host = q("#rwStops"),
    topo = q("#rwTopo"),
    bg = q("#rwBg");
  if (!svg || !route || !host) return;
  if (bg) ensureBleed(bg);
  q("#runway")?.removeAttribute("aria-hidden");

  const build = () => {
    const W = stage.clientWidth || innerWidth,
      H = stage.clientHeight || innerHeight;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    route.setAttribute("d", routeSamples(W, H).d);
    if (topo) drawTopo(topo, W * 1.1, H * 1.6);
    host.textContent = "";
    C.STOPS.forEach((st, i) => {
      const p = C.stopPoint(i);
      const a = document.createElement("a");
      a.href = links[st.id] || "#";
      a.className = "rw-stop seen " + sideOf(st);
      a.dataset.stop = st.id;
      a.setAttribute("aria-label", "Go to " + st.label);
      a.innerHTML = "<i></i><b><small></small><span></span></b>";
      a.querySelector("small").textContent = st.n;
      a.querySelector("span").textContent = st.label;
      a.style.transform = `translate3d(${(p.x * W).toFixed(1)}px,${(p.y * H).toFixed(1)}px,0)`;
      host.append(a);
    });
  };
  build();
  let t;
  addEventListener("resize", () => {
    clearTimeout(t);
    t = setTimeout(build, 150);
  });
}
