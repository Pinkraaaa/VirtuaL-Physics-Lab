/**
 * The 3D workbench (Three.js): a laboratory table with a drawing board, pinned paper and
 * realistic apparatus. It has the same drawing interface as the top-view bench (bench.js), so the lab
 * controller does not need to know which view is showing.
 *
 * Coordinates: one unit is one millimetre. The bench's (x, y) on the paper maps to the 3D (x, z);
 * y is up. The table top is at y = 0 and the board top (with the paper) at BOARD_TOP.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/RoundedBoxGeometry.js';
import { add, mul, sub, len, angleOf, rotate } from '../sims/vec.js';
import { PAPER, BOARD } from './bench.js';
import { buildModel, modelSignature, woodTexture, paperBase } from '../apparatus/optics3d.js';

const BOARD_T = 12;
const BOARD_TOP = BOARD_T + 0.2;          // paper surface
const PAPER_PX = 4;                       // canvas pixels per mm on the paper
const OVER_PX = 3;                        // canvas pixels per mm on the measurement overlay
const DEFAULT_CAM = { pos: new THREE.Vector3(150, 640, 400), target: new THREE.Vector3(0, BOARD_TOP, 20) };
const TOP_CAM = { pos: new THREE.Vector3(0, 900, 0.01), target: new THREE.Vector3(0, BOARD_TOP, 0) };

const TAG_HEIGHT = { raybox: 62, laser: 18, mirror: 44, block: 26, prism: 26, protractor: 10, ruler: 10, pin: 38 };
/** The lab's accent colour, read from the current theme. */
const accent = () => getComputedStyle(document.documentElement).getPropertyValue('--lab-accent').trim() || '#1d6a5a';
/** True when a point lies on the drawing board. */
const onBoard = (p) => Math.abs(p.x) <= BOARD.w / 2 && Math.abs(p.y) <= BOARD.h / 2;
/** Height of the surface at a point: the top of the board, or the table. */
const baseHeight = (p) => (onBoard(p) ? BOARD_TOP : 0);

/** True when this browser can show 3D graphics (WebGL). */
export function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGL2RenderingContext && c.getContext('webgl2'));
  } catch { return false; }
}

export class Bench3D {
  /** Sets up the 3D bench: renderer, camera, lights, table, board and apparatus models. */
  constructor(host, lab) {
    this.host = host;
    this.lab = lab;
    this.models = new Map();   // id -> { group, sig }
    this.pointers = new Map();
    this.action = null;
    this.dirty = true;
    this.marks = [];
    this.measure = null;
    this.guide = null;
    this.initRenderer();
    this.initScene();
    this.initControls();
    this.bindEvents();
    new ResizeObserver(() => this.resize()).observe(host);
    this.resize();
    if (host.clientWidth < 640) { // phones: start further back so the whole paper is in view
      this.camera.position.copy(DEFAULT_CAM.target).add(DEFAULT_CAM.pos.clone().sub(DEFAULT_CAM.target).multiplyScalar(1.3));
      this.controls.update();
    }
    this.loop();
  }

  /* ------------------------------------------------------------- Setup */
  initRenderer() {
    const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: false });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.2;
    r.domElement.className = 'bench3d';
    r.domElement.setAttribute('aria-hidden', 'true');
    this.host.appendChild(r.domElement);
    this.renderer = r;
    this.canvas = r.domElement;
  }

  /** Builds the 3D room: lights, table, drawing board, paper and pin board. */
  initScene() {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#d6d9dc');
    scene.fog = new THREE.Fog('#d6d9dc', 1800, 4200);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.55;
    this.scene = scene;

    this.camera = new THREE.PerspectiveCamera(34, 1, 5, 8000);
    this.camera.position.copy(DEFAULT_CAM.pos);

    // Lights: a soft ceiling light and the room environment.
    const sun = new THREE.DirectionalLight('#fff7ec', 2.1);
    sun.position.set(-380, 900, 420);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = -650; sc.right = 650; sc.top = 480; sc.bottom = -480; sc.near = 200; sc.far = 2200;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.6;
    sun.shadow.radius = 4;
    scene.add(sun);
    scene.add(new THREE.HemisphereLight('#ffffff', '#8a7a66', 0.35));

    // Laboratory table: wooden top on a dark frame
    const wood = new THREE.CanvasTexture(woodTexture(5, { base: '#6e4a2e', dark: '#4a2f1a', light: '#86603f', w: 1024, h: 1024, rings: 60 }));
    wood.colorSpace = THREE.SRGBColorSpace;
    wood.wrapS = wood.wrapT = THREE.RepeatWrapping;
    wood.repeat.set(2.6, 1.6);
    wood.anisotropy = 8;
    const top = new THREE.Mesh(new RoundedBoxGeometry(2600, 40, 1500, 3, 6), new THREE.MeshStandardMaterial({ map: wood, roughness: 0.5, metalness: 0 }));
    top.position.y = -20;
    top.receiveShadow = true;
    scene.add(top);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), new THREE.MeshStandardMaterial({ color: '#b9b4ab', roughness: 0.9 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -900;
    scene.add(floor);

    // Drawing board (light plywood) with the paper pinned to it
    const ply = new THREE.CanvasTexture(woodTexture(9, { base: '#d8b98c', dark: '#b8935f', light: '#ecd5ae', w: 1024, h: 1024, rings: 30 }));
    ply.colorSpace = THREE.SRGBColorSpace; ply.anisotropy = 8;
    const board = new THREE.Mesh(new RoundedBoxGeometry(BOARD.w, BOARD_T, BOARD.h, 3, 2), new THREE.MeshStandardMaterial({ map: ply, roughness: 0.62 }));
    board.position.y = BOARD_T / 2;
    board.castShadow = true; board.receiveShadow = true;
    scene.add(board);

    this.paperCanvas = document.createElement('canvas');
    this.paperCanvas.width = PAPER.w * PAPER_PX;
    this.paperCanvas.height = PAPER.h * PAPER_PX;
    this.paperTex = new THREE.CanvasTexture(this.paperCanvas);
    this.paperTex.colorSpace = THREE.SRGBColorSpace;
    this.paperTex.anisotropy = 8;
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(PAPER.w, PAPER.h), new THREE.MeshStandardMaterial({ map: this.paperTex, roughness: 0.92 }));
    paper.rotation.x = -Math.PI / 2;
    paper.position.y = BOARD_TOP - 0.1;
    paper.receiveShadow = true;
    scene.add(paper);
    this.paperMesh = paper;

    // brass drawing pins at the paper corners
    const brass = new THREE.MeshStandardMaterial({ color: '#c9a54a', metalness: 1, roughness: 0.28 });
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const head = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.6, 1.2, 28), brass);
      head.position.set(sx * (PAPER.w / 2 - 9), BOARD_TOP + 0.6, sy * (PAPER.h / 2 - 9));
      head.castShadow = true;
      scene.add(head);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(4.2, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2), brass);
      dome.scale.y = 0.25; dome.position.copy(head.position).y += 0.6;
      scene.add(dome);
    }

    // Measurement overlay (normal, angle arcs, labels): a transparent sheet just above the paper
    this.overCanvas = document.createElement('canvas');
    this.overCanvas.width = BOARD.w * OVER_PX;
    this.overCanvas.height = BOARD.h * OVER_PX;
    this.overTex = new THREE.CanvasTexture(this.overCanvas);
    this.overTex.colorSpace = THREE.SRGBColorSpace;
    this.overTex.anisotropy = 8;
    const over = new THREE.Mesh(new THREE.PlaneGeometry(BOARD.w, BOARD.h), new THREE.MeshBasicMaterial({ map: this.overTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, toneMapped: false }));
    over.rotation.x = -Math.PI / 2;
    over.position.y = BOARD_TOP + 0.05;
    over.renderOrder = 3;
    scene.add(over);

    this.apparatusRoot = new THREE.Group();
    scene.add(this.apparatusRoot);
    this.rayRoot = new THREE.Group();
    scene.add(this.rayRoot);
    this.selRoot = new THREE.Group();
    scene.add(this.selRoot);

    this.rayMats = {
      lamp: new THREE.MeshBasicMaterial({ color: '#ffb300', side: THREE.DoubleSide, transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -6 }),
      lampGlow: new THREE.MeshBasicMaterial({ color: '#ffd66b', side: THREE.DoubleSide, transparent: true, opacity: 0.28, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -5 }),
      laser: new THREE.MeshBasicMaterial({ color: '#ff1a0d', side: THREE.DoubleSide, transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -6 }),
      laserGlow: new THREE.MeshBasicMaterial({ color: '#ff5a4d', side: THREE.DoubleSide, transparent: true, opacity: 0.25, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -5 }),
      select: new THREE.MeshBasicMaterial({ color: accent(), side: THREE.DoubleSide, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -8 }),
    };
    this.redrawPaper();
    this.redrawOverlay();
  }

  /* ------------------------------------------------------- Name tags */
  /** Mavis's review: apparatus names float above each piece, so students can recognise them. */
  placeTags() {
    if (!this.tagLayer) {
      this.tagLayer = document.createElement('div');
      this.tagLayer.className = 'name-tags';
      this.tagLayer.setAttribute('aria-hidden', 'true');
      this.host.appendChild(this.tagLayer);
      this.tags = new Map();
    }
    const show = this.lab.state.settings.names !== false;
    this.tagLayer.hidden = !show || this.paused;
    if (!show) return;
    const W = this.canvas.clientWidth, H = this.canvas.clientHeight;
    const seen = new Set();
    const v = new THREE.Vector3();
    for (const o of this.lab.state.objects) {
      const m = this.models.get(o.id);
      if (!m) continue;
      seen.add(o.id);
      let tag = this.tags.get(o.id);
      if (!tag) { tag = document.createElement('span'); tag.className = 'name-tag'; this.tagLayer.appendChild(tag); this.tags.set(o.id, tag); }
      const dd = this.lab.def(o.type); const name = dd.label ? dd.label(o) : dd.name;
      if (tag.textContent !== name) tag.textContent = name;
      v.set(o.x, baseHeight(o) + (TAG_HEIGHT[o.type] ?? 20), o.y).project(this.camera);
      const off = v.z > 1 || v.x < -1.1 || v.x > 1.1 || v.y < -1.1 || v.y > 1.1;
      tag.hidden = off;
      if (!off) tag.style.transform = `translate(${((v.x + 1) / 2) * W}px, ${((1 - v.y) / 2) * H}px) translate(-50%, -100%)`;
      tag.classList.toggle('selected', this.lab.selectedId === o.id);
    }
    for (const [id, tag] of this.tags) if (!seen.has(id)) { tag.remove(); this.tags.delete(id); }
  }
  refreshTags() { this.dirty = true; }
  refreshTheme() { this.rayMats.select.color.set(accent()); this.dirty = true; }

  /* --------------------------------------------------------- View moves */
  /** Slide the view across the bench (arrow keys, Afia's review). dx, dy in screen directions, mm. */
  panBy(dx, dy) {
    const fwd = new THREE.Vector3();
    this.camera.getWorldDirection(fwd);
    fwd.y = 0;
    if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1);
    fwd.normalize();
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const k = this.camera.position.distanceTo(this.controls.target) / 600;
    const move = right.multiplyScalar(dx * k).add(fwd.multiplyScalar(-dy * k));
    this.anim = null;
    this.camera.position.add(move);
    this.controls.target.add(move);
    this.clampTarget();
    this.controls.update();
    this.dirty = true;
  }
  /** Left-drag slides the view instead of turning it (button in the view controls). */
  setSlide(on) {
    this.controls.mouseButtons.LEFT = on ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE;
    this.controls.mouseButtons.RIGHT = on ? THREE.MOUSE.ROTATE : THREE.MOUSE.PAN;
    this.controls.touches.ONE = on ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE;
  }

  /** Sets up the mouse and touch camera controls (turn, pan, zoom) with sensible limits. */
  initControls() {
    const c = new OrbitControls(this.camera, this.canvas);
    c.target.copy(DEFAULT_CAM.target);
    c.zoomToCursor = true;
    c.enableDamping = true;
    c.dampingFactor = 0.12;
    c.minDistance = 90;
    c.maxDistance = 1900;
    c.maxPolarAngle = THREE.MathUtils.degToRad(84);
    c.screenSpacePanning = false;
    c.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
    c.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    c.addEventListener('change', () => { this.dirty = true; this.clampTarget(); this.updateZoomLabel(); });
    this.controls = c;
    c.update();
  }
  /** Keeps the camera looking at the board, not off into empty space. */
  clampTarget() {
    const t = this.controls.target;
    t.x = THREE.MathUtils.clamp(t.x, -600, 600);
    t.z = THREE.MathUtils.clamp(t.z, -420, 420);
    t.y = THREE.MathUtils.clamp(t.y, 0, 60);
  }

  /** Fits the 3D picture to the size of its box. */
  resize() {
    const r = this.host.getBoundingClientRect();
    const w = Math.max(1, r.width), h = Math.max(1, r.height);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // on narrow (portrait) screens, widen the view so the whole paper fits
    this.camera.fov = w / h < 0.8 ? 52 : 34;
    this.camera.updateProjectionMatrix();
    this.dirty = true;
  }

  /** Starts the drawing loop that redraws the 3D scene when something changes. */
  loop() {
    // One frame: move the camera if it is flying, then redraw if needed.
    const tick = () => {
      this.raf = requestAnimationFrame(tick);
      if (this.paused) return;
      if (this.anim) this.stepAnim();
      this.controls.update();
      if (this.dirty) {
        this.dirty = false;
        this.renderer.render(this.scene, this.camera);
        this.placeTags();
      }
    };
    tick();
  }
  /** Starts or pauses 3D drawing when switching between 3D and flat view. */
  setActive(active) {
    this.paused = !active;
    this.canvas.hidden = !active;
    if (this.tagLayer) this.tagLayer.hidden = !active;
    if (active) { this.resize(); this.dirty = true; this.updateZoomLabel(); }
  }

  /* ----------------------------------------------------------- Camera API */
  get view() { return null; }
  setView() { /* the 3D camera is not saved with the experiment */ }
  recentre() { this.flyTo(DEFAULT_CAM, this.host.clientWidth < 640 ? 1.25 : 1); }
  topView() { this.flyTo(TOP_CAM, this.host.clientWidth < 640 ? 1.15 : 0.82); }
  /** Flies the camera smoothly to a preset position (top, front, side ...). */
  flyTo(cam, distScale = 1) {
    const toTarget = cam.target.clone();
    const toPos = cam.target.clone().add(cam.pos.clone().sub(cam.target).multiplyScalar(distScale));
    this.anim = { t: 0, fromPos: this.camera.position.clone(), fromTarget: this.controls.target.clone(), toPos, toTarget };
  }
  /** One step of the camera flight, with ease-in and ease-out. */
  stepAnim() {
    const a = this.anim;
    a.t = Math.min(1, a.t + 1 / 24);
    const e = a.t < 0.5 ? 2 * a.t * a.t : 1 - Math.pow(-2 * a.t + 2, 2) / 2;
    this.camera.position.lerpVectors(a.fromPos, a.toPos, e);
    this.controls.target.lerpVectors(a.fromTarget, a.toTarget, e);
    this.dirty = true;
    this.updateZoomLabel();
    if (a.t >= 1) this.anim = null;
  }
  /** Zooms the 3D camera in or out. */
  zoomBy(factor) {
    const t = this.controls.target;
    const off = this.camera.position.clone().sub(t);
    const d = THREE.MathUtils.clamp(off.length() / factor, this.controls.minDistance, this.controls.maxDistance);
    this.anim = null;
    this.camera.position.copy(t).add(off.setLength(d));
    this.controls.update();
    this.dirty = true;
    this.updateZoomLabel();
  }
  /** Shows the current zoom as a percentage next to the zoom buttons. */
  updateZoomLabel() {
    const zl = document.getElementById('zoom-level');
    if (!zl || this.paused) return;
    const d = this.camera.position.distanceTo(this.controls.target);
    zl.textContent = Math.round((DEFAULT_CAM.pos.distanceTo(DEFAULT_CAM.target) / d) * 100) + '%';
  }

  /* ------------------------------------------------------------ Apparatus */
  syncObjects(objects) {
    const ids = new Set(objects.map((o) => o.id));
    for (const [id, m] of this.models) if (!ids.has(id)) { this.apparatusRoot.remove(m.group); this.models.delete(id); }
    for (const o of objects) this.refreshObject(o);
    this.drawSelection();
  }
  /** Rebuilds the 3D model of a piece of apparatus after its settings change. */
  refreshObject(o) {
    const sig = modelSignature(o, this.lab);
    let m = this.models.get(o.id);
    if (!m || m.sig !== sig) {
      if (m) this.apparatusRoot.remove(m.group);
      const group = new THREE.Group();
      const model = buildModel(o, this.lab);
      if (model) group.add(model);
      group.traverse((n) => { n.userData.objId = o.id; });
      this.apparatusRoot.add(group);
      m = { group, sig, lifted: false };
      this.models.set(o.id, m);
    }
    this.positionObject(o);
  }
  /** Moves and turns a 3D model to its current position. */
  positionObject(o) {
    const m = this.models.get(o.id);
    if (!m) return;
    m.group.position.set(o.x, baseHeight(o) + (m.lifted ? 4 : 0), o.y);
    m.group.rotation.y = -THREE.MathUtils.degToRad(o.rot);
    if (this.lab.selectedId === o.id) this.drawSelection();
    this.dirty = true;
  }
  focusObject() { /* keyboard focus stays on the top-view bench (hidden) */ }
  /** Raises a 3D model a little while it is picked up. */
  setLifted(id, lifted) {
    const m = this.models.get(id);
    const o = this.lab.find(id);
    if (!m || !o) return;
    m.lifted = lifted;
    this.positionObject(o);
  }
  setLights() {}

  /* ------------------------------------------------------- Selection marker */
  drawSelection() {
    this.selRoot.clear();
    this.handle = null;
    const o = this.lab.selected?.();
    if (!o) { this.dirty = true; return; }
    const def = this.lab.def(o.type);
    const b = def.bbox, pad = 4;
    const y = baseHeight(o) + 0.6;
    const corners = [{ x: b.x - pad, y: b.y - pad }, { x: b.x + b.w + pad, y: b.y - pad }, { x: b.x + b.w + pad, y: b.y + b.h + pad }, { x: b.x - pad, y: b.y + b.h + pad }];
    const pts = [];
    for (let k = 0; k < 4; k++) dashes(pts, corners[k], corners[(k + 1) % 4], 0, 1.1, 5, 3.5);
    const g = new THREE.Group();
    g.add(new THREE.Mesh(stripGeometry(pts), this.rayMats.select));
    if (!def.fixedRotation) {
      const top = b.y - pad, hy = top - 20;
      const stem = []; quad(stem, { x: 0, y: top }, { x: 0, y: hy + 6 }, 0, 1.1);
      g.add(new THREE.Mesh(stripGeometry(stem), this.rayMats.select));
      const knob = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 6.5, 2.4, 32), new THREE.MeshStandardMaterial({ color: accent(), roughness: 0.4 }));
      knob.position.set(0, 1.2, hy);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.7, 8, 24, Math.PI * 1.5), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
      ring.rotation.x = -Math.PI / 2; ring.position.set(0, 2.5, hy);
      const hit = new THREE.Mesh(new THREE.CylinderGeometry(11, 11, 8, 16), new THREE.MeshBasicMaterial({ visible: false }));
      hit.position.set(0, 2, hy);
      for (const n of [knob, ring, hit]) { n.userData.handle = true; g.add(n); }
      this.handle = hit;
    }
    g.position.set(o.x, y, o.y);
    g.rotation.y = -THREE.MathUtils.degToRad(o.rot);
    this.selRoot.add(g);
    this.dirty = true;
  }

  /* --------------------------------------------------------- Paper marks */
  drawMarks(marks) {
    this.marks = marks || [];
    this.redrawPaper();
  }
  /** Repaints the paper texture with the pencil marks and the outline. */
  redrawPaper() {
    const c = this.paperCanvas, g = c.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (!this.paperBlank) {
      this.paperBlank = document.createElement('canvas');
      this.paperBlank.width = c.width; this.paperBlank.height = c.height;
      paperBase(this.paperBlank.getContext('2d'), c.width, c.height);
    }
    g.drawImage(this.paperBlank, 0, 0);
    g.setTransform(PAPER_PX, 0, 0, PAPER_PX, (PAPER.w / 2) * PAPER_PX, (PAPER.h / 2) * PAPER_PX);
    drawMarksOn(g, this.marks);
    this.paperTex.needsUpdate = true;
    this.dirty = true;
  }

  /* --------------------------------------------------------------- Rays */
  drawRays(traces, { distinguish = true } = {}) {
    this.rayRoot.clear();
    for (const tr of traces) {
      const laser = tr.colour === 'laser';
      const core = [], glow = [], arrows = [];
      tr.segments.forEach((s, k) => {
        for (const part of splitByBoard(s.a, s.b)) {
          const y = (part.inside ? BOARD_TOP : 0) + 0.35;
          if (distinguish && k > 0) dashes(core, part.a, part.b, y, tr.width, 6, 3);
          else quad(core, part.a, part.b, y, tr.width);
          quad(glow, part.a, part.b, y - 0.05, laser ? 3 : 5.5);
        }
        const segLen = len(sub(s.b, s.a));
        if (segLen > 40) {
          const mid = add(s.a, mul(sub(s.b, s.a), segLen > 160 ? 80 / segLen : 0.5));
          const dir = mul(sub(s.b, s.a), 1 / segLen);
          arrow(arrows, mid, dir, baseHeight(mid) + 0.45, laser ? 2.2 : 2.8);
        }
      });
      this.rayRoot.add(new THREE.Mesh(stripGeometry(glow), laser ? this.rayMats.laserGlow : this.rayMats.lampGlow));
      this.rayRoot.add(new THREE.Mesh(stripGeometry(core), laser ? this.rayMats.laser : this.rayMats.lamp));
      this.rayRoot.add(new THREE.Mesh(stripGeometry(arrows), laser ? this.rayMats.laser : this.rayMats.lamp));
    }
    this.rayRoot.traverse((n) => { n.renderOrder = 4; });
    this.dirty = true;
  }

  /* ----------------------------------------------- Measurement and guides */
  drawMeasure(m) { this.measure = m; this.redrawOverlay(); }
  drawGuide(guide) { this.guide = guide; this.redrawOverlay(); }
  /** Repaints the see-through layer above the paper (rays, angle arcs, labels). */
  redrawOverlay() {
    const c = this.overCanvas, g = c.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, c.width, c.height);
    g.setTransform(OVER_PX, 0, 0, OVER_PX, (BOARD.w / 2) * OVER_PX, (BOARD.h / 2) * OVER_PX);
    if (this.measure) drawMeasureOn(g, this.measure);
    if (this.guide) {
      g.strokeStyle = accent(); g.lineWidth = 0.8; g.setLineDash([4, 3]);
      g.beginPath(); g.moveTo(this.guide.a.x, this.guide.a.y); g.lineTo(this.guide.b.x, this.guide.b.y); g.stroke();
      g.setLineDash([]);
      if (this.guide.point) { g.lineWidth = 0.6; g.beginPath(); g.arc(this.guide.point.x, this.guide.point.y, 3, 0, 6.29); g.stroke(); }
    }
    this.overTex.needsUpdate = true;
    this.dirty = true;
  }

  /* --------------------------------------------------------------- Picking */
  ndc(e) {
    const r = this.canvas.getBoundingClientRect();
    return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  }
  /** Finds what is under the mouse: a handle, a piece of apparatus or a point on the paper. */
  pick(e) {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(this.ndc(e), this.camera);
    if (this.handle) {
      const h = ray.intersectObject(this.selRoot, true).find((i) => i.object.userData.handle);
      if (h) return { handle: true };
    }
    const hits = ray.intersectObjects(this.apparatusRoot.children, true);
    for (const h of hits) if (h.object.userData.objId) return { id: h.object.userData.objId };
    return null;
  }
  /** Bench point (mm) under the pointer on the horizontal plane at height y. */
  planePoint(e, y = BOARD_TOP) {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(this.ndc(e), this.camera);
    const p = new THREE.Vector3();
    if (!ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), p)) return null;
    return { x: p.x, y: p.z };
  }
  toWorld(screenPt) { return this.planePoint({ clientX: screenPt.x, clientY: screenPt.y }) || { x: 0, y: 0 }; }

  /* ---------------------------------------------------------------- Events */
  bindEvents() {
    const cv = this.canvas;
    // Registered before OrbitControls handles the same event, so it can take over the gesture.
    cv.addEventListener('pointerdown', (e) => this.onDown(e));
    window.addEventListener('pointermove', (e) => this.onMove(e));
    window.addEventListener('pointerup', (e) => this.onUp(e));
    window.addEventListener('pointercancel', (e) => this.onUp(e));
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    cv.addEventListener('pointermove', (e) => this.hover(e));
    // drag and drop from the storage cabinet
    const wrap = this.host;
    cv.addEventListener('dragover', (e) => {
      if (e.dataTransfer.types.includes('application/x-vpl-apparatus')) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; wrap.classList.add('drop-target'); }
    });
    cv.addEventListener('dragleave', () => wrap.classList.remove('drop-target'));
    cv.addEventListener('drop', (e) => {
      wrap.classList.remove('drop-target');
      const type = e.dataTransfer.getData('application/x-vpl-apparatus');
      if (!type) return;
      e.preventDefault();
      const p = this.planePoint(e);
      if (p) this.lab.addApparatus(type, p);
    });
  }
  /** Changes the mouse cursor to show what can be picked up. */
  hover(e) {
    if (this.action || e.pointerType === 'touch') return;
    if (this.lab.tool && this.lab.tool !== 'move') { this.canvas.style.cursor = 'crosshair'; return; }
    const hit = this.pick(e);
    this.canvas.style.cursor = hit ? (hit.handle ? 'alias' : 'grab') : '';
  }
  /** Pointer pressed in 3D: pick up apparatus, start drawing, or let the camera turn. */
  onDown(e) {
    this.pointers.set(e.pointerId, true);
    this.down = { x: e.clientX, y: e.clientY, button: e.button };
    if (this.pointers.size > 1) { // a second finger: let the camera take the gesture
      if (this.action?.kind === 'drag' || this.action?.kind === 'rotate') this.finishAction();
      if (this.action?.kind === 'draw') { this.lab.drawCancel?.(); this.action = null; }
      this.controls.enabled = true;
      return;
    }
    if (e.button > 0) return;
    const tool = this.lab.tool || 'move';
    if (tool !== 'move') {
      const p = this.planePoint(e);
      if (p && this.lab.drawStart?.(p)) {
        this.action = { kind: 'draw' };
        this.controls.enabled = false;
        e.preventDefault();
        return;
      }
    }
    const hit = this.pick(e);
    if (hit?.handle && this.lab.selected()) {
      const o = this.lab.selected();
      const p = this.planePoint(e, baseHeight(o));
      this.action = { kind: 'rotate', id: o.id, startRot: o.rot, startAngle: angleOf(sub(p, o)), moved: false };
    } else if (hit?.id) {
      const o = this.lab.find(hit.id);
      this.lab.select(hit.id, { fromFocus: true });
      const p = this.planePoint(e, baseHeight(o));
      this.action = { kind: 'drag', id: o.id, dx: p.x - o.x, dy: p.y - o.y, startX: e.clientX, startY: e.clientY, moved: false, y: baseHeight(o) };
    }
    if (this.action) {
      this.controls.enabled = false;
      this.canvas.style.cursor = 'grabbing';
      e.preventDefault();
    }
  }
  /** Pointer moving in 3D: drag or turn apparatus, or keep drawing. */
  onMove(e) {
    const a = this.action;
    if (!a) return;
    if (a.kind === 'draw') {
      const p = this.planePoint(e);
      if (p) this.lab.drawMove?.(p);
      return;
    }
    const o = this.lab.find(a.id);
    if (!o) return;
    if (a.kind === 'drag') {
      if (!a.moved && Math.abs(e.clientX - a.startX) + Math.abs(e.clientY - a.startY) < 3) return;
      if (!a.moved) { a.moved = true; this.setLifted(o.id, true); }
      const p = this.planePoint(e, a.y);
      if (p) this.lab.moveObject(o, { x: p.x - a.dx, y: p.y - a.dy }, { dragging: true });
    } else if (a.kind === 'rotate') {
      const p = this.planePoint(e, baseHeight(o));
      if (!p) return;
      a.moved = true;
      let rot = a.startRot + (angleOf(sub(p, o)) - a.startAngle);
      rot = e.shiftKey ? Math.round(rot / 15) * 15 : Math.round(rot);
      this.lab.rotateObject(o, rot, { dragging: true });
    }
  }
  /** Pointer released in 3D: finish what was happening. */
  onUp(e) {
    this.pointers.delete(e.pointerId);
    const a = this.action;
    if (a) {
      if (a.kind === 'draw') { const p = this.planePoint(e); this.lab.drawEnd?.(p); this.action = null; }
      else this.finishAction();
    } else if (this.down && e.target === this.canvas && this.down.button === 0
      && Math.abs(e.clientX - this.down.x) + Math.abs(e.clientY - this.down.y) < 4) {
      this.lab.select(null); // a click on empty bench clears the selection
    }
    this.down = null;
    if (this.pointers.size === 0) this.controls.enabled = true;
  }
  /** Finishes a drag, turn or line and tells the lab about it. */
  finishAction() {
    const a = this.action;
    this.action = null;
    this.canvas.style.cursor = '';
    if (!a) return;
    this.setLifted(a.id, false);
    if (a.moved) this.lab.endManipulation(a.id, a.kind);
  }

  /** A small still picture of one apparatus model, for the storage cabinet. */
  thumbnail(type, props) {
    const key = type;
    this.thumbs = this.thumbs || new Map();
    if (this.thumbs.has(key)) return this.thumbs.get(key);
    const model = buildModel({ type, x: 0, y: 0, rot: 0, props: { ...(props || {}) } }, null);
    if (!model) return null;
    if (!this.thumbRenderer) {
      this.thumbRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
      this.thumbRenderer.setSize(152, 128);
      this.thumbRenderer.toneMapping = THREE.ACESFilmicToneMapping;
    }
    const r = this.thumbRenderer;
    r.setClearColor(0x000000, 0);
    const s = new THREE.Scene();
    s.environment = this.scene.environment;
    s.environmentIntensity = 0.7;
    const l = new THREE.DirectionalLight('#ffffff', 2.2); l.position.set(-200, 400, 300); s.add(l);
    s.add(model);
    const box = new THREE.Box3().setFromObject(model);
    const c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()).length();
    const cam = new THREE.PerspectiveCamera(30, 152 / 128, 1, 5000);
    cam.position.copy(c).add(new THREE.Vector3(0.55, 0.75, 0.9).normalize().multiplyScalar(size * 1.55));
    cam.lookAt(c);
    r.render(s, cam);
    const url = r.domElement.toDataURL('image/png');
    this.thumbs.set(key, url);
    return url;
  }
}

/* ---------------------------------------------------------- Geometry helpers */
/** One flat quad (two triangles) along a→b at height y, width w (bench coordinates). */
function quad(out, a, b, y, w) {
  const d = sub(b, a), L = len(d);
  if (L < 1e-6) return;
  const n = { x: (-d.y / L) * (w / 2), y: (d.x / L) * (w / 2) };
  const p1 = add(a, n), p2 = sub(a, n), p3 = add(b, n), p4 = sub(b, n);
  out.push(p1.x, y, p1.y, p2.x, y, p2.y, p3.x, y, p3.y, p3.x, y, p3.y, p2.x, y, p2.y, p4.x, y, p4.y);
}
/** Adds the points for a dashed line from a to b (used for normals). */
function dashes(out, a, b, y, w, on, off) {
  const d = sub(b, a), L = len(d);
  if (L < 1e-6) return;
  const u = mul(d, 1 / L);
  for (let t = 0; t < L; t += on + off) quad(out, add(a, mul(u, t)), add(a, mul(u, Math.min(L, t + on))), y, w);
}
/** Adds the points for a small arrow head showing which way light travels. */
function arrow(out, mid, dir, y, s) {
  const n = { x: -dir.y, y: dir.x };
  const tip = add(mid, mul(dir, s * 1.3));
  const b1 = add(sub(mid, mul(dir, s)), mul(n, s)), b2 = sub(sub(mid, mul(dir, s)), mul(n, s));
  out.push(tip.x, y, tip.y, b1.x, y, b1.y, b2.x, y, b2.y);
}
/** Turns a list of points into 3D line geometry. */
function stripGeometry(pts) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  return g;
}
/** Split a segment into the parts over the drawing board and the parts over the table. */
function splitByBoard(a, b) {
  const W = BOARD.w / 2, H = BOARD.h / 2;
  const ts = [0, 1];
  const d = sub(b, a);
  for (const [comp, lim] of [['x', W], ['x', -W], ['y', H], ['y', -H]]) {
    if (Math.abs(d[comp]) > 1e-9) {
      const t = (lim - a[comp]) / d[comp];
      if (t > 0 && t < 1) ts.push(t);
    }
  }
  ts.sort((p, q) => p - q);
  const parts = [];
  for (let k = 0; k < ts.length - 1; k++) {
    if (ts[k + 1] - ts[k] < 1e-6) continue;
    const pa = add(a, mul(d, ts[k])), pb = add(a, mul(d, ts[k + 1]));
    parts.push({ a: pa, b: pb, inside: onBoard(add(pa, mul(sub(pb, pa), 0.5))) });
  }
  return parts;
}

/* ----------------------------------------------------- Canvas drawing helpers */
/** Pencil marks on the paper, in paper millimetres (origin at the paper centre). */
export function drawMarksOn(g, marks) {
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const m of marks) {
    g.strokeStyle = 'rgba(32,34,38,0.95)';
    g.fillStyle = 'rgba(55,58,62,0.9)';
    if (m.kind === 'line') {
      g.lineWidth = 0.6;
      g.setLineDash(m.dashed ? [3, 2] : []);
      g.beginPath(); g.moveTo(m.a.x, m.a.y); g.lineTo(m.b.x, m.b.y); g.stroke();
      g.setLineDash([]);
      if (m.label) {
        g.font = 'italic 400 8px Lexend, Arial, sans-serif';
        g.fillText(m.label, m.labelAt?.x ?? m.b.x, m.labelAt?.y ?? m.b.y);
      }
    } else if (m.kind === 'cross') {
      const s = m.small ? 1.4 : 2.4;
      g.lineWidth = 0.5;
      g.beginPath();
      g.moveTo(m.p.x - s, m.p.y - s); g.lineTo(m.p.x + s, m.p.y + s);
      g.moveTo(m.p.x + s, m.p.y - s); g.lineTo(m.p.x - s, m.p.y + s);
      g.stroke();
    } else if (m.kind === 'path' && m.pts?.length) {
      g.lineWidth = 0.6;
      g.beginPath();
      m.pts.forEach((p, k) => (k ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
      if (m.pts.length === 1) g.lineTo(m.pts[0].x + 0.1, m.pts[0].y);
      g.stroke();
    } else if (m.kind === 'text' && m.text) {
      g.font = '400 7px Lexend, Arial, sans-serif';
      g.fillText(m.text, m.p.x, m.p.y);
    }
  }
}

/** Draws the normal, angle arcs and angle labels at a measuring point onto the overlay. */
function drawMeasureOn(g, m) {
  const { point: O, normal: n, inDir, outDir, showValues, iText, rText, outLabel } = m;
  const outN = m.outNormal || n;
  const through = outN !== n;
  const a = add(O, mul(n, 70)), b = add(O, mul(n, through ? -70 : -12));
  g.strokeStyle = '#2f6f9f'; g.lineWidth = 0.5; g.setLineDash([1.2, 1.6]);
  g.beginPath(); g.moveTo(b.x, b.y); g.lineTo(a.x, a.y); g.stroke();
  g.setLineDash([]);
  if (!showValues) return;
  const back = mul(inDir, -1);
  // Draws an angle arc of radius r between two directions.
  const arc = (from, to, r, col) => {
    const a1 = Math.atan2(from.y, from.x), a2 = Math.atan2(to.y, to.x);
    const ccw = (from.x * to.y - from.y * to.x) < 0;
    g.strokeStyle = col; g.lineWidth = 0.9;
    g.beginPath(); g.arc(O.x, O.y, r, a1, a2, ccw); g.stroke();
  };
  arc(back, n, 22, '#b5541c');
  arc(outN, outDir, 30, '#167a5f');
  // Writes an angle label between two directions.
  const label = (dA, dB, r, text, col) => {
    const sum = add(dA, dB);
    const mid = len(sum) < 1e-6 ? dA : mul(sum, 1 / len(sum));
    const p = add(O, mul(mid, r));
    const w = text.length * 4.4 + 7;
    g.fillStyle = 'rgba(255,255,255,0.92)'; g.strokeStyle = col; g.lineWidth = 0.5;
    roundRect(g, p.x - w / 2, p.y - 6.2, w, 12.4, 3); g.fill(); g.stroke();
    g.fillStyle = col; g.font = '500 7.4px Lexend, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, p.x, p.y + 0.3);
  };
  label(back, n, 50, iText, '#9a4413');
  label(outN, outDir, 66, rText, '#0f6650');
  // Writes a point name (such as N) a little way from the point.
  const nameAt = (dir, dist, text) => {
    const p = add(O, mul(dir, dist));
    g.font = '400 6.6px Lexend, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 2; g.strokeStyle = 'rgba(248,246,240,0.95)'; g.strokeText(text, p.x, p.y);
    g.fillStyle = '#5b4a2c'; g.fillText(text, p.x, p.y);
  };
  nameAt(rotate(back, 9), 105, 'incident ray');
  nameAt(rotate(outDir, -9), 105, outLabel || 'reflected ray');
  g.fillStyle = '#2f6f9f'; g.beginPath(); g.arc(O.x, O.y, 1.1, 0, 6.29); g.fill();
  g.textAlign = 'start'; g.textBaseline = 'alphabetic';
}
/** Draws a rectangle with rounded corners on a 2D canvas. */
function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
  g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
  g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y);
  g.closePath();
}
