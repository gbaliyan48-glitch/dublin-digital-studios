import * as THREE from 'https://unpkg.com/three@0.160.0/build/three.module.js';
import { RoomEnvironment } from 'https://unpkg.com/three@0.160.0/examples/jsm/environments/RoomEnvironment.js';

const D = Math.PI / 180;
const GLASS = {
  purple: 0x8b5cf6,
  blue: 0x3b82f6,
  green: 0x22c55e,
  yellow: 0xffd600
};

// Object layout taken from definition_of_creativity.spline (position, rotation in degrees, scale)
const LAYOUT = [
  { k: 'helix', p: [-298.5, -103.1, -223.7], r: [42.0, -17.8, 28.5], s: 0.30, c: 'purple' },
  { k: 'helix', p: [198.9, 136.2, -229.7], r: [17.5, 27.0, 30.7], s: 0.44, c: 'blue' },
  { k: 'torus', p: [314.5, 114.3, -253.5], r: [-37.5, 14.6, 10.9], s: 0.60, c: 'yellow' },
  { k: 'torus', p: [-281.3, 194.0, -241.2], r: [-26.7, -28.5, -13.5], s: 0.40, c: 'green' },
  { k: 'torus', p: [-46.1, -114.1, -214.1], r: [-41.3, -36.7, 0], s: 0.40, c: 'purple' },
  { k: 'ring', p: [-171.7, -80.5, -154.3], r: [90, 0, -27.3], s: 1, c: 'blue' },
  { k: 'ring', p: [-364.2, 76.6, -268.5], r: [12.8, 36.9, 17.1], s: 1, c: 'yellow' },
  { k: 'ring', p: [289.9, -24.9, -205.8], r: [101.2, 0, 9.6], s: 1, c: 'green' },
  { k: 'diamond', p: [-120, 150, -200], r: [20, 30, 10], s: 1, c: 'green' },
  { k: 'diamond', p: [150, -150, -180], r: [-15, 20, -20], s: 0.8, c: 'purple' },
  { k: 'diamond', p: [400, -120, -300], r: [10, -30, 15], s: 1.1, c: 'blue' },
  { k: 'blob', p: [0, 0, -156.2], r: [0, 0, 0], s: 1, c: 'yellow' }
];

function helixGeometry() {
  class Helix extends THREE.Curve {
    getPoint(t) {
      const a = t * Math.PI * 2 * 4;
      return new THREE.Vector3(Math.cos(a) * 70, (t - 0.5) * 320, Math.sin(a) * 70);
    }
  }
  return new THREE.TubeGeometry(new Helix(), 400, 22, 24, false);
}

function geometryFor(k) {
  switch (k) {
    case 'helix': return helixGeometry();
    case 'torus': return new THREE.TorusGeometry(90, 34, 48, 120);
    case 'ring': return new THREE.TorusGeometry(42, 7, 32, 100);
    case 'diamond': {
      const g = new THREE.OctahedronGeometry(30, 0);
      g.scale(1, 1.45, 1);
      return g;
    }
    default: return new THREE.SphereGeometry(110, 64, 64);
  }
}

function glass(color, blob) {
  return new THREE.MeshPhysicalMaterial({
    color,
    metalness: 0,
    roughness: blob ? 0.05 : 0.12,
    transmission: blob ? 0.96 : 0.75,
    thickness: blob ? 60 : 30,
    ior: 1.45,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
    iridescence: 0.35,
    transparent: true,
    opacity: blob ? 0.55 : 1,
    envMapIntensity: 1.25
  });
}

const easeOutBack = (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
const easeOut = (t) => 1 - Math.pow(1 - t, 3);

function init(root) {
  if (root.dataset.ready) return;
  root.dataset.ready = '1';
  const stage = root.querySelector('.crx-stage');
  const canvas = document.createElement('canvas');
  stage.appendChild(canvas);
  root.__crxCanvas = canvas;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (e) {
    root.classList.add('crx-nogl');
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const camera = new THREE.PerspectiveCamera(45, 1, 1, 4000);
  camera.position.set(0, 3, 460.9);

  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(200, 300, 300);
  scene.add(key, new THREE.AmbientLight(0xffffff, 0.6));

  const world = new THREE.Group();
  scene.add(world);

  const items = LAYOUT.map((o, i) => {
    const mesh = new THREE.Mesh(geometryFor(o.k), glass(GLASS[o.c], o.k === 'blob'));
    mesh.position.set(...o.p);
    mesh.rotation.set(o.r[0] * D, o.r[1] * D, o.r[2] * D);
    mesh.scale.setScalar(reduce ? o.s : 0.0001);
    world.add(mesh);
    return {
      mesh, base: new THREE.Vector3(...o.p), baseRot: mesh.rotation.clone(), s: o.s,
      delay: o.k === 'blob' ? 0 : 0.12 + i * 0.09,
      phase: Math.random() * Math.PI * 2,
      spin: (o.k === 'helix' || o.k === 'diamond') ? 0.35 : 0.18,
      from: new THREE.Vector3(o.p[0] * 1.6, o.p[1] * 1.6 - 120, o.p[2] - 400)
    };
  });

  const resize = () => {
    const w = root.clientWidth, h = root.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // keep the whole layout in frame on narrow screens
    camera.position.z = w < 700 ? 460.9 * Math.min(2.1, 900 / w) : 460.9 * Math.max(1, 1180 / w);
    camera.updateProjectionMatrix();
  };
  resize();
  new ResizeObserver(resize).observe(root);

  let pointer = { x: 0, y: 0 }, tilt = { x: 0, y: 0 };
  root.addEventListener('pointermove', (e) => {
    const r = root.getBoundingClientRect();
    pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    pointer.y = ((e.clientY - r.top) / r.height) * 2 - 1;
  });
  root.addEventListener('pointerleave', () => { pointer.x = 0; pointer.y = 0; });

  let visible = false, started = reduce ? 0 : null, raf = 0;
  const clock = new THREE.Clock();

  const frame = () => {
    raf = 0;
    if (!visible) return;
    const t = clock.getElapsedTime();
    if (started === null) { started = t; root.classList.add('crx-in'); }
    const since = t - started;
    for (const it of items) {
      const p = reduce ? 1 : Math.min(1, Math.max(0, (since - it.delay) / 1.4));
      const e = easeOut(p);
      it.mesh.scale.setScalar(Math.max(0.0001, it.s * (reduce ? 1 : easeOutBack(p))));
      const fy = reduce ? 0 : Math.sin(t * 0.9 + it.phase) * 10;
      it.mesh.position.set(
        it.from.x + (it.base.x - it.from.x) * e,
        it.from.y + (it.base.y - it.from.y) * e + fy * e,
        it.from.z + (it.base.z - it.from.z) * e
      );
      if (!reduce) {
        it.mesh.rotation.x = it.baseRot.x + Math.sin(t * 0.5 + it.phase) * 0.15;
        it.mesh.rotation.y = it.baseRot.y + t * it.spin;
      }
    }
    tilt.x += (pointer.y * 0.12 - tilt.x) * 0.05;
    tilt.y += (pointer.x * 0.18 - tilt.y) * 0.05;
    world.rotation.set(tilt.x, tilt.y, 0);
    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  };

  new IntersectionObserver(([en]) => {
    visible = en.isIntersecting;
    if (visible && !raf) { clock.getDelta(); raf = requestAnimationFrame(frame); }
  }, { threshold: 0.15 }).observe(root);
}

const scan = () => document.querySelectorAll('.crx').forEach((root) => {
  if (root.dataset.ready && root.__crxCanvas) {
    const stage = root.querySelector('.crx-stage');
    if (stage && root.__crxCanvas.parentNode !== stage) stage.appendChild(root.__crxCanvas);
    return;
  }
  init(root);
});
scan();
new MutationObserver(scan).observe(document.documentElement, { childList: true, subtree: true });
