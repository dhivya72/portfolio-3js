// Orchestrator. Initial section (Red Hero -> About Me) runs in about-hero.js above the flight map.
// Below it sits the Dual Experience Map: 2D MAP (default) / 3D FLIGHT (cursor+keyboard & optional scroll
// snowy alpine mountain world that opens the same full portfolio pages upon landing at each hill).
import { AircraftScene } from "./scene-aircraft.js";
import * as C from "./choreo.js";
import { isMobileLayout } from "./layout.js";
import { createSkills } from "./skills.js";
import { CAREERS, EDUCATION, CONTACT, RIBBON } from "./data.js";
import { drawTopo } from "./topo.js";
import { initAboutHero } from "./about-hero.js";
import { fallDistance } from "./about-thread.js";
import { createContact3D } from "./contact-3d.js";
import { createEduClock } from "./edu-clock.js";
import { createAboutBridge, renderStaticMap } from "./about-bridge.js";

initAboutHero();

gsap.registerPlugin(ScrollTrigger);
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const stage = $(".stage"),
  track = $(".career-scroll");
const mobile = () => isMobileLayout(innerWidth, innerHeight);
// About -> Map bridge: its route reveal borrows the first LEAD timeline units of the pinned map scroll. The whole
// flight is shifted by LEAD and the pin is proportionally longer, so the flight keeps its original pacing.
const screens = () => (mobile() ? C.MOBILE_SCREENS : C.DESKTOP_SCREENS);
const LEAD = mobile() ? 6.8 : 2.6;
const TL_TOTAL = C.TIMELINE_LENGTH + LEAD;
const leadH = () => (screens() * LEAD) / C.TIMELINE_LENGTH; // lead scroll, in viewport heights
const pinLength = () =>
  innerHeight * screens() * (TL_TOTAL / C.TIMELINE_LENGTH);
// timeline unit (original, unshifted numbering) -> scroll position inside the master pin
const unitY = (unit, st) =>
  st.start + ((unit + LEAD) / TL_TOTAL) * (st.end - st.start);
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

const careers = CAREERS;
function showStatic() {
  document.body.classList.add("reduced");
  $("#loader")?.classList.add("done");
  if ($(".static article")) return;
  careers.forEach((d) => {
    const a = document.createElement("article");
    a.innerHTML = '<div class="d"></div><h3></h3><p></p>';
    a.querySelector(".d").textContent = d.date + " · " + d.place;
    a.querySelector("h3").textContent = d.company;
    a.querySelector("p").textContent = d.role;
    $(".static").append(a);
  });
  // Reduced motion shows the map with real links, so each stop needs somewhere to land.
  const block = (id, title, rows) => {
    const h = document.createElement("h2");
    h.id = id;
    h.textContent = title;
    $(".static").append(h);
    rows.forEach(([head, sub, href]) => {
      const a = document.createElement("article");
      a.innerHTML = "<h3></h3><p></p>";
      const h3 = a.querySelector("h3");
      if (href) {
        const link = document.createElement("a");
        link.href = href;
        link.textContent = head;
        h3.append(link);
      } else h3.textContent = head;
      if (sub) a.querySelector("p").textContent = sub;
      else a.querySelector("p").remove();
      $(".static").append(a);
    });
  };
  block(
    "static-skills",
    "Skills",
    RIBBON.filter((r) => r.kind === "Skill").map((r) => [r.title, r.sub]),
  );
  block(
    "static-education",
    "Education",
    EDUCATION.map((e) => [e.school.join(" "), e.degree]),
  );
  block(
    "static-contact",
    "Contact",
    CONTACT.items.map((i) => [i.label, "", i.href]),
  );
}
function showStaticMap() {
  if (!stage) return;
  renderStaticMap(stage, {
    about: "#about",
    experience: "#career-history",
    skills: "#static-skills",
    education: "#static-education",
    contact: "#static-contact",
  });
}
if (reduce) {
  showStatic();
  showStaticMap();
} else start();

async function start() {
  let A;
  try {
    A = new AircraftScene($("#glA"));
  } catch (e) {
    console.error("WebGL unavailable:", e);
    showStatic();
    return;
  }

  const notice = (msg) => {
    const n = $("#notice");
    if (n) {
      n.textContent = msg;
      n.hidden = false;
    }
  };
  const loaderBar = $("#loaderBar");
  const ok = await A.load("./assets/models/aircraft.glb", (f) => {
    if (loaderBar)
      loaderBar.style.width = Math.round(Math.min(1, f) * 100) + "%";
  });
  await A.hero.init().catch((e) => {
    console.error("Hero assets failed:", e);
  });
  if (loaderBar) loaderBar.style.width = "100%";
  if (!ok)
    notice(
      "The 3D aircraft could not be loaded, so the flight is skipped. The chapters below still play as you scroll.",
    );
  $("#loader")?.classList.add("done");

  const MODE_KEY = "pawan-map-mode";
  let frameDt = 0.016;
  const intro = { v: 1 },
    pointer = { x: 0, y: 0 },
    pTarget = { x: 0, y: 0 };
  addEventListener(
    "pointermove",
    (e) => {
      pTarget.x = (e.clientX / innerWidth - 0.5) * 2;
      pTarget.y = -(e.clientY / innerHeight - 0.5) * 2;
    },
    { passive: true },
  );

  // ---- the single master timeline -------------------------------------------------------------
  const S = C.STATE0();
  let bridge = null; // About -> Map bridge (created once the map layers exist)
  const master = gsap.timeline({
    defaults: { ease: "none" },
    scrollTrigger: {
      trigger: track,
      start: "top top",
      end: () => "+=" + pinLength(),
      pin: stage,
      pinSpacing: true,
      scrub: mobile() ? 0.25 : 0.8,
      anticipatePin: 1,
      invalidateOnRefresh: true,
    },
  });
  for (const seg of C.SEGMENTS)
    master.to(
      S,
      { [seg.key]: 1, duration: seg.end - seg.start, ease: seg.ease },
      seg.start + LEAD,
    );
  master.set({}, {}, TL_TOTAL);
  for (const [name, pos] of Object.entries(C.LABELS))
    master.addLabel(name, pos + LEAD);

  // Mobile education gestures use the master timeline, not native momentum.
  // Each swipe lands on a complete scene; the final swipe opens Contact directly.
  let eduTouch = null,
    eduGestureTween = null;
  const eduSeg = C.SEGMENTS.find((s) => s.key === "page3");
  const eduStops = [0.14, 0.53, 0.82];
  function eduScrollTo(unit, immediate = false) {
    const st = master.scrollTrigger;
    const y = unitY(unit, st);
    eduGestureTween?.kill();
    if (immediate) {
      window.scrollTo(0, y);
      ScrollTrigger.update();
      st.getTween?.()?.progress(1);
      eduGestureTween = null;
      return;
    }
    const pos = { y: window.scrollY };
    eduGestureTween = gsap.to(pos, {
      y,
      duration: 0.85,
      ease: "power2.inOut",
      onUpdate: () => {
        window.scrollTo(0, pos.y);
        ScrollTrigger.update();
      },
      onComplete: () => {
        st.getTween?.()?.progress(1);
        eduGestureTween = null;
      },
    });
  }
  stage.addEventListener(
    "touchstart",
    (e) => {
      if (!mobile() || e.touches.length !== 1 || S.page3 <= 0 || S.page3 >= 1)
        return;
      if (e.target.closest("button, a, input, select, textarea")) return;
      const t = e.touches[0];
      const clockGrab =
        !eduGestureTween && !!eduFx?.beginTouch(t.clientX, t.clientY);
      eduTouch = { x: t.clientX, y: t.clientY, p: S.page3, clockGrab };
      if (clockGrab && e.cancelable) e.preventDefault();
    },
    { passive: false },
  );
  stage.addEventListener(
    "touchmove",
    (e) => {
      if (!eduTouch || e.touches.length !== 1) return;
      if (eduTouch.clockGrab) eduFx?.moveTouch(e.touches[0].clientX);
      if (e.cancelable) e.preventDefault();
    },
    { passive: false },
  );
  stage.addEventListener("touchcancel", () => {
    eduFx?.endTouch(true);
    eduTouch = null;
  });
  stage.addEventListener(
    "touchend",
    (e) => {
      if (!eduTouch) return;
      const start = eduTouch;
      eduTouch = null;
      if (start.clockGrab) {
        eduFx?.endTouch();
        if (e.cancelable) e.preventDefault();
        return;
      }
      const t = e.changedTouches[0];
      if (!t || eduGestureTween) return;
      const dy = start.y - t.clientY,
        dx = start.x - t.clientX;
      if (Math.abs(dy) < 30 || Math.abs(dx) > Math.abs(dy)) return;
      if (e.cancelable) e.preventDefault();
      const p = start.p;
      const target =
        dy > 0
          ? eduStops.find((v) => v > p + 0.035)
          : [...eduStops].reverse().find((v) => v < p - 0.035);
      if (target !== undefined)
        eduScrollTo(eduSeg.start + target * (eduSeg.end - eduSeg.start));
      else if (dy > 0) {
        const contact = C.SEGMENTS.find((s) => s.key === "page4");
        eduScrollTo(contact.start + 0.14 * (contact.end - contact.start), true);
      } else goToStop(2);
    },
    { passive: false },
  );

  function goToStop(idx, openPage = true) {
    eduGestureTween?.kill();
    eduGestureTween = null;
    eduTouch = null;
    const seg = C.SEGMENTS.find((s) => s.key === "page" + idx);
    const st = master.scrollTrigger;
    if (!seg || !st) return;
    const yStart = unitY(seg.start, st);
    const openUnit = openPage
      ? seg.start + (seg.end - seg.start) * 0.14
      : seg.start;
    const yOpen = unitY(openUnit, st);
    scrollTo(0, yStart);
    ScrollTrigger.update();
    st.getTween?.()?.progress(1);
    bridge?.settle();
    if (openPage)
      requestAnimationFrame(() => scrollTo({ top: yOpen, behavior: "smooth" }));
  }

  function closeOpenPage() {
    eduGestureTween?.kill();
    eduGestureTween = null;
    eduTouch = null;
    const st = master.scrollTrigger;
    if (!st) return;
    const open = C.openPage(S);
    scrollTo(0, st.start);
    ScrollTrigger.update();
    st.getTween?.()?.progress(1);
    bridge?.settle();
    if (f3d && f3d.controlMode === "cursor") f3d.resumeFromStop(open);
  }

  const f3dBackBtn = document.createElement("button");
  f3dBackBtn.type = "button";
  f3dBackBtn.className = "f3d-back-btn";
  f3dBackBtn.innerHTML = "&larr; Back to 3D Flight";
  f3dBackBtn.addEventListener("click", closeOpenPage);
  stage.append(f3dBackBtn);

  // ---- Dual Experience Mode: 2D MAP (default) / 3D FLIGHT (lazy loaded) -----------------------
  const toggleEl = $("#mapToggle"),
    toggleWrap = $("#mapModeWrap"),
    f3dRoot = $("#flight3d");
  let mapMode = "2d",
    f3d = null,
    f3dPromise = null;

  async function setMapMode(mode) {
    mapMode = mode === "3d" ? "3d" : "2d";
    try {
      localStorage.setItem(MODE_KEY, mapMode);
    } catch {}
    document.body.classList.toggle("mode-3d", mapMode === "3d");
    if (mapMode !== "3d") document.body.classList.remove("f3d-page-open");
    if (toggleEl) {
      toggleEl.dataset.mode = mapMode;
      toggleEl
        .querySelectorAll("button")
        .forEach((b) =>
          b.setAttribute("aria-pressed", String(b.dataset.mode === mapMode)),
        );
    }
    if (mapMode === "3d") {
      try {
        f3dPromise ??= import("./flight3d/index.js?v=18-5").then(
          ({ JourneyTimeline }) => {
            f3d = new JourneyTimeline(f3dRoot, {
              onSelectStop: goToStop,
              onClosePage: closeOpenPage,
            });
            return f3d;
          },
        );
        const inst = await f3dPromise;
        // Start cleanly in the snowy mountain vista if no page is intentionally open
        const st = master.scrollTrigger;
        if (st && C.openPage(S) < 0 && scrollY > st.start) {
          scrollTo(0, st.start);
          ScrollTrigger.update();
          st.getTween?.()?.progress(1);
        }
        inst.setActive(true);
        inst.render(0.016, S, pointer);
      } catch (err) {
        console.error("3D Flight failed to initialize:", err);
        notice(
          "3D Flight error: " +
            (err?.message || err) +
            " @ " +
            String(err?.stack || "")
              .split("\n")
              .slice(1, 3)
              .map((l) =>
                l.trim().replace(/^at /, "").replace(location.origin, ""),
              )
              .join(" | "),
        );
        f3dPromise = null;
        setMapMode("2d");
      }
    } else {
      f3d?.setActive(false);
    }
  }

  toggleEl?.querySelectorAll("button").forEach((btn) => {
    btn.addEventListener("click", () => setMapMode(btn.dataset.mode));
  });
  let savedMode = "2d";
  try {
    if (localStorage.getItem(MODE_KEY) === "3d") savedMode = "3d";
  } catch {}
  setMapMode(savedMode);

  const F3D_NAV = {
    map: -1,
    about: 0,
    experience: 1,
    skills: 2,
    education: 3,
    contact: 4,
  };
  $$("[data-go]").forEach((a) =>
    a.addEventListener("click", (e) => {
      e.preventDefault();
      const key = a.dataset.go;
      if (mapMode === "3d") {
        if (key === "map") {
          if (C.openPage(S) >= 0) closeOpenPage();
          f3d?.overview();
        } else if (key in F3D_NAV) {
          f3d?.pick(F3D_NAV[key]);
        }
        return;
      }
      if (key === "map") closeOpenPage();
      else if (key in F3D_NAV) goToStop(F3D_NAV[key]);
    }),
  );

  const edJourney = $(".ed-journey");
  $("#pg0")
    ?.querySelectorAll('a[href="#about"]')
    .forEach((a) => {
      a.addEventListener("click", (e) => {
        e.preventDefault();
        if (!edJourney) return;
        const top = edJourney.offsetTop + fallDistance(edJourney) * 0.96;
        scrollTo({ top, behavior: "smooth" });
      });
    });

  // ---- viewport-dependent layout --------------------------------------------------------------
  let W = 1,
    H = 1,
    vm = C.viewA(1);
  const vhs = createSkills({
    root: $("#skills"),
    getAircraft: () => A.model,
    getMapPose: () => A.pose,
    goTo: (p) => {
      const st = master.scrollTrigger;
      const s = C.SEGMENTS.find((x) => x.key === "page2");
      scrollTo({
        top: unitY(s.start + (s.end - s.start) * p, st),
        behavior: "smooth",
      });
    },
  });
  const rwSvg = $("#rwSvg"),
    rwDeco = $("#rwDeco"),
    rwTrail = $("#rwTrail"),
    rwRoute = $("#rwRoute");
  $("#runway")?.removeAttribute("aria-hidden");
  const runwayEl = $("#runway"),
    rwBg = $("#rwBg"),
    rwGrid = $("#rwGrid"),
    rwTopo = $("#rwTopo"),
    rwStops = $("#rwStops");
  let topoKey = "";
  const NS2 = "http://www.w3.org/2000/svg";
  const decoPaths = [0, 1].map(() => {
    const p = document.createElementNS(NS2, "path");
    p.setAttribute("class", "rw-deco");
    rwDeco?.append(p);
    return p;
  });
  const pathD = (u, u0 = 0) =>
    C.routePoints(u, 2, u0)
      .map(
        (q, k) =>
          (k ? "L" : "M") + (q[0] * W).toFixed(1) + " " + (q[1] * H).toFixed(1),
      )
      .join("");

  // ---- the pages ------------------------------------------------------------------------------
  const mkLines = (el, parts) => {
    el.textContent = "";
    parts.forEach((t, k) => {
      if (k) el.append(document.createElement("br"));
      el.append(t);
    });
  };
  const contact3D = createContact3D({ host: $("#pg4"), data: CONTACT }); // Three.js + Rapier3D cubes (contact-3d.js)
  const eduStack = $("#eduStack"),
    eduDots = $("#eduDots");
  if (eduStack && eduDots) {
    // First wipe reveals UG directly; second wipe reveals PG.
    const mkScr = (k, bg) => {
      const host = document.createElement("div");
      host.className = "edu-scr-h" + (k ? " later" : "");
      const scr = document.createElement("div");
      scr.className = "edu-scr";
      scr.style.background = bg;
      host.append(scr);
      eduStack.append(host);
      return scr;
    };
    EDUCATION.forEach((e, i) => {
      const s = document.createElement("div");
      s.className = "edu-slide";
      s.innerHTML = '<div class="kicker"></div><h2></h2><p></p>';
      s.querySelector(".kicker").textContent = `Education \u00b7 0${i + 1}`;
      mkLines(s.querySelector("h2"), e.school);
      s.querySelector("p").textContent = e.degree;
      const scr = mkScr(i, ["#dfe6d3", "#d9e4ee"][i % 2]);
      scr.append(s);
      eduDots.append(document.createElement("i"));
    });
  }
  const eduSlides = $$(".edu-slide"),
    eduDot = $$("#eduDots i");
  let eduFx = null;
  const pages = [
    $("#pg0"),
    $("#experience"),
    $("#skills"),
    $("#pg3"),
    $("#pg4"),
  ];

  const expHero = $("#expHero"),
    expPill = expHero?.querySelector(".exp-pill"),
    expStage = $("#expStage");
  let expHair = null;
  if (expPill) {
    expPill.innerHTML =
      '<div class="exp-sun"></div><div class="exp-hair"></div>';
    expHair = expPill.querySelector(".exp-hair");
  }

  // The thread that drops into the EXP "tunnel" (the pill between EXP and ERIENCE) and is pulled inside.
  let expThread = null;
  if (expHero) {
    const el = document.createElementNS(NS2, "svg");
    el.setAttribute("aria-hidden", "true");
    el.style.cssText =
      "position:absolute;inset:0;width:100%;height:100%;z-index:20;pointer-events:none;overflow:visible;visibility:hidden";
    const path = document.createElementNS(NS2, "path");
    path.style.cssText =
      "fill:none;stroke:#b85d3e;stroke-width:5px;stroke-linecap:round;stroke-linejoin:round";
    el.append(path);
    expHero.parentElement.append(el);
    expThread = { el, path };
  }
  function drawExpThread(p) {
    if (!expThread) return;
    const fall = C.clamp(p / 0.11), // tip travels from above the screen to the tunnel
      pull = C.clamp((p - 0.11) / 0.085); // then the rest is drawn in
    if (p <= 0.001 || pull >= 1) {
      expThread.el.style.visibility = "hidden";
      return;
    }
    const r = expPill.getBoundingClientRect(),
      b = expThread.el.parentElement.getBoundingClientRect();
    const ex = r.left + r.width / 2 - b.left,
      ey = r.top + r.height / 2 - b.top;
    const head = C.smooth(fall),
      tail = head - 0.75 * (1 - pull) + pull * 0.0;
    const from = pull > 0 ? C.lerp(0.25, 1, C.smooth(pull)) : tail;
    let d = "";
    for (let k = 0; k <= 80; k++) {
      const g = C.lerp(from, head, k / 80);
      const sway =
        Math.sin(g * Math.PI * 4 - p * 60) * Math.min(90, W * 0.08) * (1 - C.clamp(g)) ;
      const x = ex + sway,
        y = C.lerp(-0.1 * H, ey, g);
      d += (k ? "L" : "M") + x.toFixed(1) + " " + y.toFixed(1);
    }
    expThread.path.setAttribute("d", d);
    expThread.el.style.visibility = "inherit";
  }

  const stopEls = C.STOPS.map((st, index) => {
    const el = document.createElement("button");
    el.type = "button";
    el.dataset.stop = st.id;
    el.setAttribute("aria-label", "Go to " + st.label);
    el.addEventListener("click", () => goToStop(index));
    el.className =
      "rw-stop " +
      (st.lab[0] < 0
        ? "a-l"
        : st.lab[0] > 0
          ? "a-r"
          : st.lab[1] < 0
            ? "a-t"
            : "a-b");
    el.innerHTML = "<i></i><b><small></small><span></span></b>";
    el.querySelector("small").textContent = st.n;
    el.querySelector("span").textContent = st.label;
    rwStops?.append(el);
    return el;
  });

  let alt = null,
    altLoading = null;
  document.body.classList.add("career-alt");
  function loadAlt() {
    altLoading ??= import("./alt/career-alt.js")
      .then(({ CareerAlt }) => {
        alt = new CareerAlt($("#experience"));
        alt.setActive(true);
      })
      .catch((e) => {
        console.error("Experience cards unavailable (WebGL?):", e);
      });
    return altLoading;
  }
  setTimeout(loadAlt, 1500);

  const cardInset = () => Math.min(34, Math.max(10, innerWidth * 0.022));
  const nameEl = $("#hTL"),
    nameSpan = nameEl?.querySelector(".ln > span");
  function fitName() {
    if (!nameEl || !nameSpan) return;
    nameEl.style.fontSize = "100px";
    const w = nameSpan.offsetWidth || 1;
    const cardW = W - 2 * cardInset();
    nameEl.style.fontSize =
      Math.min(
        ((cardW * (mobile() ? 0.86 : 0.8)) / w) * 100,
        H * (mobile() ? 0.24 : 0.34),
      ).toFixed(1) + "px";
  }

  bridge = createAboutBridge({
    journey: $(".ed-journey"),
    track,
    stopEls,
    rwSvg,
    rwRoute,
    rwBg,
    rwTopo,
    rwGrid,
    mobile,
    leadH: leadH(),
    leadPx: () => innerHeight * leadH(),
  });

  function resize() {
    W = stage.clientWidth;
    H = stage.clientHeight;
    fitName();
    const aspect = W / H;
    vm = C.viewA(aspect);
    A.resize(W, H, vm);
    rwSvg?.setAttribute("viewBox", `0 0 ${W} ${H}`);
    rwRoute?.setAttribute("d", pathD(1, C.U0)); // starts at Intro: nothing to its left
    const dp = (m) => {
      const X = (v) => (m ? 1 - v : v) * W,
        Y = (v) => v * H;
      return `M${X(-0.06)} ${Y(1.12)} C${X(0.3)} ${Y(0.8)} ${X(0.06)} ${Y(0.4)} ${X(0.32)} ${Y(0.02)} S${X(0.1)} ${Y(-0.3)} ${X(0.22)} ${Y(-0.62)}`;
    };
    decoPaths[0].setAttribute("d", dp(0));
    decoPaths[1].setAttribute("d", dp(1));
    C.STOPS.forEach((st, i) => {
      const q = C.stopPoint(i);
      if (stopEls[i])
        stopEls[i].style.transform =
          `translate3d(${(q.x * W).toFixed(1)}px,${(q.y * H).toFixed(1)}px,0)`;
    });
    bridge?.layout(W, H);
    const key = Math.round(W / 40) + "x" + Math.round(H / 40);
    if (key !== topoKey && rwTopo) {
      topoKey = key;
      drawTopo(rwTopo, W * 1.1, H * 1.6);
    }
  }
  resize();
  let rt;
  addEventListener("resize", () => {
    resize();
    clearTimeout(rt);
    rt = setTimeout(() => ScrollTrigger.refresh(), 160);
  });
  document.fonts?.ready.then(resize);
  document.fonts
    ?.load("400 100px Clatu")
    .then(resize)
    .catch(() => {});

  const pg0El = pages[0];
  let pg0Played = false;
  function pg0Reset() {
    if (!pg0El) return;
    const q = (s) => pg0El.querySelector(s);
    const qAll = (s) => pg0El.querySelectorAll(s);
    const targets = qAll(
      ".ln > span, .pg0-nav, .hero-bio > *, .hero-side > *, .hero-badge, .scroll-cue, .pg-orange-portrait",
    );
    if (targets.length) gsap.killTweensOf(targets);
    if (q(".ln > span")) gsap.set(q(".ln > span"), { yPercent: 112 });
    if (q(".pg0-nav")) gsap.set(q(".pg0-nav"), { opacity: 0, y: -8 });
    if (qAll(".hero-bio > *, .hero-side > *").length)
      gsap.set(qAll(".hero-bio > *, .hero-side > *"), { opacity: 0, y: 14 });
    if (q(".hero-badge"))
      gsap.set(q(".hero-badge"), { opacity: 0, scale: 0.6, rotate: -25 });
    if (q(".scroll-cue")) gsap.set(q(".scroll-cue"), { opacity: 0, y: 10 });
    if (q(".pg-orange-portrait"))
      gsap.set(q(".pg-orange-portrait"), { xPercent: -50, opacity: 0, y: 36 });
  }
  function pg0Play() {
    if (!pg0El) return;
    const q = (s) => pg0El.querySelector(s);
    const qAll = (s) => pg0El.querySelectorAll(s);
    const tl = gsap.timeline({ defaults: { ease: "power4.out" } });
    if (q(".ln > span"))
      tl.to(q(".ln > span"), { yPercent: 0, duration: 1.15 }, 0.05);
    if (q(".pg-orange-portrait"))
      tl.to(
        q(".pg-orange-portrait"),
        { opacity: 1, y: 0, duration: 1.05, ease: "power3.out" },
        0.1,
      );
    if (qAll(".hero-bio > *, .hero-side > *").length)
      tl.to(
        qAll(".hero-bio > *, .hero-side > *"),
        { opacity: 1, y: 0, duration: 0.9, stagger: 0.08 },
        0.22,
      );
    if (q(".pg0-nav"))
      tl.to(q(".pg0-nav"), { opacity: 1, y: 0, duration: 0.8 }, 0.3);
    if (q(".hero-badge"))
      tl.to(
        q(".hero-badge"),
        { opacity: 1, scale: 1, rotate: 0, duration: 1, ease: "back.out(1.6)" },
        0.52,
      );
    if (q(".scroll-cue"))
      tl.to(q(".scroll-cue"), { opacity: 0.75, y: 0, duration: 0.8 }, 0.55);
  }
  pg0Reset();

  const hero = {
    tl: $("#hTL"),
    br: $("#hBR"),
    bio: $("#bio"),
    badge: $("#badge"),
    port: pg0El?.querySelector(".pg-orange-portrait"),
  };
  const nav = $(".stage > .view .nav"),
    homeLink = nav?.querySelector(".mid a"),
    NAVY = [22, 18, 16],
    CREAM = [248, 231, 206],
    LIGHT = [251, 248, 244];
  const mixRGB = (a, b, t) => a.map((v, k) => Math.round(v + (b[k] - v) * t));
  const pull = { x: 0, y: 0, tx: 0, ty: 0 };
  addEventListener(
    "pointermove",
    (e) => {
      if (!hero.badge) return;
      const r = hero.badge.getBoundingClientRect(),
        cx = r.left + r.width / 2,
        cy = r.top + r.height / 2,
        dx = e.clientX - cx,
        dy = e.clientY - cy,
        d = Math.hypot(dx, dy),
        reach = r.width * 1.4;
      if (d < reach) {
        const k = (1 - d / reach) * 0.35;
        pull.tx = dx * k;
        pull.ty = dy * k;
      } else {
        pull.tx = pull.ty = 0;
      }
    },
    { passive: true },
  );
  const backdrop = $("#backdrop"),
    canvasA = $("#glA");
  const sm = C.smooth,
    cl = C.clamp;
  const inOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
  const rise = (el, o) => {
    const s = el.firstElementChild;
    if (s) s.style.transform = `translateY(${(1 - o) * 112}%)`;
  };

  function openPageEl(el, p, q, terminal = false) {
    if (!el) return 0;
    const o = C.pageOpen(p, terminal);
    el.style.visibility = o > 0.001 ? "visible" : "hidden";
    el.style.pointerEvents = o >= 1 ? "auto" : "none";
    el.style.clipPath =
      o >= 1
        ? "none"
        : `circle(${(Math.hypot(W, H) * 1.05 * o).toFixed(1)}px at ${(q.x * W).toFixed(1)}px ${(q.y * H).toFixed(1)}px)`;
    return o;
  }

  function renderPages(pr, getPt) {
    // 03 Skills
    {
      const q = getPt(2);
      vhs.frame(pr[2], q.x, q.y);
      const o = C.pageOpen(pr[2]);
      if (pages[2])
        pages[2].style.pointerEvents = o >= 1 && pr[2] < 0.89 ? "auto" : "none";
    }

    // 01 Orange Hero Page
    {
      const p = pr[0],
        o = openPageEl(pages[0], p, getPt(0));
      if (o >= 0.65 && !pg0Played) {
        pg0Played = true;
        pg0Play();
      } else if (o <= 0.08 && pg0Played) {
        pg0Played = false;
        pg0Reset();
      }

      if (hero.tl)
        hero.tl.style.translate = `${(-pointer.x * 24).toFixed(1)}px ${(-pointer.y * 10).toFixed(1)}px`;
      if (hero.port)
        hero.port.style.translate = `${(pointer.x * 14).toFixed(1)}px 0px`;
      if (hero.bio)
        hero.bio.style.translate = `${(pointer.x * 8).toFixed(1)}px ${(-pointer.y * 5).toFixed(1)}px`;
      if (hero.br)
        hero.br.style.translate = `${(pointer.x * 8).toFixed(1)}px ${(-pointer.y * 5).toFixed(1)}px`;
      if (hero.badge) {
        pull.x += (pull.tx - pull.x) * 0.12;
        pull.y += (pull.ty - pull.y) * 0.12;
        hero.badge.style.translate = `${(pointer.x * 16 + pull.x).toFixed(1)}px ${(-pointer.y * 12 + pull.y).toFixed(1)}px`;
        hero.badge.style.pointerEvents = o >= 1 ? "auto" : "none";
      }
    }

    // 02 Experience
    {
      const p = pr[1],
        o = openPageEl(pages[1], p, getPt(1));
      if (o > 0 && !alt) loadAlt();
      if (expPill) drawExpThread(p);
      if (expHero && expPill && expStage && p > 0 && p < 1) {
        const a = cl((p - 0.05) / 0.15),
          z = cl((p - 0.2) / 0.14);
        const fs = Math.min(0.18 * H, 0.082 * W),
          fin = 2.4;
        const w =
          a < 0.14
            ? 0.012
            : a < 0.3
              ? C.lerp(0.012, 0.16, inOut(cl((a - 0.14) / 0.16)))
              : a < 0.58
                ? C.lerp(0.16, 1.81, inOut(cl((a - 0.3) / 0.28)))
                : C.lerp(1.81, fin, inOut(cl((a - 0.58) / 0.42)));
        expHero.style.setProperty("--fs", fs + "px");
        expHero.style.gap = C.lerp(0.026, 0.085, cl((a - 0.14) / 0.86)) + "em";
        expPill.style.width = w + "em";
        expPill.style.clipPath = `inset(${(1 - cl(a / 0.14)) * 50}% 0)`;
        if (expHair) expHair.style.opacity = 1 - cl((a - 0.14) / 0.16);
        const e = z ** 2.4,
          Scl = Math.max(W / (fin * fs), H / (1.81 * fs)) * 1.25;
        expHero.style.transform = `scale(${1 + e * (Scl - 1)})`;
        expHero.style.opacity = 1 - cl((z - 0.9) / 0.1);
        expHero.style.visibility = z >= 1 ? "hidden" : "visible";
        if (z > 0) {
          const r = expPill.getBoundingClientRect(),
            b = pages[1].getBoundingClientRect(),
            f = sm(cl((z - 0.35) / 0.65));
          const L = C.lerp(r.left - b.left, 0, f),
            T = C.lerp(r.top - b.top, 0, f),
            Rr = C.lerp(b.right - r.right, 0, f),
            Bb = C.lerp(b.bottom - r.bottom, 0, f);
          expStage.style.clipPath =
            z >= 1
              ? "none"
              : `inset(${Math.max(0, T)}px ${Math.max(0, Rr)}px ${Math.max(0, Bb)}px ${Math.max(0, L)}px round ${C.lerp(0.9 * fs, 0, f)}px)`;
          expStage.style.visibility = "inherit";
        } else {
          expStage.style.visibility = "hidden";
        }
        expStage.style.pointerEvents = z >= 1 && o >= 1 ? "auto" : "none";
        alt?.setShown(o > 0.98 && z > 0.2);
      } else {
        if (expHero) expHero.style.visibility = "hidden";
        if (expStage) expStage.style.visibility = "hidden";
        alt?.setShown(false);
      }
    }

    // 04 Education
    {
      const p = pr[3];
      const o3 = openPageEl(pages[3], p, getPt(3));
      // The 3D clock-tower -> pendulum transition (edu-clock.js) lives inside this page. Created lazily so its textures
      // and WebGL context only load when the plane is about to land on Education.
      if (
        !eduFx &&
        pages[3] &&
        (p > 0 || S.fly3 > 0.55 || /[?&]edudebug/.test(location.search))
      )
        eduFx = createEduClock(pages[3], {
          debug: /[?&]edudebug/.test(location.search),
        });
      eduFx?.update(p, o3);
      // The slides are full screens that the swinging clock wipes in (edu-clock.js); here we only light the matching dot.
      const sc = eduFx?.last?.screen ?? 0;
      eduDot.forEach((d, i) => d.classList.toggle("on", i === sc));
    }

    // 05 Contact (Three.js + Rapier3D physics)
    {
      const p = pr[4],
        o4 = openPageEl(pages[4], p, getPt(4), true);
      contact3D?.update({ p, open: o4, W, H, dt: frameDt, pointer });
    }
  }

  function updateDOM() {
    const inv = 0; // the contact page is white, so the menubar keeps its dark ink
    if (nav) {
      const fg = `rgb(${mixRGB(NAVY, CREAM, inv)})`;
      nav.style.color = fg;
      nav.style.setProperty("--nav-fg", fg);
      nav.style.setProperty("--btn-ink", `rgb(${mixRGB(LIGHT, NAVY, inv)})`);
      nav.style.setProperty("--nav-line", "0");
    }
    homeLink?.classList.toggle("is-active", C.openPage(S) < 0);

    const u = Math.max(C.routeU(S), C.U0); // the aircraft and its trail start on Intro
    if (runwayEl) {
      runwayEl.style.opacity = 1;
      runwayEl.style.visibility = "visible";
    }
    if (rwBg) {
      rwBg.style.opacity = 1;
      rwBg.style.visibility = "visible";
    }
    if (rwTopo)
      rwTopo.style.transform = `translate3d(${-pointer.x * 14}px,${pointer.y * 10}px,0)`;
    if (rwGrid)
      rwGrid.style.transform = `translate3d(${-pointer.x * 26}px,${pointer.y * 18}px,0)`;
    const tu = Math.max(0, u - 0.012);
    rwTrail?.setAttribute("d", tu > C.U0 + 0.004 ? pathD(tu, C.U0) : "");
    stopEls.forEach((el, i) => {
      const seen = S["fly" + i] >= 0.999,
        now = (!seen && S["fly" + i] > 0.55) || (seen && S["page" + i] < 1);
      el.classList.toggle("seen", seen);
      el.classList.toggle("now", now && S["page" + i] < 1);
      // opacity / visibility of the stops belong to the About -> Map bridge (route reveal)
      el.disabled = C.openPage(S) >= 0;
    });

    renderPages([S.page0, S.page1, S.page2, S.page3, S.page4], (i) =>
      C.stopPoint(i),
    );
  }

  // ---- frame ----------------------------------------------------------------------------------
  const t0 = performance.now();
  let tPrev = 0;
  function frame() {
    const t = (performance.now() - t0) / 1000,
      dt = Math.min(0.1, t - tPrev);
    tPrev = t;
    frameDt = dt;
    pointer.x += (pTarget.x - pointer.x) * 0.06;
    pointer.y += (pTarget.y - pointer.y) * 0.06;

    if (mapMode === "3d") {
      const inv = 0; // the contact page is white, so the menubar keeps its dark ink
      if (nav) {
        const fg = `rgb(${mixRGB([11, 35, 71], CREAM, inv)})`;
        nav.style.color = fg;
        nav.style.setProperty("--nav-fg", fg);
        nav.style.setProperty(
          "--btn-ink",
          `rgb(${mixRGB(LIGHT, [11, 35, 71], inv)})`,
        );
        nav.style.setProperty("--nav-line", "0");
      }
      homeLink?.classList.toggle("is-active", C.openPage(S) < 0);

      try {
        f3d?.render(dt, S, pointer);
        const open = C.openPage(S);
        const pageOpenAmt =
          open >= 0 ? C.pageOpen(S["page" + open], open === 4) : 0;
        document.body.classList.toggle("f3d-page-open", pageOpenAmt > 0.05);
        if (toggleWrap)
          toggleWrap.classList.toggle("is-hidden", pageOpenAmt > 0.25);
        renderPages([S.page0, S.page1, S.page2, S.page3, S.page4], (i) =>
          f3d ? f3d.getScreenPoint(i) : C.stopPoint(i),
        );
      } catch (err) {
        console.error("3D render error:", err);
        notice(
          "3D render error: " +
            (err?.message || err) +
            " @ " +
            String(err?.stack || "")
              .split("\n")
              .slice(1, 3)
              .map((l) =>
                l.trim().replace(/^at /, "").replace(location.origin, ""),
              )
              .join(" | "),
        );
      }
      return;
    }

    document.body.classList.remove("f3d-page-open");
    A.update(S, vm, pointer);
    A.hero.update(S, vm, t, dt, intro.v, pointer);
    const open = C.openPage(S);
    if (toggleWrap)
      toggleWrap.classList.toggle(
        "is-hidden",
        open >= 0 && C.pageOpen(S["page" + open], open === 4) > 0.25,
      );
    const skillsBreakout = open === 2 && S.page2 < 0.985;
    if (canvasA) {
      canvasA.style.visibility =
        (A.ready || A.hero.ready) &&
        !skillsBreakout &&
        !(open >= 0 && C.pageOpen(S["page" + open], open === 4) >= 1)
          ? "visible"
          : "hidden";
      canvasA.style.filter = `drop-shadow(${(14 - pointer.x * 6).toFixed(1)}px ${(22 - pointer.y * 4).toFixed(1)}px 8px rgba(58,38,12,.28))`;
      canvasA.style.clipPath = "none";
      if (canvasA.style.visibility === "visible") A.render();
    }
    if (backdrop) backdrop.style.opacity = 1;
    updateDOM();
  }
  gsap.ticker.add(frame);
  frame();
  addEventListener(
    "pagehide",
    () => {
      gsap.ticker.remove(frame);
      contact3D?.dispose();
      A.renderer.dispose();
    },
    { once: true },
  );
}
