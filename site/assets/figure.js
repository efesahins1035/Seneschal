// Yüzsüz kâhya: binlerce parçacıktan oluşan kukuletalı figür.
// Parçacıklar dağınık "olaylar"dan (aScatter) figürün yüzeyine (position) toplanır;
// bölüme göre aynı parçacıklar kilide (aLock) ya da soru işaretine (aAsk) dönüşür.
import * as THREE from "three";
import { MeshSurfaceSampler } from "three/addons/math/MeshSurfaceSampler.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

// Kor: figürde göğüste, kilitte anahtar deliğinde, soru işaretinde noktada
const HEART = new THREE.Vector3(0, .62, .2), KEYHOLE = new THREE.Vector3(0, -.72, .1), DOT = new THREE.Vector3(.14, -.88, 0);

const sampler = geo => new MeshSurfaceSampler(new THREE.Mesh(geo)).build();
function pick(parts) {
  let r = Math.random();
  for (const [s, w] of parts) if ((r -= w) <= 0) return s;
  return parts[parts.length - 1][0];
}

// Kilit: gövde + kemer; ön yüzde anahtar deliği boş
function lockShape() {
  const body = new RoundedBoxGeometry(2.2, 1.8, .6, 4, .2); body.translate(0, -.75, 0);
  const arc = new THREE.TorusGeometry(.62, .14, 16, 64, Math.PI); arc.translate(0, .75, 0);
  const leg = new THREE.CylinderGeometry(.14, .14, .7, 16, 1, true);
  const legL = leg.clone().translate(-.62, .4, 0), legR = leg.clone().translate(.62, .4, 0);
  const parts = [[sampler(body), .72], [sampler(arc), .18], [sampler(legL), .05], [sampler(legR), .05]];
  const inHole = p => (p.x ** 2 + (p.y + .6) ** 2 < .04) || (Math.abs(p.x) < .09 && p.y < -.6 && p.y > -1.1);
  return p => {
    let s;
    do { s = pick(parts); s.sample(p); } while (p.z > .25 && inHole(p));
  };
}
// Soru işareti: kanca + sap; noktası korun yeri
function askShape() {
  const hook = new THREE.TorusGeometry(.72, .17, 16, 80, Math.PI * 1.3); hook.rotateZ(-Math.PI * .4); hook.translate(0, .75, 0);
  const stem = new THREE.CylinderGeometry(.17, .17, .5, 16, 1, true); stem.translate(.16, -.17, 0);
  const dot = new THREE.SphereGeometry(.2, 24, 16); dot.translate(DOT.x, DOT.y, DOT.z);
  const parts = [[sampler(hook), .72], [sampler(stem), .18], [sampler(dot), .1]];
  return p => pick(parts).sample(p);
}

function lathe(prof, zScale) {
  const g = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 112);
  g.scale(1, 1, zScale);
  return g;
}
// Cubbe: yerden pelerinin altina, belde daralmadan A biciminde (yaricap, y)
const robe = () => lathe([[0, -2.3], [1.24, -2.3], [1.16, -1.8], [1.03, -1.1], [.94, -.4], [.9, .1], [.86, .4]], .66);
// Pelerin ve kukuleta tek parca: bele kadar iner, omuzlari yumusakca sarar, basi orter, tepede one duser
const hood = () => lathe([[1.14, .02], [1.12, .4], [1.02, .76], [.84, 1.0], [.67, 1.18], [.6, 1.4], [.63, 1.72], [.55, 2.02], [.34, 2.22], [0, 2.3]], .78);
// Yuz boslugu: kukuletanin onunde hic parcacik yok; kenari daha parlak
function faceOpening(p) {
  if (p.z < .1) return 99;
  return (p.x / .29) ** 2 + ((p.y - 1.62) / .37) ** 2;
}
// Pelerinin onu acik: boyundan asagi genisleyen bir yarik; altindaki cubbe ve kor gorunur
const capeGap = (p) => p.y < .98 && p.z > .3 && Math.abs(p.x) < .1 + (.98 - p.y) * .16;

function build(count) {
  const pos = new Float32Array(count * 3), scatter = new Float32Array(count * 3);
  const seed = new Float32Array(count), warm = new Float32Array(count), rim = new Float32Array(count), nrm = new Float32Array(count * 3);
  const body = new MeshSurfaceSampler(new THREE.Mesh(robe())).build();
  const head = new MeshSurfaceSampler(new THREE.Mesh(hood())).build();
  const p = new THREE.Vector3(), n = new THREE.Vector3(), nHeart = Math.round(count * .02), nHead = Math.round(count * .38);
  const lock = new Float32Array(count * 3), ask = new Float32Array(count * 3);
  const onLock = lockShape(), onAsk = askShape(), q = new THREE.Vector3();

  for (let i = 0; i < count; i++) {
    if (i < nHeart) { // göğüsteki kor
      p.randomDirection().multiplyScalar(Math.cbrt(Math.random()) * .13).add(HEART);
      n.set(0, 0, 0);
      warm[i] = 1;
    } else if (i < nHeart + nHead) {
      let e;
      do { head.sample(p, n); e = faceOpening(p); } while (e < 1 || capeGap(p));
      // Yuz kenari ve pelerin yarigi kenari parlak
      rim[i] = e < 1.45 || p.y < .14 || (p.y < .98 && p.z > .3 && Math.abs(p.x) < .16 + (.98 - p.y) * .16) ? 1 : 0;
      p.z += Math.max(0, p.y - 1.85) * .55; // kukuletanin ucu one duser
    } else {
      body.sample(p, n);
      if (p.y < .6) { // eteğe kıvrım
        const th = Math.atan2(p.z, p.x), k = (.6 - p.y) / 2.9, s = 1 + .07 * k * Math.sin(9 * th + p.y * 1.5);
        p.x *= s; p.z *= s;
      }
      if (p.z > 0) warm[i] = Math.exp(-p.distanceToSquared(HEART) / .1) * .7;
    }
    if (n.x * p.x + n.z * p.z < 0) n.negate(); // lathe normalleri içe bakabilir; dışa çevir
    p.toArray(pos, i * 3); n.toArray(nrm, i * 3);
    // Aynı parçacığın kilitteki ve soru işaretindeki yeri; kor parçacıkları deliğe ve noktaya gider
    if (i < nHeart) {
      if (i % 2) { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * .17; q.set(Math.cos(a) * r, -.6 + Math.sin(a) * r, .2); }
      else q.set((Math.random() - .5) * .16, -.6 - Math.random() * .48, .2);
      q.toArray(lock, i * 3);
      q.randomDirection().multiplyScalar(Math.cbrt(Math.random()) * .17).add(DOT).toArray(ask, i * 3);
    } else {
      onLock(q); q.toArray(lock, i * 3);
      onAsk(q); q.toArray(ask, i * 3);
    }
    const d = new THREE.Vector3().randomDirection(), r = 2.6 + Math.random() * 5.5;
    scatter[i * 3] = d.x * r * 1.3; scatter[i * 3 + 1] = d.y * r * .7; scatter[i * 3 + 2] = d.z * r - 1;
    seed[i] = Math.random();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("aScatter", new THREE.BufferAttribute(scatter, 3));
  g.setAttribute("aNormal", new THREE.BufferAttribute(nrm, 3));
  g.setAttribute("aLock", new THREE.BufferAttribute(lock, 3));
  g.setAttribute("aAsk", new THREE.BufferAttribute(ask, 3));
  g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
  g.setAttribute("aWarm", new THREE.BufferAttribute(warm, 1));
  g.setAttribute("aRim", new THREE.BufferAttribute(rim, 1));
  return g;
}

const vert = /* glsl */`
uniform float uTime, uForm, uSize, uPixel, uHeat, uDim, uLock, uAsk;
uniform vec3 uFrost, uEmber;
attribute vec3 aScatter, aNormal, aLock, aAsk;
attribute float aSeed, aWarm, aRim;
varying vec3 vColor;
varying float vAlpha;
void main() {
  // Hedef şekil: figür, kilit ya da soru işareti; aradaki geçişte parçacıklar gevşer
  float alt = clamp(uLock + uAsk, 0., 1.);
  vec3 target = position * (1. - alt) + aLock * uLock + aAsk * uAsk;
  float morph = alt * (1. - alt) * 4.;
  float f = smoothstep(0., 1., clamp(uForm * 1.5 - aSeed * .5, 0., 1.));
  vec3 p = mix(aScatter, target, f);
  float n = aSeed * 43.;
  float loose = 1. - f + morph * .5;
  p += vec3(sin(uTime * .6 + n), cos(uTime * .5 + n * 1.3), sin(uTime * .4 + n * .7)) * (.012 + .45 * loose);
  vec4 mv = modelViewMatrix * vec4(p, 1.);
  gl_Position = projectionMatrix * mv;
  // Göğüsteki sıcaklık sadece figürde; asıl kor parçacıkları her şekilde yanar
  float heat = clamp((aWarm > .99 ? 1. : aWarm * (1. - alt)) * uHeat, 0., 1.);
  float rim = aRim * (1. - alt);
  gl_PointSize = uSize * uPixel * (.5 + aSeed) * (1. + rim * .5 + heat * .5 + loose * .8) / -mv.z;
  vColor = mix(uFrost, uEmber, heat);
  // Hacim: arka yüz sönük, kenarlar (fresnel) parlak; dağınıkken ve diğer şekillerde etkisiz
  float hasN = step(.01, length(aNormal));
  float facing = hasN > 0. ? normalize(normalMatrix * aNormal).z : 1.;
  float shade = (facing < 0. ? .25 : 1.) * (.5 + 1.1 * pow(1. - abs(facing), 2.));
  shade = mix(1., shade, hasN * f * (1. - alt));
  vAlpha = (.42 + .5 * rim + .7 * heat + .12 * alt) * shade * (.75 + .25 * sin(uTime * 2. + n)) * uDim * (.95 - .2 * f);
}`;
const frag = /* glsl */`
varying vec3 vColor;
varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - .5);
  float a = smoothstep(.5, 0., d);
  gl_FragColor = vec4(vColor, a * a * vAlpha);
}`;

function glowTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const x = c.getContext("2d"), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,190,120,1)"); g.addColorStop(.25, "rgba(240,163,94,.35)"); g.addColorStop(1, "rgba(240,163,94,0)");
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

/**
 * state: { intro, form, heat, dim, x, y, scale, rotY, lock, ask } — sahneyi dışarıdan yöneten nesne.
 * lock / ask: 0..1, parçacıkların kilide ya da soru işaretine ne kadar dönüştüğü.
 * look: { x, y } — fareye göre hafif bakış (-1..1).
 */
export function mountFigure(canvas, { count, state, look, still = false }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "high-performance" });
  renderer.setClearColor(0x060912, 1);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, .1, 60);
  camera.position.set(0, .1, 11);

  const u = {
    uTime: { value: 0 }, uForm: { value: 0 }, uSize: { value: 30 }, uPixel: { value: 1 }, uHeat: { value: 0 }, uDim: { value: 1 },
    uLock: { value: 0 }, uAsk: { value: 0 },
    uFrost: { value: new THREE.Color("#a9bce2") }, uEmber: { value: new THREE.Color("#f0a35e") }
  };
  const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const group = new THREE.Group();
  group.add(new THREE.Points(build(count), mat));
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  glow.position.copy(HEART); glow.scale.setScalar(1.15);
  group.add(glow);
  scene.add(group);

  // Uzak toz
  const dust = new THREE.BufferGeometry(), dn = 1400, dp = new Float32Array(dn * 3);
  for (let i = 0; i < dn; i++) new THREE.Vector3().randomDirection().multiplyScalar(14 + Math.random() * 16).toArray(dp, i * 3);
  dust.setAttribute("position", new THREE.BufferAttribute(dp, 3));
  const dustPts = new THREE.Points(dust, new THREE.PointsMaterial({ color: 0x8696b8, size: .05, transparent: true, opacity: .55, depthWrite: false }));
  scene.add(dustPts);

  function resize() {
    const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio || 1, w < 900 ? 1.5 : 1.75); // telefonda daha az piksel
    renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    u.uPixel.value = dpr * Math.min(1, h / 900 + .2);
  }
  resize(); addEventListener("resize", resize);

  const clock = new THREE.Clock();
  function render() {
    const dt = Math.min(clock.getDelta(), .05);
    if (!still) u.uTime.value += dt;
    u.uForm.value = state.intro * state.form;
    u.uHeat.value = state.heat; u.uDim.value = state.dim;
    u.uLock.value = state.lock || 0; u.uAsk.value = state.ask || 0;
    const fig = 1 - Math.min(1, u.uLock.value + u.uAsk.value);
    glow.position.set(0, 0, 0).addScaledVector(HEART, fig).addScaledVector(KEYHOLE, u.uLock.value).addScaledVector(DOT, u.uAsk.value);
    glow.material.opacity = Math.min(1, state.heat * state.intro) * .8 * state.dim;
    group.position.set(state.x, state.y, 0);
    group.scale.setScalar(state.scale);
    group.rotation.y = state.rotY + look.x * .35 + (still ? 0 : Math.sin(u.uTime.value * .2) * .12);
    group.rotation.x = look.y * .06;
    dustPts.rotation.y = u.uTime.value * .01;
    renderer.render(scene, camera);
  }
  const run = () => renderer.setAnimationLoop(render);
  run();
  document.addEventListener("visibilitychange", () => document.hidden ? renderer.setAnimationLoop(null) : (clock.getDelta(), run()));
  return { renderer, render };
}
