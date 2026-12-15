/* 楠井様邸 間取り解析（家相・面積・動線）。ビューアと検証スクリプトで共用する */
(function (root) {
'use strict';
const D2R = Math.PI / 180;
const JO = 1.6562;
const B_DEG = 33.7;
const ORIENT = {
  A: { N: [1, 0], label: '方位A：手書き図（上＝西）' },
  B: { N: [Math.sin(B_DEG * D2R), -Math.cos(B_DEG * D2R)], label: '方位B：配置図の方位記号' }
};
Object.values(ORIENT).forEach(o => { o.E = [-o.N[1], o.N[0]]; });
const DIR8 = ['北', '北東', '東', '南東', '南', '南西', '西', '北西'];
const DIR16 = ['北', '北北東', '北東', '東北東', '東', '東南東', '南東', '南南東', '南', '南南西', '南西', '西南西', '西', '西北西', '北西', '北北西'];

/* ---------- 幾何 ---------- */
function polyArea(p) { let a = 0; for (let i = 0; i < p.length; i++) { const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % p.length]; a += x1 * y2 - x2 * y1; } return Math.abs(a) / 2; }
function centroid(p) {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < p.length; i++) {
    const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % p.length], k = x1 * y2 - x2 * y1;
    a += k; cx += (x1 + x2) * k; cy += (y1 + y2) * k;
  }
  return [cx / (3 * a), cy / (3 * a)];
}
function inPoly(x, y, p) {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i], [xj, yj] = p[j];
    if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) c = !c;
  }
  return c;
}
function bbox(p) { const xs = p.map(q => q[0]), ys = p.map(q => q[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; }
function rectPoly(r) { return [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]]; }
function footprint(x, y, w, d, rot) { const sw = ((rot % 180) + 180) % 180 === 0; const W = sw ? w : d, D = sw ? d : w; return [x - W / 2, y - D / 2, x + W / 2, y + D / 2]; }
function shapeOf(it) { return it.poly || rectPoly(it.rect); }

/* ---------- 方位 ---------- */
function bearing(c, p, key) {
  const o = ORIENT[key], dx = p[0] - c[0], dy = p[1] - c[1];
  const n = dx * o.N[0] + dy * o.N[1], e = dx * o.E[0] + dy * o.E[1];
  return ((Math.atan2(e, n) / D2R) + 360) % 360;
}
function dirName(deg, n = 8) { const t = n === 16 ? DIR16 : DIR8; return t[Math.round(deg / (360 / n)) % n]; }
function dirVec(key, deg) { const o = ORIENT[key], c = Math.cos(deg * D2R), s = Math.sin(deg * D2R); return [o.N[0] * c + o.E[0] * s, o.N[1] * c + o.E[1] * s]; }
// 建物中心：各階外周多角形（バルコニー・ポーチ除く）の面積重心
function center(plan, L) { return centroid(plan.outline[L]); }
// 正中線 0/90°、四隅線 45/135°（中心を通る直線）
const LINES = [
  { deg: 0, kind: 'seichu', name: '正中線（南北）' }, { deg: 90, kind: 'seichu', name: '正中線（東西）' },
  { deg: 45, kind: 'shigu', name: '四隅線（北東―南西）' }, { deg: 135, kind: 'shigu', name: '四隅線（南東―北西）' }
];
const SECTORS = [
  { from: 15, to: 75, kind: 'kimon', name: '鬼門' }, { from: 195, to: 255, kind: 'urakimon', name: '裏鬼門' }
];
function inSector(deg, s) { return deg >= s.from && deg <= s.to; }
// 線と図形の関係：符号付き距離の最小・最大で横断を判定し、横断しなければ最短離隔を返す
function lineRel(shape, c, key, deg) {
  const u = dirVec(key, deg), nx = -u[1], ny = u[0];
  let lo = Infinity, hi = -Infinity;
  shape.forEach(([x, y]) => { const s = (x - c[0]) * nx + (y - c[1]) * ny; lo = Math.min(lo, s); hi = Math.max(hi, s); });
  if (lo <= 0 && hi >= 0) return { cross: true, clear: 0 };
  return { cross: false, clear: Math.min(Math.abs(lo), Math.abs(hi)) };
}
// 図形内の点を格子で取り、扇形に入る面積割合を出す
function sectorShare(shape, c, key, s, step = 25) {
  const bb = bbox(shape); let tot = 0, hit = 0;
  for (let x = bb[0] + step / 2; x < bb[2]; x += step) for (let y = bb[1] + step / 2; y < bb[3]; y += step) {
    if (shape.length > 4 && !inPoly(x, y, shape)) continue;
    tot++; if (inSector(bearing(c, [x, y], key), s)) hit++;
  }
  return tot ? hit / tot : 0;
}
function distToShape(shape, c) {
  if (inPoly(c[0], c[1], shape)) return 0;
  let best = Infinity;
  for (let i = 0; i < shape.length; i++) {
    const [x1, y1] = shape[i], [x2, y2] = shape[(i + 1) % shape.length];
    const dx = x2 - x1, dy = y2 - y1, L2 = dx * dx + dy * dy;
    const t = L2 ? Math.max(0, Math.min(1, ((c[0] - x1) * dx + (c[1] - y1) * dy) / L2)) : 0;
    best = Math.min(best, Math.hypot(x1 + dx * t - c[0], y1 + dy * t - c[1]));
  }
  return best;
}

/* ---------- 家相判定 ---------- */
// 種別：wet=不浄設備（便器・排水口・浴槽・洗面・洗濯機・シンク・IH）、wetroom=水回りの部屋全体、
// stair=階段、toko/kamidana=向きの判定、room=主寝室・長男室の位置判定
const KIND = {
  toilet: { cls: 'wet', label: '便器' }, drain: { cls: 'wet', label: '排水口' }, tub: { cls: 'wet', label: '浴槽' },
  basin: { cls: 'wet', label: '洗面台' }, washer: { cls: 'wet', label: '洗濯機・防水パン' }, sink: { cls: 'wet', label: 'シンク' },
  ih: { cls: 'wet', label: 'IH' }, wcroom: { cls: 'wetroom', label: 'トイレ室' }, bathroom: { cls: 'wetroom', label: '浴室' },
  ldryroom: { cls: 'wetroom', label: 'ランドリー・脱衣' }, washroom: { cls: 'wetroom', label: '洗面所' }, kitchen: { cls: 'wetroom', label: 'キッチン全体' },
  stair: { cls: 'stair', label: '階段' }, toko: { cls: 'face', label: '床の間' }, kamidana: { cls: 'face', label: '神棚' },
  master: { cls: 'pos', label: '主寝室', want: 315, wantName: '北西' }, son: { cls: 'pos', label: '長男室', want: 90, wantName: '東' }
};
function judgeOne(plan, it, key) {
  const c = center(plan, it.lv), shape = shapeOf(it), k = KIND[it.kind], out = { key, notes: [] };
  const cls = k.cls;
  if (cls === 'wet' || cls === 'wetroom' || cls === 'stair') {
    const sec = SECTORS.map(s => ({ s, share: sectorShare(shape, c, key, s) })).filter(q => q.share > 0.001);
    const lines = LINES.map(l => ({ l, ...lineRel(shape, c, key, l.deg) }));
    const crossed = lines.filter(q => q.cross);
    const near = lines.filter(q => !q.cross).sort((a, b) => a.clear - b.clear)[0];
    out.center = Math.round(distToShape(shape, c));
    out.sectors = sec.map(q => `${q.s.name} ${Math.round(q.share * 100)}%`);
    out.crossed = crossed.map(q => q.l.name);
    out.clear = near ? Math.round(near.clear) : null;
    out.clearName = near ? near.l.name : '';
    if (cls === 'stair') { out.ng = crossed.length > 0 || out.center === 0; out.severe = false; }
    else if (cls === 'wetroom') { out.ng = sec.length > 0 || out.center === 0; out.severe = out.ng; }
    else { out.ng = sec.length > 0 || crossed.length > 0 || out.center === 0; out.severe = sec.length > 0 || out.center === 0; }
  } else if (cls === 'face') {
    const fd = bearing([0, 0], it.face, key);
    out.face = dirName(fd, 16); out.faceDeg = Math.round(fd);
    out.ng = !(fd >= 67.5 && fd <= 202.5);
    const pos = bearing(c, centroid(shape), key); out.pos = dirName(pos, 8);
    out.severe = false;
  } else if (cls === 'pos') {
    const pos = bearing(c, centroid(shape), key); out.pos = dirName(pos, 8); out.posDeg = Math.round(pos);
    let d = Math.abs(pos - k.want); if (d > 180) d = 360 - d;
    out.ng = d > 45; out.severe = false;
  }
  return out;
}
function status(a, b) {
  if (!a.ng && !b.ng) return 'ok';
  if (a.ng && b.ng) return 'ng';
  return 'hold';
}
const STATUS_LABEL = { ok: '適合', ng: '抵触', hold: '保留' };
function judgeAll(plan) {
  return (plan.kaso || []).map(it => {
    const a = judgeOne(plan, it, 'A'), b = judgeOne(plan, it, 'B');
    return { it, kind: KIND[it.kind], A: a, B: b, status: status(a, b), severe: a.severe || b.severe };
  });
}
// 階をまたぐ判定：2Fトイレの真下の玄関、神棚の真上
function crossFloor(plan) {
  const rooms = plan.rooms, out = [];
  const gen = rooms.filter(r => r.lv === '1F' && r.role === 'genkan');
  const wc2 = rooms.filter(r => r.lv === '2F' && r.role === 'wc');
  const ov = (p, q) => { const a = bbox(p), b = bbox(q); const w = Math.min(a[2], b[2]) - Math.max(a[0], b[0]), h = Math.min(a[3], b[3]) - Math.max(a[1], b[1]); return w > 1 && h > 1 ? w * h : 0; };
  wc2.forEach(w => gen.forEach(g => { const o = ov(w.poly, g.poly); out.push({ name: '2Fトイレの真下に玄関がない', ok: o === 0, note: o ? `重なり ${(o / 1e6).toFixed(2)}㎡` : '重なりなし' }); }));
  (plan.kaso || []).filter(k => k.kind === 'kamidana').forEach(k => {
    const s = shapeOf(k), cc = centroid(s);
    const above = rooms.find(r => r.lv === '2F' && !r.outdoor && inPoly(cc[0], cc[1], r.poly));
    const bad = above && ['wc', 'hall', 'stair'].includes(above.role);
    out.push({ name: '神棚の真上', ok: !bad, note: above ? `真上は2F「${above.name}」` : '真上は2Fなし（下屋）' });
  });
  // 手書き図の注記「風呂は東・南・南東が吉」：浴室の中心の方位を両方位で見る
  const GOOD_BATH = ['東', '南', '南東'];
  (plan.kaso || []).filter(k => k.kind === 'bathroom').forEach(k => {
    const c = center(plan, k.lv), p = centroid(shapeOf(k)), a = dirName(bearing(c, p, 'A')), b = dirName(bearing(c, p, 'B'));
    out.push({ name: '浴室の方位（東・南・南東）', ok: GOOD_BATH.includes(a) && GOOD_BATH.includes(b), note: `方位A ${a}・方位B ${b}` });
  });
  const wc1 = (plan.kaso || []).filter(k => k.kind === 'toilet' && k.lv === '1F');
  const door = plan.meta && plan.meta.entry;
  if (door) wc1.forEach(t => { const cc = centroid(shapeOf(t)); out.push({ name: '1F便器と玄関扉の直線距離', ok: null, note: `${Math.round(Math.hypot(cc[0] - door[0], cc[1] - door[1])).toLocaleString()} mm` }); });
  return out;
}

/* ---------- 面積 ---------- */
// 壁芯面積と内法の概算：各辺を覆う壁の厚さの半分だけ内側に寄せた面積
function wallsOf(plan, L) { return (plan.walls[L] || []).map(w => ({ x0: w[0], y0: w[1], x1: w[2], y1: w[3], kind: w[4], t: (w[6] && w[6].t) || (w[4] === 'i' ? 130 : 150) })).filter(w => w.kind === 'e' || w.kind === 'i'); }
function coverHalf(walls, a, b) {
  const [x1, y1] = a, [x2, y2] = b; let ded = 0;
  walls.forEach(w => {
    if (y1 === y2 && w.y0 === w.y1 && Math.abs(w.y0 - y1) < 1) {
      const lo = Math.max(Math.min(x1, x2), Math.min(w.x0, w.x1)), hi = Math.min(Math.max(x1, x2), Math.max(w.x0, w.x1));
      if (hi > lo) ded += (hi - lo) * w.t / 2;
    } else if (x1 === x2 && w.x0 === w.x1 && Math.abs(w.x0 - x1) < 1) {
      const lo = Math.max(Math.min(y1, y2), Math.min(w.y0, w.y1)), hi = Math.min(Math.max(y1, y2), Math.max(w.y0, w.y1));
      if (hi > lo) ded += (hi - lo) * w.t / 2;
    }
  });
  return ded;
}
function roomAreas(plan) {
  return plan.rooms.filter(r => !r.noArea).map(r => {
    const walls = wallsOf(plan, r.lv), a = polyArea(r.poly);
    let ded = 0; for (let i = 0; i < r.poly.length; i++) ded += coverHalf(walls, r.poly[i], r.poly[(i + 1) % r.poly.length]);
    const inner = Math.max(0, a - ded);
    return { id: r.id, lv: r.lv, name: r.name, role: r.role, gross: a / 1e6, inner: inner / 1e6, jo: a / 1e6 / JO };
  });
}

/* ---------- 歩行経路（50mm格子） ---------- */
const G = 50;
function gridFor(plan, L, opt = {}) {
  const ob = plan.outline[L] ? bbox(plan.outline[L]) : [0, 0, 5460, 12285];
  const x0 = ob[0] - 1000, y0 = ob[1] - 1000, nx = Math.ceil((ob[2] - ob[0] + 2000) / G), ny = Math.ceil((ob[3] - ob[1] + 3000) / G);
  const free = new Uint8Array(nx * ny);
  const rooms = plan.rooms.filter(r => r.lv === L && !r.noFloor && !r.noWalk);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + (i + 0.5) * G, y = y0 + (j + 0.5) * G;
    if (rooms.some(r => inPoly(x, y, r.poly))) free[j * nx + i] = 1;
    else if (opt.extra && opt.extra.some(p => inPoly(x, y, p))) free[j * nx + i] = 1;
  }
  const block = (r, pad) => {
    const a = Math.floor((r[0] - pad - x0) / G), b = Math.ceil((r[2] + pad - x0) / G), c = Math.floor((r[1] - pad - y0) / G), d = Math.ceil((r[3] + pad - y0) / G);
    for (let j = Math.max(0, c); j < Math.min(ny, d); j++) for (let i = Math.max(0, a); i < Math.min(nx, b); i++) {
      const cx = x0 + (i + 0.5) * G, cy = y0 + (j + 0.5) * G;
      if (cx > r[0] - pad && cx < r[2] + pad && cy > r[1] - pad && cy < r[3] + pad) free[j * nx + i] = 0;
    }
  };
  const obs = obstacles(plan, L, opt);
  obs.forEach(r => block(r, opt.pad || 0));
  return { x0, y0, nx, ny, free, obs };
}
// 壁（扉の開口を除く）・設備・家具を長方形で返す
function obstacles(plan, L, opt = {}) {
  const out = [];
  (plan.walls[L] || []).forEach(w => {
    const [x0, y0, x1, y1, kind, , o] = w;
    if (!['e', 'i', 'w'].includes(kind)) return;
    if (o && o.phase && o.phase !== (opt.phase || 'now')) return;
    if (o && o.z0 != null && o.z0 > 1500) return;
    const t = (o && o.t) || (kind === 'i' ? 130 : 150), h = y0 === y1;
    const at = h ? y0 : x0, A0 = h ? Math.min(x0, x1) : Math.min(y0, y1), A1 = h ? Math.max(x0, x1) : Math.max(y0, y1);
    const gaps = (plan.openings || []).filter(p => p.lv === L && p.ax === (h ? 'y' : 'x') && Math.abs(p.at - at) < 2 && passable(p) && (!p.phase || p.phase === (opt.phase || 'now')))
      .map(p => [p.a, p.b]).sort((a, b) => a[0] - b[0]);
    let cur = A0 - (h ? t / 2 : 0);
    const end = A1 + (h ? t / 2 : 0);
    gaps.forEach(([a, b]) => { if (b <= cur || a >= end) return; if (a > cur) out.push(h ? [cur, at - t / 2, a, at + t / 2] : [at - t / 2, cur, at + t / 2, a]); cur = Math.max(cur, b); });
    if (end > cur) out.push(h ? [cur, at - t / 2, end, at + t / 2] : [at - t / 2, cur, at + t / 2, end]);
  });
  (plan.fixtures || []).filter(f => f.lv === L && !['pole', 'hanger', 'closet', 'washpan', 'kamidana', 'ladder'].includes(f.kind) && (!f.phase || f.phase === (opt.phase || 'now'))).forEach(f => {
    if (f.kind === 'kitchen') out.push([f.x - f.w / 2, f.y - f.d / 2, f.x + f.w / 2, f.y + f.d / 2]);
    else out.push(footprint(f.x, f.y, f.w, f.d, f.rot));
  });
  if (opt.furniture) opt.furniture.filter(f => f.lv === L && f.type !== 'rug' && (!f.phase || f.phase === (opt.phase || 'now'))).forEach(f => out.push(footprint(f.x, f.y, f.w, f.d, f.rot)));
  (plan.stairs || []).filter(s => s.lv === L).forEach(s => (s.block || []).forEach(r => out.push(r)));
  return out;
}
function passable(p) { return ['door', 'slide', 'fold', 'entry', 'open'].includes(p.t); }
function cellOf(g, p) { return [Math.floor((p[0] - g.x0) / G), Math.floor((p[1] - g.y0) / G)]; }
function nearestFree(g, p) {
  const [ci, cj] = cellOf(g, p);
  for (let r = 0; r < 30; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
    if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
    const i = ci + di, j = cj + dj;
    if (i >= 0 && j >= 0 && i < g.nx && j < g.ny && g.free[j * g.nx + i]) return [i, j];
  }
  return null;
}
// ダイクストラ（8近傍）。距離はmm
function path(g, a, b) {
  const s = nearestFree(g, a), t = nearestFree(g, b);
  if (!s || !t) return null;
  const N = g.nx * g.ny, dist = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1);
  const heap = [];
  const push = (d, k) => { heap.push([d, k]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  const sk = s[1] * g.nx + s[0], tk = t[1] * g.nx + t[0];
  dist[sk] = 0; push(0, sk);
  const NB = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];
  while (heap.length) {
    const [d, k] = pop(); if (d > dist[k]) continue; if (k === tk) break;
    const i = k % g.nx, j = (k - i) / g.nx;
    for (const [di, dj, c] of NB) {
      const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= g.nx || nj >= g.ny) continue;
      const nk = nj * g.nx + ni; if (!g.free[nk]) continue;
      if (di && dj && (!g.free[j * g.nx + ni] || !g.free[nj * g.nx + i])) continue;
      const nd = d + c * G; if (nd < dist[nk]) { dist[nk] = nd; prev[nk] = k; push(nd, nk); }
    }
  }
  if (!isFinite(dist[tk])) return null;
  const pts = []; for (let k = tk; k !== -1; k = prev[k]) { const i = k % g.nx, j = (k - i) / g.nx; pts.push([g.x0 + (i + 0.5) * G, g.y0 + (j + 0.5) * G]); }
  pts.reverse();
  return { len: dist[tk], pts };
}
// 障害物までの距離（格子のチェビシェフではなくユークリッド近似の2パス距離変換）
function clearance(g) {
  const { nx, ny } = g, INF = 1e9, d = new Float64Array(nx * ny);
  const raw = gridFor.raw;
  for (let k = 0; k < nx * ny; k++) d[k] = g.free[k] ? INF : 0;
  const w1 = G, w2 = G * Math.SQRT2;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; if (!d[k]) continue; if (i) d[k] = Math.min(d[k], d[k - 1] + w1); if (j) d[k] = Math.min(d[k], d[k - nx] + w1); if (i && j) d[k] = Math.min(d[k], d[k - nx - 1] + w2); if (j && i < nx - 1) d[k] = Math.min(d[k], d[k - nx + 1] + w2); }
  for (let j = ny - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) { const k = j * nx + i; if (!d[k]) continue; if (i < nx - 1) d[k] = Math.min(d[k], d[k + 1] + w1); if (j < ny - 1) d[k] = Math.min(d[k], d[k + nx] + w1); if (i < nx - 1 && j < ny - 1) d[k] = Math.min(d[k], d[k + nx + 1] + w2); if (j < ny - 1 && i) d[k] = Math.min(d[k], d[k + nx - 1] + w2); }
  void raw;
  return d;
}
const ROUTES = [
  ['1F', 'genkan', 'fridge', '玄関 → 冷蔵庫'], ['1F', 'genkan', 'pantry', '玄関 → パントリー'], ['1F', 'sink', 'dining', 'キッチン → ダイニング'],
  ['1F', 'sink', 'washer', 'キッチン → 洗濯機'], ['1F', 'washer', 'pole', '洗濯機 → 物干し'], ['1F', 'pole', 'clothes', '物干し → 衣類収納'],
  ['1F', 'datsui', 'bath', '脱衣 → 浴室'], ['1F', 'basin', 'wc', '洗面 → トイレ'], ['1F', 'genkan', 'stair', '玄関 → 階段']
];
// 区間の最小通路幅：始点・終点の近く（600mm）を除き、通れる経路のうち最も広いもののボトルネック幅（最大最小経路）
function bottleneck(g0, cl, a, b) {
  const s = nearestFree(g0, a), t = nearestFree(g0, b);
  if (!s || !t) return null;
  const nx = g0.nx, N = nx * g0.ny, sk = s[1] * nx + s[0], tk = t[1] * nx + t[0];
  const near = k => { const i = k % nx, j = (k - i) / nx; return [s, t].some(([ci, cj]) => Math.hypot(i - ci, j - cj) * G < 600); };
  const val = k => near(k) ? Infinity : cl[k];
  // 最大最小経路（ボトルネック値が最大の経路）を優先度付き探索で求める
  const best = new Float64Array(N).fill(-1), prev = new Int32Array(N).fill(-1), heap = [];
  const push = (v, k) => { heap.push([v, k]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] >= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] > heap[m][0]) m = l; if (r < heap.length && heap[r][0] > heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  best[sk] = Infinity; push(Infinity, sk);
  while (heap.length) {
    const [v, k] = pop(); if (v < best[k]) continue; if (k === tk) break;
    const i = k % nx, j = (k - i) / nx;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= nx || nj >= g0.ny) continue;
      const nk = nj * nx + ni; if (!g0.free[nk]) continue;
      const nv = Math.min(v, val(nk)); if (nv > best[nk]) { best[nk] = nv; prev[nk] = k; push(nv, nk); }
    }
  }
  if (best[tk] < 0) return null;
  const mn = best[tk];
  if (!isFinite(mn)) return { w: null, at: null };
  // 最狭点：ボトルネック値より広いセルだけで始点側・終点側を塗り、両側に接する狭いセルを探す
  const flood = k0 => { const seen = new Uint8Array(N), q = [k0]; seen[k0] = 1; while (q.length) { const k = q.pop(), i = k % nx, j = (k - i) / nx; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= nx || nj >= g0.ny) continue; const nk = nj * nx + ni; if (seen[nk] || !g0.free[nk] || val(nk) <= mn) continue; seen[nk] = 1; q.push(nk); } } return seen; };
  const RS = flood(sk), RT = flood(tk);
  let at = null;
  for (let k = 0; k < N && !at; k++) {
    if (!g0.free[k] || val(k) > mn + 1) continue;
    const i = k % nx, j = (k - i) / nx, nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([di, dj]) => (j + dj) * nx + i + di);
    if (nb.some(q => RS[q]) && nb.some(q => RT[q])) at = [Math.round(g0.x0 + (i + 0.5) * G), Math.round(g0.y0 + (j + 0.5) * G)];
  }
  if (!at) {
    // 狭い区間が複数セル続く場合は、始点側の境界のうち終点に最も近いセル
    let bd = Infinity;
    for (let k = 0; k < N; k++) {
      if (!g0.free[k] || val(k) > mn + 1) continue;
      const i = k % nx, j = (k - i) / nx;
      if (![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([di, dj]) => RS[(j + dj) * nx + i + di])) continue;
      const d = Math.hypot(i - t[0], j - t[1]); if (d < bd) { bd = d; at = [Math.round(g0.x0 + (i + 0.5) * G), Math.round(g0.y0 + (j + 0.5) * G)]; }
    }
  }
  // 距離変換はセル中心から障害物セル中心までなので、幅は 2r − セル幅 で近似する
  return { w: Math.max(0, Math.round((mn * 2 - G) / 10) * 10), at };
}
// 動線距離。身体の幅として障害物を pad mm 太らせた格子で探索し、通路幅は太らせない格子で最大最小経路から求める
function routes(plan, furniture, phase) {
  const res = [];
  const nodes = (plan.meta && plan.meta.nodes) || {};
  const cache = {};
  const gfor = L => cache[L] || (cache[L] = (() => { const g = gridFor(plan, L, { pad: 150, furniture, phase }), g0 = gridFor(plan, L, { pad: 0, furniture, phase }); return { g, cl: clearance(g0), g0 }; })());
  const one = (L, a, b, label) => {
    if (!a || !b) return { label, L, len: null, note: '経路点なし' };
    const { g, cl, g0 } = gfor(L), p = path(g, a, b);
    if (!p) return { label, L, len: null, note: '経路なし' };
    const bn = bottleneck(g0, cl, a, b);
    return { label, L, len: p.len, pts: p.pts, minW: bn ? bn.w : null, narrow: bn ? bn.at : null };
  };
  ROUTES.forEach(([L, a, b, label]) => res.push(one(L, nodes[a], nodes[b], label)));
  const top = nodes.stair2;
  plan.rooms.filter(r => r.lv === '2F' && r.hab).forEach(r => res.push(one('2F', top, r.door || r.p, `2F階段 → ${r.name}`)));
  return res;
}
// 連続した最大矩形（LDK内、固定設備を除く）
function maxRect(plan, roomId) {
  const r = plan.rooms.find(q => q.id === roomId); if (!r) return null;
  const bb = bbox(r.poly), step = 50, nx = Math.round((bb[2] - bb[0]) / step), ny = Math.round((bb[3] - bb[1]) / step);
  const fx = (plan.fixtures || []).filter(f => f.lv === r.lv && f.ldk).map(f => f.kind === 'kitchen' ? [f.x - f.w / 2, f.y - f.d / 2, f.x + f.w / 2, f.y + f.d / 2] : footprint(f.x, f.y, f.w, f.d, f.rot));
  const h = new Int32Array(nx); let best = { a: 0 };
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const x = bb[0] + (i + 0.5) * step, y = bb[1] + (j + 0.5) * step;
      const ok = inPoly(x, y, r.poly) && !fx.some(q => x > q[0] && x < q[2] && y > q[1] && y < q[3]);
      h[i] = ok ? h[i] + 1 : 0;
    }
    const st = [];
    for (let i = 0; i <= nx; i++) {
      const hv = i < nx ? h[i] : 0; let s = i;
      while (st.length && st[st.length - 1][1] >= hv) { const [si, sh] = st.pop(); const a = sh * (i - si); if (a > best.a) best = { a, w: (i - si) * step, d: sh * step, x0: bb[0] + si * step, y1: bb[1] + (j + 1) * step }; s = si; }
      st.push([s, hv]);
    }
  }
  return best.a ? { w: best.w, d: best.d, rect: [best.x0, best.y1 - best.d, best.x0 + best.w, best.y1] } : null;
}
function stairInfo(plan) {
  return (plan.stairs || []).map(s => {
    const rise = (s.z1 - s.z0) / s.risers;
    const run = s.parts.find(p => p.t === 'run');
    let tread = null;
    if (run) { const [x0, y0, x1, y1] = run.rect, len = run.dir === 'x+' || run.dir === 'x-' ? x1 - x0 : y1 - y0; tread = len / run.n; }
    const w = run ? (run.dir === 'x+' || run.dir === 'x-' ? run.rect[3] - run.rect[1] : run.rect[2] - run.rect[0]) : null;
    return { lv: s.lv, risers: s.risers, rise, tread, width: w, inner: w ? w - 130 : null, formula: tread ? 2 * rise + tread : null };
  });
}
// 採光：居室の床面積の1/7と、外壁の窓（w×h）の合計
function lighting(plan) {
  return plan.rooms.filter(r => r.hab).map(r => {
    const need = polyArea(r.poly) / 7 / 1e6;
    let have = 0; const list = [];
    (plan.openings || []).filter(p => p.lv === r.lv && (p.t === 'win' || p.t === 'gdoor') && !p.gable).forEach(p => {
      const mid = (p.a + p.b) / 2, pt = p.ax === 'y' ? [mid, p.at] : [p.at, mid];
      const eps = 80, probes = p.ax === 'y' ? [[mid, p.at - eps], [mid, p.at + eps]] : [[p.at - eps, mid], [p.at + eps, mid]];
      if (probes.some(q => inPoly(q[0], q[1], r.poly))) { const a = (p.b - p.a) * p.h / 1e6; have += a; list.push(p.code || ''); }
      void pt;
    });
    return { id: r.id, name: r.name, lv: r.lv, need, have, ratio: have / need, list, sky: r.id === 'ldk' && !!plan.skylight };
  });
}
function storage(plan) {
  const cats = {};
  (plan.fixtures || []).filter(f => f.store).forEach(f => {
    const c = f.store; cats[c] = cats[c] || { area: 0, shelf: 0, pipe: 0, items: [] };
    const a = f.w * f.d / 1e6; cats[c].area += a;
    if (f.shelves) cats[c].shelf += f.w * f.shelves / 1000;
    if (f.kind === 'hanger') cats[c].pipe += f.w / 1000;
    cats[c].items.push(f.name);
  });
  const attic = plan.rooms.find(r => r.role === 'attic');
  if (attic) { cats.attic = { area: polyArea(attic.poly) / 1e6, shelf: 0, pipe: 0, items: ['小屋裏収納（床面積）'] }; }
  return cats;
}

const API = { D2R, JO, ORIENT, DIR8, DIR16, LINES, SECTORS, KIND, STATUS_LABEL, polyArea, centroid, inPoly, bbox, rectPoly, footprint, bearing, dirName, dirVec, center, lineRel, sectorShare, judgeOne, judgeAll, crossFloor, roomAreas, gridFor, obstacles, path, clearance, routes, maxRect, stairInfo, lighting, storage, inSector };
root.HouseAnalysis = API;
if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
