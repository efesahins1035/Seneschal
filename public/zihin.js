// Zihin kuresi: Seneschal'in ic dunyasi, tilsim renginde isik kuresi olarak.
// Katmanlar merkezden disa: temel anilar, anilar, konusmalar, gundem, olaylar, ic ses. Yeni olan parlak, eski soluk.
// Cizgiler suslu degil, gercek bag: hangi olay hangi aniyi dogurdu, ayni konudaki anilar, konusmada yazilanlar.
// Suruklenince doner, tekerlekle yaklasir; uzerine gelince metin, tiklayinca ayrinti.
import * as THREE from '/vendor/three.module.js';

const LAYERS = { temel: 1.9, ani: 3.0, konusma: 3.55, gundem: 3.95, olay: 4.7, icses: 5.15 };
export const TURLER = { temel: 'Temel anılar', ani: 'Anılar', konusma: 'Konuşmalar', gundem: 'Gündem', olay: 'Olaylar', icses: 'İç ses' };
const DAY = 86400e3;

const hash = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0) / 4294967296; };
const mixHex = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t);

// Katmandaki n noktayi kureye esit yay (Fibonacci); kimlikten kucuk sapma: her acilista ayni yer
function place(list, r) {
  const g = Math.PI * (3 - Math.sqrt(5));
  list.forEach((n, i) => {
    const y = 1 - (2 * (i + 0.5)) / list.length;
    const rad = Math.sqrt(1 - y * y);
    const th = g * i + hash(n.id) * 0.6;
    const rr = r * (0.94 + hash(`${n.id}r`) * 0.12);
    n.pos = new THREE.Vector3(Math.cos(th) * rad * rr, y * rr, Math.sin(th) * rad * rr);
  });
}

const POINT_VS = `
attribute float size; attribute float alpha; attribute vec3 color;
varying float vAlpha; varying vec3 vColor;
uniform float uScale;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = size * uScale / -mv.z;
  vAlpha = alpha; vColor = color;
  gl_Position = projectionMatrix * mv;
}`;
const POINT_FS = `
varying float vAlpha; varying vec3 vColor;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  if (d > 1.0) discard;
  float core = smoothstep(0.35, 0.0, d);
  float glow = exp(-d * d * 4.0) * 0.75;
  gl_FragColor = vec4(vColor * (glow + core * 0.9) + core * 0.35, (glow + core) * vAlpha);
}`;

const RING_FS = `
varying float vAlpha; varying vec3 vColor;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float ring = smoothstep(0.08, 0.0, abs(d - 0.78));
  if (ring < 0.01) discard;
  gl_FragColor = vec4(vColor, ring * vAlpha);
}`;
function ringMaterial(scale) {
  return new THREE.ShaderMaterial({ vertexShader: POINT_VS, fragmentShader: RING_FS, uniforms: { uScale: { value: scale } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
}

function pointsMaterial(scale) {
  return new THREE.ShaderMaterial({
    vertexShader: POINT_VS, fragmentShader: POINT_FS, uniforms: { uScale: { value: scale } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
}

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.18, 'rgba(255,255,255,.75)');
  grd.addColorStop(0.45, 'rgba(255,255,255,.18)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

export function mount(el, { color = '#f0a35e', onOpen = () => {}, onHover = () => {} } = {}) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  el.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 100);
  let dist = 12.5;
  const globe = new THREE.Group();
  scene.add(globe);
  let tint = new THREE.Color(color);

  // ---- susleme degil, atmosfer: halkalar boyunca toz, egik devre halkalari, merkezde tilsim ----
  const deco = new THREE.Group();
  globe.add(deco);
  const decoMats = [];
  function buildDeco() {
    deco.clear();
    decoMats.length = 0;
    // Toz: enlem bantlarinda yogunlasan zerreler (Ultron'daki gibi katman katman)
    const N = 4500;
    const SHELLS = [1.35, 1.8, 2.25, 2.95, 3.45, 4.25, 4.85, 5.3];
    const pos = new Float32Array(N * 3);
    const col = new Float32Array(N * 3);
    const size = new Float32Array(N);
    const alpha = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const band = Math.floor(Math.random() * 9);
      const lat = (band - 4) * 0.33 + (Math.random() - 0.5) * 0.12;
      const lon = Math.random() * Math.PI * 2;
      const r = SHELLS[Math.floor(Math.random() * SHELLS.length)] + (Math.random() - 0.5) * 0.08; // kabuklara toplanir: kure okunur
      pos.set([Math.cos(lat) * Math.cos(lon) * r, Math.sin(lat) * r, Math.cos(lat) * Math.sin(lon) * r], i * 3);
      const c = mixHex(tint, '#ffffff', Math.random() * 0.35);
      col.set([c.r, c.g, c.b], i * 3);
      size[i] = 2 + Math.random() * 5;
      alpha[i] = 0.03 + Math.random() * 0.12;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('size', new THREE.BufferAttribute(size, 1));
    g.setAttribute('alpha', new THREE.BufferAttribute(alpha, 1));
    const m = pointsMaterial(28);
    decoMats.push(m);
    deco.add(new THREE.Points(g, m));
    // Devre halkalari: egik, kesik kesik (veri yolu gibi), her biri kendi hiziyla doner
    for (let i = 0; i < 7; i++) {
      const r = 1.5 + (i % 9) * 0.45 + Math.random() * 0.15;
      const pts = [];
      let a = Math.random() * 6;
      while (a < Math.PI * 2 + 6) {
        const len = 0.15 + Math.random() * 0.9;
        const step = 0.03;
        for (let t = a; t < a + len; t += step) pts.push(Math.cos(t) * r, 0, Math.sin(t) * r, Math.cos(t + step) * r, 0, Math.sin(t + step) * r);
        a += len + 0.05 + Math.random() * 0.4;
      }
      const lg = new THREE.BufferGeometry();
      lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      const lm = new THREE.LineBasicMaterial({ color: mixHex(tint, '#ffe0a0', 0.2), transparent: true, opacity: 0.1 + Math.random() * 0.14, blending: THREE.AdditiveBlending, depthWrite: false });
      const ring = new THREE.LineSegments(lg, lm);
      ring.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      ring.userData.spin = (Math.random() - 0.5) * 0.25;
      deco.add(ring);
    }
    // Dis kabukta yarim yaylar (meridyen parcalari): kurenin siniri belli olur
    for (let i = 0; i < 9; i++) {
      const r = 5.0 + Math.random() * 0.4;
      const len = 0.6 + Math.random() * 1.6;
      const a0 = Math.random() * Math.PI * 2;
      const pts = [];
      for (let t = a0; t < a0 + len; t += 0.03) pts.push(Math.cos(t) * r, Math.sin(t) * r, 0, Math.cos(t + 0.03) * r, Math.sin(t + 0.03) * r, 0);
      const lg = new THREE.BufferGeometry();
      lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      const arc = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: mixHex(tint, '#ffe0a0', 0.25), transparent: true, opacity: 0.06 + Math.random() * 0.12, blending: THREE.AdditiveBlending, depthWrite: false }));
      arc.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, 0);
      arc.userData.spin = (Math.random() - 0.5) * 0.12;
      deco.add(arc);
    }
  }

  // Merkez: tilsim
  const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: tint, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  core.scale.setScalar(2.2);
  globe.add(core);
  const coreHot = new THREE.Sprite(new THREE.SpriteMaterial({ map: core.material.map, color: 0xffffff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
  coreHot.scale.setScalar(0.7);
  globe.add(coreHot);

  // ---- veri: dugumler ve gercek baglar ----
  let nodes = [];
  let byId = new Map();
  let pts = null;
  let linkObj = null;
  const nodeMat = pointsMaterial(46);
  const haloMat = ringMaterial(46);
  let halo = null;
  // Isim etiketleri: onemli noktalarin yaninda kucuk yazi (anida kisi/konu, gundemde baslik); arkadakiler soluk
  const labelBox = document.createElement('div');
  labelBox.className = 'zlabels';
  el.appendChild(labelBox);
  let labels = [];
  const LABELED = new Set(['temel', 'ani', 'gundem', 'konusma']);
  const labelText = (n) => (n.tur === 'konusma' ? String(n.metin || '').split(/[.;:]/)[0].slice(0, 26) : String(n.baslik || '').slice(0, 26));
  let filter = { types: new Set(Object.keys(LAYERS)), q: '' };
  let hover = -1;
  let now = Date.now();

  function nodeColor(n) {
    const base = { temel: mixHex(tint, '#ffffff', 0.55), ani: tint.clone(), konusma: mixHex(tint, '#ffe2a8', 0.45), gundem: mixHex(tint, '#ffffff', 0.25), olay: mixHex(tint, '#9fb8ff', 0.22), icses: mixHex(tint, '#ffffff', 0.4) }[n.tur];
    return base || tint.clone();
  }
  const matches = (n) => filter.types.has(n.tur) && (!filter.q || `${n.baslik} ${n.metin}`.toLocaleLowerCase('tr').includes(filter.q));

  function paint() {
    if (!pts) return;
    const size = pts.geometry.attributes.size;
    const alpha = pts.geometry.attributes.alpha;
    nodes.forEach((n, i) => {
      const ok = matches(n);
      const age = Math.max(0, now - (n.ts || now));
      // Anilar yasla sonmez (hatirlanan sey eskimez); olaylar ve ic ses yeni olunca parlar, sonra geri planda kalir
      const fresh = ['temel', 'ani', 'gundem'].includes(n.tur) ? 1 : n.tur === 'konusma' ? 0.85 : (0.25 + 0.45 * Math.exp(-age / (3 * DAY)));
      const base = { temel: 26, ani: 19, konusma: 17, gundem: 17, olay: 5, icses: 7 }[n.tur] * (0.8 + Math.min(n.agirlik || 1, 3) * 0.2);
      size.array[i] = (i === hover ? base * 2 : base) * (ok ? 1 : 0.6) * (filter.q && ok ? 1.5 : 1);
      alpha.array[i] = ok ? (i === hover ? 1 : fresh) : 0.05;
    });
    size.needsUpdate = alpha.needsUpdate = true;
    if (halo) {
      const ha = halo.geometry.attributes.alpha;
      halo.userData.idx.forEach((i, k) => { ha.array[k] = matches(nodes[i]) ? (i === hover ? 0.8 : 0.28) : 0.02; });
      ha.needsUpdate = true;
    }
    for (const l of labels) l.ok = matches(nodes[l.i]);
    // Baglar varsayilan cok soluk; uzerine gelinen noktanin baglari parlar
    if (linkObj) {
      const col = linkObj.geometry.attributes.color;
      for (const L of linkInfo) {
        const k = hover >= 0 && (L.a === hover || L.b === hover) ? 1.1 : filter.q ? 0.04 : 0.07;
        for (let j = L.from; j < L.to; j += 3) { col.array[j] = L.c.r * k; col.array[j + 1] = L.c.g * k; col.array[j + 2] = L.c.b * k; }
      }
      col.needsUpdate = true;
    }
  }

  let lastGraph = { nodes: [], links: [] };
  let linkInfo = [];
  function update(graph) {
    lastGraph = graph;
    now = graph.now || Date.now();
    nodes = graph.nodes.filter((n) => LAYERS[n.tur]);
    byId = new Map(nodes.map((n, i) => [n.id, i]));
    for (const tur of Object.keys(LAYERS)) place(nodes.filter((n) => n.tur === tur).sort((a, b) => (a.ts || 0) - (b.ts || 0)), LAYERS[tur]);
    if (pts) { globe.remove(pts); pts.geometry.dispose(); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(nodes.flatMap((n) => n.pos.toArray()), 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(nodes.flatMap((n) => nodeColor(n).toArray()), 3));
    g.setAttribute('size', new THREE.Float32BufferAttribute(new Array(nodes.length).fill(10), 1));
    g.setAttribute('alpha', new THREE.Float32BufferAttribute(new Array(nodes.length).fill(1), 1));
    pts = new THREE.Points(g, nodeMat);
    globe.add(pts);
    // Hale: anilar, temel anilar ve gundem
    if (halo) { globe.remove(halo); halo.geometry.dispose(); }
    const idx = nodes.map((n, i) => (['temel', 'ani', 'gundem'].includes(n.tur) ? i : -1)).filter((i) => i >= 0);
    const hg = new THREE.BufferGeometry();
    hg.setAttribute('position', new THREE.Float32BufferAttribute(idx.flatMap((i) => nodes[i].pos.toArray()), 3));
    hg.setAttribute('color', new THREE.Float32BufferAttribute(idx.flatMap((i) => nodeColor(nodes[i]).toArray()), 3));
    hg.setAttribute('size', new THREE.Float32BufferAttribute(idx.map((i) => (nodes[i].tur === 'temel' ? 22 : 17)), 1));
    hg.setAttribute('alpha', new THREE.Float32BufferAttribute(idx.map(() => 0.28), 1));
    halo = new THREE.Points(hg, haloMat);
    halo.userData.idx = idx;
    globe.add(halo);
    // Etiketler: en onemli 36 nokta (temel > gundem > ani > konusma, sonra yeni olan)
    labelBox.innerHTML = '';
    const order = { temel: 0, gundem: 1, ani: 2, konusma: 3 };
    const adaylar = nodes.map((n, i) => ({ n, i })).filter(({ n }) => LABELED.has(n.tur) && labelText(n))
      .sort((a, b) => order[a.n.tur] - order[b.n.tur] || (b.n.ts || 0) - (a.n.ts || 0));
    // Yalniz en onemli 8 dugum etiketli, ayni metin bir kez; digerleri imlec ustunde (ipucu)
    labels = (typeof PanelGor !== 'undefined' ? PanelGor.etiketSec(adaylar, (n) => labelText(n), 8) : adaylar.slice(0, 8))
      .map(({ n, i }) => {
        const d = document.createElement('div');
        d.className = `zlabel z-${n.tur}`;
        d.textContent = labelText(n);
        labelBox.appendChild(d);
        return { i, d, ok: true };
      });
    // Baglar: merkeze dogru kavis yapan egriler (bilgi icten akar gibi)
    if (linkObj) { globe.remove(linkObj); linkObj.geometry.dispose(); }
    const seg = [];
    const colors = [];
    linkInfo = [];
    for (const l of graph.links) {
      const a = nodes[byId.get(l.a)];
      const b = nodes[byId.get(l.b)];
      if (!a || !b) continue;
      const mid = a.pos.clone().add(b.pos).multiplyScalar(0.5);
      mid.multiplyScalar(l.tur === 'konu' ? 1.05 : 0.55);
      const curve = new THREE.QuadraticBezierCurve3(a.pos, mid, b.pos);
      const p = curve.getPoints(18);
      const c = l.tur === 'dogurdu' ? mixHex(tint, '#ffffff', 0.35) : tint;
      linkInfo.push({ a: byId.get(l.a), b: byId.get(l.b), from: colors.length, to: colors.length + (p.length - 1) * 6, c });
      for (let i = 0; i < p.length - 1; i++) { seg.push(...p[i].toArray(), ...p[i + 1].toArray()); colors.push(c.r, c.g, c.b, c.r, c.g, c.b); }
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(seg, 3));
    lg.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    linkObj = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false }));
    globe.add(linkObj);
    paint();
  }

  // ---- canli: yeni olay disaridan iceri ucar ----
  const flyers = [];
  const flyMat = pointsMaterial(60);
  function spawn() {
    const dir = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(dir.clone().multiplyScalar(11).toArray(), 3));
    const c = mixHex(tint, '#ffffff', 0.5);
    g.setAttribute('color', new THREE.Float32BufferAttribute(c.toArray(), 3));
    g.setAttribute('size', new THREE.Float32BufferAttribute([34], 1));
    g.setAttribute('alpha', new THREE.Float32BufferAttribute([1], 1));
    const p = new THREE.Points(g, flyMat);
    globe.add(p);
    flyers.push({ p, from: dir.clone().multiplyScalar(11), to: dir.clone().multiplyScalar(LAYERS.olay), t: 0 });
  }

  // ---- dondur, yaklas, uzerine gel, tikla ----
  let yaw = 0.4;
  let pitch = 0.18;
  let vy = 0;
  let vp = 0;
  let drag = null;
  let moved = 0;
  const dom = renderer.domElement;
  dom.style.touchAction = 'none';
  dom.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; moved = 0; dom.setPointerCapture(e.pointerId); });
  dom.addEventListener('pointermove', (e) => {
    if (drag) {
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      moved += Math.abs(dx) + Math.abs(dy);
      vy = dx * 0.005; vp = dy * 0.005;
      yaw += vy; pitch = Math.max(-1.3, Math.min(1.3, pitch + vp));
      drag = { x: e.clientX, y: e.clientY };
    }
    pick(e);
  });
  dom.addEventListener('pointerup', (e) => { if (drag && moved < 6 && hover >= 0) onOpen(nodes[hover]); drag = null; dom.releasePointerCapture?.(e.pointerId); });
  dom.addEventListener('pointerleave', () => { if (hover >= 0) { hover = -1; paint(); onHover(null); } });
  dom.addEventListener('wheel', (e) => { e.preventDefault(); dist = Math.max(5.5, Math.min(20, dist * (1 + Math.sign(e.deltaY) * 0.08))); }, { passive: false });

  const ray = new THREE.Raycaster();
  const mouse = new THREE.Vector2();
  function pick(e) {
    if (!pts) return;
    const r = dom.getBoundingClientRect();
    mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.params.Points.threshold = 0.09 * (dist / 12);
    ray.setFromCamera(mouse, camera);
    const hits = ray.intersectObject(pts).filter((h) => matches(nodes[h.index]));
    const i = hits.length ? hits.sort((a, b) => a.distanceToRay - b.distanceToRay)[0].index : -1;
    if (i !== hover) { hover = i; paint(); onHover(i >= 0 ? nodes[i] : null, e.clientX - r.left, e.clientY - r.top); }
    else if (i >= 0) onHover(nodes[i], e.clientX - r.left, e.clientY - r.top);
    dom.style.cursor = i >= 0 ? 'pointer' : drag ? 'grabbing' : 'grab';
  }

  // ---- dongu ----
  let thinking = false;
  let raf = 0;
  let last = performance.now();
  const speed = reduce ? 0.25 : 1;
  function frame(t) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0, (t - last) / 1000));
    last = t;
    if (!drag) { yaw += (vy *= 0.94) + dt * 0.05 * speed; pitch += (vp *= 0.94); pitch = Math.max(-1.3, Math.min(1.3, pitch)); }
    globe.rotation.set(pitch, yaw, 0);
    deco.children.forEach((o) => { if (o.userData.spin) o.rotateY(o.userData.spin * dt * speed); });
    deco.children[0] && (deco.children[0].rotation.y -= dt * 0.03 * speed);
    // Tilsim: nefes; dusunurken hizli ve parlak
    const beat = thinking ? 0.5 + 0.5 * Math.sin(t / 180) : 0.5 + 0.5 * Math.sin(t / 900);
    core.scale.setScalar((thinking ? 2.6 : 2.1) + beat * (thinking ? 0.9 : 0.35));
    core.material.opacity = 0.65 + beat * 0.35;
    coreHot.scale.setScalar(0.6 + beat * 0.25);
    for (let i = flyers.length - 1; i >= 0; i--) {
      const f = flyers[i];
      f.t += dt / 1.3;
      const k = 1 - (1 - Math.min(f.t, 1)) ** 3;
      f.p.geometry.attributes.position.array.set(f.from.clone().lerp(f.to, k).toArray());
      f.p.geometry.attributes.position.needsUpdate = true;
      f.p.geometry.attributes.alpha.array[0] = f.t < 1 ? 1 : Math.max(0, 2 - f.t);
      f.p.geometry.attributes.alpha.needsUpdate = true;
      if (f.t >= 2) { globe.remove(f.p); f.p.geometry.dispose(); flyers.splice(i, 1); }
    }
    camera.position.set(0, 0, dist);
    camera.lookAt(0, 0, 0);
    renderer.render(scene, camera);
    placeLabels();
  }
  const tmp = new THREE.Vector3();
  function placeLabels() {
    if (!labels.length) return;
    const w = el.clientWidth;
    const h = el.clientHeight;
    for (const l of labels) {
      const n = nodes[l.i];
      if (!n) continue;
      tmp.copy(n.pos).applyMatrix4(globe.matrixWorld);
      const front = tmp.z; // kamera +z'de: on yuz pozitif
      tmp.project(camera);
      const x = (tmp.x * 0.5 + 0.5) * w;
      const y = (-tmp.y * 0.5 + 0.5) * h;
      // Arka yuzdekiler gizli (ust uste binmesin); one geldikce belirir
      const op = !l.ok || front < -0.3 ? 0 : Math.min(1, 0.25 + front / 3);
      l.d.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      l.d.style.opacity = op.toFixed(2);
      l.d.style.zIndex = String(Math.round(front * 10) + 100);
    }
  }

  function resize() {
    const w = el.clientWidth || 1;
    const h = el.clientHeight || 1;
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const s = Math.min(w, h) / 700;
    nodeMat.uniforms.uScale.value = 46 * s * renderer.getPixelRatio();
    haloMat.uniforms.uScale.value = 46 * s * renderer.getPixelRatio();
    flyMat.uniforms.uScale.value = 60 * s * renderer.getPixelRatio();
    decoMats.forEach((m) => { m.uniforms.uScale.value = 28 * s * renderer.getPixelRatio(); });
  }
  const ro = new ResizeObserver(resize);
  ro.observe(el);
  buildDeco();
  resize();
  raf = requestAnimationFrame(frame);

  return {
    update,
    spawn,
    setThinking(on) { thinking = Boolean(on); },
    setFilter(f) { filter = { ...filter, ...f, q: (f.q ?? filter.q).toLocaleLowerCase('tr').trim() }; paint(); },
    setColor(c) {
      if (!c || tint.equals(new THREE.Color(c))) return;
      tint = new THREE.Color(c);
      core.material.color = tint;
      buildDeco();
      resize();
      update(lastGraph);
    },
    destroy() { cancelAnimationFrame(raf); ro.disconnect(); renderer.dispose(); el.innerHTML = ''; },
  };
}
