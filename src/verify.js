// 4案の整合性検査。家相判定はビューアと同じ analysis.js を使う
const fs = require('fs');
const H = require(process.argv[3] || './analysis.js');
const plans = JSON.parse(fs.readFileSync(process.argv[2] || 'plans.json', 'utf8'));
const report = {};
const PH = ['now', 'future'];
const phaseOk = (o, ph) => !o.phase || o.phase === ph;
const ov = (a, b, e = 1) => a[0] < b[2] - e && a[2] > b[0] + e && a[1] < b[3] - e && a[3] > b[1] + e;
const passable = p => ['door', 'slide', 'fold', 'entry', 'open'].includes(p.t);

function wallRects(plan, L, ph) {
  return H.obstacles({ ...plan, fixtures: [], stairs: [] }, L, { phase: ph });
}
function fpOf(f) { return f.kind === 'kitchen' ? [f.x - f.w / 2, f.y - f.d / 2, f.x + f.w / 2, f.y + f.d / 2] : H.footprint(f.x, f.y, f.w, f.d, f.rot); }
function check(plan) {
  const out = { errors: [], warns: [], info: [] };
  const E = m => out.errors.push(m), W = m => out.warns.push(m);
  for (const ph of PH) {
    for (const L of ['1F', '2F']) {
      const rooms = plan.rooms.filter(r => r.lv === L && !r.outdoor && phaseOk(r, ph));
      const tot = rooms.reduce((s, r) => s + H.polyArea(r.poly), 0) / 1e6, target = H.polyArea(plan.outline[L]) / 1e6;
      if (Math.abs(tot - target) > 0.02) E(`[${ph}] ${L} 部屋面積の合計 ${tot.toFixed(2)} ≠ 外周 ${target.toFixed(2)}`);
      // 重なり・はみ出し・すき間（100mm格子）
      const bb = H.bbox(plan.outline[L]); let over = 0, gap = 0, outside = 0;
      const allR = plan.rooms.filter(r => r.lv === L && phaseOk(r, ph));
      for (let x = bb[0] + 50; x < bb[2]; x += 100) for (let y = bb[1] + 50; y < bb[3] + 1000; y += 100) {
        const n = allR.filter(r => H.inPoly(x, y, r.poly)).length, inO = H.inPoly(x, y, plan.outline[L]);
        if (n > 1) over++; if (inO && n === 0) gap++;
        if (!inO && allR.some(r => !r.outdoor && H.inPoly(x, y, r.poly))) outside++;
      }
      if (over) E(`[${ph}] ${L} 部屋の重なり ${over} 点`); if (gap) E(`[${ph}] ${L} どの部屋にも属さない範囲 ${gap} 点`); if (outside) E(`[${ph}] ${L} 外周からのはみ出し ${outside} 点`);
      // 出入口
      rooms.filter(r => !['stair'].includes(r.role) && !r.noFloor).forEach(r => {
        const ok = (plan.openings || []).some(p => p.lv === L && passable(p) && phaseOk(p, ph) && onBoundary(r.poly, p)) || hasOpenEdge(plan, L, ph, r);
        if (!ok) E(`[${ph}] ${L} ${r.name}(${r.id}) に出入口がない`);
      });
      // 開口が壁の上にあるか
      const walls = (plan.walls[L] || []).filter(w => !(w[6] && w[6].phase) || w[6].phase === ph);
      (plan.openings || []).filter(p => p.lv === L && !p.gable && phaseOk(p, ph)).forEach(p => {
        const ok = walls.some(w => { const h = w[1] === w[3]; if ((p.ax === 'y') !== h) return false; const at = h ? w[1] : w[0]; if (Math.abs(at - p.at) > 1) return false; const a = h ? Math.min(w[0], w[2]) : Math.min(w[1], w[3]), b = h ? Math.max(w[0], w[2]) : Math.max(w[1], w[3]); return p.a >= a - 80 && p.b <= b + 80; });
        if (!ok) E(`[${ph}] ${L} 開口 ${p.t} ${p.ax}=${p.at} ${p.a}-${p.b} が壁の上にない`);
      });
      // 設備・家具と壁
      const wr = wallRects(plan, L, ph);
      const fixt = plan.fixtures.filter(f => f.lv === L && phaseOk(f, ph) && !['pole', 'kamidana', 'ladder'].includes(f.kind));
      const furn = plan.furniture.filter(f => f.lv === L && phaseOk(f, ph) && f.type !== 'rug');
      const inRooms = r => [[r[0] + 5, r[1] + 5], [r[2] - 5, r[1] + 5], [r[2] - 5, r[3] - 5], [r[0] + 5, r[3] - 5]].every(([x, y]) => allR.some(q => H.inPoly(x, y, q.poly)));
      fixt.forEach(f => { const r = fpOf(f); if (f.kind !== 'washpan' && wr.some(q => ov(r, q, 2))) E(`[${ph}] ${L} 設備「${f.name}」が壁と干渉`); if (!inRooms(r)) E(`[${ph}] ${L} 設備「${f.name}」が部屋の外`); });
      furn.forEach(f => {
        const r = H.footprint(f.x, f.y, f.w, f.d, f.rot);
        if (wr.some(q => ov(r, q, 2))) E(`[${ph}] ${L} 家具「${f.name}」(${f.id})が壁と干渉`);
        if (!inRooms(r)) E(`[${ph}] ${L} 家具「${f.name}」(${f.id})が部屋の外`);
        fixt.filter(g => g.kind !== 'washpan' && g.kind !== 'toko').forEach(g => { if (ov(r, fpOf(g), 2)) E(`[${ph}] ${L} 家具「${f.name}」と設備「${g.name}」が干渉`); });
        furn.forEach(g => { if (g !== f && g.id > f.id && ov(r, H.footprint(g.x, g.y, g.w, g.d, g.rot), 2)) E(`[${ph}] ${L} 家具「${f.name}」(${f.id})と「${g.name}」(${g.id})が干渉`); });
      });
      // 扉の開閉範囲（開き戸＝扉幅の正方形）
      (plan.openings || []).filter(p => p.lv === L && p.t === 'door' && phaseOk(p, ph)).forEach(p => {
        const w = p.b - p.a, s = p.swing;
        const sweep = p.ax === 'y' ? [p.a, s > 0 ? p.at : p.at - w, p.b, s > 0 ? p.at + w : p.at] : [s > 0 ? p.at : p.at - w, p.a, s > 0 ? p.at + w : p.at, p.b];
        const hit = fixt.filter(f => !['washpan', 'toko'].includes(f.kind)).map(f => [f.name, fpOf(f)]).concat(furn.map(f => [f.name, H.footprint(f.x, f.y, f.w, f.d, f.rot)])).filter(([, r]) => ov(r, sweep, 5));
        hit.forEach(([n]) => E(`[${ph}] ${L} 扉 ${p.ax}=${p.at} ${p.a}-${p.b} の開閉範囲に「${n}」`));
        (plan.openings || []).filter(q => q !== p && q.lv === L && q.t === 'door' && phaseOk(q, ph)).forEach(q => {
          const w2 = q.b - q.a, s2 = q.swing; const sw2 = q.ax === 'y' ? [q.a, s2 > 0 ? q.at : q.at - w2, q.b, s2 > 0 ? q.at + w2 : q.at] : [s2 > 0 ? q.at : q.at - w2, q.a, s2 > 0 ? q.at + w2 : q.at, q.b];
          if (ov(sweep, sw2, 5) && p.a + p.at < q.a + q.at) W(`[${ph}] ${L} 扉どうしの開閉範囲が重なる（${p.ax}=${p.at}/${q.ax}=${q.at}）`);
        });
      });
      // 到達性（身体幅：障害物を150mm太らせる。家具は除外、設備は含む）
      const g = H.gridFor(plan, L, { pad: 150, phase: ph });
      const start = L === '1F' ? plan.meta.nodes.genkan : plan.meta.nodes.stair2;
      rooms.filter(r => !r.noFloor && r.role !== 'stair').forEach(r => {
        const pr = H.path(g, start, r.p);
        if (!pr) E(`[${ph}] ${L} ${start === plan.meta.nodes.genkan ? '玄関' : '2F階段'}から「${r.name}」へ歩いて行けない`);
      });
    }
  }
  // 階段
  (plan.stairs || []).forEach(s => {
    const rise = (s.z1 - s.z0) / s.risers;
    const run = s.parts.find(p => p.t === 'run');
    if (rise > 230) E(`${s.lv} 階段の蹴上 ${rise.toFixed(1)}mm が230超`);
    if (run) {
      const len = run.rect[3] - run.rect[1], tread = len / run.n;
      if (tread < 150) E(`${s.lv} 踏面 ${tread.toFixed(0)} < 150`);
      // 上階の床が段の真上にある場合の頭上高さ（上階床下面＝上階FL−300と仮定）
      const up = s.lv === '1F' ? '2F' : 'R';
      const upFl = plan.levels[up].fl, ups = plan.rooms.filter(r => r.lv === up && !r.noFloor && !r.outdoor);
      let k0 = s.parts.filter(p => p !== run && s.parts.indexOf(p) < s.parts.indexOf(run)).reduce((a, p) => a + (p.n || 1), 0);
      let worst = Infinity;
      for (let i = 0; i < run.n; i++) {
        const k = k0 + i + 1, top = s.z0 + rise * k;
        const yc = run.dir === 'y-' ? run.rect[3] - tread * (i + 0.5) : run.rect[1] + tread * (i + 0.5);
        const xc = (run.rect[0] + run.rect[2]) / 2;
        const fp = ups.find(r => (r.floorPolys || [r.poly]).some(pp => H.inPoly(xc, yc, pp)));
        if (fp) worst = Math.min(worst, upFl - 300 - top);
      }
      out.info.push(`${s.lv} 階段：${s.risers}段 蹴上${rise.toFixed(1)} 踏面${tread.toFixed(0)} 2R+T=${(2 * rise + tread).toFixed(0)} 頭上最小 ${isFinite(worst) ? Math.round(worst) + 'mm' : '上階床なし'}`);
      if (isFinite(worst) && worst < 1900) E(`${s.lv} 階段の頭上高さ ${Math.round(worst)}mm が1,900未満`);
    }
  });
  const attic = plan.rooms.find(r => r.role === 'attic');
  const hasStair = (plan.stairs || []).some(s => s.lv === '2F'), hasLadder = plan.fixtures.some(f => f.kind === 'ladder');
  out.info.push(`小屋裏 ${(H.polyArea(attic.poly) / 1e6 / H.JO).toFixed(1)}帖 ・ 上がり方：${hasStair ? '固定階段' : hasLadder ? '収納はしご' : 'なし'}`);
  if (!hasStair && !hasLadder) E('小屋裏へ上がる手段がない');
  // 家相
  const kj = H.judgeAll(plan);
  out.kaso = kj.map(j => ({ name: j.it.name, kind: j.kind.label, status: j.status, severe: j.severe, A: summary(j.A), B: summary(j.B) }));
  out.cross = H.crossFloor(plan);
  return out;
}
function summary(o) { return [o.ng ? '×' : '○', o.sectors && o.sectors.length ? o.sectors.join('/') : '', o.crossed && o.crossed.length ? '線:' + o.crossed.join('/') : '', o.clear != null ? `離隔${o.clear}` : '', o.center != null ? `中心${o.center}` : '', o.face ? `正面${o.face}` : '', o.pos ? `位置${o.pos}` : ''].filter(Boolean).join(' '); }
// 外周以外の辺で、壁に覆われていない区間があれば出入りできる（既存図の開放部）
function hasOpenEdge(plan, L, ph, r) {
  const walls = (plan.walls[L] || []).filter(w => !(w[6] && w[6].phase) || w[6].phase === ph);
  const others = plan.rooms.filter(q => q !== r && q.lv === L && phaseOk(q, ph) && !q.outdoor);
  for (let i = 0; i < r.poly.length; i++) {
    const a = r.poly[i], b = r.poly[(i + 1) % r.poly.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let t = 50; t < len - 50; t += 100) {
      const x = a[0] + (b[0] - a[0]) * t / len, y = a[1] + (b[1] - a[1]) * t / len;
      const h = a[1] === b[1];
      const nb = h ? [[x, y - 30], [x, y + 30]] : [[x - 30, y], [x + 30, y]];
      if (!others.some(q => nb.some(([px, py]) => H.inPoly(px, py, q.poly)))) continue;
      const cov = walls.some(w => h ? (w[1] === w[3] && Math.abs(w[1] - y) < 1 && x >= Math.min(w[0], w[2]) && x <= Math.max(w[0], w[2])) : (w[0] === w[2] && Math.abs(w[0] - x) < 1 && y >= Math.min(w[1], w[3]) && y <= Math.max(w[1], w[3])));
      if (!cov) return true;
    }
  }
  return false;
}
function onBoundary(poly, p) {
  const mid = (p.a + p.b) / 2, pt = p.ax === 'y' ? [mid, p.at] : [p.at, mid];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    if (p.ax === 'y' && a[1] === b[1] && Math.abs(a[1] - p.at) < 1 && Math.min(p.b, Math.max(a[0], b[0])) - Math.max(p.a, Math.min(a[0], b[0])) > 300) return true;
    if (p.ax === 'x' && a[0] === b[0] && Math.abs(a[0] - p.at) < 1 && Math.min(p.b, Math.max(a[1], b[1])) - Math.max(p.a, Math.min(a[1], b[1])) > 300) return true;
  }
  void pt; return false;
}
let bad = 0;
for (const [k, p] of Object.entries(plans)) {
  const r = check(p); report[k] = r;
  console.log(`\n=== ${k} : errors ${r.errors.length} warns ${r.warns.length}`);
  r.errors.forEach(e => console.log('  ERR', e)); r.warns.forEach(e => console.log('  WARN', e)); r.info.forEach(e => console.log('  INFO', e));
  if (process.argv.includes('-k')) { r.kaso.forEach(x => console.log(`  ${x.status.padEnd(4)} ${x.severe ? '!' : ' '} ${x.name} | A ${x.A} | B ${x.B}`)); r.cross.forEach(c => console.log('  上下', c.name, c.ok, c.note)); }
  if (k !== 'existing') bad += r.errors.length;
}
fs.writeFileSync('verify.json', JSON.stringify(report, null, 1));
process.exitCode = bad ? 1 : 0;
