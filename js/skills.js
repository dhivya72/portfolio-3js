// Skills chapter. Pure function of the page progress p (0..1), so it scrubs both ways.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import * as C from "./choreo.js";

export const SKILLS = [
  {
    title: "Systems & Data",
    sub: "SAP, Concur & clear MIS reporting.",
    kind: "cube",
    skills: ["SAP", "SAP Concur", "Data Analysis", "MIS Reporting"],
    tools: ["SAP", "SAP Concur", "Excel"],
  },
  {
    title: "Finance Operations",
    sub: "Invoices, reconciliations & clean workflows.",
    kind: "rings",
    skills: [
      "Invoice Processing",
      "Reconciliation",
      "Workflow Optimization",
      "Process Improvement",
    ],
  },
  {
    title: "Business Delivery",
    sub: "Requirements, UAT & cross-team delivery.",
    kind: "nodes",
    skills: [
      "Requirement Gathering",
      "Business Analysis",
      "UAT",
      "Functional Testing",
      "Troubleshooting",
      "Client Coordination",
      "Cross-functional Collaboration",
    ],
  },
  {
    title: "Travel & Expense",
    sub: "Bookings, claims, audits & compliance.",
    kind: "plane",
    skills: [
      "Travel Booking",
      "Travel Operations",
      "T&E Management",
      "Expense Claims",
      "Expense Auditing",
      "Policy Compliance",
    ],
  },
].map((d) => ({ tools: [], ...d }));

const N = SKILLS.length,
  TAU = Math.PI * 2,
  STEP = TAU / N,
  PERSP = 1500;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)),
  sm = (t) => {
    t = clamp(t);
    return t * t * (3 - 2 * t);
  };
const lerp = (a, b, t) => a + (b - a) * t,
  seg = (a, b, x) => clamp((x - a) / (b - a));
const inOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const land = (t) =>
  t < 0.78
    ? (t / 0.78) ** 2
    : 1 - 0.035 * Math.sin(((t - 0.78) / 0.22) * Math.PI);
const esc = (s) => s.replace(/&/g, "&amp;"),
  pad2 = (n) => String(n).padStart(2, "0");

const ICONS = {
  cube: `<svg viewBox="0 0 64 64" aria-hidden="true">
    <path fill="#efab00" d="M47 17a23 23 0 1 0 0 30l-8-8a12 12 0 1 1 0-14z"/>
    <circle fill="#efab00" cx="51" cy="32" r="6"/>
  </svg>`,
  rings:
    '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><ellipse cx="32" cy="20" rx="18" ry="6"/><path d="M14 20v10c0 3.3 8.1 6 18 6s18-2.7 18-6V20"/><path d="M14 32v10c0 3.3 8.1 6 18 6s18-2.7 18-6V32"/></svg>',
  nodes:
    '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="32" cy="14" r="5"/><circle cx="14" cy="46" r="5"/><circle cx="50" cy="46" r="5"/><line x1="29.5" y1="18.3" x2="16.5" y2="41.7"/><line x1="34.5" y1="18.3" x2="47.5" y2="41.7"/><line x1="19" y1="46" x2="45" y2="46"/></svg>',
  plane:
    '<svg viewBox="0 0 64 64" fill="currentColor" aria-hidden="true"><path d="M32 6c2 0 3.4 2.2 3.4 5.5v13.2L56 36.2v4.6L35.4 34v13.2l6.2 4.6V55l-9.6-2.5L22.4 55v-3.2l6.2-4.6V34L8 40.8v-4.6l20.6-11.5V11.5C28.6 8.2 30 6 32 6z"/></svg>',
};

const RIBBON_SVGS = [
  `<svg class="sk-ribbons" viewBox="0 0 300 270" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <linearGradient id="rb0-warm"><stop stop-color="#ff9000"/><stop offset="1" stop-color="#ff583a"/></linearGradient>
      <linearGradient id="rb0-sky"><stop stop-color="#1682f7"/><stop offset="1" stop-color="#1ed0ed"/></linearGradient>
      <linearGradient id="rb0-blue"><stop stop-color="#243ba6"/><stop offset="1" stop-color="#246bf2"/></linearGradient>
      <linearGradient id="rb0-bottom"><stop stop-color="#ff465c"/><stop offset="1" stop-color="#ffa022"/></linearGradient>
    </defs>
    <path fill="url(#rb0-warm)" d="M13 29 C60 5 122 19 138 68 C143 82 128 88 121 76 C100 42 59 35 25 50 C6 61 -4 37 13 29Z"/>
    <path d="M24 35 C66 17 112 34 127 71" fill="none" stroke="#ffd17d" stroke-width="4" stroke-linecap="round"/>
    <path fill="url(#rb0-sky)" d="M187 91 C208 48 265 66 301 31 L308 63 C278 88 234 70 201 98 C191 106 183 101 187 91Z"/>
    <path fill="url(#rb0-blue)" d="M-4 176 C55 149 78 199 116 182 C127 177 122 190 111 195 C78 210 49 181 -4 214Z"/>
    <path fill="#60dafa" d="M-4 208 C48 173 83 210 121 185 C107 219 44 182 -4 220Z"/>
    <path fill="#a44af4" d="M187 196 C219 166 270 181 306 142 L309 161 C277 192 238 181 201 205 C190 212 181 206 187 196Z"/>
    <path fill="url(#rb0-bottom)" d="M116 205 C167 225 224 229 305 179 L308 204 C230 247 156 249 113 220 C100 211 106 202 116 205Z"/>
  </svg>`,
  `<svg class="sk-ribbons" viewBox="0 0 300 280" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="rb1a" x1="0" y1="1" x2="1" y2="0"><stop offset="0%" stop-color="#ff5100"/><stop offset="50%" stop-color="#ff8a00"/><stop offset="100%" stop-color="#ffd000"/></linearGradient>
      <linearGradient id="rb1b" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ff2e7a"/><stop offset="100%" stop-color="#7c1cff"/></linearGradient>
    </defs>
    <path d="M-30 105 C 50 185, 130 20, 215 105 C 275 165, 295 105, 330 70" fill="none" stroke="url(#rb1a)" stroke-width="34" stroke-linecap="round" opacity=".94"/>
    <path d="M-10 92 C 62 162, 132 10, 210 92" fill="none" stroke="#ffe19c" stroke-width="6" stroke-linecap="round" opacity=".7"/>
    <path d="M60 275 C 90 175, 195 195, 240 120 C 270 70, 230 15, 175 15" fill="none" stroke="url(#rb1b)" stroke-width="26" stroke-linecap="round" opacity=".9"/>
    <path d="M-20 225 C 35 200, 65 235, 110 212" fill="none" stroke="#1847c7" stroke-width="20" stroke-linecap="round" opacity=".85"/>
  </svg>`,
  `<svg class="sk-ribbons" viewBox="0 0 300 280" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="rb2a" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1938b8"/><stop offset="55%" stop-color="#2ca3ff"/><stop offset="100%" stop-color="#87e8ff"/></linearGradient>
      <linearGradient id="rb2b" x1="1" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ff2a7e"/><stop offset="60%" stop-color="#9e3bff"/><stop offset="100%" stop-color="#4e19b8"/></linearGradient>
    </defs>
    <path d="M260 -15 C 200 70, 280 140, 185 185 C 105 225, 45 165, -25 235" fill="none" stroke="url(#rb2a)" stroke-width="34" stroke-linecap="round" opacity=".95"/>
    <path d="M250 -4 C 194 74, 266 138, 178 180" fill="none" stroke="#c2f4ff" stroke-width="6" stroke-linecap="round" opacity=".75"/>
    <path d="M-20 75 C 65 40, 110 155, 195 110 C 250 82, 278 135, 325 148" fill="none" stroke="url(#rb2b)" stroke-width="26" stroke-linecap="round" opacity=".9"/>
    <path d="M90 250 C 135 215, 185 260, 245 225" fill="none" stroke="#ff7a18" stroke-width="18" stroke-linecap="round" opacity=".9"/>
  </svg>`,
  `<svg class="sk-ribbons" viewBox="0 0 300 280" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="rb3a" x1="0" y1="1" x2="1" y2="0"><stop offset="0%" stop-color="#ff6200"/><stop offset="55%" stop-color="#ff2d78"/><stop offset="100%" stop-color="#ffb238"/></linearGradient>
      <linearGradient id="rb3b" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0f2f96"/><stop offset="55%" stop-color="#2ea8ff"/><stop offset="100%" stop-color="#9eeeff"/></linearGradient>
    </defs>
    <path d="M-25 190 C 55 110, 145 235, 225 145 C 270 95, 290 45, 325 20" fill="none" stroke="url(#rb3b)" stroke-width="32" stroke-linecap="round" opacity=".92"/>
    <path d="M-15 60 C 55 20, 105 90, 175 55 C 235 25, 275 75, 320 65" fill="none" stroke="url(#rb3a)" stroke-width="24" stroke-linecap="round" opacity=".9"/>
    <path d="M55 245 C 125 200, 200 245, 295 185" fill="none" stroke="#ff8224" stroke-width="22" stroke-linecap="round" opacity=".9"/>
    <path d="M72 242 C 135 204, 202 240, 284 190" fill="none" stroke="#ffe09e" stroke-width="5" stroke-linecap="round" opacity=".8"/>
  </svg>`,
];

const TYPE_LINES = ["The expertise behind the execution."];
const META = [
  "SAP / SAP Concur / Excel",
  "Finance / Operations",
  "Delivery / Collaboration",
  "Travel / Expense",
];
const DESC = [
  "Working in SAP and SAP Concur, turning finance data into clear analysis and MIS reporting.",
  "Keeping invoices, reconciliations and workflows moving, and improving the process behind them.",
  "Bridging business and delivery: requirement gathering, analysis, UAT and functional testing, with clients and cross-functional teams.",
  "Managing travel booking and operations, expense claims and audits, with policy compliance built in.",
];
const FULL_TEXT = TYPE_LINES.join("\n");
const TYPING_HTML =
  '<div class="sk-words" aria-hidden="true"><small>Skills &amp; Tools</small><span class="sk-typed"></span><i class="sk-caret"></i></div>';
const BG_WORDS =
  '<div class="sk-words" aria-hidden="true">Skills. Systems. Process.</div>';

const _X = new THREE.Vector3(1, 0, 0),
  _Y = new THREE.Vector3(0, 1, 0),
  _Z = new THREE.Vector3(0, 0, 1);
const _eBase = new THREE.Euler(Math.PI / 2, 0, -Math.PI / 2, "ZYX");
const _qBase = new THREE.Quaternion().setFromEuler(_eBase);
const _q1 = new THREE.Quaternion(),
  _q2 = new THREE.Quaternion(),
  _q3 = new THREE.Quaternion();
const START_HD = 0.85,
  START_TILT = 0.16;

function catmull3(pts, u) {
  const n = pts.length - 1,
    s = clamp(u) * n,
    i = Math.min(n - 1, Math.floor(s)),
    t = s - i;
  const p0 = pts[Math.max(0, i - 1)],
    p1 = pts[i],
    p2 = pts[i + 1],
    p3 = pts[Math.min(n, i + 2)];
  const t2 = t * t,
    t3 = t2 * t;
  return [0, 1, 2].map(
    (k) =>
      0.5 *
      (2 * p1[k] +
        (-p0[k] + p2[k]) * t +
        (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 +
        (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3),
  );
}

function buildCardProp(kind) {
  const g = new THREE.Group();
  const alu = new THREE.MeshStandardMaterial({
    color: 0xeaf0f6,
    metalness: 0.88,
    roughness: 0.16,
  });
  const dark = new THREE.MeshStandardMaterial({
    color: 0x181c28,
    metalness: 0.55,
    roughness: 0.28,
  });
  const gold = new THREE.MeshStandardMaterial({
    color: 0xeba944,
    metalness: 0.88,
    roughness: 0.18,
  });
  const terra = new THREE.MeshStandardMaterial({
    color: 0xc94d27,
    metalness: 0.45,
    roughness: 0.28,
  });
  const cobalt = new THREE.MeshStandardMaterial({
    color: 0x1d56ff,
    metalness: 0.65,
    roughness: 0.22,
  });
  const cyan = new THREE.MeshStandardMaterial({
    color: 0x25c9ff,
    metalness: 0.55,
    roughness: 0.22,
  });
  const coral = new THREE.MeshStandardMaterial({
    color: 0xff5a1f,
    metalness: 0.45,
    roughness: 0.24,
  });

  if (kind === "cube") {
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.4, 0.055, 48),
      dark,
    );
    base.position.y = -0.22;
    const trim = new THREE.Mesh(
      new THREE.TorusGeometry(0.37, 0.015, 16, 48),
      gold,
    );
    trim.rotation.x = Math.PI / 2;
    trim.position.y = -0.195;
    g.add(base, trim);

    const bars = [
      [-0.17, 0.18, 0.08, cobalt],
      [-0.06, 0.3, 0.08, cyan],
      [0.05, 0.4, 0.08, coral],
      [0.16, 0.25, 0.08, gold],
    ];
    bars.forEach(([bx, bh, bz, mat], idx) => {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.082, bh, 0.082), mat);
      col.position.set(bx, -0.19 + bh / 2, bz * (idx % 2 ? -0.6 : 0.6));
      const cap = new THREE.Mesh(
        new THREE.BoxGeometry(0.088, 0.018, 0.088),
        alu,
      );
      cap.position.set(col.position.x, -0.19 + bh + 0.008, col.position.z);
      g.add(col, cap);
    });

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.018, 16, 64),
      alu,
    );
    ring.rotation.set(1.05, 0.45, 0.2);
    ring.position.y = 0.02;
    const sat = new THREE.Mesh(new THREE.SphereGeometry(0.052, 24, 24), coral);
    sat.position.set(0.34, 0.18, 0.14);
    g.add(ring, sat);
    g.rotation.set(0.38, -0.58, 0.06);
  } else if (kind === "rings") {
    const mats = [gold, terra, alu, gold];
    mats.forEach((m, k) => {
      const coin = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.28, 0.068, 40),
        m,
      );
      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(0.275, 0.018, 12, 40),
        m,
      );
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.032;
      coin.add(body, rim);
      coin.position.set(k % 2 ? 0.035 : -0.03, -0.15 + k * 0.095, k * 0.02);
      coin.rotation.z = (k - 1.5) * 0.04;
      g.add(coin);
    });
    g.rotation.set(0.48, 0.35, -0.14);
  } else {
    const knot = new THREE.Mesh(
      new THREE.TorusKnotGeometry(0.2, 0.062, 96, 18),
      alu,
    );
    const gyro = new THREE.Mesh(
      new THREE.TorusGeometry(0.38, 0.02, 16, 64),
      coral,
    );
    gyro.rotation.set(0.95, 0.38, -0.2);
    const gyro2 = new THREE.Mesh(
      new THREE.TorusGeometry(0.34, 0.014, 14, 64),
      cobalt,
    );
    gyro2.rotation.set(-0.65, 0.55, 0.4);
    g.add(knot, gyro, gyro2);

    const nodes = [
      [0.34, 0.14, 0.12, gold],
      [-0.32, -0.16, 0.16, cobalt],
      [0.06, -0.34, -0.14, coral],
    ];
    nodes.forEach(([nx, ny, nz, m]) => {
      const sp = new THREE.Mesh(new THREE.SphereGeometry(0.062, 24, 24), m);
      sp.position.set(nx, ny, nz);
      g.add(sp);
    });
    g.rotation.set(0.32, -0.45, 0.14);
  }
  return g;
}

const LIQUID_NOISE_GLSL = `
  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }
  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }
  float fbm(vec2 p) {
    float v = 0.0, a = 0.5;
    mat2 m = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += a * vnoise(p);
      p = m * p * 2.03;
      a *= 0.5;
    }
    return v;
  }
`;

// GPU fluid simulation for the emerald-to-turquoise Skills liquid background & card-reactive ripples
function createSkillsLiquid(canvas) {
  const reduceMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;
  if (reduceMotion || !canvas) return null;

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
  const quad = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      vertexShader: "void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: "void main(){ gl_FragColor = vec4(0.0, 0.5, 0.5, 0.0); }",
    }),
  );
  scene.add(quad);
  renderer.setRenderTarget(rtA);
  renderer.render(scene, camera);
  renderer.setRenderTarget(rtB);
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);

  const simU = {
    uPrev: { value: rtA.texture },
    uTexel: { value: new THREE.Vector2(1 / RES, 1 / RES) },
    uTime: { value: 0 },
    uDt: { value: 0.016 },
    uAspect: { value: 1.6 },
    uPointer: { value: new THREE.Vector2(0.5, 0.5) },
    uPointerVel: { value: new THREE.Vector2(0, 0) },
    uAccel: { value: 0 },
    uSplat: { value: 0 },
    uSpinVel: { value: 0 },
    uHoverPos: { value: new THREE.Vector2(0.5, 0.5) },
    uHoverActive: { value: 0 },
    uSplashPos: { value: new THREE.Vector2(0.5, 0.5) },
    uSplashAge: { value: 99 },
  };

  const simMat = new THREE.ShaderMaterial({
    uniforms: simU,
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
      uniform float uTime, uDt, uAspect;
      uniform vec2 uPointer, uPointerVel;
      uniform float uAccel, uSplat, uSpinVel;
      uniform vec2 uHoverPos;
      uniform float uHoverActive;
      uniform vec2 uSplashPos;
      uniform float uSplashAge;
      varying vec2 vUv;
      ${LIQUID_NOISE_GLSL}

      void main() {
        vec4 c = texture2D(uPrev, vUv);
        vec2 prevVel = (c.gb - 0.5) * 2.0;

        float n1 = fbm(vUv * 4.5 + vec2(uTime * 0.16, -uTime * 0.14));
        float n2 = fbm(vUv * 4.5 + vec2(-uTime * 0.15, uTime * 0.19) + 5.7);
        vec2 curl = vec2(n1 - 0.5, n2 - 0.5) * 0.055;
        vec2 advUv = clamp(vUv - (prevVel * 0.24 + curl) * uDt, 0.0, 1.0);

        vec4 cAdv = texture2D(uPrev, advUv);
        vec4 l = texture2D(uPrev, advUv - vec2(uTexel.x, 0.0));
        vec4 r = texture2D(uPrev, advUv + vec2(uTexel.x, 0.0));
        vec4 t = texture2D(uPrev, advUv + vec2(0.0, uTexel.y));
        vec4 b = texture2D(uPrev, advUv - vec2(0.0, uTexel.y));
        vec4 avg = (l + r + t + b) * 0.25;

        float density = mix(cAdv.r, avg.r, 0.45) * exp(-uDt * 0.65);
        vec2 vel = (mix(cAdv.gb, avg.gb, 0.38) - 0.5) * 2.0 * exp(-uDt * 2.1);
        float ripple = mix(cAdv.a, avg.a, 0.45) * exp(-uDt * 1.1);

        // Cursor trail + acceleration response
        if (uSplat > 0.001) {
          vec2 d = (vUv - uPointer) * vec2(uAspect, 1.0);
          float speed = length(uPointerVel);
          vec2 dir = speed > 0.0005 ? uPointerVel / speed : vec2(1.0, 0.0);
          vec2 perp = vec2(-dir.y, dir.x);
          float along = dot(d, dir) / (1.0 + clamp(speed * 1.5 + uAccel * 0.6, 0.0, 2.4));
          float across = dot(d, perp);
          float warp = (fbm(vUv * 8.0 + uTime * 0.7) - 0.5) * 0.06;
          float dist = length(vec2(along, across)) + warp;
          float rad = mix(0.085, 0.14, clamp(speed * 0.6 + uAccel * 0.4, 0.0, 1.0));
          float drop = smoothstep(rad, rad * 0.14, dist) * uSplat;
          density = max(density, min(1.0, density * 0.6 + drop * 0.95));
          vel += uPointerVel * drop * (0.95 + uAccel * 0.4);
        }

        // Carousel drag/spin orbital shear
        if (abs(uSpinVel) > 0.01) {
          float band = exp(-pow((vUv.y - 0.46) / 0.26, 2.0));
          float wave = 0.5 + 0.5 * sin(vUv.x * 14.0 - uTime * 3.0 * sign(uSpinVel));
          float spinBoost = clamp(abs(uSpinVel) * 0.12, 0.0, 0.65) * band * wave;
          density = max(density, min(1.0, density + spinBoost * uDt * 3.5));
          vel.x += clamp(uSpinVel * 0.08, -0.7, 0.7) * band * uDt * 8.0;
          vel.y += (n1 - 0.5) * abs(uSpinVel) * 0.05 * band * uDt * 8.0;
        }

        // Hover ripple around hovered card
        if (uHoverActive > 0.01) {
          vec2 hd = (vUv - uHoverPos) * vec2(uAspect, 1.0);
          float hDist = length(hd);
          float ringPhase = fract(uTime * 0.75) * 0.34;
          float hRing = exp(-pow((hDist - ringPhase) / 0.045, 2.0)) * (1.0 - ringPhase / 0.34);
          ripple = max(ripple, hRing * uHoverActive * 0.72);
          if (hDist > 0.004 && hDist < 0.38) {
            vel += (hd / hDist) * hRing * uHoverActive * 0.22 * uDt * 8.0;
          }
        }

        // Card-select splash
        if (uSplashAge < 1.6) {
          vec2 sd = (vUv - uSplashPos) * vec2(uAspect, 1.0);
          float sDist = length(sd);
          float ang = atan(sd.y, sd.x);
          float org = 0.035 * sin(ang * 6.0 + uTime * 4.0) + 0.03 * (fbm(vUv * 8.0) - 0.5);
          float waveR = uSplashAge * 0.58 + org;
          float env = exp(-uSplashAge * 1.4);
          float ring = exp(-pow((sDist - waveR) / 0.065, 2.0)) * env;
          ripple = max(ripple, min(1.0, ring * 1.15));
          density = max(density, min(1.0, ring * 0.8));
          if (sDist > 0.002) vel += (sd / sDist) * ring * 0.65;
        }

        vel = clamp(vel, -1.0, 1.0);
        gl_FragColor = vec4(clamp(density, 0.0, 1.0), vel * 0.5 + 0.5, clamp(ripple, 0.0, 1.0));
      }
    `,
  });

  const compU = {
    uFluid: { value: rtA.texture },
    uTexel: { value: new THREE.Vector2(1 / RES, 1 / RES) },
    uTime: { value: 0 },
    uAspect: { value: 1.6 },
    uOpacity: { value: 1 },
  };

  const compMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: compU,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uFluid;
      uniform vec2 uTexel;
      uniform float uTime, uAspect, uOpacity;
      varying vec2 vUv;
      ${LIQUID_NOISE_GLSL}

      void main() {
        vec4 fC = texture2D(uFluid, vUv);
        vec4 fL = texture2D(uFluid, vUv - vec2(uTexel.x * 2.0, 0.0));
        vec4 fR = texture2D(uFluid, vUv + vec2(uTexel.x * 2.0, 0.0));
        vec4 fT = texture2D(uFluid, vUv + vec2(0.0, uTexel.y * 2.0));
        vec4 fB = texture2D(uFluid, vUv - vec2(0.0, uTexel.y * 2.0));

        float dyn = clamp(fC.r + fC.a * 0.9, 0.0, 1.0);
        vec2 grad = vec2((fR.r + fR.a) - (fL.r + fL.a), (fT.r + fT.a) - (fB.r + fB.a));

        // Ambient flowing organic emerald-to-turquoise liquid shapes around the gallery
        vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
        vec2 q = p + vec2(
          fbm(p * 1.9 + vec2(uTime * 0.09, -uTime * 0.07)) - 0.5,
          fbm(p * 1.9 + vec2(-uTime * 0.08, uTime * 0.11) + 3.4) - 0.5
        ) * 0.55 + grad * 0.12;

        float lobe1 = exp(-dot(q - vec2(-0.42 * uAspect * 0.55, 0.06), q - vec2(-0.42 * uAspect * 0.55, 0.06)) * 3.8);
        float lobe2 = exp(-dot(q - vec2(0.38 * uAspect * 0.55, -0.08), q - vec2(0.38 * uAspect * 0.55, -0.08)) * 3.5);
        float ribbon = smoothstep(0.38, 0.78, fbm(q * 2.3 + vec2(uTime * 0.07, uTime * 0.05)));
        float ambient = clamp((lobe1 + lobe2) * 0.55 + ribbon * 0.45, 0.0, 1.0);

        float field = clamp(ambient * 0.48 + dyn * 0.85, 0.0, 1.0);
        if (field < 0.03) discard;

        // Organic emerald -> turquoise -> soft aqua -> mint -> champagne gradient
        vec3 deepEmerald = vec3(0.024, 0.306, 0.231);
        vec3 turquoise   = vec3(0.078, 0.722, 0.651);
        vec3 softAqua    = vec3(0.404, 0.910, 0.976);
        vec3 mint        = vec3(0.655, 0.953, 0.816);
        vec3 champagne   = vec3(0.961, 0.902, 0.812);

        float tone = clamp(fbm(q * 2.6 - uTime * 0.08) + dyn * 0.35, 0.0, 1.0);
        vec3 col = mix(mint, softAqua, smoothstep(0.15, 0.48, tone));
        col = mix(col, turquoise, smoothstep(0.42, 0.76, tone));
        col = mix(col, deepEmerald, smoothstep(0.72, 0.98, tone));

        // Champagne liquid highlight on surface crests
        vec3 nrm = normalize(vec3(-grad.x * 10.0, -grad.y * 10.0, 1.0));
        float spec = pow(max(0.0, dot(nrm, normalize(vec3(-0.4, 0.65, 0.62)))), 22.0);
        col = mix(col, champagne, clamp(spec * 0.65 + (1.0 - nrm.z) * 0.25, 0.0, 0.55));

        float alpha = smoothstep(0.04, 0.85, field) * (0.34 + 0.40 * dyn) * uOpacity;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const ptr = {
    x: 0.5,
    y: 0.5,
    px: 0.5,
    py: 0.5,
    vx: 0,
    vy: 0,
    prevSpeed: 0,
    accel: 0,
    splat: 0,
    hasPrev: false,
  };
  const hoverPos = new THREE.Vector2(0.5, 0.5);
  let hoverActive = 0;
  const splashPos = new THREE.Vector2(0.5, 0.5);
  let splashAge = 99;

  function resize(w, h) {
    if (w < 8 || h < 8) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    simU.uAspect.value = w / h;
    compU.uAspect.value = w / h;
  }

  function setPointer(clientX, clientY, rect) {
    if (!rect || !rect.width || !rect.height) return;
    const u = (clientX - rect.left) / rect.width;
    const v = 1 - (clientY - rect.top) / rect.height;
    if (u < -0.1 || u > 1.1 || v < -0.1 || v > 1.1) {
      ptr.hasPrev = false;
      return;
    }
    if (!ptr.hasPrev) {
      ptr.px = u;
      ptr.py = v;
      ptr.hasPrev = true;
    }
    const dx = u - ptr.px,
      dy = v - ptr.py;
    ptr.px = u;
    ptr.py = v;
    ptr.x = u;
    ptr.y = v;
    const vx = Math.max(-2.5, Math.min(2.5, dx * 26));
    const vy = Math.max(-2.5, Math.min(2.5, dy * 26));
    const spd = Math.hypot(vx, vy);
    ptr.accel = Math.min(
      2,
      Math.max(ptr.accel * 0.7, Math.abs(spd - ptr.prevSpeed) * 0.45),
    );
    ptr.prevSpeed = spd;
    ptr.vx = ptr.vx * 0.4 + vx * 0.6;
    ptr.vy = ptr.vy * 0.4 + vy * 0.6;
    if (Math.hypot(dx, dy) > 0.0008)
      ptr.splat = Math.min(1, ptr.splat + Math.hypot(dx, dy) * 14);
  }

  function triggerSplash(u, v) {
    splashPos.set(clamp(u, 0.05, 0.95), clamp(v, 0.05, 0.95));
    splashAge = 0;
  }

  function step(dt, t, spinVel, hvPos, hvStrength, opacity) {
    if (opacity <= 0.005) return;
    splashAge = Math.min(99, splashAge + dt);
    hoverPos.set(hvPos.x, hvPos.y);
    hoverActive = hvStrength;

    simU.uTime.value = t;
    simU.uDt.value = dt;
    simU.uPointer.value.set(ptr.x, ptr.y);
    simU.uPointerVel.value.set(ptr.vx, ptr.vy);
    simU.uAccel.value = ptr.accel;
    simU.uSplat.value = ptr.splat;
    simU.uSpinVel.value = spinVel;
    simU.uHoverPos.value.copy(hoverPos);
    simU.uHoverActive.value = hoverActive;
    simU.uSplashPos.value.copy(splashPos);
    simU.uSplashAge.value = splashAge;

    ptr.splat *= Math.exp(-dt * 11);
    ptr.accel *= Math.exp(-dt * 7);
    ptr.vx *= Math.exp(-dt * 8);
    ptr.vy *= Math.exp(-dt * 8);

    simU.uPrev.value = rtA.texture;
    quad.material = simMat;
    renderer.setRenderTarget(rtB);
    renderer.render(scene, camera);
    const tmp = rtA;
    rtA = rtB;
    rtB = tmp;

    compU.uTime.value = t;
    compU.uFluid.value = rtA.texture;
    compU.uOpacity.value = opacity;
    quad.material = compMat;
    renderer.setRenderTarget(null);
    renderer.render(scene, camera);
  }

  return { resize, setPointer, triggerSplash, step };
}

export function createSkills({
  root,
  goTo = () => {},
  getAircraft = () => null,
  getMapPose = () => null,
}) {
  const $ = (s) => root.querySelector(s),
    car = $(".sk-car"),
    frameEl = $(".sk-frame"),
    next = $(".sk-next"),
    deck = $(".sk-deck"),
    cta = $(".sk-cta");
  const page = $(".sk-page"),
    pageTop = $(".sk-page .sk-top"),
    stackEl = $(".sk-stack"),
    info = $(".sk-info"),
    hint = $(".sk-hint"),
    glCanvas = $(".sk-gl");
  next.insertAdjacentHTML("beforeend", BG_WORDS);

  // Inject the emerald-to-turquoise GPU liquid canvas inside .sk-frame behind .sk-deck
  let liquidCanvas = frameEl.querySelector(".sk-liquid-gl");
  if (!liquidCanvas) {
    liquidCanvas = document.createElement("canvas");
    liquidCanvas.className = "sk-liquid-gl";
    liquidCanvas.setAttribute("aria-hidden", "true");
    next.insertAdjacentElement("afterend", liquidCanvas);
  }
  const liquid = createSkillsLiquid(liquidCanvas);

  const PLAY_ICON =
    '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="8,5 19,12 8,19"/></svg>';
  const face = (d, i) => `
    <div class="sk-face">
      <div class="sk-media">
        ${RIBBON_SVGS[i]}
        <span class="sk-tagp">${d.skills.length} skills</span>
        <div class="sk-orb${d.kind === "plane" ? " is-plane" : ""}" aria-hidden="true">${ICONS[d.kind]}</div>
      </div>
      <div class="sk-foot">
        <span class="sk-fab" aria-hidden="true">${PLAY_ICON}</span>
        <b>${esc(d.title)}</b>
        <span class="sk-sub">${esc(d.sub)}</span>
      </div>
    </div>`;

  const make = (parent, d, i, cls) => {
    const el = document.createElement("div");
    el.className = "sk-c " + cls;
    el.dataset.k = i;
    el.innerHTML = face(d, i);
    parent.append(el);
    return el;
  };
  const cards = SKILLS.map((d, i) => make(deck, d, i, i ? "" : "first"));
  cards[0].insertAdjacentHTML("afterbegin", TYPING_HTML);
  const typedEl = cards[0].querySelector(".sk-typed"),
    caretEl = cards[0].querySelector(".sk-caret");
  const face0 = cards[0].querySelector(".sk-face");
  const pile = SKILLS.map((d, i) => make(stackEl, d, i, "piled"));
  const cardOrbs = SKILLS.map((_, i) => [
    cards[i].querySelector(".sk-orb"),
    pile[i].querySelector(".sk-orb"),
  ]);
  const lastPlaneOrb = cardOrbs[N - 1][1];
  const STEP_AT = (i) => 0.81 + ((i + 0.5) / N) * 0.08;
  cta.addEventListener("click", () => {
    liquid?.triggerSplash(0.5, 0.45);
    goTo(STEP_AT(0));
  });

  let W = 1,
    H = 1,
    pt = false,
    cw = 300,
    ch = 420;
  let gl = null,
    snapURL = null,
    propsSnapped = false;
  let p = 0,
    live = false,
    shown = -1,
    fAct = 0,
    lastTyped = null,
    tPrev = performance.now(),
    tAcc = 0;

  let hovDeck = -1,
    hovPile = -1;
  const hovDeckVal = new Array(N).fill(0);
  const hovPileVal = new Array(N).fill(0);
  const tapFallDeck = new Array(N).fill(0);
  let pileTarget = null;
  let pileLockUntil = 0;
  function navigatePile(target) {
    if (pileTarget !== null) return;
    pileTarget = target;
    pileLockUntil = performance.now() + 2500;
    hovPile = -1;
    pile.forEach((el) => el.classList.remove("is-hov"));
    goTo(target);
  }
  const deckScreenPos = SKILLS.map(() => ({ x: 0.5, y: 0.5 }));
  const pileScreenPos = SKILLS.map(() => ({ x: 0.35, y: 0.5 }));
  let tapTimer = null;

  cards.forEach((el, i) => {
    el.addEventListener("pointerenter", () => {
      if (p >= 0.46 && p <= 0.71) {
        hovDeck = i;
        el.classList.add("is-hov");
      }
    });
    el.addEventListener("pointerleave", () => {
      if (hovDeck === i) hovDeck = -1;
      el.classList.remove("is-hov");
    });
  });
  pile.forEach((el, i) => {
    el.addEventListener("pointerenter", () => {
      if (p >= 0.77 && p < 0.89 && pileTarget === null) {
        hovPile = i;
        el.classList.add("is-hov");
      }
    });
    el.addEventListener("pointerleave", () => {
      if (hovPile === i) hovPile = -1;
      el.classList.remove("is-hov");
    });
    el.addEventListener("click", () => {
      if (p < 0.77 || p >= 0.89 || pileTarget !== null) return;
      if (i === shown) {
        navigatePile(i < N - 1 ? STEP_AT(i + 1) : 0.93);
      } else {
        navigatePile(STEP_AT(i));
      }
    });
  });

  const drag = {
    on: false,
    captured: false,
    id: -1,
    x: 0,
    moved: 0,
    t: 0,
    vel: 0,
    offset: 0,
    tapCard: null,
  };

  car.addEventListener("pointerdown", (e) => {
    if (e.button > 0 || e.target.closest(".sk-cta, .sk-next-btn")) return;
    if (p < 0.46 || p > 0.71) return;
    drag.on = true;
    drag.captured = false;
    drag.id = e.pointerId;
    drag.x = e.clientX;
    drag.moved = 0;
    drag.t = e.timeStamp;
    drag.vel = 0;
    drag.tapCard = e.target.closest(".sk-deck .sk-c");
  });

  car.addEventListener("pointermove", (e) => {
    if (!drag.on || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    drag.moved += Math.abs(dx);
    if (!drag.captured && drag.moved > 5) {
      drag.captured = true;
      car.classList.add("is-dragging");
      try {
        car.setPointerCapture(e.pointerId);
      } catch {}
    }
    if (drag.captured) {
      const dt = Math.max(0.004, (e.timeStamp - drag.t) / 1000);
      const radPerPx = TAU / Math.max(300, W * 0.55);
      const dAng = -dx * radPerPx;
      drag.offset += dAng;
      drag.vel = clamp(drag.vel * 0.5 + (dAng / dt) * 0.5, -14, 14);
    }
    drag.x = e.clientX;
    drag.t = e.timeStamp;
  });

  const endDrag = (e) => {
    if (!drag.on || e.pointerId !== drag.id) return;
    const wasTap = drag.moved <= 6;
    const tapped = drag.tapCard;
    drag.on = false;
    drag.tapCard = null;
    car.classList.remove("is-dragging");
    if (e.timeStamp - drag.t > 90) drag.vel = 0;
    if (drag.captured) {
      try {
        car.releasePointerCapture(e.pointerId);
      } catch {}
      drag.captured = false;
    }
    if (wasTap && tapped && p >= 0.46 && p <= 0.71) {
      const idx = +tapped.dataset.k;
      tapFallDeck[idx] = 1;
      liquid?.triggerSplash(deckScreenPos[idx].x, 1 - deckScreenPos[idx].y);
      clearTimeout(tapTimer);
      tapTimer = setTimeout(() => goTo(STEP_AT(idx)), 220);
    }
  };
  car.addEventListener("pointerup", endDrag);
  car.addEventListener("pointercancel", endDrag);

  function renderToCardOrb(idx, obj, scaleH) {
    const dbW = glCanvas.width,
      dbH = glCanvas.height;
    if (dbW < 16 || dbH < 16) return null;
    gl.camera.position.set(0, 0, PERSP);
    gl.camera.lookAt(0, 0, 0);
    obj.visible = true;
    obj.position.set(0, 0, 0);
    obj.scale.setScalar(H * scaleH);

    // Capture the entire rectangular card media area, not a square crop.
    const snap = document.createElement("canvas");
    snap.width = 640;
    snap.height = Math.round(640 * 1.45 * 0.62);
    const oldAspect = gl.camera.aspect;
    const oldFov = gl.camera.fov;
    const oldSize = gl.renderer.getSize(new THREE.Vector2());
    gl.renderer.setSize(snap.width, snap.height, false);
    gl.camera.aspect = snap.width / snap.height;
    gl.camera.updateProjectionMatrix();
    obj.updateMatrixWorld(true);
    gl.camera.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(obj);
    let extent = 0;
    for (const x of [bounds.min.x, bounds.max.x])
      for (const y of [bounds.min.y, bounds.max.y])
        for (const z of [bounds.min.z, bounds.max.z]) {
          const v = new THREE.Vector3(x, y, z).project(gl.camera);
          extent = Math.max(extent, Math.abs(v.x), Math.abs(v.y));
        }
    if (Number.isFinite(extent) && extent > 0)
      obj.scale.multiplyScalar(Math.min(1.5, 0.86 / extent));
    gl.renderer.render(gl.scene, gl.camera);
    snap.getContext("2d").drawImage(glCanvas, 0, 0, snap.width, snap.height);
    gl.renderer.setSize(oldSize.x, oldSize.y, false);
    gl.camera.aspect = oldAspect;
    gl.camera.fov = oldFov;
    gl.camera.updateProjectionMatrix();
    const url = snap.toDataURL("image/png");
    obj.visible = false;
    gl.renderer.clear();

    cardOrbs[idx].forEach((orb) => {
      if (orb.querySelector("img")) return;
      const svg = orb.querySelector("svg");
      if (svg) svg.style.display = "none";
      const img = document.createElement("img");
      img.src = url;
      img.alt = "";
      orb.append(img);
    });
    return url;
  }

  function initGL() {
    if (gl) return gl;
    try {
      const renderer = new THREE.WebGLRenderer({
        canvas: glCanvas,
        alpha: true,
        antialias: true,
        powerPreference: "high-performance",
      });
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      const scene = new THREE.Scene();
      const pmrem = new THREE.PMREMGenerator(renderer);
      scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      const camera = new THREE.PerspectiveCamera(30, 1, 10, 8000);
      scene.add(new THREE.HemisphereLight(0xfff8ed, 0x293d4a, 1.6));
      const key = new THREE.DirectionalLight(0xfff0dc, 2.6);
      key.position.set(-400, 700, 900);
      scene.add(key);
      const fill = new THREE.DirectionalLight(0xdce9ef, 1.0);
      fill.position.set(600, 200, -500);
      scene.add(fill);

      let planeAttached = false;
      const makePropSnapshots = () => {
        if (propsSnapped || glCanvas.width < 16) return;
        propsSnapped = true;
        for (let i = 0; i < N - 1; i++) {
          if (SKILLS[i].kind === "cube") continue; // Systems & Data keeps its flat icon instead of a 3D prop
          const prop = buildCardProp(SKILLS[i].kind);
          scene.add(prop);
          renderToCardOrb(i, prop, 0.92);
          scene.remove(prop);
        }
      };

      const makeSnapshot = () => {
        if (snapURL || !gl?.plane) return;
        _q1.setFromAxisAngle(_Z, -START_HD);
        _q2.setFromAxisAngle(_X, -START_TILT);
        gl.plane.quaternion.copy(_q1).multiply(_q2).multiply(_qBase);
        snapURL = renderToCardOrb(N - 1, gl.plane, 0.84);
      };

      const attachPlane = (srcModel) => {
        if (planeAttached || !srcModel) return;
        planeAttached = true;
        const clone = srcModel.clone();
        clone.position.set(0, 0, 0);
        clone.rotation.set(0, 0, 0);
        clone.scale.set(1, 1, 1);
        clone.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(clone);
        const ctr = new THREE.Vector3(),
          sz = new THREE.Vector3();
        box.getCenter(ctr);
        box.getSize(sz);
        const maxD = Math.max(sz.x, sz.y, sz.z) || 1;
        clone.position.set(-ctr.x, -ctr.y, -ctr.z);
        const pivot = new THREE.Group();
        pivot.add(clone);
        pivot.scale.setScalar(1 / maxD);
        const holder = new THREE.Group();
        holder.add(pivot);
        holder.visible = false;
        scene.add(holder);
        gl.plane = holder;
        makeSnapshot();
      };

      gl = {
        renderer,
        scene,
        camera,
        attachPlane,
        makeSnapshot,
        makePropSnapshots,
        plane: null,
      };
      sizeGL();
      makePropSnapshots();

      const existing = getAircraft();
      if (existing) attachPlane(existing);
      else
        new GLTFLoader().load(
          "./assets/models/aircraft.glb",
          (gltf) => attachPlane(gltf.scene),
          undefined,
          () => {},
        );
    } catch (e) {
      console.warn("Skills 3D breakout unavailable:", e);
      gl = { failed: true };
    }
    return gl;
  }

  function sizeGL() {
    if (!gl || gl.failed) return;
    gl.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    gl.renderer.setSize(W, H, false);
    gl.camera.aspect = W / H;
    gl.camera.fov = (2 * Math.atan(H / 2 / PERSP) * 180) / Math.PI;
    gl.camera.updateProjectionMatrix();
  }

  function layout() {
    W = root.clientWidth || innerWidth;
    H = root.clientHeight || innerHeight;
    pt = W < 820 || W < H;
    ch = Math.min(H * (pt ? 0.46 : 0.6), (pt ? 0.62 : 0.3) * W * 1.45);
    cw = ch / 1.45;
    root.style.setProperty("--cw", cw + "px");
    root.style.setProperty("--ch", ch + "px");
    sizeGL();
    liquid?.resize(W, H);
  }
  new ResizeObserver(layout).observe(root);
  layout();

  const mouse = { x: 0, y: 0 },
    tilt = { x: 0, y: 0 };
  addEventListener(
    "pointermove",
    (e) => {
      mouse.x = (e.clientX / innerWidth - 0.5) * 2;
      mouse.y = (e.clientY / innerHeight - 0.5) * 2;
      if (live && p > 0.25 && p < 0.92) {
        liquid?.setPointer(
          e.clientX,
          e.clientY,
          frameEl.getBoundingClientRect(),
        );
      }
    },
    { passive: true },
  );

  function fill(i) {
    const d = SKILLS[i];
    info.innerHTML = `<p class="k">Skill set ${pad2(i + 1)} / ${pad2(N)}</p><h3>${esc(d.title)}</h3><p class="meta">${esc(META[i])}</p><p class="desc">${esc(DESC[i])}</p><p class="sk-list">${d.skills.map(esc).join(" &middot; ")}</p><button type="button" class="sk-next-btn" data-i="${i}">${i < N - 1 ? "Next skill set" : "Continue the journey"} &rarr;</button>`;
  }
  info.addEventListener("click", (e) => {
    const b = e.target.closest(".sk-next-btn");
    if (b) {
      const i = +b.dataset.i;
      navigatePile(i < N - 1 ? STEP_AT(i + 1) : 0.93);
    }
  });
  const put = (el, x, y, z, rx, ry, rz, sc, w = cw, h = ch) => {
    el.style.width = w.toFixed(1) + "px";
    el.style.height = h.toFixed(1) + "px";
    el.style.transform = `translate3d(${(x - w / 2).toFixed(1)}px,${(y - h / 2).toFixed(1)}px,${z.toFixed(1)}px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) rotateZ(${rz.toFixed(2)}deg) scale(${sc.toFixed(3)})`;
  };

  function scene(dt, _ox, _oy) {
    tAcc += dt;
    const typeT = seg(0.015, 0.23, p);
    const shrink = inOut(seg(0.25, 0.39, p)),
      tf = seg(0.39, 0.5, p),
      fall = land(tf),
      camY = H * inOut(seg(0.405, 0.495, p));
    const fan = sm(seg(0.47, 0.55, p)),
      spin = inOut(seg(0.55, 0.65, p)),
      foc = sm(seg(0.64, 0.68, p));
    const pageReveal = inOut(seg(0.7, 0.77, p)),
      gather = inOut(seg(0.76, 0.81, p));
    const brk = seg(0.89, 0.985, p);

    if (!drag.on) {
      drag.offset += drag.vel * dt;
      drag.vel *= Math.exp(-dt * 4.5);
    }
    if (p < 0.45 || p > 0.7) {
      drag.offset *= Math.exp(-dt * 10);
      drag.vel = 0;
    }
    const dragFade = 1 - sm(seg(0.66, 0.71, p));
    const inCarousel = p >= 0.47 && p <= 0.7;
    car.classList.toggle("is-car", inCarousel);
    deck.style.pointerEvents = inCarousel && live ? "auto" : "none";

    const k = 1 - Math.exp(-dt * 7),
      hk = 1 - Math.exp(-dt * 11),
      fk = Math.exp(-dt * 5.2);
    tilt.x += (mouse.x - tilt.x) * k;
    tilt.y += (mouse.y - tilt.y) * k;
    for (let i = 0; i < N; i++) {
      hovDeckVal[i] +=
        ((inCarousel && hovDeck === i ? 1 : 0) - hovDeckVal[i]) * hk;
      hovPileVal[i] +=
        ((p >= 0.77 && p < 0.89 && hovPile === i ? 1 : 0) - hovPileVal[i]) * hk;
      tapFallDeck[i] *= fk;
      if (tapFallDeck[i] < 0.005) tapFallDeck[i] = 0;
    }

    const cx = W / 2,
      cy = H * (pt ? 0.54 : 0.575),
      rot = spin * TAU + drag.offset * dragFade;

    if (p > 0.01) {
      const gWarm = initGL();
      if (gWarm && !gWarm.failed) {
        gWarm.makePropSnapshots();
        const src = getAircraft();
        if (src) gWarm.attachPlane(src);
        gWarm.makeSnapshot();
      }
    }

    const typed = FULL_TEXT.slice(0, Math.round(typeT * FULL_TEXT.length));
    if (typed !== lastTyped) {
      lastTyped = typed;
      typedEl.textContent = typed;
    }
    caretEl.style.visibility = p < 0.255 ? "visible" : "hidden";

    next.style.transform = `translate3d(0,${(H - camY).toFixed(1)}px,0)`;
    next.style.visibility = pageReveal >= 0.95 ? "hidden" : "inherit";
    cards.forEach((el, i) => {
      const th = i * STEP - rot,
        sn = Math.sin(th),
        cs = Math.cos(th),
        front = clamp(cs) ** 6;
      const hv = hovDeckVal[i],
        tfv = tapFallDeck[i];
      let x = cx + sn * cw * 0.8 * fan,
        y = cy,
        z = (cs - 1) * cw * 0.45 * fan,
        ry = sn * 68 * fan,
        rx = 0,
        rz = 0,
        sc = 1 - 0.06 * foc * (1 - front);
      let w = cw,
        h = ch,
        sy = H + y - camY,
        vis = fan * (0.45 + 0.55 * clamp(cs + 1));

      sy -= 20 * hv;
      z += 65 * hv;
      sc *= 1 + 0.075 * hv;
      // Subtle organic liquid float & ripple on hovered card
      ry += tilt.x * (7 * front + 9 * hv) + Math.sin(tAcc * 4.0 + i) * 1.6 * hv;
      rx +=
        -tilt.y * (5 * front + 7 * hv) + Math.cos(tAcc * 3.4 + i) * 1.2 * hv;

      if (tfv > 0.005) {
        sy += H * 0.34 * tfv;
        rx += 26 * tfv;
        rz += (i % 2 ? 1 : -1) * 9 * tfv;
        sc *= 1 - 0.08 * tfv;
      }

      if (i === 0) {
        vis = 1;
        if (p < 0.55) {
          const swing = Math.sin(clamp(tf / 0.85) * Math.PI);
          w = lerp(W, cw, shrink);
          h = lerp(H, ch, shrink);
          sy =
            lerp(H / 2, H + cy, tf > 0 ? fall : 0) -
            camY -
            20 * hv +
            H * 0.34 * tfv;
          x = lerp(W / 2, x, shrink) + swing * W * 0.05;
          rz = swing * 12 - 5 * shrink * (1 - sm(seg(0.5, 0.9, tf)));
          rx = swing * 42 + 26 * tfv;
          ry = -swing * 20;
          z = 65 * hv;
          el.style.setProperty(
            "--screen",
            (1 - sm(seg(0, 0.65, shrink))).toFixed(3),
          );
        } else el.style.setProperty("--screen", 0);
        el.style.borderRadius =
          (cw * 0.07 * sm(seg(0, 0.35, shrink))).toFixed(1) + "px";
        const fi = p >= 0.39 ? 1 : sm(seg(0.62, 1, shrink));
        face0.style.opacity = fi.toFixed(3);
        face0.style.scale = "1";
        face0.style.translate = "none";
        face0.style.visibility = fi > 0.001 ? "inherit" : "hidden";
      }
      deckScreenPos[i].x = clamp(x / (W || 1));
      deckScreenPos[i].y = clamp(sy / (H || 1));
      put(el, x, sy, z, rx, ry, rz, sc, w, h);
      el.style.zIndex =
        i === 0 && p < 0.55
          ? 320
          : 100 + Math.round(cs * 50) + (hv > 0.2 ? 60 : 0);
      el.style.opacity = vis.toFixed(3);
      el.style.visibility = vis > 0.01 ? "inherit" : "hidden";
    });
    const ctaO = sm(seg(0.65, 0.68, p)) * (1 - sm(seg(0.7, 0.72, p)));
    cta.style.opacity = ctaO;
    cta.style.visibility = ctaO > 0.01 ? "inherit" : "hidden";

    const deckFade = 1 - sm(seg(0.71, 0.77, p));
    deck.style.opacity = deckFade.toFixed(3);
    deck.style.transform = `scale(${(1 + pageReveal * 0.14).toFixed(3)})`;
    page.style.visibility = pageReveal > 0.005 ? "inherit" : "hidden";
    page.style.opacity = (pageReveal * (1 - sm(seg(0.54, 0.7, brk)))).toFixed(
      3,
    );
    if (pageTop)
      pageTop.style.opacity = (1 - sm(seg(0.5, 0.66, brk))).toFixed(3);
    page.style.clipPath =
      pageReveal >= 1
        ? "none"
        : `circle(${(Math.hypot(W, H) * 0.75 * pageReveal).toFixed(1)}px at ${cx}px ${cy}px)`;
    page.style.pointerEvents =
      pageReveal >= 1 && brk === 0 && live ? "auto" : "none";
    car.style.background = brk > 0.54 ? "transparent" : "";
    root.classList.toggle(
      "is-dark-hint",
      p < 0.44 || (pageReveal > 0.5 && brk < 0.54),
    );

    const stackT = seg(0.81, 0.89, p);
    const step = Math.min(N - 1, Math.floor(stackT * N));
    fAct += (step - fAct) * (1 - Math.exp(-dt * 9));
    if (
      pileTarget !== null &&
      ((Math.abs(p - pileTarget) < 0.002 &&
        (pileTarget >= 0.89 || Math.abs(step - fAct) < 0.025)) ||
        performance.now() > pileLockUntil)
    )
      pileTarget = null;
    if (step !== shown) {
      shown = step;
      fill(step);
    }
    const sx = pt ? W / 2 : W * 0.34,
      syc = pt ? H * 0.34 : H * 0.55,
      base = pt ? 0.82 : 0.95;
    const cardExit = 1 - sm(seg(0.52, 0.68, brk));
    pile.forEach((el, i) => {
      const d = i - fAct,
        behind = Math.max(0, d),
        gone = clamp(-d, 0, 1),
        off = i - (N - 1) / 2;
      const hv = hovPileVal[i];
      const x = lerp(
        sx + off * cw * (pt ? 0.34 : 0.42),
        sx + behind * cw * 0.09 - gone * cw * 0.5,
        gather,
      );
      const y =
        lerp(
          syc + Math.abs(off) * 18,
          syc - behind * ch * 0.045 + gone * H * 1.1,
          gather,
        ) -
        18 * hv;
      const sc = base * (1 - behind * 0.045 * gather) * (1 + 0.055 * hv);
      const rz = lerp(off * 8, behind * 4 - gone * 14, gather) * (1 - 0.5 * hv);
      const rx =
        -tilt.y * 5 * hv + 20 * gone + Math.cos(tAcc * 3.4 + i) * 1.1 * hv;
      const ry = tilt.x * 7 * hv + Math.sin(tAcc * 4.0 + i) * 1.4 * hv;
      pileScreenPos[i].x = clamp(x / (W || 1));
      pileScreenPos[i].y = clamp(y / (H || 1));
      put(el, x, y, 32 * hv, rx, ry, rz, sc);
      const op = (1 - sm(seg(0.55, 1, gone))) * cardExit;
      el.style.opacity = op.toFixed(3);
      el.style.visibility = op > 0.01 ? "inherit" : "hidden";
      el.style.zIndex = 100 - i + (hv > 0.25 ? 20 : 0);
    });
    const planeFade = (1 - sm(seg(0, 0.05, brk))).toFixed(3);
    lastPlaneOrb.querySelectorAll("img, svg").forEach((m) => {
      m.style.opacity = planeFade;
    });
    const io = sm(seg(0.785, 0.82, p)) * (1 - sm(seg(0.5, 0.66, brk)));
    info.style.opacity = io.toFixed(3);

    // Step the Skills emerald-to-turquoise fluid background & card ripples
    if (liquid) {
      const liqVis = sm(seg(0.32, 0.45, p)) * (1 - sm(seg(0.45, 0.66, brk)));
      liquidCanvas.style.opacity = liqVis.toFixed(3);
      if (liqVis > 0.01) {
        const hvIdx = hovDeck >= 0 ? hovDeck : hovPile >= 0 ? hovPile : -1;
        const hvPt =
          hovDeck >= 0
            ? deckScreenPos[hovDeck]
            : hovPile >= 0
              ? pileScreenPos[hovPile]
              : { x: 0.5, y: 0.5 };
        const hvStr =
          hvIdx >= 0
            ? hovDeck >= 0
              ? hovDeckVal[hvIdx]
              : hovPileVal[hvIdx]
            : 0;
        liquid.step(
          dt,
          tAcc,
          drag.vel * dragFade,
          { x: hvPt.x, y: 1 - hvPt.y },
          hvStr,
          liqVis,
        );
      }
    }

    if (brk > 0 && p < 0.985) {
      const g = initGL();
      if (g && !g.failed) {
        const srcPlane = getAircraft();
        if (srcPlane) g.attachPlane(srcPlane);
        glCanvas.style.visibility = "visible";

        const aspect = W / H,
          e = 0.0018;
        const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
        const hdMap = (a, b) =>
          Math.atan2((b.x - a.x) * aspect, -(b.y - a.y) || 1e-9);
        const uJoin = C.STOP_U[2]; // land right on Skills, so the journey carries on from there
        const jA = C.routeAt(uJoin - e),
          jB = C.routeAt(uJoin),
          jC = C.routeAt(uJoin + e);
        const joinHeading = hdMap(jA, jC);
        const joinBank = clamp(
          0.011 * (wrap(hdMap(jB, jC) - hdMap(jA, jB)) / e),
          -0.5,
          0.5,
        );

        const orbX = sx,
          orbY = syc - ch * 0.12 * base;
        const exitPt = [0.56 * W, 0.22 * H, 80];
        let px, py, pz, heading, bank, tiltAngle, tx, ty;

        if (brk < 0.58) {
          const t1 = inOut(brk / 0.58);
          const pts = [
            [orbX - W / 2, H / 2 - orbY, 0],
            [0.14 * W, 0.12 * H, 210],
            exitPt,
          ];
          const eps = 0.02;
          const pA = catmull3(pts, clamp(t1 - eps)),
            pB = catmull3(pts, t1),
            pC = catmull3(pts, clamp(t1 + eps));
          px = pB[0];
          py = pB[1];
          pz = pB[2];
          const dx = pC[0] - pA[0],
            dy = pC[1] - pA[1],
            pl = Math.hypot(dx, dy) || 1;
          tx = dx / pl;
          ty = dy / pl;
          const h0 = Math.atan2(dx, dy || 1e-6);
          heading = t1 < 0.16 ? lerp(START_HD, h0, sm(t1 / 0.16)) : h0;
          bank = -0.26 * Math.sin(t1 * Math.PI);
          tiltAngle = lerp(START_TILT, 0.28, sm(t1));
        } else if (brk < 0.76) {
          const tJoin = inOut((brk - 0.58) / 0.18);
          const pts = [
            exitPt,
            [0.32 * W, 0.34 * H, 50],
            [(jB.x - 0.5) * W, (0.5 - jB.y) * H, 24],
          ];
          const eps = 0.02;
          const pA = catmull3(pts, clamp(tJoin - eps)),
            pB = catmull3(pts, tJoin),
            pC = catmull3(pts, clamp(tJoin + eps));
          px = pB[0];
          py = pB[1];
          pz = pB[2];
          const dx = pC[0] - pA[0],
            dy = pC[1] - pA[1],
            pl = Math.hypot(dx, dy) || 1;
          tx = dx / pl;
          ty = dy / pl;
          const h0 = Math.atan2(dx, dy || 1e-6);
          heading = h0 + wrap(joinHeading - h0) * sm(seg(0.55, 1.0, tJoin));
          bank = lerp(-0.22, joinBank, sm(seg(0.5, 1.0, tJoin)));
          tiltAngle = 0.28;
        } else {
          const t2 = (brk - 0.76) / 0.24;
          const u = lerp(uJoin, C.STOP_U[2], inOut(clamp(t2)));
          const rA = C.routeAt(clamp(u - e)),
            rB = C.routeAt(u),
            rC = C.routeAt(clamp(u + e));
          px = (rB.x - 0.5) * W;
          py = (0.5 - rB.y) * H;
          pz = 24 * (1 - sm(seg(0, 0.4, t2)));
          const dx = (rC.x - rA.x) * W,
            dy = -(rC.y - rA.y) * H,
            pl = Math.hypot(dx, dy) || 1;
          tx = dx / pl;
          ty = dy / pl;
          heading = hdMap(rA, rC);
          const turn = wrap(hdMap(rB, rC) - hdMap(rA, rB)) / e;
          bank = clamp(0.011 * turn, -0.65, 0.65);
          tiltAngle = 0.28;
          if (t2 > 0.78) {
            const mp = getMapPose();
            if (mp) {
              const kEnd = sm((t2 - 0.78) / 0.22);
              heading = heading + wrap(mp.heading - heading) * kEnd;
              bank = lerp(bank, mp.bank, kEnd);
              tiltAngle = lerp(tiltAngle, mp.tilt, kEnd);
            }
          }
        }

        const follow = sm(seg(0, 0.14, brk)) * (1 - sm(seg(0.45, 0.65, brk)));
        const panX = (px - (orbX - W / 2)) * 0.24 * follow,
          panY = (py - (H / 2 - orbY)) * 0.24 * follow;

        g.camera.position.set(
          panX - tx * 65 * follow,
          panY - ty * 55 * follow - 20 * follow,
          PERSP * (1 - 0.1 * follow) + pz * 0.14 * follow,
        );
        g.camera.lookAt(
          panX + (px - panX) * 0.45 * follow,
          panY + (py - panY) * 0.45 * follow,
          pz * 0.3 * follow,
        );

        const bgShift = `translate3d(${(-panX * 0.75).toFixed(1)}px,${(panY * 0.75).toFixed(1)}px,0) scale(${(1 + 0.08 * follow).toFixed(3)})`;
        stackEl.style.transform = bgShift;
        info.style.transform = `translate3d(${(-panX * 0.75).toFixed(1)}px,${(panY * 0.75 + (1 - io) * 24).toFixed(1)}px,0) scale(${(1 + 0.08 * follow).toFixed(3)})`;

        const hFrac = clamp(pz / 210);
        const shX = 14 + hFrac * 14 - mouse.x * 6;
        const shY = 22 + hFrac * 16 - mouse.y * 4;
        const shB = 8 + hFrac * 6;
        glCanvas.style.filter = `drop-shadow(${shX.toFixed(1)}px ${shY.toFixed(1)}px ${shB.toFixed(1)}px rgba(58,38,12,.28))`;

        if (g.plane) {
          g.plane.visible = true;
          const startSize = cw * 0.46 * base * 0.72;
          const mapSize = Math.min(0.16 * H, (pt ? 0.2 : 0.12) * W);
          const sc = lerp(
            lerp(
              startSize,
              Math.max(startSize * 1.18, mapSize * 1.35),
              sm(seg(0, 0.24, brk)),
            ),
            mapSize,
            sm(seg(0.55, 0.85, brk)),
          );
          g.plane.position.set(px, py, pz);
          g.plane.scale.setScalar(sc);

          _q1.setFromAxisAngle(_Z, -heading);
          _q2.setFromAxisAngle(_X, -tiltAngle);
          _q3.setFromAxisAngle(_Y, bank);
          g.plane.quaternion
            .copy(_q1)
            .multiply(_q2)
            .multiply(_q3)
            .multiply(_qBase);
        }
        g.renderer.render(g.scene, g.camera);
      }
    } else {
      glCanvas.style.visibility = "hidden";
      glCanvas.style.filter = "none";
      stackEl.style.transform = "none";
      info.style.transform = `translate3d(0,${((1 - io) * 24).toFixed(1)}px,0)`;
    }

    const msg =
      p < 0.25
        ? "Scroll"
        : p >= 0.47 && p < 0.7
          ? "Drag to spin · Tap a card"
          : p >= 0.81 && brk === 0
            ? `${pad2(step + 1)} / ${pad2(N)} · Tap card`
            : "";
    if (hint.textContent !== msg) hint.textContent = msg;
  }

  function frame(progress, ox = 0.5, oy = 0.45) {
    p = progress;
    const now = performance.now(),
      dt = Math.min(0.05, (now - tPrev) / 1000);
    tPrev = now;
    const oIn = sm(p / 0.03);
    root.style.visibility = p > 0 && p < 1 ? "visible" : "hidden";
    if (p <= 0 || p >= 1) {
      live = false;
      pileTarget = null;
      glCanvas.style.visibility = "hidden";
      return;
    }
    const Wd = root.clientWidth || innerWidth,
      Hd = root.clientHeight || innerHeight;
    root.style.clipPath =
      p > 0.5 || oIn >= 1
        ? "none"
        : `circle(${Math.hypot(Wd, Hd) * 1.05 * oIn}px at ${ox * Wd}px ${oy * Hd}px)`;
    root.style.setProperty("--mx", mouse.x.toFixed(3));
    root.style.setProperty("--my", mouse.y.toFixed(3));
    car.style.visibility = "inherit";
    car.style.clipPath = "none";
    car.style.opacity =
      p > 0.975 ? (1 - sm(seg(0.975, 1.0, p))).toFixed(3) : "1";
    live = oIn > 0.98 && p < 0.89;
    car.style.pointerEvents = live ? "auto" : "none";
    scene(dt, ox, oy);
  }
  return { frame };
}
