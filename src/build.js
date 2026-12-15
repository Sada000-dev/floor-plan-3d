// 既存・A・B・C の4案の PLAN データを作る。内部壁は部屋の境界から自動生成する
const fs = require('fs');
const H = require('./analysis.js');
const EX = JSON.parse(fs.readFileSync('existing.json', 'utf8'));
const OUTLINE = { '1F': [[0, 0], [5460, 0], [5460, 12285], [0, 12285]], '2F': [[0, 910], [5460, 910], [5460, 13195], [2277, 13195], [2277, 10010], [0, 10010]] };
const ENTRY = [930, 12285];
const clone = o => JSON.parse(JSON.stringify(o));

/* ---------- 小道具 ---------- */
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
function room(lv, id, name, poly, o = {}) {
  if (poly.length === 4 && typeof poly[0] === 'number') poly = rect(...poly);
  let p = o.p;
  if (!p) { const c = H.centroid(poly); p = H.inPoly(c[0], c[1], poly) ? c.map(Math.round) : [Math.round((poly[0][0] + poly[2][0]) / 2), Math.round((poly[0][1] + poly[2][1]) / 2)]; }
  const a = H.polyArea(poly) / 1e6;
  const r = { lv, id, name, poly, p, ...o };
  if (o.jo === true) r.jo = `${(a / H.JO).toFixed(1)}帖`;
  return r;
}
const win = (lv, ax, at, a, b, sill, h, code, style, more = {}) => ({ lv, ax, at, a, b, t: 'win', sill, h, code, style, ...more });
const door = (lv, ax, at, a, b, hinge, swing, more = {}) => ({ lv, ax, at, a, b, t: 'door', h: 2000, hinge, swing, ...more });
const slide = (lv, ax, at, a, b, park, side, more = {}) => ({ lv, ax, at, a, b, t: 'slide', h: 2000, park, side, ...more });
const fold = (lv, ax, at, a, b, more = {}) => ({ lv, ax, at, a, b, t: 'fold', h: 2000, ...more });
const open = (lv, ax, at, a, b, more = {}) => ({ lv, ax, at, a, b, t: 'open', h: 2700, ...more });
let FID = 0;
const fx = (lv, kind, name, x, y, w, d, h, rot, more = {}) => ({ lv, kind, name, x, y, w, d, h, rot, ...more });
const fu = (pre, lv, type, name, x, y, rot, w, d, h, more = {}) => ({ id: `${pre}${++FID}`, type, name, lv, x, y, rot, w, d, h, ...more });
// 局所座標（家具の幅方向 dx、奥行き方向 dz）→平面座標。three.js の rotation.y と同じ向き
function local(f, dx, dz) { const r = f.rot * Math.PI / 180; return [f.x + dx * Math.cos(r) + dz * Math.sin(r), f.y - dx * Math.sin(r) + dz * Math.cos(r)]; }
function rectAt(c, w, d, rot) { return H.footprint(c[0], c[1], w, d, rot); }

/* ---------- 壁の自動生成 ---------- */
function onOutline(L, a, b) {
  const o = OUTLINE[L];
  for (let i = 0; i < o.length; i++) {
    const p = o[i], q = o[(i + 1) % o.length];
    if (a[1] === b[1] && p[1] === q[1] && p[1] === a[1] && Math.min(a[0], b[0]) >= Math.min(p[0], q[0]) - 1 && Math.max(a[0], b[0]) <= Math.max(p[0], q[0]) + 1) return true;
    if (a[0] === b[0] && p[0] === q[0] && p[0] === a[0] && Math.min(a[1], b[1]) >= Math.min(p[1], q[1]) - 1 && Math.max(a[1], b[1]) <= Math.max(p[1], q[1]) + 1) return true;
  }
  return false;
}
function autoWalls(rooms, L) {
  const rs = rooms.filter(r => r.lv === L);
  const at = (x, y) => rs.find(r => H.inPoly(x, y, r.poly));
  const lines = { h: new Map(), v: new Map() };
  rs.forEach(r => r.poly.forEach((p, i) => {
    const q = r.poly[(i + 1) % r.poly.length];
    if (p[1] === q[1]) { const s = lines.h.get(p[1]) || new Set(); s.add(p[0]); s.add(q[0]); lines.h.set(p[1], s); }
    else { const s = lines.v.get(p[0]) || new Set(); s.add(p[1]); s.add(q[1]); lines.v.set(p[0], s); }
  }));
  // 同じ直線上の全頂点で区切り、両側の部屋を見て壁にする
  const pieces = [];
  for (const [dir, map] of Object.entries(lines)) for (const [c, set] of map) {
    const xs = [...set].sort((a, b) => a - b);
    for (let i = 0; i < xs.length - 1; i++) {
      const a = xs[i], b = xs[i + 1], mid = (a + b) / 2;
      const P = dir === 'h' ? [[mid, c - 20], [mid, c + 20]] : [[c - 20, mid], [c + 20, mid]];
      const r1 = at(...P[0]), r2 = at(...P[1]);
      const seg = dir === 'h' ? [[a, c], [b, c]] : [[c, a], [c, b]];
      if (onOutline(L, seg[0], seg[1])) continue;
      if (!r1 || !r2 || r1 === r2) continue;
      if (r1.outdoor || r2.outdoor) continue;
      pieces.push({ dir, c, a, b });
    }
  }
  // 連続する区間をまとめる
  const out = [];
  ['h', 'v'].forEach(dir => {
    const byC = {};
    pieces.filter(p => p.dir === dir).forEach(p => (byC[p.c] = byC[p.c] || []).push(p));
    Object.entries(byC).forEach(([c, ps]) => {
      ps.sort((p, q) => p.a - q.a);
      let cur = null;
      ps.forEach(p => { if (cur && p.a === cur.b) cur.b = p.b; else { if (cur) out.push(cur); cur = { ...p }; } });
      if (cur) out.push(cur);
    });
  });
  return out.map(p => p.dir === 'h' ? [p.a, +p.c, p.b, +p.c, 'i'] : [+p.c, p.a, +p.c, p.b, 'i']);
}
const key = w => w.slice(0, 4).join(',');
function phasedWalls(rooms, L) {
  const now = autoWalls(rooms.filter(r => r.phase !== 'future'), L);
  const fut = autoWalls(rooms.filter(r => r.phase !== 'now'), L);
  const nowOnly = now.flatMap(w => subtract(w, fut)), futOnly = fut.flatMap(w => subtract(w, now));
  const common = now.flatMap(w => subtract(w, nowOnly));
  return common.concat(nowOnly.map(w => [...w, null, { phase: 'now' }]), futOnly.map(w => [...w, null, { phase: 'future' }]));
}
function subtract(w, list) {
  const h = w[1] === w[3], c = h ? w[1] : w[0];
  let segs = [[h ? w[0] : w[1], h ? w[2] : w[3]]];
  list.forEach(o => {
    const oh = o[1] === o[3]; if (oh !== h) return;
    if ((oh ? o[1] : o[0]) !== c) return;
    const a = oh ? Math.min(o[0], o[2]) : Math.min(o[1], o[3]), b = oh ? Math.max(o[0], o[2]) : Math.max(o[1], o[3]);
    segs = segs.flatMap(([s, e]) => (b <= s || a >= e) ? [[s, e]] : [[s, a], [b, e]].filter(([p, q]) => q - p > 1));
  });
  return segs.map(([s, e]) => h ? [s, c, e, c, 'i'] : [c, s, c, e, 'i']);
}
function extWalls(L) { return clone(EX.walls[L]).filter(w => w[4] !== 'i'); }

/* ---------- 家相の対象を設備から作る ---------- */
function kasoFrom(plan, extra) {
  const K = [];
  plan.fixtures.forEach(f => {
    const fp = H.footprint(f.x, f.y, f.w, f.d, f.rot);
    if (f.kind === 'toilet') K.push({ lv: f.lv, kind: 'toilet', name: `${f.lv} 便器`, rect: fp });
    if (f.kind === 'bath') K.push({ lv: f.lv, kind: 'tub', name: '浴槽', rect: fp });
    if (f.kind === 'basin') K.push({ lv: f.lv, kind: 'basin', name: `${f.lv} 洗面台`, rect: fp });
    if (f.kind === 'washpan') K.push({ lv: f.lv, kind: 'washer', name: '洗濯機・防水パン', rect: fp });
    if (f.kind === 'kitchenI') {
      K.push({ lv: f.lv, kind: 'sink', name: 'シンク', rect: rectAt(local(f, f.sink, 0), 800, 520, f.rot) });
      K.push({ lv: f.lv, kind: 'ih', name: 'IH', rect: rectAt(local(f, f.ih, 0), 760, 520, f.rot) });
    }
    if (f.kind === 'kitchen') {
      const x0 = f.x - f.w / 2, yN = f.y - f.d / 2, yS = f.y + f.d / 2;
      K.push({ lv: f.lv, kind: 'sink', name: 'シンク', rect: [x0 + 950 - 375, (yN + yS) / 2 + 50 - 210, x0 + 950 + 375, (yN + yS) / 2 + 50 + 210] });
      const cx = (f.cutX + f.x + f.w / 2) / 2, cy = (f.cutY + yS) / 2;
      K.push({ lv: f.lv, kind: 'ih', name: 'IH', rect: [cx - 375, cy - 250, cx + 375, cy + 250] });
    }
    if (f.kind === 'toko') K.push({ lv: f.lv, kind: 'toko', name: '床の間', rect: fp, face: [Math.round(Math.sin(f.rot * Math.PI / 180)), Math.round(Math.cos(f.rot * Math.PI / 180))] });
    if (f.kind === 'kamidana') K.push({ lv: f.lv, kind: 'kamidana', name: '神棚', rect: fp, face: [Math.round(Math.sin(f.rot * Math.PI / 180)), Math.round(Math.cos(f.rot * Math.PI / 180))] });
  });
  const kit = plan.fixtures.filter(f => ['kitchen', 'kitchenI', 'cupboard'].includes(f.kind) && f.lv === '1F').map(f => f.kind === 'kitchen' ? [f.x - f.w / 2, f.y - f.d / 2, f.x + f.w / 2, f.y + f.d / 2] : H.footprint(f.x, f.y, f.w, f.d, f.rot));
  if (kit.length) K.push({ lv: '1F', kind: 'kitchen', name: 'キッチン全体（本体＋通路＋カップボード）', rect: [Math.min(...kit.map(r => r[0])), Math.min(...kit.map(r => r[1])), Math.max(...kit.map(r => r[2])), Math.max(...kit.map(r => r[3]))] });
  const RK = { wc: 'wcroom', bath: 'bathroom', ldry: 'ldryroom', datsui: 'ldryroom', washroom: 'washroom', master: 'master', son: 'son' };
  plan.rooms.filter(r => RK[r.role] && r.phase !== 'future').forEach(r => K.push({ lv: r.lv, kind: RK[r.role], name: `${r.lv} ${r.name}`, poly: r.poly }));
  plan.rooms.filter(r => r.role === 'stair' && r.lv !== 'R').forEach(r => K.push({ lv: r.lv, kind: 'stair', name: `${r.lv} ${r.name}`, poly: r.poly }));
  (extra || []).forEach(e => K.push(e));
  return K;
}
function finish(plan) {
  plan.fixtures.forEach(f => {
    const ldk = plan.rooms.find(r => r.role === 'ldk');
    if (ldk && f.lv === '1F' && H.inPoly(f.x, f.y, ldk.poly)) f.ldk = true;
  });
  plan.kaso = kasoFrom(plan, plan.kasoExtra);
  delete plan.kasoExtra;
  return plan;
}
function base(key, label) {
  const p = clone(EX);
  p.key = key; p.label = label; p.outline = OUTLINE; p.skylight = null;
  p.walls = { '1F': extWalls('1F'), '2F': extWalls('2F'), 'R': clone(EX.walls.R) };
  p.openings = EX.openings.filter(o => o.t === 'entry' || o.gable || (o.lv === '2F' && (o.code === '16018' || o.code === '06018')));
  return p;
}
function addAuto(p, opts = {}) {
  ['1F', '2F'].forEach(L => {
    let ws = phasedWalls(p.rooms, L);
    (opts.low || []).filter(l => l.lv === L).forEach(l => ws.forEach(w => {
      const mx = (w[0] + w[2]) / 2, my = (w[1] + w[3]) / 2;
      if (mx >= l.rect[0] && mx <= l.rect[2] && my >= l.rect[1] && my <= l.rect[3]) { w[5] = w[5] || null; w[6] = { ...(w[6] || {}), z1: l.z1 }; }
    }));
    p.walls[L] = p.walls[L].concat(ws);
  });
}

/* =================================================================== 既存 */
function existing() {
  const p = clone(EX);
  p.key = 'existing'; p.label = '既存'; p.outline = OUTLINE;
  const role = { ldk: 'ldk', st1: 'stair', pt: 'store', mono: 'store', cl1: 'store', hall1: 'hall', ldry: 'ldry', wc1: 'wc', ub: 'bath', genkan: 'genkan', sic: 'store', r4: 'kid', r3: 'master', cl4: 'store', cl3: 'store', land: 'hall', st2: 'stair', hall2: 'hall', r2: 'kid', cl2: 'store', wc2: 'wc', wic: 'store', r1: 'son', bal: 'outdoor', attic: 'attic' };
  p.rooms.forEach(r => { r.role = role[r.id]; if (['ldk', 'r1', 'r2', 'r3', 'r4'].includes(r.id)) r.hab = true; });
  p.rooms.find(r => r.id === 'r3').note = '北西寄りのため主寝室候補として判定';
  p.rooms.find(r => r.id === 'r1').note = '東端のため長男室候補として判定';
  const S = { pt: ['food', 4], mono: ['daily', 4], sic: ['entry', 4], wic: ['clothes', 4] };
  p.fixtures.forEach(f => {
    if (f.kind === 'cupboard') { f.store = 'food'; f.shelves = 3; }
    if (f.kind === 'shelf') { const r = p.rooms.find(q => q.lv === f.lv && H.inPoly(f.x, f.y, q.poly)); const s = r && S[r.id]; if (s) { f.store = s[0]; f.shelves = s[1]; } }
    if (f.kind === 'shoecab') { f.store = 'entry'; f.shelves = 7; }
    if (f.kind === 'hanger' || f.kind === 'closet') f.store = 'clothes';
  });
  p.meta = {
    title: '既存図面（オウミ住宅 R8/11/30）', short: '既存',
    aim: '比較の基準。設計士から受け取った最新図面をそのまま再現しています。',
    changes: ['変更なし（基準）'],
    tradeoffs: ['LDK にトップライトがあり、採光はこれで満たしている（設計士回答）。', '2F 洋室② は採光計算NGで、申請上は納戸。', 'キッチンのシンクとIHが建物中心のすぐ近くにある。', '浴室が北東（方位A）の外周にある。'],
    ask: [],
    living: [0, 0, 5460, 3640], entry: ENTRY,
    nodes: { genkan: [900, 11650], fridge: [5000, 6700], pantry: [455, 7280], sink: [2815, 6800], dining: [2290, 4540], washer: [4500, 9570], pole: [3300, 9536], clothes: null, datsui: [2600, 9300], bath: [4550, 10700], basin: [3280, 8950], wc: [2700, 10465], stair: [1300, 5000], stair2: [1365, 7960] }
  };
  p.kaso = kasoFrom(p, [{ lv: '1F', kind: 'drain', name: '浴室 排水口', rect: [3900, 10250, 4050, 10400] }]);
  return p;
}

/* =================================================================== C案 */
function planC() {
  const p = base('C', 'C 総合バランス');
  const F = '1F', S = '2F';
  p.rooms = [
    room(F, 'ldk', 'LDK', [[0, 0], [5460, 0], [5460, 8190], [910, 8190], [910, 4550], [0, 4550]], { jo: true, role: 'ldk', hab: true, grain: 'y', p: [2700, 4800] }),
    room(F, 'st1', '階段', [0, 4550, 910, 6370], { role: 'stair', noCeil: true, noLabel: true }),
    room(F, 'mono', '物入', [0, 6370, 910, 7280], { role: 'store', noCeil: true }),
    room(F, 'hallU', 'ホール', [0, 7280, 910, 8190], { role: 'hall', noCeil: true, noLabel: true }),
    room(F, 'hall1', 'ホール', [[0, 8190], [910, 8190], [910, 9555], [1820, 9555], [1820, 10920], [0, 10920]], { role: 'hall', p: [455, 9700] }),
    room(F, 'wc1', 'トイレ', [910, 8190, 1820, 9555], { role: 'wc' }),
    room(F, 'ldry', 'ランドリー・脱衣', [[1820, 8190], [5460, 8190], [5460, 10010], [3640, 10010], [3640, 10465], [1820, 10465]], { jo: true, role: 'ldry', grain: 'x', p: [3500, 9500] }),
    room(F, 'ub', '浴室', [1820, 10465, 3640, 12285], { role: 'bath', sub: '1616', floor: 'ub' }),
    room(F, 'fc', 'ファミリークローゼット', [3640, 10010, 5460, 12285], { role: 'store', jo: true }),
    room(F, 'genkan', '玄関', [0, 10920, 1820, 12285], { role: 'genkan', floor: 'tile', drop: 150 }),
    room(S, 'wic', 'WIC', [0, 910, 1820, 2730], { role: 'store' }),
    room(S, 'nando', '納戸', [0, 2730, 1820, 4550], { role: 'store' }),
    room(S, 'master', '主寝室', [1820, 910, 5460, 4550], { role: 'master', hab: true, jo: true }),
    room(S, 'land', '階段ホール', [0, 4550, 910, 5460], { role: 'hall', noLabel: true }),
    room(S, 'st2', '階段', [0, 5460, 910, 8190], { role: 'stair', noFloor: true, noCeil: true, noLabel: true }),
    room(S, 'hall2', 'ホール', [[910, 4550], [2730, 4550], [2730, 5460], [1820, 5460], [1820, 9100], [3185, 9100], [3185, 10010], [910, 10010]], { role: 'hall', p: [1365, 7300] }),
    room(S, 'kp', '子ども部屋（今は一体）', [[2730, 4550], [5460, 4550], [5460, 9100], [1820, 9100], [1820, 5460], [2730, 5460]], { role: 'kid', hab: true, jo: true, phase: 'now', p: [3640, 6800] }),
    room(S, 'ka', '子ども部屋2', [[2730, 4550], [5460, 4550], [5460, 6825], [1820, 6825], [1820, 5460], [2730, 5460]], { role: 'kid', hab: true, jo: true, phase: 'future', p: [3640, 5700] }),
    room(S, 'kb', '子ども部屋3', [1820, 6825, 5460, 9100], { role: 'kid', hab: true, jo: true, phase: 'future' }),
    room(S, 'wc2', 'トイレ', [0, 8190, 910, 10010], { role: 'wc' }),
    room(S, 'son', '長男室', [[3185, 9100], [5460, 9100], [5460, 13195], [2277, 13195], [2277, 10010], [3185, 10010]], { role: 'son', hab: true, jo: true, grain: 'x', p: [3900, 11600] }),
    clone(EX.rooms.find(r => r.id === 'bal')),
    clone(EX.rooms.find(r => r.id === 'attic'))
  ];
  p.rooms.find(r => r.id === 'bal').role = 'outdoor';
  p.rooms.find(r => r.id === 'attic').role = 'attic';
  addAuto(p);
  p.openings.push(
    open(F, 'x', 910, 4550, 5406),
    fold(F, 'x', 910, 6450, 7200),
    door(F, 'x', 910, 7400, 8100, 'b', -1),
    open(F, 'y', 8190, 0, 910),
    door(F, 'x', 910, 8350, 9050, 'a', -1),
    open(F, 'y', 10920, 0, 1820),
    door(F, 'x', 1820, 9700, 10400, 'a', 1),
    fold(F, 'y', 10465, 2750, 3450),
    slide(F, 'y', 10010, 3800, 4600, 'b', -1),
    slide(F, 'y', 8190, 3900, 4650, 'a', 1),
    win(F, 'y', 0, 300, 1650, 0, 2000, '13520', 'slide', { shutter: true }),
    win(F, 'y', 0, 3300, 4650, 0, 2000, '13520', 'slide', { shutter: true }),
    win(F, 'x', 0, 1905, 3555, 0, 2200, '16522', 'slide', { shutter: true }),
    win(F, 'x', 0, 10215, 10905, 1780, 300, '06903', 'vent'),
    win(F, 'x', 5460, 1300, 2950, 1780, 300, '16503', 'fix'),
    win(F, 'x', 5460, 5400, 7050, 0, 2000, '16520', 'slide', { shutter: true }),
    win(F, 'x', 5460, 8400, 9800, 1180, 900, '14009', 'slide'),
    win(F, 'x', 5460, 10800, 11500, 1780, 300, '06903', 'vent'),
    win(F, 'y', 12285, 2300, 2900, 1180, 900, '06009', 'vent'),
    open(S, 'x', 910, 4550, 8190), open(S, 'y', 5460, 0, 910),
    fold(S, 'x', 1820, 1000, 1700),
    door(S, 'y', 4550, 1000, 1700, 'a', -1),
    door(S, 'y', 4550, 1900, 2620, 'b', -1),
    door(S, 'x', 2730, 4650, 5370, 'a', 1),
    door(S, 'x', 1820, 7000, 7720, 'a', 1),
    door(S, 'x', 910, 8480, 9180, 'b', 1),
    door(S, 'x', 3185, 9200, 9920, 'a', 1),
    win(S, 'y', 910, 2100, 3600, 1180, 900, '15009', 'slide'),
    win(S, 'y', 910, 3800, 5300, 1180, 900, '15009', 'slide'),
    win(S, 'x', 5460, 2100, 3600, 1180, 900, '15009', 'slide'),
    win(S, 'x', 0, 2790, 3150, 1180, 900, '03609', 'vent'),
    win(S, 'y', 910, 400, 1300, 1780, 300, '09003', 'fix'),
    win(S, 'x', 0, 5600, 7250, 1780, 300, '16503', 'fix'),
    win(S, 'x', 5460, 4900, 6400, 1180, 900, '15009', 'slide'),
    win(S, 'x', 5460, 7300, 8800, 1180, 900, '15009', 'slide'),
    win(S, 'x', 0, 9300, 9660, 1180, 900, '03609', 'vent'),
    win(S, 'y', 13195, 3100, 4600, 1180, 900, '15009', 'slide'),
    win(S, 'x', 5460, 10500, 12000, 1180, 900, '15009', 'slide')
  );
  p.stairs = clone(EX.stairs); p.rails = clone(EX.rails);
  const k = fx(F, 'kitchenI', 'キッチン Panasonic Sクラス W2700（ペニンシュラ）', 3466, 2450, 2700, 933, 900, 90, { sink: 600, ih: -875 });
  p.fixtures = [
    k,
    fx(F, 'cupboard', 'カップボード W2700 D450', 5160, 2450, 2700, 450, 850, 270, { store: 'food', shelves: 3 }),
    fx(F, 'pantry', 'パントリー収納 W900 D600', 5085, 550, 900, 600, 2200, 270, { store: 'food', shelves: 6 }),
    fx(F, 'toko', '床の間（飾り床） W1365 D600 H120', 2502, 375, 1365, 600, 120, 0),
    fx(F, 'kamidana', '造作神棚 W900 D380', 2502, 265, 900, 380, 500, 0, { z: 1950 }),
    fx(F, 'toilet', 'トイレ TOTO ZJ2', 1450, 9140, 400, 700, 800, 180),
    fx(F, 'handwash', '手洗い', 1645, 8500, 400, 220, 850, 270),
    fx(F, 'basin', '洗面台 W750', 2160, 8640, 750, 550, 850, 90),
    fx(F, 'washpan', '防水パン W640', 2215, 9340, 640, 640, 60, 90),
    fx(F, 'pole', '室内物干し①', 3950, 9100, 2400, 30, 0, 0), fx(F, 'pole', '室内物干し②', 3950, 9450, 2400, 30, 0, 0), fx(F, 'pole', '室内物干し③', 3950, 9800, 2400, 30, 0, 0),
    fx(F, 'bath', '浴槽 1616', 2260, 11375, 1600, 750, 550, 90),
    fx(F, 'hanger', 'ハンガーパイプ＋枕棚', 4550, 11910, 1600, 600, 1900, 180, { store: 'clothes' }),
    fx(F, 'hanger', 'ハンガーパイプ＋枕棚', 5085, 10950, 1300, 600, 1900, 270, { store: 'clothes' }),
    fx(F, 'shelf', '棚 D300（ベビーカー・外遊び）', 3855, 10900, 1200, 300, 1800, 90, { store: 'daily', shelves: 4 }),
    fx(F, 'shoecab', 'シューズボックス W1200 トール', 1555, 11600, 1200, 400, 2100, 270, { store: 'entry', shelves: 7 }),
    fx(S, 'toilet', 'トイレ TOTO ZJ2', 455, 9580, 400, 700, 800, 180),
    fx(S, 'handwash', '手洗い', 455, 8365, 400, 220, 850, 0),
    fx(S, 'hanger', 'WIC ハンガーパイプ', 910, 1285, 1600, 600, 1900, 0, { store: 'clothes' }),
    fx(S, 'shelf', 'WIC 棚 D450', 300, 2100, 1000, 450, 1800, 90, { store: 'clothes', shelves: 4 }),
    fx(S, 'shelf', '納戸 棚 D300', 910, 2945, 1600, 300, 1800, 0, { store: 'daily', shelves: 4 }),
    fx(S, 'hanger', 'クローゼット（子2）', 2185, 6150, 1200, 600, 1900, 90, { store: 'clothes' }),
    fx(S, 'hanger', 'クローゼット（子3）', 3640, 8725, 1700, 600, 1900, 180, { store: 'clothes' }),
    fx(S, 'hanger', 'クローゼット（長男）', 3800, 12820, 1600, 600, 1900, 180, { store: 'clothes' })
  ];
  FID = 0; const pre = 'c';
  p.furniture = [
    fu(pre, F, 'dining', 'ダイニングテーブル W1800', 1850, 2200, 90, 1800, 900, 720),
    ...[1600, 2200, 2800].map(y => fu(pre, F, 'chair', 'チェア', 1150, y, 90, 450, 500, 800)),
    ...[1600, 2200, 2800].map(y => fu(pre, F, 'chair', 'チェア', 2550, y, 270, 450, 500, 800)),
    fu(pre, F, 'fridge', '冷蔵庫 W685', 5035, 4200, 270, 685, 700, 1830),
    fu(pre, F, 'fridge', 'セカンド冷凍庫', 400, 6825, 90, 600, 650, 1450),
    fu(pre, F, 'sofa', 'ソファ W3000', 3200, 5450, 0, 3000, 900, 800),
    fu(pre, F, 'tvboard', 'TVボード W1800（85型）', 2950, 7900, 180, 1800, 450, 450),
    fu(pre, F, 'rug', 'ラグ 2000×1400', 3200, 6650, 0, 2000, 1400, 10),
    fu(pre, F, 'chest', 'おもちゃ収納 W800', 5155, 7650, 270, 800, 450, 900),
    fu(pre, F, 'washer', '洗濯乾燥機 TW-127XH3（仮寸法）', 2215, 9340, 90, 600, 650, 1050),
    fu(pre, F, 'counter', 'たたみカウンター W1500', 5160, 9050, 270, 1500, 450, 850),
    fu(pre, S, 'bed', 'ベッド ダブル', 4350, 2950, 270, 1400, 2030, 450),
    fu(pre, S, 'chest', 'チェスト W800', 2300, 1250, 0, 800, 450, 900),
    fu(pre, S, 'bed', 'ベッド シングル（家族で就寝）', 4350, 6900, 270, 1000, 2030, 450, { phase: 'now' }),
    fu(pre, S, 'bed', 'ベッド シングル（家族で就寝）', 4350, 7900, 270, 1000, 2030, 450, { phase: 'now' }),
    fu(pre, S, 'rug', 'プレイマット', 2900, 6100, 0, 1600, 1200, 10, { phase: 'now' }),
    fu(pre, S, 'bed', 'ベッド シングル', 4350, 6150, 270, 1000, 2030, 450, { phase: 'future' }),
    fu(pre, S, 'desk', '学習机 W800', 4950, 5020, 270, 800, 600, 720, { phase: 'future' }),
    fu(pre, S, 'bed', 'ベッド シングル', 4350, 7500, 270, 1000, 2030, 450, { phase: 'future' }),
    fu(pre, S, 'desk', '学習机 W1000', 2900, 7500, 90, 1000, 600, 720, { phase: 'future' }),
    fu(pre, S, 'bed', 'ベッド シングル', 3400, 10600, 90, 1000, 2030, 450),
    fu(pre, S, 'desk', '学習机 W1100', 5000, 12450, 270, 1100, 600, 720)
  ];
  p.meta = {
    title: 'C案：総合バランス（推奨候補）', short: 'C',
    aim: '家相（鬼門・裏鬼門・建物中央に水回りを置かない）を方位A・Bの両方で満たしつつ、LDK25帖と正方形に近いリビングを保つ案です。',
    changes: [
      'キッチンを建物中央から北西寄り（方位A）へ移し、ペニンシュラ型にした。シンクとIHは方位A・Bとも鬼門・裏鬼門・正中線・四隅線から外れる位置。',
      'リビングを建物中央（東側半分）に置き、ほぼ正方形（約4,550×3,890）にした。建物中央は家具の少ない開けた空間になる。',
      '浴室を北東（方位A）から南寄りへ移し、1616 に変更。',
      'ランドリーは脱衣兼用で約4.5帖。洗濯機・洗面台は両方位の安全範囲に置いた。隣にファミリークローゼット。',
      'トイレを玄関から離し、1F・2Fのトイレを上下に重ねた（配管が短い）。',
      '床の間・神棚は西の壁（方位A：西／方位B：北西）に置き、正面は東（A）・南東（B）を向く。真上は2Fのない下屋。',
      'トップライトをなくし、西・南・北の窓を増やした。',
      '2F：主寝室を北西、長男室を東に。子ども部屋2室は今は一体、将来は中央で間仕切る。洋室②の採光NGは北面の窓で解消を狙う。'
    ],
    tradeoffs: [
      'キッチンが玄関とランドリーから遠い。玄関→冷蔵庫、キッチン→洗濯機の歩行距離は既存より長い。',
      '玄関収納はシューズボックスのみ。ベビーカー等は1Fファミリークローゼットに置く想定。',
      'ランドリー・ファミリークローゼットの一部が方位Aの鬼門にかかる（部屋全体の判定。洗濯機など設備は外れている）。',
      'トイレ・ランドリーは外部に面さない、または窓が小さく、換気扇が前提。',
      '2Fホールが長め（約7.0㎡）。'
    ],
    ask: [
      'キッチン移設に伴う給排水・ダクト（レンジフード排気を西面へ）の経路。',
      'リビング上部（2F 子ども部屋）の梁せいと、LDK東側の大空間を支える梁スパン。',
      '床の間・神棚まわりの壁下地補強、テレビ壁（LDK東面）の下地補強。',
      '北面・西面の窓追加で採光計算が成立するか（隣地距離を含め要確認）。',
      '浴室1616 の設置寸法、配管勾配（1Fトイレ・浴室・洗濯機の排水）。',
      '方位（真北）の確定。A・B どちらが正しいかで家相判定が変わる。'
    ],
    living: [910, 4300, 5460, 8190], entry: ENTRY,
    nodes: { genkan: [900, 11600], fridge: [4450, 4200], pantry: [4500, 550], sink: [4300, 1850], dining: [1850, 3300], washer: [2800, 9340], pole: [3950, 9450], clothes: [4550, 11200], datsui: [3000, 10200], bath: [2900, 11400], basin: [2700, 8640], wc: [1150, 8700], stair: [1300, 5000], stair2: [1365, 7960] }
  };
  p.kasoExtra = [{ lv: '1F', kind: 'drain', name: '浴室 排水口', rect: [3150, 10600, 3300, 10750] }];
  return finish(p);
}

/* =================================================================== B案 */
function planB() {
  const p = base('B', 'B 家事・収納');
  const F = '1F', S = '2F';
  p.rooms = [
    room(F, 'ldk', 'LDK', [[0, 0], [5460, 0], [5460, 7735], [910, 7735], [910, 4550], [0, 4550]], { jo: true, role: 'ldk', hab: true, grain: 'y', p: [2600, 2600] }),
    room(F, 'st1', '階段', [0, 4550, 910, 6370], { role: 'stair', noCeil: true, noLabel: true }),
    room(F, 'mono', '物入', [0, 6370, 910, 7735], { role: 'store', noCeil: true }),
    room(F, 'wc1', 'トイレ', [0, 7735, 910, 9100], { role: 'wc' }),
    room(F, 'hall1', 'ホール', [910, 7735, 1820, 10920], { role: 'hall' }),
    room(F, 'sic', 'SIC', [0, 9100, 910, 10920], { role: 'store', floor: 'tile', drop: 150 }),
    room(F, 'genkan', '玄関', [0, 10920, 1820, 12285], { role: 'genkan', floor: 'tile', drop: 150 }),
    room(F, 'pt', 'パントリー', [1820, 7735, 3640, 9100], { role: 'store', jo: true }),
    room(F, 'wash', '洗面', [1820, 9100, 2730, 10465], { role: 'washroom' }),
    room(F, 'datsui', '脱衣', [2730, 9100, 3640, 10465], { role: 'datsui' }),
    room(F, 'ub', '浴室', [1820, 10465, 3640, 12285], { role: 'bath', sub: '1616', floor: 'ub' }),
    room(F, 'ldry', 'ランドリー', [3640, 7735, 5460, 12285], { role: 'ldry', jo: true, grain: 'x' }),
    room(S, 'fc2', 'ファミリー収納', [0, 910, 1820, 4550], { role: 'store', jo: true }),
    room(S, 'wic', 'WIC', [1820, 910, 2730, 4550], { role: 'store' }),
    room(S, 'master', '主寝室', [2730, 910, 5460, 4550], { role: 'master', hab: true, jo: true }),
    room(S, 'land', '階段ホール', [0, 4550, 910, 5460], { role: 'hall', noLabel: true }),
    room(S, 'st2', '階段', [0, 5460, 910, 8190], { role: 'stair', noFloor: true, noCeil: true, noLabel: true }),
    room(S, 'hall2', 'ホール', [[910, 4550], [3640, 4550], [3640, 5460], [1820, 5460], [1820, 9100], [3185, 9100], [3185, 10010], [910, 10010]], { role: 'hall', p: [1365, 7300] }),
    room(S, 'kp', '子ども部屋（今は一体）', [[3640, 4550], [5460, 4550], [5460, 9100], [1820, 9100], [1820, 5460], [3640, 5460]], { role: 'kid', hab: true, jo: true, phase: 'now', p: [3640, 7000] }),
    room(S, 'ka', '子ども部屋2', [[3640, 4550], [5460, 4550], [5460, 6825], [1820, 6825], [1820, 5460], [3640, 5460]], { role: 'kid', hab: true, jo: true, phase: 'future', p: [3640, 6100] }),
    room(S, 'kb', '子ども部屋3', [1820, 6825, 5460, 9100], { role: 'kid', hab: true, jo: true, phase: 'future' }),
    room(S, 'wc2', 'トイレ', [0, 8190, 910, 10010], { role: 'wc' }),
    room(S, 'son', '長男室', [[3185, 9100], [5460, 9100], [5460, 13195], [2277, 13195], [2277, 10010], [3185, 10010]], { role: 'son', hab: true, jo: true, grain: 'x', p: [3900, 11600] }),
    clone(EX.rooms.find(r => r.id === 'bal')),
    clone(EX.rooms.find(r => r.id === 'attic'))
  ];
  p.rooms.find(r => r.id === 'bal').role = 'outdoor';
  p.rooms.find(r => r.id === 'attic').role = 'attic';
  addAuto(p);
  p.openings.push(
    open(F, 'x', 910, 4550, 5406),
    fold(F, 'x', 910, 6450, 7250),
    door(F, 'y', 7735, 1000, 1720, 'a', 1),
    door(F, 'y', 7735, 1900, 2620, 'a', 1),
    slide(F, 'x', 910, 7850, 8550, 'b', 1),
    open(F, 'y', 10920, 0, 1820),
    slide(F, 'x', 1820, 7950, 8550, 'b', 1),
    door(F, 'x', 3640, 7850, 8550, 'a', 1),
    door(F, 'x', 1820, 9750, 10400, 'b', 1),
    slide(F, 'x', 2730, 9750, 10400, 'a', 1),
    fold(F, 'y', 10465, 2800, 3500),
    door(F, 'x', 3640, 9200, 9900, 'a', 1),
    win(F, 'y', 0, 1905, 3555, 0, 2200, '16522', 'slide', { shutter: true }),
    win(F, 'x', 0, 1905, 3555, 0, 2000, '16520', 'slide', { shutter: true }),
    win(F, 'x', 0, 10215, 10905, 1780, 300, '06903', 'vent'),
    win(F, 'x', 5460, 1930, 3530, 1180, 900, '16009', 'slide', { shutter: true }),
    win(F, 'x', 5460, 4000, 5300, 1180, 900, '13009', 'slide'),
    win(F, 'x', 5460, 8300, 9900, 1180, 900, '16009', 'slide'),
    win(F, 'x', 5460, 10800, 11500, 1780, 300, '06903', 'vent'),
    win(F, 'y', 12285, 2400, 3000, 1180, 900, '06009', 'vent'),
    open(S, 'x', 910, 4550, 8190), open(S, 'y', 5460, 0, 910),
    door(S, 'y', 4550, 1000, 1700, 'a', -1),
    fold(S, 'y', 4550, 1950, 2650),
    fold(S, 'x', 2730, 1000, 1700),
    door(S, 'y', 4550, 2800, 3520, 'b', -1),
    door(S, 'x', 3640, 4650, 5370, 'a', 1),
    door(S, 'x', 1820, 7000, 7720, 'a', 1),
    door(S, 'x', 910, 8480, 9180, 'b', 1),
    door(S, 'x', 3185, 9200, 9920, 'a', 1),
    win(S, 'y', 910, 2965, 4465, 1180, 900, '15009', 'slide'),
    win(S, 'y', 910, 400, 1300, 1780, 300, '09003', 'fix'),
    win(S, 'x', 5460, 2100, 3600, 1180, 900, '15009', 'slide'),
    win(S, 'x', 0, 2790, 3150, 1180, 900, '03609', 'vent'),
    win(S, 'x', 0, 5600, 7250, 1780, 300, '16503', 'fix'),
    win(S, 'x', 5460, 4900, 6400, 1180, 900, '15009', 'slide'),
    win(S, 'x', 5460, 7300, 8800, 1180, 900, '15009', 'slide'),
    win(S, 'x', 0, 9300, 9660, 1180, 900, '03609', 'vent'),
    win(S, 'y', 13195, 3100, 4600, 1180, 900, '15009', 'slide'),
    win(S, 'x', 5460, 10500, 12000, 1180, 900, '15009', 'slide')
  );
  p.stairs = clone(EX.stairs); p.rails = clone(EX.rails);
  p.fixtures = [
    fx(F, 'kitchen', 'キッチン Panasonic Sクラス W2700', 3215, 5517, 2700, 933, 900, 0, { cutX: 3640, cutY: 5328 }),
    fx(F, 'cupboard', 'カップボード W2700 D650', 4035, 7345, 2700, 650, 850, 180, { store: 'food', shelves: 3 }),
    fx(F, 'toko', '床の間（飾り床） W1290 D600 H120', 4740, 375, 1290, 600, 120, 0),
    fx(F, 'kamidana', '造作神棚 W900 D380', 4740, 265, 900, 380, 500, 0, { z: 1950 }),
    fx(F, 'toilet', 'トイレ TOTO ZJ2', 455, 8685, 400, 700, 800, 180),
    fx(F, 'handwash', '手洗い', 455, 7915, 400, 220, 850, 0),
    fx(F, 'shelf', 'パントリー棚 D300', 2730, 8885, 1650, 300, 2000, 180, { store: 'food', shelves: 5 }),
    fx(F, 'basin', '洗面台 W750（来客用）', 2275, 9415, 750, 500, 850, 0),
    fx(F, 'shelf', 'タオル棚 D300', 3185, 9315, 700, 300, 1800, 0, { store: 'daily', shelves: 4 }),
    fx(F, 'bath', '浴槽 1616', 2730, 11835, 1600, 750, 550, 180),
    fx(F, 'washpan', '防水パン W640', 4035, 10620, 640, 640, 60, 90),
    fx(F, 'pole', '室内物干し①', 4200, 8700, 1600, 30, 0, 90), fx(F, 'pole', '室内物干し②', 4550, 8700, 1600, 30, 0, 90), fx(F, 'pole', '室内物干し③', 4900, 8700, 1600, 30, 0, 90),
    fx(F, 'hanger', '家族の衣類 ハンガーパイプ', 5085, 11200, 1700, 600, 1900, 270, { store: 'clothes' }),
    fx(F, 'shelf', '下着・パジャマ棚 D300', 3855, 11600, 1200, 300, 1800, 90, { store: 'clothes', shelves: 6 }),
    fx(F, 'shelf', 'SIC 棚 D300', 225, 10000, 1600, 300, 1800, 90, { store: 'entry', shelves: 5 }),
    fx(F, 'shoecab', 'シューズボックス W800 トール', 1555, 11800, 800, 400, 2100, 270, { store: 'entry', shelves: 7 }),
    fx(S, 'toilet', 'トイレ TOTO ZJ2', 455, 9580, 400, 700, 800, 180),
    fx(S, 'handwash', '手洗い', 455, 8365, 400, 220, 850, 0),
    fx(S, 'hanger', 'ファミリー収納 ハンガー', 910, 1285, 1600, 600, 1900, 0, { store: 'clothes' }),
    fx(S, 'shelf', 'ファミリー収納 棚 D300', 225, 2850, 1700, 300, 1800, 90, { store: 'daily', shelves: 5 }),
    fx(S, 'shelf', 'ファミリー収納 棚 D300', 1605, 2850, 1700, 300, 1800, 270, { store: 'daily', shelves: 5 }),
    fx(S, 'hanger', 'WIC ハンガーパイプ', 2185, 2700, 1800, 600, 1900, 90, { store: 'clothes' }),
    fx(S, 'hanger', 'クローゼット（子2）', 2185, 6150, 1200, 600, 1900, 90, { store: 'clothes' }),
    fx(S, 'hanger', 'クローゼット（子3）', 3640, 8725, 1700, 600, 1900, 180, { store: 'clothes' }),
    fx(S, 'hanger', 'クローゼット（長男）', 3800, 12820, 1600, 600, 1900, 180, { store: 'clothes' })
  ];
  FID = 0; const pre = 'b';
  p.furniture = [
    fu(pre, F, 'sofa', 'ソファ W3000', 2600, 525, 0, 3000, 900, 800),
    fu(pre, F, 'tvboard', 'TVボード W1800', 300, 2378, 90, 1800, 450, 450),
    fu(pre, F, 'dining', 'ダイニングテーブル W1800', 2978, 3900, 90, 1800, 800, 720),
    ...[3450, 4350].map(y => fu(pre, F, 'chair', 'チェア', 2290, y, 90, 450, 500, 800)),
    ...[3450, 4350].map(y => fu(pre, F, 'chair', 'チェア', 3665, y, 270, 450, 500, 800)),
    fu(pre, F, 'chair', 'チェア', 2978, 2750, 0, 450, 500, 800),
    fu(pre, F, 'fridge', '冷蔵庫 W685', 5000, 5680, 0, 685, 700, 1830),
    fu(pre, F, 'fridge', 'セカンド冷凍庫', 400, 7100, 90, 600, 650, 1450),
    fu(pre, F, 'washer', '洗濯乾燥機 TW-127XH3（仮寸法）', 4035, 10620, 90, 600, 650, 1050),
    fu(pre, F, 'counter', 'たたみカウンター W1500', 5160, 9000, 270, 1500, 450, 850),
    fu(pre, S, 'bed', 'ベッド ダブル', 4350, 2700, 270, 1400, 2030, 450),
    fu(pre, S, 'bed', 'ベッド シングル（家族で就寝）', 4350, 6900, 270, 1000, 2030, 450, { phase: 'now' }),
    fu(pre, S, 'bed', 'ベッド シングル（家族で就寝）', 4350, 7900, 270, 1000, 2030, 450, { phase: 'now' }),
    fu(pre, S, 'bed', 'ベッド シングル', 4350, 6150, 270, 1000, 2030, 450, { phase: 'future' }),
    fu(pre, S, 'desk', '学習机 W800', 4950, 5020, 270, 800, 600, 720, { phase: 'future' }),
    fu(pre, S, 'bed', 'ベッド シングル', 4350, 7500, 270, 1000, 2030, 450, { phase: 'future' }),
    fu(pre, S, 'desk', '学習机 W1000', 2900, 7500, 90, 1000, 600, 720, { phase: 'future' }),
    fu(pre, S, 'bed', 'ベッド シングル', 3400, 10600, 90, 1000, 2030, 450),
    fu(pre, S, 'desk', '学習机 W1100', 5000, 12450, 270, 1100, 600, 720)
  ];
  p.meta = {
    title: 'B案：家事動線・収納を最大化', short: 'B',
    aim: '洗う→干す→しまうをランドリー内で完結させ、玄関→パントリー→キッチンの買い物動線と、各所の収納量を最大にする案です。',
    changes: [
      '階段は既存位置のまま（構造・小屋裏動線を変えない）。',
      'ランドリーを5帖（脱衣と分離）にし、物干しバー3本・家族の衣類収納・たたみカウンターを置いた。',
      '脱衣所を独立させ、洗面所は廊下から入れる独立型（来客が脱衣所を通らない）。',
      '玄関ホール→パントリー→キッチンの買い物動線。パントリーはランドリーにも抜けられる（家事の回遊）。',
      '浴室を1616に変更し、東端の南寄り（方位A）へ。',
      'トップライトをなくし、南面の窓を大きくした。',
      '2F：ファミリー収納4帖＋WIC 2帖。主寝室は北西。'
    ],
    tradeoffs: [
      'LDKは約23.7帖で、目標25帖に対し約1.3帖（約2.2㎡）不足。リビングの奥行きも既存並み。',
      'キッチンは既存位置に近く、シンク・IHが建物中心付近にある（家相の重大抵触が残る）。',
      'ランドリーは方位Aの鬼門にほぼ全体がかかる。',
      '1Fトイレは階段下（踊り場下）で、天井高に注意。',
      '2Fホールは約7.9㎡と大きい。'
    ],
    ask: [
      'ランドリー（北側）の物干しバー下地、除湿・換気計画。',
      'パントリー・洗面・脱衣を細かく区切るため、間仕切り壁と建具が増える（コスト）。',
      '踊り場下トイレの天井高と梁の位置。',
      'トップライトなしでLDK採光が成立するか（南面掃き出し窓の追加で要確認）。'
    ],
    living: [0, 0, 5460, 3150], entry: ENTRY,
    nodes: { genkan: [900, 11600], fridge: [5000, 6300], pantry: [2700, 8300], sink: [2815, 6400], dining: [2290, 3900], washer: [4650, 10620], pole: [4550, 8700], clothes: [4600, 11200], datsui: [3185, 9800], bath: [2730, 11000], basin: [2275, 9900], wc: [455, 8200], stair: [1300, 5000], stair2: [1365, 7960] }
  };
  p.kasoExtra = [{ lv: '1F', kind: 'drain', name: '浴室 排水口', rect: [3200, 10600, 3350, 10750] }];
  return finish(p);
}

/* =================================================================== A案 */
function planA() {
  const p = base('A', 'A LDK最大');
  const F = '1F', S = '2F';
  p.rooms = [
    room(F, 'ldk', 'LDK', [0, 0, 5460, 8190], { jo: true, role: 'ldk', hab: true, grain: 'y', p: [2700, 4300] }),
    room(F, 'ldry', 'ランドリー・脱衣・洗面', [[0, 8190], [3640, 8190], [3640, 10465], [1820, 10465], [1820, 9100], [0, 9100]], { jo: true, role: 'ldry', grain: 'x', p: [2730, 9500] }),
    room(F, 'ub', '浴室', [0, 9100, 1820, 10920], { role: 'bath', sub: '1616', floor: 'ub' }),
    room(F, 'wc1', 'トイレ', [1820, 10465, 3640, 11375], { role: 'wc' }),
    room(F, 'genkan', '玄関', [0, 10920, 1820, 12285], { role: 'genkan', floor: 'tile', drop: 150 }),
    room(F, 'hall1', 'ホール', [[3640, 8190], [4550, 8190], [4550, 11560], [5460, 11560], [5460, 12285], [1820, 12285], [1820, 11375], [3640, 11375]], { role: 'hall', p: [4095, 10000] }),
    room(F, 'pt', 'パントリー', [4550, 8190, 5460, 9555], { role: 'store', noCeil: true }),
    room(F, 'st1', '階段', [4550, 9555, 5460, 11560], { role: 'stair', noFloor: true, noCeil: true, noLabel: true }),
    room(S, 'master', '主寝室', [0, 910, 5460, 3640], { role: 'master', hab: true, jo: true }),
    room(S, 'hall2', 'ホール', [[2277, 3640], [3185, 3640], [3185, 7280], [5460, 7280], [5460, 8410], [4550, 8410], [4550, 8190], [3185, 8190], [3185, 10010], [2277, 10010]], { role: 'hall', p: [2731, 5600] }),
    room(S, 'wic', 'WIC', [3185, 3640, 5460, 5460], { role: 'store', jo: true }),
    room(S, 'nando', '納戸', [3185, 5460, 5460, 7280], { role: 'store', jo: true }),
    room(S, 'kp', '子ども部屋（今は一体）', [0, 3640, 2277, 10010], { role: 'kid', hab: true, jo: true, phase: 'now' }),
    room(S, 'ka', '子ども部屋2', [0, 3640, 2277, 6825], { role: 'kid', hab: true, jo: true, phase: 'future' }),
    room(S, 'kb', '子ども部屋3', [0, 6825, 2277, 10010], { role: 'kid', hab: true, jo: true, phase: 'future' }),
    room(S, 'wc2', 'トイレ', [3185, 8190, 4550, 9100], { role: 'wc' }),
    room(S, 'son', '長男室', [[3185, 9100], [4550, 9100], [4550, 11560], [5460, 11560], [5460, 13195], [2277, 13195], [2277, 10010], [3185, 10010]], { role: 'son', hab: true, jo: true, grain: 'x', p: [3500, 11300] }),
    room(S, 'st2', '階段', [4550, 8410, 5460, 11560], { role: 'stair', noFloor: true, noLabel: true }),
    clone(EX.rooms.find(r => r.id === 'bal')),
    { ...clone(EX.rooms.find(r => r.id === 'attic')), floorPolys: undefined }
  ];
  p.rooms.find(r => r.id === 'bal').role = 'outdoor';
  p.rooms.find(r => r.id === 'attic').role = 'attic';
  addAuto(p, { low: [{ lv: F, rect: [4550, 9555, 5460, 9555], z1: 2300 }] });
  p.openings.push(
    slide(F, 'x', 3640, 9150, 9850, 'b', 1),
    fold(F, 'x', 1820, 9300, 10000),
    door(F, 'x', 3640, 10550, 11250, 'a', 1),
    open(F, 'x', 1820, 11375, 12285),
    door(F, 'y', 8190, 3700, 4420, 'a', 1),
    fold(F, 'y', 8190, 4650, 5350),
    open(F, 'y', 11560, 4550, 5460),
    win(F, 'y', 0, 1905, 3555, 0, 2200, '16522', 'slide', { shutter: true }),
    win(F, 'x', 0, 300, 1500, 0, 2000, '12020', 'slide', { shutter: true }),
    win(F, 'x', 0, 3800, 5450, 0, 2000, '16520', 'slide', { shutter: true }),
    win(F, 'x', 0, 8300, 9000, 1780, 300, '06903', 'vent'),
    win(F, 'x', 0, 9700, 10400, 1180, 900, '07009', 'vent'),
    win(F, 'x', 5460, 1930, 3530, 1180, 900, '16009', 'slide', { shutter: true }),
    win(F, 'x', 5460, 5000, 6650, 0, 2000, '16520', 'slide', { shutter: true }),
    win(F, 'x', 5460, 9900, 11400, 1780, 300, '15003', 'fix'),
    open(S, 'y', 8410, 4550, 5460),
    door(S, 'y', 3640, 2350, 3070, 'a', -1),
    fold(S, 'y', 3640, 4000, 4700),
    door(S, 'y', 7280, 3600, 4300, 'a', -1),
    door(S, 'x', 2277, 4500, 5220, 'a', -1),
    door(S, 'x', 2277, 8000, 8720, 'a', -1),
    door(S, 'y', 8190, 3300, 4000, 'a', -1),
    door(S, 'y', 10010, 2380, 3100, 'a', 1),
    win(S, 'y', 910, 997, 2497, 1180, 900, '15009', 'slide'),
    win(S, 'y', 910, 2965, 4465, 1180, 900, '15009', 'slide'),
    win(S, 'x', 5460, 1600, 3100, 1180, 900, '15009', 'slide'),
    win(S, 'x', 0, 2000, 2360, 1180, 900, '03609', 'vent'),
    win(S, 'x', 0, 4400, 5900, 1180, 900, '15009', 'slide'),
    win(S, 'x', 0, 7600, 9100, 1180, 900, '15009', 'slide'),
    win(S, 'x', 5460, 4200, 4560, 1180, 900, '03609', 'vent'),
    win(S, 'x', 5460, 6000, 6600, 1780, 300, '06003', 'vent'),
    win(S, 'x', 5460, 7500, 8200, 1180, 900, '06909', 'vent'),
    win(S, 'x', 5460, 9500, 11000, 1780, 300, '15003', 'fix'),
    win(S, 'y', 13195, 3000, 4500, 1180, 900, '15009', 'slide'),
    win(S, 'x', 5460, 12100, 12800, 1180, 900, '07009', 'vent')
  );
  p.stairs = [{ lv: '1F', z0: 500, z1: 3500, risers: 16, parts: [{ t: 'run', rect: [4550, 8410, 5460, 11560], n: 15, dir: 'y-' }] }];
  p.rails = [];
  p.attic = { ladder: [2277, 6000, 3185, 6800] };
  const k = fx(F, 'kitchenI', 'キッチン Panasonic Sクラス W2700（I型対面）', 1425, 6417, 2700, 933, 900, 0, { sink: 475, ih: -725 });
  p.fixtures = [
    k,
    fx(F, 'cupboard', 'カップボード W2700 D450（壁面パントリー兼用）', 2185, 7900, 2700, 450, 850, 180, { store: 'food', shelves: 3 }),
    fx(F, 'toko', '床の間（飾り床） W1290 D600 H120', 4740, 375, 1290, 600, 120, 0),
    fx(F, 'kamidana', '造作神棚 W900 D380', 4740, 265, 900, 380, 500, 0, { z: 1950 }),
    fx(F, 'basin', '洗面台 W750', 2200, 8505, 750, 500, 850, 0),
    fx(F, 'washpan', '防水パン W640', 3270, 8575, 640, 640, 60, 0),
    fx(F, 'pole', '室内物干し①', 2730, 9300, 1600, 30, 0, 0), fx(F, 'pole', '室内物干し②', 2730, 9550, 1600, 30, 0, 0), fx(F, 'pole', '室内物干し③', 2730, 9800, 1600, 30, 0, 0),
    fx(F, 'shelf', '衣類棚 D300（下着・パジャマ）', 900, 8405, 1600, 300, 1800, 0, { store: 'clothes', shelves: 6 }),
    fx(F, 'bath', '浴槽 1616', 910, 10470, 1600, 750, 550, 180),
    fx(F, 'toilet', 'トイレ TOTO ZJ2', 2235, 10920, 400, 700, 800, 90),
    fx(F, 'handwash', '手洗い', 3050, 10640, 400, 220, 850, 0),
    fx(F, 'shoecab', 'シューズボックス W1200 トール', 275, 11600, 1200, 400, 2100, 90, { store: 'entry', shelves: 7 }),
    fx(F, 'shelf', 'パントリー棚 D300', 5235, 8540, 500, 300, 1800, 270, { store: 'food', shelves: 5 }),
    fx(S, 'toilet', 'トイレ TOTO ZJ2', 4135, 8645, 400, 700, 800, 270),
    fx(S, 'handwash', '手洗い', 3360, 8800, 400, 220, 850, 90),
    fx(S, 'hanger', 'WIC ハンガーパイプ', 4320, 4005, 1800, 600, 1900, 0, { store: 'clothes' }),
    fx(S, 'hanger', 'WIC ハンガーパイプ', 5085, 4890, 1000, 600, 1900, 270, { store: 'clothes' }),
    fx(S, 'shelf', '納戸 棚 D450', 5160, 6370, 1650, 450, 1800, 270, { store: 'daily', shelves: 4 }),
    fx(S, 'hanger', 'クローゼット（子2）', 1100, 4005, 1600, 600, 1900, 0, { store: 'clothes' }),
    fx(S, 'hanger', 'クローゼット（子3）', 1100, 9630, 1600, 600, 1900, 180, { store: 'clothes' }),
    fx(S, 'hanger', 'クローゼット（長男）', 3800, 12820, 1600, 600, 1900, 180, { store: 'clothes' }),
    fx(S, 'ladder', '小屋裏 収納はしご', 2731, 6400, 600, 1600, 2400, 0)
  ];
  FID = 0; const pre = 'a';
  p.furniture = [
    fu(pre, F, 'tvboard', 'TVボード W1800（85型）', 300, 2600, 90, 1800, 450, 450),
    fu(pre, F, 'sofa', 'ソファ W3000', 3900, 2600, 270, 3000, 900, 800),
    fu(pre, F, 'rug', 'ラグ 2000×1400', 2200, 2600, 90, 2000, 1400, 10),
    fu(pre, F, 'chest', 'おもちゃ収納 W800', 2700, 4600, 0, 800, 450, 900),
    fu(pre, F, 'dining', 'ダイニングテーブル W1800', 4350, 6400, 0, 1800, 900, 720),
    ...[3750, 4350, 4950].map(x => fu(pre, F, 'chair', 'チェア', x, 5700, 0, 450, 500, 800)),
    ...[4500, 5100].map(x => fu(pre, F, 'chair', 'チェア', x, 7100, 180, 450, 500, 800)),
    fu(pre, F, 'fridge', '冷蔵庫 W685', 418, 7775, 180, 685, 700, 1830),
    fu(pre, F, 'fridge', 'セカンド冷凍庫', 5000, 9165, 180, 600, 650, 1450),
    fu(pre, F, 'washer', '洗濯乾燥機 TW-127XH3（仮寸法）', 3270, 8580, 0, 600, 650, 1050),
    fu(pre, F, 'counter', 'たたみカウンター W1500', 2650, 10175, 180, 1500, 450, 850),
    fu(pre, S, 'bed', 'ベッド ダブル', 1100, 2850, 90, 1400, 2030, 450),
    fu(pre, S, 'bed', 'ベッド シングル', 1100, 1550, 90, 1000, 2030, 450),
    fu(pre, S, 'chest', 'チェスト W800', 4900, 1450, 270, 800, 450, 900),
    fu(pre, S, 'bed', 'ベッド シングル（家族で就寝）', 1100, 5900, 90, 1000, 2030, 450, { phase: 'now' }),
    fu(pre, S, 'bed', 'ベッド シングル（家族で就寝）', 1100, 6900, 90, 1000, 2030, 450, { phase: 'now' }),
    fu(pre, S, 'bed', 'ベッド シングル', 1100, 5900, 90, 1000, 2030, 450, { phase: 'future' }),
    fu(pre, S, 'desk', '学習机 W1000', 400, 4820, 90, 1000, 600, 720, { phase: 'future' }),
    fu(pre, S, 'bed', 'ベッド シングル', 1100, 7400, 90, 1000, 2030, 450, { phase: 'future' }),
    fu(pre, S, 'desk', '学習机 W1000', 400, 8800, 90, 1000, 600, 720, { phase: 'future' }),
    fu(pre, S, 'bed', 'ベッド シングル', 3800, 10500, 0, 1000, 2030, 450),
    fu(pre, S, 'desk', '学習机 W1100', 5000, 12450, 270, 1100, 600, 720)
  ];
  p.meta = {
    title: 'A案：LDKの広さと開放感を最大化', short: 'A',
    aim: '階段をLDKの外（東側ゾーンの北壁沿い）へ出し、柱・壁のない長方形のLDK（約27帖）と、ほぼ正方形のリビングをつくる案です。',
    changes: [
      '階段をLDKの南側から東側ゾーンの北壁沿いへ移し、直階段にした（玄関側から上がる）。',
      'LDKは5,460×8,190の長方形。リビング部分は5,460×約5,200で、ほぼ正方形。',
      'キッチンはI型の対面。ダイニングはキッチンと横並び。パントリーはカップボードと階段下で分担。',
      'ランドリーは脱衣・洗面兼用で約3.5帖。LDK→ホール→ランドリーの順に短くつながる。',
      '浴室を1616に変更。',
      'トップライトをなくし、南面・北面の窓を増やした。',
      '2F：階段到着はホール中央。主寝室は西端（方位A：西／B：北西）。子ども部屋2室は南面に並び、将来間仕切る。'
    ],
    tradeoffs: [
      '小屋裏への固定階段は成立しなかったため、収納はしご（2Fホール天井）に変更。重い物の出し入れは不便になる（設計士確認）。',
      '1F階段は方位Aの鬼門の範囲、2Fトイレも方位Aの鬼門にかかる。',
      'ランドリーは外壁に面さない部分が多く、窓は小さい。',
      '玄関収納はシューズボックスのみで小さめ。玄関ホールは階段の上り口へ抜ける通路を優先した。',
      '2Fホールが約8㎡と大きく、2Fの居室がやや小さい。'
    ],
    ask: [
      '階段移設に伴う2F床の開口と梁、LDKの大スパン（5,460×8,190）を柱なしで成立させる梁せい。',
      '小屋裏収納を収納はしごで申請上・使い勝手上問題ないか。',
      'テレビ壁（南面）の下地補強と、南面窓との取り合い。',
      '方位（真北）の確定。'
    ],
    living: [0, 0, 5460, 5200], entry: ENTRY,
    nodes: { genkan: [900, 11600], fridge: [418, 7150], pantry: [5000, 8500], sink: [1900, 7250], dining: [3750, 7500], washer: [3270, 9100], pole: [2730, 9650], clothes: [2730, 9800], datsui: [2600, 9600], bath: [910, 9700], basin: [2200, 9000], wc: [2800, 10920], stair: [5000, 12030], stair2: [5000, 7800] }
  };
  p.kasoExtra = [{ lv: '1F', kind: 'drain', name: '浴室 排水口', rect: [1450, 9250, 1600, 9400] }];
  return finish(p);
}

/* =================================================================== D案 */
// 家相を最優先：方位A・Bの両方で、水回り設備は鬼門・裏鬼門・正中線・四隅線・中心を外し、
// 水回りの部屋は鬼門・裏鬼門・中心を外し、階段は線と中心を外す（dsearch.js で位置を探索）
function planD() {
  const p = base('D', 'D 家相優先');
  const F = '1F', S = '2F';
  p.rooms = [
    room(F, 'ldk', 'LDK', [[0, 0], [5460, 0], [5460, 8190], [0, 8190], [0, 3850], [1560, 3850], [1560, 910], [0, 910]], { jo: true, role: 'ldk', hab: true, grain: 'y', p: [2900, 6000] }),
    room(F, 'st1', '階段', [650, 910, 1560, 3850], { role: 'stair', noCeil: true, noLabel: true }),
    room(F, 'mono1', '物入', [0, 910, 650, 3850], { role: 'store', p: [325, 3700] }),
    room(F, 'mono2', '物入', [0, 8190, 910, 9555], { role: 'store' }),
    room(F, 'wc1', 'トイレ', [910, 8190, 1820, 9555], { role: 'wc' }),
    room(F, 'ldry', 'ランドリー・脱衣・洗面', [1820, 8190, 3185, 11375], { jo: true, role: 'ldry', grain: 'x', p: [2500, 9900] }),
    room(F, 'ub', '浴室', [0, 9555, 1820, 11375], { role: 'bath', sub: '1616', floor: 'ub' }),
    room(F, 'genkan', '玄関', [0, 11375, 1820, 12285], { role: 'genkan', floor: 'tile', drop: 150 }),
    room(F, 'hall1', 'ホール', [[1820, 11375], [3185, 11375], [3185, 8190], [4095, 8190], [4095, 12285], [1820, 12285]], { role: 'hall', p: [3640, 9800] }),
    room(F, 'pt', 'パントリー', [4095, 8190, 5460, 9555], { role: 'store', jo: true }),
    room(F, 'fc', 'ファミリークローゼット', [4095, 9555, 5460, 12285], { role: 'store', jo: true }),
    room(S, 'st2', '階段', [650, 910, 1560, 3850], { role: 'stair', noFloor: true, noLabel: true }),
    room(S, 'nando1', '納戸', [0, 910, 650, 3850], { role: 'store', p: [325, 3700] }),
    room(S, 'master', '主寝室', [1560, 910, 5460, 4550], { role: 'master', hab: true, jo: true }),
    room(S, 'hall2', 'ホール', [[0, 3850], [1560, 3850], [1560, 4550], [2730, 4550], [2730, 5460], [1820, 5460], [1820, 8190], [3185, 8190], [3185, 10010], [2275, 10010], [2275, 9100], [910, 9100], [910, 4550], [0, 4550]], { role: 'hall', p: [1365, 6800] }),
    room(S, 'nando2', '納戸', [0, 4550, 910, 7280], { role: 'store' }),
    room(S, 'mono3', '物入', [0, 7280, 910, 10010], { role: 'store' }),
    room(S, 'wc2', 'トイレ', [910, 9100, 2275, 10010], { role: 'wc' }),
    room(S, 'kp', '子ども部屋（今は一体）', [[2730, 4550], [5460, 4550], [5460, 9100], [3185, 9100], [3185, 8190], [1820, 8190], [1820, 5460], [2730, 5460]], { role: 'kid', hab: true, jo: true, phase: 'now', p: [3900, 6800] }),
    room(S, 'ka', '子ども部屋2', [[2730, 4550], [5460, 4550], [5460, 6825], [1820, 6825], [1820, 5460], [2730, 5460]], { role: 'kid', hab: true, jo: true, phase: 'future', p: [3640, 5700] }),
    room(S, 'kb', '子ども部屋3', [[1820, 6825], [5460, 6825], [5460, 9100], [3185, 9100], [3185, 8190], [1820, 8190]], { role: 'kid', hab: true, jo: true, phase: 'future', p: [3900, 7800] }),
    room(S, 'son', '長男室', [[3185, 9100], [5460, 9100], [5460, 13195], [2277, 13195], [2277, 10010], [3185, 10010]], { role: 'son', hab: true, jo: true, grain: 'x', p: [3900, 11600] }),
    clone(EX.rooms.find(r => r.id === 'bal')),
    clone(EX.rooms.find(r => r.id === 'attic'))
  ];
  p.rooms.find(r => r.id === 'bal').role = 'outdoor';
  p.rooms.find(r => r.id === 'attic').role = 'attic';
  addAuto(p);
  p.openings.push(
    open(F, 'y', 910, 650, 1560),
    fold(F, 'y', 3850, 30, 620),
    door(F, 'y', 8190, 130, 830, 'a', -1),
    slide(F, 'y', 8190, 1000, 1700, 'b', 1),
    fold(F, 'x', 1820, 9700, 10400),
    door(F, 'x', 3185, 10450, 11150, 'a', 1),
    open(F, 'x', 1820, 11375, 12285),
    door(F, 'y', 8190, 3300, 4000, 'a', 1),
    slide(F, 'y', 8190, 4300, 5000, 'b', 1),
    slide(F, 'x', 4095, 8350, 9000, 'a', 1),
    slide(F, 'x', 4095, 10400, 11120, 'a', -1),
    win(F, 'y', 0, 700, 1450, 1180, 900, '07509', 'slide'),
    win(F, 'y', 0, 3700, 4850, 0, 2000, '11520', 'slide', { shutter: true }),
    win(F, 'x', 0, 3950, 5600, 0, 2000, '16520', 'slide', { shutter: true }),
    win(F, 'x', 0, 6000, 7650, 0, 2200, '16522', 'slide', { shutter: true }),
    win(F, 'x', 0, 9700, 10400, 1180, 900, '07009', 'vent'),
    win(F, 'x', 5460, 1300, 2950, 1780, 300, '16503', 'fix'),
    win(F, 'x', 5460, 5400, 7050, 0, 2000, '16520', 'slide', { shutter: true }),
    win(F, 'x', 5460, 8600, 9200, 1780, 300, '06003', 'vent'),
    win(F, 'x', 5460, 10800, 11500, 1780, 300, '06903', 'vent'),
    win(F, 'y', 12285, 2300, 2900, 1180, 900, '06009', 'vent'),
    open(S, 'y', 3850, 650, 1560),
    fold(S, 'y', 3850, 30, 620),
    door(S, 'y', 4550, 1700, 2420, 'a', -1),
    door(S, 'x', 1820, 5600, 6320, 'a', 1),
    door(S, 'x', 1820, 7000, 7720, 'a', 1),
    door(S, 'x', 910, 5000, 5720, 'a', 1),
    door(S, 'x', 910, 7400, 8120, 'a', 1),
    door(S, 'y', 9100, 1000, 1720, 'a', -1),
    door(S, 'x', 3185, 9200, 9920, 'a', 1),
    win(S, 'y', 910, 2100, 3600, 1180, 900, '15009', 'slide'),
    win(S, 'y', 910, 3800, 5300, 1180, 900, '15009', 'slide'),
    win(S, 'x', 5460, 2100, 3600, 1180, 900, '15009', 'slide'),
    win(S, 'y', 910, 700, 1450, 1780, 300, '07503', 'fix'),
    win(S, 'x', 5460, 4900, 6400, 1180, 900, '15009', 'slide'),
    win(S, 'x', 5460, 7300, 8800, 1180, 900, '15009', 'slide'),
    win(S, 'y', 13195, 3100, 4600, 1180, 900, '15009', 'slide'),
    win(S, 'x', 5460, 10500, 12000, 1180, 900, '15009', 'slide')
  );
  p.stairs = [{ lv: '1F', z0: 500, z1: 3500, risers: 15, parts: [{ t: 'run', rect: [650, 910, 1560, 3850], n: 14 }] }];
  p.rails = [];
  p.attic = { ladder: [910, 5600, 1820, 7200] };
  const k = fx(F, 'kitchenI', 'キッチン Panasonic Sクラス W2700（ペニンシュラ）', 3466, 2450, 2700, 933, 900, 90, { sink: 600, ih: -875 });
  p.fixtures = [
    k,
    fx(F, 'cupboard', 'カップボード W2700 D450', 5160, 2450, 2700, 450, 850, 270, { store: 'food', shelves: 3 }),
    fx(F, 'toko', '床の間（飾り床） W1365 D600 H120', 2850, 375, 1365, 600, 120, 0),
    fx(F, 'kamidana', '造作神棚 W900 D380', 2850, 265, 900, 380, 500, 0, { z: 1950 }),
    fx(F, 'shelf', '階段脇収納 棚 D450', 325, 2230, 2400, 450, 1800, 90, { store: 'daily', shelves: 5 }),
    fx(F, 'toilet', 'トイレ TOTO ZJ2', 1365, 9140, 400, 700, 800, 180),
    fx(F, 'basin', '洗面台 W750', 2300, 8530, 750, 550, 850, 0),
    fx(F, 'washpan', '防水パン W640', 2200, 10985, 640, 640, 60, 180),
    fx(F, 'pole', '室内物干し①', 2500, 9500, 1200, 30, 0, 0), fx(F, 'pole', '室内物干し②', 2500, 9850, 1200, 30, 0, 0), fx(F, 'pole', '室内物干し③', 2500, 10200, 1200, 30, 0, 0),
    fx(F, 'bath', '浴槽 1616', 940, 10935, 1600, 750, 550, 0),
    fx(F, 'shoecab', 'シューズボックス W700 トール', 250, 11825, 700, 350, 2100, 90, { store: 'entry', shelves: 7 }),
    fx(F, 'shelf', 'パントリー棚 D450', 4778, 9265, 1200, 450, 1800, 0, { store: 'food', shelves: 5 }),
    fx(F, 'hanger', 'ハンガーパイプ＋枕棚', 5080, 10770, 2100, 600, 1900, 270, { store: 'clothes' }),
    fx(F, 'shelf', '棚 D300（ベビーカー・外遊び）', 4778, 12060, 1200, 300, 1800, 180, { store: 'daily', shelves: 4 }),
    fx(S, 'toilet', 'トイレ TOTO ZJ2', 1800, 9580, 400, 700, 800, 180),
    fx(S, 'handwash', '手洗い', 1300, 9820, 400, 220, 850, 180),
    fx(S, 'hanger', '主寝室 クローゼット', 1925, 2400, 1600, 600, 1900, 90, { store: 'clothes' }),
    fx(S, 'shelf', '納戸 棚 D450', 325, 2230, 2400, 450, 1800, 90, { store: 'daily', shelves: 4 }),
    fx(S, 'shelf', '納戸 棚 D450', 455, 5915, 2400, 450, 1800, 90, { store: 'daily', shelves: 4 }),
    fx(S, 'shelf', '物入 棚 D450', 455, 8645, 2400, 450, 1800, 90, { store: 'daily', shelves: 4 }),
    fx(S, 'hanger', 'クローゼット（子2）', 3500, 4915, 1200, 600, 1900, 0, { store: 'clothes' }),
    fx(S, 'hanger', 'クローゼット（子3）', 4300, 8735, 1600, 600, 1900, 180, { store: 'clothes' }),
    fx(S, 'hanger', 'クローゼット（長男）', 3800, 12820, 1600, 600, 1900, 180, { store: 'clothes' }),
    fx(S, 'ladder', '小屋裏 収納はしご', 1365, 6400, 600, 1600, 2400, 0)
  ];
  FID = 0; const pre = 'd';
  p.furniture = [
    fu(pre, F, 'dining', 'ダイニングテーブル W1800', 3200, 5000, 0, 1800, 900, 720),
    ...[2600, 3200, 3800].map(x => fu(pre, F, 'chair', 'チェア', x, 4300, 0, 450, 500, 800)),
    ...[2600, 3200, 3800].map(x => fu(pre, F, 'chair', 'チェア', x, 5700, 180, 450, 500, 800)),
    fu(pre, F, 'fridge', '冷蔵庫 W685', 5035, 4200, 270, 685, 700, 1830),
    fu(pre, F, 'fridge', 'セカンド冷凍庫', 5060, 8600, 270, 600, 650, 1450),
    fu(pre, F, 'sofa', 'ソファ W2400', 2500, 6550, 0, 2400, 900, 800),
    fu(pre, F, 'tvboard', 'TVボード W1200（65型）', 2500, 7900, 180, 1200, 450, 450),
    fu(pre, F, 'chest', 'おもちゃ収納 W800', 5155, 7650, 270, 800, 450, 900),
    fu(pre, F, 'washer', '洗濯乾燥機 TW-127XH3（仮寸法）', 2200, 10985, 180, 600, 650, 1050),
    fu(pre, S, 'bed', 'ベッド ダブル', 4350, 2950, 270, 1400, 2030, 450),
    fu(pre, S, 'chest', 'チェスト W800', 3000, 1250, 0, 800, 450, 900),
    fu(pre, S, 'bed', 'ベッド シングル（家族で就寝）', 4350, 6900, 270, 1000, 2030, 450, { phase: 'now' }),
    fu(pre, S, 'bed', 'ベッド シングル（家族で就寝）', 4350, 7900, 270, 1000, 2030, 450, { phase: 'now' }),
    fu(pre, S, 'rug', 'プレイマット', 2900, 6100, 0, 1600, 1200, 10, { phase: 'now' }),
    fu(pre, S, 'bed', 'ベッド シングル', 4350, 6150, 270, 1000, 2030, 450, { phase: 'future' }),
    fu(pre, S, 'desk', '学習机 W800', 4950, 5020, 270, 800, 600, 720, { phase: 'future' }),
    fu(pre, S, 'bed', 'ベッド シングル', 4350, 7500, 270, 1000, 2030, 450, { phase: 'future' }),
    fu(pre, S, 'desk', '学習机 W1000', 2900, 7500, 90, 1000, 600, 720, { phase: 'future' }),
    fu(pre, S, 'bed', 'ベッド シングル', 3400, 10600, 90, 1000, 2030, 450),
    fu(pre, S, 'desk', '学習机 W1100', 5000, 12450, 270, 1100, 600, 720)
  ];
  p.meta = {
    title: 'D案：家相を最優先', short: 'D',
    aim: '家相の判定（方位A・Bの両方）で抵触・保留をなくすことだけを優先した案です。広さ・動線・採光は二の次にし、その代償を数値で示します。',
    changes: [
      '階段を南西（方位A：南西／B：西）のリビング階段（直階段・15段）に移した。正中線・四隅線を両方位で外せる階段位置は、南西・北西・東端の北寄りの3か所しかなく、2Fの長男室を東に置ける南西を選んだ。',
      '水回り（浴室・ランドリー・トイレ）を南東の角（方位A：南東／B：南）にまとめ、設備は両方位の線・扇形から外した。浴室は南東（A）・南（B）。',
      'キッチンはC案と同じ北西寄りのペニンシュラ。シンク・IHは両方位の線・扇形の外。',
      'トイレは玄関から離した（直線で約3.2m）。2Fトイレは1Fトイレ・ランドリーの真上付近で、玄関の真上ではない。',
      '床の間・神棚は西の壁で正面を東（A）・南東（B）に向け、真上は2Fのない下屋。',
      '2F：主寝室は北西、長男室は東（両方位で範囲内）。小屋裏へは収納はしご（2Fホール天井）。',
      'トップライトはなし。'
    ],
    tradeoffs: [
      'リビング階段になり、LDKの南西を階段と物入が占める。南面の窓は物入にかかる部分を減らした。',
      '階段は方位Aの裏鬼門の扇形の中にある。このビューアの判定は階段を正中線・四隅線と中心だけで見るため「適合」だが、階段も鬼門・裏鬼門を避ける考え方では抵触になる。両方位で扇形まで外せる階段位置は北西のキッチン位置と重なり、成立しなかった。',
      '玄関は約1帖（1,820×910）と狭く、玄関収納はW700のみ。外遊びの道具などはファミリークローゼットに置く。',
      '1Fトイレは LDK から入る（ランドリー側は洗面台・洗濯機の配置上、入口を取れなかった）。',
      'ランドリー・脱衣・洗面は約2.6帖で外壁に面さない（換気扇・乾燥機が前提）。洗濯機・洗面台は方位Aの正中線（建物の東西中央）より南側に寄せる必要がある。',
      '2Fトイレ・子ども部屋は外壁に面する窓が少ない（子ども部屋は北面のみ）。',
      '小屋裏は固定階段をやめて収納はしご。2Fの南側は収納が細長く分かれる。',
      '建物の張り・欠けと玄関の方位は外形を変えない条件のため判定の対象外。'
    ],
    ask: [
      'リビング階段の位置（南西）での2F床開口と梁、階段下の構造。',
      'ランドリー・浴室・トイレの排水経路と勾配（南東の角に集約）。',
      '窓の少ない部屋（ランドリー・2Fトイレ・子ども部屋）の換気と採光計算。',
      '小屋裏収納を収納はしごで申請上・使い勝手上問題ないか。',
      '方位（真北）と家相の「中央」の範囲の確定。どちらかが変わると判定が変わる。'
    ],
    living: [0, 5800, 5460, 8190], entry: ENTRY,
    nodes: { genkan: [900, 11850], fridge: [4450, 4200], pantry: [4700, 8900], sink: [4300, 1850], dining: [2050, 5000], washer: [2200, 10450], pole: [2500, 9700], clothes: [4600, 10900], datsui: [2500, 10000], bath: [910, 10200], basin: [2300, 9000], wc: [1365, 8500], stair: [1105, 500], stair2: [1105, 4200] }
  };
  p.kasoExtra = [{ lv: '1F', kind: 'drain', name: '浴室 排水口', rect: [900, 9800, 1050, 9950] }];
  return finish(p);
}

const plans = { existing: existing(), A: planA(), B: planB(), C: planC(), D: planD() };
fs.writeFileSync('plans.json', JSON.stringify(plans));
for (const [k, p] of Object.entries(plans)) {
  const a = L => p.rooms.filter(r => r.lv === L && !r.outdoor && r.phase !== 'future').reduce((s, r) => s + H.polyArea(r.poly), 0) / 1e6;
  console.log(k, '1F', a('1F').toFixed(2), '2F', a('2F').toFixed(2), 'walls1F', p.walls['1F'].length, 'walls2F', p.walls['2F'].length, 'kaso', p.kaso.length);
}
