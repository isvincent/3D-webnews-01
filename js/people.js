// 人物：走動的學生與老師、操場跑步的學生、各區導覽員、籃球場球員。點人物會轉身揮手並說出一則消息。
import * as THREE from 'three';
import { mat, label, rand, isMobile } from './util.js';
import { shortDate } from './data.js';

const R = rand(7);
const G = {
  leg: new THREE.BoxGeometry(0.17, 0.82, 0.19).translate(0, -0.41, 0),
  shoe: new THREE.BoxGeometry(0.19, 0.1, 0.3).translate(0, -0.86, 0.05),
  torso: new THREE.BoxGeometry(0.46, 0.62, 0.26),
  skirt: new THREE.CylinderGeometry(0.2, 0.32, 0.42, 10),
  arm: new THREE.BoxGeometry(0.12, 0.6, 0.14).translate(0, -0.3, 0),
  hand: new THREE.SphereGeometry(0.075, 8, 6).translate(0, -0.64, 0),
  head: new THREE.SphereGeometry(0.17, 16, 12),
  hair: new THREE.SphereGeometry(0.185, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
  longHair: new THREE.BoxGeometry(0.3, 0.4, 0.1),
  pack: new THREE.BoxGeometry(0.34, 0.42, 0.16),
  eye: new THREE.SphereGeometry(0.022, 6, 4),
  tag: new THREE.BoxGeometry(0.16, 0.1, 0.02),
};
const SKIN = ['#f1c9a5', '#e0ac85', '#c98e68', '#f6d3b5'];
const HAIR = ['#1f1a17', '#3b2a20', '#2a2a2a', '#5a3b28'];

export function makePerson({ shirt = '#ffffff', pants = '#24476b', skirt = false, pack = null, hairLong = false, vest = null } = {}) {
  const p = new THREE.Group();
  const skinM = mat(SKIN[R() * SKIN.length | 0]), hairM = mat(HAIR[R() * HAIR.length | 0]);
  const shirtM = mat(vest || shirt), pantsM = mat(pants), shoeM = mat('#2b2b2b');
  const legs = [];
  for (const s of [-1, 1]) {
    const leg = new THREE.Group();
    const l = new THREE.Mesh(G.leg, skirt ? skinM : pantsM); l.castShadow = true;
    leg.add(l, new THREE.Mesh(G.shoe, shoeM));
    leg.position.set(s * 0.12, 0.9, 0); p.add(leg); legs.push(leg);
  }
  if (skirt) { const sk = new THREE.Mesh(G.skirt, pantsM); sk.position.y = 0.82; p.add(sk); }
  const torso = new THREE.Mesh(G.torso, shirtM); torso.position.y = 1.2; torso.castShadow = true; p.add(torso);
  if (vest) { const inner = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.5, 0.02), mat(shirt)); inner.position.set(0, 1.22, 0.135); p.add(inner); }
  const arms = [];
  for (const s of [-1, 1]) {
    const arm = new THREE.Group();
    arm.add(new THREE.Mesh(G.arm, shirtM), new THREE.Mesh(G.hand, skinM));
    arm.position.set(s * 0.3, 1.47, 0); p.add(arm); arms.push(arm);
  }
  const head = new THREE.Group(); head.position.y = 1.72;
  const h = new THREE.Mesh(G.head, skinM); h.castShadow = true; head.add(h);
  const hair = new THREE.Mesh(G.hair, hairM); hair.position.set(0, 0.02, -0.01); hair.rotation.x = -0.25; head.add(hair);
  if (hairLong) { const lh = new THREE.Mesh(G.longHair, hairM); lh.position.set(0, -0.12, -0.13); head.add(lh); }
  for (const s of [-1, 1]) { const e = new THREE.Mesh(G.eye, mat('#111')); e.position.set(s * 0.06, 0.02, 0.155); head.add(e); }
  p.add(head);
  if (pack) { const b = new THREE.Mesh(G.pack, mat(pack)); b.position.set(0, 1.22, -0.22); b.castShadow = true; p.add(b); }
  p.userData.rig = { legs, arms, head };
  return p;
}

function animateWalk(rig, phase, amt) {
  const s = Math.sin(phase) * amt;
  rig.legs[0].rotation.x = s; rig.legs[1].rotation.x = -s;
  rig.arms[0].rotation.x = -s * 0.8; rig.arms[1].rotation.x = s * 0.8;
}

export function buildPeople(world) {
  const { scene, data } = world;
  const people = [];
  const uniforms = [
    { shirt: '#ffffff', pants: '#1f3b5c', pack: '#c0392b' },
    { shirt: '#ffffff', pants: '#1f3b5c', skirt: true, hairLong: true, pack: '#2c3e50' },
    { shirt: '#e8f0f7', pants: '#2e4a3d', pack: '#f39c12' },
    { shirt: '#ffffff', pants: '#3b3b3b', skirt: true, hairLong: true, pack: '#8e44ad' },
    { shirt: '#2f6fb5', pants: '#2b2b2b' },                 // 體育服
    { shirt: '#7d5a44', pants: '#3a3a3a' },                 // 老師
    { shirt: '#d9e4dd', pants: '#555', hairLong: true },    // 老師
  ];

  // 走動路線（來回）
  const paths = [
    [[-4, 100], [-4, 46], [-18, 36], [-27, 3], [-36, 3], [-36, -46]],
    [[4, 100], [4, 46], [18, 36], [27, 3], [29, 3], [29, -34]],
    [[-26, -34], [26, -34]],
    [[-70, -55], [-12, -55]],
    [[10, -55], [72, -55]],
    [[14, 84], [76, 84]],
    [[4, 60], [30, 48], [46, 40]],
    [[-8, 33], [-8, 98]],
  ];
  const circle = []; for (let i = 0; i <= 24; i++) { const a = i / 24 * Math.PI * 2; circle.push([Math.cos(a) * 13, 18 + Math.sin(a) * 13]); }
  paths.push(circle);
  const perPath = isMobile ? 1 : 2;
  let ni = 0;
  paths.forEach((pts, pi) => {
    const pathV = pts.map(([x, z]) => new THREE.Vector3(x, 0, z));
    const lens = []; let total = 0;
    for (let i = 1; i < pathV.length; i++) { const l = pathV[i].distanceTo(pathV[i - 1]); lens.push(l); total += l; }
    const loop = pi === paths.length - 1;
    for (let k = 0; k < perPath + (pi < 2 ? 1 : 0); k++) {
      const look = uniforms[(pi * 3 + k) % uniforms.length];
      const p = makePerson(look);
      p.scale.setScalar(0.95 + R() * 0.12);
      scene.add(p);
      const news = data.items[(ni++ * 7) % data.items.length];
      const st = { p, kind: 'walker', pathV, lens, total, loop, d: R() * total, dir: R() < 0.5 ? 1 : -1, speed: 1.1 + R() * 0.5, phase: R() * 6, stop: 0, news };
      people.push(st);
      world.pick(p, { hover: '同學：點一下聊聊', onPick: () => talk(st, `我剛看到：${news.title}`, news) });
    }
  });

  // 操場跑步
  const runners = [];
  for (let i = 0; i < (isMobile ? 3 : 6); i++) {
    const p = makePerson({ shirt: ['#e74c3c', '#2f6fb5', '#f1c40f', '#27ae60', '#ffffff', '#9b59b6'][i], pants: '#222', hairLong: i % 2 === 1 });
    scene.add(p);
    const st = { p, kind: 'runner', lane: i % 4, s: R() * 140, speed: 4 + R() * 1.5, phase: R() * 6 };
    runners.push(st); people.push(st);
    world.pick(p, { hover: '跑步的同學', onPick: () => talk(st, `體育組近 30 天有 ${data.units.find(u => u.name === '體育組')?.count || 0} 則消息，加油！`) });
  }

  // 各區導覽員（穿該區顏色背心，掛名牌）
  for (const zone of data.zones) {
    const stn = world.zoneStations[zone.id];
    if (!stn) continue;
    const p = makePerson({ shirt: '#ffffff', pants: '#333', vest: zone.color, hairLong: zone.id === 'care' || zone.id === 'library' });
    const dirV = stn.pos.clone().sub(stn.target).setY(0).normalize();
    const at = stn.target.clone().add(dirV.clone().multiplyScalar(5)).setY(0);
    p.position.copy(at); p.rotation.y = Math.atan2(dirV.x, dirV.z);
    scene.add(p);
    const tag = label(`${zone.office}導覽員`, { size: 0.55, bg: zone.color, font: 40, maxW: 700, lines: 1 });
    tag.position.y = 2.25; p.add(tag);
    const st = { p, kind: 'guide', zone, phase: R() * 6, homeRot: p.rotation.y };
    people.push(st);
    world.pick(p, {
      hover: `${zone.office}導覽員：點一下介紹`,
      onPick: () => {
        const top = zone.units[0];
        talk(st, `${zone.name}共有 ${zone.items.length} 則消息，最多的是${top ? top.name + '（' + top.count + ' 則）' : '—'}。最新一則：${zone.items[0]?.title || '—'}`);
        world.hud.showZone(zone);
      },
    });
    world.mapShapes.push({ type: 'guide', x: at.x, z: at.z, color: zone.color });
  }

  // 籃球場球員
  const players = [];
  for (const [x, z] of [[56, 30], [68, 35]]) {
    const p = makePerson({ shirt: x < 60 ? '#e67e22' : '#2980b9', pants: '#222' });
    p.position.set(x, 0, z);
    const hp = world.court.hoops[x < 60 ? 0 : 1]; p.rotation.y = Math.atan2(hp.x - x, hp.z - z);
    scene.add(p);
    const st = { p, kind: "player", phase: R() * 6, shoot: 0, hoop: hp };
    players.push(st); people.push(st);
    world.pick(p, { hover: '籃球隊員：點一下投籃', onPick: () => world.physics?.shoot(st) });
  }
  world.players = players;

  /* ---------- 說話 ---------- */
  function talk(st, text, news) {
    world.sound.play('talk', text.length);
    st.stop = 6; st.wave = 1.6;
    const cam = world.camera.position;
    st.faceTo = Math.atan2(cam.x - st.p.position.x, cam.z - st.p.position.z);
    if (st.bubble) st.p.remove(st.bubble);
    const b = label(text, { size: 0.5, bg: 'rgba(255,255,255,.95)', color: '#14302a', border: '#3ddc97', font: 38, maxW: 760, lines: 3 });
    b.position.y = 2.9; b.scale.multiplyScalar(1 / st.p.scale.x);
    st.p.add(b); st.bubble = b;
    clearTimeout(st.bt); st.bt = setTimeout(() => { st.p.remove(b); if (st.bubble === b) st.bubble = null; }, 6500);
    if (news) world.hud.showNews(news);
  }
  world.talk = talk;

  /* ---------- 每幀更新 ---------- */
  const tmpA = new THREE.Vector3();
  const trackC = new THREE.Vector2(-55, 60), TL = 40;
  world.update.push((dt, t) => {
    for (const st of people) {
      const rig = st.p.userData.rig;
      if (st.wave > 0) {
        st.wave -= dt;
        rig.arms[1].rotation.x = -2.6; rig.arms[1].rotation.z = Math.sin(t * 14) * 0.35;
        rig.legs[0].rotation.x = rig.legs[1].rotation.x = 0; rig.arms[0].rotation.x = 0;
      } else rig.arms[1].rotation.z = 0;
      if (st.stop > 0) {
        st.stop -= dt;
        let d = st.faceTo - st.p.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
        st.p.rotation.y += d * Math.min(1, dt * 6);
        if (st.kind === 'runner') { st.p.position.y = 0; }
        continue;
      }
      if (st.kind === 'walker') {
        st.d += st.dir * st.speed * dt;
        if (st.loop) st.d = (st.d + st.total) % st.total;
        else if (st.d > st.total) { st.d = st.total; st.dir = -1; } else if (st.d < 0) { st.d = 0; st.dir = 1; }
        let d = st.d, i = 0;
        while (i < st.lens.length - 1 && d > st.lens[i]) { d -= st.lens[i]; i++; }
        const a = st.pathV[i], b = st.pathV[i + 1];
        tmpA.copy(a).lerp(b, Math.min(1, d / st.lens[i]));
        // 錯開同路線上的人
        const side = (st.dir > 0 ? 0.9 : -0.9);
        const nx = -(b.z - a.z) / st.lens[i], nz = (b.x - a.x) / st.lens[i];
        st.p.position.set(tmpA.x + nx * side, 0, tmpA.z + nz * side);
        const heading = Math.atan2((b.x - a.x) * st.dir, (b.z - a.z) * st.dir);
        let dr = heading - st.p.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr));
        st.p.rotation.y += dr * Math.min(1, dt * 8);
        st.phase += dt * st.speed * 5.5;
        animateWalk(rig, st.phase, 0.55);
        st.p.position.y = Math.abs(Math.sin(st.phase)) * 0.04;
      } else if (st.kind === 'runner') {
        const r = 14.5 + st.lane * 1.25;
        const per = 2 * TL + 2 * Math.PI * r;
        st.s = (st.s + st.speed * dt) % per;
        let s = st.s, x, z, hd;
        if (s < TL) { x = trackC.x - TL / 2 + s; z = trackC.y + r; hd = Math.PI / 2; }
        else if ((s -= TL) < Math.PI * r) { const a = s / r; x = trackC.x + TL / 2 + Math.sin(a) * r; z = trackC.y + Math.cos(a) * r; hd = Math.PI / 2 + a; }
        else if ((s -= Math.PI * r) < TL) { x = trackC.x + TL / 2 - s; z = trackC.y - r; hd = -Math.PI / 2; }
        else { s -= TL; const a = s / r; x = trackC.x - TL / 2 - Math.sin(a) * r; z = trackC.y - Math.cos(a) * r; hd = -Math.PI / 2 + a; }
        st.p.position.set(x, Math.abs(Math.sin(st.phase)) * 0.12, z);
        st.p.rotation.y = hd;
        st.phase += dt * st.speed * 2.6;
        animateWalk(rig, st.phase, 1.0);
        rig.arms[0].rotation.z = 0;
      } else if (st.kind === 'guide') {
        st.phase += dt;
        rig.head.rotation.y = Math.sin(st.phase * 0.7) * 0.4;
        rig.arms[0].rotation.x = Math.sin(st.phase * 1.3) * 0.08;
        let d = st.homeRot - st.p.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
        st.p.rotation.y += d * dt;
      } else if (st.kind === 'player') {
        st.phase += dt * 6;
        if (st.shoot > 0) {
          st.shoot -= dt;
          rig.arms[0].rotation.x = rig.arms[1].rotation.x = -2.8;
          st.p.position.y = Math.max(0, Math.sin((1 - st.shoot / 0.8) * Math.PI) * 0.5);
        } else {
          rig.arms[1].rotation.x = -0.6 + Math.abs(Math.sin(st.phase)) * 0.5; // 運球
          rig.arms[0].rotation.x = 0.1;
          st.p.position.y = 0;
        }
      }
    }
  });
  world.people = people;
}
