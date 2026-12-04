// js/contact-3d.js
// Apple-inspired Contact section: 4 glossy rounded app-icon cubes
// falling in a crisp cascade via independent Rapier3D physics worlds.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

let rapierPromise = null;
function loadRapier() {
  rapierPromise ??=
    import("https://cdn.jsdelivr.net/npm/@dimforge/rapier3d-compat@0.12.0/rapier.es.js").then(
      async (mod) => {
        const RAPIER = mod.default || mod;
        await RAPIER.init();
        return RAPIER;
      },
    );
  return rapierPromise;
}

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function makeContactShadowTexture() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(128, 128, 16, 128, 128, 122);
  g.addColorStop(0, "rgba(15, 20, 30, 0.24)");
  g.addColorStop(0.55, "rgba(15, 20, 30, 0.09)");
  g.addColorStop(1, "rgba(15, 20, 30, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

function drawCapsule(ctx, x1, y1, x2, y2, r, color) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * r;
  const ny = (dx / len) * r;
  const ang = Math.atan2(dy, dx);

  ctx.beginPath();
  ctx.moveTo(x1 + nx, y1 + ny);
  ctx.lineTo(x2 + nx, y2 + ny);
  ctx.arc(x2, y2, r, ang + Math.PI / 2, ang - Math.PI / 2, true);
  ctx.lineTo(x1 - nx, y1 - ny);
  ctx.arc(x1, y1, r, ang - Math.PI / 2, ang + Math.PI / 2, true);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function makeCubeTexture(id, maxAniso) {
  const size = 1536;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");

  const cx = size * 0.5;
  const cy = size * 0.5;

  if (id === "instagram") {
    const base = ctx.createLinearGradient(size * 0.1, size, size * 0.9, 0);
    base.addColorStop(0.0, "#ffdc80");
    base.addColorStop(0.22, "#f77737");
    base.addColorStop(0.5, "#e1306c");
    base.addColorStop(0.76, "#c13584");
    base.addColorStop(1.0, "#405de6");
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, size, size);

    const warmGlow = ctx.createRadialGradient(
      size * 0.28,
      size * 1.02,
      0,
      size * 0.28,
      size * 1.02,
      size * 0.85,
    );
    warmGlow.addColorStop(0.0, "rgba(255, 221, 85, 0.95)");
    warmGlow.addColorStop(0.45, "rgba(255, 84, 62, 0.45)");
    warmGlow.addColorStop(1.0, "rgba(255, 84, 62, 0)");
    ctx.fillStyle = warmGlow;
    ctx.fillRect(0, 0, size, size);

    const topGlow = ctx.createRadialGradient(
      size * 0.14,
      size * 0.08,
      0,
      size * 0.14,
      size * 0.08,
      size * 0.65,
    );
    topGlow.addColorStop(0.0, "rgba(65, 92, 215, 0.78)");
    topGlow.addColorStop(1.0, "rgba(65, 92, 215, 0)");
    ctx.fillStyle = topGlow;
    ctx.fillRect(0, 0, size, size);

    ctx.save();
    ctx.translate(cx, cy);
    const s = size * 0.64;
    ctx.shadowColor = "rgba(55, 10, 40, 0.22)";
    ctx.shadowBlur = size * 0.024;
    ctx.shadowOffsetY = size * 0.012;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = s * 0.105;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    roundRectPath(ctx, -s * 0.5, -s * 0.5, s, s, s * 0.28);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, s * 0.22, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(s * 0.275, -s * 0.275, s * 0.066, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.restore();
  } else if (id === "linkedin") {
    const bg = ctx.createLinearGradient(0, 0, 0, size);
    bg.addColorStop(0, "#2c84ef");
    bg.addColorStop(0.5, "#0a66c2");
    bg.addColorStop(1, "#084b91");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, size, size);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.shadowColor = "rgba(4, 34, 72, 0.22)";
    ctx.shadowBlur = size * 0.024;
    ctx.shadowOffsetY = size * 0.012;
    ctx.fillStyle = "#ffffff";
    ctx.font = `800 ${Math.round(size * 0.56)}px "Cabinet Grotesk", "Inter Tight", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("in", 0, size * 0.03);
    ctx.restore();
  } else if (id === "gmail") {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, size, size);

    ctx.save();
    ctx.translate(cx, cy);
    const w = size * 0.72;
    const h = size * 0.54;
    const r = size * 0.072;
    const xL = -w * 0.42;
    const xR = w * 0.42;
    const yT = -h * 0.36;
    const yB = h * 0.4;
    const yM = h * 0.12;

    drawCapsule(ctx, xL, yB, xL, yT, r, "#4285f4");
    drawCapsule(ctx, xR, yB, xR, yT, r, "#34a853");
    drawCapsule(ctx, xL, yT, xL + r * 0.85, yT + r * 0.65, r, "#c5221f");
    drawCapsule(ctx, 0, yM, xR, yT, r, "#fbbc04");
    drawCapsule(ctx, xL, yT, 0, yM, r, "#ea4335");
    ctx.restore();
  } else if (id === "phone") {
    const bg = ctx.createLinearGradient(0, 0, 0, size);
    bg.addColorStop(0, "#58e86b");
    bg.addColorStop(0.5, "#28cd41");
    bg.addColorStop(1, "#1da432");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, size, size);

    ctx.save();
    ctx.translate(cx, cy);
    const p = size * 0.25;
    ctx.shadowColor = "rgba(10, 80, 22, 0.20)";
    ctx.shadowBlur = size * 0.024;
    ctx.shadowOffsetY = size * 0.012;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(-p * 0.85, -p * 0.92);
    ctx.lineTo(-p * 0.32, -p * 1.02);
    ctx.lineTo(-p * 0.14, -p * 0.48);
    ctx.lineTo(-p * 0.46, -p * 0.22);
    ctx.quadraticCurveTo(-p * 0.18, p * 0.28, p * 0.22, p * 0.48);
    ctx.lineTo(p * 0.48, p * 0.14);
    ctx.lineTo(p * 1.02, p * 0.34);
    ctx.lineTo(p * 0.9, p * 0.88);
    ctx.quadraticCurveTo(p * 0.15, p * 1.15, -p * 0.58, p * 0.42);
    ctx.quadraticCurveTo(-p * 1.15, -p * 0.3, -p * 0.85, -p * 0.92);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.anisotropy = Math.min(16, maxAniso || 8);
  return map;
}

export function createContact3D({ host, data }) {
  if (!host) return null;

  loadRapier().catch(() => {});

  const canvas = host.querySelector("#cntGL");
  const titleEl = host.querySelector(".cnt-title");
  const subEl = host.querySelector(".cnt-sub");
  const kickerEl = host.querySelector(".cnt-kicker");
  const hintEl = host.querySelector(".cnt-hint");
  const toastEl = host.querySelector(".cnt-toast");

  if (kickerEl) kickerEl.textContent = data.kicker || "05 · Contact";
  if (titleEl) titleEl.textContent = data.heading;
  if (subEl) subEl.textContent = data.subheading;

  const CUBE_SIZE = 0.88;
  const CUBE_BEVEL = 0.2;

  let graphicsReady = false;
  let renderer = null;
  let scene = null;
  let pmrem = null;
  let envTex = null;
  let camera = null;
  let sharedGeo = null;
  let floorGeo = null;
  let floorMat = null;
  let contactShadowTex = null;
  const baseCamPos = new THREE.Vector3(0, 5.2, 16.4);
  const baseLookAt = new THREE.Vector3(0, 2.55, 0);

  const cubes = data.items.map((item, idx) => ({
    idx,
    item,
    size: CUBE_SIZE,
    mesh: null,
    shadowMesh: null,
    shadowMat: null,
    world: null,
    eventQueue: null,
    body: null,
    dropped: false,
    settled: false,
    hasBounced: false,
    dropAge: 0,
    hoverAmt: 0,
    hoverLift: 0,
    hoverTiltX: 0,
    hoverTiltZ: 0,
    disposables: [],
  }));

  function ensureGraphics() {
    if (graphicsReady || disposed) return;

    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    scene = new THREE.Scene();
    pmrem = new THREE.PMREMGenerator(renderer);
    envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);

    const hemi = new THREE.HemisphereLight(0xffffff, 0xd8dee9, 0.72);
    scene.add(hemi);

    const amb = new THREE.AmbientLight(0xffffff, 0.26);
    scene.add(amb);

    const keyLight = new THREE.DirectionalLight(0xffffff, 0.85);
    keyLight.position.set(3.8, 12.0, 6.2);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 26;
    keyLight.shadow.camera.left = -6;
    keyLight.shadow.camera.right = 6;
    keyLight.shadow.camera.top = 6;
    keyLight.shadow.camera.bottom = -6;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xf6f8fc, 0.35);
    rimLight.position.set(-5.0, 6.5, -4.5);
    scene.add(rimLight);

    floorGeo = new THREE.PlaneGeometry(32, 32);
    floorGeo.rotateX(-Math.PI / 2);
    floorMat = new THREE.ShadowMaterial({ color: 0x0f141e, opacity: 0.12 });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    contactShadowTex = makeContactShadowTexture();
    const maxAniso = renderer.capabilities.getMaxAnisotropy?.() || 8;
    sharedGeo = new RoundedBoxGeometry(
      CUBE_SIZE,
      CUBE_SIZE,
      CUBE_SIZE,
      6,
      CUBE_BEVEL,
    );

    for (const c of cubes) {
      const map = makeCubeTexture(c.item.id, maxAniso);

      const mat = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map,
        emissive: 0xffffff,
        emissiveMap: map,
        emissiveIntensity: 0.18,
        roughness: 0.14,
        metalness: 0.0,
        clearcoat: 0.85,
        clearcoatRoughness: 0.08,
        envMapIntensity: 0.36,
      });

      const mesh = new THREE.Mesh(sharedGeo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.visible = false;
      mesh.userData.cubeIndex = c.idx;
      scene.add(mesh);

      const shadowGeo = new THREE.PlaneGeometry(
        CUBE_SIZE * 1.9,
        CUBE_SIZE * 1.9,
      );
      shadowGeo.rotateX(-Math.PI / 2);
      const shadowMat = new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
      shadowMesh.position.y = 0.004;
      scene.add(shadowMesh);

      c.mesh = mesh;
      c.shadowMesh = shadowMesh;
      c.shadowMat = shadowMat;
      c.disposables = [map, mat, shadowGeo, shadowMat];
    }

    graphicsReady = true;
    resizeGraphics(curW, curH, true);
  }

  const DESKTOP_SLOTS = [
    {
      x: -2.05,
      z: 0.2,
      euler: [0.1, 0.14, -0.1],
      angVel: [0.24, 0.2, -0.22],
      vx: 0,
    },
    {
      x: -0.68,
      z: -0.18,
      euler: [-0.1, -0.12, 0.1],
      angVel: [-0.22, -0.24, 0.2],
      vx: 0,
    },
    {
      x: 0.68,
      z: 0.22,
      euler: [0.1, 0.1, 0.1],
      angVel: [0.24, -0.2, 0.22],
      vx: 0,
    },
    {
      x: 2.05,
      z: -0.14,
      euler: [-0.1, -0.14, -0.1],
      angVel: [-0.2, 0.22, -0.24],
      vx: 0,
    },
  ];

  const PORTRAIT_SLOTS = [
    {
      x: -0.76,
      z: -0.58,
      euler: [0.1, 0.14, -0.1],
      angVel: [0.22, 0.18, -0.2],
      vx: 0,
    },
    {
      x: 0.76,
      z: -0.52,
      euler: [-0.1, -0.12, 0.1],
      angVel: [-0.2, -0.22, 0.18],
      vx: 0,
    },
    {
      x: -0.76,
      z: 0.6,
      euler: [0.1, 0.1, 0.1],
      angVel: [0.22, -0.18, 0.2],
      vx: 0,
    },
    {
      x: 0.76,
      z: 0.66,
      euler: [-0.1, -0.14, -0.1],
      angVel: [-0.18, 0.2, -0.22],
      vx: 0,
    },
  ];

  let RAPIER = null;
  let physicsReady = false;

  async function ensurePhysics() {
    if (physicsReady) return;
    RAPIER = await loadRapier();
    if (disposed || physicsReady) return;

    for (const c of cubes) {
      // Gravity (-32.0): adjust magnitude to make fall slower/faster
      c.world = new RAPIER.World({ x: 0.0, y: -32.0, z: 0.0 });
      c.eventQueue = new RAPIER.EventQueue(true);

      const groundDesc = RAPIER.ColliderDesc.cuboid(12, 0.5, 12)
        .setTranslation(0, -0.5, 0)
        .setRestitution(0.2)
        .setFriction(0.74);
      c.world.createCollider(groundDesc);
    }
    physicsReady = true;
  }

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2(-9, -9);
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const pointerWorld = new THREE.Vector3(99, 0, 99);

  let curW = 1,
    curH = 1;
  let lastSizedW = 0,
    lastSizedH = 0;
  let active = false;
  let enteringToken = 0;
  let disposed = false;
  let hoveredIdx = -1;
  let shakeTrauma = 0;
  let lastShakeTime = 0;
  let physicsAccum = 0;
  let downPos = null;
  let prevPointer = { x: 0, y: 0 };
  let toastTimer = null;
  let scheduledCalls = [];
  let headingTl = null;

  const tmpPos = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const tmpEuler = new THREE.Euler();
  const liftEuler = new THREE.Euler();
  const liftQuat = new THREE.Quaternion();
  const lookTarget = new THREE.Vector3();
  const localUp = new THREE.Vector3();

  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add("is-on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("is-on"), 3200);
  }

  function triggerAction(item) {
    const val = (item.href || "").trim();
    if (!val) {
      showToast(
        `${item.label} link not configured yet — add your details in js/data.js`,
      );
      return;
    }
    if (item.id === "gmail") {
      location.href = val.startsWith("mailto:") ? val : `mailto:${val}`;
    } else if (item.id === "phone") {
      location.href = val.startsWith("tel:")
        ? val
        : `tel:${val.replace(/\s+/g, "")}`;
    } else {
      window.open(val, "_blank", "noopener,noreferrer");
    }
  }

  function updatePointer(e) {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    ndc.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    ndc.y = -((e.clientY - r.top) / r.height) * 2 + 1;
  }

  function onPointerMove(e) {
    if (!active || !graphicsReady) return;
    updatePointer(e);
  }

  function onPointerLeave() {
    ndc.set(-9, -9);
    hoveredIdx = -1;
    canvas.style.cursor = "default";
  }

  function onPointerDown(e) {
    if (!active || !graphicsReady) return;
    updatePointer(e);
    downPos = { x: e.clientX, y: e.clientY };
  }

  function onPointerUp(e) {
    if (!active || !graphicsReady || !downPos) return;
    const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
    downPos = null;
    if (dist > 10) return;
    updatePointer(e);
    raycaster.setFromCamera(ndc, camera);
    const hitTargets = cubes
      .filter((c) => c.dropped && c.mesh)
      .map((c) => c.mesh);
    const hits = raycaster.intersectObjects(hitTargets, false);
    if (hits.length) {
      const idx = hits[0].object.userData.cubeIndex;
      if (idx != null) triggerAction(cubes[idx].item);
    }
  }

  canvas.addEventListener("pointermove", onPointerMove, { passive: true });
  canvas.addEventListener("pointerleave", onPointerLeave, { passive: true });
  canvas.addEventListener("pointerdown", onPointerDown, { passive: true });
  canvas.addEventListener("pointerup", onPointerUp, { passive: true });

  function resetHeading() {
    headingTl?.kill();
    const targets = [kickerEl, titleEl, subEl, hintEl].filter(Boolean);
    gsap.killTweensOf(targets);
    if (kickerEl) gsap.set(kickerEl, { opacity: 0, y: 14 });
    if (titleEl) gsap.set(titleEl, { opacity: 0, y: 26 });
    if (subEl) gsap.set(subEl, { opacity: 0, y: 18 });
    if (hintEl) gsap.set(hintEl, { opacity: 0, y: 10 });
  }
  resetHeading();

  function revealHeading() {
    headingTl?.kill();
    headingTl = gsap.timeline({ defaults: { ease: "power3.out" } });
    if (kickerEl)
      headingTl.to(kickerEl, { opacity: 1, y: 0, duration: 0.35 }, 0.0);
    if (titleEl)
      headingTl.to(titleEl, { opacity: 1, y: 0, duration: 0.52 }, 0.05);
    if (subEl) headingTl.to(subEl, { opacity: 1, y: 0, duration: 0.45 }, 0.14);
    if (hintEl) headingTl.to(hintEl, { opacity: 1, y: 0, duration: 0.4 }, 0.25);
  }

  function clearCubeBody(c) {
    if (c.body && c.world) {
      c.world.removeRigidBody(c.body);
    }
    c.body = null;
  }

  function dropCube(idx) {
    if (
      !physicsReady ||
      !graphicsReady ||
      !active ||
      disposed ||
      idx < 0 ||
      idx >= cubes.length
    )
      return;
    const c = cubes[idx];
    clearCubeBody(c);

    const aspect = curW / Math.max(1, curH);
    const portrait = aspect < 1;
    const slot = (portrait ? PORTRAIT_SLOTS : DESKTOP_SLOTS)[idx];
    const xSpread = portrait ? 1 : clamp(aspect / 1.55, 0.72, 1.0);
    const jitter = () => (Math.random() - 0.5) * 0.04;

    tmpEuler.set(
      slot.euler[0] + jitter(),
      slot.euler[1] + jitter(),
      slot.euler[2] + jitter(),
    );
    tmpQuat.setFromEuler(tmpEuler);

    // Drop height (7.0 mobile / 6.2 desktop)
    const startY = portrait ? 7.0 : 6.2;
    const rbDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(slot.x * xSpread + jitter(), startY, slot.z + jitter())
      .setRotation({ x: tmpQuat.x, y: tmpQuat.y, z: tmpQuat.z, w: tmpQuat.w })
      .setLinearDamping(0.85)
      .setAngularDamping(1.65);

    const rb = c.world.createRigidBody(rbDesc);
    // Initial downward speed (-3.8)
    rb.setLinvel({ x: slot.vx * xSpread, y: -3.8, z: 0 }, true);
    rb.setAngvel(
      {
        x: slot.angVel[0] + jitter(),
        y: slot.angVel[1] + jitter(),
        z: slot.angVel[2] + jitter(),
      },
      true,
    );

    const half = c.size * 0.5;
    const colDesc = RAPIER.ColliderDesc.cuboid(half, half, half)
      .setDensity(2.4)
      .setRestitution(0.2)
      .setFriction(0.74)
      .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS);
    c.world.createCollider(colDesc, rb);

    c.body = rb;
    c.dropped = true;
    c.settled = false;
    c.hasBounced = false;
    c.dropAge = 0;
    if (c.mesh) c.mesh.visible = true;
  }

  function resetAllCubes() {
    for (const d of scheduledCalls) d.kill();
    scheduledCalls = [];
    for (const c of cubes) {
      clearCubeBody(c);
      c.dropped = false;
      c.settled = false;
      c.hasBounced = false;
      c.dropAge = 0;
      c.hoverAmt = 0;
      c.hoverLift = 0;
      c.hoverTiltX = 0;
      c.hoverTiltZ = 0;
      if (c.mesh) c.mesh.visible = false;
      if (c.shadowMat) c.shadowMat.opacity = 0;
    }
    shakeTrauma = 0;
    hoveredIdx = -1;
    canvas.style.cursor = "default";
  }

  async function enter() {
    const token = ++enteringToken;
    active = true;
    ensureGraphics();
    resetAllCubes();
    resetHeading();

    scheduledCalls.push(
      gsap.delayedCall(0.05, () => {
        if (active && !disposed && token === enteringToken) revealHeading();
      }),
    );

    await ensurePhysics();
    if (!active || disposed || token !== enteringToken) return;

    // 0.22s stagger between each cube (~1.4s total cascade)
    for (let i = 0; i < cubes.length; i++) {
      scheduledCalls.push(
        gsap.delayedCall(0.05 + i * 0.22, () => {
          if (active && !disposed && token === enteringToken) dropCube(i);
        }),
      );
    }
  }

  function leave() {
    active = false;
    enteringToken++;
    resetAllCubes();
    resetHeading();
  }

  function resizeGraphics(W, H, force = false) {
    if (!graphicsReady || !W || !H) return;
    if (!force && W === lastSizedW && H === lastSizedH) return;
    lastSizedW = W;
    lastSizedH = H;
    const aspect = W / H;
    const portrait = aspect < 1;

    camera.fov = portrait ? 34 : 30;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();

    const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
    const minHalfW = portrait ? 2.3 : 3.5;
    const safeDist = minHalfW / (tanH * Math.max(0.38, aspect));
    const camZ = portrait ? Math.max(18.8, safeDist) : Math.max(16.4, safeDist);

    baseCamPos.set(0, portrait ? camZ * 0.34 : 5.2, camZ);
    baseLookAt.set(0, portrait ? 3.1 : 2.55, 0);

    renderer.setSize(W, H, false);
  }

  function isUprightOnFloor(quat) {
    localUp.set(0, 1, 0).applyQuaternion(quat);
    return localUp.y > 0.94;
  }

  function stepPhysics(dt) {
    if (!physicsReady) return;

    const fixedStep = 1 / 120;
    physicsAccum = Math.min(0.08, physicsAccum + dt);

    for (const c of cubes) {
      if (c.dropped) c.dropAge += dt;
    }

    const portrait = curW / Math.max(1, curH) < 1;
    const maxX = portrait ? 1.45 : 3.1;
    const maxZ = portrait ? 1.15 : 1.4;

    while (physicsAccum >= fixedStep) {
      for (const c of cubes) {
        if (!c.dropped || !c.world || !c.eventQueue) continue;
        c.world.step(c.eventQueue);

        c.eventQueue.drainCollisionEvents((_h1, _h2, started) => {
          if (!started || !c.body) return;
          c.hasBounced = true;
          const v = c.body.linvel();
          const speed = Math.hypot(v.x, v.y, v.z);
          const now = performance.now();
          if (speed > 2.4 && now - lastShakeTime > 65) {
            const strength = clamp((speed - 2.4) / 13.0, 0.08, 0.55);
            shakeTrauma = Math.min(0.75, shakeTrauma + strength * 0.45);
            lastShakeTime = now;
          }
        });

        if (c.body) {
          const p = c.body.translation();
          const lv = c.body.linvel();
          let nx = p.x,
            nz = p.z;
          let vx = lv.x,
            vz = lv.z;
          let clamped = false;
          if (nx < -maxX) {
            nx = -maxX;
            vx = Math.abs(vx) * 0.3;
            clamped = true;
          } else if (nx > maxX) {
            nx = maxX;
            vx = -Math.abs(vx) * 0.3;
            clamped = true;
          }
          if (nz < -maxZ) {
            nz = -maxZ;
            vz = Math.abs(vz) * 0.3;
            clamped = true;
          } else if (nz > maxZ) {
            nz = maxZ;
            vz = -Math.abs(vz) * 0.3;
            clamped = true;
          }
          if (clamped) {
            c.body.setTranslation({ x: nx, y: p.y, z: nz }, true);
            c.body.setLinvel({ x: vx, y: lv.y, z: vz }, true);
          }
        }
      }
      physicsAccum -= fixedStep;
    }

    for (const c of cubes) {
      if (!c.dropped || !c.body) continue;
      const t = c.body.translation();
      const r = c.body.rotation();
      tmpQuat.set(r.x, r.y, r.z, r.w);
      const lv = c.body.linvel();
      const av = c.body.angvel();
      const linSpeed = Math.hypot(lv.x, lv.y, lv.z);
      const angSpeed = Math.hypot(av.x, av.y, av.z);

      if (
        !isUprightOnFloor(tmpQuat) &&
        linSpeed < 0.35 &&
        angSpeed < 0.55 &&
        c.hasBounced
      ) {
        localUp.set(0, 1, 0).applyQuaternion(tmpQuat);
        c.body.applyTorqueImpulse(
          { x: localUp.z * 0.14, y: 0, z: -localUp.x * 0.14 },
          true,
        );
      }

      if (
        !c.settled &&
        ((c.hasBounced &&
          t.y <= c.size * 0.5 + 0.08 &&
          linSpeed < 0.25 &&
          angSpeed < 0.45) ||
          c.dropAge > 1.3)
      ) {
        c.settled = true;
      }
    }
  }

  function update({ open, W, H, dt = 0.016, pointer = { x: 0, y: 0 } }) {
    if (disposed) return;
    if (W && H) {
      curW = W;
      curH = H;
    }

    if (open >= 0.45 && !active) {
      enter();
    } else if (open <= 0.06 && active) {
      leave();
    }

    if (!active || !graphicsReady || open <= 0.01) return;

    resizeGraphics(curW, curH);
    stepPhysics(dt);

    let nextHover = -1;
    pointerWorld.set(99, 0, 99);
    if (ndc.x > -1.5 && ndc.x < 1.5) {
      raycaster.setFromCamera(ndc, camera);
      raycaster.ray.intersectPlane(groundPlane, pointerWorld);
      const hitTargets = cubes
        .filter((c) => c.dropped && c.mesh)
        .map((c) => c.mesh);
      const hits = raycaster.intersectObjects(hitTargets, false);
      if (hits.length) nextHover = hits[0].object.userData.cubeIndex;
    }
    hoveredIdx = nextHover;
    canvas.style.cursor = hoveredIdx >= 0 ? "pointer" : "default";

    const pvx = clamp((pointer.x - prevPointer.x) / Math.max(0.008, dt), -6, 6);
    const pvy = clamp((pointer.y - prevPointer.y) / Math.max(0.008, dt), -6, 6);
    prevPointer.x = pointer.x;
    prevPointer.y = pointer.y;
    const cursorSpeed = Math.hypot(pvx, pvy);

    const damp = 1 - Math.exp(-11 * dt);
    const portrait = curW / Math.max(1, curH) < 1;

    for (const c of cubes) {
      if (!c.dropped || !c.body || !c.mesh) continue;

      const t = c.body.translation();
      const r = c.body.rotation();
      tmpPos.set(t.x, t.y, t.z);
      tmpQuat.set(r.x, r.y, r.z, r.w);

      if (!portrait && c.settled && cursorSpeed > 0.25) {
        const dx = pointerWorld.x - tmpPos.x;
        const dz = pointerWorld.z - tmpPos.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 2.6) {
          const strength = (1 - dist / 2.6) * 0.0018;
          c.body.applyTorqueImpulse(
            {
              x: -pvy * strength,
              y: pvx * strength * 0.35,
              z: -pvx * strength,
            },
            true,
          );
        }
      }

      const isHov = c.idx === hoveredIdx;
      const targetHover = isHov ? 1 : 0;
      c.hoverAmt += (targetHover - c.hoverAmt) * damp;
      c.hoverLift += (c.hoverAmt * 0.2 - c.hoverLift) * damp;
      c.hoverTiltX += (c.hoverAmt * 0.16 - c.hoverTiltX) * damp;
      c.hoverTiltZ += (c.hoverAmt * -0.07 - c.hoverTiltZ) * damp;

      c.mesh.position.set(tmpPos.x, tmpPos.y + c.hoverLift, tmpPos.z);

      liftEuler.set(c.hoverTiltX, 0, c.hoverTiltZ);
      liftQuat.setFromEuler(liftEuler);
      c.mesh.quaternion.copy(liftQuat).multiply(tmpQuat);

      const clearH = Math.max(0, c.mesh.position.y - c.size * 0.5);
      const hFactor = clamp(1 - clearH / 7.5, 0, 1);
      c.shadowMesh.position.x = tmpPos.x;
      c.shadowMesh.position.z = tmpPos.z;
      const spread = 1 + clearH * 0.14;
      c.shadowMesh.scale.set(spread, 1, spread);
      c.shadowMat.opacity = 0.85 * Math.pow(hFactor, 1.7);
    }

    shakeTrauma = Math.max(0, shakeTrauma - dt * 2.8);
    const shake = shakeTrauma * shakeTrauma;
    const time = performance.now() * 0.001;
    const sx = shake * 0.12 * Math.sin(time * 48);
    const sy = shake * 0.1 * Math.cos(time * 57 + 1.3);

    camera.position.set(
      baseCamPos.x + pointer.x * 0.22 + sx,
      baseCamPos.y - pointer.y * 0.12 + sy,
      baseCamPos.z,
    );
    lookTarget.set(
      baseLookAt.x + pointer.x * 0.08 + sx * 0.3,
      baseLookAt.y + sy * 0.3,
      baseLookAt.z,
    );
    camera.lookAt(lookTarget);

    renderer.render(scene, camera);
  }

  function dispose() {
    disposed = true;
    leave();
    clearTimeout(toastTimer);
    canvas.removeEventListener("pointermove", onPointerMove);
    canvas.removeEventListener("pointerleave", onPointerLeave);
    canvas.removeEventListener("pointerdown", onPointerDown);
    canvas.removeEventListener("pointerup", onPointerUp);

    for (const c of cubes) {
      for (const d of c.disposables) d.dispose();
      if (c.world) {
        c.world.free();
        c.world = null;
      }
    }
    if (graphicsReady) {
      sharedGeo.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      contactShadowTex.dispose();
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
    }
  }

  return { update, dispose };
}
