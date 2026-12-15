/* ============================ 家相オーバーレイ ============================ */
const kasoG = {};
['1F', '2F'].forEach(L => { kasoG[L] = new THREE.Group(); kasoG[L].visible = false; levels[L].g.add(kasoG[L]); });
const KMAT = {
  fan: new THREE.MeshBasicMaterial({ color: 0xd4342c, transparent: true, opacity: 0.16, depthWrite: false }),
  line: new THREE.MeshBasicMaterial({ color: 0xb02020, transparent: true, opacity: 0.9, depthTest: false, depthWrite: false }),
  ng: new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false }),
  ngFill: new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.2, depthTest: false, depthWrite: false }),
  ok: new THREE.MeshBasicMaterial({ color: 0x1f8a4c, transparent: true, opacity: 0.9, depthTest: false, depthWrite: false })
};
let kasoData = null;
// 凸多角形 clip で多角形 subject を切り取る（Sutherland–Hodgman）
function clipConvex(subject, clip) {
  const area = clip.reduce((s, p, i) => { const q = clip[(i + 1) % clip.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0), sg = Math.sign(area);
  let out = subject;
  for (let i = 0; i < clip.length && out.length; i++) {
    const A = clip[i], B = clip[(i + 1) % clip.length], inp = out;
    const side = p => sg * ((B[0] - A[0]) * (p[1] - A[1]) - (B[1] - A[1]) * (p[0] - A[0])) >= 0;
    const X = (p, q) => {
      const a1 = B[1] - A[1], b1 = A[0] - B[0], c1 = a1 * A[0] + b1 * A[1];
      const a2 = q[1] - p[1], b2 = p[0] - q[0], c2 = a2 * p[0] + b2 * p[1], det = a1 * b2 - a2 * b1;
      return [(b2 * c1 - b1 * c2) / det, (a1 * c2 - a2 * c1) / det];
    };
    out = [];
    for (let k = 0; k < inp.length; k++) {
      const P = inp[k], Q = inp[(k + 1) % inp.length], pin = side(P), qin = side(Q);
      if (pin) { out.push(P); if (!qin) out.push(X(P, Q)); } else if (qin) out.push(X(P, Q));
    }
  }
  return out;
}
// 中心を通る直線を外接矩形で切る
function clipLine(c, v, bb) {
  let t0 = -Infinity, t1 = Infinity;
  [[0, bb[0], bb[2]], [1, bb[1], bb[3]]].forEach(([k, lo, hi]) => {
    if (Math.abs(v[k]) < 1e-9) return;
    let a = (lo - c[k]) / v[k], b = (hi - c[k]) / v[k];
    if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, b);
  });
  return [[c[0] + v[0] * t0, c[1] + v[1] * t0], [c[0] + v[0] * t1, c[1] + v[1] * t1]];
}
// 判定は viewer と検証スクリプトで同じ analysis.js（HouseAnalysis）を使う
function getKaso() {
  const key = `${planKey}.${phase}.${sunState.orient}`;
  if (kasoData && kasoData.key === key) return kasoData;
  const o = sunState.orient, J = HA.judgeAll(PLAN), lv = {};
  ['1F', '2F'].forEach(L => {
    const out = PLAN.outline[L], c = HA.center(PLAN, L), R = 30000;
    const fans = HA.SECTORS.map(s => {
      const pts = [c];
      for (let a = s.from; a <= s.to + 1e-6; a += 7.5) { const v = HA.dirVec(o, a); pts.push([c[0] + v[0] * R, c[1] + v[1] * R]); }
      return { name: s.name, poly: clipConvex(out, pts), mid: HA.dirVec(o, (s.from + s.to) / 2) };
    });
    const bb = bbox(out);
    const lines = HA.LINES.map(l => ({ ...l, seg: clipLine(c, HA.dirVec(o, l.deg), bb) }));
    const items = J.filter(j => j.it.lv === L).map(j => ({ name: j.it.name, shape: j.it.poly || HA.rectPoly(j.it.rect), ng: j[o].ng, status: j.status, cls: j.kind.cls }));
    lv[L] = { c, fans, lines, items };
  });
  return (kasoData = { key, J, lv });
}
// 床に貼る細い帯（WebGL の線は太さを変えられないため板で描く）
function ribbon(grp, a, b, z, wd, mat, dash) {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
  if (len < 1) return;
  const ang = Math.atan2(dy, dx);
  const put = (s0, s1) => {
    const g = new THREE.PlaneGeometry(m(s1 - s0), wd); g.rotateX(-Math.PI / 2);
    const ms = new THREE.Mesh(g, mat), mid = (s0 + s1) / 2;
    ms.position.set(m(a[0] + dx / len * mid), z, m(a[1] + dy / len * mid)); ms.rotation.y = -ang; ms.renderOrder = 7;
    grp.add(ms);
  };
  if (!dash) put(0, len); else for (let s = 0; s < len; s += 350) put(s, Math.min(len, s + 200));
}
function clearKaso() {
  ['1F', '2F'].forEach(L => {
    const g = kasoG[L];
    g.children.slice().forEach(o => { if (o.isCSS2DObject) o.removeFromParent(); });
    disposeTree(g); g.clear();
  });
}
function buildKaso() {
  clearKaso();
  if (state.kaso) {
    const K = getKaso();
    ['1F', '2F'].forEach(L => {
      const g = kasoG[L], d = K.lv[L], z = fl(L) + 0.02;
      const lab = (txt, p, cls) => {
        const el = document.createElement('div'); el.className = 'kaso-lab' + (cls ? ' ' + cls : ''); el.textContent = txt;
        const o = new CSS2DObject(el); o.position.set(m(p[0]), z + 0.05, m(p[1])); g.add(o);
      };
      d.fans.forEach(f => { if (f.poly.length < 3) return; const ms = floorMesh(f.poly, z - 0.008, KMAT.fan); ms.receiveShadow = false; ms.renderOrder = 6; g.add(ms); });
      d.lines.forEach(l => ribbon(g, l.seg[0], l.seg[1], z, 0.03, KMAT.line, l.kind === 'shigu'));
      d.items.forEach(it => {
        const sh = it.shape;
        for (let i = 0; i < sh.length; i++) ribbon(g, sh[i], sh[(i + 1) % sh.length], z + 0.002, 0.045, it.ng ? KMAT.ng : KMAT.ok, false);
        if (it.ng && it.cls !== 'wetroom') { const ms = floorMesh(sh, z + 0.001, KMAT.ngFill); ms.receiveShadow = false; ms.renderOrder = 7; g.add(ms); }
      });
      d.items.filter(it => it.ng).forEach(it => { const cc = HA.centroid(it.shape); lab(`× ${it.name}`, cc); });
      const dot = cyl(0.11, 0.01, KMAT.line, m(d.c[0]), z + 0.004, m(d.c[1]), 24); dot.castShadow = false; dot.renderOrder = 8; g.add(dot);
      lab(`${L} 中心`, d.c, 'c');
      d.fans.forEach(f => lab(f.name, [d.c[0] + f.mid[0] * 3000, d.c[1] + f.mid[1] * 3000]));
      const nv = HA.dirVec(sunState.orient, 0);
      lab(`北（方位${sunState.orient}）`, [d.c[0] + nv[0] * 2200, d.c[1] + nv[1] * 2200], 'c');
    });
  }
  updateKasoVis();
}
function updateKasoVis() {
  const on = state.kaso && !state.walk && state.mode !== 'ext';
  ['1F', '2F'].forEach(L => {
    const g = kasoG[L], show = on && levels[L].g.visible;
    g.visible = show;
    g.children.forEach(o => { if (o.isCSS2DObject) { o.visible = show; o.element.style.display = show ? '' : 'none'; } });
  });
}
function setOrient(o) {
  sunState.orient = o; updateSun();
  if (state.kaso) { buildKaso(); drawMini(); }
  if (sh.kind === 'kaso') renderKasoSheet();
}

/* ============================ 案の切替 ============================ */
let siteWalk = [];
function loadPlan(key, ph) {
  if (drag) endDrag();
  if (state.edit) setEdit(false);
  if (sh.kind === 'room') closeSheet();
  state.sel = null; updateSelVis(); clearRoomSel();
  planKey = key; phasePref = ph; phase = hasFuture(key) ? ph : 'now';
  PLAN = viewPlan(key, phase);
  LV.forEach(L => {
    const o = levels[L];
    [o.static, o.walls, o.fixed].forEach(g => { disposeTree(g); g.clear(); });
    o.furn.clear(); o.labels.forEach(l => l.removeFromParent()); o.labels = []; o.floors = [];
  });
  disposeTree(roofG); roofG.clear();
  walkables.length = 0; walkables.push(...siteWalk);
  colliders = []; LV.forEach(L => { wallRects[L] = []; fixedRects[L] = []; });
  fobj.clear();
  buildRooms(); buildStairs(); buildFixtures(); buildRoof(); placeLamps();
  loadFurn(); rebuildFurniture();
  lastWallKey = '';
  kasoData = null; buildKaso();
  try { localStorage.setItem(VIEW_KEY, JSON.stringify({ plan: planKey, phase: phasePref })); } catch (e) { }
  syncPlanUI();
  setMode(state.mode, false);
  updateSun();
}
function syncPlanUI() {
  document.querySelectorAll('#pseg button').forEach(b => { const on = b.dataset.p === planKey; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
  $('#phseg').hidden = !hasFuture(planKey);
  document.querySelectorAll('#phseg button').forEach(b => { b.classList.toggle('on', b.dataset.ph === phase); b.setAttribute('aria-pressed', b.dataset.ph === phase ? 'true' : 'false'); });
  $('#ttl').textContent = `楠井様邸 ・ ${planTitle(planKey)}`;
  $('#t-kaso').classList.toggle('on', state.kaso); $('#t-kaso').setAttribute('aria-pressed', state.kaso ? 'true' : 'false');
}

/* ============================ 家相の判定表 ============================ */
const STL = HA.STATUS_LABEL;
function kasoDetail(o) {
  const parts = [];
  if (o.sectors && o.sectors.length) parts.push(o.sectors.join('・'));
  if (o.crossed && o.crossed.length) parts.push('線上：' + o.crossed.map(s => s.replace(/（.*?）/, '')).join('・'));
  if (o.clear != null) parts.push(`最寄りの線まで ${o.clear.toLocaleString()} mm`);
  if (o.center != null) parts.push(`中心から ${o.center.toLocaleString()} mm`);
  if (o.face) parts.push(`正面 ${o.face}`);
  if (o.pos) parts.push(`位置 ${o.pos}`);
  (o.notes || []).forEach(t => parts.push(t));
  return parts.join(' ／ ');
}
function renderKasoSheet() {
  const K = getKaso(), o = sunState.orient;
  const rows = K.J.map(j => `<tr><td><span class="chip ${j.status}">${STL[j.status]}</span></td><td>${esc(j.it.name)}${j.kind.label !== j.it.name ? `<br><small>${esc(j.kind.label)}</small>` : ''}</td>
    <td><b>A ${j.A.ng ? '×' : '○'}</b> <small>${esc(kasoDetail(j.A))}</small><br><b>B ${j.B.ng ? '×' : '○'}</b> <small>${esc(kasoDetail(j.B))}</small></td></tr>`).join('');
  const cross = HA.crossFloor(PLAN).map(c => `<li>${esc(c.name)}：${c.ok === true ? '適合' : c.ok === false ? '抵触' : ''} ${esc(c.note)}</li>`).join('');
  const cnt = s => K.J.filter(j => j.status === s).length;
  openSheet('kaso', `<h2>家相の判定</h2><p class="lead">${esc(planTitle(planKey))} ・ 適合 ${cnt('ok')} ／ 抵触 ${cnt('ng')} ／ 保留 ${cnt('hold')}</p>
    <div class="segs" id="k-o"><button data-o="A">方位A 手書き図</button><button data-o="B">方位B 配置図</button></div>
    <p class="note">図は方位${o}で表示中。赤い扇形が鬼門・裏鬼門（中心から各60°）、実線が正中線、破線が四隅線。枠が赤い設備・部屋は、表示中の方位で抵触します。中心は各階の外周の面積重心です。</p>
    <table class="tbl"><thead><tr><th>判定</th><th>対象</th><th>方位A ／ 方位B</th></tr></thead><tbody>${rows}</tbody></table>
    <h3>上下階・距離</h3><ul class="list">${cross}</ul>
    <p class="note">「保留」は方位AとBで結果が分かれるもの。真北と「中央」の範囲がまだ決まっていないため、線からの離隔は数値だけを示し、合否は付けていません。どの案も家相に完全に適合するとは判定していません。</p>
    <div class="row" style="margin-top:8px"><button class="btn" id="k-guide">案の説明へ</button><button class="btn" id="k-close">閉じる</button></div>`);
  sbody.querySelectorAll('#k-o button').forEach(b => { b.classList.toggle('on', b.dataset.o === o); b.setAttribute('aria-pressed', b.dataset.o === o ? 'true' : 'false'); b.onclick = () => setOrient(b.dataset.o); });
  $('#k-guide').onclick = () => renderGuide();
  $('#k-close').onclick = closeSheet;
}

/* ============================ 案の説明（ガイドライン） ============================ */
const metricsCache = {};
const STORE_NAME = { food: '食品', clothes: '衣類', daily: '日用品', entry: '玄関', attic: '小屋裏' };
function metricsFor(key, ph, useFurn) {
  const ck = `${key}.${ph}`;
  if (!useFurn && metricsCache[ck]) return metricsCache[ck];
  const P = viewPlan(key, ph), fu = useFurn ? furn : P.furniture;
  const areas = HA.roomAreas(P), ldk = P.rooms.find(r => r.role === 'ldk');
  const res = {
    P, areas, ldk: ldk ? areas.find(a => a.id === ldk.id) : null, living: P.meta.living || null,
    maxRect: ldk ? HA.maxRect(P, ldk.id) : null, stairs: HA.stairInfo(P), light: HA.lighting(P),
    store: HA.storage(P), routes: HA.routes(P, fu, ph), kaso: HA.judgeAll(P)
  };
  if (!useFurn) metricsCache[ck] = res;
  return res;
}
const f1 = v => v == null || !isFinite(v) ? '—' : v.toFixed(1);
const f2 = v => v == null || !isFinite(v) ? '—' : v.toFixed(2);
const mm = v => v == null || !isFinite(v) ? '—' : Math.round(v).toLocaleString();
const routeLen = (M, label) => { const r = M.routes.find(x => x.label === label); return r && r.len != null ? r.len / 1000 : null; };
function compareRows() {
  const Ms = PKEYS.map(k => metricsFor(k, 'now', false));
  const row = (label, fn, note) => `<tr><td>${label}${note ? `<br><small>${note}</small>` : ''}</td>${Ms.map((M, i) => `<td class="n${PKEYS[i] === planKey ? ' cur' : ''}">${fn(M)}</td>`).join('')}</tr>`;
  const lw = M => M.living ? `${f2((M.living[2] - M.living[0]) / 1000)}×${f2((M.living[3] - M.living[1]) / 1000)}` : '—';
  const st = M => Object.entries(M.store).filter(([k]) => k !== 'attic').reduce((s, [, v]) => s + v.area, 0);
  const wetNg = (M, o) => M.kaso.filter(j => j.kind.cls === 'wet' && j[o].ng).length;
  const sum = (M, ls) => { const v = ls.map(l => routeLen(M, l)); return v.some(x => x == null) ? null : v.reduce((a, b) => a + b, 0); };
  return `<table class="tbl"><thead><tr><th></th>${PKEYS.map(k => `<th class="n${k === planKey ? ' cur' : ''}">${k === 'existing' ? '既存' : k}</th>`).join('')}</tr></thead><tbody>
    ${row('LDK（壁芯）', M => M.ldk ? `${f1(M.ldk.jo)}帖` : '—')}
    ${row('リビング 幅×奥行', M => lw(M), 'm')}
    ${row('LDK内の最大の連続矩形', M => M.maxRect ? `${f2(M.maxRect.w / 1000)}×${f2(M.maxRect.d / 1000)}` : '—', 'm（固定設備を除く）')}
    ${row('収納（床面積）', M => `${f1(st(M))}㎡`, '小屋裏を除く設備の投影')}
    ${row('玄関→冷蔵庫', M => `${f1(routeLen(M, '玄関 → 冷蔵庫'))}m`)}
    ${row('キッチン→洗濯機', M => `${f1(routeLen(M, 'キッチン → 洗濯機'))}m`)}
    ${row('洗う→干す→しまう', M => `${f1(sum(M, ['洗濯機 → 物干し', '物干し → 衣類収納']))}m`)}
    ${row('家相 抵触／保留', M => `${M.kaso.filter(j => j.status === 'ng').length}／${M.kaso.filter(j => j.status === 'hold').length}`)}
    ${row('水回り設備の抵触', M => `A ${wetNg(M, 'A')}・B ${wetNg(M, 'B')}`, '便器・排水口・シンク・IH 等')}
  </tbody></table>`;
}
function guideBody(M) {
  const P = M.P, meta = P.meta;
  const ul = a => `<ul class="list">${(a || []).map(t => `<li>${esc(t)}</li>`).join('')}</ul>`;
  const areaRows = M.areas.filter(a => a.role !== 'outdoor').map(a => `<tr><td>${esc(a.name)} <small>${a.lv === 'R' ? '小屋裏' : a.lv}</small></td><td class="n">${f2(a.gross)}㎡ ／ ${f1(a.jo)}帖</td><td class="n">${f2(a.inner)}㎡</td></tr>`).join('');
  const lv = M.living, lw = lv ? [(lv[2] - lv[0]), (lv[3] - lv[1])] : null;
  const store = Object.entries(M.store).map(([k, v]) => `<tr><td>${STORE_NAME[k] || esc(k)}</td><td class="n">${f2(v.area)}㎡</td><td class="n">${v.shelf ? f1(v.shelf) + 'm' : '—'}</td><td class="n">${v.pipe ? f1(v.pipe) + 'm' : '—'}</td></tr>`).join('');
  const routes = M.routes.map(r => `<tr><td>${esc(r.label)} <small>${r.L}</small></td><td class="n">${r.len != null ? f1(r.len / 1000) + 'm' : esc(r.note || '—')}</td><td class="n">${r.minW != null ? mm(r.minW) + 'mm' : '—'}</td></tr>`).join('');
  const stairs = M.stairs.map(s => `<tr><td>${s.lv}→${s.lv === '1F' ? '2F' : '小屋裏'}</td><td class="n">${s.risers}段</td><td class="n">${f1(s.rise)}</td><td class="n">${s.tread ? Math.round(s.tread) : '—'}</td><td class="n">${s.formula ? Math.round(s.formula) : '—'}</td><td class="n">${mm(s.inner)}</td></tr>`).join('');
  const light = M.light.map(l => `<tr><td>${esc(l.name)} <small>${l.lv}</small></td><td class="n">${f2(l.need)}㎡</td><td class="n">${f2(l.have)}㎡${l.sky ? '<br><small>天窓含む</small>' : ''}</td><td class="n">${f1(l.ratio)}倍</td></tr>`).join('');
  const attic = HA.storage(P).attic, ladder = P.fixtures.some(f => f.kind === 'ladder');
  return `<h3>狙い</h3><p class="note" style="font-size:13.5px;color:var(--ink)">${esc(meta.aim || '')}</p>
    <h3>5案の比較</h3><p class="note">家具は図面の初期配置、子ども部屋は「現在」の状態で計算しています。</p><div id="cmp">${compareRows()}</div>
    <h3>既存からの主な変更</h3>${ul(meta.changes)}
    <h3>部屋の面積</h3><table class="tbl"><thead><tr><th>部屋</th><th class="n">壁芯</th><th class="n">内法（概算）</th></tr></thead><tbody>${areaRows}</tbody></table>
    <p class="note">内法は、壁の厚み（外壁150・内壁130mm）の半分を各辺から差し引いた概算です。</p>
    <h3>LDK・リビング</h3><dl class="kv"><dt>LDK</dt><dd>${M.ldk ? `${f2(M.ldk.gross)}㎡（${f1(M.ldk.jo)}帖）／ 内法 ${f2(M.ldk.inner)}㎡` : '—'}</dd>
      <dt>リビング 幅×奥行</dt><dd>${lw ? `${mm(lw[0])} × ${mm(lw[1])} mm（縦横比 ${f2(Math.max(...lw) / Math.min(...lw))}）` : '—'}</dd>
      <dt>LDK内の最大の連続矩形</dt><dd>${M.maxRect ? `${mm(M.maxRect.w)} × ${mm(M.maxRect.d)} mm` : '—'}</dd></dl>
    <h3>収納の有効面積</h3><table class="tbl"><thead><tr><th>分類</th><th class="n">床面積</th><th class="n">棚の長さ</th><th class="n">パイプ</th></tr></thead><tbody>${store}</tbody></table>
    <p class="note">床面積は収納設備の投影面積（小屋裏は床面積）。小屋裏 ${attic ? f1(attic.area / JO) + '帖' : '—'}、上がり方は${ladder ? '収納はしご（2Fホール天井）' : '固定階段'}。</p>
    <h3>家事動線（実歩行距離）</h3><table class="tbl"><thead><tr><th>区間</th><th class="n">距離</th><th class="n">最小通路幅</th></tr></thead><tbody>${routes}</tbody></table>
    <p class="note">50mm格子で壁・設備・家具を避けた最短経路（身体の幅として障害物を150mm太らせて探索）。最小通路幅は、両端から600mm以内を除いた区間で最も広く通れる経路のいちばん狭い所です。家具は今の配置で計算しています。</p>
    <h3>階段</h3><table class="tbl"><thead><tr><th></th><th class="n">段数</th><th class="n">蹴上</th><th class="n">踏面</th><th class="n">2R+T</th><th class="n">有効幅</th></tr></thead><tbody>${stairs}</tbody></table>
    <h3>採光（居室）</h3><table class="tbl"><thead><tr><th>居室</th><th class="n">必要（床/7）</th><th class="n">計画窓</th><th class="n">比</th></tr></thead><tbody>${light}</tbody></table>
    <p class="note">窓面積は幅×高さの単純合計で、隣地との距離による補正（採光補正係数）は入れていません。法規上の適否は「要確認」です。</p>
    <h3>家相</h3><p class="note">判定表と床への重ね表示は「家相」ボタンで開きます。</p><div class="row"><button class="btn" id="g-kaso">家相の判定表を開く</button></div>
    <h3>トレードオフ</h3>${ul(meta.tradeoffs)}
    <h3>設計士に確認すること</h3>${ul(meta.ask)}
    <p class="note">${planKey === 'existing' ? '既存図面を柱芯寸法から再現したものです。' : 'AIによる計画段階の案です。構造（耐震等級3・梁スパン）、法規（採光・小屋裏の扱い）、設備（配管勾配・換気）は設計士の確認が必要で、ここでは適合を断定していません。'}方位（真北）と家相の「中央」の範囲は未確定です。実機での見え方は未確認です。</p>`;
}
function renderGuide() {
  const title = PLAN.meta.title || planTitle(planKey);
  openSheet('guide', `<h2>${esc(title)}</h2><p class="lead">${hasFuture(planKey) ? (phase === 'future' ? '子ども部屋：将来（間仕切り後）' : '子ども部屋：現在（一体で使用）') + ' ・ ' : ''}数値は図面データからの計算値です</p><div id="gbody"><p class="note">計算しています…</p></div>
    <div class="row" style="margin-top:10px"><button class="btn" id="g-close">閉じる</button></div>`);
  $('#g-close').onclick = closeSheet;
  const myKey = planKey + phase;
  setTimeout(() => {
    if (sh.kind !== 'guide' || planKey + phase !== myKey) return;
    const M = metricsFor(planKey, phase, true);
    $('#gbody').innerHTML = guideBody(M);
    $('#g-kaso').onclick = () => { if (!state.kaso) toggleKaso(); else renderKasoSheet(); };
  }, 30);
}
function toggleKaso() {
  state.kaso = !state.kaso;
  if (state.kaso && !['1F', '2F', 'all'].includes(state.mode)) setMode('1F');
  buildKaso(); drawMini(); syncPlanUI();
  if (state.kaso) renderKasoSheet(); else if (sh.kind === 'kaso') closeSheet();
}

/* ============================ 案の切替 UI ============================ */
document.querySelectorAll('#pseg button').forEach(b => b.onclick = () => {
  const k = b.dataset.p;
  if (k === planKey) return;
  const kind = sh.kind;
  loadPlan(k, phasePref);
  toast(PLANS[k].meta.title);
  if (kind === 'guide') renderGuide(); else if (kind === 'kaso') renderKasoSheet();
});
document.querySelectorAll('#phseg button').forEach(b => b.onclick = () => {
  if (b.dataset.ph === phase) return;
  const kind = sh.kind;
  loadPlan(planKey, b.dataset.ph);
  toast(phase === 'future' ? '将来：子ども部屋を間仕切った状態' : '現在：子ども部屋を一体で使う状態');
  if (kind === 'guide') renderGuide(); else if (kind === 'kaso') renderKasoSheet();
});
$('#guidebtn').onclick = () => { if (sh.kind === 'guide') closeSheet(); else renderGuide(); };
$('#t-kaso').onclick = toggleKaso;
