import * as THREE from "three";
import { initAboutThread, fallDistance } from "./about-thread.js";

const gsap = window.gsap;
const ScrollTrigger = window.ScrollTrigger;
gsap.registerPlugin(ScrollTrigger);

const NOISE_GLSL = `
  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 m = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += a * vnoise(p);
      p = m * p * 2.04;
      a *= 0.5;
    }
    return v;
  }
`;

function createHeroLiquidReveal(pin, subject, canvas) {
  const reduceMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;
  if (reduceMotion || !subject || !canvas) return null;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: "high-performance",
    });
  } catch {
    return null;
  }
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const gl = renderer.getContext();
  const isGL2 = renderer.capabilities.isWebGL2;
  const floatOK =
    isGL2 &&
    (gl.getExtension("EXT_color_buffer_float") ||
      gl.getExtension("EXT_color_buffer_half_float"));
  const rtType = floatOK ? THREE.HalfFloatType : THREE.UnsignedByteType;

  const RES = 256;
  const rtOpts = {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type: rtType,
    depthBuffer: false,
    stencilBuffer: false,
  };
  let rtA = new THREE.WebGLRenderTarget(RES, RES, rtOpts);
  let rtB = new THREE.WebGLRenderTarget(RES, RES, rtOpts);

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quadGeo = new THREE.PlaneGeometry(2, 2);

  // Clear both ping-pong buffers to neutral zero velocity (r=0, g=0.5, b=0.5, a=0)
  const clearMat = new THREE.ShaderMaterial({
    vertexShader: "void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: "void main(){ gl_FragColor = vec4(0.0, 0.5, 0.5, 0.0); }",
  });
  const quad = new THREE.Mesh(quadGeo, clearMat);
  scene.add(quad);
  renderer.setRenderTarget(rtA);
  renderer.render(scene, camera);
  renderer.setRenderTarget(rtB);
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);

  // Reveal photos (shown *inside* the liquid, behind the glass). Each is a 500x500 transparent PNG
  // pre-fitted to the main portrait's frame (same head position, scale and bottom edge as
  // assets/portrait/pawan-cutout.png), so the reveal lines up with the figure underneath.
  // Click the portrait to switch to the next photo. Add/remove files here.
  const REVEAL_SRCS = [
    "./assets/portrait/reveal-3.png",
    "./assets/portrait/reveal-2.png",
    "./assets/portrait/reveal-1.png",
  ];
  // IMPORTANT: textures come from *detached* Images, never the on-screen <img>: three.js sizes the GPU
  // texture from image.width/height, which for a DOM <img> is the CSS-rendered size, not the file size.
  const photoTexes = [];
  let photoIdx = 0;
  let photoReady = false;
  REVEAL_SRCS.forEach((src, i) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      const tex = new THREE.Texture(img);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = false;
      tex.needsUpdate = true;
      photoTexes[i] = tex;
      if (!photoReady && photoTexes[photoIdx]) {
        compUniforms.uPhoto.value = photoTexes[photoIdx];
        photoReady = true;
      }
    };
    img.src = src;
  });
  function nextPhoto() {
    for (let k = 1; k <= REVEAL_SRCS.length; k++) {
      const j = (photoIdx + k) % REVEAL_SRCS.length;
      if (photoTexes[j]) {
        photoIdx = j;
        compUniforms.uPhoto.value = photoTexes[j];
        return;
      }
    }
  }

  const simUniforms = {
    uPrev: { value: rtA.texture },
    uTexel: { value: new THREE.Vector2(1 / RES, 1 / RES) },
    uTime: { value: 0 },
    uDt: { value: 0.016 },
    uAspect: { value: 0.8 },
    uPointer: { value: new THREE.Vector2(0.5, 0.5) },
    uPointerVel: { value: new THREE.Vector2(0, 0) },
    uSplat: { value: 0 },
    uRippleCenter: { value: new THREE.Vector2(0.5, 0.5) },
    uRippleAge: { value: 99 },
  };

  const simMat = new THREE.ShaderMaterial({
    uniforms: simUniforms,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uPrev;
      uniform vec2 uTexel;
      uniform float uTime;
      uniform float uDt;
      uniform float uAspect;
      uniform vec2 uPointer;
      uniform vec2 uPointerVel;
      uniform float uSplat;
      uniform vec2 uRippleCenter;
      uniform float uRippleAge;
      varying vec2 vUv;
      ${NOISE_GLSL}

      void main() {
        vec4 c = texture2D(uPrev, vUv);
        vec2 prevVel = (c.gb - 0.5) * 2.0;

        // Organic curl advection so the liquid stretches & bends smoothly
        float n1 = fbm(vUv * 5.2 + vec2(uTime * 0.25, -uTime * 0.18));
        float n2 = fbm(vUv * 5.2 + vec2(-uTime * 0.22, uTime * 0.28) + 4.1);
        vec2 curl = vec2(n1 - 0.5, n2 - 0.5) * 0.045;
        vec2 advUv = clamp(vUv - (prevVel * 0.22 + curl) * uDt, 0.0, 1.0);

        vec4 cAdv = texture2D(uPrev, advUv);
        vec4 l = texture2D(uPrev, advUv - vec2(uTexel.x, 0.0));
        vec4 r = texture2D(uPrev, advUv + vec2(uTexel.x, 0.0));
        vec4 t = texture2D(uPrev, advUv + vec2(0.0, uTexel.y));
        vec4 b = texture2D(uPrev, advUv - vec2(0.0, uTexel.y));
        vec4 avg = (l + r + t + b) * 0.25;

        float density = mix(cAdv.r, avg.r, 0.42);
        vec2 vel = (mix(cAdv.gb, avg.gb, 0.35) - 0.5) * 2.0;
        float ripple = mix(cAdv.a, avg.a, 0.45);

        // Gradual dissolve back into grayscale
        density *= exp(-uDt * 0.92);
        ripple *= exp(-uDt * 1.15);
        vel *= exp(-uDt * 2.6);

        // Directional liquid cursor splat (stretches & deforms with cursor speed & angle)
        if (uSplat > 0.001) {
          vec2 d = (vUv - uPointer) * vec2(uAspect, 1.0);
          float speed = length(uPointerVel);
          vec2 dir = speed > 0.0005 ? uPointerVel / speed : vec2(1.0, 0.0);
          vec2 perp = vec2(-dir.y, dir.x);
          float along = dot(d, dir) / (1.0 + clamp(speed * 1.6, 0.0, 2.2));
          float across = dot(d, perp);
          float warp = (fbm(vUv * 10.0 + uTime * 0.9) - 0.5) * 0.055;
          float dist = length(vec2(along, across)) + warp;
          float radius = mix(0.095, 0.145, clamp(speed * 0.7, 0.0, 1.0));
          float drop = smoothstep(radius, radius * 0.14, dist) * uSplat;
          density = max(density, min(1.0, density * 0.55 + drop));
          vel += uPointerVel * drop * 0.9;
        }

        // Expanding click liquid ripple revealing a larger portion temporarily
        if (uRippleAge < 2.2) {
          vec2 d = (vUv - uRippleCenter) * vec2(uAspect, 1.0);
          float dist = length(d);
          float ang = atan(d.y, d.x);
          float organic = 0.042 * sin(ang * 5.0 + uTime * 2.6)
                        + 0.028 * cos(ang * 3.0 - uTime * 2.1)
                        + 0.045 * (fbm(vUv * 7.5 - uTime * 0.4) - 0.5);
          float waveR = uRippleAge * 0.56 + organic;
          float env = exp(-uRippleAge * 1.15);
          float ring = exp(-pow((dist - waveR) / 0.075, 2.0)) * env;
          float pool = smoothstep(waveR + 0.04, max(0.0, waveR - 0.14), dist) * env * 0.95;
          ripple = max(ripple, min(1.0, ring * 0.9 + pool));
          if (dist > 0.002) vel += (d / dist) * ring * 0.55;
        }

        vel = clamp(vel, -1.0, 1.0);
        gl_FragColor = vec4(clamp(density, 0.0, 1.0), vel * 0.5 + 0.5, clamp(ripple, 0.0, 1.0));
      }
    `,
  });

  const compUniforms = {
    uPhoto: { value: null },
    uFluid: { value: rtA.texture },
    uTexel: { value: new THREE.Vector2(1 / RES, 1 / RES) },
    uTime: { value: 0 },
  };

  const compMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: compUniforms,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uPhoto;
      uniform sampler2D uFluid;
      uniform vec2 uTexel;
      uniform float uTime;
      varying vec2 vUv;
      ${NOISE_GLSL}

      void main() {
        vec4 fC = texture2D(uFluid, vUv);
        float hC = clamp(fC.r + fC.a * 0.95, 0.0, 1.0);
        if (hC < 0.004) discard;

        // Fluid surface gradient for liquid refraction & specular highlights
        vec4 fL = texture2D(uFluid, vUv - vec2(uTexel.x * 2.0, 0.0));
        vec4 fR = texture2D(uFluid, vUv + vec2(uTexel.x * 2.0, 0.0));
        vec4 fT = texture2D(uFluid, vUv + vec2(0.0, uTexel.y * 2.0));
        vec4 fB = texture2D(uFluid, vUv - vec2(0.0, uTexel.y * 2.0));
        float hL = fL.r + fL.a * 0.95;
        float hR = fR.r + fR.a * 0.95;
        float hT = fT.r + fT.a * 0.95;
        float hB = fB.r + fB.a * 0.95;
        vec2 grad = vec2(hR - hL, hT - hB);

        float edgeWarp = (fbm(vUv * 12.0 + vec2(uTime * 0.45, -uTime * 0.35)) - 0.5) * 0.16;
        float organicH = hC + edgeWarp * smoothstep(0.02, 0.38, hC);

        float reveal = smoothstep(0.06, 0.28, organicH);
        float meniscus = smoothstep(0.025, 0.18, organicH) * (1.0 - smoothstep(0.22, 0.62, organicH));

        // Subtle liquid refraction along the fluid wave & edges
        vec2 sampleUv = clamp(vUv + grad * (0.024 + 0.014 * meniscus), 0.002, 0.998);
        vec4 photo = texture2D(uPhoto, sampleUv);
        if (photo.a < 0.02) discard;

        // 3D liquid normal & specular reflection
        vec3 nrm = normalize(vec3(-grad.x * 14.0, -grad.y * 14.0, 1.0));
        vec3 lightDir = normalize(vec3(-0.45, 0.68, 0.58));
        vec3 viewDir = vec3(0.0, 0.0, 1.0);
        vec3 halfVec = normalize(lightDir + viewDir);
        float spec = pow(max(0.0, dot(nrm, halfVec)), 28.0);
        float fresnel = pow(1.0 - max(0.0, nrm.z), 2.0);

        // Liquid-glass palette: pearl white, glossy ivory, soft silver, champagne white
        vec3 pearl     = vec3(1.000, 1.000, 1.000); // #FFFFFF
        vec3 ivory     = vec3(0.969, 0.953, 0.929); // #F7F3ED
        vec3 silver    = vec3(0.851, 0.851, 0.851); // #D9D9D9
        vec3 champagne = vec3(0.933, 0.910, 0.875); // #EEE8DF

        float shade = clamp(0.5 + 0.5 * fbm(vUv * 7.0 - uTime * 0.25 + grad * 2.0), 0.0, 1.0);
        vec3 glassTint = mix(silver, champagne, smoothstep(0.12, 0.52, shade));
        glassTint = mix(glassTint, ivory, smoothstep(0.48, 0.82, shade));
        glassTint = mix(glassTint, pearl, smoothstep(0.80, 1.00, shade) * 0.65);

        // Inside the liquid: the colour photograph. Around the rim: frosted glass that lets the photo through.
        float body = smoothstep(0.10, 0.36, organicH);
        vec3 col = mix(glassTint, photo.rgb, body);
        col = mix(col, glassTint * 0.62 + photo.rgb * 0.38, meniscus * 0.55);

        // Soft silver depth on the inner edge, then subtle transparent glass highlights
        col = mix(col, silver, meniscus * 0.16 * (1.0 - spec));
        col += pearl * (spec * 0.55 + fresnel * meniscus * 0.30);

        // Rim stays translucent so the greyscale portrait shows through the glass
        float alpha = clamp(reveal * mix(0.58, 1.0, body) + spec * 0.22, 0.0, 1.0) * photo.a;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const ptr = {
    uvX: 0.5,
    uvY: 0.5,
    prevUvX: 0.5,
    prevUvY: 0.5,
    hasPrev: false,
    vx: 0,
    vy: 0,
    splat: 0,
  };
  let rippleAge = 99;
  const rippleCenter = new THREE.Vector2(0.5, 0.5);
  let active = true;

  function syncSize() {
    const saved = subject.style.transform;
    subject.style.transform = "none";
    const r = subject.getBoundingClientRect();
    subject.style.transform = saved;
    if (r.width > 4 && r.height > 4) {
      canvas.style.width = `${r.width}px`;
      canvas.style.height = `${r.height}px`;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(r.width, r.height, false);
      simUniforms.uAspect.value = r.width / r.height;
    }
  }

  subject.addEventListener("load", syncSize);
  syncSize();

  function toPortraitUV(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    return {
      u: (clientX - r.left) / r.width,
      v: 1 - (clientY - r.top) / r.height,
    };
  }

  pin.addEventListener(
    "pointermove",
    (e) => {
      if (!active) return;
      const uv = toPortraitUV(e.clientX, e.clientY);
      if (!uv) return;
      if (uv.u >= -0.18 && uv.u <= 1.18 && uv.v >= -0.18 && uv.v <= 1.18) {
        if (!ptr.hasPrev) {
          ptr.prevUvX = uv.u;
          ptr.prevUvY = uv.v;
          ptr.hasPrev = true;
        }
        const dx = uv.u - ptr.prevUvX;
        const dy = uv.v - ptr.prevUvY;
        ptr.prevUvX = uv.u;
        ptr.prevUvY = uv.v;
        ptr.uvX = uv.u;
        ptr.uvY = uv.v;
        ptr.vx = Math.max(-2.5, Math.min(2.5, ptr.vx * 0.4 + dx * 28));
        ptr.vy = Math.max(-2.5, Math.min(2.5, ptr.vy * 0.4 + dy * 28));
        const spd = Math.hypot(dx, dy);
        if (spd > 0.0008) ptr.splat = Math.min(1, ptr.splat + spd * 14);
      } else {
        ptr.hasPrev = false;
      }
    },
    { passive: true },
  );

  pin.addEventListener("pointerdown", (e) => {
    if (!active || e.target.closest("a, button")) return;
    const uv = toPortraitUV(e.clientX, e.clientY);
    if (!uv) return;
    if (uv.u >= -0.15 && uv.u <= 1.15 && uv.v >= -0.15 && uv.v <= 1.15) {
      rippleCenter.set(
        Math.max(0.05, Math.min(0.95, uv.u)),
        Math.max(0.05, Math.min(0.95, uv.v)),
      );
      rippleAge = 0;
      nextPhoto();
    }
  });

  function step(dt, t) {
    if (!active) return;
    rippleAge = Math.min(99, rippleAge + dt);
    simUniforms.uTime.value = t;
    simUniforms.uDt.value = dt;
    simUniforms.uPointer.value.set(ptr.uvX, ptr.uvY);
    simUniforms.uPointerVel.value.set(ptr.vx, ptr.vy);
    simUniforms.uSplat.value = ptr.splat;
    simUniforms.uRippleCenter.value.copy(rippleCenter);
    simUniforms.uRippleAge.value = rippleAge;

    ptr.splat *= Math.exp(-dt * 12);
    ptr.vx *= Math.exp(-dt * 8);
    ptr.vy *= Math.exp(-dt * 8);

    // Pass 1: Fluid simulation ping-pong
    simUniforms.uPrev.value = rtA.texture;
    quad.material = simMat;
    renderer.setRenderTarget(rtB);
    renderer.render(scene, camera);

    const tmp = rtA;
    rtA = rtB;
    rtB = tmp;

    // Pass 2: Composite revealed colour photograph seen through pearl / ivory / silver / champagne liquid glass
    if (!photoReady) return;
    compUniforms.uTime.value = t;
    compUniforms.uFluid.value = rtA.texture;
    quad.material = compMat;
    renderer.setRenderTarget(null);
    renderer.render(scene, camera);
  }

  return {
    step,
    syncSize,
    setActive(on) {
      active = on;
    },
  };
}

export function initAboutHero(root = document) {
  const journey = root.querySelector(".ed-journey");
  if (!journey) return;

  const pin = journey.querySelector(".ed-pin");
  const hero = journey.querySelector(".ed-hero");
  const heroDetails = journey.querySelectorAll(
    ".ed-nav, .ed-hero-title, .ed-hero-cta",
  );
  const heroArrow = journey.querySelector(".ed-hero-arrow"); // fades out with the rest of page 1
  const heroRings = journey.querySelectorAll(".ed-ring");
  const heroSemi = journey.querySelector(".ed-hero-semi");
  const ringsBox = journey.querySelector(".ed-hero-rings");
  if (heroSemi && ringsBox) {
    // the red circle lives above both pages, so it can travel into the About card and settle as its semicircle
    pin.appendChild(heroSemi);
    const layoutSemi = () => {
      const w = ringsBox.offsetWidth;
      Object.assign(heroSemi.style, {
        inset: "auto",
        left: ringsBox.offsetLeft + w * 0.28 + "px",
        top: ringsBox.offsetTop + w * 0.28 + "px",
        width: w * 0.44 + "px",
        height: w * 0.44 + "px",
        zIndex: "12",
        pointerEvents: "none",
      });
    };
    layoutSemi();
    window.addEventListener("resize", layoutSemi);
  }
  const subjectLayer = journey.querySelector(".ed-subject-layer");
  const subject = journey.querySelector(".ed-subject");

  // Overlay WebGL liquid-reveal canvas aligned with the original portrait
  let liquidCanvas = subjectLayer?.querySelector(".ed-subject-liquid");
  if (subjectLayer && subject && !liquidCanvas) {
    liquidCanvas = document.createElement("canvas");
    liquidCanvas.className = "ed-subject-liquid";
    liquidCanvas.setAttribute("aria-hidden", "true");
    subjectLayer.appendChild(liquidCanvas);
  }
  const liquidReveal = createHeroLiquidReveal(pin, subject, liquidCanvas);

  const about = journey.querySelector(".ed-about");
  const slot = journey.querySelector(".ed-about-slot");

  let slotRig = slot.querySelector(".ed-slot-rig");
  if (!slotRig) {
    slotRig = document.createElement("div");
    slotRig.className = "ed-slot-rig";
    while (slot.firstChild) slotRig.appendChild(slot.firstChild);
    slot.appendChild(slotRig);
  }
  const slotShadow = slotRig.querySelector(".ed-slot-shadow");

  const chars = [];
  journey.querySelectorAll(".ed-am-word").forEach((word) => {
    const txt = word.textContent;
    word.textContent = "";
    [...txt].forEach((c, idx) => {
      const s = document.createElement("span");
      s.className = "am-ch";
      s.textContent = c;
      s.dataset.idx = String(idx);
      word.appendChild(s);
      chars.push(s);
    });
  });

  gsap.to(".ed-ring.r1", {
    rotation: 360,
    duration: 48,
    repeat: -1,
    ease: "none",
  });
  gsap.to(".ed-ring.r2", {
    rotation: -360,
    duration: 36,
    repeat: -1,
    ease: "none",
  });

  journey.querySelectorAll('a[href="#about"]').forEach((link) => {
    link.addEventListener("click", (e) => {
      e.preventDefault();
      const target = journey.offsetTop + fallDistance(journey) * 0.96;
      window.scrollTo({ top: target, behavior: "smooth" });
    });
  });

  function getLandingPose() {
    const pinRect = pin.getBoundingClientRect();
    const aboutRect = about.getBoundingClientRect();
    const slotRect = slot.getBoundingClientRect();

    const saved = subject.style.transform;
    subject.style.transform = "none";
    const subRect = subject.getBoundingClientRect();
    subject.style.transform = saved;

    const aboutShiftY = aboutRect.top - pinRect.top;
    const restSlotBottom = slotRect.bottom - aboutShiftY;
    const padBottom = slotRect.height * 0.04;

    const targetScale = Math.min(
      0.88,
      (slotRect.height * 0.84) / (subRect.height || 1),
    );
    const dx =
      slotRect.left +
      slotRect.width * 0.5 -
      (subRect.left + subRect.width * 0.5);
    const dy = restSlotBottom - padBottom - subRect.bottom;

    return { dx, dy, targetScale };
  }

  gsap.set(hero, { yPercent: 0 });
  // About starts hidden so the hero shows first; the scroll timeline below fades it in
  gsap.set(about, { autoAlpha: 0 });
  // the beige page background is its own layer, so it can blend in from the hero's ivory without fading the content
  const aboutBg = document.createElement("div");
  aboutBg.className = "ed-about-bg";
  aboutBg.setAttribute("aria-hidden", "true");
  pin.insertBefore(aboutBg, about);
  if (slotShadow) gsap.set(slotShadow, { autoAlpha: 0, scale: 0.35 });

  const portraitSettledAt = 0.74;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const aboutText = about.querySelectorAll(
    ".ed-am-word, .ed-about-copy h3, .ed-about-copy p, .ed-about-sig, .ed-about-top, .ed-about-tag",
  );
  gsap.set(aboutText, { autoAlpha: 0 });
  const fall = { t: 0 };
  let cachedLand = getLandingPose();

  function setSubjectTransform(tf) {
    subject.style.transform = tf;
    if (liquidCanvas) liquidCanvas.style.transform = tf;
  }

  function applySubjectAndImpact(p) {
    const { dx, dy, targetScale } = cachedLand;

    if (p <= 0) {
      setSubjectTransform(
        "translate3d(0px, 0px, 0px) scale(1) rotateX(0deg) rotateY(0deg) rotateZ(0deg)",
      );
      slotRig.style.transform = "translate3d(0px, 0px, 0px) rotate(0deg)";
      return;
    }

    // no fall: the figure glides straight into the next frame, resizing to fit it as it goes
    const u = p;
    const e = u * u * (3 - 2 * u);
    setSubjectTransform(
      `translate3d(${(dx * e).toFixed(2)}px, ${(dy * e).toFixed(2)}px, 0px) ` +
        `scale(${(1 + (targetScale - 1) * e).toFixed(4)}) rotateX(0deg) rotateY(0deg) rotateZ(0deg)`,
    );
    slotRig.style.transform = "translate3d(0px, 0px, 0px) rotate(0deg)";
  }

  const amStage = journey.querySelector(".ed-am-stage");
  // (firstWord below is also where the travelling arrow comes to rest)
  const topThread = journey.querySelector("#edThreadTop");
  const botThread = journey.querySelector("#edThreadBot");
  gsap.set([topThread, botThread], { autoAlpha: 0 });
  const firstWord = journey.querySelector(".ed-am-word.w1");
  const secondWord = journey.querySelector(".ed-am-word.w2");

  const phys = {
    tx: 0,
    ty: 0,
    rot: 0,
    vx: 0,
    vy: 0,
    vrot: 0,
    bend: 0,
    vbend: 0,
    hover: false,
    prevX: 0,
    prevY: 0,
  };

  let threadZoom = false; // while the camera is zoomed, screen measurements are scaled: leave the threads alone

  function updateThreads() {
    if (threadZoom) return;
    const abRect = about.getBoundingClientRect();
    const w1 = firstWord.getBoundingClientRect();
    const w2 = secondWord.getBoundingClientRect();
    if (!abRect.width || !w1.width) return;

    const anchorX1 = w1.left - abRect.left + w1.width * 0.67;
    const ax1 = anchorX1 + phys.tx * 0.5;
    const ay1 = w1.top - abRect.top + w1.height * 0.24 + phys.ty * 0.5;
    const ctrlX1 = (anchorX1 + ax1) * 0.5 + phys.bend;
    topThread.setAttribute(
      "d",
      `M ${anchorX1.toFixed(1)} 0 Q ${ctrlX1.toFixed(1)} ${(ay1 * 0.5).toFixed(1)} ${ax1.toFixed(1)} ${ay1.toFixed(1)}`,
    );

    const ax2 = w2.left - abRect.left + w2.width * 0.34 + phys.tx * 0.8;
    const ay2Start = w2.bottom - abRect.top - 4 + phys.ty * 0.7;
    const ay2End = ay2Start + 46;
    const ctrlX2 = ax2 + phys.bend * 1.3;
    botThread.setAttribute(
      "d",
      `M ${ax2.toFixed(1)} ${ay2Start.toFixed(1)} Q ${ctrlX2.toFixed(1)} ${((ay2Start + ay2End) * 0.5).toFixed(1)} ${(ax2 + phys.tx * 0.35).toFixed(1)} ${ay2End.toFixed(1)}`,
    );
  }

  const tl = gsap.timeline({
    onUpdate: () => about.classList.toggle("is-live", tl.time() >= portraitSettledAt),
    scrollTrigger: {
      trigger: journey,
      start: "top top",
      end: () => "+=" + fallDistance(journey),
      scrub: matchMedia("(max-width: 820px) and (pointer: coarse)").matches
        ? 0.3
        : 1.05,
      invalidateOnRefresh: true,
      onRefresh: () => {
        cachedLand = getLandingPose();
        liquidReveal?.syncSize();
        applySubjectAndImpact(fall.t);
        updateThreads();
      },
      onUpdate: (self) => {
        if (self.progress > 0.14) updateThreads();
      },
      onLeave: () => liquidReveal?.setActive(false),
      onEnterBack: () => liquidReveal?.setActive(true),
      onEnter: () => liquidReveal?.setActive(true),
    },
  });

  tl.to(
    heroDetails,
    { y: -36, autoAlpha: 0, stagger: 0.03, duration: 0.2, ease: "power2.in" },
    0,
  )
    // the circles slowly turn and dissolve into the next page
    .to(
      ".ed-hero-rings",
      { rotation: 220, scale: 0.72, duration: 0.68, ease: "sine.inOut" },
      0.04,
    )
    .to(
      [...heroRings, heroSemi],
      { autoAlpha: 0, stagger: 0.03, duration: 0.46, ease: "sine.inOut" },
      0.18,
    )
    .to(about, { autoAlpha: 1, duration: 0.48, ease: "sine.inOut" }, 0.18)
    .to(
      fall,
      {
        t: 1,
        duration: portraitSettledAt - 0.18,
        ease: "none",
        onUpdate: () => applySubjectAndImpact(fall.t),
      },
      0.18,
    )
    .to(
      aboutText,
      {
        autoAlpha: 1,
        stagger: reducedMotion ? 0 : 0.02,
        duration: reducedMotion ? 0 : 0.12,
        ease: "sine.out",
      },
      portraitSettledAt,
    );

  tl.to(
    [topThread, botThread],
    { autoAlpha: 1, duration: reducedMotion ? 0 : 0.12 },
    portraitSettledAt,
  );

  if (heroArrow) {
    // the first page's arrow travels across and settles above "about", pointing down at it
    const rest = () => {
      const cs = getComputedStyle(heroArrow);
      const w = parseFloat(cs.width),
        h = parseFloat(cs.height) || w;
      const a = about.getBoundingClientRect(),
        word = firstWord.getBoundingClientRect();
      return {
        x: word.left - a.left + word.width * 0.25 - (parseFloat(cs.left) + w / 2),
        y: Math.max(48 + h * 0.3, word.top - a.top - h * 0.35) - (parseFloat(cs.top) + h / 2),
      };
    };
    tl.to(
      heroArrow,
      {
        x: () => rest().x,
        y: () => rest().y,
        rotation: 180,
        scale: 0.6,
        duration: 0.62,
        ease: "sine.inOut",
      },
      0.1,
    );
  }

  if (slotShadow) {
    tl.to(
      slotShadow,
      { autoAlpha: 1, scale: 1, duration: 0.14, ease: "power2.out" },
      0.62,
    );
  }

  about.addEventListener(
    "pointermove",
    (e) => {
      if (!about.classList.contains("is-live")) return;
      const r = amStage.getBoundingClientRect();
      const dx = e.clientX - (phys.prevX || e.clientX);
      const dy = e.clientY - (phys.prevY || e.clientY);
      phys.prevX = e.clientX;
      phys.prevY = e.clientY;

      const nearBlock =
        e.clientX >= r.left - 45 &&
        e.clientX <= r.right + 45 &&
        e.clientY >= 0 &&
        e.clientY <= r.bottom + 70;

      if (nearBlock) {
        const relX = ((e.clientX - r.left) / (r.width || 1)) * 2 - 1;
        phys.vx += Math.max(-30, Math.min(30, dx * 1.45));
        phys.vy += Math.max(-24, Math.min(24, dy * 1.15));
        phys.vrot += Math.max(-16, Math.min(16, dx * 0.44 + relX * 1.6));
        phys.vbend += Math.max(-42, Math.min(42, dx * 2.3));
        phys.hover = true;
      } else {
        phys.hover = false;
      }
    },
    { passive: true },
  );

  amStage.addEventListener("pointerenter", () => {
    phys.vy -= 190;
    phys.vrot += (Math.random() > 0.5 ? 1 : -1) * 20;
  });

  about.addEventListener("pointerleave", () => {
    phys.hover = false;
  });

  const tStart = performance.now();
  gsap.ticker.add((_, delta) => {
    const dt = Math.min(0.04, delta / 1000);
    const k = 115,
      damp = 7.2;

    phys.vx += (-k * phys.tx - damp * phys.vx) * dt;
    phys.vy += (-k * phys.ty - damp * phys.vy) * dt;
    phys.vrot += (-k * 0.85 * phys.rot - damp * 0.85 * phys.vrot) * dt;
    phys.vbend += (-k * 1.15 * phys.bend - damp * 0.9 * phys.vbend) * dt;

    phys.tx += phys.vx * dt;
    phys.ty += phys.vy * dt;
    phys.rot += phys.vrot * dt;
    phys.bend += phys.vbend * dt;

    amStage.style.transform = `translate3d(${phys.tx.toFixed(2)}px, ${phys.ty.toFixed(2)}px, 0) rotate(${phys.rot.toFixed(2)}deg)`;

    chars.forEach((ch, i) => {
      const wave = phys.hover
        ? Math.sin(performance.now() * 0.0085 + i * 0.75) * 6
        : 0;
      const ly = phys.ty * (0.18 + (i % 3) * 0.07) + wave;
      const lr = phys.rot * (0.4 + (i % 2) * 0.25);
      ch.style.transform = `translate3d(0, ${ly.toFixed(2)}px, 0) rotate(${lr.toFixed(2)}deg)`;
    });

    if (about.classList.contains("is-live")) updateThreads();
    liquidReveal?.step(dt, (performance.now() - tStart) / 1000);
  });

  updateThreads();

  initAboutThread({
    journey,
    pin,
    about,
    subjectLayer,
    onZoom: (on) => {
      threadZoom = on;
      if (on) {
        phys.tx = phys.ty = phys.rot = phys.bend = 0;
        phys.vx = phys.vy = phys.vrot = phys.vbend = 0;
      }
    },
  });

  window.addEventListener("resize", () => {
    cachedLand = getLandingPose();
    liquidReveal?.syncSize();
    ScrollTrigger.refresh();
    updateThreads();
  });
}
