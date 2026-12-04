// =====================================================================================================
//  EDUCATION  ·  "THE CLOCK BECOMES THE PENDULUM"
//  A cinematic 3D transition that lives inside the Education page (#pg3).
//
//  Story (p = scroll progress through the Education page, 0 -> 1):
//    0.00-0.37  the real 3D clock stays in its bay INSIDE the tower the whole time; its hands turn slowly (hour hand = 1/12 of the minute hand)
//    0.03-0.26  the tower slides from the right-hand corner to the centre of the page (same size). The heading letters leave the left
//               and ride a 3D carousel ring round the tower: they bend, curve, swing behind it and are hidden by it (real depth/occlusion)
//    0.17-0.295 the sky and foliage around the tower crumble into dust and blow away; the tower itself (with its clock) stays
//    0.22-0.30  the rope is lowered from the top of the page and hangs waiting, its hook swaying
//    0.30-0.365 the clock drops out of the tower, falling toward the viewer under gravity; the hook swoops down and latches on its eyelet
//    0.365-0.41 hook engaged, the clock keeps falling until the rope snaps taut (this starts the existing wipe)
//    0.38-0.50  the front frame (white page + tower) is let go with the clock and FALLS away like a card in mid-air,
//               tilting as it drops and revealing the Education page underneath. The rope catches the clock (jerk, stretch),
//               it swings like a heavy pendulum. Rope vibrates, motion trails, camera follows.
//    0.57-1.00  hand-over to a live physics simulation: the same clock keeps swinging, settles into a hanging
//               decorative object on the right of the layout, and reacts to the cursor.
//
//  Everything before the hand-over is a pure function of scroll progress, so it scrubs forwards and backwards.
//  The pure maths (hands, letter ring, dust, rope shape) lives in edu-motion.js and is unit-tested. All tunables are in CFG below.
// =====================================================================================================
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import {
  clamp,
  lerp,
  ph,
  sm,
  ioc,
  handAngles,
  ringStrip,
  dustThreshold,
  ropeNatural,
  ropeTail,
} from "./edu-motion.js";

const CFG = {
  assets: {
    photo: "./assets/education/tower-photo.jpg", // the full photograph (real clock replaced by an empty bay)
    mask: "./assets/education/tower-mask.png", // derived from the photograph: the tower only (sky + foliage are what turns to dust)
    dial: "./assets/education/clock-dial.png", // the REAL dial from the photograph, hands removed (3D hands are added on top)
  },
  // plate = the prepared photo layers. 1 world unit = 66 plate pixels = the diameter of the clock.
  plate: { w: 1079, h: 1439, unit: 104.4, clockPx: [576.3, 690.8] }, // photo size in px; 1 world unit = 104.4px = the clock's diameter
  L: 16, // rope length (clock diameters): long, so the swing is slow and heavy
  yRest: -0.55, // where the clock hangs at rest (world y)
  // Front layout, as in the reference: heading block on the left, photo in a soft oval on the right.
  layout: {
    photoX: 0.73,
    photoY: 0.5,
    photoH: 0.9,
    mobile: { photoX: 0.5, photoY: 0.67, photoH: 0.56 },
    frontBg: "#ffffff",
  },
  swing: { A: 0.24, zeta: 0.012, omega: 1.2, K: 30, ext: 0.13 }, // release angle (rad, on the RIGHT: the rope catches the clock there and it swings back across the page), damping, angular speed, seconds per unit of scroll, how far the wipe edge runs ahead of the rope at the end of each pass
  fall: { g: 8.0, tilt: 0.1 }, // the falling front frame: gravity (view-heights are scaled in) and how far it tilts
  sim: { damping: 1.1, cursorImpulse: 2.2, lean: 0.9 }, // live physics after the hand-over
  final: { x: 0.805, y: 0.56 }, // where the clock settles (fraction of the page width/height)
  finalMobile: { x: 0.79, y: 0.2 },
  ring: { Rz: 7, rFinal: 1.3, yEnd: 0.6, strips: 56 }, // carousel: ring axis this far behind the tower, radius the letters end at, height they end at
  dust: { count: 9500, countMobile: 4800 },
  screens: ["#ece3cf", "#f3d6cc"], // background of each screen the pendulum wipes to (screen 0 is the Education page's own colour)
  hold: 0.3, // height above rest at which the hook latches on (clock diameters)
  T: {
    hands: [0.02, 0.37],
    move: [0.03, 0.26],
    dust: [0.17, 0.295],
    rope: [0.315, 0.35],
    fall: [0.275, 0.335],
    latch: [0.345, 0.365],
    dolly: [0.365, 0.44],
    tug: [0.365, 0.378],
    drop: [0.378, 0.408],
    swing0: 0.408,
    handoff: 0.6,
    pan: [0.61, 0.78],
  },
};

const outBack = (t) => {
  const c1 = 1.2,
    c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

const PW = CFG.plate.w / CFG.plate.unit,
  PH = CFG.plate.h / CFG.plate.unit;
const BAY = [
  (CFG.plate.clockPx[0] - CFG.plate.w / 2) / CFG.plate.unit,
  (CFG.plate.h / 2 - CFG.plate.clockPx[1]) / CFG.plate.unit,
]; // clock bay in world units
const TAN = Math.tan(THREE.MathUtils.degToRad(15)) * 2; // visible height = TAN * distance  (fov 30deg)

// ---------------------------------------------------------------------------------------------------
// Procedural textures (the dial is redrawn at high resolution to match the photographed one:
// off-white enamel, ring of black Roman numerals, minute track, dark rim, dark hands).
// ---------------------------------------------------------------------------------------------------
function dialTexture() {
  const S = 1024,
    c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d"),
    R = S / 2;
  const bg = g.createRadialGradient(R, R * 0.92, R * 0.05, R, R, R);
  bg.addColorStop(0, "#fbf8ef");
  bg.addColorStop(0.7, "#f3eee0");
  bg.addColorStop(1, "#e7dfc9");
  g.fillStyle = bg;
  g.beginPath();
  g.arc(R, R, R, 0, 7);
  g.fill();
  // fine ageing
  for (let i = 0; i < 1800; i++) {
    g.fillStyle = `rgba(90,70,40,${Math.random() * 0.035})`;
    const a = Math.random() * 6.28,
      r = Math.sqrt(Math.random()) * R;
    g.fillRect(
      R + Math.cos(a) * r,
      R + Math.sin(a) * r,
      2 + Math.random() * 4,
      2 + Math.random() * 4,
    );
  }
  g.strokeStyle = "#17171b";
  g.lineCap = "butt";
  g.lineWidth = 7;
  g.beginPath();
  g.arc(R, R, R * 0.985, 0, 7);
  g.stroke();
  g.lineWidth = 3;
  g.beginPath();
  g.arc(R, R, R * 0.915, 0, 7);
  g.stroke();
  g.lineWidth = 3;
  g.beginPath();
  g.arc(R, R, R * 0.665, 0, 7);
  g.stroke();
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2,
      big = i % 5 === 0,
      r0 = R * (big ? 0.925 : 0.95),
      r1 = R * 0.975;
    g.lineWidth = big ? 6 : 2.5;
    g.beginPath();
    g.moveTo(R + Math.sin(a) * r0, R - Math.cos(a) * r0);
    g.lineTo(R + Math.sin(a) * r1, R - Math.cos(a) * r1);
    g.stroke();
  }
  const N = [
    "XII",
    "I",
    "II",
    "III",
    "IIII",
    "V",
    "VI",
    "VII",
    "VIII",
    "IX",
    "X",
    "XI",
  ];
  g.fillStyle = "#15151a";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = `700 ${S * 0.098}px "Times New Roman", Georgia, serif`;
  N.forEach((t, i) => {
    const a = (i / 12) * Math.PI * 2,
      r = R * 0.79;
    g.save();
    g.translate(R + Math.sin(a) * r, R - Math.cos(a) * r);
    g.rotate(a);
    g.fillText(t, 0, 0);
    g.restore();
  });
  g.fillStyle = "#c9bfa6";
  g.beginPath();
  g.arc(R, R, R * 0.035, 0, 7);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
// Rope fibre maps. The rope is a three-strand twisted rope: the geometry has three spiralling lobes (see Rope), and these maps are glued to
// the lobes: strand centres at u = 0, 1/3, 2/3, the grooves between strands at u = 1/6, 1/2, 5/6. Fibres run along each strand (v) and
// lean slightly the other way (the way fibres are twisted inside a real strand). Returns a colour map and a matching bump map.
function ropeMaps() {
  const W = 256,
    H = 512,
    mk = () => {
      const c = document.createElement("canvas");
      c.width = W;
      c.height = H;
      return c;
    };
  const col = mk(),
    bmp = mk(),
    g = col.getContext("2d"),
    b = bmp.getContext("2d");
  let seed = 7;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  g.fillStyle = "#a98a56";
  g.fillRect(0, 0, W, H);
  b.fillStyle = "#808080";
  b.fillRect(0, 0, W, H);
  // strand volume: bright crown, dark groove (cos^2 profile across each strand)
  for (let x = 0; x < W; x++) {
    const u = x / W,
      crown = Math.pow(Math.cos(Math.PI * 3 * u), 2);
    g.fillStyle = `rgba(${crown > 0.5 ? "240,216,162" : "58,40,18"},${Math.abs(crown - 0.5) * 0.85})`;
    g.fillRect(x, 0, 1, H);
    const h = Math.round(70 + crown * 150);
    b.fillStyle = `rgb(${h},${h},${h})`;
    b.fillRect(x, 0, 1, H);
  }
  // fibres: hundreds of thin wavering lines, light and dark, leaning against the strand lay; they wrap at the canvas edges so the texture tiles
  for (let i = 0; i < 1500; i++) {
    const x0 = rnd() * W,
      y0 = rnd() * H,
      len = 40 + rnd() * 120,
      lean = -0.28 - rnd() * 0.12,
      light = rnd() > 0.45;
    const a = 0.1 + rnd() * 0.28,
      tone = light ? `rgba(246,226,176,${a})` : `rgba(70,48,22,${a})`,
      w = 0.7 + rnd() * 1.1;
    for (const oy of [0, -H, H])
      for (const ox of [0, -W, W]) {
        g.strokeStyle = tone;
        g.lineWidth = w;
        g.beginPath();
        g.moveTo(x0 + ox, y0 + oy);
        g.quadraticCurveTo(
          x0 + ox + lean * len * 0.5 + (rnd() - 0.5) * 3,
          y0 + oy + len * 0.5,
          x0 + ox + lean * len,
          y0 + oy + len,
        );
        g.stroke();
        b.strokeStyle = light
          ? `rgba(255,255,255,${a * 0.8})`
          : `rgba(0,0,0,${a * 0.9})`;
        b.lineWidth = w;
        b.beginPath();
        b.moveTo(x0 + ox, y0 + oy);
        b.quadraticCurveTo(
          x0 + ox + lean * len * 0.5,
          y0 + oy + len * 0.5,
          x0 + ox + lean * len,
          y0 + oy + len,
        );
        b.stroke();
      }
  }
  // dirt / weathering and the odd loose hair
  for (let i = 0; i < 2200; i++) {
    g.fillStyle = `rgba(${rnd() > 0.5 ? "255,238,196" : "36,24,10"},${rnd() * 0.12})`;
    g.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 2, 2 + rnd() * 6);
  }
  const wrap = (c, srgb) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    t.generateMipmaps = true;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  return { map: wrap(col, true), bump: wrap(bmp, false) };
}
function radialTexture(inner, outer) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  const gr = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  gr.addColorStop(0, inner);
  gr.addColorStop(1, outer);
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  return t;
}

// ---------------------------------------------------------------------------------------------------
// The clock (real geometry: lathe bezel, enamel dial, glass, hands, bolts, mounting lugs, eyelet)
// ---------------------------------------------------------------------------------------------------
function buildClock(dialTex) {
  const clock = new THREE.Group(),
    body = new THREE.Group();
  clock.add(body);
  const metal = new THREE.MeshStandardMaterial({
    color: 0x25221f,
    metalness: 0.92,
    roughness: 0.34,
    envMapIntensity: 1.25,
  });
  const brass = new THREE.MeshStandardMaterial({
    color: 0xb08a4a,
    metalness: 0.95,
    roughness: 0.28,
    envMapIntensity: 1.3,
  });
  const steel = new THREE.MeshStandardMaterial({
    color: 0x3a3836,
    metalness: 0.85,
    roughness: 0.45,
    envMapIntensity: 1.0,
  });

  // bezel + case (lathe around Y, then stood up so the axis points at the camera)
  const prof = [
    [0.0, -0.085],
    [0.46, -0.085],
    [0.5, -0.07],
    [0.508, -0.04],
    [0.508, 0.065],
    [0.495, 0.088],
    [0.455, 0.1],
    [0.43, 0.086],
    [0.425, 0.05],
    [0.0, 0.05],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const bezel = new THREE.Mesh(new THREE.LatheGeometry(prof, 96), metal);
  bezel.rotation.x = Math.PI / 2;
  body.add(bezel);
  // raised outer flange (adds visible thickness + a lit edge)
  const flange = new THREE.Mesh(
    new THREE.TorusGeometry(0.488, 0.016, 12, 96),
    new THREE.MeshStandardMaterial({
      color: 0x4b3f2c,
      metalness: 0.92,
      roughness: 0.36,
      envMapIntensity: 1.2,
    }),
  );
  flange.position.z = 0.09;
  body.add(flange);
  // dial
  const dial = new THREE.Mesh(
    new THREE.CircleGeometry(0.428, 96),
    new THREE.MeshStandardMaterial({
      map: dialTex,
      roughness: 0.62,
      metalness: 0.0,
      envMapIntensity: 0.35,
    }),
  );
  dial.position.z = 0.052;
  body.add(dial);
  // glass
  const glass = new THREE.Mesh(
    new THREE.CircleGeometry(0.432, 96),
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.1,
      roughness: 0.04,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.03,
      envMapIntensity: 1.8,
      depthWrite: false,
    }),
  );
  glass.position.z = 0.092;
  body.add(glass);
  // rim bolts
  const boltG = new THREE.CylinderGeometry(0.014, 0.014, 0.022, 10);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2,
      b = new THREE.Mesh(boltG, steel);
    b.rotation.x = Math.PI / 2;
    b.position.set(Math.sin(a) * 0.468, Math.cos(a) * 0.468, 0.1);
    body.add(b);
  }
  // mounting lugs at 3, 6 and 9 o'clock
  [
    [0.53, 0, Math.PI / 2],
    [-0.53, 0, Math.PI / 2],
    [0, -0.53, 0],
  ].forEach(([x, y, r]) => {
    const lug = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.05, 0.11), metal);
    lug.position.set(x, y, 0);
    lug.rotation.z = r;
    body.add(lug);
    const pin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, 0.13, 10),
      brass,
    );
    pin.rotation.x = Math.PI / 2;
    pin.position.set(x * 1.045, y * 1.045, 0);
    body.add(pin);
  });
  // rear plate with a toothed gear (visible when the clock turns)
  const back = new THREE.Mesh(
    new THREE.CylinderGeometry(0.4, 0.4, 0.05, 72),
    steel,
  );
  back.rotation.x = Math.PI / 2;
  back.position.z = -0.11;
  body.add(back);
  const gearShape = new THREE.Shape(),
    teeth = 20;
  for (let i = 0; i < teeth * 2; i++) {
    const a = (i / (teeth * 2)) * Math.PI * 2,
      r = i % 2 ? 0.2 : 0.235;
    const x = Math.cos(a) * r,
      y = Math.sin(a) * r;
    i ? gearShape.lineTo(x, y) : gearShape.moveTo(x, y);
  }
  const gear = new THREE.Mesh(
    new THREE.ExtrudeGeometry(gearShape, { depth: 0.03, bevelEnabled: false }),
    brass,
  );
  gear.position.z = -0.165;
  body.add(gear);
  // hands
  const handMat = new THREE.MeshStandardMaterial({
    color: 0x14141a,
    metalness: 0.35,
    roughness: 0.5,
  });
  const mkHand = (len, wid, tail) => {
    const s = new THREE.Shape();
    s.moveTo(-wid * 0.45, -tail);
    s.lineTo(wid * 0.45, -tail);
    s.lineTo(wid * 0.55, len * 0.45);
    s.lineTo(wid * 0.18, len * 0.62);
    s.lineTo(0, len);
    s.lineTo(-wid * 0.18, len * 0.62);
    s.lineTo(-wid * 0.55, len * 0.45);
    s.closePath();
    return new THREE.Mesh(
      new THREE.ExtrudeGeometry(s, { depth: 0.007, bevelEnabled: false }),
      handMat,
    );
  };
  const minute = new THREE.Group(),
    hour = new THREE.Group();
  minute.add(mkHand(0.33, 0.034, 0.07));
  hour.add(mkHand(0.225, 0.052, 0.06));
  minute.position.z = 0.066;
  hour.position.z = 0.058;
  body.add(hour, minute);
  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.024, 0.02, 24),
    brass,
  );
  cap.rotation.x = Math.PI / 2;
  cap.position.z = 0.078;
  body.add(cap);
  // attachment point: bracket + eyelet ring that the rope hook passes through
  const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, 0.07), brass);
  bracket.position.set(0, 0.52, 0.0);
  body.add(bracket);
  const eyelet = new THREE.Mesh(
    new THREE.TorusGeometry(0.044, 0.014, 14, 40),
    brass,
  );
  eyelet.position.set(0, 0.585, 0);
  body.add(eyelet);
  clock.userData = {
    body,
    minute,
    hour,
    eyeLocal: new THREE.Vector3(0, 0.585, 0),
  };
  return clock;
}

// ---------------------------------------------------------------------------------------------------
// Rope: a three-strand twisted rope. The centre-line is rebuilt every frame (tension, sag, standing waves, natural lay); the cross-section is
// a three-lobed shape that spirals along the rope (so strands really stand proud and catch the light), with a fibre map + bump map glued to
// the lobes. `lite` builds a plain tube (used for the soft shadow the rope throws on the page).
// ---------------------------------------------------------------------------------------------------
const ROPE_LAY = 0.2; // length of rope (world units) for one full turn of the strands
class Rope {
  constructor(maps, segs = 340, sides = 18, lite = false) {
    this.n = segs;
    this.m = sides;
    this.lite = lite;
    this.pts = Array.from({ length: segs + 1 }, () => new THREE.Vector3());
    const geo = new THREE.BufferGeometry();
    const vc = (segs + 1) * (sides + 1);
    geo.setAttribute(
      "position",
      new THREE.BufferAttribute(new Float32Array(vc * 3), 3),
    );
    if (!lite) {
      geo.setAttribute(
        "normal",
        new THREE.BufferAttribute(new Float32Array(vc * 3), 3),
      );
      geo.setAttribute(
        "uv",
        new THREE.BufferAttribute(new Float32Array(vc * 2), 2),
      );
    }
    const idx = [];
    for (let i = 0; i < segs; i++)
      for (let j = 0; j < sides; j++) {
        const a = i * (sides + 1) + j,
          b = a + 1,
          c = a + sides + 1,
          d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    geo.setIndex(idx);
    const mat = lite
      ? new THREE.MeshBasicMaterial({
          color: 0x2a1c0c,
          transparent: true,
          opacity: 0.1,
          depthWrite: false,
        })
      : new THREE.MeshPhysicalMaterial({
          map: maps.map,
          bumpMap: maps.bump,
          bumpScale: 2.2,
          color: 0xffffff,
          roughness: 0.92,
          metalness: 0,
          sheen: 0.9,
          sheenRoughness: 0.55,
          sheenColor: new THREE.Color(0xf4deb0),
          envMapIntensity: 0.85,
        });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.radius = 0.017;
    this._t = new THREE.Vector3();
    this._n = new THREE.Vector3();
    this._b = new THREE.Vector3();
    this._z = new THREE.Vector3(0, 0, 1);
  }
  update(radiusScale = 1) {
    const { n, m, pts, lite } = this,
      g = this.mesh.geometry,
      pos = g.attributes.position,
      uv = lite ? null : g.attributes.uv;
    const t = this._t,
      nn = this._n,
      bb = this._b,
      up = this._z,
      R = this.radius * radiusScale;
    let len = 0;
    for (let i = 0; i <= n; i++) {
      const a = pts[Math.max(0, i - 1)],
        b = pts[Math.min(n, i + 1)];
      t.copy(b).sub(a).normalize();
      nn.crossVectors(t, up);
      if (nn.lengthSq() < 1e-6) nn.set(1, 0, 0);
      nn.normalize();
      bb.crossVectors(t, nn).normalize();
      if (i) len += pts[i].distanceTo(pts[i - 1]);
      const tw = (len / ROPE_LAY) * Math.PI * 2;
      for (let j = 0; j <= m; j++) {
        const ang = (j / m) * Math.PI * 2,
          k = i * (m + 1) + j;
        const rr = R * (lite ? 1 : 1 + 0.17 * Math.cos(3 * (ang - tw))),
          cx = Math.cos(ang),
          sy = Math.sin(ang);
        pos.setXYZ(
          k,
          pts[i].x + (nn.x * cx + bb.x * sy) * rr,
          pts[i].y + (nn.y * cx + bb.y * sy) * rr,
          pts[i].z + (nn.z * cx + bb.z * sy) * rr,
        );
        if (uv) uv.setXY(k, (ang - tw) / (Math.PI * 2), len / 0.3);
      }
    }
    pos.needsUpdate = true;
    if (!lite) {
      uv.needsUpdate = true;
      g.computeVertexNormals();
      const nor = g.attributes.normal; // the seam is made of duplicated vertices: give both copies the same (averaged) normal so no line shows
      for (let i = 0; i <= n; i++) {
        const a = i * (m + 1),
          b = a + m,
          x = nor.getX(a) + nor.getX(b),
          y = nor.getY(a) + nor.getY(b),
          z = nor.getZ(a) + nor.getZ(b),
          l = Math.hypot(x, y, z) || 1;
        nor.setXYZ(a, x / l, y / l, z / l);
        nor.setXYZ(b, x / l, y / l, z / l);
      }
      nor.needsUpdate = true;
    }
  }
}

// ---------------------------------------------------------------------------------------------------
// Tower layers: one shader for sky / tower / leaves with depth-of-field blur and the pendulum "wiper" mask.
// The mask works in the plane of the clock (everything is projected along the camera ray onto it), so the cut
// line always lines up with the rope and the clock on screen, whatever depth the layer sits at.
// ---------------------------------------------------------------------------------------------------
const planeVS = `varying vec2 vUv; varying vec3 vW; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
const planeFS = `
  uniform sampler2D uMap; uniform vec2 uTexel; uniform float uBlur; uniform vec2 uPivot; uniform vec3 uWipe; uniform vec3 uCam; uniform float uZc; uniform float uAlpha; uniform float uDark; uniform float uFade;
  varying vec2 vUv; varying vec3 vW;
  vec4 tap(vec2 uv){ return texture2D(uMap, uv); }
  void main(){
    vec3 ray = vW - uCam; float k = (uZc - uCam.z) / (vW.z - uCam.z); vec2 q = uCam.xy + ray.xy * k;   // same point seen on the clock plane
    vec2 d = vec2(q.x - uPivot.x, uPivot.y - q.y); float r = length(d) + 1e-4; float a = atan(d.x, d.y);
    float out_ = max(uWipe.x - a, a - uWipe.y) * r;           // world units still outside the swept sector
    float dw = mix(1000.0, out_, uWipe.z);
    vec4 c = tap(vUv);
    if (uBlur > 0.01) {
      vec2 o = uTexel * uBlur; c *= 0.2;
      c += 0.1*(tap(vUv+vec2(o.x,0.))+tap(vUv-vec2(o.x,0.))+tap(vUv+vec2(0.,o.y))+tap(vUv-vec2(0.,o.y)));
      c += 0.1*(tap(vUv+o)+tap(vUv-o)+tap(vUv+vec2(o.x,-o.y))+tap(vUv+vec2(-o.x,o.y)));
    }
    float fadeA = mix(1.0, 1.0 - smoothstep(0.58, 1.0, length((vUv - 0.5) * 2.0)), uFade);   // soft oval: the photo melts into the page
    float alpha = c.a * smoothstep(0.0, 0.16, dw) * uAlpha * fadeA;
    float shade = mix(0.42, 1.0, smoothstep(0.0, 0.75, dw));           // shadow thrown by the sweeping clock
    vec3 col = c.rgb * shade * (1.0 - uDark);
    col += vec3(1.0, 0.92, 0.78) * exp(-dw * 30.0) * 0.55 * uWipe.z;  // bright cut line on the sweep edge
    gl_FragColor = vec4(col, alpha);
    #include <colorspace_fragment>
  }`;

// The photograph. Same oval feather as before, but the tower is cut out with a mask derived from the photograph itself: the sky and foliage
// (everything that is not the tower) dissolve with a noisy, wind-biased threshold map while particles carry the dissolved pixels away.
const photoFS = `
  uniform sampler2D uMap; uniform sampler2D uMask; uniform sampler2D uThr; uniform float uDust; uniform float uDark; uniform float uAlpha; uniform float uBlur; uniform vec2 uTexel;
  varying vec2 vUv;
  void main(){
    vec4 c = texture2D(uMap, vUv);
    float m = 0.0;   // nothing is protected any more: the tower crumbles like the sky and foliage (the clock is a separate 3D object)
    float t = uDust * 1.34 - texture2D(uThr, vUv).r;                     // > 0: this pixel has started to crumble
    float gone = smoothstep(0.0, 0.34, t);
    float edge = smoothstep(-0.03, 0.03, t) * (1.0 - smoothstep(0.03, 0.2, t));
    float oval = 1.0 - smoothstep(0.58, 1.0, length((vUv - 0.5) * 2.0));
    float a = clamp(oval, 0.0, 1.0) * (1.0 - gone) * uAlpha;
    vec3 col = mix(c.rgb, vec3(0.74, 0.66, 0.52), edge * 0.6);      // crumbling pixels bleach toward warm dust
    gl_FragColor = vec4(col * (1.0 - uDark), a);
    #include <colorspace_fragment>
  }`;
// Dust particles: one per sampled pixel of the sky / foliage, coloured from that pixel. Each is released when the pixel's own threshold is
// reached (same value as the shader), then is carried off by the wind: it drifts right and up, swirls, shrinks and fades.
const dustVS = `
  attribute vec3 aCol; attribute float aThr; attribute float aSeed; uniform float uDust; uniform float uScale; varying vec3 vCol; varying float vA;
  void main(){
    float k = clamp((uDust * 1.34 - aThr) / 0.34, 0.0, 1.0);
    vec3 p = position;
    vec3 wind = vec3(6.5, 2.4, 1.8) * (0.45 + aSeed);
    p += wind * k * k;
    p.x += sin(k * 6.0 + aSeed * 20.0) * 0.55 * k;
    p.y += cos(k * 5.0 + aSeed * 13.0) * 0.45 * k + 0.7 * k * k;
    p.z += (aSeed - 0.5) * 3.4 * k;
    vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
    vA = step(0.002, k) * (1.0 - smoothstep(0.55, 1.0, k)) * smoothstep(0.0, 0.07, k);
    gl_PointSize = max(1.0, uScale * (0.07 + 0.09 * aSeed) * (1.0 - 0.45 * k) / -mv.z);
    vCol = mix(aCol, vec3(0.74, 0.66, 0.52), 0.4 * k);
  }`;
const dustFS = `
  varying vec3 vCol; varying float vA;
  void main(){
    float d = length(gl_PointCoord - 0.5); float a = vA * smoothstep(0.5, 0.12, d); if (a < 0.01) discard;
    gl_FragColor = vec4(vCol, a);
    #include <colorspace_fragment>
  }`;
// One vertical slice of the heading, riding the carousel ring.
const stripVS = `uniform vec2 uRect; varying vec2 vUv; void main(){ vUv = vec2(uRect.x + uv.x * uRect.y, uv.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const stripFS = `
  uniform sampler2D uMap; uniform float uShade; uniform float uAlpha; varying vec2 vUv;
  void main(){
    vec4 c = texture2D(uMap, vUv);
    gl_FragColor = vec4(c.rgb * uShade, c.a * uAlpha);
    #include <colorspace_fragment>
  }`;

// ---------------------------------------------------------------------------------------------------
export function createEduClock(pageEl, opts = {}) {
  const canvas = document.createElement("canvas");
  canvas.className = "edu-fx";
  canvas.setAttribute("aria-hidden", "true");
  Object.assign(canvas.style, {
    position: "absolute",
    inset: "0",
    width: "100%",
    height: "100%",
    zIndex: "6",
    pointerEvents: "none",
    display: "block",
  });
  pageEl.appendChild(canvas);

  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: "high-performance",
  });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  const scene = new THREE.Scene();
  const scrs = [...pageEl.querySelectorAll(".edu-scr")].map((el) => ({
    el,
    host: el.parentElement,
  }));
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.75;
  const camera = new THREE.PerspectiveCamera(30, 1.6, 0.1, 200);

  // lights
  const key = new THREE.DirectionalLight(0xffe3bd, 2.4);
  key.position.set(-3, 4, 6);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x9fbfff, 1.3);
  rim.position.set(4, 2, -3);
  scene.add(rim);
  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x3a2a22, 0.55));

  // tower layers
  const loader = new THREE.TextureLoader();
  const tex = {};
  const planeUniforms = {
    uPivot: { value: new THREE.Vector2() },
    uWipe: { value: new THREE.Vector3(0, 0, 0) },
    uCam: { value: new THREE.Vector3() },
    uZc: { value: 10 },
  };
  const ready = { n: 0 };
  const mkMat = (map, texel, fade) =>
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: planeVS,
      fragmentShader: planeFS,
      uniforms: {
        uMap: { value: map },
        uTexel: { value: texel },
        uBlur: { value: 0 },
        uAlpha: { value: 1 },
        uDark: { value: 0 },
        uFade: { value: fade },
        ...planeUniforms,
      },
    });
  // opaque cover in the page colour; it hides the first slide until the pendulum sweeps it away
  const coverCv = document.createElement("canvas");
  coverCv.width = coverCv.height = 4;
  {
    const g = coverCv.getContext("2d");
    g.fillStyle = CFG.layout.frontBg;
    g.fillRect(0, 0, 4, 4);
  }
  const pageTex = new THREE.CanvasTexture(coverCv);
  pageTex.colorSpace = THREE.SRGBColorSpace;
  ready.n++;
  const cover = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    mkMat(pageTex, new THREE.Vector2(0.25, 0.25), 0),
  );
  cover.renderOrder = 0;
  cover.userData.blurK = 0;
  scene.add(cover);
  // the photograph, feathered into a soft oval so it melts into the page (no rectangle)
  // dissolve threshold map (low = crumbles first); the very same function drives the particles below
  const TW = 128,
    TH = 171,
    thrCv = document.createElement("canvas");
  thrCv.width = TW;
  thrCv.height = TH;
  {
    const g = thrCv.getContext("2d"),
      im = g.createImageData(TW, TH);
    for (let y = 0; y < TH; y++)
      for (let x = 0; x < TW; x++) {
        const v = Math.round(
            255 * dustThreshold((x + 0.5) / TW, 1 - (y + 0.5) / TH),
          ),
          k = (y * TW + x) * 4;
        im.data[k] = im.data[k + 1] = im.data[k + 2] = v;
        im.data[k + 3] = 255;
      }
    g.putImageData(im, 0, 0);
  }
  const thrTex = new THREE.CanvasTexture(thrCv);
  thrTex.minFilter = thrTex.magFilter = THREE.LinearFilter;
  thrTex.generateMipmaps = false;
  const maskTex = loader.load(CFG.assets.mask, () => {
    buildDust();
  });
  maskTex.anisotropy = 4;
  const fgTex = loader.load(CFG.assets.photo, () => {
    ready.n++;
    buildDust();
  });
  fgTex.colorSpace = THREE.SRGBColorSpace;
  fgTex.anisotropy = 8;
  const photoMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: planeVS,
    fragmentShader: photoFS,
    uniforms: {
      uMap: { value: fgTex },
      uMask: { value: maskTex },
      uThr: { value: thrTex },
      uDust: { value: 0 },
      uDark: { value: 0 },
      uAlpha: { value: 1 },
      uBlur: { value: 0 },
      uTexel: { value: new THREE.Vector2(1 / CFG.plate.w, 1 / CFG.plate.h) },
    },
  });
  const fg = new THREE.Mesh(new THREE.PlaneGeometry(PW, PH), photoMat);
  fg.renderOrder = 1;
  fg.userData.blurK = 0;
  scene.add(fg);
  // dust: particles sampled from the sky / foliage pixels (everything outside the tower mask), coloured by the photograph
  const dustMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: dustVS,
    fragmentShader: dustFS,
    uniforms: { uDust: { value: 0 }, uScale: { value: 600 } },
  });
  let dust = null;
  function buildDust() {
    if (
      dust ||
      !fgTex.image ||
      !maskTex.image ||
      !fgTex.image.width ||
      !maskTex.image.width
    )
      return;
    try {
      const iw = fgTex.image.width,
        ih = fgTex.image.height,
        grab = (img) => {
          const c = document.createElement("canvas");
          c.width = iw;
          c.height = ih;
          const g = c.getContext("2d", { willReadFrequently: true });
          g.drawImage(img, 0, 0, iw, ih);
          return g.getImageData(0, 0, iw, ih).data;
        };
      const ph_ = grab(fgTex.image),
        mk_ = grab(maskTex.image),
        N =
          innerWidth / innerHeight < 0.9
            ? CFG.dust.countMobile
            : CFG.dust.count;
      const pos = new Float32Array(N * 3),
        col = new Float32Array(N * 3),
        thr = new Float32Array(N),
        seed = new Float32Array(N);
      let n = 0,
        guard = 0;
      while (n < N && guard++ < N * 40) {
        const px = Math.floor(Math.random() * iw),
          py = Math.floor(Math.random() * ih),
          k = (py * iw + px) * 4;
        const u = (px + 0.5) / iw,
          v = 1 - (py + 0.5) / ih,
          r = Math.hypot((u - 0.5) * 2, (v - 0.5) * 2);
        if (
          Math.hypot(px - CFG.plate.clockPx[0], py - CFG.plate.clockPx[1]) <
            CFG.plate.unit * 0.56 ||
          Math.random() > 1 - Math.min(1, Math.max(0, (r - 0.58) / 0.42)) ** 1.5
        )
          continue; // inside the clock bay (the clock stays), or in the feathered edge of the oval
        pos[n * 3] = (u - 0.5) * PW;
        pos[n * 3 + 1] = (v - 0.5) * PH;
        pos[n * 3 + 2] = 0.01;
        for (let c = 0; c < 3; c++)
          col[n * 3 + c] = Math.pow(ph_[k + c] / 255, 2.2); // sRGB -> linear
        thr[n] = dustThreshold(u, v);
        seed[n] = Math.random();
        n++;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute(
        "position",
        new THREE.BufferAttribute(pos.subarray(0, n * 3), 3),
      );
      geo.setAttribute(
        "aCol",
        new THREE.BufferAttribute(col.subarray(0, n * 3), 3),
      );
      geo.setAttribute(
        "aThr",
        new THREE.BufferAttribute(thr.subarray(0, n), 1),
      );
      geo.setAttribute(
        "aSeed",
        new THREE.BufferAttribute(seed.subarray(0, n), 1),
      );
      dust = new THREE.Points(geo, dustMat);
      dust.frustumCulled = false;
      dust.renderOrder = 2.5;
      dust.visible = false;
      scene.add(dust);
    } catch (e) {
      console.warn("dust particles unavailable:", e);
    }
  }
  // the heading block ("EDUCATION." / subtitle / first school), drawn once to a texture
  const titleCv = document.createElement("canvas");
  const titleScale = Math.min(
    2,
    Math.floor(renderer.capabilities.maxTextureSize / 2048),
  );
  titleCv.width = 2048 * titleScale;
  titleCv.height = 1024 * titleScale;
  const titleTex = new THREE.CanvasTexture(titleCv);
  titleTex.colorSpace = THREE.SRGBColorSpace;
  titleTex.anisotropy = 4;
  const paintFront = () => {
    const g = titleCv.getContext("2d"),
      root = getComputedStyle(document.documentElement);
    const head =
      (root.getPropertyValue("--head") || "").trim() ||
      "'Cabinet Grotesk','Raleway','Inter',system-ui,sans-serif";
    const mono =
      (root.getPropertyValue("--mono") || "").trim() ||
      "ui-monospace,'SF Mono',Menlo,Consolas,monospace";
    const sans = "'Inter','Helvetica Neue',Arial,sans-serif";
    const first = pageEl.querySelector(".edu-slide"),
      h2 = first && first.querySelector("h2");
    const school = (
      (h2 &&
        h2.innerHTML.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, "")) ||
      "Madras Christian College"
    )
      .replace(/\s+/g, " ")
      .trim();
    const texts = first
      ? [...first.querySelectorAll("*")]
          .filter((e) => !e.children.length)
          .map((e) => e.textContent.trim())
          .filter(Boolean)
      : [];
    const degree =
      texts.find(
        (t) => t !== school && !/^education/i.test(t) && t.length > 3,
      ) || "Bachelor of Commerce (B.Com)";
    const words = school.split(" "),
      cut = Math.ceil(words.length / 2),
      l1 = words.slice(0, cut).join(" "),
      l2 = words.slice(cut).join(" ");
    const sp = (v) => {
      if ("letterSpacing" in g) g.letterSpacing = v;
    };
    g.setTransform(titleScale, 0, 0, titleScale, 0, 0);
    g.clearRect(0, 0, 2048, 1024);
    g.textBaseline = "middle";
    g.textAlign = "left";
    g.fillStyle = "#8d8d8d";
    g.font = `500 31px ${mono}`;
    sp("7px");
    g.fillText("04 \u00b7 ACADEMIC JOURNEY", 8, 40);
    g.fillStyle = "#1d1d1d";
    let fs = 280;
    g.font = `800 ${fs}px ${head}`;
    sp("-8px");
    fs *= 1650 / Math.max(1, g.measureText("EDUCATION.").width);
    g.font = `800 ${fs}px ${head}`;
    g.fillText("EDUCATION.", 0, 250);
    g.fillStyle = "#8a8a8a";
    g.font = `300 92px ${sans}`;
    sp("-2px");
    g.fillText("Where the journey began.", 8, 462);
    g.fillStyle = "#dcdcdc";
    g.fillRect(8, 640, 155, 3);
    // graduation-cap tile
    g.save();
    g.shadowColor = "rgba(0,0,0,.15)";
    g.shadowBlur = 36;
    g.shadowOffsetY = 10;
    g.fillStyle = "#ffffff";
    g.beginPath();
    g.roundRect ? g.roundRect(8, 790, 170, 170, 40) : g.rect(8, 790, 170, 170);
    g.fill();
    g.restore();
    g.strokeStyle = "#a3191f";
    g.lineWidth = 7;
    g.lineJoin = "round";
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(93, 836);
    g.lineTo(147, 863);
    g.lineTo(93, 890);
    g.lineTo(39, 863);
    g.closePath();
    g.stroke();
    g.beginPath();
    g.moveTo(65, 880);
    g.lineTo(65, 904);
    g.quadraticCurveTo(93, 924, 121, 904);
    g.lineTo(121, 880);
    g.stroke();
    g.beginPath();
    g.moveTo(147, 863);
    g.lineTo(147, 898);
    g.stroke();
    g.fillStyle = "#1d1d1d";
    g.font = `800 62px ${head}`;
    sp("-1px");
    g.fillText(l1, 250, l2 ? 826 : 850);
    if (l2) g.fillText(l2, 250, 894);
    g.fillStyle = "#8a8a8a";
    g.font = `400 45px ${sans}`;
    sp("0px");
    g.fillText(degree, 250, l2 ? 970 : 930);
    titleTex.needsUpdate = true;
    ready.n++;
  };
  (document.fonts && document.fonts.ready
    ? document.fonts.ready
    : Promise.resolve()
  ).then(paintFront);
  const title = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    mkMat(
      titleTex,
      new THREE.Vector2(1 / titleCv.width, 1 / titleCv.height),
      0,
    ),
  );
  title.renderOrder = 1;
  title.userData.blurK = 0;
  scene.add(title);
  const planes = [cover, fg, title];
  // the same heading, cut into vertical slices that ride the 3D carousel ring (see ringStrip in edu-motion.js)
  const NS = CFG.ring.strips,
    stripGeo = new THREE.PlaneGeometry(1, 1);
  const strips = Array.from({ length: NS }, (_, k) => {
    const m = new THREE.Mesh(
      stripGeo,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        vertexShader: stripVS,
        fragmentShader: stripFS,
        uniforms: {
          uMap: { value: titleTex },
          uRect: {
            value: new THREE.Vector2(
              Math.max(0, k / NS - (0.5 / 2048) * 3),
              1 / NS + 6 / 2048,
            ),
          },
          uShade: { value: 1 },
          uAlpha: { value: 1 },
        },
      }),
    );
    m.visible = false;
    scene.add(m);
    return m;
  });

  // contact shadow of the clock on the tower while it is being pulled out
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 1.5),
    new THREE.MeshBasicMaterial({
      map: radialTexture("rgba(0,0,0,.62)", "rgba(0,0,0,0)"),
      transparent: true,
      depthWrite: false,
    }),
  );
  shadow.renderOrder = 3;
  scene.add(shadow);
  // the front page is one "card": cover + photo + heading + clock-bay shadow, plus a soft shadow cast above its top edge
  const edgeCv = document.createElement("canvas");
  edgeCv.width = 4;
  edgeCv.height = 256;
  {
    const g = edgeCv.getContext("2d"),
      gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, "rgba(40,28,10,0)");
    gr.addColorStop(0.7, "rgba(40,28,10,.16)");
    gr.addColorStop(1, "rgba(40,28,10,.34)");
    g.fillStyle = gr;
    g.fillRect(0, 0, 4, 256);
  }
  const edgeShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(edgeCv),
      transparent: true,
      depthWrite: false,
    }),
  );
  edgeShadow.renderOrder = 0;
  const card = new THREE.Group();
  scene.add(card);
  card.add(cover, fg, title, shadow, edgeShadow);

  // clock, ghosts (motion trails), rope + hook
  const dialTex = loader.load(CFG.assets.dial, () => {
    drawGhost();
    ready.n++;
  });
  dialTex.colorSpace = THREE.SRGBColorSpace;
  dialTex.anisotropy = 8;
  const clock = buildClock(dialTex);
  scene.add(clock);
  const ghostCv = document.createElement("canvas");
  ghostCv.width = ghostCv.height = 512;
  const ghostTex = new THREE.CanvasTexture(ghostCv);
  ghostTex.colorSpace = THREE.SRGBColorSpace;
  const drawGhost = () => {
    const g = ghostCv.getContext("2d");
    g.fillStyle = "#25221f";
    g.beginPath();
    g.arc(256, 256, 256, 0, 7);
    g.fill();
    g.drawImage(dialTex.image, 256 - 218, 256 - 218, 436, 436);
    ghostTex.needsUpdate = true;
  };
  const ghosts = [0, 1, 2].map(() => {
    const m = new THREE.Mesh(
      new THREE.CircleGeometry(0.5, 64),
      new THREE.MeshBasicMaterial({
        map: ghostTex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    );
    m.visible = false;
    m.renderOrder = 5;
    scene.add(m);
    return m;
  });
  const rope = new Rope(ropeMaps());
  scene.add(rope.mesh);
  const ropeShadow = new Rope(null, 340, 8, true);
  ropeShadow.mesh.renderOrder = 2;
  scene.add(ropeShadow.mesh); // soft shadow the rope throws on the page below it
  const brass = new THREE.MeshStandardMaterial({
    color: 0xb08a4a,
    metalness: 0.95,
    roughness: 0.28,
    envMapIntensity: 1.3,
  });
  const hook = new THREE.Mesh(
    new THREE.TorusGeometry(0.044, 0.009, 14, 40),
    brass,
  );
  hook.rotation.y = Math.PI / 2;
  scene.add(hook); // ring at the rope end, linked through the eyelet
  // the rope is spliced round the ring: a whipped collar of the same rope material just above it
  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.02, 0.1, 20),
    rope.mesh.material,
  );
  scene.add(collar);
  const collarBand = new THREE.Mesh(
    new THREE.TorusGeometry(0.022, 0.006, 8, 24),
    new THREE.MeshStandardMaterial({ color: 0x3b2a16, roughness: 0.9 }),
  );
  scene.add(collarBand);

  // pendulum geometry
  const P = new THREE.Vector3(BAY[0], CFG.yRest + CFG.L, 10); // pivot, far above the top of the screen
  const sw = CFG.swing;
  let swA = sw.A; // release angle for this aspect ratio (updated every frame)
  const theta = (tau) =>
    tau <= 0 ? swA : swA * Math.exp(-sw.zeta * tau) * Math.cos(sw.omega * tau);
  const thetaDot = (tau) =>
    tau <= 0
      ? 0
      : -swA *
        Math.exp(-sw.zeta * tau) *
        (sw.omega * Math.sin(sw.omega * tau) +
          sw.zeta * Math.cos(sw.omega * tau));
  const W1 = 2 * Math.PI * 1.7,
    W2 = 2 * Math.PI * 3.6;
  const ropeModes = (tau) => {
    // standing waves excited when the rope snaps taut: [a1, v1, a2, v2]
    if (tau <= 0) return [0, 0, 0, 0];
    const e1 = 0.22 * Math.exp(-1.6 * tau),
      p1 = W1 * tau,
      e2 = 0.075 * Math.exp(-2.6 * tau),
      p2 = W2 * tau + 1.0;
    return [
      e1 * Math.cos(p1),
      e1 * (-1.6 * Math.cos(p1) - W1 * Math.sin(p1)),
      e2 * Math.cos(p2),
      e2 * (-2.6 * Math.cos(p2) - W2 * Math.sin(p2)),
    ];
  };

  // live simulation state (used after the hand-over; follows the analytic motion before it)
  const simS = {
    th: 0,
    om: 0,
    a1: 0,
    v1: 0,
    a2: 0,
    v2: 0,
    yaw: 0,
    yv: 0,
    live: false,
    last: performance.now(),
  };
  const ptr = { x: 0, y: 0, vx: 0, vy: 0, has: false, t: 0 };
  const onMove = (e) => {
    if (e.pointerType === "touch") return;
    const r = canvas.getBoundingClientRect();
    const nx = ((e.clientX - r.left) / r.width) * 2 - 1,
      ny = -(((e.clientY - r.top) / r.height) * 2 - 1);
    const now = performance.now();
    const dt = Math.max(8, now - ptr.t) / 1000;
    if (ptr.has) {
      ptr.vx = lerp(ptr.vx, (nx - ptr.x) / dt, 0.5);
      ptr.vy = lerp(ptr.vy, (ny - ptr.y) / dt, 0.5);
    }
    ptr.x = nx;
    ptr.y = ny;
    ptr.has = true;
    ptr.t = now;
  };
  addEventListener("pointermove", onMove, { passive: true });

  let grab = null;
  let W = 1,
    H = 1,
    asp = 1.6,
    progress = 0,
    forced = null,
    active = false,
    raf = 0,
    lastFrame = 0;
  const tmp = new THREE.Vector3(),
    eyeW = new THREE.Vector3(),
    Atop = new THREE.Vector3(),
    Bv = new THREE.Vector3(),
    nPerpV = new THREE.Vector3(),
    ropeDir = new THREE.Vector3(),
    UP = new THREE.Vector3(0, 1, 0),
    Z_AXIS = new THREE.Vector3(0, 0, 1);

  function beginTouch(x, y) {
    if (!active || !api.last?.live) return false;
    const r = canvas.getBoundingClientRect();
    const c = clock.position.clone().project(camera);
    const edge = clock.position
      .clone()
      .add(new THREE.Vector3(0.65, 0, 0))
      .project(camera);
    const cx = r.left + ((c.x + 1) * r.width) / 2;
    const cy = r.top + ((1 - c.y) * r.height) / 2;
    const radius = Math.max(36, (Math.abs(edge.x - c.x) * r.width) / 2 + 12);
    if (Math.hypot(x - cx, y - cy) > radius) return false;
    grab = {
      x,
      angle: simS.th,
      target: simS.th,
      velocity: 0,
      time: performance.now(),
    };
    ptr.has = false;
    return true;
  }
  function moveTouch(x) {
    if (!grab) return;
    const now = performance.now();
    const target = clamp(
      grab.angle + ((x - grab.x) / Math.max(1, W)) * 0.65,
      -0.48,
      0.48,
    );
    grab.velocity = clamp(
      (target - grab.target) / Math.max(0.016, (now - grab.time) / 1000),
      -2,
      2,
    );
    grab.target = target;
    grab.time = now;
  }
  function endTouch(cancel = false) {
    if (!grab) return;
    simS.om = cancel || performance.now() - grab.time > 100 ? 0 : grab.velocity;
    grab = null;
    ptr.has = false;
  }

  function resize() {
    W = pageEl.clientWidth || innerWidth;
    H = pageEl.clientHeight || innerHeight;
    asp = W / H;
    const dpr = Math.min(
      devicePixelRatio || 1,
      3,
      Math.sqrt(8000000 / (W * H)),
      renderer.capabilities.maxTextureSize / Math.max(W, H),
    );
    renderer.setPixelRatio(dpr);
    renderer.setSize(W, H, false);
    camera.aspect = asp;
    camera.updateProjectionMatrix();
  }
  resize();
  addEventListener("resize", resize);

  // ---- one frame ------------------------------------------------------------------------------------
  function frame(dt) {
    const p = forced != null ? forced : progress,
      T = CFG.T,
      mobile = asp < 0.9;
    const X0 = BAY[0],
      Y0 = BAY[1];
    // Layout. The camera never zooms: it looks at the whole tower from a fixed distance. The clock is the thing that moves toward it.
    const hvS = mobile ? 7.4 : 4.0,
      dS = hvS / TAN; // visible height at the clock plane when it hangs
    const Lm = mobile ? CFG.layout.mobile : CFG.layout;
    const hvP = PH / Lm.photoH,
      vwP = hvP * asp; // visible size at the photo plane (photo fills photoH of the page height)
    const D0 = hvP / TAN,
      zc = D0 - dS; // camera distance; clock plane sits dS in front of the camera
    const tx0 = -(Lm.photoX - 0.5) * vwP,
      ty0 = (Lm.photoY - 0.5) * hvP; // camera centre: puts the photo where the layout wants it
    // the tower (and with it the clock bay) slides from the right-hand corner to the centre of the page: the camera pans, nothing zooms
    const txM = lerp(tx0, 0, ioc(ph(T.move, p)));
    const fx = 0.5 + (X0 - txM) / vwP; // where the clock bay appears on screen
    P.set(0, CFG.yRest + CFG.L, zc);
    planeUniforms.uZc.value = zc; // the rope hangs from the middle of the page
    // The rope is caught on the RIGHT: it hangs tilted at the release angle, the clock is hooked there and swings back across the page.
    swA = Math.min(0.34, (1.32 * ((hvS * asp) / 2)) / CFG.L); // big enough that the clock leaves the screen at both ends of every swipe
    const dirA = [Math.sin(swA), -Math.cos(swA)],
      sHold = CFG.L - CFG.hold;
    const xHold = P.x + dirA[0] * sHold,
      yHold = P.y + dirA[1] * sHold; // where the hook latches on; the clock keeps falling along the rope from there until it is taut
    const fin = mobile ? CFG.finalMobile : CFG.final;
    const tau = (p - T.swing0) * sw.K;

    // ---- clock pose ----
    let cx = X0,
      cy = Y0,
      cz = 0.03,
      yaw = 0,
      pitch = 0,
      roll = 0,
      vel = [0, 0],
      th = swA,
      om = 0,
      stretch = 0,
      slack = 0,
      jerk = 0;
    // The clock stays in its bay inside the tower until the fall starts. Then it drops out of the wall: gravity pulls it down and toward the viewer,
    // it tumbles a little, and its eyelet arrives at the waiting hook.
    const fu = ph(T.fall, p),
      e2 = fu;
    // While the tower crumbles the clock comes forward out of the wall (it stays exactly over its bay on screen) so it is big enough to read when it drops.
    const syB0 = 0.5 - (Y0 - ty0) / hvP,
      zPre = lerp(0.03, zc, 0.62);
    if (p < T.fall[0]) {
      cz = lerp(0.03, zPre, sm(ph([T.dust[0], T.fall[0]], p)));
      const vh0 = TAN * (D0 - cz);
      cx = txM + (fx - 0.5) * vh0 * asp;
      cy = ty0 + (0.5 - syB0) * vh0;
      yaw = 0.05 * Math.sin(p * 40) * sm(ph([T.dust[0], T.fall[0]], p));
    }
    if (p >= T.fall[0]) {
      const gz = fu * fu * fu; // free fall: distance grows with time squared
      cz = lerp(zPre, zc, gz);
      // path planned in SCREEN space (bay -> hook) and projected back at the clock's current depth, so perspective cannot throw it sideways
      const sxB = fx,
        syB = 0.5 - (Y0 - ty0) / hvP,
        sxH = 0.5 + (xHold - txM) / (hvS * asp),
        syH = 0.5 - (yHold - ty0) / hvS;
      const sx = lerp(sxB, sxH, sm(fu)),
        sy = lerp(syB, syH, gz),
        vh = TAN * (D0 - cz);
      cx = txM + (sx - 0.5) * vh * asp;
      cy = ty0 + (0.5 - sy) * vh;
      yaw = 0.55 * Math.sin(Math.PI * fu) + 0.13 * fu;
      pitch = -0.2 * Math.sin(Math.PI * fu);
      roll = swA * sm(fu) + 0.08 * Math.sin(2 * Math.PI * fu);
    }
    const dropU = ph(T.drop, p),
      tugU = ph(T.tug, p);
    if (p >= T.tug[0]) {
      const jolt = 0.03 * Math.sin(Math.PI * tugU) * (1 - dropU);
      cx = xHold - dirA[0] * jolt;
      cy = yHold - dirA[1] * jolt;
      yaw = 0.13;
      pitch = 0;
      roll = swA;
    } // the hook takes the weight: a small jolt
    const dropDur = (T.drop[1] - T.drop[0]) * sw.K;
    let slackAmt = p < T.drop[0] ? CFG.hold : 0; // slack still in the rope
    if (p >= T.drop[0] && tau <= 0) {
      const sd = sHold + CFG.hold * dropU * dropU;
      cx = P.x + dirA[0] * sd;
      cy = P.y + dirA[1] * sd;
      vel = [
        (dirA[0] * 2 * CFG.hold * dropU) / dropDur,
        (dirA[1] * 2 * CFG.hold * dropU) / dropDur,
      ];
      slackAmt = CFG.hold * (1 - dropU * dropU);
      yaw = 0.13 + 0.05 * Math.sin(dropU * 6.0);
      roll = swA;
    }
    const analytic = tau > 0 && p < T.handoff;
    const live = p >= T.handoff;
    if (tau > 0) {
      let L = CFG.L;
      if (analytic) {
        th = theta(tau);
        om = thetaDot(tau);
        const m = ropeModes(tau);
        simS.th = th;
        simS.om = om;
        simS.a1 = m[0];
        simS.v1 = m[1];
        simS.a2 = m[2];
        simS.v2 = m[3];
        simS.live = false;
      } else {
        simS.live = true;
        // live physics: damped pendulum, cursor lean + cursor flicks, rope waves driven by the swing
        const g = sw.omega * sw.omega,
          steps = Math.max(1, Math.round(dt / 0.008)),
          h = dt / steps;
        const vwC = hvS * asp;
        for (let st = 0; st < steps; st++) {
          let lean = 0,
            push = 0;
          if (ptr.has) {
            const pxW = camera.position.x + (ptr.x * vwC) / 2,
              pyW = camera.position.y + (ptr.y * hvS) / 2;
            const dx = pxW - (P.x + CFG.L * Math.sin(simS.th)),
              dy = pyW - (P.y - CFG.L * Math.cos(simS.th));
            lean = clamp(dx * 0.012 * CFG.sim.lean, -0.05, 0.05); // the clock leans toward the cursor
            const close = clamp(1 - Math.hypot(dx, dy) / 1.1); // flick it with the cursor
            push = CFG.sim.cursorImpulse * 0.2 * close * ((ptr.vx * vwC) / 2);
          }
          if (grab) {
            simS.th = grab.target;
            simS.om = 0;
          }
          const acc = grab
            ? 0
            : -g * (Math.sin(simS.th) - Math.sin(lean)) -
              CFG.sim.damping * simS.om +
              push;
          simS.om += acc * h;
          simS.th += simS.om * h;
          simS.v1 +=
            (-W1 * W1 * simS.a1 - 2 * 0.45 * W1 * simS.v1 + 10 * acc) * h;
          simS.a1 += simS.v1 * h;
          simS.v2 +=
            (-W2 * W2 * simS.a2 - 2 * 0.55 * W2 * simS.v2 + 4 * acc) * h;
          simS.a2 += simS.v2 * h;
        }
        th = simS.th;
        om = simS.om;
      }
      stretch = Math.exp(-4.5 * tau) * Math.cos(2 * Math.PI * 2.0 * tau);
      L = CFG.L * (1 + 0.014 * stretch * (analytic ? 1 : 0));
      cx = P.x + L * Math.sin(th);
      cy = P.y - L * Math.cos(th);
      vel = [om * L * Math.cos(th), om * L * Math.sin(th)];
      roll = th;
      yaw = 0.5 * Math.exp(-0.35 * tau) * Math.sin(2.1 * tau + 0.6);
      pitch = 0.07 * Math.sin(1.3 * tau) * Math.exp(-0.2 * tau);
      jerk = Math.exp(-5 * tau);
    }
    clock.position.set(cx, cy, cz);
    clock.rotation.order = "ZXY"; // hang along the rope (Z), then tilt (X) and twist about the clock's own vertical axis (Y)
    clock.rotation.set(pitch, yaw, roll);

    // the hands: slow, smooth, geared 12:1 like the real clock (edu-motion.js)
    const ha = handAngles(ph(T.hands, p));
    clock.userData.minute.rotation.z = -ha.minute;
    clock.userData.hour.rotation.z = -ha.hour;

    // key light drifts across the clock during the pull-out (cinematic lighting)
    key.position.set(lerp(-3.4, 2.2, e2), 3.6 + e2, 6);
    key.intensity = lerp(1.7, 2.6, e2);

    // ---- rope ----
    // The rope is already hanging when the clock starts to fall (lowered from the top of the page earlier, hook swaying at its end). While the clock
    // falls the hook swoops down onto the eyelet and latches; from then on the free end is the eyelet itself.
    const eyeLocal = clock.userData.eyeLocal;
    clock.updateMatrixWorld(true);
    eyeW.copy(eyeLocal).applyMatrix4(clock.matrixWorld);
    const down = sm(ph(T.rope, p)),
      latchRaw = ph(T.latch, p),
      lt = sm(latchRaw),
      tightEnd = latchRaw >= 1;
    const aTop = Atop.set(P.x, P.y, zc);
    const topY = CFG.yRest + 0.5 + hvS * 0.62 + 1.0,
      cA = Math.cos(swA);
    const sHover = lerp((P.y - topY) / cA, sHold - 0.66, down); // distance down the (tilted) rope
    const hoverY = P.y + dirA[1] * sHover,
      hoverX =
        P.x +
        dirA[0] * sHover +
        (0.22 * (1 - down) + 0.05 * down * (1 - lt)) * Math.sin(p * 90);
    const B = tightEnd
      ? Bv.set(eyeW.x, eyeW.y + 0.075, eyeW.z)
      : Bv.set(
          lerp(hoverX, eyeW.x, lt),
          lerp(hoverY, eyeW.y + 0.075, lt),
          lerp(zc, eyeW.z, lt),
        );
    const showRope = p >= T.rope[0] - 0.004;
    rope.mesh.visible =
      ropeShadow.mesh.visible =
      hook.visible =
      collar.visible =
      collarBand.visible =
        showRope;
    if (showRope) {
      // standing waves on the rope: jerk when it snaps taut, drag while swinging, plus the live simulation
      const a1 = tau > 0 ? simS.a1 : 0,
        a2 = tau > 0 ? simS.a2 : 0; // analytic before the hand-over, simulated after (kept in sync above)
      const bow = (-0.75 * om) / sw.omega; // rope trails behind a fast swing
      const lat = (s) =>
        a1 * Math.sin(Math.PI * s) +
        a2 * Math.sin(2 * Math.PI * s) +
        bow * Math.sin(Math.PI * s) * 0.9;
      const nPerp = nPerpV.set(Math.cos(th), Math.sin(th), 0);
      const tension = lt * clamp(1 - slackAmt, 0, 1); // a rope that has not taken the weight yet hangs loose
      // Only the part of the rope that can ever be on screen is built (a fine mesh, so the strands are crisp); it is cut from the straight line pivot -> hook.
      const ropeLen = Math.max(1e-3, aTop.distanceTo(B)),
        visLen = Math.min(ropeLen, hvS * 1.4 + 2.0),
        f0 = 1 - visLen / ropeLen;
      const phase = 1.3 + p * 6;
      for (let i = 0; i <= rope.n; i++) {
        const sl = i / rope.n,
          d = (1 - sl) * visLen,
          sg = f0 + (1 - f0) * sl,
          pt = rope.pts[i]; // d = distance from the hook along the rope, sg = position along the whole rope
        pt.lerpVectors(aTop, B, sg);
        const nat = ropeNatural(sg, slackAmt, tension, 0.7),
          tail = ropeTail(d, slackAmt, tension, phase);
        const l = lat(sg) + nat.lat + tail;
        pt.x += nPerp.x * l;
        pt.y += nPerp.y * l;
        pt.z += nat.depth + 0.03 * l;
        if (!tightEnd)
          pt.x +=
            0.05 *
            Math.sin(sg * 9 + p * 60) *
            Math.sin(Math.PI * sg) *
            (1 - down); // loose end sways while it is lowered
        ropeShadow.pts[i].set(pt.x + 0.07, pt.y - 0.05, pt.z - 0.35);
      }
      const rs = 1 - 0.18 * clamp(jerk * (tau > 0 ? 1 : 0)) - 0.05 * tension; // the rope thins a little when it is jerked taut
      rope.update(rs);
      ropeShadow.update(1.25 * rs);
      hook.position.copy(B);
      hook.rotation.set(0, Math.PI / 2, th);
      const e1 = rope.pts[rope.n],
        e0 = rope.pts[rope.n - 5];
      ropeDir.copy(e0).sub(e1).normalize(); // up the rope from the hook
      collar.position.copy(B).addScaledVector(ropeDir, 0.1);
      collar.quaternion.setFromUnitVectors(UP, ropeDir);
      collarBand.position.copy(B).addScaledVector(ropeDir, 0.035);
      collarBand.quaternion.setFromUnitVectors(Z_AXIS, ropeDir);
    }

    // ---- motion trails ----
    const speed = Math.hypot(vel[0], vel[1]);
    ghosts.forEach((gm, i) => {
      const d = (i + 1) * 0.038,
        op =
          clamp((speed - 0.9) / 3.2) *
          [0.34, 0.2, 0.11][i] *
          (p > T.drop[0] ? 1 : 0);
      gm.visible = op > 0.01;
      if (!gm.visible) return;
      gm.material.opacity = op;
      gm.position.set(cx - vel[0] * d, cy - vel[1] * d, cz - 0.02);
      gm.rotation.set(pitch, yaw, roll - om * d * 0.6, "ZXY");
      gm.rotation.order = "ZXY";
    });

    // ---- the wipes ----
    // Two passes: the first reveals UG (green), the second reveals PG.
    // Each pass is a pure function of the swing angle, so it scrubs both ways. The wipe edge is the rope (plus a little run-ahead at the end of the pass).
    const tauPass = Math.PI / sw.omega,
      NP = 2;
    const uN = [],
      edgeN = [];
    for (let n = 0; n < NP; n++) {
      let u = 0;
      if (p >= T.handoff) u = 1;
      else if (tau > 0) u = clamp((tau - n * tauPass) / tauPass);
      uN.push(u);
      edgeN.push(
        theta(n * tauPass + u * tauPass) +
          (n % 2 === 0 ? -1 : 1) * sw.ext * sm(clamp((u - 0.8) / 0.2)),
      );
    }
    const u1 = uN[0],
      edge1 = edgeN[0];
    planeUniforms.uPivot.value.set(P.x, P.y);
    if (u1 > 0 && u1 < 1) planeUniforms.uWipe.value.set(edge1, 10, 1);
    else planeUniforms.uWipe.value.set(0, 0, 0); // revealed = everything the edge has passed (to its right)
    const screen = uN[1] > 0.5 ? 1 : uN[0] > 0.5 ? 0 : -1; // which education dot is lit (-1: still the empty pages)
    const u2 = uN[1],
      edge2 = edgeN[1];

    // ---- camera ----
    const ePan = ioc(ph(T.pan, p));
    // follow the swinging clock (lagged, partial)
    const tLag = Math.max(0, tau - 0.28),
      thLag = tau <= 0 ? swA : analytic ? theta(tLag) : th;
    const follow =
      clamp((P.x + CFG.L * Math.sin(thLag)) * 0.04, -0.3, 0.3) *
      sm(ph([0.33, T.swing0], p));
    let tx = txM + follow,
      ty = lerp(ty0, 0, ioc(ph(T.dolly, p))),
      camZ = D0;
    // final placement: the clock hangs on the right of the Education layout
    const vwC = hvS * asp;
    const txF = P.x - (fin.x - 0.5) * vwC,
      tyF = CFG.yRest - (0.5 - fin.y) * hvS;
    tx = lerp(tx, txF, ePan);
    ty = lerp(ty, tyF, ePan);
    const drift = 1 - ioc(ph(T.dolly, p));
    camera.position.set(
      tx + Math.sin(p * 7) * 0.05 * drift + jerk * 0.02 * Math.sin(tau * 55),
      ty + Math.cos(p * 5.5) * 0.04 * drift + jerk * 0.02 * Math.cos(tau * 47),
      camZ,
    );
    camera.up.set(Math.sin(-0.03 * th), Math.cos(0.03 * th), 0);
    camera.lookAt(tx, ty, 0);
    planeUniforms.uCam.value.copy(camera.position);

    // the heading block: left side of the page (screen-fixed, on the photo plane)
    const fwFrac = mobile ? 0.86 : 0.4,
      fw = vwP * fwFrac,
      fh = fw / 2,
      fxL = mobile ? 0.07 : 0.065,
      fyC = mobile ? 0.24 : 0.505;
    title.scale.set(fw, fh, 1);
    // ---- the falling card: released together with the clock, accelerates under gravity, tilts, leaves through the bottom ----
    const relT = 0;
    const yf = 0,
      fk = 0; // (the card no longer falls: the pendulum wipes it away)
    const cam = camera.position;
    card.position.set(cam.x + 0.9 * sm(fk) * (hvP / 15), cam.y - yf, 0);
    card.rotation.z = -CFG.fall.tilt * fk * fk * (3 - 2 * fk);
    cover.scale.set(vwP, hvP, 1);
    cover.position.set(0, 0, -0.05); // exactly one page: its top edge shows as it falls
    fg.position.set(-cam.x, -cam.y, 0);
    title.position.set((fxL + fwFrac / 2 - 0.5) * vwP, (0.5 - fyC) * hvP, 0.02);
    // ---- the heading rides a 3D carousel round the tower while the tower slides to the middle ----
    // At rest it is the flat heading above. Once the tower starts to move it is cut into slices that bend and curve along a ring whose axis is
    // behind the tower, swing round its flank and in behind it. Depth is real: slices behind the tower's plane are painted before the tower
    // (so it covers them, and in the end hides them completely), slices in front after it.
    const ringT = ph(T.move, p),
      ringLive = ringT > 0.0005 && ringT < 0.9999 && p < T.drop[0];
    title.visible = ringT <= 0.0005;
    const hx0 = tx0 + (fxL + fwFrac / 2 - 0.5) * vwP,
      y0 = ty0 + 0.04 + (0.5 - fyC) * hvP;
    strips.forEach((m, k) => {
      m.visible = ringLive;
      if (!ringLive) return;
      const q = ((k + 0.5) / strips.length) * 2 - 1,
        r = ringStrip({
          q,
          s: (q * fw) / 2,
          t: ringT,
          hx0,
          y0,
          yEnd: CFG.ring.yEnd,
          Rz: CFG.ring.Rz,
          rFinal: CFG.ring.rFinal,
        });
      m.position.set(r.x, r.y, r.z);
      m.rotation.set(0, r.yaw, 0);
      m.scale.set((fw / strips.length) * r.scale * 1.02, fh * r.scale, 1);
      m.renderOrder = r.behind ? 0.6 : 1.6;
      m.material.uniforms.uShade.value = r.shade;
      m.material.uniforms.uAlpha.value = 1 - sm(ph([0.17, 0.25], p));
    });
    // ---- dust: the sky and foliage around the tower crumble and blow away; the tower (and the clock in it) stays ----
    const dustU = ph(T.dust, p);
    photoMat.uniforms.uDust.value = dustU;
    dustMat.uniforms.uDust.value = dustU;
    dustMat.uniforms.uScale.value = (H * renderer.getPixelRatio()) / TAN;
    if (dust)
      dust.visible = dustU > 0.001 && dustU < 0.999 && p < T.drop[0] + 0.05;
    edgeShadow.scale.set(vwP * 1.4, 1.8, 1);
    edgeShadow.position.set(0, hvP / 2 + 0.9, -0.04);

    const blur = 0.9 * e2; // only a hint, the tower stays sharp: nothing zooms
    planes.forEach((m) => {
      m.material.uniforms.uBlur.value = blur * m.userData.blurK;
      m.material.uniforms.uDark.value = m === fg ? 0.06 * e2 : 0;
    });
    card.visible = u1 < 1; // wiped away by the first pass
    edgeShadow.visible = false;
    shadow.visible = p < T.tug[0] && dustU < 0.999;
    shadow.position.set(X0 + 0.14 * e2 - cam.x, Y0 - 0.14 * e2 - cam.y, 0.012);
    shadow.scale.setScalar(1 + 0.9 * e2);
    shadow.material.opacity =
      0.9 * (1 - 0.65 * e2) * (1 - sm(ph([0.17, 0.295], p)));

    // ---- DOM screens: screen k (k = 1..3) is wiped in over screen k-1 by pass k+1; the cut follows the rope as seen from the camera ----
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
    const toPx = (x, y, z) => {
      tmp.set(x, y, z).project(camera);
      return [(tmp.x * 0.5 + 0.5) * W, (0.5 - tmp.y * 0.5) * H];
    };
    scrs.forEach((sc, k) => {
      if (k === 0) return;
      const u = uN[k],
        edge = edgeN[k];
      sc.host.style.visibility = u > 0 ? "visible" : "hidden";
      if (u >= 1) sc.el.style.clipPath = "none";
      else if (u > 0) {
        const a = toPx(P.x, P.y, zc),
          b = toPx(
            P.x + Math.sin(edge) * CFG.L,
            P.y - Math.cos(edge) * CFG.L,
            zc,
          );
        let dx = b[0] - a[0],
          dy = b[1] - a[1];
        const dl = Math.hypot(dx, dy) || 1;
        dx /= dl;
        dy /= dl;
        const BIG = 9000,
          sg = k % 2 === 1 ? 1 : -1; // odd k: the edge moves right, the LEFT side is new; even k: it moves left, the RIGHT side is new
        const nx = -dy * BIG * sg,
          ny = dx * BIG * sg;
        const q = [
          [a[0] - dx * BIG, a[1] - dy * BIG],
          [a[0] + dx * BIG, a[1] + dy * BIG],
        ];
        sc.el.style.clipPath = `polygon(${q[0][0]}px ${q[0][1]}px, ${q[1][0]}px ${q[1][1]}px, ${q[1][0] + nx}px ${q[1][1] + ny}px, ${q[0][0] + nx}px ${q[0][1] + ny}px)`;
      }
    });
    api.last = {
      p,
      tau,
      th,
      om,
      cx,
      cy,
      tx,
      ty,
      camZ,
      ePan,
      asp,
      W,
      H,
      live,
      u1,
      u2,
      screen,
      edge1,
      edge2,
    };
    renderer.render(scene, camera);
  }

  function loop(now) {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, Math.max(0.001, (now - lastFrame) / 1000));
    lastFrame = now;
    if (!active && forced == null) return;
    frame(dt);
  }
  raf = requestAnimationFrame(loop);

  const api = {
    canvas,
    last: null,
    beginTouch,
    moveTouch,
    endTouch,
    update(p, open) {
      progress = p;
      active = open > 0.001 && p > 0 && p < 1;
      if (!active) {
        simS.live = false;
        endTouch(true);
      }
    },
    force(p) {
      forced = p;
    }, // debugging / screenshots
    rest() {
      simS.th = simS.om = simS.a1 = simS.v1 = simS.a2 = simS.v2 = 0;
    }, // debugging: let the clock hang still
    resize,
    isReady: () => ready.n >= 4,
    dispose() {
      cancelAnimationFrame(raf);
      removeEventListener("pointermove", onMove);
      removeEventListener("resize", resize);
      renderer.dispose();
      canvas.remove();
    },
  };
  if (opts.debug) window.__eduClock = api;
  return api;
}
