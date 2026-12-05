// After About lands: the camera eases in on the line above "about", everything else vanishes, and that rope
// falls down a winding route. Its lower end stays on screen so the bridge can carry it into the map.
export const THREAD = {
  enabled: false, // the zoom + travelling rope is off: the fine About line now falls as a feather (about-bridge.js)
  extra: 1.6, // extra scroll, in viewport heights, while About stays pinned and the feather falls (keep in step with .ed-journey height in about-hero.css)
  zoom: 4, // camera zoom on the line
  width: 5, // travelling line thickness, px (matches the map)
  color: "#b85d3e",
  track: "rgba(184,93,62,0.22)",
  follow: 0.65, // how far the camera pans sideways towards the tip
  closeUp: 0, // no extra zoom while following
  tilt: 5, // maximum camera lean into a turn, degrees
  smoothing: 1.4, // seconds of scroll catch-up (a little slower = more cinematic)
};

const reduce = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Scroll distance (px) used by the original hero -> About animation. */
export function fallDistance(journey) {
  const extra = reduce() ? 0 : THREAD.extra * innerHeight;
  return Math.max(1, journey.offsetHeight - innerHeight - extra);
}

// route in screen widths (x) and screen heights (y); starts at the middle of the screen.
// `head` returns only the part that is already hanging when the camera arrives (used to size the opening length).
const route = (W, H, head = false) => {
  const p = (x, y) => `${(x * W).toFixed(1)} ${(y * H).toFixed(1)}`;
  const top = [`M${p(0.5, -0.1)}L${p(0.5, 0.3)}`, `C${p(0.5, 0.62)} ${p(0.2, 0.52)} ${p(0.12, 0.72)}`];
  if (head) return top.join("");
  return [
    ...top,
    // shorter rope than before, but still a winding path: swing out to the left, dip right, then settle straight down
    `C${p(0.06, 0.87)} ${p(0.15, 0.93)} ${p(0.24, 0.89)}`,
    `C${p(0.36, 0.84)} ${p(0.44, 0.96)} ${p(0.58, 1.0)}`,
    `S${p(0.5, 1.15)} ${p(0.5, 1.3)}`, // the bridge picks the rope up here, heading down
  ].join("");
};

const clamp = (v) => Math.max(0, Math.min(1, v));
const ease = (v) => {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
};

export function initAboutThread({ journey, pin, about, subjectLayer, onZoom }) {
  if (reduce() || !THREAD.enabled) return;
  const gsap = window.gsap, ScrollTrigger = window.ScrollTrigger;
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", "ed-travel");
  svg.setAttribute("aria-hidden", "true");
  const world = document.createElementNS(NS, "g");
  const track = document.createElementNS(NS, "path"), line = document.createElementNS(NS, "path");
  track.style.stroke = THREAD.track;
  line.style.stroke = THREAD.color;
  const end = document.createElementNS(NS, "circle"); // where the map bridge picks the rope up
  end.setAttribute("class", "ed-rope-end");
  end.setAttribute("r", "1");
  end.style.opacity = 0;
  world.append(track, line, end);
  world.style.visibility = "hidden"; // the rope itself is now drawn by the fixed overlay in about-bridge.js (it traces the real map route)
  svg.append(world);
  pin.append(svg);

  let W = 1, H = 1, len = 1, startLen = 1, samples = [], focus = { x: 0, y: 0 }, last = 0, zoomed = false;

  function measure() {
    W = pin.clientWidth;
    H = pin.clientHeight;
    // length already hanging when the camera arrives: the same piece of rope as before, whatever the total length is
    line.setAttribute("d", route(W, H, true));
    startLen = line.getTotalLength();
    const d = route(W, H);
    track.setAttribute("d", d);
    line.setAttribute("d", d);
    len = line.getTotalLength();
    line.style.strokeDasharray = `${len} ${len}`;
    const tail = line.getPointAtLength(len);
    end.setAttribute("cx", tail.x);
    end.setAttribute("cy", tail.y);
    samples = Array.from({ length: 301 }, (_, i) => line.getPointAtLength((len * i) / 300).y);
    // the camera never moves backwards while the line loops
    for (let i = 1; i < samples.length; i++) samples[i] = Math.max(samples[i], samples[i - 1]);
    const path = about.querySelector("#edThreadTop");
    if (path.getAttribute("d")?.includes("Q")) {
      const mid = path.getPointAtLength(path.getTotalLength() / 2);
      focus = { x: mid.x, y: mid.y };
    }
  }

  function apply(p) {
    if (!Number.isFinite(p)) p = 0;
    last = p;
    // GSAP can call this while the tween is still being created: make sure the path exists first
    if (!line.getAttribute("d")) measure();
    const cam = ease(p / 0.25); // no camera zoom any more: this is only how far About has faded into the journey background
    const isZoomed = cam > 0.001;
    if (isZoomed && !zoomed) measure();
    zoomed = isZoomed;
    onZoom(isZoomed);

    subjectLayer.style.opacity = (1 - ease(cam / 0.7)).toFixed(3);

    // the journey background fades in over About (and the portrait), then the thick rope falls on it
    svg.style.opacity = cam.toFixed(3);
    svg.style.visibility = p > 0.002 ? "visible" : "hidden";

    const u = clamp((p - 0.08) / 0.92) ** 1.1; // starts once the page is mostly faded; gentle pick-up of speed
    const drawn = u; // the rope falls in from the very top of the screen
    line.style.strokeDashoffset = (len * (1 - drawn)).toFixed(1);
    const y = samples[Math.round(drawn * 300)] ?? 0;
    const shift = Math.max(0, y - H * 0.55) * ease(u / 0.12);
    // camera: pan, close in and lean towards the travelling tip; neutral again by the end so the map join lines up
    const follow = ease(u / 0.18) * (1 - ease((u - 0.8) / 0.2));
    if (!(len > 0)) return; // nothing to follow while the pin has no size
    const at = len * drawn;
    const tip = line.getPointAtLength(at);
    const a = line.getPointAtLength(Math.max(0, at - H * 0.2));
    const b = line.getPointAtLength(Math.min(len, at + H * 0.2));
    const lean = Math.max(-1, Math.min(1, (b.x - a.x) / (H * 0.4))) * THREAD.tilt * follow;
    const fx = W / 2 + (tip.x - W / 2) * THREAD.follow * follow;
    const fy = H * 0.55 + shift;
    world.setAttribute(
      "transform",
      `translate(${W / 2} ${H * 0.55}) rotate(${lean.toFixed(2)}) scale(${(1 + THREAD.closeUp * follow).toFixed(3)}) translate(${(-fx).toFixed(1)} ${(-fy).toFixed(1)})`,
    );
    const w = THREAD.width; // thick from the first pixel, like the map route
    line.style.strokeWidth = track.style.strokeWidth = w.toFixed(1);
  }

  measure(); // build the path before any scroll callback can run
  const state = { p: 0 };
  gsap.to(state, {
    p: 1,
    ease: "none",
    onUpdate: () => apply(state.p),
    scrollTrigger: {
      trigger: journey,
      start: () => "top+=" + fallDistance(journey) + " top",
      end: "bottom bottom",
      scrub: THREAD.smoothing,
      invalidateOnRefresh: true,
      onRefresh: () => {
        measure();
        apply(state.p);
      },
    },
  });
  apply(last);
}
