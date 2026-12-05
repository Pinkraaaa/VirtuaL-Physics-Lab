/**
 * 3D models of the Waves and Optics apparatus, built to the same sizes (in mm) as the
 * definitions in optics.js so the ray model and the 3D view always agree.
 *
 * Local frame of every model: x = the apparatus' own x axis (same as optics.js),
 * z = the apparatus' own y axis (towards the student), y = up. The bench turns this frame
 * with rotation.y = -rot, which matches the clockwise rotation of the top view.
 *
 * Materials are physically based (metal, plastic, glass, wood) and lit by an environment
 * map, so the apparatus looks like the real thing rather than a drawing.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/RoundedBoxGeometry.js';
import { PRISM_CORNERS } from './optics.js';

/* ------------------------------------------------------------------ Helpers */
const cache = new Map();
/** Makes a texture or material only once and reuses it afterwards (saves memory). */
function once(key, make) {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key);
}
/** Creates a blank drawing canvas of the given size, used to paint textures. */
function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}
/** Turns a painted canvas into a Three.js texture, with colour space and tiling options. */
function tex(c, { srgb = true, repeat = null } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  t.anisotropy = 8;
  return t;
}
/** Deterministic pseudo-random numbers so textures look the same on every visit. */
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
/** Wraps a shape and a material into a 3D mesh that can cast and receive shadows. */
function mesh(geo, mat, { cast = true, receive = true } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast; m.receiveShadow = receive;
  return m;
}
/** A flat shape (given in local x / local y, as in optics.js) extruded upwards by depth. */
function flatExtrude(shape, depth, bevel = 0) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 48,
  });
  // Shape y is the apparatus' local y, which must point along +z; extrusion must point up.
  g.rotateX(Math.PI / 2);   // (x, y, z) -> (x, -z, y): depth now goes down, local y -> z
  g.translate(0, depth, 0); // sit on y = 0
  return g;
}

/* ----------------------------------------------------------------- Textures */
/** Wood grain (lab bench, drawing board, ruler). */
export function woodTexture(seed, { base = '#a8794b', dark = '#7a5230', light = '#c79a69', w = 1024, h = 1024, rings = 46 } = {}) {
  return once(`wood-${seed}-${base}`, () => {
    const c = canvas(w, h);
    const g = c.getContext('2d');
    const r = rng(seed);
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    // long grain lines with gentle waves
    for (let i = 0; i < rings * 6; i++) {
      const y0 = r() * h;
      const amp = 4 + r() * 14, freq = 0.002 + r() * 0.006, ph = r() * 6.28;
      g.strokeStyle = r() > 0.5 ? dark : light;
      g.globalAlpha = 0.05 + r() * 0.16;
      g.lineWidth = 0.6 + r() * 2.6;
      g.beginPath();
      for (let x = 0; x <= w; x += 8) {
        const y = y0 + Math.sin(x * freq + ph) * amp + Math.sin(x * freq * 3.1 + ph) * amp * 0.25;
        if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
    }
    // pores
    g.globalAlpha = 0.12;
    g.fillStyle = dark;
    for (let i = 0; i < 9000; i++) g.fillRect(r() * w, r() * h, 1 + r() * 3, 1);
    g.globalAlpha = 1;
    return c;
  });
}
/** Off-white drawing paper with a faint fibre texture. */
function paperBase(g, w, h) {
  g.fillStyle = '#f7f6f1';
  g.fillRect(0, 0, w, h);
  const r = rng(7);
  g.globalAlpha = 0.05;
  for (let i = 0; i < 14000; i++) {
    g.fillStyle = r() > 0.5 ? '#8a8576' : '#ffffff';
    g.fillRect(r() * w, r() * h, 1 + r() * 2, 1);
  }
  g.globalAlpha = 1;
}
export { paperBase };

/** Hammer-finish paint, used on the ray box body. */
function hammerTexture() {
  return once('hammer', () => {
    const c = canvas(256, 256);
    const g = c.getContext('2d');
    const r = rng(3);
    g.fillStyle = '#808080'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1600; i++) {
      const v = Math.floor(100 + r() * 60);
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.beginPath(); g.arc(r() * 256, r() * 256, 1 + r() * 4, 0, 6.29); g.fill();
    }
    return tex(c, { srgb: false, repeat: [2, 2] });
  });
}
/** Fine brushed-metal lines (laser body, slit plate). */
function brushedTexture() {
  return once('brushed', () => {
    const c = canvas(512, 64);
    const g = c.getContext('2d');
    const r = rng(11);
    g.fillStyle = '#8a8a8a'; g.fillRect(0, 0, 512, 64);
    for (let i = 0; i < 700; i++) {
      const v = Math.floor(110 + r() * 50);
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(0, r() * 64, 512, 0.6);
    }
    return tex(c, { srgb: false });
  });
}

/* ---------------------------------------------------------------- Materials */
const M = {
  paint: () => once('m-paint', () => new THREE.MeshStandardMaterial({ color: '#2b3036', metalness: 0.35, roughness: 0.55, roughnessMap: hammerTexture(), bumpMap: hammerTexture(), bumpScale: 0.15 })),
  vent: () => once('m-vent', () => new THREE.MeshStandardMaterial({ color: '#0b0c0d', roughness: 0.9 })),
  alu: () => once('m-alu', () => new THREE.MeshStandardMaterial({ color: '#c9ccd0', metalness: 1, roughness: 0.32, roughnessMap: brushedTexture() })),
  chrome: () => once('m-chrome', () => new THREE.MeshStandardMaterial({ color: '#e6e8ea', metalness: 1, roughness: 0.12 })),
  rubber: () => once('m-rubber', () => new THREE.MeshStandardMaterial({ color: '#141516', roughness: 0.85 })),
  blackPlastic: () => once('m-bplastic', () => new THREE.MeshStandardMaterial({ color: '#1c1e21', roughness: 0.45, metalness: 0.05 })),
  redPlastic: () => once('m-rplastic', () => new THREE.MeshStandardMaterial({ color: '#b3201b', roughness: 0.35 })),
  mirrorSilver: () => once('m-silver', () => new THREE.MeshStandardMaterial({ color: '#f4f6f8', metalness: 1, roughness: 0.03 })),
  mirrorBack: () => once('m-mback', () => new THREE.MeshStandardMaterial({ color: '#56595c', roughness: 0.75 })),
  glassEdge: () => once('m-gedge', () => new THREE.MeshPhysicalMaterial({ color: '#cfeee2', roughness: 0.05, transparent: true, opacity: 0.28, clearcoat: 1 })),
};
/** Clear glass or perspex material for the 3D block and prism. */
function glassBlockMaterial(kind) {
  return once(`m-block-${kind}`, () => new THREE.MeshPhysicalMaterial({
    color: kind === 'perspex' ? '#eef5fb' : '#e3f4ee',
    roughness: 0.04, metalness: 0, transmission: 1, thickness: 18, ior: kind === 'perspex' ? 1.49 : 1.5,
    attenuationColor: kind === 'perspex' ? '#dfeaf5' : '#9fd8c4', attenuationDistance: kind === 'perspex' ? 900 : 260,
    specularIntensity: 1, clearcoat: 0.3, transparent: true, opacity: 1,
  }));
}

/* ------------------------------------------------------------------ Ray box */
function rayBox(obj) {
  const g = new THREE.Group();
  const on = !!obj.props.on;
  const H = 46;
  // body: pressed steel, hammer-finish paint
  const body = mesh(new RoundedBoxGeometry(58, H, 34, 4, 3), M.paint());
  body.position.set(-1, H / 2 + 3, 0);
  g.add(body);
  // rubber feet
  for (const [x, z] of [[-24, -12], [22, -12], [-24, 12], [22, 12]]) {
    const f = mesh(new THREE.CylinderGeometry(3, 3.4, 3, 20), M.rubber());
    f.position.set(x, 1.5, z); g.add(f);
  }
  // cooling louvres on the lid
  for (let k = -2; k <= 2; k++) {
    const v = mesh(new RoundedBoxGeometry(30, 1.4, 2.2, 2, 0.6), M.vent(), { cast: false });
    v.position.set(-6, H + 3, k * 5.2); g.add(v);
  }
  // slit plate holder (aluminium frame) and the slit plate with one narrow slit
  const frame = mesh(new THREE.BoxGeometry(3, H - 6, 32), M.alu());
  frame.position.set(29.6, (H - 6) / 2 + 4, 0); g.add(frame);
  const slitW = 1.2, plateH = H - 12;
  for (const s of [-1, 1]) {
    const half = mesh(new THREE.BoxGeometry(1.2, plateH, (28 - slitW) / 2), M.chrome());
    half.position.set(31.6, plateH / 2 + 6, s * (slitW / 2 + (28 - slitW) / 4)); g.add(half);
  }
  // lamp light seen through the slit
  const glowMat = new THREE.MeshBasicMaterial({ color: on ? '#fff1c2' : '#2a2c2e', toneMapped: !on });
  const glow = mesh(new THREE.BoxGeometry(0.6, plateH - 2, slitW), glowMat, { cast: false, receive: false });
  glow.position.set(31.4, plateH / 2 + 6, 0); g.add(glow);
  // rocker switch and pilot lamp on the lid
  const sw = mesh(new RoundedBoxGeometry(9, 4, 6, 2, 1.2), M.blackPlastic());
  sw.position.set(-22, H + 4, -9); sw.rotation.z = on ? 0.18 : -0.18; g.add(sw);
  const led = mesh(new THREE.SphereGeometry(1.6, 16, 12), new THREE.MeshStandardMaterial({ color: on ? '#3cff7a' : '#2c3a30', emissive: on ? '#22ff66' : '#000000', emissiveIntensity: on ? 2 : 0, roughness: 0.3 }), { cast: false });
  led.position.set(22, H + 3.2, -11); g.add(led);
  // label plate on the side
  const label = labelPlate('RAY BOX', '12 V  24 W');
  label.position.set(-4, H / 2 + 6, 17.05); g.add(label);
  // mains cable leaving from the back
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-30, 12, 9), new THREE.Vector3(-40, 8, 11), new THREE.Vector3(-50, 2.2, 18), new THREE.Vector3(-70, 2.2, 30), new THREE.Vector3(-95, 2.2, 34),
  ]);
  const cable = mesh(new THREE.TubeGeometry(curve, 40, 2, 10, false), M.rubber());
  g.add(cable);
  const grommet = mesh(new THREE.CylinderGeometry(3.2, 3.2, 3, 16), M.rubber());
  grommet.rotation.z = Math.PI / 2; grommet.position.set(-30.5, 12, 9); g.add(grommet);
  return g;
}
/** Small printed name plate (e.g. "Ray box") shown next to apparatus in 3D. */
function labelPlate(title, sub) {
  const t = once(`label-${title}-${sub}`, () => {
    const c = canvas(256, 96);
    const x = c.getContext('2d');
    x.fillStyle = '#d7d9d6'; x.fillRect(0, 0, 256, 96);
    x.strokeStyle = '#666'; x.lineWidth = 3; x.strokeRect(2, 2, 252, 92);
    x.fillStyle = '#1d1f22'; x.font = '700 34px Lexend, Arial, sans-serif'; x.textAlign = 'center';
    x.fillText(title, 128, 44);
    x.font = '500 22px Lexend, Arial, sans-serif'; x.fillText(sub, 128, 78);
    return tex(c);
  });
  const mat = once(`m-label-${title}-${sub}`, () => new THREE.MeshStandardMaterial({ map: t, roughness: 0.5, metalness: 0.3 }));
  return new THREE.Mesh(new THREE.PlaneGeometry(26, 9.75), mat);
}

/* ------------------------------------------------------------ Laser pointer */
function laser(obj) {
  const g = new THREE.Group();
  const on = !!obj.props.on;
  const R = 6;
  // brushed aluminium barrel lying along x
  const barrel = mesh(new THREE.CylinderGeometry(R, R, 76, 40), M.alu());
  barrel.rotation.z = Math.PI / 2; barrel.position.set(-8, R, 0); g.add(barrel);
  const tail = mesh(new THREE.SphereGeometry(R, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), M.alu());
  tail.rotation.z = Math.PI / 2; tail.position.set(-46, R, 0); tail.scale.y = 0.25; g.add(tail);
  // black knurled head
  const head = mesh(new THREE.CylinderGeometry(R + 0.3, R, 16, 40), M.blackPlastic());
  head.rotation.z = Math.PI / 2; head.position.set(38, R, 0); g.add(head);
  for (let k = 0; k < 4; k++) {
    const ring = mesh(new THREE.TorusGeometry(R + 0.3, 0.35, 8, 40), M.blackPlastic());
    ring.rotation.y = Math.PI / 2; ring.position.set(32 + k * 3.6, R, 0); g.add(ring);
  }
  // aperture with the diode glow
  const ap = mesh(new THREE.CircleGeometry(1.6, 24), new THREE.MeshBasicMaterial({ color: on ? '#ff5040' : '#3a1512', toneMapped: !on }), { cast: false });
  ap.rotation.y = Math.PI / 2; ap.position.set(46.05, R, 0); g.add(ap);
  // push button and pocket clip
  const btn = mesh(new THREE.CylinderGeometry(2.6, 2.8, 2.4, 24), M.redPlastic());
  btn.position.set(-5, R * 2 + 0.6 - (on ? 0.6 : 0), 0); g.add(btn);
  const clip = mesh(new RoundedBoxGeometry(30, 0.9, 3.2, 2, 0.4), M.chrome());
  clip.position.set(-26, R * 2 + 0.8, 0); g.add(clip);
  return g;
}

/* ------------------------------------------------------------- Plane mirror */
function mirror() {
  const g = new THREE.Group();
  const L = 100, H = 32;
  // glass strip in front of the silvering; the silvered surface is on the mirror line (z = 0)
  const glass = mesh(new THREE.BoxGeometry(L, H, 3.2), M.glassEdge(), { cast: true });
  glass.position.set(0, H / 2, -1.6); g.add(glass);
  const silver = mesh(new THREE.PlaneGeometry(L - 0.4, H - 0.4), M.mirrorSilver(), { cast: false });
  silver.position.set(0, H / 2, -0.02); silver.rotation.y = Math.PI; // faces the front (-z)
  g.add(silver);
  const back = mesh(new THREE.BoxGeometry(L, H, 1.6), M.mirrorBack());
  back.position.set(0, H / 2, 0.8); g.add(back);
  // two black plastic stand clips at the ends, with feet behind the mirror
  for (const s of [-1, 1]) {
    const clip = mesh(new RoundedBoxGeometry(6, 12, 7, 2, 1), M.blackPlastic());
    clip.position.set(s * 33, 6, -1); g.add(clip);
    const foot = mesh(new RoundedBoxGeometry(8, 4, 13, 2, 1.2), M.blackPlastic());
    foot.position.set(s * 33, 2, 5.5); g.add(foot);
  }
  return g;
}

/* ------------------------------------------------------ Rectangular glass block */
function glassBlock(obj) {
  const g = new THREE.Group();
  const kind = obj.props.material === 'perspex' ? 'perspex' : 'glass';
  const block = mesh(new RoundedBoxGeometry(100, 18, 60, 3, 0.8), glassBlockMaterial(kind), { cast: true, receive: false });
  block.position.y = 9;
  g.add(block);
  return g;
}

/* ---------------------------------------------------------- Triangular prism */
function glassPrism(obj) {
  const g = new THREE.Group();
  const kind = obj.props.material === 'perspex' ? 'perspex' : 'glass';
  const shape = new THREE.Shape();
  PRISM_CORNERS.forEach((p, k) => (k ? shape.lineTo(p.x, -p.y) : shape.moveTo(p.x, -p.y)));
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 18, bevelEnabled: true, bevelThickness: 0.6, bevelSize: 0.6, bevelSegments: 2 });
  geo.rotateX(-Math.PI / 2);
  const m = mesh(geo, glassBlockMaterial(kind), { cast: true, receive: false });
  m.position.y = 0.6;
  g.add(m);
  return g;
}

/* ---------------------------------------------------------------- Protractor */
const PR = 75;
/** Paints the protractor's degree scale onto a canvas texture for the 3D protractor. */
function protractorScale() {
  return once('protractor-scale', () => {
    const S = 10; // px per mm
    const X0 = -80, Y0 = -80, W = 160, Hh = 86;
    const c = canvas(W * S, Hh * S);
    const g = c.getContext('2d');
    g.setTransform(S, 0, 0, S, -X0 * S, -Y0 * S);
    g.strokeStyle = '#10263a'; g.fillStyle = '#10263a';
    for (let d = 0; d <= 180; d++) {
      const a = (180 + d) * Math.PI / 180;
      const long = d % 10 === 0 ? 7 : d % 5 === 0 ? 5 : 3;
      g.lineWidth = d % 10 === 0 ? 0.32 : 0.22;
      g.beginPath();
      g.moveTo(Math.cos(a) * PR, Math.sin(a) * PR);
      g.lineTo(Math.cos(a) * (PR - long), Math.sin(a) * (PR - long));
      g.stroke();
    }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let d = 0; d <= 180; d += 10) {
      const a = (180 + d) * Math.PI / 180;
      // Writes one number at radius r around the scale.
      const put = (r, text, size, weight) => {
        g.save();
        g.translate(Math.cos(a) * r, Math.sin(a) * r);
        g.rotate((d - 90) * Math.PI / 180);
        g.font = `${weight} ${size}px Lexend, Arial, sans-serif`;
        g.fillText(text, 0, 0);
        g.restore();
      };
      put(PR - 12, String(d), 4.2, 500);
      if (d !== 90) put(PR - 20, String(180 - d), 3.2, 400);
    }
    g.lineWidth = 0.35;
    g.beginPath(); g.moveTo(-PR, 0); g.lineTo(PR, 0); g.stroke();
    g.setLineDash([1.5, 1.5]); g.lineWidth = 0.25;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -PR + 8); g.stroke();
    g.setLineDash([]);
    g.strokeStyle = '#c0392b'; g.lineWidth = 0.35;
    g.beginPath(); g.arc(0, 0, 1.4, 0, 6.29); g.stroke();
    g.beginPath(); g.moveTo(-3, 0); g.lineTo(3, 0); g.moveTo(0, -3); g.lineTo(0, 3); g.stroke();
    g.fillStyle = '#10263a'; g.font = '500 3px Lexend, Arial, sans-serif';
    g.fillText('180° PROTRACTOR', 0, -26);
    const t = tex(c);
    return { tex: t, X0, Y0, W, H: Hh };
  });
}
/** Builds the 3D clear plastic protractor. */
function protractor() {
  const g = new THREE.Group();
  const T = 2;
  // outline in local (x, y): straight edge at y = 3, arc over the top (negative y)
  const body = mesh(flatExtrude(shapeFromLocal((s) => {
    s.moveTo(-(PR + 3), 3);
    s.lineTo(PR + 3, 3);
    for (let k = 0; k <= 96; k++) {
      const a = (k / 96) * Math.PI;
      s.lineTo(Math.cos(a) * (PR + 3), 3 - Math.sin(a) * (PR + 3));
    }
  }), T, 0.3), once('m-acrylic', () => new THREE.MeshPhysicalMaterial({
    color: '#f2fbff', roughness: 0.05, transmission: 0.92, thickness: 2, ior: 1.49, transparent: true, opacity: 0.6, clearcoat: 0.6,
  })), { cast: true, receive: false });
  g.add(body);
  const sc = protractorScale();
  const top = new THREE.Mesh(new THREE.PlaneGeometry(sc.W, sc.H), once('m-pscale', () => new THREE.MeshBasicMaterial({ map: sc.tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })));
  top.rotation.x = -Math.PI / 2;
  top.position.set(sc.X0 + sc.W / 2, T + 0.35, sc.Y0 + sc.H / 2);
  g.add(top);
  return g;
}
/** Build a THREE.Shape whose coordinates are the apparatus' local (x, y). */
function shapeFromLocal(draw) {
  const s = new THREE.Shape();
  draw(s);
  return s;
}

/* ------------------------------------------------------------------- Ruler */
function rulerScale() {
  return once('ruler-scale', () => {
    const S = 8;
    const W = 312, H = 30;
    const wood = woodTexture(21, { base: '#d9b98a', dark: '#b48b58', light: '#ecd4ad', w: 1024, h: 128, rings: 10 });
    const c = canvas(W * S, H * S);
    const g = c.getContext('2d');
    g.drawImage(wood, 0, 0, c.width, c.height);
    g.setTransform(S, 0, 0, S, 156 * S, 15 * S);
    g.strokeStyle = '#1b1408'; g.fillStyle = '#1b1408';
    for (let mm = 0; mm <= 300; mm++) {
      const x = -150 + mm;
      const h = mm % 10 === 0 ? 6 : mm % 5 === 0 ? 4.2 : 2.6;
      g.lineWidth = mm % 10 === 0 ? 0.25 : 0.18;
      g.beginPath(); g.moveTo(x, -15); g.lineTo(x, -15 + h); g.stroke();
    }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '500 3.6px Lexend, Arial, sans-serif';
    for (let cm = 0; cm <= 30; cm++) g.fillText(String(cm), -150 + cm * 10, -5);
    g.font = '500 3.2px Lexend, Arial, sans-serif';
    g.fillText('cm', 0, 7);
    g.font = '400 2.6px Lexend, Arial, sans-serif';
    g.fillText('30 cm  ·  SCHOOL RULER', 90, 7);
    return tex(c);
  });
}
/** Builds the 3D 30 cm ruler. */
function ruler() {
  const g = new THREE.Group();
  const top = rulerScale();
  const side = woodTexture(22, { base: '#c9a676', dark: '#a37c4b', light: '#e0c497', w: 512, h: 64, rings: 6 });
  const sideTex = once('ruler-side', () => tex(side));
  const sideMat = once('m-rside', () => new THREE.MeshStandardMaterial({ map: sideTex, roughness: 0.6 }));
  const topMat = once('m-rtop', () => new THREE.MeshStandardMaterial({ map: top, roughness: 0.55 }));
  // box faces: +x, -x, +y (top), -y, +z, -z
  const box = mesh(new THREE.BoxGeometry(312, 3, 30), [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]);
  box.position.y = 1.5;
  g.add(box);
  return g;
}

/* ------------------------------------------------------------- Optical pin */
function pin(obj, lab) {
  const g = new THREE.Group();
  const shaft = mesh(new THREE.CylinderGeometry(0.35, 0.35, 34, 10), M.chrome());
  shaft.position.y = 34 / 2 - 6; // the point is pushed into the board
  g.add(shaft);
  const head = mesh(new THREE.SphereGeometry(2.4, 24, 16), once('m-pinhead', () => new THREE.MeshStandardMaterial({ color: '#c8231b', roughness: 0.25 })));
  head.position.y = 28.5;
  g.add(head);
  // a large invisible cylinder makes the thin pin easy to pick up
  const hit = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 34, 8), once('m-hit', () => new THREE.MeshBasicMaterial({ visible: false })));
  hit.position.y = 15; hit.userData.hitOnly = true;
  g.add(hit);
  if (lab?.pinOnRay(obj)) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(5, 6, 40), once('m-pinring', () => new THREE.MeshBasicMaterial({ color: '#1c5fb8', transparent: true, opacity: 0.85, depthWrite: false })));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.4;
    g.add(ring);
  }
  return g;
}

/* ------------------------------------------------------------------ Export */
const BUILDERS = { raybox: rayBox, laser, mirror, block: glassBlock, prism: glassPrism, protractor, ruler, pin };

/** Returns a THREE.Group for the apparatus, or null when there is no 3D model for the type. */
export function buildModel(obj, lab) {
  const make = BUILDERS[obj.type];
  return make ? make(obj, lab) : null;
}
/** Text that changes when the model must be rebuilt (switch state, material, ring on a pin). */
export function modelSignature(obj, lab) {
  return JSON.stringify([obj.type, obj.props || {}, obj.type === 'pin' ? !!lab?.pinOnRay(obj) : 0]);
}
/** True when this kind of apparatus has a 3D model. */
export const HAS_3D = (type) => type in BUILDERS;
