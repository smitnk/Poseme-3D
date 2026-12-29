import {sets,calibrate,createGuides} from './guides.js';
import {moods,drawTransitions} from './actor-faces.js';
import {readAnimated,matchStudio,convert,player,playable,inPlace} from './animated-import.js';
import {guardJoint} from './joint-limits.js';
import {preserveVolume} from './volume.js';
import {connectRig,detect,roles} from './retarget.js';
import {createPad} from './pose-pad.js';
import {renderMovie} from './video.js';
import { initEyes, faceOptions, applyEyes } from './biscuit-eyes.js';
import { library } from './library.js';
import { facePack } from './face-pack.js';
import { cameraBookmarkRows } from './camera-bookmarks.js';
import { jointKey, gripOptions, hasFace } from './adapters.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { OutlineEffect } from 'three/addons/effects/OutlineEffect.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { polygonizeSdf } from './lib/sdf.js';
import { animatedGLB, actionStore } from './action-file.js';
import {salon,style as wear,hairPanel,lipPanel} from './salon.js';
import {faceEditor} from './face-editor.js';
import {initializeFace,animateLooks} from './face-surface.js';
import { supports,setLook,validLook,updated,morph,skeletonPose,validSkeletonPose,applySkeletonPose,positionState,placeBones,validPositions,facingClip, applyFrame, captureFrame, newAction, validAction, expressions, syncScale, cast, initRig, lift, poseRig, posesFor, mirrorRig, region, grips, grip, expression, actionsFor, makeClip } from './studio.js';
import { SDF } from './characters.js';

const $ = (s) => document.querySelector(s);
const D2R = Math.PI / 180;

// ---------- scene ----------
const ENV_I = 0.3, HEMI_I = 0.84, SUN_I = 2.5; // environment light was added, so hemisphere / sun are a bit lower than before
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.setSize(innerWidth, innerHeight, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const stage = $('#stage');
stage.prepend(renderer.domElement);

const effect = new OutlineEffect(renderer, { defaultThickness: 0.011, defaultColor: [0, 0, 0], defaultAlpha: 1 });
let outlines = false;
let pendingDraw=true, renderUntil = 0; // keep drawing until this time (see the render loop at the bottom)
function requestRender() { pendingDraw=true; renderUntil = performance.now() + 150; }
requestRender();
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xc7d2df);
const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.05, 200);
const guides=createGuides(stage,camera);
const orbit = new OrbitControls(camera, renderer.domElement);
orbit.minDistance = 0.05; // zoom right into a room / prop
function resetView() { camera.near = 0.05; camera.updateProjectionMatrix(); camera.position.set(0, 1.3, 4.8); orbit.target.set(0, 1, 0); orbit.update(); }
resetView();

// image-based light so metallic / rough imported materials are not dark (toon materials ignore it)
{ const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose(); }
scene.environmentIntensity = ENV_I;
scene.add(new THREE.HemisphereLight(0xffffff, 0x666666, HEMI_I));
const sun = new THREE.DirectionalLight(0xffffff, SUN_I);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 0.5, far: 40 });
sun.shadow.bias = -0.00055;
sun.shadow.normalBias = 0.012;
scene.add(sun, sun.target);
const light = { az: 30, el: 55, power: SUN_I };
const arrows = new THREE.Group();
for (let i = -1; i <= 1; i++) {
  const a = new THREE.ArrowHelper(new THREE.Vector3(0, -1, 0), new THREE.Vector3(i * 0.25, 0, 0), 0.8, 0xffee00, 0.15, 0.08);
  arrows.add(a);
}
scene.add(arrows);
function updateLight() {
  requestRender();
  const d = new THREE.Vector3().setFromSphericalCoords(1, (90 - light.el) * D2R, light.az * D2R);
  sun.position.copy(d).multiplyScalar(12);
  sun.intensity = light.power;
  arrows.position.copy(d).multiplyScalar(3).add(new THREE.Vector3(0, 1, 0));
  arrows.children.forEach((a) => a.setDirection(d.clone().negate()));
}
updateLight();

const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: 0xb2bfce, roughness: 1 }));
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.002; // below a prop room's own floor (y = 0) so they do not z-fight
floor.receiveShadow = true;
floor.material.userData.outlineParameters = { visible: false };
arrows.traverse((o) => o.material && (o.material.userData.outlineParameters = { visible: false }));
const grid = new THREE.GridHelper(60, 120, 0x8494aa, 0x9dadbf);
grid.position.y = 0.001;
scene.add(floor, grid);

const tc = new TransformControls(camera, renderer.domElement);
tc.setSize(0.73);
tc.setSpace('local');
scene.add(tc.getHelper());
tc.addEventListener('dragging-changed', (e) => { orbit.enabled = !e.value; if (e.value) pushUndo(); });

// ---------- Rig characters (Poseme from the model sheet + variants on the same rig) ----------
// [name, parent, offset, side(+1 L, -1 R, 0 center), group for proportion scaling]
const RIG = [
  ['hips', null, [0, 0, 0], 0, 't'], ['spine', 'hips', [0, 0.14, 0], 0, 't'], ['chest', 'spine', [0, 0.18, 0], 0, 't'],
  ['neck', 'chest', [0, 0.2, 0], 0, 't'], ['head', 'neck', [0, 0.07, 0], 0, 't'],
  ['shoulderL', 'chest', [0.12, 0.15, 0], 1, 's'], ['elbowL', 'shoulderL', [0.27, 0, 0], 1, 'a'], ['wristL', 'elbowL', [0.25, 0, 0], 1, 'a'],
  ['shoulderR', 'chest', [-0.12, 0.15, 0], -1, 's'], ['elbowR', 'shoulderR', [-0.27, 0, 0], -1, 'a'], ['wristR', 'elbowR', [-0.25, 0, 0], -1, 'a'],
  ['hipL', 'hips', [0.09, -0.04, 0], 1, 'h'], ['kneeL', 'hipL', [0, -0.42, 0], 1, 'l'], ['ankleL', 'kneeL', [0, -0.41, 0], 1, 'l'],
  ['hipR', 'hips', [-0.09, -0.04, 0], -1, 'h'], ['kneeR', 'hipR', [0, -0.42, 0], -1, 'l'], ['ankleR', 'kneeR', [0, -0.41, 0], -1, 'l'],
];
const LIMBS = [['shoulderL', 'elbowL', 'wristL', 'arm'], ['shoulderR', 'elbowR', 'wristR', 'arm'],
  ['hipL', 'kneeL', 'ankleL', 'leg'], ['hipR', 'kneeR', 'ankleR', 'leg']];
const STYLES = {
  poseme: { label: 'Poseme (sheet)', color: '#efe9df', head: 0.24, headShape: 'sphere', face: true, torso: 'sdf', sdf: 'poseme', w: 1, hipW: 1.17, arm: 0.062, leg: 0.075, hand: 'sdf', foot: 'ellipsoid', footR: [0.078, 0.06, 0.12], footOff: [0, -0.02, 0.045], armK: 1, legK: 1, torsoK: 1 },
  chibigirl: { label: 'Chibi Girl', color: '#d9d6d1', head: 0.3, headShape: 'sdf', face: false, torso: 'sdf', sdf: 'chibi', noNeck: true, noShoulderBall: true, w: 1, hipW: 1.31, arm: 0.04, leg: 0.085, legTaper: 1.65, hand: 'sdfw', foot: 'sdfw', armK: 0.66, legK: 1, torsoK: 0.63 },
  blob: { label: 'Blob Buddy', color: '#fbfbfd', head: 0.3, headShape: 'ellipsoid', headR: [0.37, 0.27, 0.3], headY: 0.257, face: true, faceKind: 'blob', torso: 'sdf', sdf: 'blob', noNeck: true, noShoulderBall: true, w: 1, hipW: 1.45, arm: 0.062, leg: 0.074, hand: 'none', foot: 'ellipsoid', footR: [0.092, 0.052, 0.115], footOff: [0, -0.025, 0.03], armK: 0.63, legK: 0.39, torsoK: 0.6 },
  female: { label: 'Poseme Girl', color: '#f2e4d6', head: 0.235, headShape: 'sphere', face: true, lashes: true, hair: true, torso: 'smooth', w: 0.88, hipW: 1.15, arm: 0.042, leg: 0.058, hand: 'glove', foot: 'boot', armK: 0.95, legK: 1.03, torsoK: 0.95 },
  chibi: { label: 'Chibi', color: '#efe9df', head: 0.33, headShape: 'sphere', face: true, torso: 'smooth', w: 0.9, arm: 0.045, leg: 0.06, hand: 'glove', foot: 'boot', armK: 0.62, legK: 0.55, torsoK: 0.7 },
  mannequin: { label: 'Mannequin', color: '#d8b48a', joint: '#a07a50', head: 0.15, headShape: 'egg', face: false, torso: 'smooth', w: 1, arm: 0.04, leg: 0.055, hand: 'mitten', foot: 'shoe', armK: 1.1, legK: 1.12, torsoK: 1.05, balls: true },
  stickbot: { label: 'Stick Bot', color: '#e6e6e6', joint: '#8f8f8f', head: 0.13, headShape: 'sphere', face: false, torso: 'stick', w: 1, arm: 0.022, leg: 0.026, hand: 'ball', foot: 'shoe', armK: 1.05, legK: 1.1, torsoK: 1, balls: true },
  squarebot: { label: 'Square Stick Bot', color: '#e0e0e0', joint: '#8a8a8a', head: 0.13, headShape: 'box', face: false, torso: 'box', w: 1, arm: 0.03, leg: 0.036, hand: 'box', foot: 'box', armK: 1, legK: 1.05, torsoK: 1, balls: true, square: true },
};
const DOT_COLOR = { 1: 0xe04444, '-1': 0x4466dd, 0: 0x33cc55 };
const dotGeo = new THREE.SphereGeometry(1, 12, 8);

function makeDot(side, size) {
  const d = new THREE.Mesh(dotGeo, new THREE.MeshBasicMaterial({ color: DOT_COLOR[side], depthTest: false, transparent: true, opacity: 0.9 }));
  d.scale.setScalar(size);
  d.renderOrder = 999;
  d.userData.isDot = true;
  return d;
}

// Blob Buddy face from its sheet: dot eyes, wavy smile with cheek curls, open-mouth phonemes
const EXPRESSIONS = ['smile','neutral','surprised','sad','angry','wink','laugh','grin'];
function drawFace(c) {
  if(c.rig&&c.surface&&!c.look)c.surface.original();
  requestRender();
}
const sdfCache = {};
const sdfGeo = (key, desc) => (sdfCache[key] ??= polygonizeSdf(desc));

// Free GPU resources of a removed object, skipping shared ones (dot sphere, cached SDF meshes, toon ramp).
// shortcut: glTF clones share geometry/textures with the cached source; disposing them just re-uploads on next use.
function disposeObject(obj) {
  const shared = new Set([dotGeo, ...Object.values(sdfCache)]);
  const mats = new Set();
  obj.traverse((o) => {
    if (o.geometry && !shared.has(o.geometry)) o.geometry.dispose();
    if (o.skeleton) o.skeleton.dispose();
    for (const m of [].concat(o.material || [], o.userData?.pbrMat || [])) mats.add(m);
  });
  for (const m of mats) {
    for (const v of Object.values(m)) if (v?.isTexture && v !== toonRamp) v.dispose();
    m.dispose();
  }
}
const parseJSON = (text, fallback) => { try { return JSON.parse(text) ?? fallback; } catch { return fallback; } };

const lathe = (pts, sx = 1, sy = 1) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r * sx, y * sy)), 28);

function buildRig(type) {
  const st = type==='skeleton' ? {...STYLES.stickbot,label:'Pose skeleton',color:'#25374e',joint:'#12bc89',head:.112,arm:.019,leg:.023} : STYLES[type];
  const c = { type, rig: true, style: st, group: new THREE.Group(), joints: {}, dots: [], color: st.color, expr: 'smile', hand: 'relaxed',
    squash: 1, size: 1, hose: false, bend: 1, tubes: [], balls: [], fingers: { 1: [], '-1': [] } };
  c.mat = new THREE.MeshStandardMaterial({ color: c.color, roughness: 0.55 });
  c.jointMat = st.joint ? new THREE.MeshStandardMaterial({ color: st.joint, roughness: 0.5 }) : c.mat;
  const K = { t: [1, st.torsoK, 1], s: [st.w, st.torsoK, 1], a: [st.armK, 1, 1], h: [st.w * (st.hipW || 1), st.legK, 1], l: [1, st.legK, 1] };
  c.hipsY = 0.08 + 0.87 * st.legK;
  const mesh = (geo, parent, pos, scale, mat = c.mat, stretchy = false) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...pos); if (scale) m.scale.set(...scale);
    m.castShadow = m.receiveShadow = true; m.userData.char = c;
    if (stretchy) { m.userData.basePos = m.position.clone(); m.userData.baseScale = m.scale.clone(); parent.userData.stretchy.push(m); }
    parent.add(m); return m;
  };
  for (const [name, parent, off, side, g] of RIG) {
    const j = new THREE.Object3D();
    j.name = name; j.position.set(...off).multiply(new THREE.Vector3(...K[g]));
    if (name === 'hips') j.position.y = c.hipsY;
    j.userData = { base: j.position.clone(), stretch: 1, side, stretchy: [] };
    (parent ? c.joints[parent] : c.group).add(j);
    c.joints[name] = j;
    const dot = makeDot(side, name === 'hips' ? 0.045 : 0.032);
    dot.userData.joint = j; dot.userData.char = c;
    j.add(dot); c.dots.push(dot);
  }
  const J = c.joints, tk = st.torsoK, w = st.w, hw = w * (st.hipW || 1);
  // torso
  if (st.torso === 'sdf') {
    // torso shapes come from the img2threejs sculpt spec, split in two so the spine can bend
    const g = SDF[st.sdf], spineY = c.hipsY + 0.14 * tk;
    mesh(sdfGeo(st.sdf + '-lower', g.lower), J.hips, [0, -c.hipsY, 0], null, c.mat, true);
    mesh(sdfGeo(st.sdf + '-upper', g.upper), J.spine, [0, -spineY, 0], null, c.mat, true);
  } else if (st.torso === 'smooth') {
    mesh(lathe([[0, -0.11], [0.08, -0.105], [0.125, -0.06], [0.13, 0.0], [0.115, 0.07], [0.1, 0.1], [0, 0.1]], hw, tk), J.hips, [0, 0, 0], [1, 1, 0.78], c.mat, true);
    mesh(lathe([[0, -0.06], [0.112, -0.06], [0.095, 0.07], [0.105, 0.16], [0.11, 0.21], [0, 0.21]], w * (st.hipW ? 0.9 : 1), tk), J.spine, [0, 0, 0], [1, 1, 0.78], c.mat, true);
    mesh(lathe([[0, -0.07], [0.1, -0.07], [0.135, 0.06], [0.14, 0.14], [0.115, 0.21], [0.06, 0.245], [0, 0.25]], w, tk), J.chest, [0, 0, 0], [1, 1, 0.74], c.mat, true);
  } else if (st.torso === 'stick') {
    const bar = (parent, len, r, horiz) => { const m = mesh(new THREE.CylinderGeometry(r, r, len, 10), parent, horiz ? [0, horiz, 0] : [0, len / 2, 0], null, c.mat, !horiz); if (horiz) m.rotation.z = Math.PI / 2; };
    bar(J.hips, 0.14 * tk, 0.025); bar(J.spine, 0.18 * tk, 0.025); bar(J.chest, 0.2 * tk, 0.025);
    bar(J.chest, 0.24 * w, 0.02, 0.15 * tk); bar(J.hips, 0.18 * hw, 0.02, -0.04 * st.legK);
    mesh(new THREE.SphereGeometry(0.045, 14, 10), J.hips, [0, 0, 0], null, c.jointMat);
  } else {
    mesh(new THREE.BoxGeometry(0.24 * hw, 0.13 * tk, 0.14), J.hips, [0, 0, 0], null, c.mat, true);
    mesh(new THREE.BoxGeometry(0.18 * w, 0.16 * tk, 0.12), J.spine, [0, 0.09 * tk, 0], null, c.mat, true);
    mesh(new THREE.BoxGeometry(0.3 * w, 0.22 * tk, 0.16), J.chest, [0, 0.11 * tk, 0], null, c.mat, true);
  }
  const nr = st.torso === 'stick' ? 0.02 : 0.045 * w;
  if (!st.noNeck && st.torso !== 'sdf') mesh(new THREE.CylinderGeometry(nr, nr * 1.1, 0.12, 12), J.neck, [0, 0.03, 0], null, c.mat, true);
  // head
  const hr = st.head;
  const headGeo = st.headShape === 'box' ? new THREE.BoxGeometry(hr * 1.7, hr * 1.7, hr * 1.7) : st.headShape === 'ellipsoid' ? new THREE.SphereGeometry(1, 56, 32) : new THREE.SphereGeometry(hr, 48, 32);
  c.group.updateMatrixWorld(true);
  const wp = (j) => J[j].getWorldPosition(new THREE.Vector3()).negate().toArray();
  const head = st.headShape === 'sdf' ? mesh(sdfGeo(st.sdf + '-head', SDF[st.sdf].head), J.head, wp('head'), null, c.mat, true) : mesh(headGeo, J.head, [0, st.headY ?? hr * 0.9, 0], st.headShape === 'egg' ? [0.82, 1.12, 0.9] : st.headR || null, c.headMat || c.mat, true);
  if (st.hair) {
    const hairMat = new THREE.MeshStandardMaterial({ color: '#4a3326', roughness: 0.7 });
    mesh(new THREE.SphereGeometry(0.095, 20, 14), J.head, [0, hr * 1.55, -hr * 0.55], null, hairMat, true);
    mesh(new THREE.SphereGeometry(hr * 1.02, 40, 20, 0, Math.PI * 2, 0, Math.PI * 0.38), J.head, [0, hr * 0.9, -0.01], null, hairMat, true);
  }
  if(st.hair)J.head.children.slice(-2).forEach(m=>m.name='OriginalHair');
  void head;
  for (const s of [1, -1]) {
    const S = s === 1 ? 'L' : 'R';
    const ball = (j, r) => { const b = mesh(new THREE.SphereGeometry(r, 16, 12), J[j + S], [0, 0, 0], null, c.jointMat); c.balls.push(b); return b; };
    if (!st.noShoulderBall) ball('shoulder', Math.max(st.arm * 1.15, 0.03));
    c.elbowBalls = (c.elbowBalls || []).concat(ball('elbow', st.arm * (st.balls ? 1.35 : 1)), ball('knee', st.leg * (st.balls ? 1.35 : 1)));
    if (st.balls) { ball('wrist', st.arm * 1.2); ball('ankle', st.leg * 1.2); ball('hip', st.leg * 1.3); }
    const hand = J['wrist' + S];
    if (st.hand === 'sdfw') mesh(sdfGeo(st.sdf + '-hand' + S, SDF[st.sdf]['hand' + S]), hand, wp('wrist' + S), null);
    else if (st.hand === 'sdf') {
      const hm = mesh(sdfGeo(st.sdf + '-hand' + S, SDF[st.sdf][s === 1 ? 'hand' : 'handR']), hand, [0, 0, 0], null);
      hm.rotation.z = s * Math.PI / 2; hm.scale.setScalar(SDF[st.sdf].handScale); // spec hand hangs along -Y; rig arm runs along ±X
    } else if (st.hand === 'none') mesh(new THREE.SphereGeometry(st.arm, 18, 12), hand, [0, 0, 0], null);
    else if (st.hand === 'glove' || st.hand === 'mitten') {
      // cartoon glove: cuff + palm + 3 fingers + thumb (fingers curl for hand poses)
      const fr = st.hand === 'glove' ? 0.03 : 0.019, pk = st.hand === 'glove' ? 1.25 : 0.8;
      if (st.hand === 'glove') mesh(new THREE.CylinderGeometry(0.068, 0.056, 0.07, 16), hand, [s * 0.03, 0, 0], null).rotation.z = Math.PI / 2;
      mesh(new THREE.SphereGeometry(0.07 * pk, 18, 12), hand, [s * 0.09 * pk, 0, 0], [1.15, 0.7, 1.05]);
      [-0.035, 0, 0.035].forEach((z) => {
        const f = new THREE.Group(); f.position.set(s * 0.145 * pk, 0, z * pk); hand.add(f);
        mesh(new THREE.CapsuleGeometry(fr, 0.05 * pk, 4, 10), f, [s * 0.035 * pk, 0, 0], null).rotation.z = Math.PI / 2;
        c.fingers[s].push(f);
      });
      const th = new THREE.Group(); th.position.set(s * 0.08 * pk, 0, 0.055 * pk); th.userData.thumb = true; hand.add(th);
      mesh(new THREE.CapsuleGeometry(fr, 0.035 * pk, 4, 10), th, [s * 0.015, 0, 0.025], null).rotation.x = Math.PI / 2;
      c.fingers[s].push(th);
    } else if (st.hand === 'ball') mesh(new THREE.SphereGeometry(0.04, 14, 10), hand, [s * 0.04, 0, 0], null);
    else mesh(new THREE.BoxGeometry(0.08, 0.03, 0.065), hand, [s * 0.05, 0, 0], null);
    const foot = J['ankle' + S];
    if (st.foot === 'sdfw') mesh(sdfGeo(st.sdf + '-boot' + S, SDF[st.sdf]['boot' + S]), foot, wp('ankle' + S), null);
    else if (st.foot === 'ellipsoid') mesh(new THREE.SphereGeometry(1, 24, 16), foot, st.footOff, st.footR);
    else if (st.foot === 'boot') {
      mesh(new THREE.CylinderGeometry(0.082, 0.075, 0.1, 18), foot, [0, 0.035, 0], null);
      mesh(new THREE.SphereGeometry(0.088, 20, 14), foot, [0, -0.025, 0.06], [1, 0.62, 1.6]);
    } else if (st.foot === 'shoe') mesh(new THREE.SphereGeometry(0.06, 16, 12), foot, [0, -0.03, 0.04], [1, 0.6, 1.8]);
    else mesh(new THREE.BoxGeometry(0.08, 0.05, 0.17), foot, [0, -0.045, 0.04], null);
  }
  for (const l of LIMBS) {
    const t = new THREE.Mesh(new THREE.BufferGeometry(), c.mat);
    t.castShadow = t.receiveShadow = true; t.userData.char = c; t.userData.limb = l;
    c.group.add(t); c.tubes.push(t);
  }
  if(type==='skeleton'){
    // A forward marker and different limb colors keep front and back distinct.
    const mint=new THREE.MeshStandardMaterial({color:0x39dab2});
    mesh(new THREE.SphereGeometry(.032,14,10),J.head,[0,.098,.105],null,mint);
    for(const name of ['spine','chest','neck'])mesh(new THREE.SphereGeometry(.033,14,10),J[name],[0,0,0],null,mint);
    for(const side of ['L','R']){
      const color=new THREE.MeshStandardMaterial({color:side==='L'?0xf36455:0x397af0});
      for(const name of ['shoulder','elbow','wrist','hip','knee','ankle'])
        mesh(new THREE.SphereGeometry(.038,14,10),J[name+side],[0,0,0],null,color);
      mesh(new THREE.BoxGeometry(.09,.047,.062),J['wrist'+side],[side==='L' ? .047:-.047,0,0],null,color);
    }
  }
  drawFace(c);
  c.label=st.label;
  c.refreshStretch=()=>applyStretch(c);
  connectRig(c);
  return c;
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
// widen a tube ring by ring from 1 at the hip to `end` at the ankle (flared trousers / bell-bottoms)
function taper(geo, curve, segs, radial, end) {
  const pos = geo.attributes.position, p = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i <= segs; i++) {
    curve.getPointAt(i / segs, p);
    const k = 1 + (end - 1) * (i / segs) ** 2;
    for (let j = 0; j <= radial; j++) { const n = i * (radial + 1) + j; v.fromBufferAttribute(pos, n).sub(p).multiplyScalar(k).add(p); pos.setXYZ(n, v.x, v.y, v.z); }
  }
  pos.needsUpdate = true; geo.computeVertexNormals();
}

function updateTubes(c) {
  for (const t of c.tubes) {
    const [ja, jb, jc, part] = t.userData.limb, r = c.style[part];
    c.group.worldToLocal(c.joints[ja].getWorldPosition(_a));
    c.group.worldToLocal(c.joints[jb].getWorldPosition(_b));
    c.group.worldToLocal(c.joints[jc].getWorldPosition(_c));
    let curve;
    if (c.hose) {
      // rubber hose: one smooth arc; bend=1 passes through the elbow/knee, >1 exaggerates, <1 straightens
      const mid = _a.clone().add(_c).multiplyScalar(0.5);
      const ctrl = mid.clone().add(_b.clone().sub(mid).multiplyScalar(2 * c.bend));
      curve = new THREE.QuadraticBezierCurve3(_a.clone(), ctrl, _c.clone());
    } else {
      curve = new THREE.CurvePath();
      curve.add(new THREE.LineCurve3(_a.clone(), _b.clone()));
      curve.add(new THREE.LineCurve3(_b.clone(), _c.clone()));
    }
    const thin = 1 / Math.sqrt(c.joints[ja].userData.stretch); // volume preservation
    t.geometry.dispose();
    t.geometry = new THREE.TubeGeometry(curve, 48, r * thin, c.style.square ? 4 : 12, false);
    if (part === 'leg' && c.style.legTaper) taper(t.geometry, curve, 48, 12, c.style.legTaper);
  }
  for (const b of c.elbowBalls) b.visible = !c.hose;
}

const _one = new THREE.Vector3(1, 1, 1), _s = new THREE.Vector3();
function applyStretch(c) {
  requestRender();
  if (c.rig) {
    for (const j of Object.values(c.joints)) {
      const s = j.parent.userData?.stretch || 1;
      if (j.userData.base) j.position.copy(j.userData.base).multiplyScalar(s);
      const k = j.userData.stretch, w = 1 / Math.sqrt(k);
      for (const m of j.userData.stretchy) {
        m.position.copy(m.userData.basePos).multiplyScalar(k);
        m.scale.copy(m.userData.baseScale).multiply(new THREE.Vector3(w, k, w));
      }
    }
  } else if (c.studio) syncScale(c);
  else {
    for (const j of Object.values(c.joints)) { const k = j.userData.stretch, w = 1 / Math.sqrt(k); j.scale.copy(j.userData.restScale ?? _one).multiply(_s.set(w, k, w)); }
  }
  const q = c.squash, w = 1 / Math.sqrt(q);
  c.group.scale.set(w, q, w).multiplyScalar(c.size ?? 1);
}

function setHand(c, pose) {
  requestRender();
  c.hand = pose;
  const curls = { open: [0, 0, 0, 0], relaxed: [0.4, 0.5, 0.6, 0.3], fist: [1.7, 1.7, 1.7, 0.9], point: [0, 1.7, 1.7, 0.9], peace: [0, 0, 1.7, 0.9], thumbsup: [1.7, 1.7, 1.7, -0.6] }[pose];
  for (const s of [1, -1]) c.fingers[s].forEach((f, i) => {
    if (f.userData.thumb) f.rotation.y = s * curls[i];
    else f.rotation.z = -s * curls[i];
  });
}

// ---------- GLTF characters from the three.js repo ----------
const MODELS = {
  ...cast,
  xbot: ['X Bot', 'models/Xbot.glb'], soldier: ['Soldier', 'models/Soldier.glb'], michelle: ['Michelle', 'models/Michelle.glb'],
  robot: ['Robot', 'models/RobotExpressive.glb'], cesium: ['Cesium Man', 'models/CesiumMan.glb'], figure: ['Rigged Figure', 'models/RiggedFigure.glb'],
  // from smitnk/Android-3D-Model-Forge; their rigid per-part skin is replaced by the smooth auto-rig
  claychibi: ['Clay Chibi', 'models/clay-chibi.glb', true], forgekid: ['Forge Kid', 'models/forge-kid.glb', true], gorilla: ['Gorilla', 'models/gorilla.glb', true],
  roundbuddy: ['Round Buddy', 'models/round-buddy.glb', true], snowbuddy: ['Snow Buddy', 'models/snow-buddy.glb', true],
};
const boneSide = (n) => (/left/i.test(n) || /(^|[_.\s])L([_.\s\d]|$)/.test(n) || /[a-z]L$/.test(n) ? 1
  : /right/i.test(n) || /(^|[_.\s])R([_.\s\d]|$)/.test(n) || /[a-z]R$/.test(n) ? -1 : 0);
const gltfCache = {};
const loader = new GLTFLoader();

async function buildGltf(type) {
  const src = IMPORTS[type]?.root ?? (await (gltfCache[type] ??= loader.loadAsync(MODELS[type][1]).then(g=>{if(g.parser.json.asset?.extras?.posemeCast===type)g.scene.animations=g.animations.filter(playable);return MODELS[type][2]?{scene:autoRig(g.scene)}:g}).catch((e) => { delete gltfCache[type]; throw e; }))).scene;
  const instance=SkeletonUtils.clone(src);
  // Keep display normalization outside the authored scene and animation tracks.
  const original=!!IMPORTS[type]&&!src.userData.autoRig;
  const root=original?new THREE.Group().add(instance):instance;
  const c = { type, group: new THREE.Group(), joints: {}, dots: [], color: '#ffffff', squash: 1, size: 1, hose: false, bend: 1, tubes: [], hand: 'relaxed', expr: 'smile' };
  c.group.add(root);
  root.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = o.receiveShadow = true; o.userData.char = c; o.frustumCulled = false;
      // keep multi-material meshes (clothes, eyes, hair...): clone every slot and remember each one's own base colour
      o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone();
      o.userData.baseColors = [].concat(o.material).map((m) => (m.color ?? new THREE.Color(1, 1, 1)).clone());
    }
  });
  // skinned bounds are only right once bone matrices are current; without this some models load huge
  root.updateMatrixWorld(true);
  root.traverse((o) => o.isSkinnedMesh && o.skeleton.update());
  const box = new THREE.Box3().setFromObject(root, true);
  let height = box.max.y - box.min.y;
  if (!Number.isFinite(height) || height < 1e-5) height = 1;
  const k = 1.75 / height;
  root.scale.multiplyScalar(k);
  root.position.set(-(box.min.x + box.max.x) / 2 * k, -box.min.y * k, -(box.min.z + box.max.z) / 2 * k);
  root.updateMatrixWorld(true);
  const ws = new THREE.Vector3();
  const bones = [];
  root.traverse(o=>{if(o.isBone)bones.push(o)});
  if(original&&bones.length){
    c.originalRig=true;
    c.nativeScene=instance;
    const known=new Set(bones);
    root.traverse(mesh=>{
      if(!mesh.isSkinnedMesh)return;
      // Each skin must use this instance's joints, including shared armatures.
      if(!mesh.skeleton?.bones.every(b=>known.has(b)))
        throw Error('The GLB skin references joints outside the loaded scene');
    });
  }
  c.autoRig = !!src.userData.autoRig;
  c.studio = Object.hasOwn(cast, type);
  const pick=bones;
  const isSix=c.studio&&/^models\/0[1-6]-/.test(MODELS[type][1]);
  c.label=IMPORTS[type]?.label||MODELS[type]?.[0];
  c.joints=Object.create(null);
  for (const o of pick) {
    o.userData = { ...o.userData, stretch: 1, base: c.autoRig && o.name === 'hips' ? o.position.clone() : null, rest: o.quaternion.clone(), restScale: o.scale.clone() };
    if (c.autoRig && o.name === 'hips') { c.hipsY = o.position.y; c.hipsRest = o.position.clone(); c.style = { legK: o.position.y / 0.95 }; }
    if(c.originalRig)o.userData.nativeRest=o.quaternion.clone();
    if (c.studio) o.name = jointKey(type,o.name);
    let name=o.name||'Joint';
    while(c.joints[name])name+='_';
    c.joints[name]=o;
    if (c.studio && !isSix && !updated(type) && region(o.name) !== 'Body') continue;
    const fine=(c.originalRig||isSix||updated(type))&&/thumb|finger|index|middle|little|ring|pink|eye|brow|lip|face|toe|twist|end/i.test(name);
    const dot = makeDot(boneSide(o.name), fine ? .014 : isSix&&/Bend/.test(o.name) ? .021 : .036);
    o.getWorldScale(ws);
    dot.scale.divide(ws.set(Math.max(1e-8,Math.abs(ws.x)),Math.max(1e-8,Math.abs(ws.y)),Math.max(1e-8,Math.abs(ws.z))));
    dot.userData.joint = o; dot.userData.char = c;
    o.add(dot); c.dots.push(dot);
  }
  if (c.studio) {
    initRig(c);
    if(c.faceMesh){
      c.nativeScene=instance;c.artistClips=src.animations;
      c.nativeKeys=new Map(Object.entries(c.joints).map(([name,b])=>[b,name]));
    }
    if(type!=='pico')preserveVolume(root);
    initEyes(c,root);
    poseRig(c, posesFor(c)['T-pose']);
    poseRig(c, posesFor(c).Idle);
    if(c.actorFace)expression(c,"Neutral");
  } else if(bones.length){
    const override=parseJSON(safeGet('poseme.map.'+type),null);
    if(connectRig(c,override)&&!c.originalRig){
      for(const dot of c.dots){
        const key=dot.userData.joint.userData.role;
        dot.userData.detail=region(key)!=='Body'||key.startsWith('Extra_');
      }
    }
  }
  if(c.originalRig){
    // Native controls are keyed by bone identity. Studio roles only adapt presets.
    c.nativeKeys=new Map(Object.entries(c.sourceJoints).map(([name,b])=>[b,name]));
    c.group.updateMatrixWorld(true);
    root.traverse(o=>{if(o.isSkinnedMesh)o.skeleton.update()});
  }
  return c;
}

function tint(c) {
  if (cel) setCel(c, false);
  if (c.rig) {
    c.mat.color.set(c.color); drawFace(c);
    c.group.traverse((o) => o.isMesh && o.material.userData.body && o.material.color.set(c.color)); // tiny parts got their own copy in tuneOutline
  } else {
    const col = new THREE.Color(c.color);
    c.group.traverse((o) => { if (o.isMesh && o.userData.baseColors) [].concat(o.material).forEach((m, i) => m.color?.copy(o.userData.baseColors[i]).multiply(col)); });
  }
  if (cel) setCel(c, true);
}

// ---------- imported models (FBX / GLB / GLTF / OBJ) ----------
const IMPORTS = {};
let importN = 0;
// saved imports live in IndexedDB so they survive app restarts
let idbP = null; // opened lazily so a restricted WebView never leaves a rejected promise at module load
const idbOpen = () => (idbP ??= new Promise((res, rej) => { try { const r = indexedDB.open('poseme', 1); r.onupgradeneeded = () => r.result.createObjectStore('imports'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); } catch (e) { rej(e); } }).catch((e) => { idbP = null; throw e; }));
const idbDo = (mode, fn) => idbOpen().then((db) => new Promise((res, rej) => { const tx = db.transaction('imports', mode); const out = fn(tx.objectStore('imports')); tx.oncomplete = () => res(out.result); tx.onerror = () => rej(tx.error); }));
async function restoreImports() {
  try {
    const keys = await idbDo('readonly', (st) => st.getAllKeys());
    for (const k of keys) {
      const rec = await idbDo('readonly', (st) => st.get(k));
      try { await importModel(new File([rec.data], rec.name), k, rec.thumb, rec.rig, rec.prop); } catch { /* skip a file that no longer parses */ }
    }
  } catch { /* no IndexedDB (private mode): imports stay session-only */ }
}
async function removeImport(t) { delete IMPORTS[t]; try { await idbDo('readwrite', (st) => st.delete(t)); } catch {} }

// three.js outline shells (inverted hulls, material.side = BackSide) lose their side flag when exported to glTF, so they
// load as black unlit solids that swallow the real objects. A near-black, opaque unlit solid is treated as such a shell.
// Flat strips (no thickness) are real black lines, not hulls, so they are left alone.
function fixImportedMaterials(root) {
  const box = new THREE.Box3();
  root.traverse((o) => {
    if (!o.isMesh) return;
    const mats = [].concat(o.material), g = o.geometry;
    if (!mats.every((m) => m.isMeshBasicMaterial && !m.transparent && m.color && m.color.r * 0.2126 + m.color.g * 0.7152 + m.color.b * 0.0722 < 0.05)) return;
    box.setFromBufferAttribute(g.attributes.position);
    if (Math.min(box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z) < 1e-3 * (box.max.distanceTo(box.min) || 1)) return;
    mats.forEach((m) => { m.side = THREE.BackSide; m.needsUpdate = true; });
  });
}
const isImportProp = (p) => typeof p.userData.kind === 'string' && p.userData.kind.startsWith('import:');

async function importModel(file, id, thumb, rig, prop, parsed) {
  const name = file.name.toLowerCase(), buf = await file.arrayBuffer();
  let root;
  if (name.endsWith('.fbx')) root = new FBXLoader().parse(buf, '');
  else if (name.endsWith('.obj')) root = new OBJLoader().parse(new TextDecoder().decode(buf));
  else {
    const gltf=parsed||await loader.parseAsync(buf,'');
    root=gltf.scene;
    root.animations=gltf.animations.filter(playable);
  }
  let skinned = false;
  root.traverse(o=>{if(o.isSkinnedMesh||o.isBone)skinned=true});
  fixImportedMaterials(root);
  const rawRoot = root; // untouched original, so re-rigging never skins an already-skinned copy
  if (prop) { /* props keep their real size and every material; no skeleton */ } else if (rig) root = autoRig(root, rig);
  else if (!skinned&&!root.animations.length) root = autoRig(root);
  const t = id ?? 'import:' + Date.now().toString(36) + ++importN;
  IMPORTS[t] = { root, rawRoot, label: file.name.replace(/\.[^.]+$/, ''), thumb, rig, prop: !!prop };
  if (!id) {
    IMPORTS[t].thumb = await makeThumb(t);
    try { await idbDo('readwrite', (st) => st.put({ name: file.name, data: buf, thumb: IMPORTS[t].thumb, prop: !!prop }, t)); } catch { toast('Could not save to your library; it stays until you close the app'); }
  }
  requestRender();
  return t;
}

// Fit the Poseme joint layout to an unrigged mesh's bounds and skin every vertex to its two nearest bones.
// shortcut: assumes an upright figure facing +Z, T-pose (or arms down if the model is narrow); a manual rig editor is the upgrade.
// Blender/Rigify-style bone names (used by Android-3D-Model-Forge and many hand-made rigs) -> Poseme joints
const BLENDER_BONES = { hips: 'pelvis', spine: 'spine', neck: 'neck', head: 'head', shoulderL: 'upper_arm.L', elbowL: 'forearm.L', wristL: 'hand.L',
  shoulderR: 'upper_arm.R', elbowR: 'forearm.R', wristR: 'hand.R', hipL: 'thigh.L', kneeL: 'shin.L', ankleL: 'foot.L', hipR: 'thigh.R', kneeR: 'shin.R', ankleR: 'foot.R' };
// Joint from the mesh: along a->b, the slice with the thinnest cross-section (mean distance of `pts` from the axis)
// within 30%-75% of the way is the knee/elbow. Falls back to `fallback` when no slice is clearly thinner than its neighbours.
// shortcut: a limb pressed against the torso/other limb in `pts` inflates the radius; callers pre-filter by side.
function thinnestSlice(pts, a, b, fallback) {
  const N = 24, ax = b.clone().sub(a), L = ax.length(), u = ax.divideScalar(L || 1), sum = new Float64Array(N), cnt = new Uint32Array(N), r = new THREE.Vector3();
  if (L < 1e-6) return fallback;
  for (const p of pts) {
    r.copy(p).sub(a); const t = r.dot(u) / L;
    if (t < 0 || t >= 1) continue;
    const i = Math.floor(t * N); sum[i] += r.addScaledVector(u, -t * L).length(); cnt[i]++;
  }
  const rad = (i) => (i >= 0 && i < N && cnt[i] ? sum[i] / cnt[i] : null);
  let best = -1;
  for (let i = Math.ceil(0.3 * N - 0.5); i <= Math.floor(0.75 * N - 0.5); i++) if (rad(i) !== null && (best < 0 || rad(i) < rad(best))) best = i;
  if (best < 0) return fallback;
  const lo = rad(best - 1), hi = rad(best + 1), m = rad(best);
  return (lo === null || lo > m * 1.05) && (hi === null || hi > m * 1.05) && (lo !== null || hi !== null) ? a.clone().lerp(b, (best + 0.5) / N) : fallback;
}

// Fit the 17 Poseme joints to the mesh. mode: 'auto' (read arms from the mesh), 'T' (arms out), 'A' (arms ~45° down).
function fitJoints(pts, box, mode = 'auto') {
  const V = THREE.Vector3, h = box.max.y - box.min.y, Y = (f) => box.min.y + f * h;
  const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2, W = {};
  // body width per height slice (ignores far-out arms) -> neck = narrowest slice under the head
  const N = 80, hw = new Float32Array(N);
  for (const p of pts) { const i = Math.floor(((p.y - box.min.y) / h) * N), d = Math.abs(p.x - cx); if (i >= 0 && i < N && d < 0.3 * h && d > hw[i]) hw[i] = d; }
  const slice = (y) => hw[Math.min(N - 1, Math.max(0, Math.floor(((y - box.min.y) / h) * N)))];
  let ni = Math.round(0.8 * N);
  for (let i = Math.round(0.5 * N); i < Math.round(0.93 * N); i++) if (hw[i] > 0 && hw[i] < hw[ni]) ni = i;
  const neckY = Y((ni + 0.5) / N);
  // feet -> ankles
  for (const sd of [1, -1]) {
    const f = pts.filter((p) => p.y < Y(0.07) && sd * (p.x - cx) > 0);
    const c = f.length ? f.reduce((a, p) => a.add(p), new V()).divideScalar(f.length) : new V(cx + sd * 0.07 * h, 0, cz);
    W['ankle' + (sd > 0 ? 'L' : 'R')] = new V(c.x, Y(0.05), c.z - 0.02 * h);
  }
  // crotch = lowest body point on the centre line above the knees
  let crotch = Infinity;
  for (const p of pts) if (Math.abs(p.x - cx) < 0.02 * h && p.y > Y(0.3) && p.y < Y(0.7)) crotch = Math.min(crotch, p.y);
  if (crotch === Infinity) crotch = Y(0.47);
  const hipY = Math.min(crotch + 0.04 * h, neckY - 0.15 * h);
  W.hips = new V(cx, hipY, cz);
  W.neck = new V(cx, neckY - 0.02 * h, cz);
  W.head = new V(cx, neckY + 0.025 * h, cz);
  W.spine = W.hips.clone().lerp(W.neck, 0.3);
  W.chest = W.hips.clone().lerp(W.neck, 0.65);
  const shX = Math.min(0.2 * h, Math.max(0.05 * h, slice(neckY - 0.1 * h) * 0.95)), shY = neckY - 0.035 * h;
  for (const sd of [1, -1]) {
    const S = sd > 0 ? 'L' : 'R';
    W['hip' + S] = new V(cx + sd * Math.max(0.04 * h, Math.abs(W['ankle' + S].x - cx) * 0.6), hipY - 0.02 * h, cz);
    const legMid = W['hip' + S].clone().lerp(W['ankle' + S], 0.5);
    W['knee' + S] = thinnestSlice(pts.filter((p) => sd * (p.x - cx) > 0 && p.y < W['hip' + S].y), W['hip' + S], W['ankle' + S], legMid).add(new V(0, 0, 0.01 * h));
    const sh = (W['shoulder' + S] = new V(cx + sd * shX, shY, cz));
    // hand tip = the point farthest from the shoulder on this side, below shoulder height
    // hand tip = average of the farthest 5% of arm-side points (one stray corner skews the arm angle)
    const cand = pts.filter((p) => sd * (p.x - cx) >= shX * 0.9 && p.y <= shY + 0.08 * h && p.y >= Y(0.2)).map((p) => [p, p.distanceTo(sh)]).sort((x, y) => y[1] - x[1]);
    const far = cand.slice(0, Math.max(1, Math.ceil(cand.length * 0.05)));
    const tip = cand.length ? far.reduce((acc, [p]) => acc.add(p), new V()).divideScalar(far.length) : null;
    const len = tip ? cand[0][1] * 0.86 : 0.3 * h;
    const dir = mode === 'T' ? new V(sd, 0, 0) : mode === 'A' ? new V(sd * Math.SQRT1_2, -Math.SQRT1_2, 0) : tip ? tip.clone().sub(sh).normalize() : new V(sd, 0, 0);
    W['wrist' + S] = sh.clone().addScaledVector(dir, len);
    const armMid = sh.clone().lerp(W['wrist' + S], 0.5);
    W['elbow' + S] = thinnestSlice(pts.filter((p) => sd * (p.x - cx) >= shX * 0.9), sh, W['wrist' + S], armMid).add(new V(0, 0, -0.01 * h));
  }
  return W;
}

// Jacobi Laplacian smoothing of per-vertex weights w (n*NB) over the surface: w_i = 0.5*w_i + 0.5*mean(w_nbrs).
// Coincident vertices (UV/normal seams, non-indexed meshes) are welded by position so neighbours connect.
// D (same layout as w) marks bones forbidden for a vertex with Infinity; they stay 0. Returns the smoothed array (rows sum to 1).
function smoothSkinWeights(w, pos, index, NB, D, iters) {
  const n = pos.count, canon = new Uint32Array(n), seen = new Map(), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n; i++) { const c = [pos.getX(i), pos.getY(i), pos.getZ(i)]; for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], c[k]); hi[k] = Math.max(hi[k], c[k]); } }
  const cell = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) * 1e-5 || 1; // weld tolerance 1e-5 of the bbox size
  for (let i = 0; i < n; i++) {
    const key = `${Math.round((pos.getX(i) - lo[0]) / cell)},${Math.round((pos.getY(i) - lo[1]) / cell)},${Math.round((pos.getZ(i) - lo[2]) / cell)}`;
    let c = seen.get(key); if (c === undefined) seen.set(key, (c = i)); canon[i] = c;
  }
  const nt = index ? index.length : n, ix = (j) => (index ? index[j] : j), off = new Uint32Array(n + 1);
  const edges = (f) => { for (let j = 0; j + 2 < nt; j += 3) { const a = canon[ix(j)], b = canon[ix(j + 1)], c = canon[ix(j + 2)]; if (a !== b) f(a, b); if (b !== c) f(b, c); if (c !== a) f(c, a); } };
  edges((a, b) => { off[a + 1]++; off[b + 1]++; });
  for (let i = 0; i < n; i++) off[i + 1] += off[i];
  const nb = new Uint32Array(off[n]), cur = off.slice(0, n);
  edges((a, b) => { nb[cur[a]++] = b; nb[cur[b]++] = a; });
  let a = w, b = new Float32Array(w.length);
  for (let it = 0; it < iters; it++) {
    for (let i = 0; i < n; i++) {
      if (canon[i] !== i) continue;
      const o = i * NB, d = off[i + 1] - off[i]; let sum = 0;
      for (let k = 0; k < NB; k++) b[o + k] = 0;
      for (let e = off[i]; e < off[i + 1]; e++) { const m = nb[e] * NB; for (let k = 0; k < NB; k++) b[o + k] += a[m + k]; }
      for (let k = 0; k < NB; k++) {
        const x = D && D[o + k] === Infinity ? 0 : d ? 0.5 * a[o + k] + (0.5 * b[o + k]) / d : a[o + k];
        b[o + k] = x; sum += x;
      }
      if (sum > 0) for (let k = 0; k < NB; k++) b[o + k] /= sum; else b[o] = 1; // nothing allowed -> hips
    }
    [a, b] = [b, a];
  }
  for (let i = 0; i < n; i++) if (canon[i] !== i) for (let k = 0; k < NB; k++) a[i * NB + k] = a[canon[i] * NB + k];
  return a;
}

// Build a 17-bone skeleton on the joints and skin the mesh to it.
// Bones are oriented so arms point along ±X and legs along -Y in the zero pose ("virtual T-pose"):
// an A-pose model's rest is then a rotation of that, and presets / mirror behave like on T-pose models.
function autoRig(src, override, onlyJoints, mode) {
  src.traverse((o) => o.isSkinnedMesh && o.skeleton.pose());
  src.updateMatrixWorld(true);
  const key = (n) => n.replace(/[.:\s]/g, ''); // the glTF loader strips dots from node names
  const old = {}; src.traverse((o) => { if (o.isBone) old[key(o.name)] = o; });
  const useOld = !mode && Object.values(BLENDER_BONES).every((n) => old[key(n)]);
  const parts = [];
  src.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry.clone(); g.deleteAttribute('skinIndex'); g.deleteAttribute('skinWeight');
    parts.push([g.applyMatrix4(o.matrixWorld), o.material]); // material arrays stay: the cloned geometry keeps its groups
  });
  if (!parts.length) throw new Error('no meshes in the file');
  const box = new THREE.Box3();
  for (const [g] of parts) { g.computeBoundingBox(); box.union(g.boundingBox); }
  const total = parts.reduce((n, [g]) => n + g.attributes.position.count, 0), step = Math.max(1, Math.floor(total / 30000)), pts = [];
  for (const [g] of parts) { const pos = g.attributes.position; for (let i = 0; i < pos.count; i += step) pts.push(new THREE.Vector3().fromBufferAttribute(pos, i)); }
  let W = fitJoints(pts, box, mode);
  if (useOld) { // keep the model's own joint placement, only the skin weights are rebuilt
    for (const [n, b] of Object.entries(BLENDER_BONES)) W[n] = old[key(b)].getWorldPosition(new THREE.Vector3());
    W.chest = W.spine.clone().lerp(W.neck, 0.5);
  }
  let skel = RIG.map(([n, par]) => [n, par]);
  if (override?.bones) { // a metarig built in the skeleton editor: any bone list
    skel = override.bones.map(([n, par]) => [n, par]);
    W = Object.fromEntries(override.bones.map(([n, , v]) => [n, new THREE.Vector3(...v)]));
  } else if (override) for (const [n, v] of Object.entries(override)) W[n] = new THREE.Vector3(...v); // joints placed by hand (older saves)
  if (onlyJoints) return W;
  const h = box.max.y - box.min.y, cx = W.hips?.x ?? (box.min.x + box.max.x) / 2, shX = W.shoulderL ? Math.abs(W.shoulderL.x - cx) : 0.1 * h;
  // bone world orientations
  const V = THREE.Vector3, child = { shoulderL: 'elbowL', elbowL: 'wristL', shoulderR: 'elbowR', elbowR: 'wristR', hipL: 'kneeL', kneeL: 'ankleL', hipR: 'kneeR', kneeR: 'ankleR' };
  const axis = (n) => (/L$/.test(n) && /shoulder|elbow/.test(n) ? new V(1, 0, 0) : /R$/.test(n) && /shoulder|elbow/.test(n) ? new V(-1, 0, 0) : /^(hip|knee)[LR]$/.test(n) ? new V(0, -1, 0) : null);
  const Qw = {};
  for (const [n, par] of skel) {
    const ax = axis(n);
    const dv = ax && W[child[n]] ? W[child[n]].clone().sub(W[n]) : null;
    if (dv && dv.lengthSq() > 1e-8) { // coincident joints (zero vector) keep the canonical axis
      dv.normalize();
      Qw[n] = dv.dot(ax) < -0.9999 ? new THREE.Quaternion().setFromAxisAngle(new V(0, 0, 1), Math.PI) : new THREE.Quaternion().setFromUnitVectors(ax, dv); // antiparallel: explicit 180° about Z (perpendicular to every canonical axis)
    } else Qw[n] = /^(wrist|ankle)[LR]$/.test(n) && par ? Qw[par].clone() : new THREE.Quaternion();
  }
  const bones = {}, list = [];
  for (const [n, par] of skel) {
    const b = new THREE.Bone(); b.name = n;
    const inv = par ? Qw[par].clone().invert() : new THREE.Quaternion();
    b.position.copy(W[n]).sub(par ? W[par] : new V()).applyQuaternion(inv);
    b.quaternion.copy(inv).multiply(Qw[n]);
    if (par) bones[par].add(b);
    bones[n] = b; list.push(b);
  }
  // segments: each belongs to the bone it starts at; leaf bones get a short segment past their end
  const bi = (n) => list.findIndex((b) => b.name === n), segs = [];
  for (const [n, par] of skel) if (par) segs.push([bi(par), W[par], W[n]]);
  // end bones (no children) get a short segment past their tip; the head reaches the top of the model
  const hasKids = new Set(skel.map(([, par]) => par));
  for (const [n, par] of skel) {
    if (hasKids.has(n) || !par) continue;
    const tip = n === 'head' ? new V(W.head.x, box.max.y, W.head.z)
      : /^ankle[LR]$/.test(n) ? W[n].clone().add(new V(0, -0.04 * h, 0.08 * h))
      : W[n].clone().add((W[n].distanceToSquared(W[par]) > 1e-12 ? W[n].clone().sub(W[par]).normalize() : new V(0, -1, 0)).multiplyScalar((/^wrist[LR]$/.test(n) ? 0.08 : 0.05) * h));
    segs.push([bi(n), W[n], tip]);
  }
  // a vertex may only use limbs on its own side, and arms only away from the centre line
  const sideOf = list.map((b) => (/L$/.test(b.name) ? 1 : /R$/.test(b.name) ? -1 : 0)), armOf = list.map((b) => /^(shoulder|elbow|wrist)/.test(b.name));
  const allowed = (k, x) => !sideOf[k] || (sideOf[k] * (x - cx) > (armOf[k] ? shX * 0.45 : -0.01 * h));
  const seg = new THREE.Line3(), v = new V(), q = new V(), NB = list.length;
  const out = new THREE.Group(); out.add(bones[skel.find(([, par]) => !par)[0]]); out.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(list);
  // pass 1: raw nearest-segment distances, and each bone's typical thickness (envelope radius)
  const D = parts.map(([g]) => new Float32Array(g.attributes.position.count * NB).fill(Infinity));
  const near = list.map(() => []);
  parts.forEach(([g], pi) => {
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i); let bk = -1, bd = Infinity;
      for (const [k, a, b] of segs) {
        if (!allowed(k, v.x)) continue;
        if (a.distanceToSquared(b) < 1e-12) q.copy(a); else { seg.set(a, b); seg.closestPointToPoint(v, true, q); } // zero-length segment would divide 0/0
        const d = q.distanceTo(v);
        if (d < D[pi][i * NB + k]) D[pi][i * NB + k] = d;
        if (d < bd) { bd = d; bk = k; }
      }
      if (bk >= 0 && i % 4 === 0) near[bk].push(bd);
    }
  });
  const rad = near.map((a) => { if (!a.length) return 0.05 * h; a.sort((x, y) => x - y); return Math.max(0.015 * h, a[a.length >> 1]); });
  // pass 2: distance in units of bone thickness, soft blend of the 4 best bones, then smoothed over the surface
  parts.forEach(([g, mat], pi) => {
    const n = g.attributes.position.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), w0 = new Float32Array(n * NB);
    for (let i = 0; i < n; i++) {
      const top = [];
      for (let k = 0; k < NB; k++) { const d = D[pi][i * NB + k]; if (d < Infinity) top.push([k, d / rad[k]]); }
      top.sort((x, y) => x[1] - y[1]); top.length = Math.min(4, top.length);
      if (!top.length) { w0[i * NB] = 1; continue; }
      const w = top.map(([, dn]) => 1 / (dn ** 2 + 1e-6)), sum = w.reduce((a, x) => a + x, 0);
      top.forEach(([k], j) => { w0[i * NB + k] = w[j] / sum; });
    }
    const ws = smoothSkinWeights(w0, g.attributes.position, g.index?.array, NB, D[pi], 10);
    for (let i = 0; i < n; i++) { // keep the 4 largest, renormalised
      let sum = 0;
      for (let j = 0; j < 4; j++) {
        let bk = 0; for (let k = 1; k < NB; k++) if (ws[i * NB + k] > ws[i * NB + bk]) bk = k;
        si[i * 4 + j] = bk; sw[i * 4 + j] = ws[i * NB + bk]; sum += ws[i * NB + bk]; ws[i * NB + bk] = 0;
      }
      if (sum > 0) for (let j = 0; j < 4; j++) sw[i * 4 + j] /= sum;
      else { si.fill(0, i * 4, i * 4 + 4); sw.fill(0, i * 4, i * 4 + 4); sw[i * 4] = 1; } // no usable weights: bind to bone 0
    }
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    if (!g.attributes.normal) g.computeVertexNormals();
    const m = new THREE.SkinnedMesh(g, mat ?? new THREE.MeshStandardMaterial({ color: 0xdddddd }));
    out.add(m); m.bind(skeleton);
  });
  out.userData.autoRig = true;
  return out;
}

// ---------- skeleton editor (Rigify-style metarig, for imported models) ----------
// Workflow like Blender Rigify: pick a metarig template, fit it to the mesh, adjust joints, extrude or delete bones,
// then "Generate rig" skins the mesh to that skeleton. The skeleton is saved with the model.
let rigEdit = null;
const sideOfName = (n) => (/L$/.test(n) ? 'L' : /R$/.test(n) ? 'R' : '');
const baseOf = (n) => n.replace(/[LR]$/, '');
// metarig templates built on the fitted 17 joints. h = model height, W = fitted joint positions
function metarig(kind, W, h) {
  const V = THREE.Vector3, bones = RIG.map(([n, par]) => [n, par, W[n].clone()]);
  if (kind.startsWith('human')) {
    for (const S of ['L', 'R']) {
      const w = W['wrist' + S], e = W['elbow' + S], d = w.clone().sub(e).normalize(), L = 0.4 * w.distanceTo(e);
      const spread = new V().crossVectors(d, new V(0, 1, 0)).normalize(); if (S === 'R') spread.negate(); // +Z = front of the body
      ['index', 'middle', 'ring', 'pinky'].forEach((f, i) => {
        let at = w.clone().addScaledVector(d, L * 0.5).addScaledVector(spread, (0.27 - i * 0.18) * L);
        for (let k = 1; k <= 3; k++) { bones.push([f + k + S, k === 1 ? 'wrist' + S : f + (k - 1) + S, at.clone()]); at.addScaledVector(d, L * 0.22); }
      });
      const td = d.clone().addScaledVector(spread, 0.8).normalize();
      let at = w.clone().addScaledVector(d, L * 0.15).addScaledVector(spread, 0.3 * L);
      for (let k = 1; k <= 3; k++) { bones.push(['thumb' + k + S, k === 1 ? 'wrist' + S : 'thumb' + (k - 1) + S, at.clone()]); at.addScaledVector(td, L * 0.22); }
      bones.push(['toe' + S, 'ankle' + S, W['ankle' + S].clone().add(new V(0, -0.035 * h, 0.09 * h))]);
    }
  }
  if (kind === 'tail' || kind === 'human+tail') for (let k = 1; k <= 4; k++) bones.push(['tail' + k, k === 1 ? 'hips' : 'tail' + (k - 1), W.hips.clone().add(new V(0, -0.02 * h * k, -0.07 * h * k))]);
  return bones;
}
function rigLines() { // bone sticks between joints, like Blender's edit-mode skeleton
  const pos = [];
  for (const [n, par] of rigEdit.skel) if (par) pos.push(...rigEdit.handles[par].position.toArray(), ...rigEdit.handles[n].position.toArray());
  rigEdit.lines.geometry.dispose();
  rigEdit.lines.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
}
function setSkeleton(bones) {
  for (const h of Object.values(rigEdit.handles)) { scene.remove(h); h.material.dispose(); }
  rigEdit.handles = {}; rigEdit.skel = bones.map(([n, par]) => [n, par]); rigEdit.selected = null;
  for (const [n, , pos] of bones) {
    const side = sideOfName(n), small = /^(index|middle|ring|pinky|thumb|toe)/.test(n);
    const hd = makeDot(side === 'L' ? 1 : side === 'R' ? -1 : 0, n === 'hips' ? 0.05 : small ? 0.022 : 0.04);
    hd.userData = { isDot: true, rigJoint: n, size: hd.scale.x };
    hd.position.copy(pos); scene.add(hd); rigEdit.handles[n] = hd;
  }
  rigLines();
}
function selectRigBone(n) {
  rigEdit.selected = n;
  for (const [k, hd] of Object.entries(rigEdit.handles)) hd.scale.setScalar(hd.userData.size * (k === n ? 1.7 : 1));
  if (openPanel === 'rig') renderPanel('rig');
}
const currentBones = () => rigEdit.skel.map(([n, par]) => [n, par, rigEdit.handles[n].position.clone()]);
async function startRigEdit(c) {
  if (!c.faceMesh&&!IMPORTS[c.type]) return toast('Rig editing is for your imported models (My models)');
  if (rigEdit) endRigEdit(true);
  if(c.originalRig||c.faceMesh){
    // Edit the actual bones, never fit a replacement metarig to a valid skin.
    if(!markersOn(c))toggleMarkers();
    select({char:c,quiet:true});
    renderPanel('joints');
    return;
  }
  resetPose(c); applyStretch(c);
  select(null);
  c.group.updateMatrixWorld(true);
  const root = c.group.children[0], src = IMPORTS[c.type].rawRoot ?? IMPORTS[c.type].root;
  const box = new THREE.Box3().setFromObject(root, true), h = box.max.y - box.min.y;
  const toWorld = (W) => Object.fromEntries(Object.entries(W).map(([n, v]) => [n, root.localToWorld(v.clone())]));
  const fit = (mode) => toWorld(autoRig(src, null, true, mode));
  const lines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffd23f, depthTest: false, transparent: true }));
  lines.renderOrder = 998; scene.add(lines);
  rigEdit = { c, root, h, fit, lines, handles: {}, skel: [], mirror: true, template: 'basic' };
  const saved = IMPORTS[c.type].rig?.bones;
  if (saved) setSkeleton(saved.map(([n, par, v]) => [n, par, root.localToWorld(new THREE.Vector3(...v))]));
  else if (c.autoRig) setSkeleton(RIG.map(([n, par]) => [n, par, c.joints[n].getWorldPosition(new THREE.Vector3())]));
  else setSkeleton(metarig('basic', fit('auto'), h));
  c.dots.forEach((d) => (d.visible = false));
  renderPanel('rig');
  toast('Adjust the skeleton, then Generate rig');
}
function fitTemplate(kind, mode) { rigEdit.template = kind; setSkeleton(metarig(kind, rigEdit.fit(mode), rigEdit.h)); renderPanel('rig'); }
// Extrude: add a child bone after the selected one (mirrored onto the other side when mirroring is on)
function extrudeBone() {
  const n = rigEdit.selected; if (!n) return toast('Tap a joint first');
  const bones = currentBones(), add = (from) => {
    const par = bones.find(([k]) => k === from); if (!par) return null;
    const side = sideOfName(from), gp = bones.find(([k]) => k === par[1]);
    const dir = gp ? par[2].clone().sub(gp[2]).normalize() : new THREE.Vector3(0, 1, 0);
    let i = 1, name; do name = baseOf(from) + '_x' + i++ + side; while (bones.some(([k]) => k === name));
    bones.push([name, from, par[2].clone().addScaledVector(dir, 0.07 * rigEdit.h)]);
    return name;
  };
  const made = add(n);
  if (rigEdit.mirror && sideOfName(n)) add(swapSide(n));
  setSkeleton(bones); selectRigBone(made);
}
// Delete the selected bone and everything below it (and its mirror twin)
function deleteBone() {
  const n = rigEdit.selected; if (!n) return toast('Tap a joint first');
  if (RIG.some(([k]) => k === n)) return toast('Core joints can be moved but not deleted; presets and mirror need them');
  const drop = new Set([n, ...(rigEdit.mirror && sideOfName(n) ? [swapSide(n)] : [])]);
  let grew = true;
  while (grew) { grew = false; for (const [k, par] of rigEdit.skel) if (drop.has(par) && !drop.has(k)) { drop.add(k); grew = true; } }
  setSkeleton(currentBones().filter(([k]) => !drop.has(k)));
  renderPanel('rig');
}
// Drag joints straight with a finger on a plane facing the camera (no gizmo: the move gizmo jumped on touch).
// Capture phase on the document runs before the camera controls, so a joint drag never also turns the camera.
const dragPlane = new THREE.Plane(), dragHit = new THREE.Vector3();
const setNdc = (e) => { const r = renderer.domElement.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); };
const rayAt = (e) => { setNdc(e); raycaster.setFromCamera(ndc, camera); };
document.addEventListener('pointerdown', (e) => {
  if (!rigEdit || e.target !== renderer.domElement) return;
  rayAt(e);
  const hit = raycaster.intersectObjects(Object.values(rigEdit.handles), false)[0];
  if (!hit) return; // empty space: let the camera turn
  e.stopPropagation(); e.preventDefault();
  const h = hit.object;
  dragPlane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(new THREE.Vector3()), h.position);
  rigEdit.drag = { h, id: e.pointerId };
  selectRigBone(h.userData.rigJoint);
}, true);
document.addEventListener('pointermove', (e) => {
  const d = rigEdit?.drag; if (!d || e.pointerId !== d.id) return;
  e.stopPropagation(); rayAt(e);
  if (!raycaster.ray.intersectPlane(dragPlane, dragHit)) return;
  // mirror in the model's own space (not world X): the character may be turned
  const n = d.h.userData.rigJoint, root = rigEdit.root, cx = root.worldToLocal((rigEdit.handles.hips ?? d.h).position.clone()).x;
  d.h.position.copy(dragHit);
  if (rigEdit.mirror) {
    const twin = rigEdit.handles[swapSide(n)], l = root.worldToLocal(dragHit.clone());
    if (twin && twin !== d.h) twin.position.copy(root.localToWorld(l.set(2 * cx - l.x, l.y, l.z)));
    else if (!sideOfName(n) && n !== 'hips') d.h.position.copy(root.localToWorld(l.set(cx, l.y, l.z))); // centre joints stay on the centre line
  }
  rigLines();
}, true);
document.addEventListener('pointerup', (e) => { if (rigEdit?.drag && e.pointerId === rigEdit.drag.id) { e.stopPropagation(); rigEdit.drag = null; } }, true);
document.addEventListener('pointercancel', () => { if (rigEdit) rigEdit.drag = null; }, true);
function endRigEdit(cancel) {
  if (!rigEdit) return;
  tc.detach(); tc.setSpace('local');
  Object.values(rigEdit.handles).forEach((h) => { scene.remove(h); h.material.dispose(); });
  scene.remove(rigEdit.lines); rigEdit.lines.geometry.dispose(); rigEdit.lines.material.dispose();
  const actor=rigEdit.c;
  rigEdit = null;
  syncMarkers(actor);
  P.style.display = 'none'; openPanel = null; activePanel();
  if (cancel) toast('Rig unchanged');
}
async function applyRigEdit() {
  if (!rigEdit) return;
  const { c, root } = rigEdit, t = c.type;
  try {
    const ov = { bones: currentBones().map(([n, par, v]) => [n, par, root.worldToLocal(v).toArray()]) };
    toast('Generating rig…');
    IMPORTS[t].root = autoRig(IMPORTS[t].rawRoot ?? IMPORTS[t].root, ov);
    IMPORTS[t].rig = ov;
    try {
      const rec = await idbDo('readonly', (st) => st.get(t));
      if (rec) await idbDo('readwrite', (st) => st.put({ ...rec, rig: ov }, t));
    } catch { /* not saved: the rig lasts this session */ }
    endRigEdit();
    pushUndo();
    const pos = c.group.position.clone(), rot = c.group.quaternion.clone();
    scene.remove(c.group); chars.splice(chars.indexOf(c), 1); disposeObject(c.group);
    const n = await addCharacter(t);
    n.group.position.copy(pos); n.group.quaternion.copy(rot);
    select({ char: n });
    toast('Rig generated and saved (' + ov.bones.length + ' bones)');
  } catch (err) { toast('Rig failed: ' + (err?.message || err)); }
  finally { endRigEdit(); requestRender(); }
}

// ---------- IK limbs (Rigify-style): drag a hand or foot and the arm or leg follows ----------
let jointLimits=safeGet('poseme.limits')!=='off';
function setLimits(enabled){
  jointLimits=enabled;
  safeSet('poseme.limits',enabled?'on':'off');
  selectionBar();
}
let ikMode = false, ikTarget = null;
const IK_CHAINS = [
  ...['L','R'].flatMap(s => [['UpperArm'+s,'Forearm'+s,'Hand'+s],['Thigh'+s,'Shin'+s,'Foot'+s]]),
  ['shoulderL', 'elbowL', 'wristL'], ['shoulderR', 'elbowR', 'wristR'], ['hipL', 'kneeL', 'ankleL'], ['hipR', 'kneeR', 'ankleR'],
  ['LeftArm', 'LeftForeArm', 'LeftHand'], ['RightArm', 'RightForeArm', 'RightHand'], ['LeftUpLeg', 'LeftLeg', 'LeftFoot'], ['RightUpLeg', 'RightLeg', 'RightFoot']];
function ikChainFor(c, joint) {
  const find = (n) => c.joints[n] ?? Object.entries(c.joints).find(([k]) => k.replace(/^mixamorig:?/, '') === n)?.[1];
  for (const ch of IK_CHAINS) {
    const js=ch.map(find);
    if(!js.every(Boolean)||js[2]!==joint)continue;
    if(c.retarget){
      const descends=(bone,parent)=>{
        for(let p=bone.parent;p;p=p.parent)if(p===parent)return true;
        return false;
      };
      if(!descends(js[1],js[0]))continue;
      if(!descends(js[2],js[1])){
        const detached=c.footTargets?.find(t=>t.shin===js[1]&&t.foot===joint);
        if(detached)return {js,leg:true,detached,group:c.group};
        continue;
      }
    }
    return {js,group:c.group,leg:/hip|Leg|Thigh/.test(ch[0])};
  }
  return null;
}
const wpos = (o) => o.getWorldPosition(new THREE.Vector3());
function aimBone(bone, cur, want) { // rotate bone so a point that is at `cur` moves to `want`
  // Solve in parent coordinates so a nonuniform Stretch does not skew
  // the rotation axes or introduce scale into the joint quaternion.
  const local=v=>bone.parent.worldToLocal(v.clone()).sub(bone.position).normalize();
  const q=new THREE.Quaternion().setFromUnitVectors(local(cur),local(want));
  bone.quaternion.premultiply(q).normalize();
  bone.updateMatrixWorld(true);
}
function solveIK(chain, target) {
  const {js:[a,b,e],leg,poleHint,detached}=chain;
  requestRender();
  const pa = wpos(a), pb = wpos(b), pe = wpos(e), l1 = pa.distanceTo(pb), l2 = pb.distanceTo(pe);
  if (l1 < 1e-5 || l2 < 1e-5) return;
  const dir = target.clone().sub(pa); if (dir.lengthSq() < 1e-12) return; const d = THREE.MathUtils.clamp(dir.length(), Math.abs(l1 - l2) + 1e-4, l1 + l2 - 1e-4); dir.normalize();
  const goal = pa.clone().addScaledVector(dir, d);
  // keep the current bend direction (elbows back, knees forward when the limb is straight)
  const axis=pe.clone().sub(pa).normalize();
  const bend=pb.clone().sub(pa);bend.addScaledVector(axis,-bend.dot(axis));
  const pole=poleHint?.clone()||chain.pole?.clone()||bend;
  if(!poleHint&&!chain.pole&&pole.length()<.015*l1){
    pole.set(0,0,leg?1:-1);
    if(chain.group)pole.applyQuaternion(chain.group.quaternion)
  }
  if(!poleHint&&chain.dir)pole.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(chain.dir,dir));
  pole.addScaledVector(dir,-pole.dot(dir));
  // straight limb: bend toward front/back, or toward +Y when the limb itself runs along Z
  for (const f of [new THREE.Vector3(0, 0, leg ? 1 : -1), new THREE.Vector3(0, 1, 0)]) { if (pole.lengthSq() >= 1e-8) break; pole.copy(f).addScaledVector(dir, -f.dot(dir)); }
  pole.normalize();
  chain.pole=pole.clone();chain.dir=dir.clone();
  const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), y = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  aimBone(a, pb, pa.clone().addScaledVector(dir, x).addScaledVector(pole, y));
  aimBone(b, detached?b.localToWorld(detached.local.clone()):wpos(e), goal);
  if(detached)e.position.copy(e.parent.worldToLocal(b.localToWorld(detached.local.clone())));
}
function dropIkTarget() { if (ikTarget) { scene.remove(ikTarget.obj); ikTarget = null; } }
tc.addEventListener('objectChange', () => {
  if (ikTarget && tc.object === ikTarget.obj) solveIK(ikTarget.chain, ikTarget.obj.position);
  const c = sel?.char;
  if(c?.studio && jointLimits && sel.joint){
    const targets=ikTarget?.chain.js||[sel.joint];
    if(targets.map(j=>guardJoint(j)).some(Boolean))requestRender();
    const d=ikTarget?.chain.detached;
    if(d)d.foot.position.copy(d.foot.parent.worldToLocal(d.shin.localToWorld(d.local.clone())));
  }
  if (c && !sel.joint && tc.mode === 'scale' && tc.object === c.group) { // scale gizmo on a character sets its uniform size
    const q = c.squash, w = 1 / Math.sqrt(q), g = c.group.scale;
    c.size = THREE.MathUtils.clamp((g.x / w + g.y / q + g.z / w) / 3, 0.05, 20);
    applyStretch(c); // writes the uniform scale back
  }
});

// ---------- thumbnails (cards in the Add panel) ----------
// Rendered with the main renderer into a render target (a second WebGL context risks losing the main one on Android).
async function makeThumb(type) {
  const W = 160, H = 200, THUMB_HEMI = 1.0;
  const sc = new THREE.Scene();
  sc.environment = scene.environment; sc.environmentIntensity = scene.environmentIntensity;
  sc.add(new THREE.HemisphereLight(0xffffff, 0x777777, THUMB_HEMI));
  const dl = new THREE.DirectionalLight(0xffffff, 1.6); dl.position.set(1, 2, 3); sc.add(dl);
  const c = STYLES[type] ? buildRig(type) : IMPORTS[type]?.prop ? { group: buildPropGroup(type), dots: [] } : await buildGltf(type);
  const rt = new THREE.WebGLRenderTarget(W, H, { samples: 4 });
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  const prevRT = renderer.getRenderTarget(), prevCol = renderer.getClearColor(new THREE.Color()), prevA = renderer.getClearAlpha();
  try {
    sc.add(c.group); c.group.updateMatrixWorld(true);
    if (c.rig) updateTubes(c);
    c.dots.forEach((d) => (d.visible = false));
    const box = new THREE.Box3().setFromObject(c.group, true), size = box.getSize(new THREE.Vector3()), ctr = box.getCenter(new THREE.Vector3());
    const half = Math.max(size.y / 2, size.x / 2 / 0.8) * 1.06;
    const cam = new THREE.OrthographicCamera(-half * 0.8, half * 0.8, half, -half, 0.1, size.z + 40);
    cam.position.set(ctr.x + half * 0.35, ctr.y + half * 0.1, ctr.z + size.z / 2 + 10); cam.lookAt(ctr);
    renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear();
    renderer.render(sc, cam);
    const px = new Uint8Array(W * H * 4);
    renderer.readRenderTargetPixels(rt, 0, 0, W, H, px);
    const cv = Object.assign(document.createElement('canvas'), { width: W, height: H }), img = new ImageData(W, H);
    for (let y = 0; y < H; y++) img.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4); // GL rows are bottom-up
    cv.getContext('2d').putImageData(img, 0, 0);
    return cv.toDataURL('image/png');
  } finally {
    renderer.setRenderTarget(prevRT); renderer.setClearColor(prevCol, prevA);
    rt.dispose(); disposeObject(c.group); requestRender();
  }
}

// Outline only the big shapes. The inverted-hull outline draws a black ring around every mesh, so tiny inner
// parts (eyes, teeth, lips, finger joints) and see-through layers turned into blobs and bands inside the body.
function tuneOutline(c) {
  c.group.updateMatrixWorld(true);
  const H = new THREE.Box3().setFromObject(c.group, true).getSize(new THREE.Vector3()).y || 1.75;
  const sphere = new THREE.Sphere(), ws = new THREE.Vector3();
  c.group.traverse((o) => {
    if (!o.isMesh || o.userData.isDot || !o.material) return;
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    sphere.copy(o.geometry.boundingSphere); o.getWorldScale(ws);
    const r = sphere.radius * Math.max(ws.x, ws.y, ws.z);
    const tiny = !o.userData.limb && r < 0.04 * H; // limb tubes rebuild every frame, keep them outlined
    // rig characters share one material across parts, so a tiny part gets its own copy before switching off
    if (tiny || [].concat(o.material).some((m) => m.transparent)) {
      const body = o.material === c.mat;
      o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone();
      for (const m of [].concat(o.material)) { m.userData.outlineParameters = { visible: false }; if (body) m.userData.body = true; }
    }
  });
}

// ---------- 2D cel shading (flat colour + one hard shadow band) ----------
let cel = false;
const toonRamp = new THREE.DataTexture(new Uint8Array([140, 140, 140, 255, 255, 255, 255, 255]), 2, 1);
toonRamp.minFilter = toonRamp.magFilter = THREE.NearestFilter; toonRamp.needsUpdate = true;
function setCel(c, on) {
  requestRender();
  (c.group ?? c).traverse((o) => {
    if (!o.isMesh || o.userData.isDot || o.userData.faceLayer) return;
    if (on) {
      const pbr = (o.userData.pbrMat ??= o.material);
      if (o.material !== pbr) [].concat(o.material).forEach((m) => m.dispose()); // already toon: drop the old one
      const toon = (m) => {
        const t = new THREE.MeshToonMaterial({ color: m.color, map: m.map ?? null, gradientMap: toonRamp, transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest, side: m.side });
        t.userData.outlineParameters = m.userData.outlineParameters; return t;
      };
      o.material = Array.isArray(pbr) ? pbr.map(toon) : toon(pbr);
      o.receiveShadow = false; // self-shadowing speckles the flat bands; keep the cast shadow on the floor
    } else if (o.userData.pbrMat) { [].concat(o.material).forEach((m) => m.dispose()); o.material = o.userData.pbrMat; delete o.userData.pbrMat; o.receiveShadow = true; }
  });
}
function toggleCel() { cel = !cel; [...chars, ...props.filter(isImportProp)].forEach((c) => setCel(c, cel)); toast(cel ? '2D cel shading on' : '2D cel shading off'); }

// ---------- world state ----------
const chars = [], props = [];
let sel = null; // {char, joint} | {char} | {prop}
let showDots = false;
const markersOn=c=>showDots||!!c?.revealRig;
function syncMarkers(c){
  const visible=markersOn(c)&&!c.locked&&rigEdit?.c!==c;
  for(const d of c.dots)d.visible=visible&&!d.userData.detail;
  requestRender();
}
function toggleMarkers(){
  showDots=!markersOn(sel?.char||chars[0]);
  for(const c of chars){c.revealRig=false;syncMarkers(c)}
  $('[data-act=dots]').classList.toggle('on',showDots);
  if(!showDots&&sel?.joint)select({char:sel.char,quiet:true});
}

async function addCharacter(type, state) {
  const c = STYLES[type] ? buildRig(type) : await buildGltf(type);
  tuneOutline(c);
  await initializeFace(c,loader);await salon(c,loader);
  if (cel) setCel(c, true);
  scene.add(c.group);
  chars.push(c);
  calibrate(c);
  if (state) applyCharState(c, state);
  else if (chars.length > 1) {
    const xs = chars.slice(0,-1).map(other => other.group.position.x);
    c.group.position.x = Math.max(...xs) + 1.34;
  }
  c.revealRig=!!(c.originalRig||c.faceMesh)&&(state?.revealRig??true);
  syncMarkers(c);
  return c;
}

const PROP_GEOS = {
  box: () => new THREE.BoxGeometry(0.5, 0.5, 0.5), sphere: () => new THREE.SphereGeometry(0.3, 32, 16),
  cylinder: () => new THREE.CylinderGeometry(0.25, 0.25, 0.6, 32), cone: () => new THREE.ConeGeometry(0.3, 0.6, 32),
  torus: () => new THREE.TorusGeometry(0.25, 0.08, 16, 48), stair: () => new THREE.BoxGeometry(1, 0.2, 0.4),
};
// An imported prop: a copy of the model at its real size, standing on the floor (min y = 0) and centred on x/z, no skeleton.
// The copy shares geometry and materials with the stored import.
function buildPropGroup(kind) {
  const inner = SkeletonUtils.clone(IMPORTS[kind].root), g = new THREE.Group();
  inner.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  g.add(inner); g.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(g);
  if (box.isEmpty()) return g;
  inner.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
  // a scene-sized model already has its own outlines (and hundreds of meshes): skip the outline effect for it
  if (Math.max(...box.getSize(new THREE.Vector3()).toArray()) > 3) inner.traverse((o) => o.isMesh && [].concat(o.material).forEach((m) => (m.userData.outlineParameters = { visible: false })));
  return g;
}
function addProp(kind, state) {
  const imp = kind.startsWith('import:');
  const m = imp ? buildPropGroup(kind) : new THREE.Mesh(PROP_GEOS[kind](), new THREE.MeshStandardMaterial({ color: 0xc8c8c8, roughness: 0.6 }));
  if (!imp) m.castShadow = m.receiveShadow = true;
  m.userData = { prop: true, kind };
  if (state) { m.position.fromArray(state.pos); m.quaternion.fromArray(state.rot); m.scale.fromArray(state.scale); if (!imp) m.material.color.set(state.color); }
  else m.position.set(...(imp ? [0, 0, 0] : [1, 0.3, 0.5]));
  scene.add(m); props.push(m);
  if (imp && cel) setCel(m, true);
  requestRender();
  return m;
}

function charState(c) {
  const joints = {};
  for (const [k, j] of Object.entries(c.joints)) joints[k] = [...j.quaternion.toArray(), j.userData.stretch, ...(c.studio ? [j.userData.lid??1] : [])];
  return { type: c.type,hair:c.hair&&{...c.hair}, look:c.look,face:c.faceMesh?.morphTargetInfluences.slice(0,39),holdFace:c.actorFace?c.holdFace:undefined,revealRig:(c.originalRig||c.faceMesh)?!!c.revealRig:undefined, positions:positionState(c), offset:c.offset, eyes:c.eyes?.values.slice(), pos: c.group.position.toArray(), rot: c.group.quaternion.toArray(), squash: c.squash, size: c.size,
    hose: c.hose, bend: c.bend, color: c.color, expr: c.expr, hand: c.hand, locked: !!c.locked,
    hipsPos: (c.rig || c.autoRig) && c.joints.hips ? c.joints.hips.position.toArray() : null, joints };
}
function applyCharState(c, s) {
  c.group.position.fromArray(s.pos); c.group.quaternion.fromArray(s.rot);
  Object.assign(c, { squash: s.squash, size: s.size ?? 1, hose: s.hose, bend: s.bend ?? 1, color: s.color, expr: s.expr, locked: s.locked });
  for (const [k, v] of Object.entries(s.joints)) { const j = (s.offset===undefined && c.sourceJoints?.[k])||c.joints[k]; if (j?.isObject3D) { j.quaternion.fromArray(v); j.userData.stretch = v[4] ?? 1; if(c.studio) j.userData.lid = v[5]??1; } }
  if (s.hipsPos && c.joints.hips && (c.rig || c.autoRig)) { c.joints.hips.userData.base?.fromArray(s.hipsPos); c.joints.hips.position.fromArray(s.hipsPos); }
  if (c.studio) {
    placeBones(c,s.positions);
    if(s.offset===undefined&&s.hipsPos&&c.retarget)c.rootBase.fromArray(s.hipsPos);
    lift(c, s.offset ?? 0);
  }
  if(c.actorFace){
    delete c.transition;
    c.holdFace=s.holdFace===true;
    if(!s.face)expression(c,typeof s.expr==='string'?s.expr:'Neutral');
  }
  if(c.faceMesh&&s.face)morph(c,s.face);
  if (c.eyes) applyEyes(c,s.eyes);
  if (c.rig) setHand(c, s.hand || 'relaxed');
  applyStretch(c); tint(c);
  if(c.look||s.look)setLook(c,s.look);wear(c,s.hair?.id,s.hair?.color,s.hair?.size);
}
function viewState() {
  return {camera:camera.position.toArray(), target:orbit.target.toArray(), fov:camera.fov,
    dimensions:{...frameDimensions}, aspect:camera.aspect, light:{...light}, shadows:sun.castShadow,
    floor:floor.visible, grid:grid.visible, background:scene.background.isColor ? scene.background.getHex() : null, cel, outlines};
}
function restoreView(v) {
  if (!vector(v.camera,3) || !vector(v.target,3) || !(v.fov>=15 && v.fov<=100)) return;
  resizeStage();
  camera.position.fromArray(v.camera); orbit.target.fromArray(v.target);
  camera.fov=v.fov; camera.updateProjectionMatrix();
  if ([v.dimensions?.height,v.dimensions?.width,v.dimensions?.depth,v.aspect].every(x=>Number.isFinite(x) && x>=0) && v.aspect>0 && v.dimensions.height>0) {
    frameDimensions={...v.dimensions};
    camera.position.sub(orbit.target).multiplyScalar(fitDistance(camera.aspect)/fitDistance(v.aspect)).add(orbit.target);
  }
  orbit.update();
  if (Number.isInteger(v.background)) setBg(new THREE.Color(v.background));
  if ([v.light?.az,v.light?.el,v.light?.power].every(Number.isFinite)) {
    light.az=v.light.az; light.el=v.light.el; light.power=v.light.power; updateLight();
  }
  floor.visible=!!v.floor; grid.visible=!!v.grid; sun.castShadow=!!v.shadows; outlines=!!v.outlines;
  if (!!v.cel!==cel) toggleCel();
}
const sceneState = () => ({ view:viewState(), active:chars.indexOf(sel?.char), chars: chars.map(charState), props: props.map((p) => ({ kind: p.userData.kind, pos: p.position.toArray(), rot: p.quaternion.toArray(), scale: p.scale.toArray(), color: p.material ? '#' + p.material.color.getHexString() : null })) });

const vector = (a,n) => Array.isArray(a) && a.length === n && a.every(Number.isFinite);
// Validate BEFORE clearing the user's stage. A zero stretch produces
// 1 / sqrt(0), while a zero quaternion cannot describe an orientation.
const orientation = v => Math.abs(Math.hypot(v[0],v[1],v[2],v[3])-1)<.01;
const multiplier = x => Number.isFinite(x) && x>=.01 && x<=100;
const validScene = st => Array.isArray(st?.chars) && st.chars.every(s =>
  typeof s?.type === 'string' && vector(s.pos,3) && vector(s.rot,4) && orientation(s.rot) && multiplier(s.squash)
  && validPositions(s.positions) && multiplier(s.size ?? 1) && Number.isFinite(s.offset ?? 0) && (s.hipsPos==null || vector(s.hipsPos,3)) && s.joints && typeof s.joints === 'object'
  && validLook(s.look) && (s.face===undefined||(vector(s.face,39)&&s.face.every(x=>x>=0&&x<=1)))
  && (s.eyes===undefined || (vector(s.eyes,2) && s.eyes.every(x=>x>=0 && x<=1.2)))
  && !Array.isArray(s.joints) && (Object.keys(s.joints).length>0 || IMPORTS[s.type]?.root.animations.length)
  && Object.values(s.joints).every(v=>(vector(v,4) || vector(v,5) || vector(v,6)) && orientation(v)
      && multiplier(v[4]??1) && (v.length<6 || (v[5]>=.05 && v[5]<=2))))
  && (st.props == null || (Array.isArray(st.props) && st.props.every(p => p &&
    (Object.hasOwn(PROP_GEOS,p.kind) || (typeof p.kind === 'string' && p.kind.startsWith('import:')))
    && vector(p.pos,3) && vector(p.rot,4) && orientation(p.rot) && vector(p.scale,3) && p.scale.every(multiplier))));
let loadGen = 0, busy = false;
// scene loads / undo / redo run one at a time: a tap while one is running is ignored
async function exclusive(fn) { if (busy) return; busy = true; try { return await fn(); } finally { busy = false; } }
async function loadScene(st) {
  if (!validScene(st)) throw Error('Invalid scene');
  if (st.chars.some(s=>![STYLES, MODELS, IMPORTS].some(lib=>Object.hasOwn(lib,s.type))) ||
      st.props?.some(p=>p.kind.startsWith('import:') && !IMPORTS[p.kind]?.prop)) {
    toast('Import the missing models before opening this scene');
    return false;
  }
  closePanel();
  const gen = ++loadGen;
  select(null);
  for (const c of chars) { scene.remove(c.group); disposeObject(c.group); }
  for (const p of props) { scene.remove(p); disposeObject(p); }
  chars.length = props.length = 0;
  for (const s of st.chars) {
    if (!STYLES[s.type] && !MODELS[s.type] && !IMPORTS[s.type]) { toast('Imported model not loaded; import it again'); continue; }
    const c = await addCharacter(s.type, s);
    if (gen !== loadGen) { scene.remove(c.group); chars.splice(chars.indexOf(c), 1); disposeObject(c.group); return; } // a newer load took over
  }
  for (const p of st.props || []) {
    if (p.kind.startsWith('import:') && !IMPORTS[p.kind]?.prop) { toast('Imported prop not loaded; import it again'); continue; }
    addProp(p.kind, p);
  }
  if (chars.length) select({char:chars[st.active] || chars[0], quiet:true});
  if (st.view) restoreView(st.view);
  requestRender();
}

// ---------- undo / redo ----------
const undoStack = [], redoStack = [];
function pushUndo() { recordUndo(JSON.stringify(sceneState())); }
function recordUndo(state) { undoStack.push(state); if (undoStack.length > 60) undoStack.shift(); redoStack.length = 0; }
async function undo() { if (!undoStack.length) return toast('Nothing to undo'); await exclusive(async () => { redoStack.push(JSON.stringify(sceneState())); await loadScene(JSON.parse(undoStack.pop())); }); }
async function redo() { if (!redoStack.length) return toast('Nothing to redo'); await exclusive(async () => { undoStack.push(JSON.stringify(sceneState())); await loadScene(JSON.parse(redoStack.pop())); }); }

// ---------- poses ----------
const PRESETS = {
  'T-pose': {},
  'A-pose': { shoulderL: [0, 0, -50], shoulderR: [0, 0, 50] },
  Idle: { shoulderL: [0, 0, -75], shoulderR: [0, 0, 75], elbowL: [0, -15, 0], elbowR: [0, 15, 0], head: [5, 0, 0] },
  Wave: { shoulderL: [0, 0, -75], shoulderR: [0, 0, -25], elbowR: [0, 0, -85], head: [0, -10, 5], hipL: [0, 0, 4] },
  Run: { spine: [12, 0, 0], chest: [0, 10, 0], shoulderL: [-45, 0, -75], shoulderR: [45, 0, 75], elbowL: [0, -90, 0], elbowR: [0, 90, 0], hipL: [-55, 0, 0], kneeL: [60, 0, 0], hipR: [35, 0, 0], kneeR: [80, 0, 0], ankleR: [-20, 0, 0] },
  Jump: { shoulderL: [0, 0, 60], shoulderR: [0, 0, -60], hipL: [-35, 0, 0], kneeL: [70, 0, 0], hipR: [-10, 0, 0], kneeR: [30, 0, 0], head: [-10, 0, 0], _y: 0.25 },
  Sit: { hipL: [-90, 0, 5], hipR: [-90, 0, -5], kneeL: [90, 0, 0], kneeR: [90, 0, 0], shoulderL: [-20, 0, -70], shoulderR: [-20, 0, 70], elbowL: [0, -40, 0], elbowR: [0, 40, 0], _y: -0.42 },
  Think: { shoulderL: [0, 0, -75], shoulderR: [-60, 0, 70], elbowR: [0, 135, 0], head: [8, -10, 8], spine: [5, 0, 0] },
  Kick: { hipL: [-85, 0, 0], ankleL: [-30, 0, 0], shoulderL: [30, 0, -20], shoulderR: [-30, 0, 20], spine: [-10, 0, 0] },
  Cheer: { shoulderL: [0, 0, 75], shoulderR: [0, 0, -75], elbowL: [0, 0, 20], elbowR: [0, 0, -20], head: [-15, 0, 0] },
  Sad: { spine: [15, 0, 0], neck: [20, 0, 0], head: [15, 0, 0], shoulderL: [10, 0, -80], shoulderR: [10, 0, 80] },
};
function applyPreset(c, name) {
  if (c.locked) return;
  if (c.studio) {
    pushUndo();
    const face=c.holdFace&&c.faceMesh.morphTargetInfluences.slice(0,39),expr=c.expr;
    poseRig(c,posesFor(c)[name]);
    if(face){morph(c,face);c.expr=expr}
    select({char:c,quiet:true});
    return;
  }
  requestRender();
  if (!c.rig && !c.autoRig) return toast('Presets work on Poseme characters and auto-rigged imports');
  pushUndo();
  const p = PRESETS[name];
  for (const [k, j] of Object.entries(c.joints)) {
    if (c.autoRig && !RIG.some(([n]) => n === k)) { j.quaternion.copy(j.userData.rest); continue; } // fingers, tail, extruded bones keep their rest
    const e = p[k] || [0, 0, 0];
    j.quaternion.setFromEuler(new THREE.Euler(e[0] * D2R, e[1] * D2R, e[2] * D2R));
  }
  const hips = c.joints.hips, hb = hips?.userData?.base;
  if (hb) { hb.set(c.hipsRest?.x ?? 0, c.hipsY + (p._y || 0) * (c.style?.legK ?? 1), c.hipsRest?.z ?? 0); if (c.autoRig) hips.position.copy(hb); }
  applyStretch(c);
  if (name === 'Sad') { c.expr = 'sad'; drawFace(c); }
}
function resetPose(c) {
  requestRender();
  pushUndo();
  for (const j of Object.values(c.joints)) { j.quaternion.copy(j.userData.nativeRest || j.userData.rest || new THREE.Quaternion()); j.userData.stretch = 1; }
  if(c.look)setLook(c);
  if(c.actorFace){delete c.transition;c.holdFace=false}
  if (c.studio) { placeBones(c);lift(c,0); expression(c,'Neutral'); }
  const hips = c.joints.hips;
  if (c.rig) hips.userData.base.set(0, c.hipsY, 0);
  else if (c.autoRig && hips) { hips.userData.base.copy(c.hipsRest); hips.position.copy(c.hipsRest); } // presets (Sit, Jump) move the hips
  c.squash = 1; applyStretch(c);
}
const swapSide = (n) => n.replace(/L$|R$|Left|Right/, (m) => ({ L: 'R', R: 'L', Left: 'Right', Right: 'Left' }[m]));
function mirror(c) {
  if (c.studio) {
    pushUndo(); mirrorRig(c); applyStretch(c);
    select({char:c,quiet:true}); return;
  }
  requestRender();
  if (!c.rig && !c.autoRig) return toast('Mirror works on Poseme characters and auto-rigged imports');
  pushUndo();
  const snap = Object.fromEntries(Object.entries(c.joints).map(([k, j]) => [k, [j.quaternion.clone(), j.userData.stretch]]));
  for (const [k, [q, s]] of Object.entries(snap)) {
    const t = c.joints[swapSide(k)];
    if (!t) continue; // asymmetric rig: no twin to mirror onto
    t.quaternion.set(q.x, -q.y, -q.z, q.w); // reflect across the body's YZ plane
    t.userData.stretch = s;
  }
  const b = c.joints.hips?.userData?.base; if (b) { b.x = -b.x; if(c.autoRig)c.joints.hips.position.copy(b); }
  applyStretch(c);
}

// ---------- selection & picking ----------
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
let down = null;
renderer.domElement.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, axis: tc.axis }; });
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!down || down.axis || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) return (down = null);
  down = null;
  setNdc(e);
  raycaster.setFromCamera(ndc, camera);
  if (pad || rigEdit || motion || busy) return; // joints are dragged directly while editing a rig
  if(guides.live&&sel?.char&&!sel.char.locked){
    const r=renderer.domElement.getBoundingClientRect();
    const joint=guides.pick(e.clientX-r.left,e.clientY-r.top);
    if(joint)return select({char:sel.char,joint});
  }
  const live = chars.filter((c) => !c.locked);
  const dots = live.flatMap((c) => c.dots.filter((d) => d.visible));
  let hit = raycaster.intersectObjects(dots, false)[0];
  if (!hit && e.pointerType === 'touch') {
    // Small projected dots should still be reachable without zooming.
    const {width,height}=renderer.domElement.getBoundingClientRect();
    let best=17;
    for(const dot of dots) {
      const v=wpos(dot).project(camera);
      if(Math.abs(v.z)>1) continue;
      const distance=Math.hypot((v.x-ndc.x)*width/2,(v.y-ndc.y)*height/2);
      if(distance<best) { best=distance; hit={object:dot}; }
    }
  }
  if (hit) return select({ char: hit.object.userData.char, joint: hit.object.userData.joint });
  const bodies = []; // locked characters stay pickable (body only) so they can be unlocked or deleted
  chars.forEach((c) => c.group.traverse((o) => o.isMesh && !o.userData.isDot && bodies.push(o)));
  // A skinned mesh's cached rest sphere can miss an extended hand or foot.
  for (const o of bodies) if (o.isSkinnedMesh) o.boundingSphere = null;
  hit = raycaster.intersectObjects([...bodies, ...props], true).find(h=>!h.object.userData.isDot);
  if (!hit) return select(sel?.char ? {char:sel.char,quiet:true} : null);
  let o = hit.object; while (o && !o.userData.prop && !o.userData.char) o = o.parent; // imported props are groups: climb to the prop
  if (o?.userData.prop) return select({ prop: o });
  if (o?.userData.char) select({ char: o.userData.char });
});

let mode = 'rotate';
function select(s) {
  requestRender();
  if (motion) finishMotion(false);
  if (s?.char?.type !== sel?.char?.type) actionTab='Presets';
  if(!s?.char?.studio||s.char.locked){guides.live=false;stickOnly=false}
  sel = s;
  tc.detach();
  dropIkTarget();
  const chain = s?.joint && ikMode ? ikChainFor(s.char, s.joint) : null;
  if (chain) {
    const obj = new THREE.Object3D(); obj.position.copy(wpos(s.joint)); scene.add(obj);
    ikTarget = { obj, chain }; mode = 'translate'; tc.setMode('translate'); tc.setSpace('world'); tc.attach(obj);
  } else if (s?.joint) { mode = 'rotate'; tc.setMode('rotate'); tc.setSpace('local'); tc.attach(s.joint); }
  else if (s?.char) { mode = 'translate'; tc.setMode('translate'); tc.setSpace('world'); if (!s.char.locked && !s.quiet) tc.attach(s.char.group); }
  else if (s?.prop) { mode = 'translate'; tc.setMode('translate'); tc.attach(s.prop); }
  configureHandles();
  selectionBar();
  if (['guides','live','joints','actions','poses','face','hair','lips','hands','color','squash','scene'].includes(openPanel)) renderPanel(openPanel);
}
function cycleMode() {
  if (sel?.quiet) return select({char:sel.char});
  if (ikTarget) return toast('IK target only moves');
  const modes = sel?.prop || (sel?.char && !sel.joint) ? ['translate', 'rotate', 'scale'] : sel?.joint ? (sel.joint.name === 'hips' && sel.char.autoRig ? ['rotate', 'translate'] : ['rotate']) : ['translate', 'rotate'];
  mode = modes[(modes.indexOf(mode) + 1) % modes.length];
  tc.setMode(mode); selectionBar(); toast('Mode: ' + mode);
}

// ---------- panels ----------
let openPanel = null;
const P = $('#panel');
const btn = (label, fn, on) => { const b = document.createElement('button'); b.textContent = label; b.onclick = fn; if (on) b.classList.add('on'); return b; };
const row = (...kids) => { const r = document.createElement('div'); r.className = 'row'; r.append(...kids); return r; };
const slider = (label, min, max, step, val, fn, undoable = true) => {
  const l = document.createElement('label'); const i = document.createElement('input'); const v = document.createElement('span');
  Object.assign(i, { type: 'range', min, max, step, value: val }); v.textContent = (+val).toFixed(2);
  i.oninput = () => { v.textContent = (+i.value).toFixed(2); fn(+i.value); };
  i.onpointerdown = () => { if (undoable) pushUndo(); };
  l.append(label, i, v); return l;
};
const swatches = (cur, fn, undoable = true) => {
  const r = row();
  for (const col of ['#efe9df', '#ffffff', '#f2c9a0', '#c68642', '#8d5524', '#ffd166', '#ef476f', '#06d6a0', '#118ab2', '#555555', '#222222']) {
    const b = btn('', () => { if (undoable) pushUndo(); fn(col); }); b.className = 'sw'; b.style.background = col; r.append(b);
  }
  const i = document.createElement('input'); i.type = 'color'; i.value = cur;
  let pushed = false; // one undo step per picker session
  i.onpointerdown = () => { if (undoable) pushUndo(); pushed = true; };
  i.oninput = () => { if (undoable && !pushed) pushUndo(); pushed = true; fn(i.value); };
  i.onchange = () => (pushed = false);
  r.append(i);
  return r;
};
const charOf = () => sel?.prop ? null : sel?.char || chars[0];
const labelFor = c => cast[c.type]?.[0] || STYLES[c.type]?.label || MODELS[c.type]?.[0] || IMPORTS[c.type]?.label || c.type;

// picture cards like PoseMyArt's Add Models sheet
function cards(items, removable) {
  const g = document.createElement('div'); g.className = 'cards';
  for (const [t, label, img] of items) {
    const c = document.createElement('button'); c.className = 'card';
    const im = new Image(); im.alt = ''; im.loading = 'lazy'; if (img) im.src = img; im.onerror = () => (im.style.visibility = 'hidden');
    const cap = document.createElement('span'); cap.textContent = label;
    c.append(im, cap);
    c.onclick = () => exclusive(async () => {
      toast('Loading ' + label + '…');
      const before = JSON.stringify(sceneState());
      const replacing=swapCast && sel?.char && !sel.char.locked && !IMPORTS[t]?.prop;
      try {
        const target = IMPORTS[t]?.prop ? {prop:addProp(t)} : {char:await addCharacter(t),quiet:true};
        if (replacing) {
          const old=sel.char;
          target.char.group.position.copy(old.group.position);
          target.char.group.quaternion.copy(old.group.quaternion);
          target.char.size=old.size; applyStretch(target.char);
          scene.remove(old.group); chars.splice(chars.indexOf(old),1); disposeObject(old.group);
        }
        recordUndo(before);
        closePanel(); select(target); frameScene();
        toast(replacing ? 'Switched to '+label : label+' added');
      } catch (err) { toast('Could not load ' + label); console.error(err); }
    });
    if (removable) {
      const x = document.createElement('span'); x.className = 'rm'; x.textContent = '✕'; x.title = 'Remove from my models';
      x.onclick = async (e) => { e.stopPropagation(); await removeImport(t); renderPanel('add'); toast('Removed ' + label); };
      c.append(x);
    }
    g.append(c);
  }
  return g;
}

function featuredCards() {
  const grid=cards(Object.entries(cast).map(([t,[l]])=>[t,l,'thumbs/'+t+'.png']));
  grid.classList.add('featured');
  return grid;
}
let swapCast=false;
let stickOnly=false,space='local',axis='';
function configureHandles(){
  const live=guides.live;
  for(const k of 'XYZ')tc['show'+k]=!live||!axis||axis===k;
  if(!tc.object)return;
  tc.setSpace(live?space:sel?.joint&&!ikTarget?'local':'world');
  if(ikTarget&&live)sel.joint.getWorldQuaternion(ikTarget.obj.quaternion);
  tc.axis=null;
  requestRender();
}
function livePanel(){
 const c=sel?.char;
 if(!c?.studio||c.locked)return ['Select an unlocked rig.'];
 const redraw=()=>{configureHandles();renderPanel('live')};
 const joint=sel.joint;
 const out=[row(btn('Done',()=>{guides.live=false;stickOnly=false;configureHandles();closePanel();selectionBar()},true),
  btn(stickOnly?'Show body':'Stick only',()=>{stickOnly=!stickOnly;redraw()},stickOnly),
  btn('Save pose',()=>{
   const pose=skeletonPose(c);
   if(!validSkeletonPose(pose))return toast('Map the body joints first');
   copiedPose=pose;selectionBar();toast(safeSet(poseStorage,JSON.stringify(pose))?'Select another rig → Apply saved pose':'Saved for this session')
  })),
  row(btn('Move body',()=>select({char:c}),!joint&&mode==='translate'),
   btn('Rotate body',()=>{select({char:c});cycleMode();redraw()},!joint&&mode==='rotate'),
   btn('FK',()=>{ikMode=false;select(sel)},!ikMode),
   btn('IK',()=>{ikMode=true;select(sel)},ikMode)),
  row(...['local','world'].map(k=>btn(k==='local'?'Local':'World',()=>{space=k;redraw()},space===k)),
  btn('Limits',()=>{setLimits(!jointLimits);redraw()},jointLimits)),
  row('Axis',...['','X','Y','Z'].map(k=>btn(k||'All',()=>{axis=k;redraw()},axis===k))),
  row(bonePicker(c,'Body'),btn('Guides',()=>renderPanel('guides'))),
  ikTarget?'Drag a translation arrow. The limb keeps its length.':ikMode?'Tap a wrist or ankle to move it. Other joints rotate.':'Tap a joint and drag a ring to rotate it. Axis locks restrict the gizmo.'];
 return out
}
function openLive(c){
 if(!c?.studio||c.locked||busy||pad||rigEdit)return;
 if(motion)finishMotion(false);
 guides.live=true;axis='';space='local';stickOnly=false;
 select(sel?.char===c&&sel.joint?sel:{char:c,quiet:true});
 renderPanel('live')
}
function guidePanel(){
 const c=charOf(),out=[],on=guides.on;
 if(!c?.studio)return ['Select a mapped character.'];
 const update=()=>{renderPanel('guides');requestRender()};
 out.push(row(btn(guides.enabled?'Hide guides':'Show guides',()=>{guides.enabled=!guides.enabled;update()},guides.enabled),
  btn('Clear',()=>{guides.reset();update()}),
  ...(motion?[btn('Playback',()=>renderPanel('actions'))]:[btn('Live rig',()=>openLive(c))])));
 for(const [title,items] of sets){
  const cells=[];
  for(const [k,name] of items){
   if(!c.joints.FootL&&['pelvis','support','balance','counter','weight','twist'].includes(k))continue;
   const b=btn(name,()=>{if(on.has(k))on.delete(k);else{on.add(k);guides.enabled=true}update()},on.has(k));
   b.setAttribute('aria-pressed',on.has(k));cells.push(b)
  }
  out.push(title,row(...cells));
  if(title.startsWith('Balance')){
   out.push(slider('Head mass',4,42,1,guides.headMass,v=>{guides.headMass=v;requestRender()},false),
    'Relative segment weights. Foot contact assumes a flat floor. Check support from above.')
  }
 }
 const target=document.createElement('select');target.setAttribute('aria-label','Track joint');
 for(const k of ['HandR','HandL','FootR','FootL','Head','Hips','ForearmR','ForearmL','ShinR','ShinL'])if(c.joints[k])target.add(new Option(k,k));
 target.value=guides.track;if(target.selectedIndex<0)target.selectedIndex=0;
 target.onchange=()=>{guides.track=target.value;requestRender()};
 out.push(row('Track',target),'Motion is sampled during playback or dragging. Wind-up and overshoot measure reversals along the fastest stroke. Carry measures travel while the torso slows. Percentages use standing height except reach, which uses arm length.');
 return out
}
const PANELS = { guides:guidePanel,live:livePanel, mapping:mapPanel,
  add: () => [
    row(btn('Add character',()=>{swapCast=false;renderPanel('add');},!swapCast),
      ...(sel?.char && !sel.char.locked ? [btn('Replace selected',()=>{swapCast=true;renderPanel('add');},swapCast)] : [])),
    row(btn('Pose skeleton',()=>editSkeleton(null),true),'Make a reusable body pose'),
    featuredCards(),
    row(btn('Import model',()=>pickFile('model')),animatedButton()),
    'Poseme characters', cards(Object.entries(STYLES).map(([t, st]) => [t, st.label, 'thumbs/' + t + '.png'])),
    'Rigged models', cards(Object.entries(MODELS).filter(([t])=>!cast[t]).map(([t, [l]]) => [t, l, 'thumbs/' + t + '.png'])),
    'My models (FBX, GLB, GLTF, OBJ; saved on this phone; imports as a character are auto-rigged, as a prop they keep their size)',
    cards(Object.entries(IMPORTS).map(([t, m]) => [t, m.label, m.thumb]), true),
    'Props', row(...Object.keys(PROP_GEOS).map((k) => btn(k, () => { pushUndo(); select({ prop: addProp(k) }); }))),
  ],
  poses: posePanel,
  scene: scenePanel,
  actions: actionPanel,
  joints: jointPanel,
  bg: () => [
    swatches('#' + (scene.background.isColor ? scene.background.getHexString() : '8a8a8a'), (c) => setBg(new THREE.Color(c)), false),
    row(btn('Image…', () => pickFile('image')), btn('Grid', () => { grid.visible = !grid.visible; renderPanel('bg'); }, grid.visible),
      btn('Floor', () => { floor.visible = !floor.visible; renderPanel('bg'); }, floor.visible)),
  ],
  light: () => [
    slider('Direction', 0, 360, 1, light.az, (v) => { light.az = v; updateLight(); }, false),
    slider('Height', 5, 90, 1, light.el, (v) => { light.el = v; updateLight(); }, false),
    slider('Intensity', 0, 5, 0.05, light.power, (v) => { light.power = v; updateLight(); }, false),
    row(btn('Shadows', () => { sun.castShadow = !sun.castShadow; renderPanel('light'); }, sun.castShadow),
      btn('Arrows', () => { arrows.visible = !arrows.visible; renderPanel('light'); }, arrows.visible),
      btn('Outlines', () => { outlines = !outlines; renderPanel('light'); }, outlines),
      btn('2D cel shading', () => { toggleCel(); renderPanel('light'); }, cel)),
  ],
  camera: () => [
    slider('Field of view', 15, 100, 1, camera.fov, (v) => { camera.fov = v; camera.updateProjectionMatrix(); }, false),
    row(btn('Front', () => setView(0, 1.1, 4.8)), btn('Back', () => setView(0, 1.1, -4.8)), btn('Left', () => setView(4.8, 1.1, 0)),
      btn('Right', () => setView(-4.8, 1.1, 0)), btn('Top', () => setView(0, 6, 0.01)), btn('Reset', resetView)),
    ...cameraBookmarkRows({camera,orbit,row,btn,toast,requestRender,safeGet,safeSet,fitDistance,
      getDimensions:()=>frameDimensions,setDimensions:v=>{frameDimensions=v;},refresh:()=>renderPanel('camera')}),
  ],
  squash: () => {
    const c = charOf(); if (!c) return ['Add a character first'];
    const j = sel?.joint;
    const out = [
      j ? slider('Stretch "' + j.name.replace('mixamorig', '') + '"', 0.3, 2.5, 0.01, j.userData.stretch, (v) => { j.userData.stretch = v; applyStretch(c); })
        : 'Tap a joint dot to stretch / squash that part',
      slider('Whole body squash ↕', 0.4, 1.8, 0.01, c.squash, (v) => { c.squash = v; applyStretch(c); }),
      slider('Size', 0.1, 5, 0.01, c.size, (v) => { c.size = v; applyStretch(c); }),
    ];
    if (c.rig) out.push(
      row(btn('Rubber hose limbs', () => { pushUndo(); c.hose = !c.hose; renderPanel('squash'); }, c.hose)),
      slider('Hose bend', 0, 2, 0.01, c.bend, (v) => { c.bend = v; }));
    out.push(row(btn('Reset squash & stretch', () => { pushUndo(); Object.values(c.joints).forEach((x) => (x.userData.stretch = 1)); c.squash = 1; applyStretch(c); renderPanel('squash'); })));
    return out;
  },
  hair:()=>hairPanel(charOf(),{push:pushUndo,request:requestRender,btn,row,redraw:()=>renderPanel('hair')}),
  lips:()=>lipPanel(charOf(),{push:pushUndo,request:requestRender,btn,row,add:charOf()?.studio?()=>appendPose(charOf()):null}),
  face: () => {
    const c=charOf();
    if(!supports(c))return PANELS.nativeFace();
    return [row(btn('Hair',()=>renderPanel('hair')),...(c.surface?.parts?[btn('Lip Sync',()=>renderPanel('lips'))]:[])),faceEditor(c,{renderer,scene,request:requestRender,push:pushUndo,toast,add:()=>appendPose(c),
      original:(!c.retarget||c.style?.face)?()=>PANELS.nativeFace():null})];
  },
  nativeFace: () => { const c = charOf();
    if (c?.studio && !c.retarget && !hasFace(c) && !c.eyes) return ['Biscuit has a fixed smile. Try the head and neck in Joints.'];
    if (c?.studio && !c.retarget) {
      const names=c.actorFace?[...new Set([...moods,...expressions,...Object.keys(c.faceMesh.morphTargetDictionary).filter(n=>!n.startsWith("Speech_")).filter(n=>!n.startsWith('Curve.'))])]:c.six?[...Object.keys(c.faceMesh.morphTargetDictionary).filter(n=>!n.startsWith("Speech_")),'Blink','Wink L','Wink R']:faceOptions(c)??expressions;
      return [
        row(btn('Add frame',()=>appendPose(c)),...(c.actorFace?[btn('Keep face in actions',()=>{pushUndo();c.holdFace=!c.holdFace;renderPanel('face')},c.holdFace)]:c.eyes||c.six?[]:[bonePicker(c,'Face')])),
        ...(c.eyes?['Biscuit · Eyes only. The smile stays fixed.']:[]),
        library({c,kind:'expressions',names,faces:facePack,
          choose:n=>{
            pushUndo();
            const speaking=c.look?.speech&&c.look;
            if(c.look)setLook(c);
            const startFace=c.actorFace&&c.faceMesh.morphTargetInfluences.slice(0,39);
            expression(c,n);
            if(speaking&&c.faceMesh){
              setLook(c,{...speaking,nativeBase:c.faceMesh.morphTargetInfluences.slice(0,39)});
              if(c.actorFace)c.holdFace=true;
            }else if(speaking)setLook(c,speaking);
            else if(c.actorFace){
              c.transition={startFace,end:c.faceMesh.morphTargetInfluences.slice(0,39),start:performance.now()};
              if(!c.holdFace){c.holdFace=true;renderPanel('face')}
            }
            requestRender();
          }})
      ];
    }
     return !c?.style?.face ? ['This character has no face to change'] : [row(...EXPRESSIONS.map((e) => btn(e, () => { pushUndo(); setLook(c); c.expr = e; drawFace(c); renderPanel('face'); }, c.expr === e)))]; },
  hands: () => { const c = charOf();
    if (c?.studio && c.canGrip!==false) return [
      row(btn('Add frame',()=>appendPose(c)),...['Both','Left','Right'].map(side=>btn(side,()=>{handSide=side;renderPanel('hands');},side===handSide))),
      row(...(gripOptions(c) ?? grips).map(n=>btn(n,()=>{pushUndo();grip(c,n,handSide);requestRender();}))),
      row(bonePicker(c,'Left hand'),bonePicker(c,'Right hand'))];
     return !c?.fingers?.[1]?.length ? ['This character has no posable fingers'] : [row(...['open', 'relaxed', 'fist', 'point', 'peace', 'thumbsup'].map((h) => btn(h, () => { pushUndo(); setHand(c, h); renderPanel('hands'); }, c.hand === h)))]; },
  import: () => [pendingFile ? pendingFile.name : '',
    ...(/\.glb$/i.test(pendingFile?.name)?[row(btn('Import animated GLB',()=>{const f=pendingFile;pendingFile=null;importAnimated(f)},true))]:[]), row(
    btn('Character (auto-rig)', () => doImport(false)), btn('Prop / scene (keep size, no rig)', () => doImport(true)),
    btn('Cancel', () => { pendingFile = null; closePanel(); }))],
  rig: () => {
    if (!rigEdit) return ['Select an imported model, then tap 🦴'];
    const n = rigEdit.selected;
    return [
      '1. Metarig template (fitted to your model):',
      row(btn('Basic', () => fitTemplate('basic', 'auto'), rigEdit.template === 'basic'), btn('Human + fingers', () => fitTemplate('human', 'auto'), rigEdit.template === 'human'),
        btn('+ Tail', () => fitTemplate(rigEdit.template === 'human' ? 'human+tail' : 'tail', 'auto'), /tail/.test(rigEdit.template))),
      '2. Fit to the pose your model stands in:',
      row(btn('Auto-detect', () => fitTemplate(rigEdit.template, 'auto')), btn('T-pose', () => fitTemplate(rigEdit.template, 'T')), btn('A-pose', () => fitTemplate(rigEdit.template, 'A'))),
      '3. Adjust: drag joints with your finger (drag empty space to turn the camera). Selected: ' + (n || 'none'),
      row(btn('Extrude bone', extrudeBone), btn('Delete bone', deleteBone), btn('Mirror left ↔ right', () => { rigEdit.mirror = !rigEdit.mirror; renderPanel('rig'); }, rigEdit.mirror)),
      row(btn('✓ Generate rig', applyRigEdit), btn('Cancel', () => endRigEdit(true))),
      rigEdit.skel.length + ' bones',
    ];
  },
  color: () => {
    if (sel?.prop) {
      const p = sel.prop;
      return [slider('Size', 0.1, 5, 0.01, (p.scale.x + p.scale.y + p.scale.z) / 3, (v) => p.scale.setScalar(v)),
        ...(p.material ? [swatches('#' + p.material.color.getHexString(), (col) => p.material.color.set(col))] : [])];
    }
    const c = charOf(); return c ? [swatches(c.color, (col) => { c.color = col; tint(c); })] : [];
  },
};
let handSide = 'Both';
const TITLES = { guides:'Guides',live:'Live pose skeleton', hair:'Hair',lips:'Lip Sync', mapping:'Map bones', scene:'Scene', actions:'Actions', joints:'Joints', add: 'Add to scene', poses: 'Poses', bg: 'Background', light: 'Light', camera: 'Camera', squash: 'Squash, stretch & rubber hose', face: 'Expression', hands: 'Hands', color: 'Color', rig: 'Skeleton editor (Rigify-style)', import: 'Import as…' };
function renderPanel(name) {
  if (motion && !['actions','guides'].includes(name)) finishMotion(false);
  if (rigEdit && name !== 'rig') return toast('Finish or cancel skeleton editing first');
  if (name !== openPanel) { P.scrollTop = 0; swapCast=false; }
  openPanel = name;
  activePanel();
  if (['actions','poses'].includes(name) && sel?.char) {
    tc.detach(); dropIkTarget(); sel={char:sel.char,quiet:true}; selectionBar();
  }

  P.innerHTML = '';
  const h = document.createElement('h3'); h.append(TITLES[name], btn('✕', ()=>name==='guides'&&motion?renderPanel('actions'):closePanel()));
  const locked = charOf()?.locked && ['color','squash','hands','hair','lips','face'].includes(name);
  P.append(h, ...(locked ? ['Unlock this character to edit it.'] : PANELS[name]()).map((x) => (typeof x === 'string' ? Object.assign(document.createElement('div'), { textContent: x, style: 'margin:4px 0;opacity:.8' }) : x)));
  P.style.display = 'block';
}
function setView(x, y, z) { camera.near = 0.05; camera.updateProjectionMatrix(); orbit.target.set(0, 1, 0); camera.position.set(x, y, z); orbit.update(); }

// ---------- files / platform bridge ----------
function safeGet(k) { try { return localStorage.getItem(k); } catch { return null; } }
function safeSet(k, v) { try { localStorage.setItem(k, v); return true; } catch { toast('Could not save (storage full or unavailable)'); return false; } }
function getSaves() { const s = parseJSON(safeGet('poseme.saves'), []); return Array.isArray(s) ? s : []; }
// builds the new list first; the stored list is only replaced when the write succeeds
function addSave(prefix) { return safeSet('poseme.saves', JSON.stringify([{ name: prefix + new Date().toLocaleString(), st: sceneState() }, ...getSaves()].slice(0, 30))); }
const b64utf8 = (s) => { const u = new TextEncoder().encode(s); let bin = ''; for (let i = 0; i < u.length; i += 0x8000) bin += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(bin); };
function setBg(b) { requestRender(); if (scene.background?.isTexture) scene.background.dispose(); scene.background = b; }
function saveFile(b64, mime, name) {
  if (window.Android?.saveFile) { toast(window.Android.saveFile(b64, mime, name)); return; }
  const a = document.createElement('a'); a.href = `data:${mime};base64,${b64}`; a.download = name; a.click();
}
let pickKind = null, pendingFile = null;
async function doImport(asProp) {
  const file = pendingFile; pendingFile = null;
  P.style.display = 'none'; openPanel = null; activePanel();
  if (!file) return;
  toast('Importing ' + file.name + '…');
  try {
    const t = await importModel(file, undefined, undefined, undefined, asProp);
    pushUndo();
    const target=asProp?{prop:addProp(t)}:{char:await addCharacter(t)};
    if(target.char?.originalRig)target.quiet=true;
    select(target);
    if(target.char?.originalRig)frameScene();
    toast(asProp ? 'Imported ' + file.name + ' as a prop' : IMPORTS[t].root.userData.autoRig ? 'Auto-rigged ' + file.name : 'Imported ' + file.name);
  } catch (err) { toast('Could not import: ' + err.message); }
}
function pickFile(kind) { pickKind = kind; const f = $('#file'); f.value = ''; f.accept = kind === 'json' || kind === 'action' ? '.json,application/json' : kind==='animated'?'.glb,model/gltf-binary':kind === 'model' ? '.fbx,.glb,.gltf,.obj' : 'image/*'; f.click(); }
$('#file').onchange = async (e) => {
  const file = e.target.files[0]; if (!file) return;
  if(pickKind==='animated')return importAnimated(file);
  if (pickKind === 'model') { pendingFile = file; renderPanel('import'); } // asks: character or prop
  else if (pickKind === 'action') {
    const c=charOf();
    if(file.size>12000000)return toast('Action file is too large');
    try {
      const data=JSON.parse(await file.text());
      if(!validAction(c,data)) return toast('Choose a valid action for '+labelFor(c));
      await saveAction(c,data);
    } catch {toast('Could not read this action');}
  }
  else if (pickKind === 'json') {
    const st = parseJSON(await file.text(), null);
    if (!validScene(st)) return toast('Not a Poseme scene file');
    try { await exclusive(async () => { pushUndo(); if(await loadScene(st)!==false) toast('Scene imported'); }); } catch { toast('Could not load that scene'); }
  } else {
    const url = URL.createObjectURL(file);
    new THREE.TextureLoader().load(url, (t) => { t.colorSpace = THREE.SRGBColorSpace; setBg(t); URL.revokeObjectURL(url); }, undefined, () => { URL.revokeObjectURL(url); toast('Could not load that image'); });
  }
};
function screenshot() {
  const hidden = [tc.getHelper(), arrows, grid, ...chars.flatMap((c) => c.dots)].filter((o) => o.visible);
  hidden.forEach((o) => (o.visible = false));
  try {
    (outlines ? effect : renderer).render(scene, camera);
    const b64 = renderer.domElement.toDataURL('image/png').split(',')[1];
    if (!b64) throw Error('Empty image');
    saveFile(b64, 'image/png', `poseme-${Date.now()}.png`);
  } catch { toast('Could not export this image'); }
  finally { hidden.forEach(o=>o.visible=true); requestRender(); }
}

let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.style.display = 'block'; clearTimeout(toastT); toastT = setTimeout(() => (t.style.display = 'none'), 1800); }

// ---------- toolbar wiring ----------
const ACTS = {
  fit: frameScene,
  ik: () => { ikMode = !ikMode; selectionBar(); toast(ikMode ? 'IK on: tap a hand or foot and drag it' : 'IK off: joints rotate'); if (sel?.joint) select(sel); },
  rig: () => (sel?.char ? startRigEdit(sel.char) : toast('Select a character first')),
  cel: () => toggleCel(),
  shot: screenshot, undo, redo, mode: cycleMode,
  save: () => { if (addSave('Quick ')) toast('Scene saved'); },
  mirror: () => sel?.char && mirror(sel.char),
  reset: () => sel?.char && resetPose(sel.char),
  dup: async () => {
    if (!sel) return; pushUndo();
    if (sel.prop) { const p = sceneState().props[props.indexOf(sel.prop)]; p.pos[0] += 0.6; return select({ prop: addProp(p.kind, p) }); }
    const s = charState(sel.char); s.pos[0] = Math.max(...chars.map(c=>c.group.position.x)) + 1.34;
    try { select({ char: await addCharacter(s.type, s) }); } catch { undoStack.pop(); toast('Could not load ' + s.type); }
  },
  dots: toggleMarkers,
  lock: () => { const c = sel?.char; if (!c) return; pushUndo(); c.locked = !c.locked; syncMarkers(c); toast(c.locked ? 'Locked' : 'Unlocked'); select({char:c,quiet:true}); },
  enter: () => { // look inside the selected prop (a room): camera at its centre, eye height, looking toward -z
    const p = sel?.prop; if (!p) return;
    const b = new THREE.Box3().setFromObject(p), ctr = b.getCenter(new THREE.Vector3()), y = b.min.y + Math.min(1.6, 0.45 * (b.max.y - b.min.y));
    camera.near = 0.01; camera.updateProjectionMatrix();
    camera.position.set(ctr.x, y, ctr.z); orbit.target.set(ctr.x, y, ctr.z - 0.5); orbit.update();
    grid.visible = false; // the grid would draw over the room floor
    toast('Inside view (grid hidden; Camera > Reset to leave)');
  },
  del: () => {
    if (!sel) return; pushUndo();
    const dead = sel.prop ?? sel.char.group;
    scene.remove(dead);
    if (sel.prop) props.splice(props.indexOf(sel.prop), 1); else chars.splice(chars.indexOf(sel.char), 1);
    closePanel(); select(chars[0] ? {char:chars[0],quiet:true} : null); disposeObject(dead); frameScene();
  },
};
let motion = null, actionTab='Presets', takes=[], takesReady=false;
const drafts = new Map();
async function refreshTakes() {
  try {
    takes=await actionStore('list');
    takesReady=true;
  } catch { takesReady=false; }
  if(openPanel==='actions' && !motion && actionTab==='Saved') renderPanel('actions');
}
function animatedButton(){
  return btn('Import animated GLB',()=>pickFile('animated'),true);
}
async function importAnimated(file){
  return exclusive(async()=>{
    try{
      toast('Reading embedded animations…');
      const g=await readAnimated(file,loader);
      const type=await matchStudio(g);
      let c=type&&[charOf(),...chars].find(o=>o?.type===type&&!o.locked);
      const temp=type&&!c?await buildGltf(type):null;
      let actions=null;
      if(type&&g.animations.length<=32&&g.animations.every(playable)&&
         g.animations.reduce((n,a)=>n+Math.min(601,Math.round(a.duration*30)+1),0)<=2400){
        actions=g.animations.map((_,i)=>convert(c||temp,g,i));
      }
      if(temp)disposeObject(temp.group);
      if(actions?.every(Boolean)){
        await actionStore('batch',actions.slice().reverse());
        await refreshTakes();
        if(!c){pushUndo();c=await addCharacter(type);frameScene()}
        closePanel();select({char:c,quiet:true});changeTab('Saved');
        toast('Imported '+actions.length+' clips for '+labelFor(c));
      }else{
        const id=await importModel(file,undefined,undefined,undefined,false,g);
        pushUndo();c=await addCharacter(id);
        closePanel();select({char:c,quiet:true});frameScene();renderPanel('actions');
      }
      P.scrollTop=0;
    }catch(err){toast('Animated GLB import failed. '+err.message)}
  });
}
function playEmbedded(c,animation){
  if(motion)finishMotion(false);
  tc.detach();dropIkTarget();
  c.nativeParents?.(true);
  const clip=player(c.nativeScene||c.group.children[0],animation);
  motion={c,clip,native:true,name:animation.name||'Embedded clip',t:0,playing:true,speed:1,last:performance.now()};
  clip.sample(0);renderPanel('actions');requestRender();
}
function preview(source) {
  const c = charOf();
  if (!c?.studio || c.locked) return;
  if (motion) finishMotion(false);
  resizeStage();
  const before=JSON.stringify(sceneState()), saved=charState(c);
  tc.detach(); dropIkTarget();
  try {
    const raw=makeClip(c,source), aligned=facingClip(c,raw);
    const clip=safeGet('poseme.facing')==='original'?raw:aligned;
    motion={c,before,saved,raw,aligned,name:clip.data.name,clip,t:0,playing:true,speed:1,last:performance.now()};
    clip.sample(0); renderPanel('actions'); P.scrollTop=0; requestRender();
  } catch(err) { applyCharState(c,saved); toast(err.message); }
}
function tickMotion() {
  const m=motion, now=performance.now();
  m.t+=Math.min(now-m.last,180)*m.speed/(1000*m.clip.duration);
  if(m.t>=1) {
    if(m.clip.data.loop) m.t%=1;
    else { m.t=1; m.playing=false; m.play.textContent='Play'; }
  }
  m.last=now; m.clip.sample(m.t);
  if(m.scrub) m.scrub.value=m.t;
  requestRender();
}
function finishMotion(keep) {
  if (!motion) return;
  if(motion.native){
    motion.clip.stop();motion.c.nativeParents?.(false);motion=null;requestRender();return;
  }
  const { c,before,saved } = motion;
  motion = null;
  if (keep) recordUndo(before);
  else applyCharState(c,saved);
  requestRender();
}
function namedInput(value,fn) {
  const field=Object.assign(document.createElement('input'),{
    type:'text',value,maxLength:48,placeholder:'Action name',className:'action-name'
  });
  field.setAttribute('aria-label','Action name');
  field.oninput=()=>fn(field.value);
  field.onkeydown=e=>{if(e.key==='Enter')field.blur();};
  return field;
}
function changeTab(tab) {
  finishMotion(false); actionTab=tab; renderPanel('actions'); P.scrollTop=0;
}
async function saveAction(c,data) {
  if (!validAction(c,data)) return toast('Give the action a name and at least two frames');
  try {
    await actionStore('add',data);
    await refreshTakes();
    if (openPanel==='actions' && c===charOf()) changeTab('Saved');
    toast('Saved '+data.name);
  } catch { toast('Storage unavailable. Export the action as JSON.'); }
}
function exportAction(c,data,glb) {
  if (!validAction(c,data)) return toast('Choose a name and at least two keyframes');
  const file=data.type.replace(/[^a-zA-Z0-9_-]/g,'-')+'-'+data.name.replace(/[^A-Za-z0-9_-]+/g,'-');
  if(!glb) return saveFile(b64utf8(JSON.stringify(data)),'application/json',file+'.poseme.json');
  return exclusive(async()=>{
    toast('Building animated GLB…');
    try {
      const bytes=await animatedGLB(c,data);
      if(window.Android?.saveFile) {
        const chunks=[];
        // 24 KiB is divisible by three, so only the last base64 block is padded.
        for(let i=0;i<bytes.length;i+=24576)
          chunks.push(btoa(String.fromCharCode(...bytes.subarray(i,i+24576))));
        saveFile(chunks.join(''),'model/gltf-binary',file+'.glb');
      } else {
        const a=document.createElement('a');
        a.download=file+'.glb'; a.href=URL.createObjectURL(new Blob([bytes],{type:'model/gltf-binary'}));
        a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),30000);
      }
    } catch(e) { toast('Export failed. '+e.message); }
  });
}
let movieJob=null;
function exportMP4(m) {
  return exclusive(async()=>{
    const job=movieJob=new AbortController();
    const dialog=document.createElement('dialog');
    dialog.className='movie';
    const label=document.createElement('strong'),progress=document.createElement('progress');
    label.textContent='Preparing MP4…';
    dialog.append(label,progress,btn('Cancel export',()=>job.abort()));
    dialog.oncancel=e=>{e.preventDefault();job.abort();};
    const ratio=renderer.getPixelRatio(),aspect=camera.aspect;
    const even=n=>Math.max(2,Math.round(n/2)*2);
    const width=even(Math.min(1280,1280*aspect)),height=even(Math.min(1280,1280/aspect));
    const hidden=[tc.getHelper(),arrows,grid,...chars.flatMap(c=>c.dots)].filter(o=>o.visible);
    const previous=m.t,playing=m.playing;
    const shot=camera.clone();
    shot.aspect=width/height; shot.updateProjectionMatrix();
    m.playing=false;
    try {
      document.body.append(dialog);dialog.showModal();
      hidden.forEach(o=>o.visible=false);
      renderer.setPixelRatio(1); renderer.setSize(width,height,false);
      const bytes=await renderMovie(renderer.domElement,m.clip.duration/m.speed,(i,n)=>{
        if(renderer.getContext().isContextLost())throw Error('Graphics interrupted');
        m.clip.sample(i/(m.clip.data.loop?n:n-1));
        for(const actor of chars)if(actor.rig&&tubesChanged(actor))updateTubes(actor);
        (outlines?effect:renderer).render(scene,shot);
      },job.signal,(i,n)=>{
        label.textContent='Exporting MP4 · '+Math.round(100*i/n)+'%';
        progress.max=n; progress.value=i;
      });
      const name=m.c.type.replace(/[^a-zA-Z0-9_-]/g,'-')+'-'+(m.name.trim()||'action').replace(/[^a-zA-Z0-9_-]+/g,'-')+'-'+Date.now()+'.mp4';
      if(window.Android?.saveFile){
        const pieces=[];
        for(let i=0;i<bytes.length;i+=24576)pieces.push(btoa(String.fromCharCode(...bytes.subarray(i,i+24576))));
        saveFile(pieces.join(''),'video/mp4',name);
      }else{
        const a=document.createElement('a');
        a.href=URL.createObjectURL(new Blob([bytes],{type:'video/mp4'})); a.download=name;
        a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
      }
    }catch(e){toast(job.signal.aborted?'Export cancelled':'MP4 failed. '+e.message);}
    finally{
      dialog.close();dialog.remove();
      hidden.forEach(o=>o.visible=true);
      m.clip.sample(previous);m.playing=playing;m.last=performance.now();
      renderer.setPixelRatio(ratio); movieJob=null;resizeStage();requestRender();
    }
  });
}
function playbackPanel(c,m) {
  const play=m.play=btn(m.playing?'Pause':'Play',()=>{
    if(m.t===1)m.t=0;
    m.playing=!m.playing; m.last=performance.now();
    play.textContent=m.playing?'Pause':'Play';
  });
  const scrub=m.scrub=Object.assign(document.createElement('input'),{type:'range',min:0,max:1,step:.001,value:m.t,id:'scrub'});
  scrub.setAttribute('aria-label','Action time');
  scrub.oninput=()=>{
    m.playing=false; play.textContent='Play'; m.t=+scrub.value; m.clip.sample(m.t); requestRender();
  };
  // Offer only speeds that survive Save/Export. 0.15 / 1.5 rounds just below 0.1.
  const rates=[1,.5,1.5,2].filter(rate=>{
    const seconds=m.clip.duration/rate;
    return seconds>=.1-Number.EPSILON && seconds<=120;
  });
  const speed=btn(m.speed+'×',()=>{
    m.speed=rates[(rates.indexOf(m.speed)+1)%rates.length];
    speed.textContent=m.speed+'×';
  });
  if(m.native)return [m.name,row(play,scrub,speed),row(btn('Export MP4',()=>exportMP4(m),true),btn('Back to clips',()=>changeTab('Presets')))];
  const take=()=>({...m.clip.data,name:m.name.trim(),duration:THREE.MathUtils.clamp(m.clip.duration/m.speed,.1,120)});
  // Saved copies include the playback speed, even if the preview is paused.
  const travel=inPlace(c,m.raw.data);
  const setPlayback=()=>{
    const base=m.original?m.raw:m.aligned;
    m.clip=m.stationary?makeClip(c,inPlace(c,base.data)):base;
    m.clip.sample(m.t);requestRender();
  };
  m.original??=m.clip===m.raw;
  const still=btn('In place',()=>{
    m.stationary=!m.stationary;still.classList.toggle('on',m.stationary);setPlayback();
  },m.stationary);
  const facing=btn(!m.original?'Keep facing':'Original facing',()=>{
    m.original=!m.original;
    safeSet('poseme.facing',m.original?'original':'keep');
    facing.textContent=m.original?'Original facing':'Keep facing';
    facing.classList.toggle('on',!m.original);
    setPlayback();
  },!m.original);
  return [row(play,scrub,speed),row(facing,...(travel?[still]:[]),btn('Export MP4',()=>exportMP4(m),true),'24 fps'),
    row(namedInput(m.name,n=>m.name=n),btn('Save action',()=>saveAction(c,take()),true)),
    row(btn('Keep pose',()=>{
      finishMotion(true); closePanel(); select({char:c,quiet:true}); toast('Pose kept');
    }),btn('Cancel',()=>changeTab(actionTab))),
    row(btn('Export JSON',()=>exportAction(c,take(),false)),...(cast[c.type]?[btn('Animated GLB',()=>exportAction(c,take(),true))]:[]))];
}
function draftFor(c) {
  if(!drafts.has(c.type)) drafts.set(c.type,newAction(c.type,'My action',[],2,'smooth',false));
  return drafts.get(c.type);
}
function appendPose(c) {
  const draft=draftFor(c);
  if(draft.frames.length>=601)return toast('This action has 601 keyframes');
  actionTab='Create';
  draft.frames.push(captureFrame(c));
  toast('Added frame '+draft.frames.length);
  if(openPanel==='actions')renderPanel('actions');
}
function confirmButton(label,fn) {
  const b=btn(label,()=>{
    if(b.textContent==='Confirm') return fn();
    b.textContent='Confirm'; setTimeout(()=>b.textContent=label,3500);
  });
  return b;
}
function buildPanel(c) {
  const d=draftFor(c), frames=d.frames;
  const reDraw=()=>renderPanel('actions');
  const ready=frames.length>=2;
  const data=()=>({...d,name:d.name.trim()});
  const options=row(btn('Add frame',()=>appendPose(c),true),btn('Poses',()=>renderPanel('poses')),
    btn('Face',()=>renderPanel('face')),btn('Hands',()=>renderPanel('hands')));
  const play=btn('Preview',()=>preview(data())), save=btn('Save action',()=>saveAction(c,data()),true);
  play.disabled=save.disabled=!ready;
  const out=[options,row(namedInput(d.name,n=>d.name=n),save),
    row(play,btn(d.loop?'Loop':'Play once',()=>{d.loop=!d.loop;reDraw();},d.loop),
      btn(d.curve==='smooth'?'Smooth':'Linear',()=>{d.curve=d.curve==='smooth'?'linear':'smooth';reDraw();})),
    slider('Seconds',.1,Math.max(20,d.duration),.01,d.duration,v=>d.duration=v,false),
    ready ? frames.length+' keyframes · Tap a number to load its pose.' : 'Set a pose and tap Add frame. Change the pose, then add another frame.'];
  frames.forEach((frame,i)=>{
    const move=step=>{
      const to=i+step;
      if(to<0 || to>=frames.length)return;
      [frames[i],frames[to]]=[frames[to],frames[i]];reDraw();
    };
    const earlier=btn('↑',()=>move(-1)),later=btn('↓',()=>move(1));
    earlier.disabled=i===0; later.disabled=i===frames.length-1;
    earlier.setAttribute('aria-label','Earlier '+(i+1));later.setAttribute('aria-label','Later '+(i+1));
    out.push(row(btn('#'+(i+1),()=>{pushUndo();applyFrame(c,frame);requestRender();toast('Loaded frame '+(i+1));}),
      btn('Replace',()=>{frames[i]=captureFrame(c);toast('Updated frame '+(i+1));}),
      earlier,later,confirmButton('Remove',()=>{frames.splice(i,1);reDraw();})));
  });
  if(ready)out.push(row(btn('Export JSON',()=>exportAction(c,data(),false)),...(cast[c.type]?[btn('Animated GLB',()=>exportAction(c,data(),true))]:[])));
  if(frames.length)out.push(row(confirmButton('Clear draft',()=>{drafts.delete(c.type);reDraw();})));
  return out;
}
function savedPanel(c) {
  const list=takes.filter(t=>validAction(c,t.data));
  const out=[row(animatedButton(),btn('Import action',()=>pickFile('action'))), !takesReady?'Local action storage unavailable':
    list.length ? labelFor(c)+' · '+list.length+' saved' : 'No saved actions for '+labelFor(c)+' yet.'];
  for(const {id,data} of list) {
    const load=()=>{
      drafts.set(c.type,JSON.parse(JSON.stringify(data))); changeTab('Create');
    };
    const title=document.createElement('div');
    title.className='take-title';
    title.textContent=data.name+' · '+Number(data.duration.toFixed(2))+' s · '+data.frames.length+' keys';
    const edit=draftFor(c).frames.length ? confirmButton('Replace draft',load) : btn('Edit',load);
    out.push(title,row(btn('Play',()=>preview(data),true),edit,
      confirmButton('Delete action',async()=>{
        try {await actionStore('delete',id);await refreshTakes();}catch{toast('Could not delete action');}
      })),row(btn('Export JSON',()=>exportAction(c,data,false)),...(cast[c.type]?[btn('Animated GLB',()=>exportAction(c,data,true))]:[])));
  }
  return out;
}
function actionPanel() {
  const c=charOf();
  if(motion) return playbackPanel(c,motion);
  const clips=!c?.locked&&(c?.artistClips||IMPORTS[c?.type]?.root.animations);
  if(!c?.studio||c.locked){
    if(!clips?.length)return [row(animatedButton()),c&&!c.locked?'Open Joints → Map bones or fit a humanoid skeleton with the rig editor.':'Select an unlocked character.'];
    return [row(animatedButton()),'Embedded clips · Play on the original model or export an MP4.',
      ...clips.map((clip,i)=>row(btn('Play',()=>playEmbedded(c,clip),true),
        (clip.name||'Clip '+(i+1))+' · '+clip.duration.toFixed(2)+' s'))];
  }
  const tabs=row(...['Presets','Create','Saved'].map(t=>btn(t,()=>changeTab(t),t===actionTab)));
  tabs.classList.add('tabs');
  if(actionTab==='Saved')return [tabs,...savedPanel(c)];
  if(actionTab==='Create')return [tabs,...buildPanel(c)];
  const names=Object.keys(actionsFor(c));
  const embedded=clips?.length?['Embedded clips',...clips.map((clip,i)=>row(btn('Play',()=>playEmbedded(c,clip),true),(clip.name||'Clip '+(i+1))+' · '+clip.duration.toFixed(2)+' s'))]:[];
  return [tabs,row(animatedButton()),...embedded,library({c,kind:'actions',names,choose:preview})];
}
function selectionBar() {
  const bar = $('#sel'), c = sel?.char;
  bar.replaceChildren();
  $('[data-act=dots]').classList.toggle('on',markersOn(c||chars[0]));
  $('#subject').textContent = sel?.prop ? (IMPORTS[sel.prop.userData.kind]?.label || sel.prop.userData.kind)
    : c ? labelFor(c) + (sel.joint ? '  /  '+sel.joint.name : c.locked ? '  ·  Locked' : '') : 'Scene';
  if (!sel) return;
  const act = (key,label,on) => {
    const b=btn(label,()=>dispatch(key),on); b.dataset.act=key; bar.append(b);
  };
  const panel = (key,label) => {
    const b=btn(label,()=>togglePanel(key),openPanel===key); b.dataset.panel=key; bar.append(b);
  };
  if (!c?.locked) {
    if (c) {
      if(Object.keys(c.joints).length){
        if(!isImported(c)){
          const padButton=btn('Pose Pad',()=>openPad(),true);
          padButton.classList.add('pad-entry');bar.append(padButton,btn('Touch',()=>openPad(true)));
        }
        if(c.studio)panel('guides','Guides');
        if(c.studio)bar.append(...skeletonButtons(c),btn('Limits',()=>setLimits(!jointLimits),jointLimits));
      }
      if ((c.studio && c.canGrip!==false) || c.fingers?.[1]?.length) panel('hands','Hands');
      if (supports(c) || (c.studio && (hasFace(c) || c.eyes)) || c.style?.face) panel('face','Face');
      if(c.salon)panel('hair','Hair');
      if(c.surface?.parts)panel('lips','Lip Sync');
      if (c.studio || c.rig || c.autoRig) act('mirror','Mirror');
      act('reset','Reset');
      act('ik','IK',ikMode);
    }
    if (!sel.joint || (sel.joint.name==='hips' && c?.autoRig)) {
      act('mode',sel.quiet?'Move':({translate:'Rotate',rotate:sel.joint?'Move':'Scale',scale:'Move'})[mode]);
    }
    panel('color','Color');
    if (c) panel('squash','Stretch');
    if (c && (c.faceMesh||IMPORTS[c.type])) act('rig','Edit rig');
    if (sel.prop) act('enter','Look inside');
    act('dup','Duplicate');
  }
  if(c) act('lock',c.locked?'Unlock':'Lock');
  act('del','Delete');
}
function activePanel() {
  document.querySelectorAll('[data-panel]').forEach(b=>b.classList.toggle('on',b.dataset.panel===openPanel));
}
function closePanel() {
  if (rigEdit) return endRigEdit(true);
  finishMotion(false);
  P.style.display='none'; openPanel=null; activePanel();
  requestRender();
}
function togglePanel(name) {
  if (busy) return;
  if(openPanel===name&&motion&&name==='guides')return renderPanel('actions');
  if (openPanel===name) return closePanel();
  if (motion && !['guides','actions'].includes(name)) finishMotion(false);
  if (name==='joints' && !markersOn(charOf()) && !rigEdit) ACTS.dots();
  renderPanel(name);
}
function posePanel() {
  const c = charOf();
  if (!c || c.locked) return ['Select an unlocked character in Scene.'];
  if (!c.studio && !c.rig && !c.autoRig) return ['Open Joints → Map bones to connect a humanoid skeleton. For unrigged models use the rig editor.'];
  const poses = c.studio ? posesFor(c) : PRESETS;
  const names=Object.keys(poses), choose=n=>applyPreset(c,n);
  if(!c.studio)return [labelFor(c),row(...names.map(n=>btn(n,()=>choose(n))))];
  return [row(...skeletonButtons(c)),row(btn('Add frame',()=>appendPose(c)),btn('Create action',()=>changeTab('Create'))),
    library({c,kind:'poses',names,choose})];
}
function bonePicker(c, area) {
  const chooser = document.createElement('select');
  chooser.setAttribute('aria-label',area);
  chooser.add(new Option(area,''));
  for (const k of Object.keys(c.joints)) {
    if (c.studio && region(k)!==area) continue;
    chooser.add(new Option(k.replace(/([a-z0-9])([LR])$/,'$1 · $2'),k));
    if (sel?.joint === c.joints[k]) chooser.value=k;
  }
  chooser.onchange = () => {
    const joint = c.joints[chooser.value];
    if (!joint) return;
    select({char:c,joint});
    if (!['live','joints'].includes(openPanel)) renderPanel('joints');
  };
  return chooser;
}
function mapPanel(){
  const c=charOf();
  if(!c?.sourceJoints||c.locked)return ['Choose an unlocked rig.'];
  const names=Object.keys(c.sourceJoints),inputs={},auto=detect(names);
  const out=['Root is required. For a single pelvis bone, assign it to Root and leave Hips empty. L and R refer to the character. Missing controls are skipped.'];
  for(const k of roles){
    const field=document.createElement('select');
    field.setAttribute('aria-label',k);
    field.style.maxWidth='60%';
    field.add(new Option('Unassigned',''));
    for(const name of names)field.add(new Option(name,name));
    field.value=c.mapping[k]||'';
    inputs[k]=field;
    out.push(row(k,field));
  }
  out.splice(1,0,row(btn('Auto detect',()=>{for(const k of roles)inputs[k].value=auto[k]||''}),
    btn('Apply',()=>exclusive(async()=>{
      const map=Object.fromEntries(roles.map(k=>[k,inputs[k].value]));
      const assigned=Object.values(map).filter(Boolean);
      if(!map.Root||assigned.length<2)return toast('Assign Root and at least one body control');
      if(new Set(assigned).size!==assigned.length)return toast('Use each bone only once');
      const key='poseme.map.'+c.type;
      if(!safeSet(key,JSON.stringify(map)))return;
      const fresh=await addCharacter(c.type);
      fresh.group.position.copy(c.group.position);fresh.group.quaternion.copy(c.group.quaternion);
      fresh.size=c.size;fresh.squash=c.squash;fresh.color=c.color;applyStretch(fresh);tint(fresh);
      scene.remove(c.group);chars.splice(chars.indexOf(c),1);disposeObject(c.group);
      drafts.delete(c.type);closePanel();select({char:fresh,quiet:true});renderPanel('joints');
    }),true)));
  out.splice(2,0,'Apply saves this mapping and resets this actor to its original pose. Existing actions depend on the previous mapping.');
  return out;
}
function jointPanel() {
  const c=charOf();
  if (!c || c.locked) return ['Select an unlocked character in Scene.'];
  const j=sel?.joint;
  if(!Object.keys(c.joints).length)return ['No skeleton detected. Use the rig editor to fit a humanoid skeleton.'];
  const parts = c.studio ? [...new Set(Object.keys(c.joints).map(region))] : ['All joints'];
  const out=[row(...(isImported(c)?[]:[btn('Open Pose Pad',openPad,true)]),...parts.map(part=>bonePicker(c,part)))];
  if(c.studio)out.unshift(row(...skeletonButtons(c),btn('Guides',()=>renderPanel('guides'))));
  if(c.sourceJoints&&!c.rig){
    const missing=roles.filter(k=>!['Hips','UpperChest','ShoulderL','ShoulderR','ToesL','ToesR'].includes(k)&&!Object.hasOwn(c.joints,k));
    const status=!c.retarget?'Map your rig to apply skeleton poses':missing.length?'Unmapped · '+missing.join(', '):'Studio controls connected';
    out.unshift(row(btn('Map bones',()=>renderPanel('mapping')),status));
  }
  if(c.originalRig||c.faceMesh){
    const picker=document.createElement('select');
    picker.setAttribute('aria-label','Original bones');
    picker.add(new Option('Original bones · '+c.nativeKeys.size,''));
    for(const [bone,name] of c.nativeKeys){
      picker.add(new Option(name,name));
      if(j===bone)picker.value=name;
    }
    picker.onchange=()=>{
      const joint=(c.sourceJoints||c.joints)[picker.value];
      if(joint)select({char:c,joint});
    };
    out.unshift(row(picker,btn('Close',closePanel)));
  }
  if (!j) return [...out,'Pick a joint above or tap a colored dot. Turn on IK to position a wrist or ankle.'];
  if (ikTarget) return [...out,'Drag the arrows to position '+j.name+'. Turn off IK for rotation controls.'];
  const rest = j.userData.nativeRest || j.userData.rest || new THREE.Quaternion();
  const e = new THREE.Euler().setFromQuaternion(rest.clone().invert().multiply(j.quaternion),'XYZ');
  out.push(row(btn('Reset '+j.name,()=>{ pushUndo(); j.quaternion.copy(rest); renderPanel('joints'); requestRender(); })));
  for(const axis of ['x','y','z']) out.push(slider(axis.toUpperCase(),-180,180,1,Math.round(e[axis]/D2R),angle=>{
    e[axis]=angle*D2R; j.quaternion.copy(rest).multiply(new THREE.Quaternion().setFromEuler(e)); if(c.studio&&jointLimits)guardJoint(j); requestRender();
  }));
  return out;
}
tc.addEventListener('mouseUp',()=>{if(openPanel==='joints')renderPanel('joints');});
function scenePanel() {
  const saved=getSaves();
  return [
    row(btn('Background',()=>renderPanel('bg')),btn('Lighting',()=>renderPanel('light')),btn('Camera',()=>renderPanel('camera')),btn('Cel shading',()=>{toggleCel();renderPanel('scene');},cel)),
    'Select an object',row(...chars.map((c,i)=>btn((i+1)+' · '+labelFor(c),()=>{closePanel();select({char:c,quiet:true});},sel?.char===c)),
      ...props.map(p=>btn(IMPORTS[p.userData.kind]?.label||p.userData.kind,()=>{closePanel();select({prop:p});},sel?.prop===p))),
    'Saved scenes',row(btn('Save current',()=>{if(addSave('Scene '))renderPanel('scene');},true),
      btn('Export JSON',()=>saveFile(b64utf8(JSON.stringify(sceneState())),'application/json','poseme-scene.json')),
      btn('Import JSON',()=>pickFile('json'))),
    ...saved.map((s,i)=>row(btn(s.name,()=>exclusive(async()=>{
      if(!validScene(s.st)) return toast('That save is damaged');
      pushUndo(); await loadScene(s.st); if(!s.st.view) frameScene();
    })),btn('Remove',function(){
      if(this.textContent!=='Confirm') {this.textContent='Confirm';return;}
      saved.splice(i,1); safeSet('poseme.saves',JSON.stringify(saved)); renderPanel('scene');
    }))),
  ];
}
// The editing skeleton is never inserted in chars, scene saves or movie jobs.
const isImported=c=>c.type.startsWith('import:')||Object.hasOwn(IMPORTS,c.type);
const poseStorage='poseme.skeleton.v1';
let copiedPose=parseJSON(safeGet(poseStorage),null),proxyActor=null;
function skeletonButtons(c){
  const buttons=[btn('Live rig',()=>openLive(c),guides.live),btn('Pose skeleton',()=>editSkeleton(c),isImported(c))];
  if(validSkeletonPose(copiedPose))buttons.push(btn('Apply saved pose',()=>{
    if(busy||pad||rigEdit||c.locked)return;
    closePanel();
    transferTo(c,copiedPose);
  }));
  return buttons;
}
function transferTo(c,p){
  if(!chars.includes(c)||c.locked)return;
  const before=JSON.stringify(sceneState());
  if(!applySkeletonPose(c,p))return toast('Check the skeleton in Joints → Map bones');
  recordUndo(before);
  select({char:c,quiet:true});
  const missing=Object.keys(p).filter(k=>!['Hips','lift'].includes(k)&&!Object.hasOwn(c.joints,k));
  toast('Applied to '+labelFor(c)+(missing.length?' · '+missing.length+' missing joints skipped':''));
}
function editSkeleton(target){
  if(pad||busy||rigEdit||movieJob||target?.locked)return;
  closePanel();
  const previous=sel,view=viewState();
  const c=buildRig('skeleton');
  const idle=()=>{
    c.group.position.set(0,0,0); c.group.quaternion.identity();
    poseRig(c,posesFor(c).Idle);
  };
  idle();
  calibrate(c);
  if(target?.studio)applySkeletonPose(c,skeletonPose(target));
  else if(validSkeletonPose(copiedPose))applySkeletonPose(c,copiedPose);
  c.dots.forEach(d=>d.visible=false);
  const hidden=[...chars.map(a=>a.group),...props,arrows].filter(o=>o.visible);
  hidden.forEach(o=>o.visible=false);
  tc.detach();dropIkTarget();
  proxyActor=c;scene.add(c.group);
  document.body.classList.add('pad-active');
  canvasMode(true);
  function fit(){
    resizeStage();
    frameDimensions={height:2.55,width:2.05,depth:.23};
    orbit.target.copy(c.group.position).y+=.87;
    camera.position.copy(orbit.target).add(new THREE.Vector3(0,.04,1).multiplyScalar(fitDistance(camera.aspect)));
    camera.near=.05;camera.updateProjectionMatrix();orbit.update();requestRender();
  }
  function finish(commit=false){
    const p=commit?skeletonPose(c):null;
    pad?.close();pad=null;proxyActor=null;
    scene.remove(c.group);disposeObject(c.group);
    hidden.forEach(o=>o.visible=true);
    document.body.classList.remove('pad-active');canvasMode(false);
    restoreView(view);select(previous);
    if(!p)return;
    copiedPose=p;
    const saved=safeSet(poseStorage,JSON.stringify(p));
    if(target)transferTo(target,p);
    else {selectionBar();toast('Select a character → Apply saved pose');}
    if(!saved)toast('Pose available for this session only');
  }
  fit();
  try{
    pad=createPad({c,stage,camera,limits:jointLimits,setLimits,ikChainFor,solveIK,requestRender,frameScene:fit,
      proxy:{label:target?'Apply':'Save',idle,gizmos:target?()=>{finish(true);openLive(target);stickOnly=true;renderPanel('live')}:null},snapshot:()=>charState(c),restore:s=>applyCharState(c,s),finish});
  }catch(e){finish();document.querySelector('#pose-pad')?.remove();throw e;}
}

let pad=null;
function openPad(touchOnly=false){
  const c=charOf();
  if(busy||rigEdit||pad||!c||isImported(c)||c.locked||!Object.keys(c.joints).length)return;
  const initial=sel?.joint;
  closePanel();select({char:c,quiet:true});
  const before=JSON.stringify(sceneState());
  const hidden=chars.flatMap(actor=>actor.dots).filter(dot=>dot.visible);
  hidden.forEach(d=>d.visible=false);
  document.body.classList.add('pad-active');
  canvasMode(true);
  pad=createPad({c,stage,camera,touchOnly:touchOnly===true,limits:jointLimits,setLimits,ikChainFor,solveIK,initial,requestRender,frameScene,
    snapshot:()=>charState(c),restore:s=>applyCharState(c,s),addFrame:()=>appendPose(c),
    finish(){
      const edited=pad.close();pad=null;
      if(edited)recordUndo(before);
      hidden.forEach(d=>d.visible=true);
      document.body.classList.remove('pad-active');canvasMode(false);
      select({char:c,quiet:true});
    }
  });
}
function dispatch(key) {
  if (busy || (rigEdit && key!=='fit')) return;
  if (motion && !['shot','fit','save','dots'].includes(key)) closePanel();
  if (['reset','mirror','mode','lock','dup','del','rig','undo','redo'].includes(key)) closePanel();
  if ((key==='reset' || key==='mirror') && sel?.char) select({char:sel.char,quiet:true});
  if (key==='dup') return exclusive(async()=>{await ACTS.dup();frameScene();});
  ACTS[key]();
  if (key==='save' && openPanel==='scene') renderPanel('scene');
}
document.querySelectorAll('[data-act]').forEach(b=>b.onclick=()=>dispatch(b.dataset.act));
document.querySelectorAll('[data-panel]').forEach(b=>b.onclick=()=>togglePanel(b.dataset.panel));
// Keep the mounted panel, selection, transform gizmo and running clip intact.
const focusButton=$('#focus-stage');
function canvasMode(on) {
  document.activeElement?.blur();
  document.body.classList.toggle('canvas-only',on);
  focusButton.setAttribute('aria-pressed',String(on));
  focusButton.title=on?'Show controls':'Hide controls';
  focusButton.setAttribute('aria-label',focusButton.title);
  window.Android?.setCanvasMode?.(on);
  resizeStage();
}
focusButton.onclick=()=>canvasMode(!document.body.classList.contains('canvas-only'));
window.addEventListener('keydown',event=>{
  if(pad && event.key==='Escape'){pad.finish();return;}
  if(!movieJob && event.key==='Escape' && document.body.classList.contains('canvas-only')) canvasMode(false);
});
window.posemeBack = () => {
  if(pad){pad.finish();return true;}
  if(movieJob){movieJob.abort();return true;}
  if(document.body.classList.contains('canvas-only')) {canvasMode(false);return true;}
  if (openPanel) closePanel();
  else if (sel && !sel.quiet) select(sel.char?{char:sel.char,quiet:true}:null);
  else return false;
  return true;
};
// Keep the entire working area visible when the bottom sheet or orientation changes.
let frameDimensions = {height:2.38,width:1.91,depth:0.3};
function fitDistance(aspect) {
  const {height,width,depth} = frameDimensions;
  return Math.max(height,width/aspect)/(2*Math.tan(camera.fov*D2R/2))+depth;
}
function frameScene() {
  resizeStage();
  if (!chars.length && !props.length) return resetView();
  const bounds=new THREE.Box3();
  for(const c of chars) {
    c.group.updateMatrixWorld(true);
    c.group.traverse(o=>{
      if(!o.isMesh || o.userData.isDot) return;
      if(o.isSkinnedMesh) o.skeleton.update();
      bounds.expandByObject(o,true);
    });
  }
  props.forEach(p=>bounds.expandByObject(p,true));
  if(bounds.isEmpty()) return resetView();
  const size=bounds.getSize(new THREE.Vector3());
  bounds.getCenter(orbit.target);
  // Fit wide poses as well as the current silhouette. Keep the same zoom
  // relative to these dimensions when a tool panel opens and closes.
  frameDimensions = {
    height:Math.max(2.38,size.y*1.33),
    width:Math.max(size.x+.32,chars.length ? (chars.some(c=>c.type==='pico') ? 2.48 : 1.91) : 0),
    depth:size.z*.48
  };
  const distance = fitDistance(camera.aspect);
  camera.near=.05;
  camera.far=Math.max(200,distance*3);
  camera.position.copy(orbit.target).add(new THREE.Vector3(0,.055,1).normalize().multiplyScalar(distance));
  camera.updateProjectionMatrix(); orbit.update(); requestRender();
}
function resizeStage() {
  if(movieJob)return;
  const w=Math.max(stage.clientWidth,1), h=Math.max(stage.clientHeight,1);
  const prev = camera.aspect;
  camera.aspect=w/h;
  // Preserve the smaller field of view across tall and wide viewports.
  const ratio = fitDistance(camera.aspect)/fitDistance(prev);
  camera.position.sub(orbit.target).multiplyScalar(ratio).add(orbit.target);
  camera.updateProjectionMatrix(); renderer.setSize(w,h,false); orbit.update(); requestRender();
}
new ResizeObserver(resizeStage).observe(stage);

// rebuild limb tubes only when something they depend on changed (joint matrices, stretch, hose, bend)
function tubesChanged(c) {
  c.group.updateMatrixWorld(true);
  const s = (c._sigB ??= []); s.length = 0;
  s.push(c.hose ? 1 : 0, c.bend);
  for (const [a, b, e] of LIMBS) for (const k of [a, b, e]) { const j = c.joints[k]; s.push(j.userData.stretch); for (const x of j.matrixWorld.elements) s.push(x); }
  const old = c._sigA; c._sigA = s; c._sigB = old;
  return !old || s.some((x, i) => x !== old[i]);
}
// render on demand: big models are costly to skin 3x per frame, so draw only while something changed (+150 ms tail for async results)
for (const e of ['pointerdown', 'pointermove', 'pointerup', 'wheel', 'keydown', 'input', 'click', 'change']) document.addEventListener(e, requestRender, { capture: true, passive: true });
orbit.addEventListener('change', requestRender);
tc.addEventListener('change', requestRender);
// TransformControls normally holds a fixed fraction of viewport height.
// Let the visible rings AND their touch pickers grow as the subject grows.
const handlePosition=new THREE.Vector3();
function sizeHandles(){
  const dotsActive=showDots||chars.some(c=>c.revealRig);
  if(!tc.object && !dotsActive)return;
  const h=stage.clientHeight,w=stage.clientWidth;
  if(!h||!w)return;
  const tangent=Math.tan(THREE.MathUtils.degToRad(camera.fov/2))/camera.zoom;
  const pixels=o=>h/(2*tangent*Math.max(.01,o.getWorldPosition(handlePosition).distanceTo(camera.position)));
  if(tc.object && !tc.dragging){
    const radius=Math.min(Math.min(h,w)*.39,Math.max(74,Math.min(156,pixels(tc.object)*.44)));
    const size=radius/(h*.178125);
    if(Math.abs(tc.size-size)>.001)tc.setSize(size);
  }
  if(dotsActive)for(const c of chars)for(const dot of c.dots){
    if(!dot.visible)continue;
    const start=dot.userData.normalScale??=dot.scale.clone();
    const unit=Math.abs(dot.parent.getWorldScale(handlePosition).x*start.x);
    dot.scale.copy(start).multiplyScalar(Math.min(1,10/Math.max(.001,unit*pixels(dot))));
  }
}
const inkMaterial=new THREE.MeshBasicMaterial({color:0x152135,side:THREE.DoubleSide});
tc.addEventListener('mouseUp',()=>{
 if(ikTarget&&sel?.joint){
  ikTarget.obj.position.copy(wpos(sel.joint));
  if(guides.live)sel.joint.getWorldQuaternion(ikTarget.obj.quaternion)
 }
});
renderer.setAnimationLoop(() => {
  if(movieJob)return;
  pad?.tick(performance.now());
  if (motion?.playing) tickMotion();
  if (!pendingDraw && performance.now() > renderUntil) return;
  pendingDraw=false;
  sizeHandles();
  if(proxyActor&&tubesChanged(proxyActor))updateTubes(proxyActor);
  for (const c of chars) if (c.rig && tubesChanged(c)) { updateTubes(c); requestRender(); }
  animateLooks(chars,requestRender);
  const actor=rigEdit?null:proxyActor||charOf();
  const live=guides.live&&!pad&&!rigEdit;
  const silhouette=guides.enabled&&guides.on.has('sil');
  const hidden=[],swaps=[];
  if(actor&&(live||silhouette))actor.group.traverse(o=>{
    if(!o.isMesh||!o.visible)return;
    if(live&&(stickOnly||o.userData.isDot)||silhouette&&o.userData.isDot){hidden.push(o);o.visible=false}
    else if(silhouette){swaps.push([o,o.material]);o.material=inkMaterial}
  });
  try{drawTransitions(chars,()=> (outlines&&!silhouette ? effect : renderer).render(scene, camera),requestRender)}
  finally{for(const o of hidden)o.visible=true;for(const [o,m] of swaps)o.material=m}
  guides.draw(actor,motion,sel?.joint);
  pad?.draw();
});

renderer.domElement.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  try { sessionStorage.setItem('poseme.recover',JSON.stringify(sceneState())); } catch {}
  toast('Restarting graphics…');
});
renderer.domElement.addEventListener('webglcontextrestored', () => location.reload());

// test hook for automated checks (only with ?debug)
if (location.search.includes('debug')) window.poseme = { guides,openLive,renderer, getSel: () => sel, chars, props, addCharacter, requestRender, applyPreset, mirror, select, sceneState, loadScene, undo, applyStretch, setHand, drawFace, renderPanel, scene, camera, orbit, THREE, IMPORTS, importModel, makeThumb, STYLES, MODELS, addProp, resetPose, ACTS, startRigEdit, applyRigEdit, rigState: () => rigEdit, tc, extrudeBone, deleteBone, fitTemplate, selectRigBone, solveIK, ikChainFor, posesFor, actionsFor, preview, finishMotion, getMotion:()=>motion, frameScene, closePanel };

const initial = await addCharacter('mallow');
poseRig(initial, posesFor(initial).Wave);
select({char:initial,quiet:true});
resizeStage();
frameScene();
$('#loading').remove();
async function restoreAfterRestart() {
  let recovery;
  try {
    recovery=parseJSON(sessionStorage.getItem('poseme.recover'),null);
    sessionStorage.removeItem('poseme.recover');
  } catch {}
  if (validScene(recovery)) {
    await exclusive(async()=>{
      await restoreImports();
      if(await loadScene(recovery)!==false) toast('Scene recovered');
    });
  } else await restoreImports();
  if(openPanel==='add') renderPanel('add');
}
restoreAfterRestart();
refreshTakes();
