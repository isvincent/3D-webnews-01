// 導覽：自動導覽（GSAP 鏡頭飛行＋停留環繞）、手動切站、回到全景、飛到任意地點
import * as THREE from 'three';
import { shortDate, weekday } from './data.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

export function buildTour(world) {
  const { data, camera, controls, gsap } = world;
  const Z = (id) => data.zones.find(z => z.id === id);
  const zoneText = (z) => {
    if (!z.items.length) return `${z.name}這 30 天沒有發布消息。`;
    const us = z.units.slice(0, 4).map(u => `${u.name} ${u.count} 則`).join('、');
    return `${z.office}共 ${z.items.length} 則：${us}${z.units.length > 4 ? ' 等' : ''}。最新：「${z.items[0].title}」`;
  };
  const guideTalk = (zid) => () => {
    const g = world.people.find(p => p.kind === 'guide' && p.zone.id === zid);
    const z = Z(zid);
    if (g && z.items[0]) world.talk(g, `最新一則：${z.items[0].title}`);
  };
  const latest = data.latestDay;
  const peak = world.timeline.peak;

  const stations = [
    { id: 'overview', name: '校園全景', pos: V(125, 95, 160), target: V(0, 0, -5),
      text: `楊梅高中消息公佈欄最近 30 天（${shortDate(data.from)}–${shortDate(data.to)}）共 ${data.items.length} 則消息，來自 ${data.units.length} 個單位。每棟建築前的看板就是各處室的消息。` },
    { id: 'gate', name: '校門與學生專車', pos: V(16, 9, 134), target: V(0, 4, 102), enter: () => world.gate.set(true),
      text: '伸縮校門會在專車抵達時自動打開，也可以點一下開關。學生專車沿著環校道路行駛，點它會按喇叭。' },
    { id: 'plaza', name: '升旗廣場・LED 大螢幕', pos: V(9, 8, 33), target: V(0, 8.5, -7),
      text: `大螢幕輪播置頂焦點消息與每日則數，下方是消息跑馬燈。最新一天 ${shortDate(latest.key)}（${weekday(latest.key)}）有 ${latest.items.length} 則。` },
    { id: 'timeline', name: '30 天消息時間軸', ...world.timeline.station, enter: () => world.timeline.focusDay(peak.key),
      text: `每一塊方塊是一則消息，顏色代表類別。最多的一天是 ${shortDate(peak.key)}（${weekday(peak.key)}），共 ${peak.items.length} 則。點方塊可看內容。` },
    { id: 'court', name: '籃球場（物理模擬）', pos: V(44, 9, 54), target: V(62, 2.5, 32), enter: () => world.physics?.shoot(),
      text: '籃球以 Rapier 物理引擎模擬彈跳與碰撞。球員會自動投籃，點球員也能投；進球數會顯示在體育館計分板。' },
    { id: 'student', name: '學務活動中心', ...world.zoneStations.student, enter: guideTalk('student'), text: zoneText(Z('student')) },
    { id: 'care', name: '輔導健康中心', ...world.zoneStations.care, enter: guideTalk('care'), text: zoneText(Z('care')) },
    { id: 'admin', name: '行政大樓', ...world.zoneStations.admin, enter: guideTalk('admin'), text: zoneText(Z('admin')) },
    { id: 'clock', name: '鐘塔', pos: V(16, 27, -30), target: V(0, 24, -58), enter: () => world.sound.play('bell'),
      text: '鐘塔四面時鐘顯示現在的真實時間，點一下會響起上下課的西敏寺鐘聲。' },
    { id: 'library', name: '圖書資訊館', ...world.zoneStations.library, enter: guideTalk('library'), text: zoneText(Z('library')) },
    { id: 'academic', name: '教務大樓', ...world.zoneStations.academic, enter: guideTalk('academic'), text: zoneText(Z('academic')) },
    { id: 'track', name: '操場與跑道', pos: V(-18, 16, 96), target: V(-55, 0, 58),
      text: '同學們在 400 公尺跑道上練跑，看台的座椅用五個處室的代表色。' },
    { id: 'aerial', name: '空拍視角', pos: V(-60, 85, 95), target: V(0, 20, -10),
      text: '無人機掛著消息橫幅在空中巡航，每 9 秒換一則；右下小地圖顯示鏡頭位置，點小地圖可直接飛過去。' },
  ].filter(s => s.pos && s.target);

  let idx = 0, auto = false, flying = null, dwell = null;
  const DWELL = 8;

  function show(i) {
    const s = stations[i];
    world.hud.caption(`第 ${i + 1} / ${stations.length} 站`, s.name, s.text);
    world.hud.setStation(i);
  }

  function flyTo(pos, target, dur = 2.6, done) {
    // 直式手機畫面比較窄：把鏡頭往後拉，才看得到整個主體
    if (camera.aspect < 1) pos = target.clone().add(pos.clone().sub(target).multiplyScalar(Math.min(1.9, Math.pow(1 / camera.aspect, 0.6))));
    flying?.kill();
    controls.autoRotate = false;
    controls.enabled = false;
    const from = { px: camera.position.x, py: camera.position.y, pz: camera.position.z, tx: controls.target.x, ty: controls.target.y, tz: controls.target.z };
    const d = camera.position.distanceTo(pos);
    flying = gsap.to(from, {
      px: pos.x, py: pos.y, pz: pos.z, tx: target.x, ty: target.y, tz: target.z,
      duration: Math.min(4, Math.max(1.2, dur * (0.5 + d / 250))), ease: 'power2.inOut',
      onUpdate: () => { camera.position.set(from.px, from.py, from.pz); controls.target.set(from.tx, from.ty, from.tz); },
      onComplete: () => { controls.enabled = true; flying = null; done?.(); },
    });
  }

  function go(i, { fromAuto = false } = {}) {
    idx = (i + stations.length) % stations.length;
    dwell?.kill();
    if (!fromAuto) setAuto(false, true);
    const s = stations[idx];
    show(idx);
    world.sound.play('station');
    flyTo(s.pos, s.target, 2.6, () => {
      s.enter?.();
      if (auto) {
        controls.autoRotate = true; controls.autoRotateSpeed = world.reduceMotion ? 0 : 0.6;
        dwell = gsap.delayedCall(DWELL, () => go(idx + 1, { fromAuto: true }));
      }
    });
  }

  function setAuto(on, silent) {
    auto = on;
    world.hud.setAuto(on);
    if (!on) { dwell?.kill(); controls.autoRotate = false; if (!silent) world.hud.toast('⏸ 已暫停自動導覽'); }
    else go(idx === 0 && !world.tourStarted ? 0 : idx + (world.tourStarted ? 1 : 0), { fromAuto: true });
    world.tourStarted = true;
  }

  // 使用者自己拖曳鏡頭時，暫停自動導覽
  controls.addEventListener('start', () => {
    if (flying) { flying.kill(); flying = null; controls.enabled = true; }
    if (auto) setAuto(false);
    controls.autoRotate = false;
  });

  world.tour = {
    stations,
    go,
    next: () => go(idx + 1),
    prev: () => go(idx - 1),
    home: () => { go(0); },
    toggleAuto: () => setAuto(!auto),
    get auto() { return auto; },
    flyTo: (pos, target, dur) => { setAuto(false, true); dwell?.kill(); flyTo(pos, target, dur); },
    flyToPoint(x, z) { const t = V(x, 0, z); this.flyTo(V(x + 22, 26, z + 30), t, 2); },
  };
  return world.tour;
}
