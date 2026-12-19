// 讀取 data/news.json（由 tools/fetch_news.py 每天產生）並整理成場景與儀表板要用的統計

export const CATEGORY_COLORS = {
  '最新消息': '#2f80ed',
  '公告': '#eb5757',
  '通知': '#f2994a',
  '升學': '#27ae60',
  '招生': '#9b51e0',
  '其他': '#8d99ae',
};

// 五個「區」＝五棟建築，處室依名稱關鍵字歸區；沒對上的放行政大樓
export const ZONES = [
  { id: 'academic', name: '教務大樓', office: '教務處', color: '#2f80ed', keys: ['教務', '教學', '設備', '試務', '實驗研究', '註冊'] },
  { id: 'student', name: '學務活動中心', office: '學務處', color: '#f2994a', keys: ['學務', '活動', '訓育', '體育', '衛生', '生輔', '專車', '班聯', '霸凌', '生活', '畢業'] },
  { id: 'library', name: '圖書資訊館', office: '圖書館', color: '#9b51e0', keys: ['圖書', '讀者', '資訊', '媒體', '閱讀'] },
  { id: 'care', name: '輔導健康中心', office: '輔導室・健康中心', color: '#e84a7a', keys: ['輔導', '健康', '特教', '實習', '營養', '午餐', '諮商'] },
  { id: 'admin', name: '行政大樓', office: '校長室・總務・人事・會計', color: '#27ae60', keys: [] },
];

function hashColor(s) {
  let h = 0;
  for (const c of s) h = (h * 31 + c.codePointAt(0)) >>> 0;
  return `hsl(${h % 360} 60% 55%)`;
}

export function catColor(name) {
  return CATEGORY_COLORS[name] || hashColor(name);
}

export function zoneOfUnit(unitName) {
  for (const z of ZONES) if (z.keys.some(k => unitName.includes(k))) return z;
  return ZONES.find(z => z.id === 'admin');
}

export async function loadNews() {
  const res = await fetch('data/news.json', { cache: 'no-cache' });
  if (!res.ok) throw new Error('讀不到 data/news.json（HTTP ' + res.status + '）');
  const raw = await res.json();
  return buildModel(raw);
}

export function buildModel(raw) {
  const items = raw.items.map(n => ({ ...n, title: n.title.trim(), unitName: (n.unitName || '無').trim() }))
    .sort((a, b) => (b.date.localeCompare(a.date)) || b.id - a.id);
  const byId = new Map(items.map(n => [n.id, n]));

  // 30 天的每一天（含沒有消息的日子）
  const days = [];
  const from = new Date(raw.from + 'T00:00:00');
  const to = new Date(raw.to + 'T00:00:00');
  for (let d = new Date(from); d <= to; d.setDate(d.getDate() + 1)) {
    const key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    days.push({ key, date: new Date(d), items: [] });
  }
  const dayMap = new Map(days.map(d => [d.key, d]));
  for (const n of items) dayMap.get(n.date)?.items.push(n);

  const count = (key) => {
    const m = new Map();
    for (const n of items) m.set(n[key], (m.get(n[key]) || 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  };
  const categories = count('attrName').map(([name, c]) => ({ name, count: c, color: catColor(name) }));
  const units = count('unitName').map(([name, c]) => {
    const zone = zoneOfUnit(name);
    return { name, count: c, zone, items: items.filter(n => n.unitName === name) };
  });
  const zones = ZONES.map(z => ({
    ...z,
    units: units.filter(u => u.zone.id === z.id),
    items: items.filter(n => zoneOfUnit(n.unitName).id === z.id),
  }));
  const latestDay = [...days].reverse().find(d => d.items.length) || days[days.length - 1];

  return {
    raw, items, byId, days, dayMap, categories, units, zones, latestDay,
    totalClicks: items.reduce((s, n) => s + (n.clicks || 0), 0),
    topClicks: [...items].sort((a, b) => b.clicks - a.clicks).slice(0, 6),
    pinned: items.filter(n => n.top),
    from: raw.from, to: raw.to, generated: raw.generated,
  };
}

export function fmtDate(s) {
  const [y, m, d] = s.split('-');
  return `${y}/${m}/${d}`;
}
export function shortDate(s) {
  const [, m, d] = s.split('-');
  return `${+m}/${+d}`;
}
export function weekday(s) {
  return '日一二三四五六'[new Date(s + 'T00:00:00').getDay()];
}
