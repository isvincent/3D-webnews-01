// 校園建築與環境：地面、道路、圍牆、校門、各棟大樓、鐘塔、升旗台、噴水池、操場、籃球場、
// 風力發電機、太陽能板、路燈、樹木、天空與雲
import * as THREE from 'three';
import { mat, box, cyl, canvasTex, label, rand, FONT, roundRect, isMobile } from './util.js';

const R = rand(20261219);
export const occupied = []; // 佔地矩形 {x1,z1,x2,z2}，樹木與人物路線會避開

function occupy(x, z, w, d, pad = 0) {
  occupied.push({ x1: x - w / 2 - pad, z1: z - d / 2 - pad, x2: x + w / 2 + pad, z2: z + d / 2 + pad });
}
export function isFree(x, z, pad = 1.5) {
  return !occupied.some(r => x > r.x1 - pad && x < r.x2 + pad && z > r.z1 - pad && z < r.z2 + pad);
}

/* ---------- 貼圖 ---------- */
function grassTex() {
  return canvasTex(256, 256, (c, w, h) => {
    c.fillStyle = '#5f9e4a'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      const g = 120 + Math.random() * 70 | 0;
      c.fillStyle = `rgba(${g * 0.55 | 0},${g},${g * 0.4 | 0},${0.25 + Math.random() * 0.35})`;
      c.fillRect(Math.random() * w, Math.random() * h, 2, 2 + Math.random() * 3);
    }
  }, { repeat: [60, 60] });
}
function asphaltTex(len, dashed = true) {
  const t = canvasTex(128, 512, (c, w, h) => {
    c.fillStyle = '#3d4247'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 1500; i++) { c.fillStyle = `rgba(255,255,255,${Math.random() * 0.06})`; c.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    c.fillStyle = '#d8d8d8'; c.fillRect(4, 0, 4, h); c.fillRect(w - 8, 0, 4, h);
    if (dashed) { c.fillStyle = '#f2c94c'; for (let y = 0; y < h; y += 128) c.fillRect(w / 2 - 3, y, 6, 70); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1, len / 16);
  return t;
}
function tileTex(rep) {
  return canvasTex(256, 256, (c, w, h) => {
    c.fillStyle = '#d9cfbf'; c.fillRect(0, 0, w, h);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const v = 200 + Math.random() * 30 | 0;
      c.fillStyle = `rgb(${v},${v - 12},${v - 30})`;
      c.fillRect(x * 32 + 1, y * 32 + 1, 30, 30);
    }
  }, { repeat: [rep, rep] });
}
// 4×4 個窗格，隨機部分窗戶夜間亮燈
function windowTex(wall, glass, lit = 0.55) {
  const pattern = Array.from({ length: 16 }, () => Math.random() < lit);
  const draw = (emissive) => (c, w, h) => {
    c.fillStyle = emissive ? '#000' : wall; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 16; i++) {
      const x = (i % 4) * 64, y = (i / 4 | 0) * 64;
      if (emissive) {
        if (pattern[i]) { c.fillStyle = i % 3 ? '#ffd88a' : '#fff2c8'; c.fillRect(x + 12, y + 14, 40, 34); }
      } else {
        c.fillStyle = '#e9e4d8'; c.fillRect(x + 9, y + 11, 46, 40);
        c.fillStyle = glass; c.fillRect(x + 12, y + 14, 40, 34);
        c.fillStyle = 'rgba(255,255,255,.25)'; c.fillRect(x + 12, y + 14, 18, 34);
        c.fillStyle = '#e9e4d8'; c.fillRect(x + 31, y + 14, 2, 34);
        c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(x, y + 60, 64, 4);
      }
    }
  };
  return { map: canvasTex(256, 256, draw(false)), emissive: canvasTex(256, 256, draw(true)) };
}

/* ---------- 建築 ---------- */
const nightMats = []; // 夜間要發光的材質
function facadeMats(L, D, floors, wall, glass) {
  const tex = windowTex(wall, glass);
  const mk = (bays) => {
    const m = tex.map.clone(), e = tex.emissive.clone();
    for (const t of [m, e]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(bays / 4, floors / 4); t.needsUpdate = true; }
    const mm = new THREE.MeshStandardMaterial({ map: m, emissiveMap: e, emissive: new THREE.Color('#ffcf7a'), emissiveIntensity: 0, roughness: 0.85 });
    nightMats.push({ m: mm, max: 1.25 });
    return mm;
  };
  const side = mk(Math.max(1, Math.round(D / 4))), front = mk(Math.max(1, Math.round(L / 4)));
  const plain = mat(wall);
  return [side, side, plain, plain, front, front];
}

// 臺灣校舍：前面有走廊、欄杆與柱子
function schoolBuilding({ L, D, floors, wall = '#efe6d2', accent = '#2f7d5b', glass = '#6fa3c7', corridor = true }) {
  const g = new THREE.Group();
  const H = floors * 4;
  const body = new THREE.Mesh(new THREE.BoxGeometry(L, H, D), facadeMats(L, D, floors, wall, glass));
  body.position.y = H / 2; body.castShadow = body.receiveShadow = true;
  g.add(body);
  const accentM = mat(accent), slabM = mat('#d4cbb8'), pillarM = mat('#f6f1e6');
  if (corridor) {
    for (let f = 1; f <= floors; f++) {
      g.add(box(L + 0.6, 0.35, 2.8, slabM, 0, f * 4 - 0.1, D / 2 + 1.4));
    }
    // 2 樓以上欄杆
    for (let f = 1; f < floors; f++) g.add(box(L + 0.6, 1.05, 0.22, accentM, 0, f * 4 + 0.6, D / 2 + 2.7));
    for (let x = -L / 2; x <= L / 2 + 0.01; x += 5) g.add(box(0.45, H, 0.45, pillarM, x, H / 2, D / 2 + 2.6));
  }
  // 屋頂女兒牆與水塔
  g.add(box(L + 0.8, 0.9, 0.3, accentM, 0, H + 0.45, D / 2 + (corridor ? 2.8 : 0)));
  g.add(box(L + 0.8, 0.9, 0.3, accentM, 0, H + 0.45, -D / 2));
  g.add(box(0.3, 0.9, D, accentM, -L / 2, H + 0.45, 0));
  g.add(box(0.3, 0.9, D, accentM, L / 2, H + 0.45, 0));
  const tankM = mat('#c9ccd1', { metalness: 0.6, roughness: 0.35 });
  g.add(cyl(1.1, 1.1, 2, tankM, 16, L / 2 - 4, H + 1.6, -D / 4));
  g.add(cyl(1.1, 1.1, 2, tankM, 16, L / 2 - 7, H + 1.6, -D / 4));
  // 一樓入口
  g.add(box(4, 3, 0.2, mat('#5a4636'), 0, 1.5, D / 2 + 0.05));
  g.userData.H = H;
  return g;
}

function place(obj, x, z, rotY = 0) { obj.position.set(x, 0, z); obj.rotation.y = rotY; return obj; }

/* ---------- 主程式 ---------- */
export function buildCampus(world) {
  const { scene } = world;
  const shapes = world.mapShapes;

  // 天空
  const skyU = { top: { value: new THREE.Color('#4f9ee8') }, bottom: { value: new THREE.Color('#d8ecf7') } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: skyU,
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ float h = clamp(vP.y*1.6+0.05,0.,1.); gl_FragColor = vec4(mix(bottom, top, pow(h,0.7)),1.); }',
  }));
  scene.add(sky);
  const starGeo = new THREE.BufferGeometry();
  const sp = [];
  for (let i = 0; i < 1500; i++) {
    const th = R() * Math.PI * 2, ph = Math.acos(R() * 0.9 + 0.08);
    sp.push(800 * Math.sin(ph) * Math.cos(th), 800 * Math.cos(ph), 800 * Math.sin(ph) * Math.sin(th));
  }
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: '#fff', size: 2, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false }));
  scene.add(stars);
  const daySky = [new THREE.Color('#4f9ee8'), new THREE.Color('#d8ecf7')], nightSky = [new THREE.Color('#050b1f'), new THREE.Color('#1b2a4a')];
  world.onNight(n => {
    skyU.top.value.copy(daySky[0]).lerp(nightSky[0], n);
    skyU.bottom.value.copy(daySky[1]).lerp(nightSky[1], n);
    stars.material.opacity = n;
    scene.fog.color.copy(daySky[1]).lerp(nightSky[1], n);
    for (const { m, max } of nightMats) m.emissiveIntensity = n * max;
  });

  // 地面
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshStandardMaterial({ map: grassTex(), roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
  ground.material.map.repeat.set(130, 130);
  scene.add(ground);

  // 遠山
  const hillM = mat('#6c8f6a', { flatShading: true });
  for (let i = 0; i < 26; i++) {
    const a = i / 26 * Math.PI * 2 + R() * 0.2, r = 380 + R() * 60, h = 40 + R() * 70;
    const m = new THREE.Mesh(new THREE.ConeGeometry(50 + R() * 40, h, 6), hillM);
    m.position.set(Math.cos(a) * r, h / 2 - 2, Math.sin(a) * r);
    scene.add(m);
  }
  // 校外街廓
  const cityM = ['#c7c2b8', '#b6bcc4', '#d8cdb8', '#a9b3a6'].map(c => mat(c));
  for (let i = 0; i < 70; i++) {
    const a = R() * Math.PI * 2, r = 150 + R() * 140;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.abs(x) < 135 && Math.abs(z) < 135) continue;
    const h = 6 + R() * 30, w = 10 + R() * 14;
    scene.add(box(w, h, w * (0.6 + R() * 0.6), cityM[i % 4], x, h / 2, z, false));
  }

  // 道路：環校道路、中央大道
  const roadY = 0.03;
  const road = (x, z, w, len, rotY = 0, dashed = true) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, len), new THREE.MeshStandardMaterial({ map: asphaltTex(len, dashed), roughness: 0.95 }));
    m.rotation.set(-Math.PI / 2, 0, rotY); m.position.set(x, roadY, z); m.receiveShadow = true;
    scene.add(m);
  };
  road(0, 100, 8, 208, Math.PI / 2); road(0, -100, 8, 208, Math.PI / 2);
  road(100, 0, 8, 192); road(-100, 0, 8, 192);
  road(0, 74, 12, 60, 0, true);
  // 鋪面
  const paveM = new THREE.MeshStandardMaterial({ map: tileTex(14), roughness: 0.9 });
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(25, 64), paveM);
  plaza.rotation.x = -Math.PI / 2; plaza.position.set(0, 0.04, 18); plaza.receiveShadow = true; scene.add(plaza);
  const walk = (x, z, w, d) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), paveM); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.035, z); m.receiveShadow = true; scene.add(m); };
  walk(0, -24, 10, 30);          // 廣場→行政大樓
  walk(-30, 0, 34, 7);           // 廣場→教務大樓
  walk(30, 0, 34, 7);            // 廣場→學務中心
  walk(-42, -62, 50, 7);         // 圖書館前
  walk(42, -62, 50, 7);          // 輔導健康中心前
  walk(-42, -20, 7, 84);         // 教務看板步道
  walk(34, -15, 7, 50);          // 學務看板步道
  walk(0, -40, 50, 7);           // 行政看板步道
  shapes.push({ type: 'circle', x: 0, z: 18, r: 25, color: '#d9cfbf' });

  // 圍牆與綠籬
  const wallM = mat('#d8d0c0'), hedgeM = mat('#3f7d3a');
  const wallSeg = (x, z, w, d) => { scene.add(box(w, 1.4, d, wallM, x, 0.7, z)); scene.add(box(w, 0.9, d + 0.8, hedgeM, x, 1.8, z)); };
  wallSeg(-61, 110, 102, 0.6); wallSeg(61, 110, 102, 0.6); wallSeg(0, -110, 222, 0.6);
  wallSeg(-110, 0, 0.6, 220); wallSeg(110, 0, 0.6, 220);

  // 校門（可開關的伸縮門）
  const gate = new THREE.Group();
  const pillarM = mat('#7a6a58');
  gate.add(box(2.4, 7, 2.4, pillarM, -11, 3.5, 110), box(2.4, 7, 2.4, pillarM, 11, 3.5, 110));
  const signTex = canvasTex(1600, 220, (c, w, h) => {
    c.fillStyle = '#123f2f'; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#d8b45a'; c.lineWidth = 10; c.strokeRect(12, 12, w - 24, h - 24);
    c.fillStyle = '#f3d98a'; c.font = `bold 120px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('桃園市立楊梅高級中等學校', w / 2, h / 2 + 6);
  });
  const signM = new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, emissive: '#ffffff', emissiveIntensity: 0.15 });
  nightMats.push({ m: signM, max: 0.9 });
  const beam = new THREE.Mesh(new THREE.BoxGeometry(25, 2.8, 1.2), [mat('#123f2f'), mat('#123f2f'), mat('#123f2f'), mat('#123f2f'), signM, signM]);
  beam.position.set(0, 7.6, 110); beam.castShadow = true; gate.add(beam);
  const barM = mat('#9aa3ab', { metalness: 0.8, roughness: 0.3 });
  const doors = [];
  for (const s of [-1, 1]) {
    const d = new THREE.Group();
    for (let i = 0; i < 9; i++) {
      const bar = box(0.12, 1.6, 0.12, barM, s * (0.6 + i * 1.15), 0.95, 0);
      d.add(bar);
    }
    d.add(box(10.5, 0.12, 0.14, barM, s * 5.2, 1.7, 0), box(10.5, 0.12, 0.14, barM, s * 5.2, 0.25, 0));
    d.add(cyl(0.18, 0.18, 0.3, mat('#222'), 10, s * 9.9, 0.15, 0));
    d.position.set(0, 0, 110.9);
    gate.add(d); doors.push({ g: d, s });
  }
  // 警衛室
  const booth = new THREE.Group();
  booth.add(box(5, 3.2, 4, mat('#efe6d2'), 0, 1.6, 0), box(5.8, 0.4, 4.8, mat('#2f7d5b'), 0, 3.4, 0));
  booth.add(box(3.4, 1.2, 0.1, mat('#6fa3c7', { metalness: 0.3, roughness: 0.2 }), 0, 2, 2.03));
  booth.position.set(17, 0, 104); gate.add(booth);
  scene.add(gate);
  occupy(17, 104, 5, 4, 1);
  let gateOpen = 0;
  world.gate = {
    get open() { return gateOpen > 0.5; },
    set(open) { world.gsap.to({ v: gateOpen }, { v: open ? 1 : 0, duration: 2.2, ease: 'power2.inOut', onUpdate() { gateOpen = this.targets()[0].v; for (const d of doors) d.g.position.x = d.s * gateOpen * 9.5; } }); },
    toggle() { this.set(!this.open); world.sound.play('gate'); },
  };
  world.pick(gate, { hover: '校門：點一下開關伸縮門', onPick: () => world.gate.toggle() });
  shapes.push({ type: 'rect', x: 0, z: 110, w: 24, d: 2.4, color: '#7a6a58' });

  /* ---- 各棟建築 ---- */
  const B = world.buildings = {};
  // 教務大樓（西側，正面朝東）
  const acad = schoolBuilding({ L: 60, D: 16, floors: 4, accent: '#2f6fb5' });
  place(acad, -58, -20, Math.PI / 2); scene.add(acad); occupy(-58 + 1.4, -20, 19, 61, 1);
  B.academic = { obj: acad, center: new THREE.Vector3(-58, 8, -20) };
  shapes.push({ type: 'rect', x: -57, z: -20, w: 19, d: 60, color: '#2f80ed' });
  // 屋頂太陽能板
  const panelGeo = new THREE.BoxGeometry(2.2, 0.08, 1.4);
  const panelM = new THREE.MeshStandardMaterial({ color: '#1d3557', metalness: 0.7, roughness: 0.25 });
  const panels = new THREE.InstancedMesh(panelGeo, panelM, 60);
  const tmp = new THREE.Object3D(); let pi = 0;
  for (let r = 0; r < 3; r++) for (let c = 0; c < 20; c++) {
    tmp.position.set(-58 + (r - 1) * 3.6, 16.9, -46 + c * 2.6); tmp.rotation.set(0, Math.PI / 2, -0.35); tmp.updateMatrix();
    panels.setMatrixAt(pi++, tmp.matrix);
  }
  panels.castShadow = true; scene.add(panels);

  // 行政大樓＋鐘塔（北側，正面朝南）
  const admin = schoolBuilding({ L: 50, D: 16, floors: 3, accent: '#27ae60' });
  place(admin, 0, -58); scene.add(admin); occupy(0, -56.6, 51, 19, 1);
  B.admin = { obj: admin, center: new THREE.Vector3(0, 6, -58) };
  shapes.push({ type: 'rect', x: 0, z: -57, w: 50, d: 19, color: '#27ae60' });
  const tower = new THREE.Group();
  tower.add(box(8, 17, 8, mat('#f2ead8'), 0, 12 + 8.5, 0));
  tower.add(box(8.8, 0.6, 8.8, mat('#27ae60'), 0, 29.3, 0));
  const roof = new THREE.Mesh(new THREE.ConeGeometry(6.6, 5, 4), mat('#8c3b2e'));
  roof.position.y = 32.1; roof.rotation.y = Math.PI / 4; roof.castShadow = true; tower.add(roof);
  const dialTex = canvasTex(512, 512, (c, w) => {
    c.fillStyle = '#fbf8ef'; c.beginPath(); c.arc(256, 256, 250, 0, 7); c.fill();
    c.lineWidth = 14; c.strokeStyle = '#1e4d3a'; c.stroke();
    c.fillStyle = '#1e4d3a'; c.font = `bold 56px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let i = 1; i <= 12; i++) { const a = i / 12 * Math.PI * 2; c.fillText(String(i), 256 + Math.sin(a) * 190, 256 - Math.cos(a) * 190); }
    for (let i = 0; i < 60; i++) { const a = i / 60 * Math.PI * 2; c.fillRect(256 + Math.sin(a) * 232 - 3, 256 - Math.cos(a) * 232 - 3, i % 5 ? 4 : 9, i % 5 ? 4 : 9); }
    c.font = `bold 34px ${FONT}`; c.fillText('YMHS', 256, 340);
  });
  const dialM = new THREE.MeshStandardMaterial({ map: dialTex, emissiveMap: dialTex, emissive: '#fff', emissiveIntensity: 0.05 });
  nightMats.push({ m: dialM, max: 0.8 });
  const hands = [];
  const handM = mat('#1b1b1b');
  for (let i = 0; i < 4; i++) {
    const face = new THREE.Group();
    const dial = new THREE.Mesh(new THREE.CircleGeometry(3.2, 48), dialM);
    face.add(dial);
    const mk = (len, wid) => { const p = new THREE.Group(); const m = new THREE.Mesh(new THREE.BoxGeometry(wid, len, 0.08), handM); m.position.y = len / 2 - 0.25; p.add(m); p.position.z = 0.06; face.add(p); return p; };
    const h = mk(1.9, 0.26), m = mk(2.7, 0.16), s = mk(2.9, 0.05);
    s.children[0].material = mat('#c0392b'); s.position.z = 0.1;
    hands.push({ h, m, s });
    const a = i * Math.PI / 2;
    face.position.set(Math.sin(a) * 4.05, 24, Math.cos(a) * 4.05); face.rotation.y = a;
    tower.add(face);
  }
  tower.position.set(0, 0, -58);
  scene.add(tower);
  world.update.push(() => {
    const d = new Date();
    const s = d.getSeconds() + d.getMilliseconds() / 1000, m = d.getMinutes() + s / 60, h = (d.getHours() % 12) + m / 60;
    for (const k of hands) { k.s.rotation.z = -s / 60 * Math.PI * 2; k.m.rotation.z = -m / 60 * Math.PI * 2; k.h.rotation.z = -h / 12 * Math.PI * 2; }
  });
  world.pick(tower, { hover: '鐘塔（顯示現在時間）：點一下敲鐘', onPick: () => { world.sound.play('bell'); world.hud.toast('🔔 噹—噹—噹—噹：' + new Date().toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' })); } });
  world.anchors.clock = new THREE.Vector3(0, 24, -54);

  // 學務活動中心（體育館，東側，正面朝西）
  const gym = new THREE.Group();
  const gymTex = facadeMats(30, 36, 3, '#f4ede0', '#7fb0cf');
  const gymBody = new THREE.Mesh(new THREE.BoxGeometry(30, 11, 36), gymTex);
  gymBody.position.y = 5.5; gymBody.castShadow = gymBody.receiveShadow = true; gym.add(gymBody);
  // 半圓柱拱頂：圓柱軸轉成沿 z（館的長邊），θ∈[π/2, 3π/2] 那一半朝上，再壓扁高度
  const arch = new THREE.Mesh(new THREE.CylinderGeometry(15.4, 15.4, 37, 40, 1, false, Math.PI / 2, Math.PI), mat('#e07b39', { metalness: 0.3, roughness: 0.5, side: THREE.DoubleSide }));
  arch.rotation.x = Math.PI / 2; arch.scale.set(1, 1, 0.42); arch.position.y = 11; arch.castShadow = true;
  gym.add(arch);
  gym.add(box(0.6, 6, 10, mat('#5a4636'), -15.1, 3, 0));
  gym.position.set(60, 0, -14); scene.add(gym); occupy(60, -14, 31, 37, 1);
  B.student = { obj: gym, center: new THREE.Vector3(60, 8, -14) };
  shapes.push({ type: 'rect', x: 60, z: -14, w: 30, d: 36, color: '#f2994a' });

  // 圖書資訊館（西北，玻璃帷幕）
  const lib = schoolBuilding({ L: 34, D: 18, floors: 2, accent: '#7b4bb7', corridor: false });
  const curtain = new THREE.Mesh(new THREE.BoxGeometry(30, 7.4, 0.3), new THREE.MeshStandardMaterial({ color: '#9ec9e6', metalness: 0.6, roughness: 0.08, transparent: true, opacity: 0.75, emissive: '#ffe2a8', emissiveIntensity: 0 }));
  nightMats.push({ m: curtain.material, max: 0.6 });
  curtain.position.set(0, 3.9, 9.2); lib.add(curtain);
  for (let x = -15; x <= 15; x += 3.75) lib.add(box(0.25, 7.6, 0.4, mat('#4a4a55'), x, 3.9, 9.35));
  place(lib, -58, -84); scene.add(lib); occupy(-58, -84, 35, 19, 1);
  B.library = { obj: lib, center: new THREE.Vector3(-58, 5, -84) };
  shapes.push({ type: 'rect', x: -58, z: -84, w: 34, d: 18, color: '#9b51e0' });
  // 旋轉地球儀
  const globeTex = canvasTex(1024, 512, (c, w, h) => {
    c.fillStyle = '#2b6cb0'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#58a55c';
    const blobs = [[180, 170, 120, 80], [260, 330, 70, 110], [520, 160, 130, 70], [560, 300, 80, 110], [760, 180, 170, 90], [860, 360, 70, 50], [500, 470, 300, 30]];
    for (const [x, y, rx, ry] of blobs) { c.beginPath(); c.ellipse(x, y, rx, ry, 0.3, 0, 7); c.fill(); }
    c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 2;
    for (let i = 1; i < 12; i++) { c.beginPath(); c.moveTo(i * w / 12, 0); c.lineTo(i * w / 12, h); c.stroke(); }
    for (let i = 1; i < 6; i++) { c.beginPath(); c.moveTo(0, i * h / 6); c.lineTo(w, i * h / 6); c.stroke(); }
    c.fillStyle = '#ffd166'; c.beginPath(); c.arc(820, 215, 9, 0, 7); c.fill();
  });
  const globe = new THREE.Group();
  globe.add(cyl(1.4, 2, 1.6, mat('#6b5b4b'), 20, 0, 0.8, 0));
  globe.add(cyl(0.18, 0.18, 2.4, mat('#c9a227', { metalness: 0.8, roughness: 0.3 }), 10, 0, 2.6, 0));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.09, 8, 48), mat('#c9a227', { metalness: 0.8, roughness: 0.3 }));
  ring.position.y = 5.4; globe.add(ring);
  const earth = new THREE.Mesh(new THREE.SphereGeometry(2.2, 40, 24), new THREE.MeshStandardMaterial({ map: globeTex, roughness: 0.6 }));
  earth.position.y = 5.4; earth.rotation.z = 0.41; earth.castShadow = true; globe.add(earth);
  globe.position.set(-26, 0, -72); scene.add(globe); occupy(-26, -72, 5, 5);
  let globeSpin = 0.3;
  world.update.push((dt) => { earth.rotation.y += dt * globeSpin; globeSpin += (0.3 - globeSpin) * dt * 0.5; });
  world.pick(globe, { hover: '地球儀：點一下快速旋轉', onPick: () => { globeSpin = 6; world.sound.play('whoosh'); } });

  // 輔導健康中心（東北）
  const care = schoolBuilding({ L: 28, D: 14, floors: 2, accent: '#d94873' });
  place(care, 58, -84); scene.add(care); occupy(58, -82.6, 29, 17, 1);
  const cross = new THREE.Group();
  cross.add(box(3, 0.9, 0.3, mat('#e63946', { emissive: '#e63946', emissiveIntensity: 0.4 }), 0, 0, 0, false), box(0.9, 3, 0.3, mat('#e63946', { emissive: '#e63946', emissiveIntensity: 0.4 }), 0, 0, 0, false));
  cross.position.set(58 + 10, 6.5, -84 + 9.9); scene.add(cross);
  B.care = { obj: care, center: new THREE.Vector3(58, 5, -84) };
  shapes.push({ type: 'rect', x: 58, z: -83, w: 28, d: 17, color: '#e84a7a' });

  // 建築名稱標籤
  const tags = [['教務大樓', -58, 22, -20, '#2f80ed'], ['行政大樓・鐘塔', 0, 38, -58, '#27ae60'], ['學務活動中心', 60, 20, -14, '#f2994a'], ['圖書資訊館', -58, 13, -84, '#9b51e0'], ['輔導健康中心', 58, 13, -84, '#e84a7a']];
  for (const [t, x, y, z, c] of tags) { const l = label(t, { size: 2.2, border: c }); l.position.set(x, y, z); scene.add(l); }

  /* ---- 升旗台（3 支旗桿，旗子會飄） ---- */
  const flagBase = new THREE.Group();
  flagBase.add(cyl(5, 5.4, 0.8, mat('#cfc6b6'), 32, 0, 0.4, 0));
  const flagTex = canvasTex(512, 340, (c, w, h) => {
    c.fillStyle = '#1e7a52'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#f7d774'; c.beginPath(); c.arc(w / 2, h / 2 - 20, 80, 0, 7); c.fill();
    c.fillStyle = '#1e7a52'; c.font = `bold 92px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('梅', w / 2, h / 2 - 16);
    c.fillStyle = '#fff'; c.font = `bold 50px ${FONT}`; c.fillText('楊梅高中', w / 2, h - 46);
  });
  const flagTex2 = canvasTex(512, 340, (c, w, h) => {
    const cols = ['#2f80ed', '#f2994a', '#27ae60', '#9b51e0', '#e84a7a'];
    cols.forEach((col, i) => { c.fillStyle = col; c.fillRect(0, i * h / 5, w, h / 5 + 1); });
    c.fillStyle = '#fff'; c.font = `bold 64px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('NEWS 30', w / 2, h / 2);
  });
  const flags = [];
  [[-3, 13, flagTex2], [0, 16, flagTex], [3, 13, flagTex2]].forEach(([x, h, tex]) => {
    flagBase.add(cyl(0.12, 0.16, h, mat('#d9dde2', { metalness: 0.8, roughness: 0.25 }), 10, x, h / 2 + 0.8, 0));
    flagBase.add(new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 8), mat('#d4af37', { metalness: 0.9, roughness: 0.2 })).translateX(x).translateY(h + 0.9));
    const geo = new THREE.PlaneGeometry(4.2, 2.8, 24, 12);
    geo.translate(2.1, 0, 0);
    const f = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.9 }));
    f.position.set(x + 0.12, h - 0.8, 0); f.castShadow = true;
    flagBase.add(f);
    flags.push({ f, base: Float32Array.from(geo.attributes.position.array), ph: x });
  });
  flagBase.position.set(-15, 0, 6); flagBase.rotation.y = 0.5;
  scene.add(flagBase); occupy(-15, 6, 10, 10);
  let wind = 1;
  world.update.push((dt, t) => {
    wind += (1 - wind) * dt * 0.3;
    for (const { f, base, ph } of flags) {
      const p = f.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = base[i * 3], y = base[i * 3 + 1];
        p.array[i * 3 + 2] = Math.sin(x * 1.7 - t * 4 * wind + ph + y * 0.4) * 0.28 * (x / 4.2) * wind;
      }
      p.needsUpdate = true;
      f.geometry.computeVertexNormals();
    }
  });
  world.pick(flagBase, { hover: '升旗台：點一下起風', onPick: () => { wind = 2.6; world.sound.play('whoosh'); } });
  shapes.push({ type: 'circle', x: -15, z: 6, r: 5, color: '#cfc6b6' });

  /* ---- 噴水池（粒子） ---- */
  const fountain = new THREE.Group();
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(7, 7.4, 1, 48, 1, true), mat('#bdb3a3', { side: THREE.DoubleSide }));
  basin.position.y = 0.5; fountain.add(basin);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(7.1, 0.35, 8, 64), mat('#e8e0d0'));
  rim.rotation.x = Math.PI / 2; rim.position.y = 1; fountain.add(rim);
  const water = new THREE.Mesh(new THREE.CircleGeometry(7, 48), new THREE.MeshStandardMaterial({ color: '#4aa3d8', metalness: 0.3, roughness: 0.1, transparent: true, opacity: 0.85 }));
  water.rotation.x = -Math.PI / 2; water.position.y = 0.75; fountain.add(water);
  fountain.add(cyl(1, 1.4, 2.2, mat('#e8e0d0'), 20, 0, 1.1, 0));
  fountain.add(cyl(2.4, 1.2, 0.4, mat('#e8e0d0'), 24, 0, 2.3, 0));
  const N = isMobile ? 500 : 1100;
  const dropGeo = new THREE.BufferGeometry();
  const dropPos = new Float32Array(N * 3), drops = [];
  for (let i = 0; i < N; i++) drops.push({ a: R() * Math.PI * 2, ph: R(), sp: 0.6 + R() * 0.6, jet: i % 5 === 0 });
  dropGeo.setAttribute('position', new THREE.BufferAttribute(dropPos, 3));
  const dropPts = new THREE.Points(dropGeo, new THREE.PointsMaterial({ color: '#d8f1ff', size: 0.16, transparent: true, opacity: 0.85, depthWrite: false }));
  fountain.add(dropPts);
  fountain.position.set(0, 0, 20); scene.add(fountain); occupy(0, 20, 15, 15);
  let jetBoost = 1;
  world.update.push((dt, t) => {
    jetBoost += (1 - jetBoost) * dt * 0.8;
    for (let i = 0; i < N; i++) {
      const d = drops[i];
      const u = (t * 0.45 * d.sp + d.ph) % 1;
      if (d.jet) {
        dropPos[i * 3] = Math.cos(d.a) * u * 0.6; dropPos[i * 3 + 2] = Math.sin(d.a) * u * 0.6;
        dropPos[i * 3 + 1] = 2.5 + 4 * u * (1 - u) * 6 * jetBoost;
      } else {
        const r = 1.5 + u * 4.8;
        dropPos[i * 3] = Math.cos(d.a) * r; dropPos[i * 3 + 2] = Math.sin(d.a) * r;
        dropPos[i * 3 + 1] = 2.5 + 4 * u * (1 - u) * 2.6 * jetBoost - u * 1.6;
      }
    }
    dropGeo.attributes.position.needsUpdate = true;
    water.material.color.setHSL(0.56, 0.6, 0.5 + Math.sin(t * 2) * 0.03);
  });
  world.pick(fountain, { hover: '噴水池：點一下噴高', onPick: () => { jetBoost = 2.6; world.sound.play('splash'); } });

  /* ---- 操場（跑道＋足球場＋看台） ---- */
  const trackTex = canvasTex(1680, 920, (c, w, h) => {
    c.fillStyle = '#5f9e4a'; c.fillRect(0, 0, w, h);
    const cx = w / 2, cy = h / 2, L = 800, Ro = 420, Ri = 260;
    const stadium = (r) => { c.beginPath(); c.moveTo(cx - L / 2, cy - r); c.lineTo(cx + L / 2, cy - r); c.arc(cx + L / 2, cy, r, -Math.PI / 2, Math.PI / 2); c.lineTo(cx - L / 2, cy + r); c.arc(cx - L / 2, cy, r, Math.PI / 2, Math.PI * 1.5); c.closePath(); };
    stadium(Ro); c.fillStyle = '#b5523b'; c.fill();
    stadium(Ri); c.fillStyle = '#4f9a45'; c.fill();
    for (let i = 0; i < 12; i++) { c.fillStyle = i % 2 ? '#4f9a45' : '#58a64d'; c.fillRect(cx - L / 2 - 100 + i * 83, cy - Ri, 83, Ri * 2); }
    c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 4;
    for (let k = 0; k <= 6; k++) { stadium(Ri + k * (Ro - Ri) / 6); c.stroke(); }
    c.strokeRect(cx - 480, cy - 230, 960, 460); c.beginPath(); c.moveTo(cx, cy - 230); c.lineTo(cx, cy + 230); c.stroke();
    c.beginPath(); c.arc(cx, cy, 70, 0, 7); c.stroke();
    c.strokeRect(cx - 480, cy - 110, 120, 220); c.strokeRect(cx + 360, cy - 110, 120, 220);
    c.fillStyle = '#fff'; c.font = `bold 40px ${FONT}`; c.fillText('START', cx + 40, cy + Ro - 30);
  }, { anisotropy: 16 });
  const track = new THREE.Mesh(new THREE.PlaneGeometry(84, 46), new THREE.MeshStandardMaterial({ map: trackTex, roughness: 0.95 }));
  track.rotation.x = -Math.PI / 2; track.position.set(-55, 0.045, 60); track.receiveShadow = true; scene.add(track);
  occupy(-55, 60, 84, 46);
  shapes.push({ type: 'rect', x: -55, z: 60, w: 84, d: 46, color: '#b5523b' });
  const goalM = mat('#ffffff');
  for (const s of [-1, 1]) {
    const gl = new THREE.Group();
    gl.add(box(0.15, 2.4, 0.15, goalM, 0, 1.2, -3.6), box(0.15, 2.4, 0.15, goalM, 0, 1.2, 3.6), box(0.15, 0.15, 7.3, goalM, 0, 2.4, 0));
    gl.position.set(-55 + s * 23.4, 0, 60); scene.add(gl);
  }
  // 看台
  const stand = new THREE.Group();
  for (let i = 0; i < 5; i++) stand.add(box(40, 0.6, 1.6, mat(i % 2 ? '#c9c2b4' : '#b9b2a4'), 0, 0.3 + i * 0.6, -i * 1.6));
  const seatCols = ['#2f80ed', '#f2994a', '#27ae60', '#e84a7a'];
  for (let i = 0; i < 5; i++) for (let k = 0; k < 16; k++) stand.add(box(1.6, 0.35, 0.8, mat(seatCols[(i + k) % 4]), -18.5 + k * 2.47, 0.75 + i * 0.6, -i * 1.6, false));
  stand.add(box(42, 0.3, 9, mat('#2f7d5b'), 0, 6.4, -3.2), box(0.3, 6.4, 0.3, mat('#555'), -20, 3.2, -7), box(0.3, 6.4, 0.3, mat('#555'), 20, 3.2, -7));
  stand.position.set(-55, 0, 34); stand.rotation.y = Math.PI; scene.add(stand); occupy(-55, 31, 42, 9);
  world.pick(track, { hover: '操場：400 公尺跑道，學生正在練跑', onPick: () => world.hud.toast('🏃 體育組近 30 天發布 ' + (world.data.units.find(u => u.name === '體育組')?.count || 0) + ' 則消息') });

  /* ---- 籃球場 ---- */
  const courtTex = canvasTex(1120, 600, (c, w, h) => {
    c.fillStyle = '#2d6a8f'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#c96f3b'; c.fillRect(40, 40, w - 80, h - 80);
    c.strokeStyle = '#fff'; c.lineWidth = 5; c.strokeRect(40, 40, w - 80, h - 80);
    c.beginPath(); c.moveTo(w / 2, 40); c.lineTo(w / 2, h - 40); c.stroke();
    c.beginPath(); c.arc(w / 2, h / 2, 72, 0, 7); c.stroke();
    for (const s of [0, 1]) {
      const x0 = s ? w - 40 : 40, dir = s ? -1 : 1;
      c.fillStyle = '#2d6a8f'; c.fillRect(s ? x0 - 230 : x0, h / 2 - 98, 230, 196);
      c.strokeRect(s ? x0 - 230 : x0, h / 2 - 98, 230, 196);
      c.beginPath(); c.arc(x0 + dir * 230, h / 2, 72, 0, 7); c.stroke();
      c.beginPath(); c.arc(x0 + dir * 63, h / 2, 270, -Math.PI / 2 + (s ? Math.PI : 0) - (s ? 0 : 0), Math.PI / 2 + (s ? Math.PI : 0)); c.stroke();
    }
    c.fillStyle = 'rgba(255,255,255,.85)'; c.font = `bold 46px ${FONT}`; c.textAlign = 'center'; c.fillText('Y M H S', w / 2, h / 2 + 16);
  });
  const court = new THREE.Mesh(new THREE.PlaneGeometry(30, 16), new THREE.MeshStandardMaterial({ map: courtTex, roughness: 0.85 }));
  court.rotation.x = -Math.PI / 2; court.position.set(62, 0.05, 32); court.receiveShadow = true; scene.add(court);
  occupy(62, 32, 30, 16);
  shapes.push({ type: 'rect', x: 62, z: 32, w: 30, d: 16, color: '#c96f3b' });
  world.court = { center: new THREE.Vector3(62, 0, 32), hoops: [] };
  for (const s of [-1, 1]) {
    const hp = new THREE.Group();
    hp.add(cyl(0.15, 0.15, 3.9, mat('#3a3f45', { metalness: 0.6 }), 10, 0, 1.95, 0));
    hp.add(box(1.6, 0.12, 0.12, mat('#3a3f45'), -0.8 * s * -1, 3.8, 0));
    const bb = box(0.08, 1.05, 1.8, new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.8 }), 1.5 * -s, 3.6, 0);
    hp.add(bb);
    bb.add(box(0.02, 0.45, 0.6, mat('#d84315'), -0.05 * s, -0.15, 0, false));
    const rimM = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.025, 8, 24), mat('#ff5722', { metalness: 0.5 }));
    rimM.rotation.x = Math.PI / 2; rimM.position.set(1.5 * -s + 0.3 * -s, 3.05, 0); hp.add(rimM);
    const net = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.14, 0.42, 12, 1, true), new THREE.MeshStandardMaterial({ color: '#fff', wireframe: true }));
    net.position.set(rimM.position.x, 2.82, 0); hp.add(net);
    hp.position.set(62 + s * 15.6, 0, 32); scene.add(hp);
    world.court.hoops.push(new THREE.Vector3(62 + s * 15.6 + 1.8 * -s, 3.05, 32));
  }

  /* ---- 風力發電機 ---- */
  const turbine = new THREE.Group();
  turbine.add(cyl(0.45, 0.8, 26, mat('#f4f6f7'), 16, 0, 13, 0));
  const nac = box(1.4, 1.4, 3.4, mat('#e9ecef'), 0, 26.4, 0); turbine.add(nac);
  const rotor = new THREE.Group(); rotor.position.set(0, 26.4, 1.9);
  rotor.add(new THREE.Mesh(new THREE.SphereGeometry(0.7, 16, 12), mat('#dfe3e6')));
  for (let i = 0; i < 3; i++) {
    const bl = new THREE.Mesh(new THREE.BoxGeometry(0.7, 12, 0.18), mat('#fbfbfb')); bl.geometry.translate(0, 6.2, 0);
    bl.rotation.z = i * Math.PI * 2 / 3; bl.castShadow = true; rotor.add(bl);
  }
  turbine.add(rotor);
  turbine.position.set(90, 0, -60); turbine.rotation.y = -0.6; scene.add(turbine); occupy(90, -60, 3, 3);
  let rotorSpeed = 1.2;
  world.update.push((dt) => { rotor.rotation.z -= dt * rotorSpeed; rotorSpeed += (1.2 - rotorSpeed) * dt * 0.25; });
  world.pick(turbine, { hover: '校園風力發電機：點一下加速', onPick: () => { rotorSpeed = 7; world.sound.play('whoosh'); } });
  shapes.push({ type: 'circle', x: 90, z: -60, r: 2.5, color: '#fff' });

  /* ---- 路燈（夜間點亮） ---- */
  const lampPostM = mat('#2e3338', { metalness: 0.6, roughness: 0.4 });
  const lampHeadM = new THREE.MeshStandardMaterial({ color: '#fff7e0', emissive: '#ffd27a', emissiveIntensity: 0 });
  nightMats.push({ m: lampHeadM, max: 3 });
  const lampSpots = [];
  for (let z = 48; z <= 104; z += 14) { lampSpots.push([-7.5, z], [7.5, z]); }
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + 0.2; lampSpots.push([Math.cos(a) * 26.5, 18 + Math.sin(a) * 26.5]); }
  lampSpots.push([-42, 14], [34, 14], [-30, -62], [30, -62], [0, -32]);
  const lights = [];
  lampSpots.forEach(([x, z], i) => {
    const g = new THREE.Group();
    g.add(cyl(0.1, 0.14, 5.2, lampPostM, 8, 0, 2.6, 0));
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 8), lampHeadM); head.position.y = 5.4; g.add(head);
    g.position.set(x, 0, z); scene.add(g);
    if (i % 3 === 0 && lights.length < (isMobile ? 4 : 9)) {
      const L = new THREE.PointLight('#ffcf7a', 0, 26, 1.6); L.position.set(x, 5.2, z); scene.add(L); lights.push(L);
    }
  });
  world.onNight(n => { for (const L of lights) L.intensity = n * 60; });

  /* ---- 長椅、腳踏車架 ---- */
  const benchM = mat('#8a5a35'), legM = mat('#333');
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * Math.PI * 2 + 0.31;
    const b = new THREE.Group();
    b.add(box(2.2, 0.12, 0.6, benchM, 0, 0.5, 0), box(2.2, 0.5, 0.1, benchM, 0, 0.85, -0.28), box(0.1, 0.5, 0.5, legM, -0.9, 0.25, 0), box(0.1, 0.5, 0.5, legM, 0.9, 0.25, 0));
    b.position.set(Math.cos(a) * 22, 0, 18 + Math.sin(a) * 22); b.rotation.y = -a - Math.PI / 2;
    if (Math.abs(b.position.x) < 8 && b.position.z > 30) continue;
    scene.add(b);
  }
  const bikeM = mat('#444'), wheelM = new THREE.MeshStandardMaterial({ color: '#222', wireframe: false });
  for (let i = 0; i < 9; i++) {
    const bk = new THREE.Group();
    const w1 = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.04, 6, 18), wheelM), w2 = w1.clone();
    w1.position.set(-0.55, 0.35, 0); w2.position.set(0.55, 0.35, 0);
    bk.add(w1, w2, box(1.1, 0.05, 0.05, mat(['#e63946', '#457b9d', '#2a9d8f'][i % 3]), 0, 0.6, 0, false), box(0.05, 0.4, 0.05, bikeM, -0.2, 0.75, 0, false), box(0.05, 0.05, 0.5, bikeM, 0.5, 0.95, 0, false));
    bk.position.set(-45.5, 0, 16 + i * 1.1); bk.rotation.y = Math.PI / 2;
    scene.add(bk);
  }

  /* ---- 雲 ---- */
  const cloudM = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, transparent: true, opacity: 0.92 });
  const clouds = [];
  for (let i = 0; i < 10; i++) {
    const c = new THREE.Group();
    for (let k = 0; k < 5; k++) { const s = new THREE.Mesh(new THREE.SphereGeometry(5 + R() * 5, 10, 8), cloudM); s.position.set(k * 6 - 12, R() * 3, R() * 6); c.add(s); }
    c.position.set(-300 + R() * 600, 70 + R() * 30, -250 + R() * 500); c.scale.y = 0.55;
    scene.add(c); clouds.push(c);
  }
  world.update.push((dt) => { for (const c of clouds) { c.position.x += dt * 3; if (c.position.x > 320) c.position.x = -320; } });
  world.onNight(n => { cloudM.color.setScalar(1 - n * 0.75); });

  // 讓建築物會擋住人物路線
  world.occupied = occupied;
  world.isFree = isFree;
}

/* ---------- 樹木：最後再種，避開所有佔地 ---------- */
export function plantTrees(world) {
  const spots = [];
  for (let z = 48; z <= 100; z += 9) spots.push([-11, z], [11, z]);
  for (let x = -104; x <= 104; x += 9) spots.push([x, 106], [x, -106]);
  for (let z = -104; z <= 104; z += 9) spots.push([106, z], [-106, z]);
  for (let i = 0; i < 260; i++) spots.push([-94 + R() * 188, -94 + R() * 188]);
  const ok = spots.filter(([x, z]) => isFree(x, z, 3) && !(Math.abs(x) < 6.5 && z > 40) && !(Math.abs(Math.abs(x) - 100) < 5) && !(Math.abs(Math.abs(z) - 100) < 5 && Math.abs(x) < 104) && Math.hypot(x, z - 18) > 27);
  const n = ok.length;
  const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.25, 0.38, 3, 7), mat('#6b4a2f'), n);
  const leafGeo = new THREE.IcosahedronGeometry(2.2, 1);
  const leafA = new THREE.InstancedMesh(leafGeo, mat('#3f8f3a', { flatShading: true }), n);
  const leafB = new THREE.InstancedMesh(leafGeo, mat('#5aa84a', { flatShading: true }), n);
  const o = new THREE.Object3D();
  ok.forEach(([x, z], i) => {
    const s = 0.8 + R() * 0.7;
    o.position.set(x, 1.5 * s, z); o.scale.setScalar(s); o.rotation.set(0, R() * 6, 0); o.updateMatrix(); trunk.setMatrixAt(i, o.matrix);
    o.position.y = 3.6 * s; o.scale.set(s * 1.1, s * 1.25, s * 1.1); o.updateMatrix(); leafA.setMatrixAt(i, o.matrix);
    o.position.set(x + 0.6 * s, 4.9 * s, z - 0.3 * s); o.scale.setScalar(s * 0.72); o.updateMatrix(); leafB.setMatrixAt(i, o.matrix);
  });
  for (const m of [trunk, leafA, leafB]) { m.castShadow = true; m.receiveShadow = true; world.scene.add(m); }
  world.mapTrees = ok;
}
