// D案用：階段・水回りを置ける位置の探索（方位A・Bとも線・扇形・中心を避ける）
const H = require('./analysis.js');
const P = require('./plans.json').C;
const chk = (L, r, cls) => { const it = { lv: L, kind: cls === 'stair' ? 'stair' : cls === 'wet' ? 'toilet' : 'bathroom', rect: r };
  return ['A', 'B'].every(k => !H.judgeOne(P, it, k).ng); };
const out = [];
for (const [w, l] of [[910, 3150], [3150, 910], [910, 3640], [3640, 910]]) for (let x = 0; x + w <= 5460; x += 455) for (let y = 0; y + l <= 12285; y += 455) {
  const r = [x, y, x + w, y + l];
  const in2 = r[1] >= 910 && !(r[0] < 2277 && r[3] > 10010);
  if (in2 && chk('1F', r, 'stair') && chk('2F', r, 'stair')) out.push(r.join(','));
}
console.log('stair both floors:', out);
// 1F/2F の 455 格子セルごとの可否（W=水回り設備可, R=水回り部屋可, .=不可）
for (const L of ['1F', '2F']) { console.log(L); for (let y = 0; y < 13195; y += 455) { let s = String(y).padStart(5) + ' '; for (let x = 0; x < 5460; x += 455) { const r = [x, y, x + 455, y + 455]; s += chk(L, r, 'wet') ? 'W' : chk(L, r, 'room') ? 'r' : '.'; } console.log(s); } }
