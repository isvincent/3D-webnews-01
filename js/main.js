// 梅高消息 3D 校園：主程式（渲染器、鏡頭操控、光源、點選、日夜、載入流程）
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { gsap } from 'gsap';
import { loadNews } from './data.js';
import { isMobile } from './util.js';
import { buildCampus, plantTrees } from './campus.js';
import { buildBoards } from './boards.js';
import { buildPeople, makePerson } from './people.js';
import { buildVehicles } from './vehicles.js';
import { buildPhysics } from './physics.js';
import { buildTour } from './tour.js';
import { buildHud } from './hud.js';
import { createSound } from './audio.js';

gsap.ticker.lagSmoothing(0); // 分頁在背景或掉幀時，鏡頭動畫不要卡住

const $ = (s) => document.querySelector(s);
const bar = $('#load-bar'), msg = $('#load-msg');
const step = async (p, text) => { bar.style.width = p + '%'; msg.textContent = text; await new Promise(r => { requestAnimationFrame(() => r()); setTimeout(r, 60); }); }; // 分頁在背景時 rAF 會暫停，用 setTimeout 保底

async function main() {
  await step(5, '讀取消息資料…');
  const data = await loadNews();

  /* ---- 渲染器與場景 ---- */
  const canvas = $('#scene');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !isMobile, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, isMobile ? 1.5 : 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#d8ecf7', 260, 620);
  const camera = new THREE.PerspectiveCamera(isMobile ? 55 : 45, innerWidth / innerHeight, 0.5, 2000);
  camera.position.set(260, 200, 320);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 4;
  controls.maxDistance = 340;
  controls.maxPolarAngle = Math.PI * 0.48;
  controls.target.set(0, 0, -5);
  controls.screenSpacePanning = false;
  controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }; // 手機：單指旋轉、雙指縮放
  controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };

  /* ---- 光源 ---- */
  const hemi = new THREE.HemisphereLight('#cfe8ff', '#5a7a46', 1.1);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff3dc', 2.6);
  sun.position.set(90, 140, 70);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(isMobile ? 1024 : 4096);
  Object.assign(sun.shadow.camera, { left: -130, right: 130, top: 130, bottom: -130, near: 20, far: 400 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);
  const moon = new THREE.DirectionalLight('#8fb3ff', 0);
  moon.position.set(-80, 120, -60);
  scene.add(moon);

  /* ---- 共用的 world 物件 ---- */
  const nightFns = [];
  const pickRoots = [];
  const world = {
    THREE, gsap, scene, camera, controls, renderer, data,
    update: [], anchors: {}, mapShapes: [], movers: [], occupied: [],
    makePerson, night: 0, isNight: false,
    reduceMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
    onNight(fn) { nightFns.push(fn); fn(world.night); },
    pick(obj, handler) { obj.userData.pick = handler; pickRoots.push(obj); },
    hud: { toast() {}, showNews() {}, showUnit() {}, showZone() {}, setSound() {} },
  };
  world.sound = createSound(world);

  const applyNight = (n) => {
    world.night = n;
    sun.intensity = 2.6 * (1 - n);
    hemi.intensity = 1.1 - n * 0.8;
    hemi.color.set('#cfe8ff').lerp(new THREE.Color('#3b4f7a'), n);
    moon.intensity = n * 0.6;
    renderer.toneMappingExposure = 1.05 - n * 0.2;
    for (const f of nightFns) f(n);
  };
  world.setNight = (on, instant = false) => {
    world.isNight = on;
    world.hud.setNightIcon?.(on);
    const o = { n: world.night };
    if (instant) applyNight(on ? 1 : 0);
    else gsap.to(o, { n: on ? 1 : 0, duration: 2.5, ease: 'sine.inOut', onUpdate: () => applyNight(o.n) });
    if (!instant) world.sound.play('night');
  };

  /* ---- 搭建場景 ---- */
  await step(15, '搭建校園建築…');
  buildCampus(world);
  await step(40, `掛上 ${data.units.length} 個處室看板與 30 天時間軸…`);
  buildBoards(world);
  await step(58, '同學們進場…');
  buildPeople(world);
  await step(70, '學生專車、無人機發動…');
  buildVehicles(world);
  plantTrees(world);
  await step(80, '規劃導覽路線…');
  buildTour(world);
  buildHud(world);
  await step(88, '載入物理引擎…');
  const physicsReady = buildPhysics(world).catch(e => console.warn(e));
  const h = new Date().getHours();
  world.setNight(h >= 18 || h < 6, true);

  /* ---- 點選與滑過 ---- */
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const hitAt = (x, y) => {
    ndc.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects(pickRoots, true);
    for (const hit of hits) {
      let o = hit.object;
      while (o && !o.userData.pick) o = o.parent;
      if (o) return { hit, handler: o.userData.pick };
    }
    return null;
  };
  let down = null, hoverH = null, lastMove = 0;
  canvas.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  canvas.addEventListener('pointerup', e => {
    if (!down) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    if (moved < 7 && performance.now() - down.t < 600) {
      const r = hitAt(e.clientX, e.clientY);
      if (r) r.handler.onPick?.(r.hit);
    }
    down = null;
  });
  canvas.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    const now = performance.now();
    if (now - lastMove < 70) return;
    lastMove = now;
    const r = down ? null : hitAt(e.clientX, e.clientY);
    if (hoverH && (!r || r.handler !== hoverH)) { hoverH.onLeave?.(); hoverH = null; }
    if (r) {
      hoverH = r.handler;
      const t = typeof r.handler.hover === 'function' ? r.handler.hover(r.hit) : r.handler.hover;
      world.hud.tooltip(t, e.clientX, e.clientY);
      canvas.style.cursor = 'pointer';
    } else { world.hud.tooltip(null); canvas.style.cursor = ''; }
  });
  canvas.addEventListener('pointerleave', () => { world.hud.tooltip(null); hoverH?.onLeave?.(); hoverH = null; });

  // 桌面版左側有儀表板：把投影中心往右移，讓導覽主體落在看得到的地方
  const fitView = () => {
    camera.aspect = innerWidth / innerHeight;
    const dash = document.querySelector('#dash');
    const shift = innerWidth > 760 && dash ? (dash.offsetWidth + 10) / 2 : 0;
    if (shift) camera.setViewOffset(innerWidth, innerHeight, -shift, 0, innerWidth, innerHeight);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  };
  addEventListener('resize', fitView);
  fitView();

  /* ---- 迴圈 ---- */
  const clock = new THREE.Clock();
  let t = 0;
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.1);
    t += dt;
    for (const f of world.update) f(dt, t);
    controls.update();
    // 鏡頭不要鑽進地面、不要跑出校園太遠
    controls.target.x = THREE.MathUtils.clamp(controls.target.x, -160, 160);
    controls.target.z = THREE.MathUtils.clamp(controls.target.z, -160, 160);
    controls.target.y = THREE.MathUtils.clamp(controls.target.y, 0, 40);
    if (camera.position.y < 1.6) camera.position.y = 1.6;
    world.hud.drawMinimap?.(dt);
    renderer.render(scene, camera);
  });

  await physicsReady;
  await step(100, `準備完成：${data.items.length} 則消息、${data.units.length} 個單位、物理引擎 ${world.physics?.engine || '—'}`);
  $('#loader-actions').hidden = false;
  $('#btn-enter').focus();

  const enter = (withSound) => {
    $('#loader').classList.add('done');
    setTimeout(() => $('#loader').remove(), 900);
    if (withSound) world.sound.start();
    world.hud.animateKpis(); world.hud.animateBars();
    world.tour.go(0);
    setTimeout(() => { if (!world.tour.auto) world.hud.toast('按 ▶ 自動導覽，或直接拖曳、點選場景'); }, 4200);
  };
  $('#btn-enter').onclick = () => enter(true);
  $('#btn-enter-mute').onclick = () => enter(false);
  world.debug = world; // 方便在主控台檢查
  window.__world = world;
}

main().catch(err => {
  console.error(err);
  msg.textContent = '載入失敗：' + err.message + '（請確認瀏覽器支援 WebGL，並用網頁伺服器開啟）';
  msg.style.color = '#ff8a80';
});

/* ---- PWA：註冊 Service Worker ---- */
if ('serviceWorker' in navigator) {
  const dev = ['localhost', '127.0.0.1'].includes(location.hostname) && !location.search.includes('sw=1');
  if (!dev) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(e => console.warn('SW 註冊失敗', e)));
}
