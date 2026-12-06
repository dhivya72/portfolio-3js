// About -> Map bridge.
//
// ONE scroll-linked GSAP timeline drives the whole hand-off, so it reverses smoothly when scrolling back:
//   1. the fine red line above "about" lets go of the About page and falls like a feather: it sways, tilts and drifts
//      down through the next (journey) page and settles on Intro, where it dissolves. It is NOT one continuous
//      line that turns to reach the journey,
//   2. the map is simply there (muted route, five stops). Once it is pinned, ONE pulse of light travels through the
//      route lines from Intro to Contact, once, and is gone,
//   3. the master flight takes over.
//
// Scroll geometry (in viewport heights):
//   [ pre: About pinned, the feather starts to fall ][ 1: About pin releases, map rises, feather keeps falling ]
//   [ lead: map pinned, the light travels the route ] -> master flight starts
// `pre` is THREAD.extra. `lead` is borrowed from the front of the master map timeline (see main.js: LEAD).
import * as C from "./choreo.js";
import { drawTopo } from "./topo.js";
import { THREAD } from "./about-thread.js";

const NS = "http://www.w3.org/2000/svg";
const f1 = (n) => n.toFixed(1);
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const ss = (t) => {
  t = clamp01(t);
  return t * t * (3 - 2 * t);
};

/** Marks of the bridge timeline, in viewport heights from the start of the bridge. Pure: unit-testable. */
export function planBridge(mobile, leadH) {
  const pre = THREAD.extra; // About stays pinned while the feather starts its fall
  const land = pre + 1; // the map's top edge reaches the top of the viewport and pins
  return {
    pre,
    land,
    total: land + leadH,
    fall: [0.05 * pre, land + Math.min(0.47, leadH)], // tip reaches Intro as the map pins, then the tail goes in
    pulse: [land + 0.05 * leadH, land + 0.9 * leadH], // the light through the route, once
    topo: [pre + 0.1, land - 0.2], // (3D mode only) topographic texture fades in
    bleed: [land, land + 0.4 * leadH], // (3D mode only) seam blend lets go once the seam has scrolled away
  };
}

/**
 * A smooth stroke in viewport px from `a` (heading down) to `b` (arriving along `tan`). Pure.
 * (No longer used by the bridge; kept because it is exported and unit-tested.)
 */
export function curvePath(a, b, tan = { x: 1, y: 0 }, mobile = false) {
  const R = Math.max(18, Math.min(b.x * 0.6, mobile ? 40 : 110));
  const m = { x: b.x - R, y: b.y - R };
  const k = Math.max(60, (m.y - a.y) * (mobile ? 0.3 : 0.32));
  const q = 0.5523 * R;
  const c1 = { x: a.x, y: a.y + k };
  const c2 = { x: m.x, y: m.y - k };
  const c3 = { x: m.x, y: m.y + q };
  const c4 = { x: b.x - tan.x * q, y: b.y - tan.y * q };
  return (
    `M${f1(a.x)} ${f1(a.y)}C${f1(c1.x)} ${f1(c1.y)} ${f1(c2.x)} ${f1(c2.y)} ${f1(m.x)} ${f1(m.y)}` +
    `C${f1(c3.x)} ${f1(c3.y)} ${f1(c4.x)} ${f1(c4.y)} ${f1(b.x)} ${f1(b.y)}`
  );
}

/** Polyline of the route from Intro to the end + where (0..1 along it) each stop sits. Pure. */
export function routeSamples(W, H, N = 420) {
  const u0 = C.U0; // the route starts AT Intro: nothing is drawn to its left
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
  const gsap = window.gsap,
    ScrollTrigger = window.ScrollTrigger;
  if (!gsap || !ScrollTrigger || !journey || !track) return null;
  if (!rwSvg || !rwRoute || !rwBg || !stopEls.length) return null;

  const bleed = ensureBleed(rwBg);
  const aboutThread = document.querySelector("#edThreadTop"); // the fine line above "about" that becomes the feather

  // ---- the feather: a fixed overlay (above both sections) holding one fine line ----
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", "br-feather");
  svg.setAttribute("aria-hidden", "true");
  const fg = document.createElementNS(NS, "g");
  const fline = document.createElementNS(NS, "path");
  // the thread fades towards its tail, so it reads as a thin thread dragging behind its tip
  const defs = document.createElementNS(NS, "defs");
  const grad = document.createElementNS(NS, "linearGradient");
  grad.setAttribute("id", "brThreadGrad");
  grad.setAttribute("gradientUnits", "userSpaceOnUse");
  const gTail = document.createElementNS(NS, "stop"),
    gHead = document.createElementNS(NS, "stop");
  gTail.setAttribute("offset", "0");
  gHead.setAttribute("offset", "1");
  [gTail, gHead].forEach((s) => s.setAttribute("stop-color", "#931616"));
  gHead.setAttribute("stop-opacity", "1");
  grad.append(gTail, gHead);
  defs.append(grad);
  fline.style.stroke = "url(#brThreadGrad)";
  fg.append(fline);
  svg.append(defs, fg);
  document.body.append(svg);

  // ---- the light: a short bright dash that runs along the map route once (same geometry as the route) ----
  const active = document.createElementNS(NS, "path");
  active.setAttribute("class", "rw-active");
  active.setAttribute("fill", "none");
  active.setAttribute("pathLength", "1");
  active.style.strokeDasharray = "1 1";
  active.style.strokeDashoffset = "1";
  active.style.visibility = "hidden";
  rwRoute.after(active); // inside #rwWorld, so it shares the route's coordinate system and sits under the trail
  rwRoute.removeAttribute("mask");

  // The muted route and all five stops are always there once the map is in view (nothing pops in).
  stopEls.forEach((el) => {
    el.style.opacity = "";
    el.style.visibility = "";
    el.style.translate = "";
  });

  // ---- state driven by the single timeline ----
  const P = { fall: 0, pulse: 0, topo: 0, bleed: 1 };
  const plan = planBridge(mobile(), leadH);
  let W = innerWidth,
    H = innerHeight,
    intro = { x: W * 0.1, y: H * 0.7 }; // Intro in the map's own screen coordinates (the map is pinned at the top)
  let start = null; // where the feather lets go (snapshot of the About line when the fall begins)

  /** The About line's current screen position + length (the line is nearly vertical). */
  function snapshot() {
    let x = W * 0.65,
      y0 = 0,
      y1 = H * 0.12;
    try {
      const len = aboutThread?.getTotalLength?.() ?? 0;
      const m = aboutThread?.getScreenCTM?.();
      if (len > 8 && m) {
        const a = aboutThread.getPointAtLength(0),
          b = aboutThread.getPointAtLength(len);
        const pa = new DOMPoint(a.x, a.y).matrixTransform(m),
          pb = new DOMPoint(b.x, b.y).matrixTransform(m);
        x = (pa.x + pb.x) / 2;
        y0 = Math.min(pa.y, pb.y);
        y1 = Math.max(pa.y, pb.y);
      }
    } catch {}
    const L = Math.max(60, Math.min(H * 0.2, y1 - y0));
    start = { x, y: y1, L }; // the thread's tip (its lower end) lets go from here; its body hangs L above it
  }

  /** Where the thread's tip is at fall progress g. g < 0 is the part of the thread still hanging above where it let go. */
  function tipAt(g, T) {
    if (g < 0) return { x: start.x, y: start.y + (g / T) * start.L };
    // the tip ends in the centre of the Intro circle (the tunnel)
    const q = C.stopPoint(0);
    const dot = stopEls[0]?.querySelector("i")?.getBoundingClientRect(); // the real circle on screen
    const e =
      dot && dot.width
        ? { x: dot.left + dot.width / 2, y: dot.top + dot.height / 2 }
        : { x: q.x * W, y: q.y * H };
    const amp = Math.min(W * 0.06, 60); // gentler sway
    const env = Math.min(1, g * 4) * (1 - 0.5 * g) * (1 - ss((g - 0.7) / 0.3)); // no sway left at the end
    const sway = (Math.sin(g * Math.PI * 3.4) + 0.38 * Math.sin(g * Math.PI * 7.7 + 1.1)) * amp * env;
    return {
      x: start.x + (e.x - start.x) * ss(g) + sway,
      // one steady descent (no holding point), locking on to the real circle at the very end
      y:
        (start.y + (q.y * H - start.y) * g) * (1 - ss((g - 0.85) / 0.15)) +
        e.y * ss((g - 0.85) / 0.15),
    };
  }

  function apply() {
    const in3d = document.body.classList.contains("mode-3d");
    const f = in3d ? 0 : P.fall;

    // the About line hands itself over to the feather the moment the fall begins
    if (aboutThread) aboutThread.style.opacity = f > 0.001 ? "0" : "";
    if (f > 0.001 && !start) snapshot();
    if (f <= 0.001) start = null;

    // the About page content slowly fades away while the thread falls (and returns on scroll back)
    // done before the About pin releases (f is about 0.36), so no colour edge ever scrolls into view
    const gone = ss((f - 0.02) / 0.34); // slower, more gradual colour change
    // the beige background turns into the journey page's white (#ead8c3 -> #ffffff)
    const about = document.querySelector(".ed-about");
    if (about) {
      const mix = (a, b) => Math.round(a + (b - a) * gone);
      about.style.backgroundColor = gone > 0.001 ? `rgb(${mix(234, 255)},${mix(216, 255)},${mix(195, 255)})` : "";
      about.parentElement.style.setProperty("--ed-grain", (1 - gone).toFixed(3));
    }
    document
      .querySelectorAll(".ed-about > :not(.ed-thread-svg), .ed-subject-layer, #edThreadBot")
      .forEach((el) => {
        el.style.filter = gone > 0.001 ? `opacity(${(1 - gone).toFixed(3)})` : "";
      });

    // camera push-in on the Intro circle as the thread arrives, easing back out once it is inside
    const cam = rwSvg.parentElement,
      st = stopEls[0],
      zoom = in3d ? 0 : ss((f - 0.45) / 0.32) * (1 - ss(P.pulse / 0.35));
    if (cam && st) {
      const c = C.stopPoint(0);
      cam.style.transformOrigin = `${f1(c.x * W)}px ${f1(c.y * H)}px`;
      cam.style.transform = zoom > 0.001 ? `scale(${(1 + 0.9 * zoom).toFixed(3)})` : "";
    }

    // "Explore my journey" stays hidden while the thread falls, and fades in once the light has run the whole route
    const head = rwSvg.parentElement?.querySelector(".rw-head");
    if (head) head.style.opacity = in3d ? "" : ss((P.pulse - 0.75) / 0.25).toFixed(3);

    const pin = document.querySelector(".ed-pin");
    if (pin) pin.style.transform = ""; // reset; set again below while the camera is on the thread

    // never draw the thread once the page has really scrolled past the bridge (e.g. jumping to Experience)
    const beyond = window.scrollY >= track.getBoundingClientRect().top + window.scrollY + leadPx();
    const show = !beyond && f > 0.001 && f < 0.999 && start;
    svg.style.visibility = show ? "visible" : "hidden";
    if (show) {
      // the thread: its body follows where the tip has just been, with a soft wave running down it
      const T = 0.3,
        N = 70;
      const loose = Math.min(1, f * 6);
      const lead = f * (1 + T); // runs past the end, so the whole length gets pulled into the tunnel
      const pts = [];
      for (let k = N; k >= 0; k--) {
        const s = k / N; // 0 = tip, 1 = tail
        const g = Math.min(1, lead - s * T);
        const p = tipAt(g, T);
        p.x += Math.sin(s * Math.PI * 3.2 - f * 22) * 8 * Math.sin((s * Math.PI) / 2) * loose * (1 - ss((g - 0.75) / 0.25));
        pts.push(p);
      }
      // while falling it changes from the fine red About line into the map route: same colour, same thickness
      const m = ss(f / 0.7);
      const blend = (a, b) => Math.round(a + (b - a) * m);
      const colour = `rgb(${blend(147, 184)},${blend(22, 93)},${blend(22, 62)})`; // #931616 -> #b85d3e
      [gTail, gHead].forEach((s) => s.setAttribute("stop-color", colour));
      fline.style.strokeWidth = (1.8 + 3.2 * m).toFixed(2) + "px"; // 5px route, scaled with the camera
      fline.setAttribute("d", pts.map((p, i) => (i ? "L" : "M") + f1(p.x) + " " + f1(p.y)).join(""));
      const tail = pts[0],
        head = pts[pts.length - 1];
      grad.setAttribute("x1", f1(tail.x));
      grad.setAttribute("y1", f1(tail.y));
      grad.setAttribute("x2", f1(head.x));
      grad.setAttribute("y2", f1(head.y));
      gTail.setAttribute("stop-opacity", "1"); // solid end to end, so it looks equally thick everywhere
      // camera moves in on the thread's tip as it lets go, follows it, then pulls back before the landing
      const near = ss(f / 0.2) * (1 - ss((f - 0.4) / 0.3));
      const k = 1 + 0.9 * near,
        dx = (innerWidth / 2 - head.x) * 0.75 * near,
        dy = (innerHeight / 2 - head.y) * 0.75 * near;
      fg.setAttribute(
        "transform",
        `translate(${f1(head.x + dx)} ${f1(head.y + dy)}) scale(${k.toFixed(3)}) translate(${f1(-head.x)} ${f1(-head.y)})`,
      );
      if (pin && near > 0.001) {
        pin.style.transformOrigin = `${f1(head.x)}px ${f1(head.y)}px`;
        pin.style.transform = `translate(${f1(dx)}px, ${f1(dy)}px) scale(${k.toFixed(3)})`;
      }
      // fades in as it lets go, and fades out before it can cross the Experience title
      svg.style.opacity = (ss(f / 0.04) * (1 - ss((f - 0.65) / 0.17))).toFixed(3);
    }

    if (rwTopo) rwTopo.style.opacity = P.topo.toFixed(3);
    if (rwGrid) rwGrid.style.opacity = P.topo.toFixed(3);
    bleed.style.opacity = P.bleed.toFixed(3);

    // the light: one pass along the route, leaving the orange glow lit behind it
    const pv = in3d ? 0 : P.pulse;
    active.style.strokeDashoffset = (1 - pv).toFixed(4);
    active.style.visibility = pv > 0.0005 ? "visible" : "hidden";
    const { rho } = routeSamples(W, H);
    stopEls.forEach((el, i) => el.classList.toggle("passed", pv > 0.0005 && pv >= rho[i] - 0.002));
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
      // a little catch-up makes the feather drift instead of tracking the scrollbar
      scrub: THREAD.smoothing,
      invalidateOnRefresh: true,
      onRefresh: apply,
    },
  });
  const span = (m) => m[1] - m[0];
  tl.fromTo(P, { fall: 0 }, { fall: 1, duration: span(plan.fall) }, plan.fall[0])
    .fromTo(P, { topo: 0 }, { topo: 1, duration: span(plan.topo) }, plan.topo[0])
    .fromTo(P, { bleed: 1 }, { bleed: 0, duration: span(plan.bleed) }, plan.bleed[0])
    .fromTo(
      P,
      { pulse: 0 },
      { pulse: 1, duration: span(plan.pulse), ease: "sine.inOut" },
      plan.pulse[0],
    )
    .set({}, {}, plan.total);

  return {
    tl,
    apply,
    /** Intro's current centre in viewport px (null before the stops are laid out). */
    anchor() {
      const dot = stopEls[0].querySelector("i")?.getBoundingClientRect();
      if (!dot || !dot.width) return null;
      return { x: dot.left + dot.width / 2, y: dot.top + dot.height / 2 };
    },
    /** Call after the map is laid out / resized (W, H = stage size in px). */
    layout(w, h) {
      W = w;
      H = h;
      const p0 = C.routeAt(C.U0);
      intro = { x: p0.x * W, y: p0.y * H };
      // identical geometry to the muted base route (main.js sets it just before calling this), so the light rides on it
      active.setAttribute("d", rwRoute.getAttribute("d") || routeSamples(W, H).d);
      start = null;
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
