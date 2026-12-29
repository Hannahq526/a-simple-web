/* ============================================================
 * 应用逻辑：换乘搜索 + 性价比打分排序 + 渲染
 * ============================================================ */

const DATA = window.TRIP_DATA;
const MODES = DATA.modes;

// 搜索剪枝常量
const MAX_TOTAL_MINUTES = 72 * 60;      // 单条路线总时长上限 72 小时（覆盖超长途直达列车）
const MAX_RESULTS_SHOWN = 30;           // 最多展示条数
const NIGHT_START = 22 * 60;            // 夜间到站窗口起点 22:00
const NIGHT_END = 6 * 60;               // 夜间到站窗口终点 06:00（次日）

// 班次邻接表：城市 -> 从该城市出发的班次列表
const ADJ = {};
DATA.services.forEach(function (s) {
  (ADJ[s.from] = ADJ[s.from] || []).push(s);
});

/* ---------------- 初始化 ---------------- */
function init() {
  const fromSel = document.getElementById('fromCity');
  const toSel = document.getElementById('toCity');

  // 按省份分组（optgroup），省内城市已按拼音排序
  (DATA.cityGroups || []).forEach(function (g) {
    const og = document.createElement('optgroup');
    og.label = g.province;
    g.cities.forEach(function (c) {
      const o = document.createElement('option');
      o.value = c.name;
      o.textContent = c.name;
      og.appendChild(o);
    });
    fromSel.appendChild(og);
    toSel.appendChild(og.cloneNode(true));
  });

  fromSel.value = '北京';
  toSel.value = '上海';

  // 日期可自由选择（今天起 60 天内）；火车为快照班次、飞机为模拟数据
  const dateEl = document.getElementById('date');
  dateEl.value = DATA.meta.date;
  const p = (n) => String(n).padStart(2, '0');
  const iso = (dt) => dt.getFullYear() + '-' + p(dt.getMonth() + 1) + '-' + p(dt.getDate());
  dateEl.min = iso(new Date());
  dateEl.max = iso(new Date(Date.now() + 60 * 24 * 3600 * 1000));
  const dd = document.getElementById('dataDate');
  if (dd) dd.textContent = DATA.meta.date;

  document.getElementById('fromCity').addEventListener('change', refreshStationHint);
  document.getElementById('toCity').addEventListener('change', refreshStationHint);
  refreshStationHint();

  document.getElementById('searchBtn').addEventListener('click', search);
  document.getElementById('sortBy').addEventListener('change', search);
  ['wFast', 'wComfort', 'wConvenient'].forEach(function (id) {
    document.getElementById(id).addEventListener('input', function () {
      if (window._lastRoutes) render(window._lastRoutes);
    });
  });

  document.getElementById('allowNight').addEventListener('change', function () {
    if (window._lastRoutes) search();
  });

  initTheme();
}

function refreshStationHint() {
  const el = document.getElementById('stationHint');
  if (!el) return;
  const f = document.getElementById('fromCity').value;
  const t = document.getElementById('toCity').value;
  const fs = (DATA.cityStations && DATA.cityStations[f]) || [];
  const ts = (DATA.cityStations && DATA.cityStations[t]) || [];
  const fa = (DATA.cityAirports && DATA.cityAirports[f]) || [];
  const ta = (DATA.cityAirports && DATA.cityAirports[t]) || [];
  let s = '';
  if (fs.length) s += '出发「' + f + '」车站：' + fs.join('、');
  if (fa.length) s += '　机场：' + fa.join('、');
  if (ts.length) s += (s ? '　|　' : '') + '到达「' + t + '」车站：' + ts.join('、');
  if (ta.length) s += '　机场：' + ta.join('、');
  el.textContent = s;
}

/* ---------------- 换乘搜索（多标签 BFS + 帕累托剪枝） ----------------
 * 同一城市到达的“标签”若在 (到达时刻, 总价, 换乘次数) 三者上都被另一标签
 * 支配（不更晚、不更贵、不更多换乘），则剪掉，避免在 4 万+ 班次的大图上爆炸。
 */
function findRoutes(start, end, maxTransfer, budget) {
  const maxLegs = maxTransfer + 1;
  const HARD_CAP = 400000;                 // 安全阀：最多处理标签数
  const frontier = {};                     // 城市 -> 帕累托标签数组

  function dominated(city, arrive, price, transfers) {
    const arr = frontier[city];
    if (!arr) return false;
    for (let i = 0; i < arr.length; i++) {
      const L = arr[i];
      if (L.arrive <= arrive && L.price <= price && L.transfers <= transfers) return true;
    }
    return false;
  }
  function insert(city, arrive, price, transfers, legs, visited) {
    let arr = frontier[city];
    if (!arr) { arr = frontier[city] = []; }
    for (let i = arr.length - 1; i >= 0; i--) {
      const L = arr[i];
      if (L.arrive >= arrive && L.price >= price && L.transfers >= transfers) arr.splice(i, 1);
    }
    arr.push({ city: city, arrive: arrive, price: price, transfers: transfers, legs: legs, visited: visited });
  }

  insert(start, -1, 0, -1, [], [start]);
  let cur = frontier[start].slice();
  let processed = 0;

  for (let legs = 1; legs <= maxLegs; legs++) {
    const next = [];
    for (let li = 0; li < cur.length; li++) {
      if (++processed > HARD_CAP) return collect();
      const L = cur[li];
      const out = ADJ[L.city] || [];
      for (let i = 0; i < out.length; i++) {
        const s = out[i];
        if (L.visited.indexOf(s.to) !== -1) continue; // 不重复经过同一城市

        let newArrive;
        if (L.legs.length === 0) {
          newArrive = s.depart + s.duration;
        } else {
          const prevMode = L.legs[L.legs.length - 1].mode;
          const buffer = Math.max(MODES[prevMode].buffer, MODES[s.mode].buffer);
          if (s.depart < L.arrive + buffer) continue; // 换乘时间不足
          newArrive = s.depart + s.duration;
        }

        const newPrice = L.price + s.price;
        if (budget != null && budget > 0 && newPrice > budget) continue;

        const firstDepart = L.legs.length === 0 ? s.depart : L.legs[0].depart;
        if (newArrive - firstDepart > MAX_TOTAL_MINUTES) continue;

        const newTransfers = L.transfers + 1;
        if (newTransfers > maxTransfer) continue;
        if (dominated(s.to, newArrive, newPrice, newTransfers)) continue;

        const newLegs = L.legs.concat(s);
        const newVisited = L.visited.concat(s.to);
        insert(s.to, newArrive, newPrice, newTransfers, newLegs, newVisited);
        next.push({ city: s.to, arrive: newArrive, price: newPrice, transfers: newTransfers, legs: newLegs, visited: newVisited });
      }
    }
    cur = next;
    if (cur.length === 0) break;
  }

  function collect() {
    const arr = frontier[end] || [];
    const results = [];
    for (let i = 0; i < arr.length; i++) {
      if (arr[i].legs.length > 0) results.push(makeRoute(arr[i].legs));
    }
    return results;
  }
  return collect();
}

function makeRoute(legs) {
  const totalPrice = legs.reduce((a, l) => a + l.price, 0);
  const travel = legs.reduce((a, l) => a + l.duration, 0);
  const firstDepart = legs[0].depart;
  const lastArrive = legs[legs.length - 1].depart + legs[legs.length - 1].duration;
  const totalTime = lastArrive - firstDepart;
  const wait = Math.max(0, totalTime - travel);
  const transfers = legs.length - 1;
  const comfort = legs.reduce((a, l) => a + l.comfort, 0) / legs.length;
  return {
    legs: legs,
    price: totalPrice,
    time: totalTime,
    wait: wait,
    transfers: transfers,
    comfort: comfort,
    firstDepart: firstDepart,
    lastArrive: lastArrive,
  };
}

/* ---------------- 打分排序 ---------------- */
function norm(v, min, max) {
  if (max === min) return 0;
  return (v - min) / (max - min);
}

function scoreRoutes(routes, weights) {
  if (routes.length === 0) return routes;

  const price = routes.map((r) => r.price);
  const time = routes.map((r) => r.time);
  const comfort = routes.map((r) => r.comfort);
  // 换乘“折腾度”：等待时间 + 每次换乘约等于 90 分钟麻烦
  const hassle = routes.map((r) => r.wait + r.transfers * 90);

  const minPrice = Math.min.apply(null, price), maxPrice = Math.max.apply(null, price);
  const minTime = Math.min.apply(null, time), maxTime = Math.max.apply(null, time);
  const minComfort = Math.min.apply(null, comfort), maxComfort = Math.max.apply(null, comfort);
  const minHassle = Math.min.apply(null, hassle), maxHassle = Math.max.apply(null, hassle);

  const wFast = weights ? weights.fast : +document.getElementById('wFast').value;
  const wComfort = weights ? weights.comfort : +document.getElementById('wComfort').value;
  const wConvenient = weights ? weights.convenient : +document.getElementById('wConvenient').value;
  const sumW = Math.max(1, wFast + wComfort + wConvenient);

  routes.forEach(function (r) {
    const priceN = norm(r.price, minPrice, maxPrice);       // 0=最便宜
    const fast = 1 - norm(r.time, minTime, maxTime);        // 1=最快
    const comf = norm(r.comfort, minComfort, maxComfort);   // 1=最舒适
    const conv = 1 - norm(r.wait + r.transfers * 90, minHassle, maxHassle); // 1=最省心

    // 综合收益（不含价格）
    const benefit = (wFast * fast + wComfort * comf + wConvenient * conv) / sumW;
    // 性价比 = 收益 / 成本（价格归一化后 + 平滑项）
    const value = benefit / (priceN + 0.12);

    r._priceN = priceN;
    r._fast = fast;
    r._comf = comf;
    r._conv = conv;
    r._benefit = benefit;
    r._value = value;
  });

  // 性价比归一化到 0~100
  const maxValue = Math.max.apply(null, routes.map((r) => r._value));
  routes.forEach(function (r) { r.value = Math.round(100 * r._value / maxValue); });

  return routes;
}

/* ---------------- 查询入口 ---------------- */
function isNightArrival(route) {
  const t = route.lastArrive % 1440; // 到站时刻（当天 0 点起算的分钟数，取一天内的时刻）
  return t >= NIGHT_START || t < NIGHT_END;
}

function search() {
  const from = document.getElementById('fromCity').value;
  const to = document.getElementById('toCity').value;
  const budget = parseFloat(document.getElementById('budget').value);
  const maxTransfer = parseInt(document.getElementById('maxTransfer').value, 10);
  const allowNight = document.getElementById('allowNight').checked;

  if (from === to) {
    showEmpty('起点和终点不能相同，请重新选择。');
    return;
  }

  let routes = findRoutes(from, to, maxTransfer, (isNaN(budget) || budget <= 0) ? null : budget);
  if (!allowNight) {
    routes = routes.filter(function (r) { return !isNightArrival(r); });
  }
  if (routes.length === 0) {
    showEmpty(allowNight
      ? '没有找到符合条件的路线，试试放宽预算或增加换乘次数。'
      : '没有找到白天到站的路线，可勾选“允许夜间到站”或放宽换乘/预算。');
    return;
  }

  window._lastRoutes = routes;
  render(routes);
}

/* ---------------- 渲染 ---------------- */
function render(routes) {
  const sortBy = document.getElementById('sortBy').value;
  const scored = scoreRoutes(routes.slice());

  scored.sort(function (a, b) {
    if (sortBy === 'price') return a.price - b.price;
    if (sortBy === 'time') return a.time - b.time;
    return b.value - a.value; // 性价比
  });

  const shown = scored.slice(0, MAX_RESULTS_SHOWN);
  const from = document.getElementById('fromCity').value;
  const to = document.getElementById('toCity').value;
  const date = document.getElementById('date').value;

  document.getElementById('summary').textContent =
    '共 ' + scored.length + ' 条路线 · ' + from + ' → ' + to + (date ? ' · ' + date : '');

  const box = document.getElementById('results');
  box.innerHTML = '';
  shown.forEach(function (r, idx) {
    box.appendChild(routeCard(r, idx, sortBy === 'value'));
  });
}

function showEmpty(msg) {
  document.getElementById('summary').textContent = '';
  const box = document.getElementById('results');
  box.innerHTML = '<p class="empty">' + msg + '</p>';
}

function routeCard(r, idx, byValue) {
  const card = document.createElement('div');
  card.className = 'route-card';

  const top = document.createElement('div');
  top.className = 'route-top';

  const rank = document.createElement('span');
  rank.className = 'rank' + (idx === 0 && byValue ? ' first' : '');
  rank.textContent = idx + 1;

  const badge = document.createElement('span');
  badge.className = 'value-badge';
  badge.innerHTML = r.value + ' <small>性价比</small>';

  const facts = document.createElement('div');
  facts.className = 'facts';
  facts.innerHTML =
    '<span class="fact"><span class="k">总价</span><b>¥' + r.price + '</b></span>' +
    '<span class="fact"><span class="k">总时长</span>' + fmtDur(r.time) + '</span>' +
    '<span class="fact"><span class="k">到站</span>' + (isNightArrival(r) ? '🌙' : '') + fmtClock(r.lastArrive) + '</span>' +
    '<span class="fact"><span class="k">换乘</span>' + r.transfers + ' 次</span>' +
    '<span class="fact"><span class="k">等待</span>' + fmtDur(r.wait) + '</span>' +
    '<span class="fact"><span class="k">舒适</span>' + stars(r.comfort) + '</span>';

  top.appendChild(rank);
  top.appendChild(badge);
  top.appendChild(facts);
  card.appendChild(top);

  const legs = document.createElement('div');
  legs.className = 'legs';
  r.legs.forEach(function (leg, i) {
    if (i > 0) {
      const t = document.createElement('span');
      t.className = 'transfer';
      const wait = leg.depart - (r.legs[i - 1].depart + r.legs[i - 1].duration);
      t.textContent = '↪ 换乘等待 ' + fmtDur(wait);
      legs.appendChild(t);
    }
    legs.appendChild(legRow(leg));
  });
  card.appendChild(legs);

  return card;
}

function legRow(leg) {
  const m = MODES[leg.mode];
  const row = document.createElement('div');
  row.className = 'leg';

  const icon = document.createElement('span');
  icon.className = 'mode-icon';
  icon.textContent = m.icon;

  const fromSt = leg.fromStation || leg.from;
  const toSt = leg.toStation || leg.to;
  const showCity = (fromSt !== leg.from || toSt !== leg.to);

  const main = document.createElement('div');
  main.className = 'leg-main';
  main.innerHTML =
    '<div class="leg-route">' + fromSt + ' → ' + toSt +
    ' <span class="tag">' + (leg.code ? leg.code + ' · ' : '') + m.label + '</span>' +
    (leg.mode === 'flight' ? ' <span class="tag sim">模拟票价</span>' : '') + '</div>' +
    (showCity ? '<div class="leg-city">' + leg.from + ' 市 → ' + leg.to + ' 市</div>' : '') +
    '<div class="leg-time">' + fmtClock(leg.depart) + ' — ' + fmtClock(leg.depart + leg.duration) +
    '（' + fmtDur(leg.duration) + (leg.distance ? ' · 约' + leg.distance + 'km' : '') + '）</div>';

  const price = document.createElement('span');
  price.className = 'leg-price';
  price.textContent = '¥' + leg.price;

  const comfort = document.createElement('span');
  comfort.className = 'leg-comfort';
  comfort.textContent = stars(leg.comfort);

  row.appendChild(icon);
  row.appendChild(main);
  row.appendChild(price);
  row.appendChild(comfort);
  return row;
}

/* ---------------- 格式化工具 ---------------- */
function fmtClock(min) {
  const day = Math.floor(min / 1440);
  const r = min % 1440;
  const hh = String(Math.floor(r / 60)).padStart(2, '0');
  const mm = String(r % 60).padStart(2, '0');
  return (day > 0 ? 'D+' + day + ' ' : '') + hh + ':' + mm;
}
function fmtDur(min) {
  const h = Math.floor(min / 60), m = min % 60;
  if (h === 0) return m + ' 分';
  return m === 0 ? h + ' 小时' : h + ' 小时 ' + m + ' 分';
}
function stars(v) {
  const n = Math.round(v);
  let s = '';
  for (let i = 1; i <= 5; i++) s += i <= n ? '★' : '☆';
  return s;
}

/* ---------------- 深色模式 ---------------- */
function applyTheme(dark) {
  if (dark) {
    document.documentElement.setAttribute('data-theme', 'dark');
  } else {
    document.documentElement.removeAttribute('data-theme');
  }
  const btn = document.getElementById('themeToggle');
  if (btn) btn.textContent = dark ? '☀️' : '🌙';
  try {
    localStorage.setItem('ticket-helper-theme', dark ? 'dark' : 'light');
  } catch (e) { /* 隐私模式下 localStorage 可能不可用，忽略 */ }
}

function initTheme() {
  const btn = document.getElementById('themeToggle');
  if (!btn) return;
  let dark = false;
  try {
    const saved = localStorage.getItem('ticket-helper-theme');
    dark = saved
      ? (saved === 'dark')
      : !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  } catch (e) {}
  applyTheme(dark);
  btn.addEventListener('click', function () {
    applyTheme(document.documentElement.getAttribute('data-theme') !== 'dark');
  });
}

if (typeof document !== 'undefined') init();

// 供 Node 环境测试使用
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { findRoutes: findRoutes, scoreRoutes: scoreRoutes, makeRoute: makeRoute, isNightArrival: isNightArrival };
}
