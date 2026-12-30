// AvioWeave Fields demo: image in, distinct-patch 3D ground out.
//
// 1. Draw a SYNTHETIC hand-drawn aerial-style patchwork (6 irregular,
//    differently-colored/textured regions) onto an offscreen canvas —
//    documented here, not hidden: this is a generated test fixture, not a
//    real aerial photo. See README's "Demo image" section for why.
// 2. Read it back with canvas getImageData() (browser-native, no decode
//    library needed) and run the REAL segmentation pipeline (segment.js,
//    mirrored verbatim from src/) live, in-browser.
// 3. Optionally overlay a synthetic parcel-polygon set and refine/snap
//    patches to it (parcels.js, also mirrored verbatim).
// 4. Render the resulting patches as a three.js ground plane, one
//    CLEARLY LABELED placeholder-color material per patch (never a real
//    crop texture — those arrive later from Lewis's PBR drop).

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { makeBuffer, setPixel } from './src/pixelbuffer.js';
import { segmentFieldImage, polygonArea } from './src/segment.js';
import { normalizeParcels, refineWithParcels } from './src/parcels.js';

const IMG_SIZE = 256;
const WORLD_SIZE = 400; // meters, arbitrary farm-scale ground plane

// --- 1. Build the synthetic aerial-style patchwork test image -------------

function seededRand(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

function buildSyntheticAerialImage() {
  const buf = makeBuffer(IMG_SIZE, IMG_SIZE, [0, 0, 0, 255]);
  // 6 placeholder "crop" colors, each with a distinct row-texture frequency
  // to simulate real crop-canopy row texture (not just flat color blocks).
  const fields = [
    { color: [70, 150, 60], rowFreq: 0.35, rowAmp: 14 },   // corn-ish green, visible rows
    { color: [212, 190, 70], rowFreq: 0.0, rowAmp: 10 },   // wheat-gold, fine grain noise
    { color: [120, 85, 45], rowFreq: 0.0, rowAmp: 18 },    // bare soil, coarse noise
    { color: [55, 110, 165], rowFreq: 0.5, rowAmp: 10 },   // placeholder "blue crop", rows
    { color: [175, 120, 190], rowFreq: 0.0, rowAmp: 8 },   // placeholder "purple crop"
    { color: [95, 190, 185], rowFreq: 0.6, rowAmp: 12 },   // placeholder "teal crop", rows
  ];
  const rand = seededRand(777);
  for (let y = 0; y < IMG_SIZE; y++) {
    for (let x = 0; x < IMG_SIZE; x++) {
      const u = x / IMG_SIZE, v = y / IMG_SIZE;
      // Irregular hand-drawn-style partition: curved boundaries, not a grid.
      const wobbleA = Math.sin(v * 6 + 1.3) * 0.06 + Math.sin(u * 3) * 0.03;
      const wobbleB = Math.cos(u * 5 - 0.4) * 0.06;
      let idx;
      if (v + wobbleA < 0.32) {
        idx = (u + wobbleB) < 0.55 ? 0 : 1;
      } else if (v + wobbleA < 0.68) {
        const uu = u + wobbleB;
        idx = uu < 0.3 ? 2 : (uu < 0.62 ? 3 : 4);
      } else {
        idx = 5;
      }
      const f = fields[idx];
      let [r, g, b] = f.color;
      if (f.rowFreq > 0) {
        const row = Math.sin((x * f.rowFreq) + (y * 0.05)) * f.rowAmp;
        r += row; g += row; b += row;
      }
      const n = (rand() - 0.5) * 2 * (f.rowAmp * 0.6);
      setPixel(buf, x, y, [r + n, g + n, b + n, 255]);
    }
  }
  return buf;
}

// --- 2. Synthetic parcel polygons (property-line refinement input path) --
// Pixel-space rectangles roughly matching the TOP-LEFT and TOP-RIGHT field
// footprints above, deliberately offset slightly from the imagery seam so
// the demo shows a real "snap" happening, not a trivial exact match.

function buildSyntheticParcels() {
  const s = IMG_SIZE;
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature', id: 'parcel-nw',
        properties: { acreage: 40 },
        geometry: { type: 'Polygon', coordinates: [[[2, 2], [s * 0.55, 2], [s * 0.55, s * 0.32], [2, s * 0.32], [2, 2]]] },
      },
      {
        type: 'Feature', id: 'parcel-ne',
        properties: { acreage: 35 },
        geometry: { type: 'Polygon', coordinates: [[[s * 0.55, 2], [s - 2, 2], [s - 2, s * 0.32], [s * 0.55, s * 0.32], [s * 0.55, 2]]] },
      },
    ],
  };
}

// --- run the real pipeline --------------------------------------------

const aerialBuf = buildSyntheticAerialImage();
const t0 = performance.now();
const patches = segmentFieldImage(aerialBuf, {
  k: 6, blurRadius: 2, minAreaFraction: 0.015, simplifyEpsilon: 1.8, sampleStride: 2,
});
const t1 = performance.now();

const parcels = normalizeParcels(buildSyntheticParcels());
const refined = refineWithParcels(patches, parcels, { snapThreshold: 0.35, resolution: 48 });
const t2 = performance.now();

// Draw the source image + patch outlines onto the on-page <canvas id="aerial">.
function drawAerialPreview() {
  const canvas = document.getElementById('aerial');
  canvas.width = IMG_SIZE; canvas.height = IMG_SIZE;
  const ctx = canvas.getContext('2d');
  const imgData = new ImageData(aerialBuf.data, aerialBuf.width, aerialBuf.height);
  ctx.putImageData(imgData, 0, 0);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
  for (const p of refined) {
    ctx.beginPath();
    p.polygon.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
    ctx.closePath();
    ctx.stroke();
  }
  ctx.strokeStyle = '#ff3860'; ctx.lineWidth = 1;
  for (const parcel of parcels) {
    ctx.beginPath();
    parcel.polygon.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
    ctx.closePath();
    ctx.stroke();
  }
}
drawAerialPreview();

// --- stats panel ---------------------------------------------------------

function fillStats() {
  const el = document.getElementById('stats');
  const lines = [];
  lines.push(`segmentation: ${(t1 - t0).toFixed(1)}ms, parcel refine: ${(t2 - t1).toFixed(1)}ms`);
  lines.push(`${patches.length} patches recovered from a ${IMG_SIZE}x${IMG_SIZE}px synthetic image, k=6 clusters`);
  lines.push('');
  lines.push('id  color(RGB placeholder)   area%   polygon pts  snapped-to-parcel');
  for (const p of refined) {
    const areaPct = (p.areaFraction * 100).toFixed(1);
    lines.push(
      `${String(p.id).padStart(2)}  rgb(${p.color.join(',')})`.padEnd(32) +
      `${areaPct}%`.padEnd(8) + `${p.polygon.length}`.padEnd(13) +
      (p.snapped ? `yes -> ${p.matchedParcelId} (iou ${p.iou.toFixed(2)})` : 'no'),
    );
  }
  el.textContent = lines.join('\n');
}
fillStats();

// --- 3. Render the patchwork as a three.js ground, one placeholder-color
//        material per patch (real crop textures land later from Lewis's
//        PBR drop; these are deliberately flat swatches, no fake realism).

const canvas3d = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas: canvas3d, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.NoToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb);

const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 5000);
// Near-overhead "flight over the farm" angle so the patchwork itself reads clearly.
camera.position.set(WORLD_SIZE * 0.35, WORLD_SIZE * 1.1, WORLD_SIZE * 0.55);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0, 0);
controls.update();

scene.add(new THREE.AmbientLight(0xffffff, 0.9));
scene.add(new THREE.HemisphereLight(0xffffff, 0x445533, 0.9));
const sun = new THREE.DirectionalLight(0xffffff, 1.8);
sun.position.set(0.4, 1.0, 0.3);
scene.add(sun);

const group = new THREE.Group();
scene.add(group);

function pixelToWorld(pt) {
  // image (0,0)-(IMG_SIZE,IMG_SIZE) -> ground plane (-W/2,-W/2)-(W/2,W/2)
  const x = (pt.x / IMG_SIZE - 0.5) * WORLD_SIZE;
  const z = (pt.y / IMG_SIZE - 0.5) * WORLD_SIZE;
  return [x, z];
}

for (const patch of refined) {
  if (patch.polygon.length < 3) continue;
  const shape = new THREE.Shape();
  patch.polygon.forEach((pt, i) => {
    const [x, z] = pixelToWorld(pt);
    if (i === 0) shape.moveTo(x, z); else shape.lineTo(x, z);
  });
  const geometry = new THREE.ShapeGeometry(shape);
  geometry.rotateX(-Math.PI / 2); // Shape is built in XY, lay it flat in XZ
  // ShapeGeometry's "y" axis (our former shape-space Y) must map to world Z;
  // rotateX(-90deg) sends shape-Y -> world -Z, so flip Z back to match intent.
  geometry.scale(1, 1, -1);
  const [r, g, b] = patch.color;
  const material = new THREE.MeshStandardMaterial({
    color: new THREE.Color(r / 255, g / 255, b / 255),
    roughness: 0.95,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.y = patch.snapped ? 0.08 : 0; // tiny lift so snapped patches are visibly distinguishable in wireframe mode
  group.add(mesh);

  // thin boundary line so adjacent same-ish-color patches still read as separate
  const pts3 = patch.polygon.map((pt) => { const [x, z] = pixelToWorld(pt); return new THREE.Vector3(x, 0.15, z); });
  pts3.push(pts3[0]);
  const lineGeo = new THREE.BufferGeometry().setFromPoints(pts3);
  const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0x111111 }));
  group.add(line);
}

function resize() {
  const w = canvas3d.clientWidth, h = canvas3d.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

function animate() {
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
}
animate();

window.__fieldsDebug = { patches, refined, parcels, polygonArea };
