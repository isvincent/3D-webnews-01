// 會動的交通工具：學生專車（沿環校道路行駛、在校門口停靠）、送消息的無人機、停車場汽車、巡邏電動車
import * as THREE from 'three';
import { mat, box, cyl, canvasTex, wrapText, FONT } from './util.js';
import { shortDate } from './data.js';

function wheel() {
  const w = new THREE.Group();
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.35, 18), mat('#1c1c1c'));
  tire.rotation.z = Math.PI / 2; w.add(tire);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.37, 8), mat('#bbb', { metalness: 0.8 }));
  hub.rotation.z = Math.PI / 2; w.add(hub);
  return w;
}

function makeBus() {
  const g = new THREE.Group();
  const sideTex = canvasTex(1024, 256, (c, w, h) => {
    c.fillStyle = '#fbfbf7'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#e67e22'; c.fillRect(0, 170, w, 34);
    c.fillStyle = '#1f3b5c'; c.fillRect(0, 204, w, 10);
    for (let i = 0; i < 8; i++) { c.fillStyle = '#28435c'; c.fillRect(70 + i * 112, 40, 96, 90); c.fillStyle = 'rgba(255,255,255,.25)'; c.fillRect(70 + i * 112, 40, 30, 90); }
    c.fillStyle = '#1f3b5c'; c.font = `bold 46px ${FONT}`; c.fillText('楊梅高中 學生專車', 300, 165);
  });
  const sideM = new THREE.MeshStandardMaterial({ map: sideTex, roughness: 0.5 });
  const plain = mat('#fbfbf7', { roughness: 0.5 });
  const frontTex = canvasTex(256, 256, (c, w, h) => {
    c.fillStyle = '#fbfbf7'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#28435c'; c.fillRect(20, 30, w - 40, 110);
    c.fillStyle = '#111'; c.fillRect(30, 14, w - 60, 22); c.fillStyle = '#ffb300'; c.font = `bold 18px ${FONT}`; c.fillText('YMHS 專車', 80, 31);
    c.fillStyle = '#e67e22'; c.fillRect(0, 170, w, 34);
    c.fillStyle = '#fff6c8'; c.fillRect(24, 212, 40, 22); c.fillRect(w - 64, 212, 40, 22);
  });
  const frontM = new THREE.MeshStandardMaterial({ map: frontTex });
  // BoxGeometry 面順序：+x, -x, +y, -y, +z, -z（車頭朝 +z）
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.5, 3, 11), [sideM, sideM, plain, plain, frontM, plain]);
  body.position.y = 2; body.castShadow = true; g.add(body);
  g.add(box(2.3, 0.3, 5, mat('#d7d7d7'), 0, 3.6, -1));
  const wheels = [];
  for (const [x, z] of [[-1.2, 3.6], [1.2, 3.6], [-1.2, -3.4], [1.2, -3.4]]) { const w = wheel(); w.position.set(x, 0.5, z); g.add(w); wheels.push(w); }
  const lightM = new THREE.MeshStandardMaterial({ color: '#fff6c8', emissive: '#fff2a8', emissiveIntensity: 0 });
  g.add(box(0.5, 0.25, 0.05, lightM, -0.85, 1.25, 5.52, false), box(0.5, 0.25, 0.05, lightM, 0.85, 1.25, 5.52, false));
  g.userData = { wheels, lightM };
  return g;
}

function makeCar(color) {
  const g = new THREE.Group();
  g.add(box(1.8, 0.8, 4.2, mat(color, { metalness: 0.5, roughness: 0.35 }), 0, 0.75, 0));
  g.add(box(1.6, 0.65, 2.2, mat('#2b3d4f', { metalness: 0.4, roughness: 0.15 }), 0, 1.45, -0.2));
  for (const [x, z] of [[-0.85, 1.3], [0.85, 1.3], [-0.85, -1.3], [0.85, -1.3]]) { const w = wheel(); w.scale.setScalar(0.75); w.position.set(x, 0.38, z); g.add(w); }
  return g;
}

function makeDrone() {
  const g = new THREE.Group();
  g.add(box(1.1, 0.3, 1.1, mat('#2d3436', { metalness: 0.6, roughness: 0.3 })));
  const rotors = [];
  for (const [x, z] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]]) {
    g.add(box(0.12, 0.08, 1.3, mat('#555'), x / 2, 0, z / 2, false).rotateY(Math.atan2(x, z)));
    const r = new THREE.Group(); r.position.set(x, 0.2, z);
    r.add(box(1.1, 0.03, 0.12, mat('#ddd'), 0, 0, 0, false), box(0.12, 0.03, 1.1, mat('#ddd'), 0, 0, 0, false));
    g.add(r); rotors.push(r);
  }
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), new THREE.MeshBasicMaterial({ color: '#ff3b3b' }));
  led.position.set(0, -0.2, 0.55); g.add(led);
  g.userData = { rotors, led };
  return g;
}

export function buildVehicles(world) {
  const { scene, data } = world;

  /* ---- 學生專車：環校道路（圓角矩形），順時針 ---- */
  const bus = makeBus(); scene.add(bus);
  const RR = 100, CR = 10;
  const curve = new THREE.CurvePath();
  const P = (x, z) => new THREE.Vector3(x, 0, z);
  const lane = 98; // 偏內側車道
  curve.add(new THREE.LineCurve3(P(-lane + CR, lane), P(lane - CR, lane)));
  curve.add(new THREE.QuadraticBezierCurve3(P(lane - CR, lane), P(lane, lane), P(lane, lane - CR)));
  curve.add(new THREE.LineCurve3(P(lane, lane - CR), P(lane, -lane + CR)));
  curve.add(new THREE.QuadraticBezierCurve3(P(lane, -lane + CR), P(lane, -lane), P(lane - CR, -lane)));
  curve.add(new THREE.LineCurve3(P(lane - CR, -lane), P(-lane + CR, -lane)));
  curve.add(new THREE.QuadraticBezierCurve3(P(-lane + CR, -lane), P(-lane, -lane), P(-lane, -lane + CR)));
  curve.add(new THREE.LineCurve3(P(-lane, -lane + CR), P(-lane, lane - CR)));
  curve.add(new THREE.QuadraticBezierCurve3(P(-lane, lane - CR), P(-lane, lane), P(-lane + CR, lane)));
  const total = curve.getLength();
  const gateU = (lane - CR - 0 + 0) / total; // 校門在第一段中點附近 (x=0)
  const gateStop = (lane - CR) / total;
  let u = 0.92, wait = 0, speed = 9, honk = 0;
  const tan = new THREE.Vector3();
  world.update.push((dt) => {
    const nearGate = Math.abs(((u - gateStop + 1) % 1)) < 0.004;
    if (nearGate && wait <= 0 && !world.busWaited) { wait = 5; world.busWaited = true; world.gate?.set(true); setTimeout(() => world.gate?.set(false), 6500); }
    if (!nearGate) world.busWaited = false;
    if (wait > 0) { wait -= dt; } else {
      u = (u + speed * dt / total) % 1;
    }
    const pnt = curve.getPointAt(u); curve.getTangentAt(u, tan);
    bus.position.copy(pnt);
    bus.rotation.y = Math.atan2(tan.x, tan.z);
    if (wait <= 0) for (const w of bus.userData.wheels) w.rotation.x += speed * dt / 0.5;
  });
  world.onNight(n => { bus.userData.lightM.emissiveIntensity = n * 3; });
  const busUnit = data.units.find(u => u.name.includes('專車'));
  world.pick(bus, {
    hover: '學生專車：點一下按喇叭',
    onPick: () => { world.sound.play('horn'); if (busUnit) world.hud.showUnit(busUnit); else world.hud.toast('🚌 學生專車行駛中'); },
  });
  world.movers.push({ obj: bus, color: '#e67e22', size: 4 });
  world.bus = bus;
  void gateU; void RR;

  /* ---- 停車場 ---- */
  const lotTex = canvasTex(512, 160, (c, w, h) => {
    c.fillStyle = '#4a4f54'; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#eee'; c.lineWidth = 3;
    for (let i = 0; i <= 12; i++) { c.beginPath(); c.moveTo(i * w / 12, 0); c.lineTo(i * w / 12, h * 0.42); c.stroke(); c.beginPath(); c.moveTo(i * w / 12, h); c.lineTo(i * w / 12, h * 0.58); c.stroke(); }
  });
  const lot = new THREE.Mesh(new THREE.PlaneGeometry(40, 14), new THREE.MeshStandardMaterial({ map: lotTex }));
  lot.rotation.x = -Math.PI / 2; lot.position.set(-50, 0.04, 89); lot.receiveShadow = true; scene.add(lot);
  world.occupied.push({ x1: -70, z1: 82, x2: -30, z2: 96 });
  world.mapShapes.push({ type: 'rect', x: -50, z: 89, w: 40, d: 14, color: '#4a4f54' });
  const carCols = ['#c0392b', '#ecf0f1', '#2c3e50', '#7f8c8d', '#2980b9', '#f1c40f', '#ffffff', '#16a085'];
  for (let i = 0; i < 12; i++) {
    if (i % 4 === 3) continue;
    const car = makeCar(carCols[i % carCols.length]);
    const j = (i % 6) * 2 + (i < 6 ? 0 : 1);
    car.position.set(-70 + 40 / 12 * (j + 0.5), 0, i < 6 ? 85 : 93);
    if (i >= 6) car.rotation.y = Math.PI;
    scene.add(car);
  }

  /* ---- 巡邏電動車：繞廣場 ---- */
  const cart = new THREE.Group();
  cart.add(box(1.5, 0.6, 2.6, mat('#ffffff'), 0, 0.6, 0), box(1.5, 0.08, 2.4, mat('#27ae60'), 0, 2.2, 0));
  for (const [x, z] of [[-0.65, 1], [0.65, 1], [-0.65, -1], [0.65, -1]]) cart.add(box(0.06, 1.3, 0.06, mat('#888'), x, 1.5, z, false));
  const wheelsC = [];
  for (const [x, z] of [[-0.75, 0.85], [0.75, 0.85], [-0.75, -0.85], [0.75, -0.85]]) { const w = wheel(); w.scale.setScalar(0.6); w.position.set(x, 0.3, z); cart.add(w); wheelsC.push(w); }
  const driver = world.makePerson ? world.makePerson({ shirt: '#27ae60', pants: '#333' }) : null;
  if (driver) { driver.position.set(-0.35, -0.3, 0.2); driver.scale.setScalar(0.85); cart.add(driver); }
  scene.add(cart);
  let ca = 0;
  world.update.push((dt) => {
    ca += dt * 0.12;
    const r = 21;
    cart.position.set(Math.cos(ca) * r, 0, 18 + Math.sin(ca) * r);
    cart.rotation.y = -ca;
    for (const w of wheelsC) w.rotation.x += dt * 4;
  });
  world.pick(cart, { hover: '校園巡邏車', onPick: () => { world.sound.play('beep'); world.hud.toast('🛺 校園巡邏中，注意安全！'); } });
  world.movers.push({ obj: cart, color: '#27ae60', size: 2.5 });

  /* ---- 無人機：掛著消息橫幅在校園上空巡航 ---- */
  const drone = makeDrone(); scene.add(drone);
  const feats = data.items.slice(0, 12);
  let fi = 0;
  const drawBanner = (c, w, h) => {
    const n = feats[fi % feats.length];
    c.fillStyle = '#fffdf3'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#e63946'; c.fillRect(0, 0, 18, h); c.fillRect(w - 18, 0, 18, h);
    c.fillStyle = '#e63946'; c.font = `bold 40px ${FONT}`; c.textBaseline = 'top';
    c.fillText(`NEWS ${shortDate(n.date)}・${n.unitName}`, 40, 20);
    c.fillStyle = '#14302a'; c.font = `bold 52px ${FONT}`;
    wrapText(c, n.title, w - 80, 2).forEach((l, i) => c.fillText(l, 40, 84 + i * 64));
  };
  const bTex = canvasTex(1024, 240, drawBanner);
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(8, 1.875), new THREE.MeshStandardMaterial({ map: bTex, side: THREE.DoubleSide, emissiveMap: bTex, emissive: '#fff', emissiveIntensity: 0.2 }));
  banner.position.set(0, -2.3, 0); drone.add(banner);
  for (const s of [-1, 1]) drone.add(box(0.03, 1.6, 0.03, mat('#444'), s * 3.6, -1.0, 0, false));
  world.onNight(n => { banner.material.emissiveIntensity = 0.2 + n * 0.6; });
  let bt = 0;
  const prev = new THREE.Vector3();
  world.update.push((dt, t) => {
    const a = t * 0.07;
    prev.copy(drone.position);
    drone.position.set(Math.sin(a) * 70, 34 + Math.sin(t * 0.8) * 1.5, Math.sin(a * 2) * 45);
    const dx = drone.position.x - prev.x, dz = drone.position.z - prev.z;
    if (Math.abs(dx) + Math.abs(dz) > 1e-4) drone.rotation.y = Math.atan2(dx, dz) + Math.PI / 2;
    for (const r of drone.userData.rotors) r.rotation.y += dt * 40;
    drone.userData.led.visible = Math.sin(t * 6) > 0;
    bt += dt; if (bt > 9) { bt = 0; fi++; bTex.userData.redraw(drawBanner); }
  });
  world.pick(drone, { hover: '空拍無人機：點一下看橫幅消息', onPick: () => { world.sound.play('click'); world.hud.showNews(feats[fi % feats.length]); } });
  world.movers.push({ obj: drone, color: '#e63946', size: 3 });
  world.drone = drone;
}
