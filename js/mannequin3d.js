// 3D mannequin built from simple primitives with Three.js. Drag to rotate, pinch to zoom.

import * as THREE from 'three';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { TYPES } from './catalog.js';
import { patternCanvas, palette } from './replica.js';
import { bodyMetrics } from './mannequin2d.js';
import { formalityOf } from './engine.js';

export function mount3D(container, outfit, profile) {
  const m = bodyMetrics(profile);
  const H = m.hcm / 100, s = H / 1.75, w = m.w;
  const heads = m.heads, u = H / heads;
  const Y = {
    ankle: 0.05 * H, knee: 0.28 * H, crotch: 0.505 * H, hip: 0.55 * H,
    waist: H - 3 * u, chest: H - 2 * u, shoulder: H - 1.35 * u, neck: H - 1.0 * u, head: H - 0.5 * u,
  };
  Y.wrist = Y.crotch - 0.12 * u;
  Y.elbow = Y.shoulder + (Y.wrist - Y.shoulder) * 0.46;
  const R = { hip: 0.165 * w * s, waist: 0.145 * w * s, chest: 0.165 * w * s, sh: 0.17 * w * s * m.shoulder };
  const DEPTH = 0.64;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.innerHTML = '';
  container.appendChild(renderer.domElement);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8478, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(1.5, 3, 2.5); scene.add(key);
  const rim = new THREE.DirectionalLight(0xffffff, 0.6); rim.position.set(-2, 2, -2); scene.add(rim);

  const disposables = [];
  const track = o => { disposables.push(o); return o; };
  const skin = track(new THREE.MeshStandardMaterial({ color: m.skin, roughness: 0.55, metalness: 0.05 }));
  const fabricCache = new Map();
  const fabric = (item, rep = [6, 6]) => {
    const k = item.id + rep.join('x');
    if (fabricCache.has(k)) return fabricCache.get(k);
    let mat;
    if (!item.pattern || item.pattern === 'solid') {
      mat = new THREE.MeshStandardMaterial({ color: palette(item).base, roughness: 0.9, side: THREE.DoubleSide });
    } else {
      const tex = track(new THREE.CanvasTexture(patternCanvas(item, 256, 8)));
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(rep[0], rep[1]);
      mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, side: THREE.DoubleSide });
    }
    fabricCache.set(k, track(mat));
    return mat;
  };

  const root = new THREE.Group();
  scene.add(root);

  // Torso profile: radius as a function of height.
  const prof = [[Y.crotch - 0.02, 0.03], [Y.crotch + 0.02, R.hip * 0.92], [Y.hip, R.hip], [Y.waist, R.waist], [Y.chest, R.chest], [Y.shoulder - 0.03, R.sh], [Y.shoulder + 0.025, 0.075 * s], [Y.neck - 0.01, 0.055 * s]];
  const radiusAt = y => {
    for (let i = 0; i < prof.length - 1; i++) {
      const [y0, r0] = prof[i], [y1, r1] = prof[i + 1];
      if (y >= y0 && y <= y1) return r0 + (r1 - r0) * (y - y0) / (y1 - y0);
    }
    return y < prof[0][0] ? prof[0][1] : prof[prof.length - 1][1];
  };
  const lathe = (y0, y1, pad, mat, gap = 0, steps = 18) => {
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const y = y0 + (y1 - y0) * i / steps;
      pts.push(new THREE.Vector2(radiusAt(y) + pad, y));
    }
    const geo = track(new THREE.LatheGeometry(pts, 40, gap / 2, Math.PI * 2 - gap));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.scale.z = DEPTH;
    root.add(mesh);
    return mesh;
  };
  const limb = (a, b, r1, r2, mat, caps = true) => {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    const geo = track(new THREE.CylinderGeometry(r2, r1, len, 24, 1, !caps));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(a).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    root.add(mesh);
    if (caps) {
      for (const [p, r] of [[a, r1], [b, r2]]) {
        const sp = new THREE.Mesh(track(new THREE.SphereGeometry(r, 20, 14)), mat);
        sp.position.copy(p); root.add(sp);
      }
    }
    return mesh;
  };
  const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);

  // Arm and leg joint positions.
  const armX = R.sh + 0.03 * s, armR = 0.045 * w * s, wristR = 0.03 * s * Math.sqrt(w);
  const arm = side => ({ sh: V(side * (armX - 0.01 * s), Y.shoulder - 0.065 * s), el: V(side * (armX + 0.025), Y.elbow), wr: V(side * (armX + 0.045), Y.wrist) });
  const legX = 0.085 * w * s, thighR = 0.075 * w * s, kneeR = 0.05 * s * Math.sqrt(w), ankleR = 0.034 * s;
  const leg = side => ({ hip: V(side * legX, Y.crotch + 0.04), kn: V(side * legX * 0.92, Y.knee), an: V(side * legX * 0.88, Y.ankle) });
  const lerpR = (a, b, t) => a + (b - a) * t;

  // Body.
  const head = new THREE.Mesh(track(new THREE.SphereGeometry(0.1 * s, 32, 24)), skin);
  head.scale.set(0.9, 1.18, 1); head.position.set(0, Y.head, 0); root.add(head);
  limb(V(0, Y.neck - 0.04), V(0, Y.head - 0.06), 0.05 * s, 0.045 * s, skin, false);
  lathe(Y.crotch - 0.02, Y.neck - 0.01, 0, skin);
  for (const sd of [-1, 1]) {
    const a = arm(sd), l = leg(sd);
    limb(a.sh, a.el, armR, armR * 0.8, skin); limb(a.el, a.wr, armR * 0.8, wristR, skin);
    const hand = new THREE.Mesh(track(new THREE.SphereGeometry(0.045 * s, 16, 12)), skin);
    hand.scale.set(0.7, 1.4, 0.9); hand.position.copy(a.wr).add(V(sd * 0.005, -0.07 * s)); root.add(hand);
    limb(l.hip, l.kn, thighR, kneeR, skin); limb(l.kn, l.an, kneeR, ankleR, skin);
  }

  const { top, bottom, outer, shoes } = outfit;
  const tucked = top && formalityOf(top) >= 3 && TYPES[top.type]?.collar === 'shirt';

  if (bottom) {
    const t = TYPES[bottom.type] || {};
    const mat = fabric(bottom, [3, 6]);
    const end = t.length === 'knee' ? Y.knee - 0.04 : Y.ankle + 0.02;
    const taper = t.fit === 'tailored' ? 0.92 : 1.05;
    lathe(Y.crotch - 0.03, Y.waist + 0.03, 0.014, mat);
    for (const sd of [-1, 1]) {
      const l = leg(sd);
      if (end >= Y.knee) {
        const tEnd = (Y.crotch - end) / (Y.crotch - Y.knee);
        const p = new THREE.Vector3().lerpVectors(l.hip, l.kn, tEnd);
        limb(l.hip, p, thighR + 0.016, lerpR(thighR, kneeR, tEnd) + 0.022, mat, false);
      } else {
        limb(l.hip, l.kn, thighR + 0.016, kneeR + 0.03 * taper, mat, false);
        limb(l.kn, V(l.an.x, end), kneeR + 0.03 * taper, (ankleR + 0.035) * taper, mat, false);
      }
    }
  }

  if (top) {
    const t = TYPES[top.type] || {};
    const mat = fabric(top, [5, 5]);
    const y0 = tucked ? Y.waist - 0.02 : Y.hip - 0.02;
    lathe(y0, Y.neck - 0.02, tucked ? 0.008 : 0.02, mat);
    const sleeveEnd = t.sleeve === 'short' ? 0.55 : 1;
    for (const sd of [-1, 1]) {
      const a = arm(sd);
      if (sleeveEnd < 1) {
        const p = new THREE.Vector3().lerpVectors(a.sh, a.el, 0.75);
        limb(a.sh, p, armR + 0.018, armR + 0.02, mat, false);
        const cap = new THREE.Mesh(track(new THREE.SphereGeometry(armR + 0.018, 18, 12)), mat); cap.position.copy(a.sh); root.add(cap);
      } else {
        limb(a.sh, a.el, armR + 0.012, armR * 0.8 + 0.012, mat);
        limb(a.el, V(a.wr.x, Y.wrist + 0.015), armR * 0.8 + 0.012, wristR + 0.014, mat, false);
      }
    }
    if (t.collar === 'shirt' || t.collar === 'polo') {
      const collar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.058 * s, 0.07 * s, 0.05, 28, 1, true)), mat);
      collar.position.set(0, Y.neck - 0.02, 0); root.add(collar);
    }
  }

  if (outer) {
    const t = TYPES[outer.type] || {};
    const mat = fabric(outer, [5, 5]);
    const y0 = t.style === 'tailored' ? Y.crotch - 0.03 : Y.hip - 0.05;
    lathe(y0, Y.neck - 0.03, 0.032, mat, 0.55);
    for (const sd of [-1, 1]) {
      const a = arm(sd);
      limb(a.sh, a.el, armR + 0.026, armR * 0.8 + 0.024, mat);
      limb(a.el, V(a.wr.x, Y.wrist + 0.035), armR * 0.8 + 0.024, wristR + 0.026, mat, false);
    }
  }

  // Feet / shoes.
  const shoeMat = shoes ? fabric(shoes, [2, 2]) : skin;
  const soleMat = track(new THREE.MeshStandardMaterial({ color: shoes && TYPES[shoes.type]?.shoe === 'sneaker' ? 0xf0f0f0 : 0x241f1c, roughness: 0.8 }));
  for (const sd of [-1, 1]) {
    const l = leg(sd);
    const foot = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.045 * s, 0.17 * s, 6, 16)), shoeMat);
    foot.rotation.x = Math.PI / 2; foot.scale.set(1, 1, 0.75);
    foot.position.set(l.an.x, 0.04 * s, 0.05 * s); root.add(foot);
    if (shoes) {
      if (TYPES[shoes.type]?.shoe === 'boot') limb(V(l.an.x, 0.02), V(l.an.x, Y.ankle + 0.07), ankleR + 0.02, ankleR + 0.02, shoeMat, false);
      const sole = new THREE.Mesh(track(new THREE.BoxGeometry(0.095 * s, 0.018, 0.28 * s)), soleMat);
      sole.position.set(l.an.x, 0.009, 0.05 * s); root.add(sole);
    }
  }

  // Floor shadow.
  const shadow = new THREE.Mesh(track(new THREE.CircleGeometry(0.35 * s, 32)), track(new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.08 })));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.001; root.add(shadow);

  camera.position.set(0.6 * s, H * 0.62, H * 2.7);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, H * 0.5, 0);
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.minDistance = H * 1.0; controls.maxDistance = H * 4;
  controls.minPolarAngle = 0.3; controls.maxPolarAngle = Math.PI / 2 + 0.1;
  controls.autoRotate = true; controls.autoRotateSpeed = 1.2;
  controls.addEventListener('start', () => { controls.autoRotate = false; });
  controls.update();

  const resize = () => {
    const wpx = container.clientWidth || 300, hpx = container.clientHeight || 480;
    renderer.setSize(wpx, hpx, false);
    renderer.domElement.style.width = '100%'; renderer.domElement.style.height = '100%';
    camera.aspect = wpx / hpx; camera.updateProjectionMatrix();
  };
  resize();
  const ro = new ResizeObserver(resize); ro.observe(container);
  renderer.setAnimationLoop(() => { controls.update(); renderer.render(scene, camera); });

  return {
    dispose() {
      renderer.setAnimationLoop(null);
      ro.disconnect(); controls.dispose();
      disposables.forEach(d => d.dispose && d.dispose());
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
