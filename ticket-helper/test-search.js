// 真实数据 + 新搜索算法的自测（可选，需 Node）
global.window = {};
require('./data.js');
const api = require('./app.js');
const D = window.TRIP_DATA;
const { findRoutes, scoreRoutes, isNightArrival } = api;

let pass = 0, fail = 0;
function check(name, cond) { console.log((cond ? '  ✓ ' : '  ✗ ') + name); cond ? pass++ : fail++; }

console.log('meta:', D.meta.date, '|', D.meta.license);
console.log('城市数:', (D.cityGroups || []).reduce((a, g) => a + g.cities.length, 0),
  '| 省份数:', (D.cityGroups || []).length, '| 班次数:', D.services.length);

// 1. 城市分组/拼音
const g = D.cityGroups || [];
check('省份分组存在且>20', g.length > 20);
const beijingProv = (g.find(x => x.province === '北京市') || {}).cities || [];
check('北京市含"北京"', beijingProv.some(c => c.name === '北京'));
// 拼音排序检查（取某省）
const hb = (g.find(x => x.province === '河北省') || {}).cities || [];
const hbSorted = hb.map(c => c.pinyin).slice().sort();
check('河北省内按拼音排序', JSON.stringify(hb.map(c => c.pinyin)) === JSON.stringify(hbSorted));

// 1b. 城市扩充 + 车站标注
const cityCount = (D.cityGroups || []).reduce((a, g) => a + g.cities.length, 0);
check('城市数>100 (' + cityCount + ')', cityCount > 100);
check('班次均含车站名', D.services.every(s => s.fromStation && s.toStation));
check('北京有多车站标注 (' + ((D.cityStations || {})['北京'] || []).length + ')', ((D.cityStations || {})['北京'] || []).length > 3);
check('武汉含汉口/武昌', ((D.cityStations || {})['武汉'] || []).some(x => x === '汉口' || x === '武昌'));

// 1c. 飞机（模拟）
const flights = D.services.filter(s => s.mode === 'flight');
check('包含飞机班次 (' + flights.length + ')', flights.length > 1000);
check('飞机班次均含机场名', flights.every(s => s.fromStation.indexOf('机场') !== -1 && s.toStation.indexOf('机场') !== -1));
check('城市机场标注>30 (' + Object.keys(D.cityAirports || {}).length + ')', Object.keys(D.cityAirports || {}).length > 30);
const bjSyDirect = findRoutes('北京', '三亚', 0, null);
check('北京→三亚 有飞机直达', bjSyDirect.some(r => r.legs[0].mode === 'flight'));

// 1d. 舒适度排序 飞机 > 高铁 > 火车
const cFlight = (D.services.find(s => s.mode === 'flight') || {}).comfort;
const cHsr = (D.services.find(s => s.mode === 'hsr') || {}).comfort;
const cTrain = (D.services.find(s => s.mode === 'train') || {}).comfort;
check('舒适度 飞机(' + cFlight + ') > 高铁(' + cHsr + ') > 火车(' + cTrain + ')', cFlight > cHsr && cHsr > cTrain);

// 2. 直达
const direct = findRoutes('北京', '上海', 0, null);
check('北京→上海 直达存在 (' + direct.length + ')', direct.length > 0);

// 3. 换乘比直达多
const withT = findRoutes('北京', '上海', 4, null);
check('北京→上海 4次换乘结果多于直达 (' + withT.length + ')', withT.length > direct.length);

// 4. 预算过滤
const bud = findRoutes('北京', '上海', 4, 300);
check('预算¥300内均≤300 (' + bud.length + ')', bud.every(r => r.price <= 300));

// 5. 打分
const scored = scoreRoutes(withT.slice(), { fast: 50, comfort: 50, convenient: 50 });
check('性价比分 0~100', scored.length > 0 && scored.every(r => r.value >= 0 && r.value <= 100));

// 6. 夜间到站判断
check('23:30 到站判为夜间', isNightArrival({ lastArrive: 23 * 60 + 30 }) === true);
check('14:00 到站判为非夜间', isNightArrival({ lastArrive: 14 * 60 }) === false);
check('次日 02:00 到站判为夜间', isNightArrival({ lastArrive: 26 * 60 }) === true);
check('06:00 到站判为非夜间', isNightArrival({ lastArrive: 6 * 60 }) === false);

// 6. 性能 + 覆盖（多对，4次换乘）
const pairs = [
  ['北京', '上海'], ['上海', '广州'], ['广州', '哈尔滨'], ['深圳', '兰州'],
  ['拉萨', '北京'], ['乌鲁木齐', '北京'], ['成都', '重庆'], ['昆明', '哈尔滨'],
];
console.log('性能（maxTransfer=4）:');
let maxMs = 0;
for (const [a, b] of pairs) {
  const t0 = Date.now();
  const r = findRoutes(a, b, 4, null);
  const ms = Date.now() - t0;
  maxMs = Math.max(maxMs, ms);
  console.log('  ' + a + '→' + b + ': ' + r.length + ' 条, ' + ms + 'ms');
  if (r.length === 0) check(a + '→' + b + ' 有结果', false);
}
check('所有城市对 4次换乘均 <3s (max ' + maxMs + 'ms)', maxMs < 3000);

console.log('\n结果: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail === 0 ? 0 : 1);
