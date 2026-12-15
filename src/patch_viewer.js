// 既存ビューア（index.orig.html）に5案切替・家相オーバーレイ・ガイドラインを組み込み、index.html を出力する
const fs = require('fs');
const path = require('path');
const SRC = path.join(__dirname, 'index.orig.html');
const OUT = process.argv[2] || path.join(__dirname, 'index.html');
// 元ファイルは CRLF。置換文字列は LF で書いているので揃える
let html = fs.readFileSync(SRC, 'utf8').split('\r\n').join('\n');
const plans = fs.readFileSync(path.join(__dirname, 'plans.json'), 'utf8');
const analysis = fs.readFileSync(path.join(__dirname, 'analysis.js'), 'utf8');
if (/<\/script/i.test(plans) || /<\/script/i.test(analysis)) throw new Error('埋め込みデータに </script が含まれる');

let n = 0;
function rep(a, b) {
  const i = html.indexOf(a);
  if (i < 0) throw new Error('見つからない: ' + a.slice(0, 80));
  if (html.indexOf(a, i + 1) >= 0) throw new Error('複数ある: ' + a.slice(0, 80));
  html = html.slice(0, i) + b + html.slice(i + a.length);
  n++;
}
function repRange(startMark, endMark, b) {
  const i = html.indexOf(startMark), j = html.indexOf(endMark, i);
  if (i < 0 || j < 0) throw new Error('範囲が見つからない: ' + startMark.slice(0, 60));
  html = html.slice(0, i) + b + html.slice(j + endMark.length);
  n++;
}

/* ---------- head ---------- */
rep('<meta name="claude:search" content="木造2階建て住宅の間取りを図面の柱芯寸法から再現した3Dビューア。',
  '<meta name="claude:search" content="木造2階建て住宅の間取りを図面の柱芯寸法から再現した3Dビューア。既存図面と新しい間取り4案（LDK最大化・家事収納最大化・総合バランス・家相優先）を切り替え、子ども部屋の将来間仕切り、家相（鬼門・裏鬼門・正中線・四隅線）の重ね表示、面積・動線・収納・採光の指標を見比べられる。');

/* ---------- CSS ---------- */
rep('@media (prefers-reduced-motion:reduce){#hint{transition:none}}\n</style>', `@media (prefers-reduced-motion:reduce){#hint{transition:none}}
#rail button{height:46px}
#title h1,#title p{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#planbar{position:fixed;left:calc(var(--safe-l) + 12px);top:calc(var(--safe-t) + 68px);z-index:20;display:flex;flex-direction:column;gap:6px;align-items:flex-start}
#planbar .segs{background:var(--glass);-webkit-backdrop-filter:blur(22px) saturate(1.6);backdrop-filter:blur(22px) saturate(1.6);border:1px solid var(--line);box-shadow:var(--shadow);border-radius:13px;padding:3px}
#planbar .segs button{flex:none;min-width:46px;height:44px;padding:0 10px;font-size:14px}
#planbar .r2{display:flex;gap:6px;align-items:center}
#planbar [hidden]{display:none}
#guidebtn{height:46px;border-radius:13px;padding:0 14px;font-size:13px;background:var(--glass)}
body.walk #planbar{display:none}
@media (prefers-contrast:more),(prefers-reduced-transparency:reduce){#planbar .segs{background:var(--solid);-webkit-backdrop-filter:none;backdrop-filter:none}#guidebtn{background:var(--solid)}}
@media (max-width:520px){#planbar .segs button{min-width:44px;padding:0 8px}}
.tbl{width:100%;border-collapse:collapse;font-size:12.5px;line-height:1.4;margin:6px 0 12px;font-variant-numeric:tabular-nums}
.tbl th,.tbl td{padding:6px 5px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}
.tbl th{color:var(--sub);font-weight:600;font-size:11.5px;letter-spacing:.01em}
.tbl td.n,.tbl th.n{text-align:right;white-space:nowrap}
.tbl .cur{background:light-dark(rgba(10,108,255,.07),rgba(61,139,255,.14))}
.tbl small{color:var(--sub);font-size:11px}
.chip{display:inline-block;font-size:11px;font-weight:700;padding:2px 7px;border-radius:8px;white-space:nowrap}
.chip.ok{background:light-dark(rgba(31,138,76,.12),rgba(60,207,122,.18));color:light-dark(#17703c,#3ccf7a)}
.chip.ng{background:light-dark(rgba(212,52,44,.12),rgba(255,91,79,.18));color:var(--warn)}
.chip.hold{background:light-dark(rgba(176,120,0,.13),rgba(255,190,60,.18));color:light-dark(#8a5a00,#ffc04d)}
#sheet h3{font-size:15px;margin:18px 0 4px;letter-spacing:-.016em}
#sheet ul.list{padding-left:18px;margin:4px 0 8px;font-size:13.5px;line-height:1.5}#sheet ul.list li{margin:3px 0}
#sheet .body{user-select:text;-webkit-user-select:text}
.kaso-lab{font-size:12px;font-weight:700;padding:2px 6px;border-radius:7px;pointer-events:none;white-space:nowrap;background:rgba(176,32,32,.95);color:#fff;letter-spacing:.02em}
.kaso-lab.c{background:rgba(17,17,20,.88)}
@media (prefers-contrast:more){.kaso-lab{background:#7a0000;border:1px solid #fff}.kaso-lab.c{background:#000;border:1px solid #fff}}
</style>`);

/* ---------- HTML ---------- */
rep('<header id="title" class="glass"><h1>楠井様邸</h1><p id="subtitle">外観 ・ 図面 R8/11/30 柱芯寸法</p></header>',
  `<header id="title" class="glass"><h1 id="ttl">楠井様邸</h1><p id="subtitle">外観 ・ 図面 R8/11/30 柱芯寸法</p></header>
<div id="planbar">
  <div class="segs" id="pseg" role="group" aria-label="間取り案"><button data-p="existing">既存</button><button data-p="A" aria-label="A案">A</button><button data-p="B" aria-label="B案">B</button><button data-p="C" aria-label="C案">C</button><button data-p="D" aria-label="D案">D</button></div>
  <div class="r2"><div class="segs" id="phseg" role="group" aria-label="子ども部屋"><button data-ph="now">現在</button><button data-ph="future">将来</button></div><button class="btn" id="guidebtn">案の説明</button></div>
</div>`);
rep('<button id="t-wall" title="壁の高さ">',
  '<button id="t-kaso" title="家相（鬼門・正中線）"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17M3.5 12h17"/><path d="M6.6 6.6l10.8 10.8" stroke-dasharray="2 2"/></svg>家相</button>\n  <button id="t-wall" title="壁の高さ">');
rep('<li><b>日照</b>：',
  '<li>左上の <b>既存／A／B／C</b> で間取り案を切り替え。「現在／将来」は子ども部屋を一体で使う状態と間仕切った状態。「案の説明」で狙い・数値指標・確認事項を表示</li>\n    <li><b>家相</b>：各階の中心、鬼門・裏鬼門（各60°）、正中線・四隅線を床に重ねます。赤枠はその方位で抵触する設備・部屋。方位はコンパスで A／B を切替</li>\n    <li><b>日照</b>：');
rep('キッチン奥の構造壁は全高、小屋裏への階段は1F階段の真上に重ねた想定です。</p>',
  'キッチン奥の構造壁は全高、小屋裏への階段は1F階段の真上に重ねた想定です。A〜D案はAIによる計画段階の案で、構造・法規・設備は設計士の確認が必要です。</p>');

/* ---------- データ ---------- */
repRange('<script type="application/json" id="plan">', '</script>\n\n<script type="importmap">',
  '<script type="application/json" id="plans">' + plans + '</script>\n<script>\n' + analysis + '\n</script>\n\n<script type="importmap">');

/* ---------- JS：基本 ---------- */
rep(`const PLAN = JSON.parse($('#plan').textContent);
const LV = ['1F', '2F', 'R'];
const LEV = PLAN.levels;`, `const PLANS = JSON.parse($('#plans').textContent);
const HA = window.HouseAnalysis;
const PKEYS = ['existing', 'A', 'B', 'C', 'D'];
const LV = ['1F', '2F', 'R'];
const LEV = PLANS.existing.levels;
const VIEW_KEY = 'kusui-house-3d.view';
const pref = (() => { try { return JSON.parse(localStorage.getItem(VIEW_KEY) || '{}'); } catch (e) { return {}; } })();
let planKey = PKEYS.includes(pref.plan) ? pref.plan : 'existing';
let phasePref = pref.phase === 'future' ? 'future' : 'now';
let phase = 'now';
let PLAN = null;
function hasFuture(key) {
  const r = PLANS[key];
  return [r.rooms, r.openings, r.fixtures, r.furniture].some(a => a.some(o => o.phase)) || Object.values(r.walls).some(ws => ws.some(w => w[6] && w[6].phase));
}
// 案と現在／将来から、表示に使う PLAN を作る（phase の付いた要素を振り分ける）
function viewPlan(key, ph) {
  const raw = PLANS[key], ok = o => !o.phase || o.phase === ph, walls = {};
  Object.keys(raw.walls).forEach(L => { walls[L] = raw.walls[L].filter(w => !(w[6] && w[6].phase) || w[6].phase === ph); });
  const rooms = raw.rooms.filter(ok).map(r => r.jo === true ? { ...r, jo: \`\${(polyArea(r.poly) / 1e6 / JO).toFixed(1)}帖\` } : r);
  return { ...raw, rooms, walls, openings: raw.openings.filter(ok), fixtures: raw.fixtures.filter(ok), furniture: raw.furniture.filter(ok) };
}
function planTitle(k) { return k === 'existing' ? '既存図面' : PLANS[k].meta.title.split('：')[0]; }`);
rep(`const T_EXT = 0.15, T_INT = 0.13;
const JO = 1.6562;`, `const T_EXT = 0.15, T_INT = 0.13;
const JO = 1.6562;
phase = hasFuture(planKey) ? phasePref : 'now';
PLAN = viewPlan(planKey, phase);`);

/* ---------- 床・天井（天窓なしの案・上がり框の一般化） ---------- */
rep(`if (r.id === 'ldk') { const s = PLAN.skylight;`, `if (r.id === 'ldk' && PLAN.skylight) { const s = PLAN.skylight;`);
rep(`  levels['1F'].static.add(bx(1.82, 0.15, 0.03, MAT.oak, 0.91, fl('1F') - 0.075, m(10920) - 0.015));
  // 天窓の光井戸
  const s = PLAN.skylight,`, `  buildKamachi();
  // 天窓の光井戸
  if (!PLAN.skylight) return;
  const s = PLAN.skylight,`);
rep(`/* ============================ 壁・開口 ============================ */`, `// 壁があるか（'open' の開口が掛かる所は壁なしとみなす）
function wallCovers(L, x, y) {
  const onWall = PLAN.walls[L].some(w => ['e', 'i'].includes(w[4]) && (w[1] === w[3]
    ? Math.abs(w[1] - y) < 2 && x > Math.min(w[0], w[2]) && x < Math.max(w[0], w[2])
    : Math.abs(w[0] - x) < 2 && y > Math.min(w[1], w[3]) && y < Math.max(w[1], w[3])));
  const open = PLAN.openings.some(p => p.lv === L && p.t === 'open' && (p.ax === 'y' ? Math.abs(p.at - y) < 2 && x > p.a && x < p.b : Math.abs(p.at - x) < 2 && y > p.a && y < p.b));
  return onWall && !open;
}
// 上がり框：土間（drop）の部屋の辺のうち、壁がなく床の高い部屋に接する辺
function buildKamachi() {
  PLAN.rooms.filter(r => r.drop && !r.outdoor).forEach(r => {
    const z = fl(r.lv), d = m(r.drop);
    r.poly.forEach((a, i) => {
      const b = r.poly[(i + 1) % r.poly.length], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, h = a[1] === b[1];
      const out = [[mx + (h ? 0 : 60), my + (h ? 60 : 0)], [mx - (h ? 0 : 60), my - (h ? 60 : 0)]].find(([x, y]) => !inPoly(x, y, r.poly));
      if (!out) return;
      const q = PLAN.rooms.find(o => o !== r && o.lv === r.lv && !o.drop && !o.noFloor && inPoly(out[0], out[1], o.poly));
      if (!q || wallCovers(r.lv, mx, my)) return;
      const len = m(h ? Math.abs(b[0] - a[0]) : Math.abs(b[1] - a[1])), off = (h ? Math.sign(out[1] - my) : Math.sign(out[0] - mx)) * 0.015;
      levels[r.lv].static.add(h ? bx(len, d, 0.03, MAT.oak, m(mx), z - d / 2, m(my) + off) : bx(0.03, d, len, MAT.oak, m(mx) + off, z - d / 2, m(my)));
    });
  });
}

/* ============================ 壁・開口 ============================ */`);
rep(`function buildOpening(grp, L, p, dir, at, t, out, cutTop) {
`, `function buildOpening(grp, L, p, dir, at, t, out, cutTop) {
  if (p.t === 'open') return;
`);

/* ---------- 階段（下りの向き） ---------- */
rep(`        const [x0, y0, x1, y1] = P.rect, d = (y1 - y0) / P.n;
        const kStart = k;
        for (let i = 0; i < P.n; i++) {
          k++;
          tread([[x0, y0 + d * i], [x1, y0 + d * i], [x1, y0 + d * (i + 1)], [x0, y0 + d * (i + 1)]], z0 + rise * k, false);
          o.static.add(bx(m(x1 - x0), rise, 0.015, MAT.white, m((x0 + x1) / 2), z0 + rise * k - rise / 2, m(y0 + d * i)));
        }
        const ya = m(y0), yb = m(y1),`, `        const [x0, y0, x1, y1] = P.rect, d = (y1 - y0) / P.n, rev = P.dir === 'y-', yAt = i => rev ? y1 - d * i : y0 + d * i;
        const kStart = k;
        for (let i = 0; i < P.n; i++) {
          k++;
          tread([[x0, yAt(i)], [x1, yAt(i)], [x1, yAt(i + 1)], [x0, yAt(i + 1)]], z0 + rise * k, false);
          o.static.add(bx(m(x1 - x0), rise, 0.015, MAT.white, m((x0 + x1) / 2), z0 + rise * k - rise / 2, m(yAt(i))));
        }
        const ya = m(yAt(0)), yb = m(yAt(P.n)),`);

/* ---------- 屋根（天窓なし） ---------- */
rep(`  const s = PLAN.skylight, sx = m((s.x[0] + s.x[1]) / 2)`, `  if (PLAN.skylight) {
  const s = PLAN.skylight, sx = m((s.x[0] + s.x[1]) / 2)`);
rep(`  roofG.add(sk);
  // 天窓は屋根に穴を開けない`, `  roofG.add(sk);
  }
  // 天窓は屋根に穴を開けない`);

/* ---------- 設備モデル（新しい種類） ---------- */
rep(`    default: A(bx(w, h, d, MAT.white, 0, h / 2, 0));
  }
  return g;
}
function buildKitchen(f) {`, `    case 'kitchenI': {
      // I型（対面・ペニンシュラ）。正面＝作業側（ローカル +z）。sink / ih は幅方向の中心からの位置 mm
      A(bx(w, h - 0.04, d - 0.05, MAT.white, 0, (h - 0.04) / 2, -0.025), bx(w, 0.04, d, MAT.quartz, 0, h - 0.02, 0));
      for (let x = -w / 2 + 0.45; x < w / 2 - 0.05; x += 0.45) A(bx(0.003, h - 0.2, 0.004, MAT.dark, x, (h - 0.1) / 2, d / 2 - 0.05));
      A(bx(w - 0.02, 0.015, 0.015, MAT.metal, 0, h - 0.12, d / 2 - 0.04));
      const sx = m(f.sink || 0), ix = m(f.ih || 0);
      A(bx(0.75, 0.012, 0.42, MAT.dark, sx, h + 0.001, 0.05), bx(0.03, 0.3, 0.03, MAT.metal, sx, h + 0.15, -0.25));
      A(bx(0.75, 0.008, 0.5, MAT.screen, ix, h + 0.004, 0));
      A(bx(0.75, 0.45, 0.5, MAT.white, ix, 1.95, 0));
      break;
    }
    case 'pantry':
      A(bx(w, h, d, MAT.white, 0, h / 2, 0), bx(0.004, h - 0.06, 0.01, MAT.dark, 0, h / 2, d / 2 + 0.004));
      A(bx(0.02, 0.3, 0.02, MAT.metal, -0.04, h * 0.5, d / 2 + 0.015), bx(0.02, 0.3, 0.02, MAT.metal, 0.04, h * 0.5, d / 2 + 0.015));
      break;
    case 'toko':
      A(bx(w, h, d, MAT.oak, 0, h / 2, 0), bx(w, h + 0.005, 0.05, MAT.dark, 0, (h + 0.005) / 2, d / 2 - 0.025));
      break;
    case 'kamidana': {
      const z = m(f.z || 1800), sw = Math.min(0.6, w * 0.6), sd = Math.min(0.26, d * 0.7);
      A(bx(w, 0.03, d, MAT.oak, 0, z, 0));
      A(bx(0.03, 0.06, d * 0.8, MAT.oak, -w / 2 + 0.06, z - 0.045, 0), bx(0.03, 0.06, d * 0.8, MAT.oak, w / 2 - 0.06, z - 0.045, 0));
      A(bx(sw, 0.34, sd, MAT.oak, 0, z + 0.185, -0.02), bx(sw + 0.08, 0.03, sd + 0.06, MAT.dark, 0, z + 0.37, -0.02));
      break;
    }
    case 'ladder': {
      // 収納はしご：天井の点検口（閉じた状態）
      const zc = m(LEV[f.lv].ch) - 0.012;
      A(bx(w + 0.06, 0.02, d + 0.06, MAT.oak, 0, zc, 0), bx(w - 0.02, 0.012, d - 0.02, MAT.white, 0, zc - 0.012, 0));
      A(bx(0.012, 0.08, 0.012, MAT.metal, 0, zc - 0.06, d / 2 - 0.1));
      break;
    }
    default: A(bx(w, h, d, MAT.white, 0, h / 2, 0));
  }
  return g;
}
function buildKitchen(f) {`);
rep(`    if (['pole', 'washpan', 'hanger', 'closet'].includes(f.kind)) return;`, `    if (['pole', 'washpan', 'hanger', 'closet', 'kamidana', 'ladder'].includes(f.kind)) return;`);

/* ---------- 家具の保存（案ごと） ---------- */
rep(`const KEY = 'kusui-house-3d.furniture.v1';
let furn = [];
try { const s = localStorage.getItem(KEY); if (s) furn = JSON.parse(s); } catch (e) { furn = []; }
if (!Array.isArray(furn) || !furn.length) furn = structuredClone(PLAN.furniture);
const fobj = new Map();
function save() { try { localStorage.setItem(KEY, JSON.stringify(furn)); } catch (e) { } }`, `// 家具の配置は案（と現在／将来）ごとに保存する。既存は従来のキーをそのまま使う
const fkey = () => planKey === 'existing' ? 'kusui-house-3d.furniture.v1' : \`kusui-house-3d.furniture.\${planKey}.\${phase}.v1\`;
let furn = [];
function loadFurn() {
  furn = [];
  try { const s = localStorage.getItem(fkey()); if (s) furn = JSON.parse(s); } catch (e) { furn = []; }
  if (!Array.isArray(furn) || !furn.length) furn = structuredClone(PLAN.furniture);
}
const fobj = new Map();
function save() { try { localStorage.setItem(fkey(), JSON.stringify(furn)); } catch (e) { } }`);

/* ---------- 照明（部屋から配置） ---------- */
rep(`[['1F', 2.7, 2.6], ['1F', 3.0, 6.9], ['1F', 1.36, 9.6], ['1F', 3.0, 9.2], ['2F', 2.7, 2.6], ['2F', 3.6, 6.9], ['2F', 3.6, 11.6], ['2F', 1.36, 7.3]].forEach(([L, x, y]) => {
  const pl = new THREE.PointLight(0xffe2b8, 0, 9, 2); pl.position.set(x, topIn(L) - 0.15, y); levels[L].g.add(pl); lamps.push(pl);
  const disc = cyl(0.06, 0.01, MAT.light, x, topIn(L) - 0.006, y, 16); disc.castShadow = false; disc.visible = false; levels[L].static.add(disc); lampDiscs.push(disc);
});`, `for (let i = 0; i < 10; i++) {
  const pl = new THREE.PointLight(0xffe2b8, 0, 9, 2); pl.userData.on = false; scene.add(pl); lamps.push(pl);
  const disc = cyl(0.06, 0.01, MAT.light, 0, 0, 0, 16); disc.castShadow = false; disc.visible = false; disc.userData.on = false; scene.add(disc); lampDiscs.push(disc);
}
// 照明は部屋の広い順に配る。光源の数を一定にして、案を切り替えてもシェーダを作り直さない
function placeLamps() {
  const spots = [];
  PLAN.rooms.filter(r => (r.lv === '1F' || r.lv === '2F') && !r.outdoor && !r.noCeil && !r.noFloor && polyArea(r.poly) > 3.3e6)
    .sort((a, b) => polyArea(b.poly) - polyArea(a.poly)).forEach(r => {
      const bb = bbox(r.poly), wide = bb[2] - bb[0] < bb[3] - bb[1];
      const two = polyArea(r.poly) > 25e6 ? [0.3, 0.7].map(t => wide ? [(bb[0] + bb[2]) / 2, bb[1] + (bb[3] - bb[1]) * t] : [bb[0] + (bb[2] - bb[0]) * t, (bb[1] + bb[3]) / 2]).filter(([x, y]) => inPoly(x, y, r.poly)) : [];
      (two.length === 2 ? two : [r.p]).forEach(p => spots.push([r.lv, p]));
    });
  lamps.forEach((pl, i) => {
    const s = spots[i], disc = lampDiscs[i];
    pl.userData.on = disc.userData.on = !!s;
    if (!s) { disc.visible = false; return; }
    const [L, [x, y]] = s;
    levels[L].g.add(pl); pl.position.set(m(x), topIn(L) - 0.15, m(y));
    levels[L].g.add(disc); disc.position.set(m(x), topIn(L) - 0.006, m(y));
  });
}`);
rep(`  lamps.forEach(l => l.intensity = night ? 9 * (1 - day / 0.35) : 0);`, `  lamps.forEach(l => l.intensity = night && l.userData.on ? 9 * (1 - day / 0.35) : 0);`);

/* ---------- 状態・モード ---------- */
rep(`const state = { mode: 'ext', cut: true, labels: true, edit: false, walk: false, sel: null, room: null };`,
  `const state = { mode: 'ext', cut: true, labels: true, edit: false, walk: false, sel: null, room: null, kaso: false };`);
rep(`  lampDiscs.forEach(d => d.visible = state.walk);
  site.visible`, `  lampDiscs.forEach(d => d.visible = state.walk && d.userData.on);
  site.visible`);
rep(`  $('#subtitle').textContent = ({ ext: '外観', all: '全体（階を分解）', '1F': '1階 平面', '2F': '2階 平面', R: '小屋裏' })[mode] + ' ・ 図面 R8/11/30 柱芯寸法';`,
  `  $('#subtitle').textContent = ({ ext: '外観', all: '全体（階を分解）', '1F': '1階 平面', '2F': '2階 平面', R: '小屋裏' })[mode] + ' ・ ' +
    (planKey === 'existing' ? '図面 R8/11/30 柱芯寸法' : PLAN.meta.title.split('：')[1] + (hasFuture(planKey) ? (phase === 'future' ? ' ・ 将来' : ' ・ 現在') : ''));
  updateKasoVis();`);
rep(`  sh.kind = kind; sbody.innerHTML = html; sheet.classList.toggle('peek', kind === 'sun' || kind === 'edit');`,
  `  sh.kind = kind; sbody.innerHTML = html; sheet.classList.toggle('peek', kind === 'sun' || kind === 'edit' || kind === 'kaso');`);

/* ---------- 内見 ---------- */
rep(`  if (L === '1F' && W.x > 0 && W.x < 0.91 && W.z > 4.55 && W.z < 8.19) return '階段';`,
  `  if (PLAN.rooms.some(q => q.role === 'stair' && inPoly(W.x * 1000, W.z * 1000, q.poly))) return '階段';`);
rep(`  roofG.visible = true; site.visible = true; lampDiscs.forEach(d => d.visible = true);
  refreshWalls(); updateLabels(); clearRoomSel();`, `  roofG.visible = true; site.visible = true; lampDiscs.forEach(d => d.visible = d.userData.on);
  refreshWalls(); updateLabels(); clearRoomSel(); updateKasoVis();`);
rep(`  const rs = PLAN.rooms.filter(r => !r.noLabel && !['cl1', 'cl2', 'cl3', 'cl4', 'mono'].includes(r.id));`,
  `  const rs = PLAN.rooms.filter(r => !r.noLabel && !r.noFloor && !(r.role === 'store' && polyArea(r.poly) < 2e6 && !/パントリー|WIC|SIC|納戸|クローゼット/.test(r.name)));`);
rep(`  const id = { '1F': 'hall1', '2F': 'hall2', R: 'attic' }[b.dataset.l]; const r = PLAN.rooms.find(q => q.id === id);`,
  `  const L = b.dataset.l, cand = PLAN.rooms.filter(q => q.lv === L && !q.noFloor && q.role === (L === 'R' ? 'attic' : 'hall')).sort((a, c) => polyArea(c.poly) - polyArea(a.poly));
  const r = cand[0] || PLAN.rooms.find(q => q.lv === L && !q.noFloor && !q.outdoor);`);

/* ---------- ミニマップ（家相） ---------- */
rep(`  if (state.walk) {
    const px = W.x * 1000, py = W.z * 1000, a = -W.yaw - Math.PI / 2;`, `  if (state.kaso && !state.walk && (L === '1F' || L === '2F')) {
    const d = getKaso().lv[L];
    c.fillStyle = 'rgba(212,52,44,.16)';
    d.fans.forEach(f => { if (f.poly.length < 3) return; c.beginPath(); f.poly.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); c.fill(); });
    c.strokeStyle = dark ? '#ff6b61' : '#b02020'; c.lineWidth = 1.2 / S;
    d.lines.forEach(l => { c.setLineDash(l.kind === 'shigu' ? [5 / S, 4 / S] : []); c.beginPath(); c.moveTo(l.seg[0][0], l.seg[0][1]); c.lineTo(l.seg[1][0], l.seg[1][1]); c.stroke(); });
    c.setLineDash([]); c.lineWidth = 2 / S;
    d.items.forEach(it => { c.strokeStyle = it.ng ? '#ff3b30' : '#1f8a4c'; c.beginPath(); it.shape.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); c.stroke(); });
    c.fillStyle = dark ? '#ff6b61' : '#b02020'; c.beginPath(); c.arc(d.c[0], d.c[1], 4 / S, 0, Math.PI * 2); c.fill();
  }
  if (state.walk) {
    const px = W.x * 1000, py = W.z * 1000, a = -W.yaw - Math.PI / 2;`);

/* ---------- 方位切替を共通化 ---------- */
rep(`$('#compass').onclick = () => { sunState.orient = sunState.orient === 'A' ? 'B' : 'A'; updateSun(); toast(sunState.orient === 'A' ? '方位A：手書き図（図面の上＝西）' : '方位B：配置図の方位記号（上＝北北西）'); if (sh.kind === 'sun') renderSunSheet(); };`,
  `$('#compass').onclick = () => { setOrient(sunState.orient === 'A' ? 'B' : 'A'); toast(sunState.orient === 'A' ? '方位A：手書き図（図面の上＝西）' : '方位B：配置図の方位記号（上＝北北西）'); if (sh.kind === 'sun') renderSunSheet(); };`);
rep(`  sbody.querySelectorAll('#s-o button').forEach(b => b.onclick = () => { sunState.orient = b.dataset.o; sync(); });`,
  `  sbody.querySelectorAll('#s-o button').forEach(b => b.onclick = () => { setOrient(b.dataset.o); sync(); });`);

/* ---------- 構築 ---------- */
rep(`buildRooms();
buildStairs();
buildFixtures();
buildRoof();
buildSite();
rebuildFurniture();
sizeMini();
setMode('ext', false);`, fs.readFileSync(path.join(__dirname, 'viewer_plans.js'), 'utf8') + `
buildSite();
siteWalk = walkables.slice();
sizeMini();
loadPlan(planKey, phasePref);
setMode('ext', false);`);

fs.writeFileSync(OUT, html);
console.log(`replacements: ${n}, bytes: ${html.length}`);
