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
camera.position.set(0, 1.1, 13.4);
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

// 远处的冷杉剪影，给画面一点纵深
const silhouetteMat = new THREE.MeshBasicMaterial({ color: 0x070c18, transparent: true, opacity: 0.92 });
const silhouettes = new THREE.Group();
const silData = [
  [-10.5, 3.0, -12.5], [-8.2, 2.1, -11.6], [9.4, 2.7, -12.8], [11.2, 1.9, -11.9],
  [-4.2, 1.5, -14], [5.2, 1.3, -14.5]
];
for (const [x, h, z] of silData) {
  const cone = new THREE.Mesh(new THREE.ConeGeometry(h * 0.42, h * 2.1, 7), silhouetteMat);
  cone.position.set(x, -TREE_HEIGHT / 2 + h, z);
  silhouettes.add(cone);
}
scene.add(silhouettes);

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
    emissive: new THREE.Color(bodyColor).multiplyScalar(0.16)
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

// 树下的礼物堆
const giftPile = new THREE.Group();
const pileData = [
  [-0.95, 1.0, 0.75, 0xc9382f, 0xffd27a],
  [0.35, 0.82, 1.15, 0x1f6b4a, 0xffe3a8],
  [1.05, 0.7, 0.55, 0xb98a3c, 0xfff0cc],
  [-0.1, 0.62, 1.55, 0x8d2f5c, 0xffd9a0]
];
for (const [x, size, z, body, ribbon] of pileData) {
  const g = createGift(size, body, ribbon);
  g.position.set(x, 0.32, z);
  g.rotation.y = (Math.random() - 0.5) * 0.8;
  giftPile.add(g);
}
scene.add(giftPile);

// 主角礼物：照片从这里弹出
const heroGift = createGift(0.92, 0xb3261f, 0xffd98a);
scene.add(heroGift);

const giftSpark = new THREE.Sprite(
  new THREE.SpriteMaterial({
    map: makeGlowTexture(256, 'rgba(255,238,200,0.95)', 'rgba(255,170,60,0)'),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  })
);
giftSpark.scale.set(1.6, 1.6, 1);
scene.add(giftSpark);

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

const photoUniforms = {
  uTex: { value: null },
  uProgress: { value: 0 },
  uOpacity: { value: 0 },
  uViewAspect: { value: 4 / 3 },
  uTime: { value: 0 }
};

const photoMaterial = new THREE.ShaderMaterial({
  uniforms: photoUniforms,
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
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
  `,
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide
});

const photoMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), photoMaterial);
photoMesh.position.set(0, 1.05, 3.15);
photoMesh.renderOrder = 10;
scene.add(photoMesh);

const photoState = { aspect: 4 / 3, width: 3.95 };

const loader = new THREE.TextureLoader();
loader.load(
  './assets/photo.jpg',
  (tex) => applyPhoto(tex),
  undefined,
  () => {
    loader.load('./assets/photo-placeholder.svg', (tex) => applyPhoto(tex));
  }
);

function applyPhoto(tex) {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  photoUniforms.uTex.value = tex;

  const img = tex.image;
  const w = img.width || 4;
  const h = img.height || 3;
  photoState.aspect = w / h;

  const height = photoState.width / photoState.aspect;
  photoUniforms.uViewAspect.value = photoState.width / height;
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

function updateHand() {
  if (!handReady || !cameraReady || video.readyState < 2) return;

  const now = performance.now();
  if (now - lastDetectAt < 33) return;
  lastDetectAt = now;

  try {
    const result = handLandmarker.detectForVideo(video, now);
    if (result && result.landmarks && result.landmarks.length > 0) {
      openness = computeOpenness(result.landmarks[0]);
      lastHandSeenAt = now;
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
  giftX: 0,
  giftY: -2.7,
  giftScale: 1,
  width: 3.95
};

function updateLayout() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const aspect = w / h;
  const isLandscape = aspect > 1.02;

  layout.landscape = isLandscape;

  if (isLandscape) {
    const spread = Math.min(3.15, aspect * 1.6);
    layout.treeX = spread;
    layout.photoX = -Math.min(3.0, aspect * 1.45);
    layout.photoY = 0.75;
    layout.giftX = layout.photoX;
    layout.giftY = -2.3;
    layout.giftScale = 1;
    layout.width = Math.min(4.6, 2.9 + aspect * 0.65);
  } else {
    layout.treeX = 0;
    layout.photoX = 0;
    layout.photoY = 1.0;
    layout.giftX = 0;
    layout.giftY = -2.3;
    layout.giftScale = 0.7;
    layout.width = Math.min(2.9, aspect * 4.6);
  }

  photoState.width = layout.width;

  heroGift.scale.setScalar(layout.giftScale);
  heroGift.position.set(layout.giftX, layout.giftY, 3.2);
  giftPile.position.set(layout.treeX - 0.45, -3.55, 0.5);
  giftPile.scale.setScalar(0.85);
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
});

function easeOutCubic(x) { return 1 - Math.pow(1 - x, 3); }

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

  // 树：张开手掌时旋转变慢
  const spin = THREE.MathUtils.lerp(0.42, 0.055, eased);
  treeGroup.rotation.y += dt * spin;
  treeGroup.position.x = layout.treeX;

  // 树整体呼吸
  const breathe = 1 + Math.sin(time * 0.8) * 0.006;
  treeGroup.scale.setScalar(breathe);

  // 礼物开盖
  const lid = heroGift.userData.lid;
  const lidOpen = easeOutCubic(Math.min(1, p * 1.35));
  lid.rotation.x = -lidOpen * 2.15;

  // 盒口的光
  const boxTopY = layout.giftY + heroGift.userData.height * layout.giftScale + 0.15;
  giftSpark.position.set(layout.giftX, boxTopY + p * 0.2, 3.2);
  const sparkScale = 1.15 + p * 1.5;
  giftSpark.scale.set(sparkScale, sparkScale, 1);
  giftSpark.material.opacity = (0.55 + 0.45 * Math.sin(time * 3.2)) * (1 - p * 0.72) + 0.12;

  treeMaterial.uniforms.uTime.value = time;
  treeMaterial.uniforms.uDim.value = THREE.MathUtils.lerp(1, 0.34, eased);

  starSprite.material.opacity = 0.82 + 0.14 * Math.sin(time * 1.6);
  starSprite.scale.setScalar(1.05 + Math.sin(time * 1.2) * 0.045);

  // 照片：从礼物盒里弹出来，再收回去
  const pop = easeOutCubic(Math.min(1, p * 1.08));
  const scaleFactor = THREE.MathUtils.lerp(0.10, 1, pop);
  const width = photoState.width * scaleFactor;
  const height = width / photoState.aspect;

  const startX = layout.giftX;
  const startY = layout.giftY + heroGift.userData.height * layout.giftScale + 0.1;
  const targetY = layout.photoY;

  photoMesh.scale.set(width, height, 1);
  photoMesh.position.x = THREE.MathUtils.lerp(startX, layout.photoX, pop);
  photoMesh.position.y = THREE.MathUtils.lerp(startY, targetY, pop) + Math.sin(pop * Math.PI) * 0.55;
  photoMesh.position.z = THREE.MathUtils.lerp(3.25, 3.12, pop);
  photoMesh.rotation.z = THREE.MathUtils.lerp(-0.16, 0, pop);
  photoMesh.rotation.x = THREE.MathUtils.lerp(0.22, 0, pop);

  photoUniforms.uProgress.value = clamp01(p * 1.08);
  photoUniforms.uOpacity.value = smoothstep(0.02, 0.35, p);
  photoUniforms.uTime.value = time;

  // 相机轻微推近
  camera.position.z = THREE.MathUtils.lerp(13.4, 12.95, eased);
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









