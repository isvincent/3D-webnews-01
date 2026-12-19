// 2D 介面：KPI、類別圓環圖、每日長條圖、單位排行、點閱排行、搜尋、詳細面板、跑馬燈、小地圖、導覽列、提示
import * as THREE from 'three';
import { fmtDate, shortDate, weekday, catColor } from './data.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function buildHud(world) {
  const { data, gsap } = world;
  const hud = {};
  world.hud = hud;

  /* ---- 頂列 ---- */
  $('#range-text').textContent = `${fmtDate(data.from)} – ${fmtDate(data.to)}・最近 30 天・${data.items.length} 則`;
  const gen = new Date(data.generated);
  $('#gen-text').textContent = `資料產生時間：${isNaN(gen) ? data.generated : gen.toLocaleString('zh-TW', { hour12: false })}`;
  const clock = $('#clock');
  setInterval(() => { clock.textContent = new Date().toLocaleTimeString('zh-TW', { hour12: false }); }, 1000);

  /* ---- KPI（數字跳動） ---- */
  const kpi = (sel, v) => { const o = { v: 0 }; gsap.to(o, { v, duration: 1.6, ease: 'power2.out', onUpdate: () => { $(sel).textContent = Math.round(o.v).toLocaleString(); } }); };
  hud.animateKpis = () => {
    kpi('#k-total', data.items.length); kpi('#k-today', data.latestDay.items.length);
    kpi('#k-clicks', data.totalClicks); kpi('#k-units', data.units.length);
  };
  $('#k-today').parentElement.title = `最新一天 ${fmtDate(data.latestDay.key)} 的則數`;

  /* ---- 類別圓環 ---- */
  const donut = $('#c-donut'), dc = donut.getContext('2d');
  const total = data.items.length || 1;
  let a0 = -Math.PI / 2;
  dc.lineWidth = 46;
  for (const c of data.categories) {
    const a1 = a0 + c.count / total * Math.PI * 2;
    dc.beginPath(); dc.strokeStyle = c.color; dc.arc(120, 120, 88, a0, a1); dc.stroke();
    a0 = a1;
  }
  dc.fillStyle = '#fff'; dc.font = 'bold 44px sans-serif'; dc.textAlign = 'center'; dc.textBaseline = 'middle'; dc.fillText(data.items.length, 120, 112);
  dc.font = '22px sans-serif'; dc.fillStyle = '#a9c2b8'; dc.fillText('則', 120, 150);
  $('#donut-legend').innerHTML = data.categories.map(c => `<li><i style="background:${c.color}"></i>${esc(c.name)}<b>${c.count}</b></li>`).join('');

  /* ---- 每日長條（可點） ---- */
  const daily = $('#c-daily'), dd = daily.getContext('2d');
  const max = Math.max(...data.days.map(d => d.items.length), 1);
  const drawDaily = (hi = -1) => {
    const W = daily.width, H = daily.height, bw = (W - 20) / data.days.length;
    dd.clearRect(0, 0, W, H);
    dd.strokeStyle = 'rgba(255,255,255,.1)'; dd.lineWidth = 1;
    for (let v = 0; v <= max; v += 5) { const y = H - 26 - v / max * (H - 40); dd.beginPath(); dd.moveTo(20, y); dd.lineTo(W, y); dd.stroke(); }
    data.days.forEach((d, i) => {
      const h = d.items.length / max * (H - 40);
      const wk = d.date.getDay();
      dd.fillStyle = i === hi ? '#ffd166' : (wk === 0 || wk === 6 ? '#5c8f7d' : '#3ddc97');
      dd.fillRect(20 + i * bw + 1, H - 26 - h, bw - 3, h);
    });
    dd.fillStyle = '#a9c2b8'; dd.font = '18px sans-serif'; dd.textAlign = 'left';
    dd.fillText(shortDate(data.from), 20, H - 6); dd.textAlign = 'right'; dd.fillText(shortDate(data.to), W, H - 6);
    dd.textAlign = 'center'; dd.fillText(shortDate(data.days[data.days.length >> 1].key), W / 2, H - 6);
    if (hi >= 0) {
      const d = data.days[hi];
      dd.fillStyle = '#fff'; dd.font = 'bold 20px sans-serif'; dd.textAlign = 'center';
      dd.fillText(`${shortDate(d.key)}（${weekday(d.key)}）${d.items.length} 則`, W / 2, 18);
    }
  };
  drawDaily();
  const dayAt = (e) => {
    const r = daily.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width * daily.width;
    return Math.max(0, Math.min(data.days.length - 1, Math.floor((x - 20) / ((daily.width - 20) / data.days.length))));
  };
  daily.addEventListener('pointermove', e => drawDaily(dayAt(e)));
  daily.addEventListener('pointerleave', () => drawDaily());
  daily.addEventListener('click', e => {
    const i = dayAt(e), d = data.days[i];
    const f = world.timeline.focusDay(d.key);
    if (f) world.tour.flyTo(f.pos, f.target);
    hud.showDay(d);
    closeDashMobile();
  });

  /* ---- 單位排行 ---- */
  const ub = $('#unit-bars');
  ub.innerHTML = data.units.map((u, i) => `<li data-i="${i}" title="${esc(u.zone.name)}"><span>${esc(u.name)}</span><span class="track"><span class="fill" style="background:${u.zone.color}" data-w="${u.count / data.units[0].count * 100}"></span></span><span>${u.count}</span></li>`).join('');
  hud.animateBars = () => ub.querySelectorAll('.fill').forEach((f, i) => setTimeout(() => { f.style.width = f.dataset.w + '%'; }, i * 60));
  ub.addEventListener('click', e => {
    const li = e.target.closest('li'); if (!li) return;
    const u = data.units[+li.dataset.i];
    hud.goUnit(u);
  });
  hud.goUnit = (u) => {
    const a = world.unitAnchors[u.name];
    if (a) world.tour.flyTo(a.pos, a.target);
    hud.showUnit(u);
    closeDashMobile();
  };

  /* ---- 點閱排行 ---- */
  $('#top-clicks').innerHTML = data.topClicks.map(n => `<li data-id="${n.id}">${esc(n.title)} <small>・${n.clicks} 次</small></li>`).join('');
  $('#top-clicks').addEventListener('click', e => { const li = e.target.closest('li'); if (li) openNews(+li.dataset.id, true); });

  /* ---- 搜尋 ---- */
  const sr = $('#search-results');
  $('#search').addEventListener('input', e => {
    const q = e.target.value.trim();
    if (!q) { sr.hidden = true; return; }
    const hits = data.items.filter(n => n.title.includes(q) || n.unitName.includes(q)).slice(0, 30);
    sr.hidden = false;
    sr.innerHTML = hits.length ? hits.map(n => `<li data-id="${n.id}"><small>${shortDate(n.date)}・${esc(n.unitName)}</small><br>${esc(n.title)}</li>`).join('') : '<li><small>找不到相符的消息</small></li>';
  });
  sr.addEventListener('click', e => { const li = e.target.closest('li[data-id]'); if (li) openNews(+li.dataset.id, true); });

  function openNews(id, fly) {
    const n = data.byId.get(id); if (!n) return;
    if (fly) { const f = world.timeline.focusNews(id); if (f) world.tour.flyTo(f.pos, f.target); }
    hud.showNews(n);
    closeDashMobile();
  }
  hud.openNews = openNews;

  /* ---- 詳細面板 ---- */
  const detail = $('#detail'), body = $('#detail-body');
  const openDetail = (html) => { body.innerHTML = html; detail.hidden = false; detail.scrollTop = 0; };
  $('#detail-close').onclick = () => { detail.hidden = true; };
  hud.showNews = (n) => {
    openDetail(`
      <div class="tags"><span class="tag" style="background:${catColor(n.attrName)}">${esc(n.attrName)}</span><span class="tag" style="background:${n.unitName && world.data.units.find(u => u.name === n.unitName)?.zone.color}">${esc(n.unitName)}</span>${n.top ? '<span class="tag" style="background:#c0392b">📌 置頂</span>' : ''}</div>
      <h2>${esc(n.title)}</h2>
      <div class="meta"><span>日期</span><b>${fmtDate(n.date)}（${weekday(n.date)}）</b><span>單位</span><b>${esc(n.unitName)}</b><span>類別</span><b>${esc(n.attrName)}</b><span>點閱</span><b>${n.clicks} 次</b><span>編號</span><b>#${n.id}</b></div>
      <div class="detail-actions">
        <a class="btn" href="${esc(n.link)}" target="_blank" rel="noopener">開啟原文 ↗</a>
        <button data-act="timeline">在時間軸上看</button>
        <button data-act="board">前往看板</button>
        ${navigator.share ? '<button data-act="share">分享</button>' : ''}
      </div>`);
    body.querySelector('[data-act=timeline]').onclick = () => { const f = world.timeline.focusNews(n.id); if (f) world.tour.flyTo(f.pos, f.target); };
    body.querySelector('[data-act=board]').onclick = () => { const a = world.unitAnchors[n.unitName]; if (a) world.tour.flyTo(a.pos, a.target); };
    const sh = body.querySelector('[data-act=share]');
    if (sh) sh.onclick = () => navigator.share({ title: n.title, text: `楊梅高中消息：${n.title}`, url: n.link }).catch(() => {});
  };
  const listHtml = (items) => `<ul class="list">${items.map(n => `<li data-id="${n.id}"><small>${shortDate(n.date)}（${weekday(n.date)}）・${esc(n.attrName)}${n.top ? '・📌' : ''}</small><br>${esc(n.title)}</li>`).join('')}</ul>`;
  const bindList = () => body.querySelectorAll('li[data-id]').forEach(li => { li.onclick = () => openNews(+li.dataset.id, true); });
  hud.showUnit = (u) => {
    openDetail(`<div class="tags"><span class="tag" style="background:${u.zone.color}">${esc(u.zone.name)}</span></div>
      <h2>${esc(u.name)}・${u.count} 則</h2>
      <div class="detail-actions"><button data-act="board">前往看板</button></div>${listHtml(u.items)}`);
    body.querySelector('[data-act=board]').onclick = () => { const a = world.unitAnchors[u.name]; if (a) world.tour.flyTo(a.pos, a.target); };
    bindList();
  };
  hud.showZone = (z) => {
    openDetail(`<div class="tags"><span class="tag" style="background:${z.color}">${esc(z.office)}</span></div>
      <h2>${esc(z.name)}・${z.items.length} 則</h2>
      <ul class="bars">${z.units.map(u => `<li data-unit="${esc(u.name)}"><span>${esc(u.name)}</span><span class="track"><span class="fill" style="width:${u.count / (z.units[0]?.count || 1) * 100}%;background:${z.color}"></span></span><span>${u.count}</span></li>`).join('')}</ul>
      <h3 style="font-size:14px;margin:12px 0 4px">最新消息</h3>${listHtml(z.items.slice(0, 12))}`);
    body.querySelectorAll('li[data-unit]').forEach(li => { li.onclick = () => hud.goUnit(data.units.find(u => u.name === li.dataset.unit)); });
    bindList();
  };
  hud.showDay = (d) => {
    openDetail(`<h2>${fmtDate(d.key)}（${weekday(d.key)}）・${d.items.length} 則</h2>${d.items.length ? listHtml(d.items) : '<p>這天沒有發布消息。</p>'}`);
    bindList();
  };

  /* ---- 跑馬燈 ---- */
  $('#ticker-track').innerHTML = data.items.slice(0, 40).map(n => `<span data-id="${n.id}"><em>${shortDate(n.date)}</em>【${esc(n.unitName)}】${esc(n.title)}</span>`).join('');
  $('#ticker-track').addEventListener('click', e => { const s = e.target.closest('span[data-id]'); if (s) openNews(+s.dataset.id, true); });

  /* ---- 解說卡 ---- */
  let capTimer;
  hud.caption = (step, title, text) => {
    const c = $('#caption');
    c.hidden = true; void c.offsetWidth; c.hidden = false;
    $('#cap-step').textContent = step; $('#cap-title').textContent = title; $('#cap-text').textContent = text;
    clearTimeout(capTimer);
    capTimer = setTimeout(() => { if (!world.tour.auto) c.hidden = true; }, 14000);
  };

  /* ---- 導覽列 ---- */
  const sel = $('#station-select'), dots = $('#tour-dots');
  sel.innerHTML = world.tour.stations.map((s, i) => `<option value="${i}">${i + 1}. ${esc(s.name)}</option>`).join('');
  dots.innerHTML = world.tour.stations.map(() => '<i></i>').join('');
  sel.onchange = () => world.tour.go(+sel.value);
  hud.setStation = (i) => { sel.value = i; dots.querySelectorAll('i').forEach((d, k) => d.classList.toggle('on', k === i)); };
  hud.setAuto = (on) => { $('#btn-auto').textContent = on ? '⏸ 暫停' : '▶ 自動導覽'; $('#btn-auto').setAttribute('aria-pressed', on); };
  $('#btn-prev').onclick = () => world.tour.prev();
  $('#btn-next').onclick = () => world.tour.next();
  $('#btn-auto').onclick = () => world.tour.toggleAuto();
  $('#btn-home').onclick = () => world.tour.home();

  /* ---- 頂列按鈕 ---- */
  hud.setSound = (on) => { $('#btn-sound').textContent = on ? '🔊' : '🔇'; };
  $('#btn-sound').onclick = () => world.sound.toggle();
  hud.setNightIcon = (n) => { $('#btn-night').textContent = n ? '☀️' : '🌙'; };
  $('#btn-night').onclick = () => world.setNight(!world.isNight);
  $('#btn-full').onclick = () => { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.(); };
  $('#btn-help').onclick = () => $('#help').showModal();
  const dash = $('#dash');
  function closeDashMobile() { dash.classList.remove('open'); }
  $('#btn-dash').onclick = () => dash.classList.toggle('open');
  $('#dash-close').onclick = closeDashMobile;

  /* ---- 鍵盤 ---- */
  addEventListener('keydown', e => {
    if (e.target.closest('input, select, textarea, dialog')) return;
    if (e.key === 'ArrowRight') world.tour.next();
    else if (e.key === 'ArrowLeft') world.tour.prev();
    else if (e.key === ' ') { e.preventDefault(); world.tour.toggleAuto(); }
    else if (e.key === 'h' || e.key === 'H') world.tour.home();
    else if (e.key === 'n' || e.key === 'N') world.setNight(!world.isNight);
    else if (e.key === 'm' || e.key === 'M') world.sound.toggle();
    else if (e.key === 'Escape') { $('#detail').hidden = true; closeDashMobile(); }
  });

  /* ---- 提示 ---- */
  const toastEl = $('#toast'); let tt;
  hud.toast = (msg) => { toastEl.textContent = msg; toastEl.hidden = false; clearTimeout(tt); tt = setTimeout(() => { toastEl.hidden = true; }, 2600); };
  const tip = $('#tooltip');
  hud.tooltip = (text, x, y) => {
    if (!text) { tip.hidden = true; return; }
    tip.textContent = text; tip.hidden = false;
    const w = tip.offsetWidth;
    tip.style.left = Math.min(x, innerWidth - w - 24) + 'px'; tip.style.top = y + 'px';
  };

  /* ---- PWA 安裝 ---- */
  let deferred = null;
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; $('#btn-install').hidden = false; });
  $('#btn-install').onclick = async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice; deferred = null; $('#btn-install').hidden = true; };

  /* ---- 小地圖 ---- */
  const mm = $('#minimap'), mc = mm.getContext('2d');
  const S = mm.width / 240; // 世界 ±120 公尺
  const toMap = (x, z) => [(x + 120) * S, (z + 120) * S];
  const bg = document.createElement('canvas'); bg.width = mm.width; bg.height = mm.height;
  const drawBg = () => {
    const c = bg.getContext('2d');
    c.fillStyle = '#4f8a44'; c.fillRect(0, 0, bg.width, bg.height);
    c.strokeStyle = '#3d4247'; c.lineWidth = 8 * S; c.strokeRect(...toMap(-100, -100), 200 * S, 200 * S);
    c.lineWidth = 12 * S; c.beginPath(); c.moveTo(...toMap(0, 44)); c.lineTo(...toMap(0, 104)); c.stroke();
    c.fillStyle = 'rgba(40,90,40,.9)';
    for (const [x, z] of world.mapTrees || []) { const [a, b] = toMap(x, z); c.fillRect(a - 1, b - 1, 2, 2); }
    for (const s of world.mapShapes) {
      c.fillStyle = s.color;
      if (s.type === 'rect') { const [a, b] = toMap(s.x - s.w / 2, s.z - s.d / 2); c.fillRect(a, b, s.w * S, s.d * S); }
      else if (s.type === 'circle') { const [a, b] = toMap(s.x, s.z); c.beginPath(); c.arc(a, b, s.r * S, 0, 7); c.fill(); }
      else if (s.type === 'dot') { const [a, b] = toMap(s.x, s.z); c.beginPath(); c.arc(a, b, 2.4, 0, 7); c.fill(); }
    }
  };
  drawBg();
  const dir = new THREE.Vector3();
  let mmT = 0;
  hud.drawMinimap = (dt) => {
    mmT += dt; if (mmT < 0.1) return; mmT = 0;
    mc.drawImage(bg, 0, 0);
    mc.fillStyle = '#fff';
    for (const p of world.people) { const [a, b] = toMap(p.p.position.x, p.p.position.z); mc.fillRect(a - 1, b - 1, 2, 2); }
    for (const m of world.movers) { const [a, b] = toMap(m.obj.position.x, m.obj.position.z); mc.fillStyle = m.color; mc.beginPath(); mc.arc(a, b, m.size, 0, 7); mc.fill(); mc.strokeStyle = '#fff'; mc.lineWidth = 1; mc.stroke(); }
    // 鏡頭視野
    const cam = world.camera;
    cam.getWorldDirection(dir);
    const ang = Math.atan2(dir.z, dir.x);
    const [cx, cy] = toMap(cam.position.x, cam.position.z);
    const fov = THREE.MathUtils.degToRad(cam.fov) * cam.aspect * 0.5;
    mc.fillStyle = 'rgba(255,209,102,.28)';
    mc.beginPath(); mc.moveTo(cx, cy); mc.arc(cx, cy, 60, ang - fov, ang + fov); mc.closePath(); mc.fill();
    mc.fillStyle = '#ffd166'; mc.beginPath(); mc.arc(cx, cy, 5, 0, 7); mc.fill();
    mc.strokeStyle = '#000'; mc.lineWidth = 1.5; mc.stroke();
    const [tx, ty] = toMap(world.controls.target.x, world.controls.target.z);
    mc.strokeStyle = '#ffd166'; mc.beginPath(); mc.arc(tx, ty, 4, 0, 7); mc.stroke();
  };
  mm.addEventListener('click', e => {
    const r = mm.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width * 240 - 120, z = (e.clientY - r.top) / r.height * 240 - 120;
    world.tour.flyToPoint(x, z);
  });

  return hud;
}
