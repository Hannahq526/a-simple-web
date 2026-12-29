# -*- coding: utf-8 -*-
"""从 ChinaRailMap 的真实时刻表快照生成 data.js（城市 + 班次 + 车站标注）"""
import json, math, random

SRC = r"C:\Users\Hannah526\Desktop\人工智能大作业\ticket-helper\_gtfs\data.json"
OUT = r"C:\Users\Hannah526\Desktop\人工智能大作业\ticket-helper\data.js"
STATS = r"C:\Users\Hannah526\Desktop\人工智能大作业\ticket-helper\_gtfs\_stats.txt"

SNAP_DATE = "2026-12-28"
DETOUR = 1.15

# (省份, 城市名, 拼音)
CITIES = [
    ("北京市", "北京", "beijing"),
    ("天津市", "天津", "tianjin"),
    ("上海市", "上海", "shanghai"),
    ("重庆市", "重庆", "chongqing"),

    ("河北省", "石家庄", "shijiazhuang"),
    ("河北省", "唐山", "tangshan"),
    ("河北省", "保定", "baoding"),
    ("河北省", "秦皇岛", "qinhuangdao"),
    ("河北省", "邯郸", "handan"),
    ("山西省", "太原", "taiyuan"),
    ("山西省", "大同", "datong"),
    ("山西省", "临汾", "linfen"),
    ("山西省", "运城", "yuncheng"),
    ("内蒙古自治区", "呼和浩特", "huhehaote"),
    ("内蒙古自治区", "包头", "baotou"),
    ("内蒙古自治区", "鄂尔多斯", "eerduosi"),

    ("辽宁省", "沈阳", "shenyang"),
    ("辽宁省", "大连", "dalian"),
    ("辽宁省", "鞍山", "anshan"),
    ("辽宁省", "锦州", "jinzhou"),
    ("吉林省", "长春", "changchun"),
    ("吉林省", "吉林", "jilin"),
    ("吉林省", "四平", "siping"),
    ("黑龙江省", "哈尔滨", "haerbin"),
    ("黑龙江省", "齐齐哈尔", "qiqihaer"),
    ("黑龙江省", "牡丹江", "mudanjiang"),
    ("黑龙江省", "大庆", "daqing"),

    ("江苏省", "南京", "nanjing"),
    ("江苏省", "苏州", "suzhou"),
    ("江苏省", "无锡", "wuxi"),
    ("江苏省", "徐州", "xuzhou"),
    ("江苏省", "常州", "changzhou"),
    ("江苏省", "南通", "nantong"),
    ("浙江省", "杭州", "hangzhou"),
    ("浙江省", "宁波", "ningbo"),
    ("浙江省", "温州", "wenzhou"),
    ("浙江省", "绍兴", "shaoxing"),
    ("浙江省", "嘉兴", "jiaxing"),
    ("浙江省", "金华", "jinhua"),
    ("安徽省", "合肥", "hefei"),
    ("安徽省", "芜湖", "wuhu"),
    ("安徽省", "蚌埠", "bengbu"),
    ("安徽省", "阜阳", "fuyang"),
    ("安徽省", "安庆", "anqing"),
    ("福建省", "福州", "fuzhou"),
    ("福建省", "厦门", "xiamen"),
    ("福建省", "泉州", "quanzhou"),
    ("福建省", "漳州", "zhangzhou"),
    ("福建省", "莆田", "putian"),
    ("江西省", "南昌", "nanchang"),
    ("江西省", "九江", "jiujiang"),
    ("江西省", "赣州", "ganzhou"),
    ("江西省", "上饶", "shangrao"),
    ("山东省", "济南", "jinan"),
    ("山东省", "青岛", "qingdao"),
    ("山东省", "烟台", "yantai"),
    ("山东省", "潍坊", "weifang"),
    ("山东省", "淄博", "zibo"),
    ("山东省", "临沂", "linyi"),

    ("河南省", "郑州", "zhengzhou"),
    ("河南省", "洛阳", "luoyang"),
    ("河南省", "开封", "kaifeng"),
    ("河南省", "新乡", "xinxiang"),
    ("河南省", "安阳", "anyang"),
    ("河南省", "南阳", "nanyang"),
    ("湖北省", "武汉", "wuhan"),
    ("湖北省", "襄阳", "xiangyang"),
    ("湖北省", "宜昌", "yichang"),
    ("湖北省", "荆州", "jingzhou"),
    ("湖北省", "十堰", "shiyan"),
    ("湖南省", "长沙", "changsha"),
    ("湖南省", "株洲", "zhuzhou"),
    ("湖南省", "衡阳", "hengyang"),
    ("湖南省", "岳阳", "yueyang"),
    ("湖南省", "湘潭", "xiangtan"),
    ("湖南省", "常德", "changde"),
    ("广东省", "广州", "guangzhou"),
    ("广东省", "深圳", "shenzhen"),
    ("广东省", "珠海", "zhuhai"),
    ("广东省", "东莞", "dongguan"),
    ("广东省", "佛山", "foshan"),
    ("广东省", "惠州", "huizhou"),
    ("广东省", "汕头", "shantou"),
    ("广西壮族自治区", "南宁", "nanning"),
    ("广西壮族自治区", "桂林", "guilin"),
    ("广西壮族自治区", "柳州", "liuzhou"),
    ("广西壮族自治区", "北海", "beihai"),
    ("广西壮族自治区", "梧州", "wuzhou"),
    ("海南省", "海口", "haikou"),
    ("海南省", "三亚", "sanya"),

    ("四川省", "成都", "chengdu"),
    ("四川省", "绵阳", "mianyang"),
    ("四川省", "德阳", "deyang"),
    ("四川省", "宜宾", "yibin"),
    ("四川省", "南充", "nanchong"),
    ("四川省", "达州", "dazhou"),
    ("贵州省", "贵阳", "guiyang"),
    ("贵州省", "遵义", "zunyi"),
    ("贵州省", "六盘水", "liupanshui"),
    ("贵州省", "安顺", "anshun"),
    ("云南省", "昆明", "kunming"),
    ("云南省", "大理", "dali"),
    ("云南省", "丽江", "lijiang"),
    ("云南省", "曲靖", "qujing"),
    ("西藏自治区", "拉萨", "lasa"),
    ("西藏自治区", "日喀则", "rikaze"),

    ("陕西省", "西安", "xian"),
    ("陕西省", "咸阳", "xianyang"),
    ("陕西省", "宝鸡", "baoji"),
    ("陕西省", "汉中", "hanzhong"),
    ("陕西省", "延安", "yanan"),
    ("甘肃省", "兰州", "lanzhou"),
    ("甘肃省", "天水", "tianshui"),
    ("甘肃省", "酒泉", "jiuquan"),
    ("甘肃省", "嘉峪关", "jiayuguan"),
    ("青海省", "西宁", "xining"),
    ("青海省", "格尔木", "geermu"),
    ("宁夏回族自治区", "银川", "yinchuan"),
    ("宁夏回族自治区", "吴忠", "wuzhong"),
    ("新疆维吾尔自治区", "乌鲁木齐", "wulumuqi"),
    ("新疆维吾尔自治区", "吐鲁番", "tulufan"),
    ("新疆维吾尔自治区", "哈密", "hami"),
    ("新疆维吾尔自治区", "库尔勒", "kuerle"),
]

# 车站名前缀别名（含机场站）
ALIASES = {
    "武汉": ["武汉", "汉口", "武昌", "天河机场"],
    "东莞": ["东莞", "虎门"],
    "深圳": ["深圳", "光明城"],
    "石家庄": ["石家庄", "正定机场"],
    "长春": ["长春", "龙嘉"],
    "海口": ["海口", "美兰"],
    "三亚": ["三亚", "凤凰机场"],
    "成都": ["成都", "双流机场", "天府机场"],
    "郑州": ["郑州", "新郑机场"],
    "济南": ["济南", "遥墙机场"],
    "青岛": ["青岛", "胶东机场"],
}

CAT = {
    "high-speed-emu": ("hsr", 4, 0.46),
    "emu":            ("hsr", 4, 0.31),
    "intercity-emu":  ("hsr", 4, 0.31),
    "conventional":   ("train", 2, 0.10),
}

# 机场城市 → 机场名（用于生成模拟航班；航班班次与票价为模拟数据）
AIRPORTS = {
    "北京": ["北京首都国际机场", "北京大兴国际机场"],
    "上海": ["上海虹桥国际机场", "上海浦东国际机场"],
    "广州": ["广州白云国际机场"],
    "深圳": ["深圳宝安国际机场"],
    "成都": ["成都双流国际机场", "成都天府国际机场"],
    "重庆": ["重庆江北国际机场"],
    "杭州": ["杭州萧山国际机场"],
    "南京": ["南京禄口国际机场"],
    "武汉": ["武汉天河国际机场"],
    "西安": ["西安咸阳国际机场"],
    "郑州": ["郑州新郑国际机场"],
    "长沙": ["长沙黄花国际机场"],
    "青岛": ["青岛胶东国际机场"],
    "厦门": ["厦门高崎国际机场"],
    "昆明": ["昆明长水国际机场"],
    "三亚": ["三亚凤凰国际机场"],
    "海口": ["海口美兰国际机场"],
    "哈尔滨": ["哈尔滨太平国际机场"],
    "沈阳": ["沈阳桃仙国际机场"],
    "大连": ["大连周水子国际机场"],
    "天津": ["天津滨海国际机场"],
    "济南": ["济南遥墙国际机场"],
    "乌鲁木齐": ["乌鲁木齐地窝堡国际机场"],
    "兰州": ["兰州中川国际机场"],
    "贵阳": ["贵阳龙洞堡国际机场"],
    "南宁": ["南宁吴圩国际机场"],
    "福州": ["福州长乐国际机场"],
    "合肥": ["合肥新桥国际机场"],
    "南昌": ["南昌昌北国际机场"],
    "石家庄": ["石家庄正定国际机场"],
    "太原": ["太原武宿国际机场"],
    "呼和浩特": ["呼和浩特白塔国际机场"],
    "长春": ["长春龙嘉国际机场"],
    "银川": ["银川河东国际机场"],
    "西宁": ["西宁曹家堡国际机场"],
    "拉萨": ["拉萨贡嘎国际机场"],
    "宁波": ["宁波栎社国际机场"],
    "温州": ["温州龙湾国际机场"],
    "珠海": ["珠海金湾国际机场"],
    "桂林": ["桂林两江国际机场"],
    "烟台": ["烟台蓬莱国际机场"],
    "无锡": ["苏南硕放国际机场"],
    "徐州": ["徐州观音国际机场"],
    "洛阳": ["洛阳北郊机场"],
    "泉州": ["泉州晋江国际机场"],
    "包头": ["包头东河机场"],
    "鄂尔多斯": ["鄂尔多斯伊金霍洛国际机场"],
    "丽江": ["丽江三义国际机场"],
    "大理": ["大理机场"],
    "北海": ["北海福成机场"],
    "遵义": ["遵义新舟机场"],
}

def hav(lat1, lon1, lat2, lon2):
    R = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1); dl = math.radians(lon2 - lon1)
    a = math.sin(dp/2)**2 + math.cos(p1)*math.cos(p2)*math.sin(dl/2)**2
    return 2 * R * math.asin(math.sqrt(a))

def tmin(s):
    hh, mm = s.split(":")[0], s.split(":")[1]
    return int(hh) * 60 + int(mm)

d = json.load(open(SRC, encoding="utf-8"))
stations = d["stations"]; trains = d["trains"]; services = d["services"]
st_by_id = {s["id"]: s for s in stations}

prefix2city = {}
for prov, name, py in CITIES:
    for p in ALIASES.get(name, [name]):
        prefix2city[p] = name

def station_city(sname):
    for p, c in prefix2city.items():
        if sname.startswith(p):
            return c
    return None

# 每个城市的车站列表（用于表单标注）
city_stations = {}
for s in stations:
    c = station_city(s["name"])
    if c:
        city_stations.setdefault(c, set()).add(s["name"])
city_stations = {c: sorted(v) for c, v in city_stations.items()}

edges = []
used_trains = 0
cat_count = {}
for tr in trains:
    cat = tr.get("category")
    if cat not in CAT:
        continue
    if SNAP_DATE not in services.get(tr.get("serviceId"), []):
        continue
    used_trains += 1
    cat_count[cat] = cat_count.get(cat, 0) + 1
    cfg = CAT[cat]
    stops = tr["stops"]; times = tr["times"]
    seq = []   # (city, stationName, depMin, arrMin, cumKm)
    cum = 0.0; prev = None
    for i, sid in enumerate(stops):
        st = st_by_id.get(sid)
        if st is None:
            continue
        if prev is not None:
            cum += hav(prev["lat"], prev["lng"], st["lat"], st["lng"])
        prev = st
        city = station_city(st["name"])
        if city is None:
            continue
        arr, dep = times[i]
        seq.append((city, st["name"], tmin(dep), tmin(arr), cum))
    k = len(seq)
    if k < 2:
        continue
    code = tr.get("code", "")
    for i in range(k):
        for j in range(i + 1, k):
            fc, fsname, fdep, farr, fcum = seq[i]
            tc, tsname, tdep, tarr, tcum = seq[j]
            dist = (tcum - fcum) * DETOUR
            price = max(1, round(dist * cfg[2]))
            edges.append({
                "id": tr["id"] + "_" + str(i) + "_" + str(j),
                "mode": cfg[0], "from": fc, "to": tc,
                "fromStation": fsname, "toStation": tsname,
                "depart": fdep, "duration": tarr - fdep,
                "price": price, "comfort": cfg[1],
                "code": code, "distance": round(dist),
            })

# ---------- 生成模拟航班（班次/票价/时刻均为模拟数据，仅供演示） ----------
random.seed(42)
AIRLINES = ["MU", "CA", "CZ", "HU", "3U", "ZH", "MF", "SC", "GS", "HO"]
city_coord = {}
for c in AIRPORTS:
    sts = [s for s in stations if station_city(s["name"]) == c]
    if sts:
        city_coord[c] = (sum(s["lat"] for s in sts) / len(sts), sum(s["lng"] for s in sts) / len(sts))

fseq = 1
ap_cities = [c for c in AIRPORTS if c in city_coord]
for i in range(len(ap_cities)):
    for j in range(i + 1, len(ap_cities)):
        a, b = ap_cities[i], ap_cities[j]
        lat1, lon1 = city_coord[a]; lat2, lon2 = city_coord[b]
        dist = hav(lat1, lon1, lat2, lon2)
        if dist < 400:
            continue  # 距离太近不设航班
        for f, t in ((a, b), (b, a)):
            ap_f = random.choice(AIRPORTS[f])
            ap_t = random.choice(AIRPORTS[t])
            for slot in (0, 1, 2):
                depart = 7 * 60 + slot * 5 * 60 + random.randint(0, 55)
                dur = int(round(dist / 780 * 60 + 80 + random.randint(0, 20)))
                price = max(120, int(round(150 + dist * 0.5 + random.randint(-50, 200))))
                code = random.choice(AIRLINES) + str(random.randint(100, 999)) + str(random.randint(0, 9))
                edges.append({
                    "id": "F" + str(fseq) + "-" + f + "-" + t + "-" + str(slot),
                    "mode": "flight", "from": f, "to": t,
                    "fromStation": ap_f, "toStation": ap_t,
                    "depart": depart, "duration": dur,
                    "price": price, "comfort": 5,
                    "code": code, "distance": round(dist),
                })
                fseq += 1

seen = {}
uniq = []
for e in edges:
    key = (e["from"], e["fromStation"], e["to"], e["toStation"], e["depart"], e["duration"], e["mode"])
    if key in seen:
        continue
    seen[key] = e
    uniq.append(e)
edges = uniq

groups = []
prov_order = []
for prov, name, py in CITIES:
    if prov not in prov_order:
        prov_order.append(prov)
city_by_prov = {}
for prov, name, py in CITIES:
    city_by_prov.setdefault(prov, []).append({"name": name, "pinyin": py})
for prov in prov_order:
    city_by_prov[prov].sort(key=lambda c: c["pinyin"])
    groups.append({"province": prov, "cities": city_by_prov[prov]})

data = {
    "meta": {
        "source": "中国铁路真实时刻表快照 (ChinaRailMap / wensimehrp chinese-railway-gtfs)",
        "license": "CC BY 4.0",
        "date": SNAP_DATE,
        "note": "火车票价为里程估算，飞机班次/票价为模拟数据，均仅供参考；火车班次为当日图定时刻，不含正晚点。",
        "attribution": "数据来源：railmap (yupiao.info) / wensimehrp chinese-railway-gtfs，CC BY 4.0",
    },
    "modes": {
        "train": {"label": "普速火车", "icon": "🚃", "buffer": 30},
        "hsr":   {"label": "高铁/动车", "icon": "🚄", "buffer": 30},
        "flight": {"label": "飞机", "icon": "✈️", "buffer": 90},
    },
    "cityGroups": groups,
    "cityStations": city_stations,
    "cityAirports": AIRPORTS,
    "services": edges,
}

with open(OUT, "w", encoding="utf-8") as f:
    f.write("/* 本文件由 _gtfs/gen_data.py 从真实时刻表快照自动生成，请勿手改。 */\n")
    f.write("window.TRIP_DATA = ")
    f.write(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    f.write(";\n")

from collections import Counter
lines = []
lines.append("城市数: %d (省份 %d)" % (len(CITIES), len(prov_order)))
lines.append("开行车次(过滤后): %d" % used_trains)
lines.append("车种分布: %s" % json.dumps(cat_count, ensure_ascii=False))
lines.append("去重后班次: %d" % len(edges))
lines.append("按方式: %s" % json.dumps(dict(Counter(e["mode"] for e in edges)), ensure_ascii=False))
outdeg = Counter(e["from"] for e in edges)
lines.append("出边最多城市: %s" % json.dumps(outdeg.most_common(8), ensure_ascii=False))
lines.append("北京车站: %s" % json.dumps(city_stations.get("北京", []), ensure_ascii=False))
lines.append("上海车站: %s" % json.dumps(city_stations.get("上海", []), ensure_ascii=False))
def sample(f, t):
    es = [e for e in edges if e["from"] == f and e["to"] == t]
    if not es:
        return "  %s→%s: 无直达" % (f, t)
    es.sort(key=lambda x: x["price"])
    e0 = es[0]
    return "  %s→%s: %d 个直达, 最低 ¥%d %s [%s→%s]" % (f, t, len(es), e0["price"], e0["code"], e0["fromStation"], e0["toStation"])
lines.append("抽样:")
for pair in [("北京", "上海"), ("北京", "广州"), ("广州", "武汉"), ("成都", "重庆"), ("哈尔滨", "北京")]:
    lines.append(sample(*pair))
lines.append("航班抽样:")
for pair in [("北京", "上海"), ("北京", "广州"), ("广州", "三亚")]:
    es = [e for e in edges if e["from"] == pair[0] and e["to"] == pair[1] and e["mode"] == "flight"]
    if es:
        es.sort(key=lambda x: x["price"])
        e0 = es[0]
        lines.append("  %s→%s 航班: %d 班, 最低 ¥%d %s [%s→%s]" % (pair[0], pair[1], len(es), e0["price"], e0["code"], e0["fromStation"], e0["toStation"]))

import os
lines.append("data.js 大小: %d bytes" % os.path.getsize(OUT))
open(STATS, "w", encoding="utf-8").write("\n".join(lines))
print("DONE")
