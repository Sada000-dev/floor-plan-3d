// guideline.md をビューアと同じ解析関数（analysis.js）から生成する
const fs = require('fs');
const HA = require('./analysis.js');
const PLANS = require('./plans.json');
const out = process.argv[2] || 'guideline.md';
const KEYS = ['existing', 'A', 'B', 'C', 'D'];
const JO = HA.JO;
const STORE_NAME = { food: '食品', clothes: '衣類', daily: '日用品', entry: '玄関', attic: '小屋裏' };
const STL = HA.STATUS_LABEL;

function viewPlan(key, ph) {
  const raw = PLANS[key], ok = o => !o.phase || o.phase === ph, walls = {};
  Object.keys(raw.walls).forEach(L => { walls[L] = raw.walls[L].filter(w => !(w[6] && w[6].phase) || w[6].phase === ph); });
  const rooms = raw.rooms.filter(ok);
  return { ...raw, rooms, walls, openings: raw.openings.filter(ok), fixtures: raw.fixtures.filter(ok), furniture: raw.furniture.filter(ok) };
}
function metrics(key, ph) {
  const P = viewPlan(key, ph), areas = HA.roomAreas(P), ldk = P.rooms.find(r => r.role === 'ldk');
  return {
    P, areas, ldk: ldk ? areas.find(a => a.id === ldk.id) : null, living: P.meta.living || null,
    maxRect: ldk ? HA.maxRect(P, ldk.id) : null, stairs: HA.stairInfo(P), light: HA.lighting(P),
    store: HA.storage(P), routes: HA.routes(P, P.furniture, ph), kaso: HA.judgeAll(P), cross: HA.crossFloor(P)
  };
}
const f1 = v => v == null || !isFinite(v) ? '—' : v.toFixed(1);
const m1 = v => v == null || !isFinite(v) ? '—' : v.toFixed(1) + 'm';
const f2 = v => v == null || !isFinite(v) ? '—' : v.toFixed(2);
const mm = v => v == null || !isFinite(v) ? '—' : Math.round(v).toLocaleString();
const routeLen = (M, l) => { const r = M.routes.find(x => x.label === l); return r && r.len != null ? r.len / 1000 : null; };
const name = k => k === 'existing' ? '既存' : k;
const tbl = (head, rows) => [`| ${head.join(' | ')} |`, `|${head.map((_, i) => i ? '---:' : '---').join('|')}|`, ...rows.map(r => `| ${r.join(' | ')} |`)].join('\n');
const list = a => (a || []).map(t => `- ${t}`).join('\n');
function kasoDetail(o) {
  const p = [];
  if (o.sectors && o.sectors.length) p.push(o.sectors.join('・'));
  if (o.crossed && o.crossed.length) p.push('線上：' + o.crossed.map(s => s.replace(/（.*?）/, '')).join('・'));
  if (o.clear != null) p.push(`最寄りの線（${o.clearName.replace(/（.*?）/, '')}）まで ${o.clear.toLocaleString()} mm`);
  if (o.center != null) p.push(`中心から ${o.center.toLocaleString()} mm`);
  if (o.face) p.push(`正面 ${o.face}`);
  if (o.pos) p.push(`位置 ${o.pos}`);
  return p.join('、');
}

const Ms = Object.fromEntries(KEYS.map(k => [k, metrics(k, 'now')]));
const lw = M => M.living ? `${f2((M.living[2] - M.living[0]) / 1000)}×${f2((M.living[3] - M.living[1]) / 1000)}` : '—';
const st = M => Object.entries(M.store).filter(([k]) => k !== 'attic').reduce((s, [, v]) => s + v.area, 0);
const wetNg = (M, o) => M.kaso.filter(j => j.kind.cls === 'wet' && j[o].ng).length;
const sum = (M, ls) => { const v = ls.map(l => routeLen(M, l)); return v.some(x => x == null) ? null : v.reduce((a, b) => a + b, 0); };
const cmpRow = (label, fn) => [label, ...KEYS.map(k => fn(Ms[k]))];

const L = [];
L.push('# 楠井様邸 新間取り A〜D 案 ガイドライン', '');
L.push('設計士との打合せ用の資料です。数値はすべて 3D ビューア（`index.html`）と同じ計算関数で図面データから出しています。', '');
L.push('> **前提と留保**', '>',
  '> - AI が作った計画段階の案です。構造（耐震等級3・梁スパン）、法規（採光・小屋裏の扱い）、設備（配管勾配・換気）は設計士の確認が必要で、ここでは適合を断定していません。',
  '> - 真北（方位A＝手書き図、方位B＝配置図、約56°差）と家相の「中央」の範囲が未確定のため、家相は両方位で判定し、どの案も「完全に適合」とはしていません。線からの離隔は mm で示すだけで、合否は付けていません。',
  '> - 採光は窓の幅×高さの単純合計で、採光補正係数（隣地との距離）を入れていないため「要確認」です。',
  '> - 共通条件：外形・玄関扉・ポーチ・2F ベランダ・屋根は既存のまま。トップライトなし。キッチン Panasonic S W2700、カップボード W2700。子ども部屋は「現在（一体）」「将来（間仕切り）」の2状態。', '');

L.push('## 5案の比較', '', '家具は図面の初期配置、子ども部屋は「現在」の状態で計算しています。', '');
L.push(tbl(['', ...KEYS.map(name)], [
  cmpRow('狙い', M => (M.P.meta.title || '').split('：').slice(1).join('：') || '比較の基準'),
  cmpRow('1F／2F 床面積', M => ['1F', '2F'].map(l => f2(HA.polyArea(M.P.outline[l]) / 1e6)).join('／') + '㎡'),
  cmpRow('LDK（壁芯）', M => M.ldk ? `${f1(M.ldk.jo)}帖` : '—'),
  cmpRow('リビング 幅×奥行 (m)', lw),
  cmpRow('LDK内の最大連続矩形 (m)', M => M.maxRect ? `${f2(M.maxRect.w / 1000)}×${f2(M.maxRect.d / 1000)}` : '—'),
  cmpRow('収納（小屋裏除く）', M => `${f1(st(M))}㎡`),
  cmpRow('小屋裏収納', M => M.store.attic ? `${f1(M.store.attic.area / JO)}帖` : '—'),
  cmpRow('玄関→冷蔵庫', M => m1(routeLen(M, '玄関 → 冷蔵庫'))),
  cmpRow('キッチン→洗濯機', M => m1(routeLen(M, 'キッチン → 洗濯機'))),
  cmpRow('洗う→干す→しまう', M => m1(sum(M, ['洗濯機 → 物干し', '物干し → 衣類収納']))),
  cmpRow('家相 適合／抵触／保留', M => ['ok', 'ng', 'hold'].map(s => M.kaso.filter(j => j.status === s).length).join('／')),
  cmpRow('水回り設備の抵触（方位A・B）', M => `A ${wetNg(M, 'A')}・B ${wetNg(M, 'B')}`)
]), '');

KEYS.forEach(k => {
  const M = Ms[k], P = M.P, meta = P.meta;
  L.push(`## ${meta.title || name(k)}`, '');
  if (meta.aim) L.push(`**狙い**：${meta.aim}`, '');
  if (k !== 'existing') L.push('### 既存からの主な変更', '', list(meta.changes), '');
  L.push('### 部屋の面積', '', tbl(['部屋', '階', '壁芯', '帖', '内法（概算）'],
    M.areas.filter(a => a.role !== 'outdoor').map(a => [a.name, a.lv === 'R' ? '小屋裏' : a.lv, `${f2(a.gross)}㎡`, f1(a.jo), `${f2(a.inner)}㎡`])), '');
  const hasFut = PLANS[k].rooms.some(r => r.phase === 'future');
  if (hasFut) {
    const F = metrics(k, 'future');
    L.push('将来（間仕切り後）の子ども部屋：' + F.areas.filter(a => F.P.rooms.find(r => r.id === a.id && r.phase === 'future')).map(a => `${a.name} ${f1(a.jo)}帖`).join('、'), '');
  }
  const lv = M.living, w = lv ? [lv[2] - lv[0], lv[3] - lv[1]] : null;
  L.push('### LDK・リビング', '',
    `- LDK：${M.ldk ? `${f2(M.ldk.gross)}㎡（${f1(M.ldk.jo)}帖）／ 内法 ${f2(M.ldk.inner)}㎡` : '—'}`,
    `- リビング 幅×奥行：${w ? `${mm(w[0])} × ${mm(w[1])} mm（縦横比 ${f2(Math.max(...w) / Math.min(...w))}）` : '—'}`,
    `- LDK内の最大の連続矩形（固定設備を除く）：${M.maxRect ? `${mm(M.maxRect.w)} × ${mm(M.maxRect.d)} mm` : '—'}`, '');
  L.push('### 収納の有効面積', '', tbl(['分類', '床面積', '棚の長さ', 'パイプ'],
    Object.entries(M.store).map(([c, v]) => [STORE_NAME[c] || c, `${f2(v.area)}㎡`, v.shelf ? f1(v.shelf) + 'm' : '—', v.pipe ? f1(v.pipe) + 'm' : '—'])), '');
  L.push('### 家事動線（実歩行距離）', '', tbl(['区間', '階', '距離', '最小通路幅'],
    M.routes.map(r => [r.label, r.L, r.len != null ? f1(r.len / 1000) + 'm' : (r.note || '—'), r.minW != null ? mm(r.minW) + 'mm' : '—'])), '',
    '50mm 格子で壁・設備・家具を避けた最短経路（障害物を 150mm 太らせて探索）。最小通路幅は両端 600mm 以内を除く区間の値です。', '');
  L.push('### 階段', '', tbl(['', '段数', '蹴上', '踏面', '2R+T', '有効幅'],
    M.stairs.map(s => [`${s.lv}→${s.lv === '1F' ? '2F' : '小屋裏'}`, `${s.risers}段`, f1(s.rise), s.tread ? String(Math.round(s.tread)) : '—', s.formula ? String(Math.round(s.formula)) : '—', mm(s.inner)])), '');
  L.push('### 採光（居室・要確認）', '', tbl(['居室', '階', '必要（床/7）', '計画窓', '比'],
    M.light.map(l => [l.name, l.lv, `${f2(l.need)}㎡`, `${f2(l.have)}㎡${l.sky ? '（天窓含む）' : ''}`, `${f1(l.ratio)}倍`])), '');
  L.push('### 家相の判定（方位A・B）', '', tbl(['判定', '対象', '方位A', '方位B'],
    M.kaso.map(j => [STL[j.status], !j.it.name.includes(j.kind.label) ? `${j.it.name}（${j.kind.label}）` : j.it.name,
      `${j.A.ng ? '×' : '○'} ${kasoDetail(j.A)}`, `${j.B.ng ? '×' : '○'} ${kasoDetail(j.B)}`])), '');
  L.push('上下階・距離：', '', list(M.cross.map(c => `${c.name}：${c.ok === true ? '適合 ' : c.ok === false ? '抵触 ' : ''}${c.note}`)), '');
  if (meta.tradeoffs && meta.tradeoffs.length) L.push('### トレードオフ', '', list(meta.tradeoffs), '');
  if (meta.ask && meta.ask.length) L.push('### 設計士に確認すること', '', list(meta.ask), '');
});
L.push('## 判定の読み方', '',
  '- 適合：方位A・Bの両方で鬼門・裏鬼門（中心から各60°）、正中線・四隅線、中心にかからない。',
  '- 抵触：両方位でかかる。保留：方位によって結果が分かれる。',
  '- 中心は各階の外周の面積重心（1F (2730, 6142.5)、2F (2922.9, 6500.9)、座標 mm）。',
  '- 部屋全体（トイレ室・浴室など）と設備そのもの（便器・排水口など）は分けて判定しています。', '');
fs.writeFileSync(out, L.join('\n'));
console.log('wrote', out, L.length, 'lines');
