import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FilesetResolver, HandLandmarker } from './vendor/mediapipe/vision_bundle.mjs';

/* ---------------------------------- 基础环境 --------------------------------- */

const canvas = document.getElementById('scene');
const video = document.getElementById('camera');
const statusText = document.getElementById('statusText');
const dot = document.getElementById('dot');
const hint = document.getElementById('hint');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.86;

const scene = new THREE.Scene();

// 给礼物盒、装饰球用的环境光与定向光（粒子本身是自发光的，不受影响）
scene.add(new THREE.AmbientLight(0x9fb8ff, 0.75));
const keyLight = new THREE.DirectionalLight(0xfff0d8, 1.6);
keyLight.position.set(-4, 6, 8);
scene.add(keyLight);
const rimLight = new THREE.DirectionalLight(0x66a8ff, 0.9);
rimLight.position.set(6, 3, -6);
scene.add(rimLight);
const warmLight = new THREE.PointLight(0xffb066, 24, 18, 2);
warmLight.position.set(0, -1.5, 4);
scene.add(warmLight);
const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.set(0, 1.1, 14.3);
camera.lookAt(0, 0.2, 0);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.44,  // strength
  0.55,  // radius
  0.34   // threshold
);
composer.addPass(bloom);
composer.addPass(new OutputPass());

/* ---------------------------------- 圣诞树粒子 -------------------------------- */

const TREE_HEIGHT = 6.4;
const TREE_SCALE = 0.8;
const TREE_RADIUS = 2.62;
const PARTICLE_COUNT = 18000;
const TURNS = 9;

const treeGroup = new THREE.Group();
treeGroup.position.y = -0.35;
scene.add(treeGroup);

const positions = new Float32Array(PARTICLE_COUNT * 3);
const colors = new Float32Array(PARTICLE_COUNT * 3);
const sizes = new Float32Array(PARTICLE_COUNT);
const phases = new Float32Array(PARTICLE_COUNT);

const colorGreenDark = new THREE.Color('#0b6b3c');
const colorGreenLight = new THREE.Color('#5cffa4');
const colorGold = new THREE.Color('#ffcf7a');
const colorWarm = new THREE.Color('#ff8f5a');

const tmpColor = new THREE.Color();

for (let i = 0; i < PARTICLE_COUNT; i += 1) {
  const t = Math.pow(Math.random(), 1.1);           // 0 底部 1 顶部
  const coneR = TREE_RADIUS * (1 - t * 0.97);

  const isGarland = Math.random() < 0.82;
  let angle;
  let radius;

  if (isGarland) {
    // 螺旋灯串：绕着锥面往上盘，带一点毛边
    const branch = Math.floor(Math.random() * 3);
    angle = t * TURNS * Math.PI * 2 + branch * 2.094 + (Math.random() - 0.5) * 0.30;
    radius = coneR * (0.88 + Math.random() * 0.20);
  } else {
    // 少量内部填充，保留树的体积感但不糊成实心
    angle = Math.random() * Math.PI * 2;
    radius = coneR * Math.pow(Math.random(), 0.65) * 0.88;
  }

  const y = -TREE_HEIGHT / 2 + t * TREE_HEIGHT;
  const droop = isGarland ? Math.sin(t * Math.PI) * 0.10 * Math.random() : 0;

  positions[i * 3] = Math.cos(angle) * radius;
  positions[i * 3 + 1] = y - droop + (Math.random() - 0.5) * 0.14;
  positions[i * 3 + 2] = Math.sin(angle) * radius;

  const r = Math.random();
  if (r < 0.05) {
    tmpColor.copy(colorGold);
  } else if (r < 0.075) {
    tmpColor.copy(colorWarm);
  } else {
    tmpColor
      .copy(colorGreenDark)
      .lerp(colorGreenLight, Math.min(1, 0.25 + t * 0.85 + Math.random() * 0.35));
  }

  colors[i * 3] = tmpColor.r;
  colors[i * 3 + 1] = tmpColor.g;
  colors[i * 3 + 2] = tmpColor.b;

  sizes[i] = (0.38 + Math.random() * 0.95) * (r < 0.075 ? 1.5 : 1);
  phases[i] = Math.random() * Math.PI * 2;
}

const treeGeometry = new THREE.BufferGeometry();
treeGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
treeGeometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
treeGeometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
treeGeometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

const treeMaterial = new THREE.ShaderMaterial({
  uniforms: {
    uTime: { value: 0 },
    uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    uDim: { value: 1 }
  },
  vertexShader: /* glsl */ `
    attribute vec3 aColor;
    attribute float aSize;
    attribute float aPhase;

    uniform float uTime;
    uniform float uPixelRatio;
    uniform float uDim;

    varying vec3 vColor;
    varying float vAlpha;

    void main() {
      vec3 pos = position;
      pos.x += sin(uTime * 0.55 + pos.y * 0.7 + aPhase) * 0.022;
      pos.z += cos(uTime * 0.48 + pos.y * 0.6 + aPhase) * 0.022;

      vec4 mv = modelViewMatrix * vec4(pos, 1.0);
      float twinkle = 0.60 + 0.40 * sin(uTime * 2.3 + aPhase * 5.7);
      float depth = smoothstep(14.2, 10.6, -mv.z);

      gl_PointSize = aSize * uPixelRatio * (26.0 / max(-mv.z, 0.001)) * (0.72 + 0.55 * twinkle);
      gl_PointSize = clamp(gl_PointSize, 0.8, 9.0);
      gl_Position = projectionMatrix * mv;

      vColor = aColor * (0.42 + 0.85 * depth);
      vAlpha = (0.30 + 0.62 * twinkle) * uDim * (0.55 + 0.55 * depth);
    }
  `,
  fragmentShader: /* glsl */ `
    varying vec3 vColor;
    varying float vAlpha;

    void main() {
      vec2 c = gl_PointCoord - 0.5;
      float d = length(c);
      float a = smoothstep(0.5, 0.03, d);
      a *= a;
      gl_FragColor = vec4(vColor * (0.85 + 0.9 * a), a * vAlpha);
    }
  `,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending
});

const treePoints = new THREE.Points(treeGeometry, treeMaterial);
treeGroup.add(treePoints);

/* ----------------------------------- 顶部星 ---------------------------------- */

function makeGlowTexture(size = 256, inner = 'rgba(255,236,190,1)', outer = 'rgba(255,170,60,0)') {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(0.16, 'rgba(255,214,150,0.5)');
  g.addColorStop(0.36, 'rgba(255,196,120,0.2)');
  g.addColorStop(0.62, 'rgba(255,180,100,0.06)');
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeStarTexture(size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;

  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, size * 0.48);
  glow.addColorStop(0, 'rgba(255,240,200,0.75)');
  glow.addColorStop(0.35, 'rgba(255,196,110,0.28)');
  glow.addColorStop(1, 'rgba(255,150,50,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);

  const spikes = 5;
  const outer = size * 0.36;
  const inner = outer * 0.40;
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i += 1) {
    const r = i % 2 === 0 ? outer : inner;
    const a = -Math.PI / 2 + (i * Math.PI) / spikes;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.shadowColor = 'rgba(255,214,140,0.95)';
  ctx.shadowBlur = size * 0.12;
  ctx.fillStyle = 'rgba(255,246,224,0.98)';
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const starSprite = new THREE.Sprite(
  new THREE.SpriteMaterial({
    map: makeStarTexture(),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  })
);
starSprite.position.set(0, TREE_HEIGHT / 2 + 0.42, 0);
starSprite.scale.set(1.05, 1.05, 1);
treeGroup.add(starSprite);

const groundGlow = new THREE.Mesh(
  new THREE.PlaneGeometry(14, 14),
  new THREE.MeshBasicMaterial({
    map: makeGlowTexture(256, 'rgba(150,215,255,0.18)', 'rgba(20,60,120,0)'),
    transparent: true,
    opacity: 0.09,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  })
);
groundGlow.rotation.x = -Math.PI / 2;
groundGlow.position.y = -TREE_HEIGHT / 2 - 0.55;
treeGroup.add(groundGlow);

/* ------------------------------ 背景：光晕与剪影 ----------------------------- */

const halo = new THREE.Mesh(
  new THREE.PlaneGeometry(26, 26),
  new THREE.MeshBasicMaterial({
    map: makeGlowTexture(256, 'rgba(255,200,130,0.26)', 'rgba(80,40,10,0)'),
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  })
);
halo.position.set(0, 0.5, -4.2);
scene.add(halo);

const haloInner = new THREE.Mesh(
  new THREE.PlaneGeometry(15, 15),
  new THREE.MeshBasicMaterial({
    map: makeGlowTexture(256, 'rgba(180,230,255,0.16)', 'rgba(20,60,120,0)'),
    transparent: true,
    opacity: 0.12,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  })
);
haloInner.position.set(0, 0.2, -3.4);
scene.add(haloInner);

// 远处群山：三层山脊 + 近处几座立体雪山，把圣诞树围在山谷里
function createRidge(width, height, peaks, color, opacity) {
  const shape = new THREE.Shape();
  const step = width / peaks;
  const pts = [];
  let x = -width / 2;
  for (let i = 0; i <= peaks; i += 1) {
    const h = height * (0.28 + 0.72 * Math.pow(Math.random(), 0.75));
    pts.push([x, h]);
    x += step;
  }
  shape.moveTo(-width / 2, -height * 2);
  for (let i = 0; i < pts.length; i += 1) {
    shape.lineTo(pts[i][0], pts[i][1]);
  }
  shape.lineTo(width / 2, -height * 2);
  shape.lineTo(-width / 2, -height * 2);
  const mesh = new THREE.Mesh(
    new THREE.ShapeGeometry(shape),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false })
  );
  return mesh;
}

const mountains = new THREE.Group();

const ridgeFar = createRidge(96, 7.6, 15, 0x17293d, 0.9);
ridgeFar.position.set(0, -4.2, -34);
mountains.add(ridgeFar);

const ridgeMid = createRidge(84, 6.2, 13, 0x101f31, 0.95);
ridgeMid.position.set(-1, -4.3, -24);
mountains.add(ridgeMid);

const ridgeNear = createRidge(72, 4.6, 11, 0x08111c, 0.98);
ridgeNear.position.set(2, -4.4, -16);
mountains.add(ridgeNear);

// 两侧更近的雪山，用低面数圆锥做体积，制造高低远近的落差
const mountainMat = new THREE.MeshStandardMaterial({
  color: 0x1a2a40,
  roughness: 1,
  metalness: 0,
  flatShading: true
});
const snowMat = new THREE.MeshStandardMaterial({
  color: 0x8fa8c6,
  roughness: 0.95,
  metalness: 0,
  flatShading: true
});

const nearMountains = [
  [-11.4, 8.4, -13, 0.46],
  [12.2, 7.6, -12, 0.42],
  [-16.8, 11.5, -19, 0.62],
  [17.4, 10.4, -18, 0.58]
];
for (const [x, h, z, s] of nearMountains) {
  const mh = h * 1.55 * s;
  const geo = new THREE.ConeGeometry(h * 0.95 * s, mh, 6);
  const m = new THREE.Mesh(geo, mountainMat);
  m.position.set(x, -3.9 + mh / 2, z);
  m.rotation.y = Math.random() * Math.PI;
  mountains.add(m);

  const capH = mh * 0.2;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(h * 0.95 * s * 0.26, capH, 6), snowMat);
  cap.position.set(0, mh / 2 - capH / 2, 0);
  cap.rotation.y = m.rotation.y;
  m.add(cap);
}
scene.add(mountains);

/* ------------------------------- 树上装饰球 -------------------------------- */

const ornamentTexture = makeGlowTexture(128, 'rgba(255,255,255,1)', 'rgba(255,180,120,0)');
const ornamentColors = [0xffd88a, 0xff6b6b, 0x9fe3ff, 0xfff3d0, 0xff9d5c];
const ornamentGroup = new THREE.Group();

for (let i = 0; i < 52; i += 1) {
  const t = 0.06 + Math.random() * 0.86;
  const coneR = TREE_RADIUS * (1 - t * 0.97) * (0.88 + Math.random() * 0.12);
  const a = Math.random() * Math.PI * 2;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: ornamentTexture,
      color: ornamentColors[i % ornamentColors.length],
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  sprite.position.set(
    Math.cos(a) * coneR,
    -TREE_HEIGHT / 2 + t * TREE_HEIGHT,
    Math.sin(a) * coneR
  );
  const sc = 0.14 + Math.random() * 0.15;
  sprite.scale.set(sc, sc, 1);
  ornamentGroup.add(sprite);
}
treeGroup.add(ornamentGroup);

/* --------------------------------- 礼物盒 ---------------------------------- */

function createGift(size, bodyColor, ribbonColor) {
  const gift = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: bodyColor,
    roughness: 0.4,
    metalness: 0.22,
    emissive: new THREE.Color(bodyColor).multiplyScalar(0.10)
  });
  const ribbonMat = new THREE.MeshStandardMaterial({
    color: ribbonColor,
    roughness: 0.25,
    metalness: 0.7,
    emissive: new THREE.Color(ribbonColor).multiplyScalar(0.5)
  });

  const bodyH = size * 0.72;

  const body = new THREE.Mesh(new THREE.BoxGeometry(size, bodyH, size), bodyMat);
  body.position.y = bodyH / 2;
  gift.add(body);

  const ribA = new THREE.Mesh(new THREE.BoxGeometry(size * 0.13, bodyH * 1.005, size * 1.008), ribbonMat);
  ribA.position.y = bodyH / 2;
  gift.add(ribA);

  const ribB = new THREE.Mesh(new THREE.BoxGeometry(size * 1.008, bodyH * 1.005, size * 0.13), ribbonMat);
  ribB.position.y = bodyH / 2;
  gift.add(ribB);

  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, bodyH, -size * 0.5);

  const lid = new THREE.Mesh(new THREE.BoxGeometry(size * 1.1, size * 0.13, size * 1.1), bodyMat);
  lid.position.set(0, size * 0.065, size * 0.5);
  lidPivot.add(lid);

  const lidRibbon = new THREE.Mesh(new THREE.BoxGeometry(size * 0.13, size * 0.14, size * 1.102), ribbonMat);
  lidRibbon.position.set(0, size * 0.07, size * 0.5);
  lidPivot.add(lidRibbon);

  const bow = new THREE.Mesh(new THREE.TorusGeometry(size * 0.15, size * 0.045, 8, 22), ribbonMat);
  bow.rotation.x = Math.PI / 2;
  bow.position.set(0, size * 0.15, size * 0.5);
  lidPivot.add(bow);

  gift.add(lidPivot);
  gift.userData.lid = lidPivot;
  gift.userData.height = bodyH;
  return gift;
}

// 小礼物挂在树上，跟着粒子一起旋转
const giftColors = [
  [0xc9382f, 0xffd27a],
  [0x1f6b4a, 0xffe3a8],
  [0xb98a3c, 0xfff0cc],
  [0x8d2f5c, 0xffd9a0],
  [0x2b4f8a, 0xffe0b0]
];

const giftOrbit = new THREE.Group();
treeGroup.add(giftOrbit);

const orbitingGifts = [];
const giftSpots = [
  [0.10, 0.85],
  [0.26, 2.35],
  [0.44, 4.30],
  [0.62, 5.70],
  [0.36, 1.55]
];

giftSpots.forEach(([t, a], i) => {
  const size = 0.17 + Math.random() * 0.05;
  const [body, ribbon] = giftColors[i % giftColors.length];
  const g = createGift(size, body, ribbon);
  const coneR = TREE_RADIUS * (1 - t * 0.97) * 1.06;
  g.position.set(Math.cos(a) * coneR, -TREE_HEIGHT / 2 + t * TREE_HEIGHT, Math.sin(a) * coneR);
  g.rotation.y = Math.random() * Math.PI * 2;
  g.userData.spotAngle = a;
  g.userData.spotRadius = coneR;
  giftOrbit.add(g);
  orbitingGifts.push(g);
});

// 三个「会开盖」的礼物：各自对应一张照片，位置分布在不同高度与朝向
const photoGifts = orbitingGifts.slice(0, 3);

const giftSparks = [];
for (let i = 0; i < photoGifts.length; i += 1) {
  const spark = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: makeGlowTexture(256, 'rgba(255,238,200,0.95)', 'rgba(255,170,60,0)'),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  spark.scale.set(1.2, 1.2, 1);
  scene.add(spark);
  giftSparks.push(spark);
}

const giftWorld = photoGifts.map(() => new THREE.Vector3());

/* ----------------------------------- 篝火 ----------------------------------- */

const campfire = new THREE.Group();

// 石圈
const stoneMat = new THREE.MeshStandardMaterial({ color: 0x2a2f38, roughness: 0.95, metalness: 0.05, flatShading: true });
for (let i = 0; i < 9; i += 1) {
  const a = (i / 9) * Math.PI * 2;
  const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11 + Math.random() * 0.05, 0), stoneMat);
  stone.position.set(Math.cos(a) * 0.42, 0.02, Math.sin(a) * 0.34);
  stone.rotation.set(Math.random(), Math.random(), Math.random());
  campfire.add(stone);
}

// 木柴
const logMat = new THREE.MeshStandardMaterial({ color: 0x3a2318, roughness: 0.95, metalness: 0, flatShading: true });
for (let i = 0; i < 4; i += 1) {
  const log = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.62, 5), logMat);
  log.rotation.z = Math.PI / 2;
  log.rotation.y = (i / 4) * Math.PI + 0.3;
  log.rotation.x = -0.42;
  log.position.y = 0.08;
  campfire.add(log);
}

// 火焰：几层加色 sprite 叠出跳动的火苗
function makeFlameTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 256, 0, 0);
  grad.addColorStop(0, 'rgba(255,230,170,0.95)');
  grad.addColorStop(0.35, 'rgba(255,170,70,0.85)');
  grad.addColorStop(0.7, 'rgba(255,120,40,0.45)');
  grad.addColorStop(1, 'rgba(255,90,20,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(64, 8);
  ctx.bezierCurveTo(96, 92, 118, 150, 94, 206);
  ctx.bezierCurveTo(82, 240, 46, 240, 34, 206);
  ctx.bezierCurveTo(10, 150, 32, 92, 64, 8);
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const flameTexture = makeFlameTexture();

const flames = [];
const flameSpecs = [
  [0.62, 1.15, 0xffa04a, 0.0],
  [0.44, 0.86, 0xffd08a, 0.04],
  [0.26, 0.55, 0xfff2d0, -0.02]
];
for (const [w, h, color, offset] of flameSpecs) {
  const flame = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: flameTexture,
      color: new THREE.Color(color),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  flame.scale.set(w, h, 1);
  flame.position.y = 0.36 + offset;
  flame.userData.baseY = flame.position.y;
  flame.userData.baseW = w;
  flame.userData.baseH = h;
  campfire.add(flame);
  flames.push(flame);
}

// 火星
const EMBER_COUNT = 46;
const emberPos = new Float32Array(EMBER_COUNT * 3);
const emberSeed = new Float32Array(EMBER_COUNT);
for (let i = 0; i < EMBER_COUNT; i += 1) {
  emberPos[i * 3] = (Math.random() - 0.5) * 0.22;
  emberPos[i * 3 + 1] = Math.random() * 1.1;
  emberPos[i * 3 + 2] = (Math.random() - 0.5) * 0.22;
  emberSeed[i] = Math.random();
}
const emberGeo = new THREE.BufferGeometry();
emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
const embers = new THREE.Points(
  emberGeo,
  new THREE.PointsMaterial({
    size: 0.035,
    color: 0xffa64d,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  })
);
campfire.add(embers);

const fireLight = new THREE.PointLight(0xff7a35, 12, 9, 2);
fireLight.position.set(0, 0.5, 0.1);
campfire.add(fireLight);

scene.add(campfire);

/* ------------------------------------ 雪 ------------------------------------ */

const SNOW_COUNT = 1400;
const snowPositions = new Float32Array(SNOW_COUNT * 3);
const snowSpeed = new Float32Array(SNOW_COUNT);

for (let i = 0; i < SNOW_COUNT; i += 1) {
  snowPositions[i * 3] = (Math.random() - 0.5) * 26;
  snowPositions[i * 3 + 1] = (Math.random() - 0.5) * 20;
  snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 16;
  snowSpeed[i] = 0.25 + Math.random() * 0.55;
}

const snowGeometry = new THREE.BufferGeometry();
snowGeometry.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3));

const snow = new THREE.Points(
  snowGeometry,
  new THREE.PointsMaterial({
    size: 0.055,
    color: 0xbdd7ff,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    sizeAttenuation: true,
    blending: THREE.AdditiveBlending
  })
);
scene.add(snow);

/* ------------------------------------ 照片 ----------------------------------- */

// 三个礼盒各管一张照片：张开手掌时依次开盖，照片从各自盒口弹出来
const CARD_COUNT = 3;

const PHOTO_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const PHOTO_FRAG = /* glsl */ `
  varying vec2 vUv;

  uniform sampler2D uTex;
  uniform float uProgress;
  uniform float uOpacity;
  uniform float uViewAspect;
  uniform float uTime;

  void main() {
    vec3 base = texture2D(uTex, vUv).rgb;

    vec2 p = (vUv - 0.5) * vec2(uViewAspect, 1.0);
    float d = length(p);
    float maxR = 0.5 * length(vec2(uViewAspect, 1.0));

    // 圆角矩形
    float radius = 0.055;
    vec2 halfSize = vec2(uViewAspect * 0.5, 0.5);
    vec2 q = abs(p) - (halfSize - vec2(radius));
    float sd = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;

    float shape = smoothstep(0.010, -0.010, sd);
    float alpha = shape * uOpacity;

    float border = smoothstep(0.010, 0.0, abs(sd)) * 0.42;
    float outerGlow = smoothstep(0.075, 0.0, abs(sd)) * 0.10;
    float shimmer = 0.85 + 0.15 * sin(uTime * 3.0 + d * 10.0);

    vec3 col = base * (0.95 + 0.14 * border);
    col *= 1.0 - 0.18 * smoothstep(0.45, 1.05, d / maxR);
    col += (border + outerGlow) * vec3(1.0, 0.74, 0.42) * shimmer;

    gl_FragColor = vec4(col, alpha);
  }
`;

const cards = [];

for (let i = 0; i < CARD_COUNT; i += 1) {
  const uniforms = {
    uTex: { value: null },
    uProgress: { value: 0 },
    uOpacity: { value: 0 },
    uViewAspect: { value: 4 / 3 },
    uTime: { value: 0 }
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: PHOTO_VERT,
    fragmentShader: PHOTO_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
  mesh.renderOrder = 10;
  mesh.visible = false;
  scene.add(mesh);
  cards.push({ mesh, uniforms, aspect: 4 / 3 });
}

// 支持多张照片：assets/photo1.jpg、photo2.jpg、photo3.jpg 有几张读几张，都没有就回落占位图
const PHOTO_SOURCES = [
  './assets/photo1.jpg',
  './assets/photo2.jpg',
  './assets/photo3.jpg',
  './assets/photo.jpg'
];
const photos = [];
let photoOffset = 0;
let photoPulse = 0;

const loader = new THREE.TextureLoader();

function registerPhoto(tex) {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  const img = tex.image;
  photos.push({ tex, aspect: (img.width || 4) / (img.height || 3) });
}

// 有几张照片就开几个礼物盒（1 张时只开一个）
function activeCardCount() {
  if (!photos.length) return 0;
  return photos.length >= 2 ? Math.min(CARD_COUNT, photos.length) : 1;
}

function updateCardAspect(card) {
  const h = layout.cardWidth / card.aspect;
  card.uniforms.uViewAspect.value = layout.cardWidth / h;
}

function refreshCardWidths() {
  for (const card of cards) updateCardAspect(card);
}

function assignPhotos() {
  const n = photos.length;
  const active = activeCardCount();
  for (let i = 0; i < CARD_COUNT; i += 1) {
    const card = cards[i];
    const on = n > 0 && i < active;
    card.mesh.visible = on;
    if (!on) continue;
    const entry = photos[(i + photoOffset) % n];
    card.uniforms.uTex.value = entry.tex;
    card.aspect = entry.aspect;
    updateCardAspect(card);
  }
  renderDots();
}

const dotsBar = document.createElement('div');
dotsBar.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);top:22px;display:none;gap:7px;z-index:6;pointer-events:auto;';
document.body.appendChild(dotsBar);

function renderDots() {
  dotsBar.innerHTML = '';
  if (photos.length < 2) {
    dotsBar.style.display = 'none';
    return;
  }
  dotsBar.style.display = 'flex';
  photos.forEach((_, i) => {
    const d = document.createElement('button');
    const active = i === photoOffset;
    d.style.cssText =
      'border:0;padding:0;cursor:pointer;border-radius:4px;height:7px;transition:all .28s ease;' +
      `width:${active ? 22 : 7}px;background:${active ? 'rgba(255,214,150,.95)' : 'rgba(255,255,255,.26)'};`;
    d.addEventListener('click', () => {
      photoOffset = i;
      assignPhotos();
      photoPulse = 1;
    });
    dotsBar.appendChild(d);
  });
}

function loadPhotoAt(i) {
  if (i >= PHOTO_SOURCES.length) {
    if (!photos.length) {
      loader.load('./assets/photo-placeholder.svg', (tex) => {
        registerPhoto(tex);
        assignPhotos();
      });
    } else {
      assignPhotos();
    }
    return;
  }
  loader.load(
    PHOTO_SOURCES[i],
    (tex) => {
      registerPhoto(tex);
      loadPhotoAt(i + 1);
    },
    undefined,
    () => loadPhotoAt(i + 1)
  );
}

loadPhotoAt(0);

let lastSwitchAt = 0;

function switchPhoto(dir) {
  if (photos.length < 2) return;
  const now = performance.now();
  if (now - lastSwitchAt < 520) return;
  lastSwitchAt = now;
  photoOffset = (photoOffset + dir + photos.length) % photos.length;
  assignPhotos();
  photoPulse = 1;
}

/* -------------------------------- 手部识别 ---------------------------------- */

let handLandmarker = null;
let handReady = false;
let cameraReady = false;
let lastDetectAt = 0;
let lastHandSeenAt = 0;
let openness = 0;
let targetProgress = 0;
let progress = 0;
let manualHold = false;
let spaceToggle = false;

video.addEventListener('loadeddata', () => { cameraReady = true; });

function setStatus(text, kind = 'idle') {
  statusText.textContent = text;
  dot.classList.toggle('is-live', kind === 'live');
  dot.classList.toggle('is-warn', kind === 'warn');
}

async function initHandTracking() {
  setStatus('正在加载手部识别模型…');
  const vision = await FilesetResolver.forVisionTasks('./js/vendor/mediapipe/wasm');
  handLandmarker = await HandLandmarker.createFromOptions(vision, {
    baseOptions: {
      modelAssetPath: './assets/hand_landmarker.task',
      delegate: 'GPU'
    },
    runningMode: 'VIDEO',
    numHands: 1,
    minHandDetectionConfidence: 0.5,
    minHandPresenceConfidence: 0.5,
    minTrackingConfidence: 0.5
  });
  handReady = true;

  setStatus('正在请求摄像头…');
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
    audio: false
  });
  video.srcObject = stream;
  await video.play();

  setStatus('手部识别已就绪 · 张开手掌试试', 'live');
  hint.style.opacity = '0.75';
}

initHandTracking().catch((err) => {
  console.warn('[hand]', err);
  setStatus('摄像头不可用 · 按住屏幕或按空格展开', 'warn');
});

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smoothstep = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

function computeOpenness(lm) {
  const palm = Math.max(dist(lm[0], lm[9]), 1e-5);
  const fingers = [[8, 6], [12, 10], [16, 14], [20, 18]];

  let sum = 0;
  for (const [tip, pip] of fingers) {
    const tipRatio = dist(lm[tip], lm[0]) / palm;
    const pipRatio = dist(lm[pip], lm[0]) / palm;
    const extended = clamp01((tipRatio - pipRatio * 0.92) / (palm * 0.001 + 0.55));
    sum += extended;
  }
  const fingerAvg = sum / fingers.length;

  const spread = clamp01((dist(lm[4], lm[20]) / palm - 1.05) / 0.75);

  return clamp01(fingerAvg * 0.78 + spread * 0.22);
}

const palmTrack = [];
let swipeLockUntil = 0;

function trackSwipe(lm, now) {
  const cx = (lm[0].x + lm[9].x) * 0.5;
  const cy = (lm[0].y + lm[9].y) * 0.5;
  palmTrack.push({ t: now, x: cx, y: cy });
  while (palmTrack.length && now - palmTrack[0].t > 480) palmTrack.shift();

  if (now < swipeLockUntil || palmTrack.length < 3) return;

  const first = palmTrack[0];
  if (now - first.t < 150) return;

  const dx = cx - first.x;
  const dy = cy - first.y;

  if (Math.abs(dx) > 0.17 && Math.abs(dx) > Math.abs(dy) * 1.2) {
    // 视频是镜像的：画面里手往左移，就是你在往自己右手边挥
    switchPhoto(dx < 0 ? 1 : -1);
    swipeLockUntil = now + 1100;
    palmTrack.length = 0;
  } else if (Math.abs(dy) > 0.28) {
    palmTrack.length = 0;
  }
}

function updateHand() {
  if (!handReady || !cameraReady || video.readyState < 2) return;

  const now = performance.now();
  if (now - lastDetectAt < 33) return;
  lastDetectAt = now;

  try {
    const result = handLandmarker.detectForVideo(video, now);
    if (result && result.landmarks && result.landmarks.length > 0) {
      const lm = result.landmarks[0];
      openness = computeOpenness(lm);
      lastHandSeenAt = now;
      if (openness > 0.45) trackSwipe(lm, now);
    }
  } catch (err) {
    /* 单帧失败忽略，避免打断渲染 */
  }

  if (now - lastHandSeenAt > 420) openness *= 0.9;
}

/* ------------------------------- 交互与动效 --------------------------------- */

const clock = new THREE.Clock();
const params = new URLSearchParams(location.search);
const DEMO = params.has('demo');
const FORCE_P = params.has('p') ? clamp01(parseFloat(params.get('p')) || 0) : null;

/* ------------------------------- 横屏/竖屏布局 ------------------------------ */

const layout = {
  landscape: false,
  treeX: 0,
  photoX: 0,
  photoY: 1.05,
  width: 3.95,
  cardWidth: 2.4,
  // 三张照片各自落位：x / y / 倾斜
  slots: [
    { x: -2.5, y: 1.15, rz: -0.07, rx: 0.04 },
    { x: -1.05, y: 0.15, rz: 0.05, rx: 0.02 },
    { x: -2.15, y: -1.05, rz: -0.03, rx: 0.05 }
  ]
};

function updateLayout() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const aspect = w / h;
  const isLandscape = aspect > 1.02;

  layout.landscape = isLandscape;

  if (isLandscape) {
    layout.treeX = Math.min(3.15, aspect * 1.6);
    layout.photoX = -Math.min(3.0, aspect * 1.45);
    layout.photoY = 0.75;
    layout.width = Math.min(4.6, 2.9 + aspect * 0.65);
    layout.cardWidth = Math.min(2.0, 1.1 + aspect * 0.5);
    layout.slots = [
      { x: layout.photoX - 0.35, y: 1.55, rz: -0.075, rx: 0.05 },
      { x: layout.photoX + 1.85, y: 0.42, rz: 0.055, rx: 0.02 },
      { x: layout.photoX + 0.55, y: -1.25, rz: -0.035, rx: 0.06 }
    ];
    campfire.position.set(layout.treeX - 2.65, -2.95, 2.2);
    campfire.scale.setScalar(1.5);
  } else {
    layout.treeX = 0;
    layout.photoX = 0;
    layout.photoY = 1.0;
    layout.width = Math.min(2.9, aspect * 4.6);
    layout.cardWidth = Math.min(2.35, aspect * 4.2);
    layout.slots = [
      { x: -0.12, y: 1.85, rz: -0.06, rx: 0.04 },
      { x: 0.16, y: 0.15, rz: 0.05, rx: 0.02 },
      { x: -0.1, y: -1.55, rz: -0.03, rx: 0.05 }
    ];
    campfire.position.set(1.55, -2.85, 2.0);
    campfire.scale.setScalar(1.05);
  }

  refreshCardWidths();

  halo.position.x = layout.treeX;
  haloInner.position.x = layout.treeX;
  warmLight.position.set(layout.treeX, -1.5, 4);
}

updateLayout();

function onResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
  bloom.setSize(w, h);
  treeMaterial.uniforms.uPixelRatio.value = Math.min(window.devicePixelRatio || 1, 2);
  updateLayout();
}
window.addEventListener('resize', onResize);

canvas.addEventListener('pointerdown', () => { manualHold = true; });
window.addEventListener('pointerup', () => { manualHold = false; });
window.addEventListener('pointercancel', () => { manualHold = false; });

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') {
    e.preventDefault();
    spaceToggle = !spaceToggle;
  }
  if (e.code === 'ArrowLeft') switchPhoto(-1);
  if (e.code === 'ArrowRight') switchPhoto(1);
});

function easeOutCubic(x) { return 1 - Math.pow(1 - x, 3); }

const heroWorld = new THREE.Vector3();

function animate() {
  requestAnimationFrame(animate);

  const dt = Math.min(clock.getDelta(), 0.05);
  const time = clock.elapsedTime;

  updateHand();

  const gestureTarget = smoothstep(0.46, 0.88, openness);
  const fallbackTarget = manualHold ? 1 : (spaceToggle ? 1 : 0);
  const autoTarget = DEMO ? smoothstep(-0.25, 0.75, Math.sin(time * 0.55)) : 0;
  const wanted = DEMO
    ? autoTarget
    : Math.max(gestureTarget, fallbackTarget);

  const speed = wanted > progress ? 3.4 : 2.4;
  progress += (wanted - progress) * (1 - Math.exp(-dt * speed));
  progress = FORCE_P === null ? clamp01(progress) : FORCE_P;

  const eased = easeOutCubic(progress);
  const p = eased;

  // 树：张开手掌时旋转变慢（礼物原地开盖，不再强行转正）
  const spin = THREE.MathUtils.lerp(0.4, 0.02, eased);
  treeGroup.rotation.y += dt * spin;
  treeGroup.position.x = layout.treeX;

  // 树整体呼吸；树不占满画面，把空间让给群山与照片
  const breathe = 1 + Math.sin(time * 0.8) * 0.006;
  treeGroup.scale.setScalar(breathe * TREE_SCALE);

  // 小礼物跟着粒子一起起伏、自转
  for (let i = 0; i < orbitingGifts.length; i += 1) {
    const g = orbitingGifts[i];
    g.position.y += Math.sin(time * 0.9 + i * 1.7) * dt * 0.03;
    g.rotation.y += dt * (0.14 + i * 0.03);
  }

  // 每个照片礼盒各自开盖，错开一点点节奏
  for (let i = 0; i < photoGifts.length; i += 1) {
    const gift = photoGifts[i];
    const delay = i * 0.1;
    const local = clamp01(((p - delay) / Math.max(0.001, 1 - delay)) * 1.12);
    gift.userData.lid.rotation.x = -easeOutCubic(local) * 2.05;
    gift.scale.setScalar(1 + local * 0.3);

    gift.getWorldPosition(giftWorld[i]);
    const spark = giftSparks[i];
    const topY = giftWorld[i].y + gift.userData.height * 1.2;
    spark.position.set(giftWorld[i].x, topY + local * 0.1, giftWorld[i].z + 0.02);
    const ss = 0.55 + local * 0.6;
    spark.scale.set(ss, ss, 1);
    spark.material.opacity = (0.35 + 0.3 * Math.sin(time * 3.2 + i)) * (1 - local * 0.6) + 0.06;
  }

  treeMaterial.uniforms.uTime.value = time;
  treeMaterial.uniforms.uDim.value = THREE.MathUtils.lerp(1, 0.34, eased);

  starSprite.material.opacity = 0.82 + 0.14 * Math.sin(time * 1.6);
  starSprite.scale.setScalar(1.05 + Math.sin(time * 1.2) * 0.045);

  // 照片：每个礼盒各弹一张，落到自己的位置
  photoPulse *= Math.exp(-dt * 5.5);
  const pulseScale = 1 - 0.05 * photoPulse;

  for (let i = 0; i < CARD_COUNT; i += 1) {
    const card = cards[i];
    if (!card.mesh.visible) continue;

    const delay = i * 0.1;
    const local = clamp01(((p - delay) / Math.max(0.001, 1 - delay)) * 1.1);
    const pop = easeOutCubic(local);
    const scale = THREE.MathUtils.lerp(0.05, 1, pop) * pulseScale;
    const cw = layout.cardWidth * scale;
    const ch = cw / card.aspect;

    const slot = layout.slots[i];
    card.mesh.scale.set(cw, ch, 1);
    card.mesh.position.x = THREE.MathUtils.lerp(giftWorld[i].x, slot.x, pop);
    card.mesh.position.y =
      THREE.MathUtils.lerp(giftWorld[i].y + photoGifts[i].userData.height, slot.y, pop) +
      Math.sin(pop * Math.PI) * 0.4;
    card.mesh.position.z = THREE.MathUtils.lerp(giftWorld[i].z + 0.3, 3.02 + i * 0.04, pop);
    card.mesh.rotation.z = THREE.MathUtils.lerp(-0.2, slot.rz, pop);
    card.mesh.rotation.x = THREE.MathUtils.lerp(0.26, slot.rx, pop);

    card.uniforms.uProgress.value = clamp01(local * 1.08);
    card.uniforms.uOpacity.value = smoothstep(0.02, 0.3, local);
    card.uniforms.uTime.value = time;
  }

  // 篝火：火苗抖动、火星上升、光照闪烁
  for (let i = 0; i < flames.length; i += 1) {
    const f = flames[i];
    const wob = 0.9 + 0.18 * Math.sin(time * (6.2 + i * 1.9) + i * 1.3);
    const stretch = 0.86 + 0.24 * Math.sin(time * (9.4 + i * 2.3) + i);
    f.scale.set(f.userData.baseW * wob, f.userData.baseH * stretch, 1);
    f.position.y = f.userData.baseY + Math.sin(time * 7.3 + i) * 0.02;
    f.material.opacity = 0.7 + 0.28 * Math.sin(time * (7.6 + i * 1.4) + i * 2.1);
  }
  fireLight.intensity = 9 + 3.4 * (0.5 + 0.5 * Math.sin(time * 9.1)) + 1.6 * Math.sin(time * 21.7);

  for (let i = 0; i < EMBER_COUNT; i += 1) {
    let y = emberPos[i * 3 + 1] + dt * (0.5 + emberSeed[i] * 0.7);
    if (y > 1.25) {
      y = 0.04;
      emberPos[i * 3] = (Math.random() - 0.5) * 0.22;
      emberPos[i * 3 + 2] = (Math.random() - 0.5) * 0.22;
    }
    emberPos[i * 3] += Math.sin(time * 1.7 + i) * dt * 0.07;
    emberPos[i * 3 + 1] = y;
  }
  emberGeo.attributes.position.needsUpdate = true;

  // 相机轻微推近
  camera.position.z = THREE.MathUtils.lerp(14.3, 13.75, eased);
  camera.position.x = Math.sin(time * 0.28) * 0.16;
  camera.position.y = 1.1 + Math.sin(time * 0.36) * 0.06;
  camera.lookAt(layout.landscape ? 0.2 : 0, THREE.MathUtils.lerp(0.2, 0.72, eased), 0);

  // 雪
  const snowPos = snowGeometry.attributes.position;
  const snowFall = THREE.MathUtils.lerp(1, 0.45, eased);
  for (let i = 0; i < SNOW_COUNT; i += 1) {
    let y = snowPos.array[i * 3 + 1] - snowSpeed[i] * dt * snowFall;
    if (y < -10) y = 10;
    snowPos.array[i * 3 + 1] = y;
    snowPos.array[i * 3] += Math.sin(time * 0.6 + i) * 0.0016;
  }
  snowPos.needsUpdate = true;

  composer.render();
}

animate();

















