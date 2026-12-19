// 籃球場的物理模擬（Rapier 3D，WebAssembly）。球員會自動投籃，點球員也能投；進球會更新計分板。
// Rapier 載入失敗時改用簡易彈跳模擬，網站照常運作。
import * as THREE from 'three';
import { mat, box } from './util.js';

export async function buildPhysics(world) {
  const { scene } = world;
  const C = world.court.center;
  const BALL_R = 0.12;
  const ballGeo = new THREE.SphereGeometry(BALL_R, 20, 14);
  const ballTex = (() => {
    const c = document.createElement('canvas'); c.width = 128; c.height = 64;
    const x = c.getContext('2d'); x.fillStyle = '#e8762b'; x.fillRect(0, 0, 128, 64);
    x.strokeStyle = '#2b1a0f'; x.lineWidth = 3;
    [32, 64, 96].forEach(v => { x.beginPath(); x.moveTo(v, 0); x.lineTo(v, 64); x.stroke(); });
    x.beginPath(); x.moveTo(0, 32); x.lineTo(128, 32); x.stroke();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const ballM = new THREE.MeshStandardMaterial({ map: ballTex, roughness: 0.7 });

  // 球場圍網（看得到的部分）
  const netM = new THREE.MeshStandardMaterial({ color: '#4b6b5b', transparent: true, opacity: 0.35, side: THREE.DoubleSide });
  const fence = new THREE.Group();
  const W = 32, D = 18, H = 2.2;
  fence.add(box(W, H, 0.05, netM, 0, H / 2, -D / 2, false), box(W, H, 0.05, netM, 0, H / 2, D / 2, false));
  fence.add(box(0.05, H, D, netM, -W / 2, H / 2, 0, false), box(0.05, H, D, netM, W / 2, H / 2, 0, false));
  for (let x = -W / 2; x <= W / 2; x += 4) for (const z of [-D / 2, D / 2]) fence.add(box(0.08, H + 0.2, 0.08, mat('#333'), x, (H + 0.2) / 2, z, false));
  fence.position.copy(C); scene.add(fence);

  let RAPIER = null;
  try {
    const mod = await import('rapier');
    RAPIER = mod.default && mod.default.init ? mod.default : mod;
    await RAPIER.init();
  } catch (e) {
    console.warn('Rapier 載入失敗，改用簡易物理', e);
    RAPIER = null;
  }

  const balls = [];
  let pw = null;
  if (RAPIER) {
    pw = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    const fixed = (x, y, z, hx, hy, hz, rest = 0.6) => {
      const b = pw.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z));
      pw.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setRestitution(rest).setFriction(0.8), b);
    };
    fixed(C.x, -0.5, C.z, 30, 0.5, 20, 0.78);                     // 地面
    fixed(C.x, H / 2, C.z - D / 2, W / 2, H, 0.1);                 // 圍網
    fixed(C.x, H / 2, C.z + D / 2, W / 2, H, 0.1);
    fixed(C.x - W / 2, H / 2, C.z, 0.1, H, D / 2);
    fixed(C.x + W / 2, H / 2, C.z, 0.1, H, D / 2);
    for (const s of [-1, 1]) {
      fixed(C.x + s * 14.1, 3.6, C.z, 0.04, 0.525, 0.9, 0.5);     // 籃板
      const hoop = world.court.hoops[s < 0 ? 0 : 1];
      for (let i = 0; i < 12; i++) {                                // 籃框＝一圈小球
        const a = i / 12 * Math.PI * 2;
        const b = pw.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(hoop.x + Math.cos(a) * 0.23, hoop.y, hoop.z + Math.sin(a) * 0.23));
        pw.createCollider(RAPIER.ColliderDesc.ball(0.025).setRestitution(0.5), b);
      }
    }
  }

  function spawn(pos, vel) {
    if (balls.length >= 8) {
      const old = balls.shift();
      scene.remove(old.mesh);
      if (pw && old.body) pw.removeRigidBody(old.body);
    }
    const mesh = new THREE.Mesh(ballGeo, ballM); mesh.castShadow = true; mesh.position.copy(pos); scene.add(mesh);
    const b = { mesh, vel: vel.clone(), prevY: pos.y, prevVy: vel.y, scored: false };
    if (pw) {
      b.body = pw.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(pos.x, pos.y, pos.z).setLinvel(vel.x, vel.y, vel.z).setAngvel({ x: 0, y: 0, z: -6 }).setLinearDamping(0.05).setAngularDamping(0.3).setCcdEnabled(true));
      pw.createCollider(RAPIER.ColliderDesc.ball(BALL_R).setRestitution(0.78).setFriction(0.6).setDensity(0.55), b.body);
    }
    balls.push(b);
    return b;
  }

  function shoot(player) {
    player = player || world.players[Math.random() * world.players.length | 0];
    if (!player) return;
    player.shoot = 0.8;
    const p = player.p.position;
    const hoop = player.hoop;
    const fwd = new THREE.Vector3(hoop.x - p.x, 0, hoop.z - p.z).normalize();
    const p0 = new THREE.Vector3(p.x, 2.35, p.z).addScaledVector(fwd, 0.35);
    const target = hoop.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.04, (Math.random() - 0.5) * 0.3));
    const d = p0.distanceTo(target);
    const T = 0.75 + d * 0.06;
    const v = target.clone().sub(p0).divideScalar(T); v.y += 0.5 * 9.81 * T;
    setTimeout(() => { spawn(p0, v); world.scoreboard?.shot(); world.sound.play('swish', camDist()); }, 380);
  }
  const camDist = () => world.camera.position.distanceTo(C);

  let acc = 0, auto = 3;
  world.update.push((dt) => {
    auto -= dt;
    if (auto < 0) { auto = 5 + Math.random() * 4; shoot(); }
    if (pw) {
      acc += Math.min(dt, 0.1);
      while (acc >= 1 / 60) { pw.step(); acc -= 1 / 60; }
    }
    for (const b of balls) {
      let y, vy;
      if (pw) {
        const t = b.body.translation(), r = b.body.rotation(), lv = b.body.linvel();
        b.mesh.position.set(t.x, t.y, t.z); b.mesh.quaternion.set(r.x, r.y, r.z, r.w);
        y = t.y; vy = lv.y;
      } else {
        b.vel.y -= 9.81 * dt;
        b.mesh.position.addScaledVector(b.vel, dt);
        if (b.mesh.position.y < BALL_R) { b.mesh.position.y = BALL_R; b.vel.y = Math.abs(b.vel.y) * 0.72; b.vel.x *= 0.9; b.vel.z *= 0.9; }
        b.mesh.rotation.z -= dt * 6;
        y = b.mesh.position.y; vy = b.vel.y;
      }
      // 進球：由上往下穿過籃框
      if (!b.scored) for (const h of world.court.hoops) {
        if (b.prevY > h.y && y <= h.y && Math.hypot(b.mesh.position.x - h.x, b.mesh.position.z - h.z) < 0.2) { b.scored = true; world.scoreboard?.goal(); }
      }
      if (b.prevVy < -1.5 && vy > 0.5 && y < 0.6 && camDist() < 70) world.sound.play('bounce', camDist());
      b.prevY = y; b.prevVy = vy;
    }
  });

  world.physics = { shoot, engine: pw ? 'Rapier' : '簡易物理' };
  return world.physics;
}
