// 消息相關的 3D 顯示：各處室看板、廣場 LED 大螢幕＋跑馬燈、30 天時間軸、體育館計分板
import * as THREE from 'three';
import { mat, box, cyl, canvasTex, wrapText, roundRect, label, FONT, isMobile } from './util.js';
import { shortDate, weekday, catColor } from './data.js';

// 各區看板排列的起訖點與朝向（rot = 看板正面的 Y 旋轉）
const ROWS = {
  academic: { a: [-42, -44], b: [-42, 6], rot: Math.PI / 2 },
  student: { a: [34, -36], b: [34, 6], rot: -Math.PI / 2 },
  admin: { a: [-21, -40], b: [21, -40], rot: 0 },
  library: { a: [-72, -62], b: [-38, -62], rot: 0 },
  care: { a: [44, -62], b: [72, -62], rot: 0 },
};

function drawBoard(ctx, w, h, unit, zone, page, pages, items) {
  ctx.fillStyle = '#fdfcf7'; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = zone.color; ctx.fillRect(0, 0, w, 118);
  ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(0, 112, w, 6);
  ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle';
  ctx.font = `bold 58px ${FONT}`; ctx.fillText(unit.name, 34, 62);
  ctx.font = `bold 34px ${FONT}`; ctx.textAlign = 'right';
  ctx.fillText(`${unit.count} 則`, w - 34, 44);
  ctx.font = `26px ${FONT}`; ctx.fillText(zone.office, w - 34, 86);
  ctx.textAlign = 'left';
  items.forEach((n, i) => {
    const y = 140 + i * 92;
    ctx.fillStyle = i % 2 ? '#f3f0e6' : '#fdfcf7'; ctx.fillRect(0, y, w, 92);
    ctx.fillStyle = catColor(n.attrName); roundRect(ctx, 24, y + 14, 108, 34, 8); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = `bold 22px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText(n.attrName, 78, y + 31); ctx.textAlign = 'left';
    ctx.fillStyle = '#7a756b'; ctx.font = `24px ${FONT}`; ctx.fillText(shortDate(n.date) + (n.top ? ' 📌' : ''), 28, y + 70);
    ctx.fillStyle = '#1d2a24'; ctx.font = `bold 31px ${FONT}`;
    const ls = wrapText(ctx, n.title, w - 190, 2);
    ls.forEach((l, k) => ctx.fillText(l, 152, y + (ls.length === 1 ? 46 : 28 + k * 38)));
  });
  ctx.fillStyle = '#9b958a'; ctx.font = `24px ${FONT}`; ctx.textAlign = 'right';
  ctx.fillText(`第 ${page + 1}/${pages} 頁・點看板看全部`, w - 26, h - 22); ctx.textAlign = 'left';
}

function kiosk(unit, zone, world) {
  const g = new THREE.Group();
  const postM = mat('#3a3f45', { metalness: 0.5, roughness: 0.4 });
  g.add(box(0.22, 5.4, 0.22, postM, -3.25, 2.7, -0.15), box(0.22, 5.4, 0.22, postM, 3.25, 2.7, -0.15));
  g.add(box(7.3, 0.25, 1.6, mat(zone.color), 0, 5.5, 0.15));
  g.add(box(7.0, 4.3, 0.22, mat('#2b2f33'), 0, 3.15, -0.15));
  const per = 5;
  const pages = Math.max(1, Math.ceil(unit.items.length / per));
  let page = 0;
  const tex = canvasTex(1024, 640, (c, w, h) => drawBoard(c, w, h, unit, zone, 0, pages, unit.items.slice(0, per)));
  const face = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 4.125), new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#fff', emissiveIntensity: 0.12, roughness: 0.6 }));
  face.position.set(0, 3.15, -0.03);
  g.add(face);
  world.onNight(n => { face.material.emissiveIntensity = 0.12 + n * 0.55; });
  // 背面
  const backTex = canvasTex(512, 320, (c, w, h) => {
    c.fillStyle = zone.color; c.fillRect(0, 0, w, h);
    c.fillStyle = '#fff'; c.font = `bold 64px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(unit.name, w / 2, h / 2 - 20); c.font = `32px ${FONT}`; c.fillText(`${unit.count} 則消息`, w / 2, h / 2 + 50);
  });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 4.125), new THREE.MeshStandardMaterial({ map: backTex }));
  back.position.set(0, 3.15, -0.27); back.rotation.y = Math.PI; g.add(back);
  // 頂上的數字球
  const badge = label(String(unit.count), { size: 1.1, bg: zone.color, font: 48 });
  badge.position.set(2.9, 6.3, 0.2); g.add(badge);
  if (pages > 1) {
    const timer = { t: 4 + Math.random() * 6 };
    world.update.push((dt) => {
      timer.t -= dt;
      if (timer.t > 0) return;
      timer.t = 7;
      world.gsap.to(face.scale, {
        y: 0.02, duration: 0.25, ease: 'power2.in', onComplete() {
          page = (page + 1) % pages;
          tex.userData.redraw((c, w, h) => drawBoard(c, w, h, unit, zone, page, pages, unit.items.slice(page * per, page * per + per)));
          world.gsap.to(face.scale, { y: 1, duration: 0.3, ease: 'back.out(2)' });
        },
      });
    });
  }
  world.pick(g, { hover: `${unit.name}：${unit.count} 則（點看全部）`, onPick: () => { world.sound.play('click'); world.hud.showUnit(unit); } });
  return g;
}

export function buildBoards(world) {
  const { scene, data } = world;
  world.unitAnchors = {};
  world.zoneStations = {};
  world.zoneBoards = {};

  for (const zone of data.zones) {
    const row = ROWS[zone.id];
    const A = new THREE.Vector2(...row.a), Bv = new THREE.Vector2(...row.b);
    const len = A.distanceTo(Bv);
    const slots = Math.max(1, Math.floor(len / 7.6) + 1);
    let units = zone.units.slice();
    if (!units.length) continue;
    if (units.length > slots) {
      const rest = units.slice(slots - 1);
      const items = rest.flatMap(u => u.items).sort((a, b) => b.date.localeCompare(a.date));
      units = units.slice(0, slots - 1).concat([{ name: `其他 ${rest.length} 個單位`, count: items.length, zone, items, merged: rest }]);
    }
    const n = units.length;
    const used = Math.min(len, (n - 1) * 8);
    const mid = A.clone().add(Bv).multiplyScalar(0.5);
    const dir = Bv.clone().sub(A).normalize();
    const facing = new THREE.Vector3(Math.sin(row.rot), 0, Math.cos(row.rot));
    units.forEach((u, i) => {
      const off = n === 1 ? 0 : -used / 2 + used * i / (n - 1);
      const p = mid.clone().add(dir.clone().multiplyScalar(off));
      const k = kiosk(u, zone, world);
      k.position.set(p.x, 0, p.y); k.rotation.y = row.rot;
      scene.add(k);
      world.occupied.push({ x1: p.x - 3.8, z1: p.y - 3.8, x2: p.x + 3.8, z2: p.y + 3.8 });
      // 看板前方 14 公尺留空（不種樹），鏡頭才看得到
      const fx = p.x + facing.x * 14, fz = p.y + facing.z * 14;
      world.occupied.push({ x1: Math.min(p.x, fx) - 4, z1: Math.min(p.y, fz) - 4, x2: Math.max(p.x, fx) + 4, z2: Math.max(p.y, fz) + 4 });
      const target = new THREE.Vector3(p.x, 3.2, p.y);
      const anchor = { target, pos: target.clone().add(facing.clone().multiplyScalar(11)).add(new THREE.Vector3(0, 2.2, 0)) };
      world.unitAnchors[u.name] = anchor;
      for (const m of u.merged || []) world.unitAnchors[m.name] = anchor;
      world.mapShapes.push({ type: 'dot', x: p.x, z: p.y, r: 2, color: zone.color });
    });
    const target = new THREE.Vector3(mid.x, 3, mid.y);
    world.zoneStations[zone.id] = {
      target,
      pos: target.clone().add(facing.clone().multiplyScalar(Math.max(20, used * 1.05))).add(new THREE.Vector3(dir.x * 4, 9, dir.y * 4)),
    };
  }

  buildLedScreen(world);
  buildTimeline(world);
  buildScoreboard(world);
}

/* ---------- 廣場 LED 大螢幕 ---------- */
function buildLedScreen(world) {
  const { scene, data } = world;
  const g = new THREE.Group();
  const frameM = mat('#24292e', { metalness: 0.5, roughness: 0.4 });
  g.add(box(0.8, 14.5, 0.8, frameM, -12, 7.25, -0.6), box(0.8, 14.5, 0.8, frameM, 12, 7.25, -0.6));
  g.add(box(27.4, 10.4, 0.6, frameM, 0, 9.4, -0.2));
  const W = 2048, H = 720;
  let featured = 0;
  const feats = data.pinned.length ? data.pinned : data.items.slice(0, 8);
  const draw = (c, w, h) => {
    const grd = c.createLinearGradient(0, 0, w, h); grd.addColorStop(0, '#04160f'); grd.addColorStop(1, '#0b2c3f');
    c.fillStyle = grd; c.fillRect(0, 0, w, h);
    c.fillStyle = '#3ddc97'; c.font = `bold 66px ${FONT}`; c.textBaseline = 'top'; c.fillText('梅高消息 LIVE', 50, 34);
    c.fillStyle = '#9fc7b8'; c.font = `34px ${FONT}`;
    c.fillText(`${data.from.replaceAll('-', '/')} – ${data.to.replaceAll('-', '/')}　最近 30 天`, 50, 116);
    const kp = [['總則數', data.items.length], ['總點閱', data.totalClicks.toLocaleString()], ['發布單位', data.units.length], ['置頂', data.pinned.length]];
    kp.forEach(([k, v], i) => {
      const x = 50 + i * 230;
      c.fillStyle = 'rgba(255,255,255,.07)'; roundRect(c, x, 180, 210, 130, 16); c.fill();
      c.fillStyle = '#ffd166'; c.font = `bold 60px ${FONT}`; c.fillText(String(v), x + 18, 196);
      c.fillStyle = '#9fc7b8'; c.font = `28px ${FONT}`; c.fillText(k, x + 18, 266);
    });
    // 每日長條
    const max = Math.max(...data.days.map(d => d.items.length), 1);
    const bw = 880 / data.days.length;
    c.fillStyle = '#9fc7b8'; c.font = `26px ${FONT}`; c.fillText('每日則數', 50, 340);
    data.days.forEach((d, i) => {
      const hgt = d.items.length / max * 220;
      c.fillStyle = d.key === data.latestDay.key ? '#ffd166' : '#3ddc97';
      c.fillRect(50 + i * bw, 610 - hgt, bw - 4, hgt);
    });
    c.fillStyle = '#6f8f84'; c.font = `22px ${FONT}`; c.fillText(shortDate(data.from), 50, 622); c.textAlign = 'right'; c.fillText(shortDate(data.to), 930, 622); c.textAlign = 'left';
    // 右側焦點消息
    const n = feats[featured % feats.length];
    c.fillStyle = 'rgba(255,255,255,.06)'; roundRect(c, 1000, 34, 1000, 590, 24); c.fill();
    c.fillStyle = '#ffd166'; c.font = `bold 34px ${FONT}`; c.fillText(data.pinned.length ? '📌 置頂焦點' : '最新消息', 1040, 64);
    c.fillStyle = '#9fc7b8'; c.font = `30px ${FONT}`; c.fillText(`${n.date.replaceAll('-', '/')}（${weekday(n.date)}）・${n.unitName}・${n.attrName}`, 1040, 120);
    c.fillStyle = '#ffffff'; c.font = `bold 54px ${FONT}`;
    wrapText(c, n.title, 920, 5).forEach((l, i) => c.fillText(l, 1040, 186 + i * 72));
    c.fillStyle = '#6f8f84'; c.font = `26px ${FONT}`; c.fillText(`點閱 ${n.clicks}　　${(featured % feats.length) + 1}/${feats.length}`, 1040, 570);
  };
  const tex = canvasTex(W, H, draw);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(26, 26 * H / W), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  screen.position.set(0, 10, 0.12); g.add(screen);
  let tt = 0;
  world.update.push((dt) => {
    tt += dt;
    if (tt > 8) { tt = 0; featured++; tex.userData.redraw(draw); }
  });
  world.led = { current: () => feats[featured % feats.length] };
  // 跑馬燈條
  const TW = isMobile ? 4096 : 8192;
  const tickTex = canvasTex(TW, 96, (c, w, h) => {
    c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
    c.font = `bold 54px ${FONT}`; c.textBaseline = 'middle';
    let x = 20;
    for (const n of data.items) {
      const s = `【${n.unitName}】${n.title}`;
      const wd = c.measureText(s).width;
      if (x + wd > w - 20) break;
      c.fillStyle = '#ffd166'; c.fillText('◆', x, h / 2); x += 60;
      c.fillStyle = '#ff9f43'; c.fillText(s, x, h / 2); x += wd + 60;
    }
  }, { anisotropy: 4 });
  tickTex.wrapS = THREE.RepeatWrapping;
  const tickAspect = 26 / 1.1, texAspect = TW / 96;
  tickTex.repeat.x = tickAspect / texAspect;
  const ticker = new THREE.Mesh(new THREE.PlaneGeometry(26, 1.1), new THREE.MeshBasicMaterial({ map: tickTex, toneMapped: false }));
  ticker.position.set(0, 4.15, 0.12); g.add(ticker);
  world.update.push((dt) => { tickTex.offset.x = (tickTex.offset.x + dt * 0.012) % 1; });
  g.position.set(0, 0, -7);
  world.scene.add(g);
  world.occupied.push({ x1: -13, z1: -8, x2: 13, z2: -6 });
  world.pick(g, { hover: 'LED 大螢幕：點一下看焦點消息', onPick: () => { world.sound.play('click'); world.hud.showNews(world.led.current()); } });
  world.mapShapes.push({ type: 'rect', x: 0, z: -7, w: 26, d: 1.4, color: '#3ddc97' });
}

/* ---------- 30 天時間軸（每一則消息＝一塊方塊） ---------- */
function buildTimeline(world) {
  const { scene, data } = world;
  const g = new THREE.Group();
  const X0 = 15, Z = 74, SP = 2.0;
  const days = data.days;
  const width = days.length * SP;
  const max = Math.max(...days.map(d => d.items.length), 1);
  const BH = 0.46, GAP = 0.06;
  // 底座與日期
  const baseTex = canvasTex(4096, 160, (c, w, h) => {
    c.fillStyle = '#2a3a35'; c.fillRect(0, 0, w, h);
    days.forEach((d, i) => {
      const x = (i + 0.5) / days.length * w;
      const wk = d.date.getDay();
      if (wk === 0 || wk === 6) { c.fillStyle = '#3c4f49'; c.fillRect(i / days.length * w + 2, 0, w / days.length - 4, h); }
      c.fillStyle = wk === 0 || wk === 6 ? '#ffb4a2' : '#e8f1ec';
      c.font = `bold 44px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(shortDate(d.key), x, 58);
      c.font = `30px ${FONT}`; c.fillStyle = '#9fc7b8'; c.fillText(weekday(d.key) + '・' + d.items.length, x, 118);
    });
  });
  const base = new THREE.Mesh(new THREE.BoxGeometry(width + 1, 1.2, 2.2), [mat('#2a3a35'), mat('#2a3a35'), mat('#33463f'), mat('#2a3a35'), new THREE.MeshStandardMaterial({ map: baseTex }), mat('#2a3a35')]);
  base.position.set(X0 + width / 2 - SP / 2, 0.6, Z); base.castShadow = base.receiveShadow = true; g.add(base);
  // 背板格線
  const unitsH = Math.ceil(max / 5) * 5;
  const wallH = unitsH * (BH + GAP) + 2;
  const gridTex = canvasTex(2048, 512, (c, w, h) => {
    c.fillStyle = '#e9efe9'; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#b8c7bf'; c.lineWidth = 2; c.fillStyle = '#5b6f66'; c.font = `bold 26px ${FONT}`;
    for (let v = 0; v <= unitsH; v += 5) {
      const y = h - (1.2 + v * (BH + GAP)) / wallH * h;
      c.beginPath(); c.moveTo(60, y); c.lineTo(w, y); c.stroke();
      c.fillText(String(v), 10, y - 4);
    }
  });
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(width + 3, wallH), new THREE.MeshStandardMaterial({ map: gridTex, roughness: 0.9 }));
  wall.position.set(X0 + width / 2 - SP / 2 - 1, wallH / 2, Z - 1.3); wall.receiveShadow = true; g.add(wall);
  g.add(box(width + 3.4, wallH + 0.4, 0.3, mat('#2a3a35'), X0 + width / 2 - SP / 2 - 1, wallH / 2, Z - 1.5));
  // 方塊
  const all = [];
  days.forEach((d, i) => d.items.slice().reverse().forEach((n, k) => all.push({ n, i, k })));
  const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(1.55, BH, 1.15), new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.1 }), Math.max(1, all.length));
  const o = new THREE.Object3D();
  const color = new THREE.Color();
  const baseColors = [];
  all.forEach(({ n, i, k }, idx) => {
    o.position.set(X0 + i * SP, 1.2 + BH / 2 + k * (BH + GAP), Z);
    o.updateMatrix(); inst.setMatrixAt(idx, o.matrix);
    color.set(catColor(n.attrName));
    if (n.top) color.offsetHSL(0, 0, 0.12);
    baseColors.push(color.clone());
    inst.setColorAt(idx, color);
  });
  inst.castShadow = true; inst.receiveShadow = true;
  inst.instanceMatrix.needsUpdate = true;
  g.add(inst);
  // 最多那天的標記
  const peak = days.reduce((a, d) => d.items.length > a.items.length ? d : a, days[0]);
  const peakI = days.indexOf(peak);
  const peakL = label(`最多：${shortDate(peak.key)} ${peak.items.length} 則`, { size: 1.2, bg: '#c0392b' });
  peakL.position.set(X0 + peakI * SP, 1.2 + peak.items.length * (BH + GAP) + 1.4, Z); g.add(peakL);
  const title = label('30 天消息時間軸・每一塊方塊＝一則消息', { size: 2, border: '#3ddc97', maxW: 1600, lines: 1 });
  title.position.set(X0 + width / 2, wallH + 2.2, Z - 1); g.add(title);
  // 類別圖例
  data.categories.forEach((c, i) => {
    const l = label(`${c.name} ${c.count}`, { size: 0.9, bg: c.color, font: 40 });
    l.position.set(X0 + i * 6.2 + 2, wallH + 0.6, Z - 1); g.add(l);
  });
  scene.add(g);
  world.occupied.push({ x1: X0 - 3, z1: Z - 2, x2: X0 + width + 1, z2: Z + 1.5 });
  world.occupied.push({ x1: X0 - 3, z1: Z, x2: X0 + width + 1, z2: Z + 20 }); // 觀賞區不種樹
  world.mapShapes.push({ type: 'rect', x: X0 + width / 2 - 1, z: Z, w: width + 1, d: 2.2, color: '#ffd166' });

  // 選取標記（倒三角）
  const marker = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.1, 4), new THREE.MeshBasicMaterial({ color: '#ffd166' }));
  marker.rotation.x = Math.PI; marker.visible = false; g.add(marker);
  let hoverIdx = -1, selIdx = -1;
  const paint = (idx, c) => { if (idx < 0) return; inst.setColorAt(idx, c); inst.instanceColor.needsUpdate = true; };
  const white = new THREE.Color('#ffffff'), gold = new THREE.Color('#ffd166');
  const select = (idx) => {
    if (selIdx >= 0) paint(selIdx, baseColors[selIdx]);
    selIdx = idx; paint(idx, gold);
    const { i, k } = all[idx];
    marker.position.set(X0 + i * SP, 1.2 + (k + 1) * (BH + GAP) + 1.2, Z); marker.visible = true;
  };
  world.update.push((dt, t) => { if (marker.visible) { marker.position.y += Math.sin(t * 4) * 0.01; marker.rotation.y += dt * 2; } });
  world.pick(inst, {
    hover: (hit) => {
      const it = all[hit.instanceId]; if (!it) return '';
      if (hoverIdx !== hit.instanceId) { if (hoverIdx >= 0 && hoverIdx !== selIdx) paint(hoverIdx, baseColors[hoverIdx]); hoverIdx = hit.instanceId; if (hoverIdx !== selIdx) paint(hoverIdx, white); }
      return `${shortDate(it.n.date)}【${it.n.unitName}】${it.n.title}`;
    },
    onLeave: () => { if (hoverIdx >= 0 && hoverIdx !== selIdx) paint(hoverIdx, baseColors[hoverIdx]); hoverIdx = -1; },
    onPick: (hit) => { const it = all[hit.instanceId]; if (!it) return; select(hit.instanceId); world.sound.play('blip', it.k); world.hud.showNews(it.n, { fromTimeline: true }); },
  });
  const colPos = (i, k = 0) => new THREE.Vector3(X0 + i * SP, 1.2 + k * (BH + GAP), Z);
  world.timeline = {
    station: { target: new THREE.Vector3(X0 + width / 2 + 6, 5, Z), pos: new THREE.Vector3(X0 + 2, 15, Z + 22) },
    focusNews(id) {
      const idx = all.findIndex(a => a.n.id === id); if (idx < 0) return null;
      select(idx);
      const p = colPos(all[idx].i, all[idx].k);
      return { target: p, pos: p.clone().add(new THREE.Vector3(3, 2.5, 11)) };
    },
    focusDay(key) {
      const i = days.findIndex(d => d.key === key); if (i < 0) return null;
      const n = days[i].items.length;
      if (n) { const idx = all.findIndex(a => a.i === i && a.k === n - 1); if (idx >= 0) select(idx); }
      const p = colPos(i, n / 2);
      return { target: p, pos: p.clone().add(new THREE.Vector3(2, 3 + n * 0.15, 13 + n * 0.3)) };
    },
    peak,
  };
}

/* ---------- 體育館計分板 ---------- */
function buildScoreboard(world) {
  const { data } = world;
  const zone = data.zones.find(z => z.id === 'student');
  let goals = 0, shots = 0;
  const draw = (c, w, h) => {
    c.fillStyle = '#111'; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#f2994a'; c.lineWidth = 8; c.strokeRect(6, 6, w - 12, h - 12);
    c.fillStyle = '#f2994a'; c.font = `bold 54px ${FONT}`; c.textBaseline = 'top'; c.fillText('學務活動中心・消息計分板', 36, 26);
    const now = new Date();
    c.fillStyle = '#ff4d4d'; c.font = `bold 60px Consolas, monospace`; c.textAlign = 'right';
    c.fillText(now.toTimeString().slice(0, 5), w - 36, 24); c.textAlign = 'left';
    zone.units.slice(0, 6).forEach((u, i) => {
      const x = 36 + (i % 3) * 420, y = 120 + (i / 3 | 0) * 150;
      c.fillStyle = '#ddd'; c.font = `34px ${FONT}`; c.fillText(u.name, x, y);
      c.fillStyle = '#ffd166'; c.font = `bold 78px Consolas, monospace`; c.fillText(String(u.count).padStart(2, '0'), x, y + 44);
    });
    c.fillStyle = '#3ddc97'; c.font = `bold 40px ${FONT}`;
    c.fillText(`🏀 投籃 ${shots}　進球 ${goals}`, 36, h - 70);
  };
  const tex = canvasTex(1300, 460, draw);
  const sb = new THREE.Group();
  sb.add(box(14.6, 5.4, 0.5, mat('#222'), 0, 0, -0.3));
  const face = new THREE.Mesh(new THREE.PlaneGeometry(14, 14 * 460 / 1300), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  sb.add(face);
  sb.position.set(44.6, 8.2, -14); sb.rotation.y = -Math.PI / 2;
  world.scene.add(sb);
  let tm = 0;
  world.update.push((dt) => { tm += dt; if (tm > 20) { tm = 0; tex.userData.redraw(draw); } });
  world.scoreboard = {
    shot() { shots++; tex.userData.redraw(draw); },
    goal() { goals++; tex.userData.redraw(draw); world.hud.toast('🏀 進球！'); world.sound.play('cheer'); },
  };
  world.pick(sb, { hover: '計分板：學務處各組消息則數', onPick: () => world.hud.showZone(zone) });
}
