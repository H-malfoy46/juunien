// でたらめな手（合法手だけ）で何千回も回し、例外が出ないか・必ず終わるか・決まりが崩れないかを確かめる
// 使い方: node fuzz.js [回数]
const G = require('./engine.js');
const N = parseInt(process.argv[2] || '3000', 10);
let bad = 0, unfinished = 0, rejected = 0, tried = 0, broken = 0, cpuGames = 0;
const fail = (msg) => { broken++; if (broken < 10) console.log('決まりが崩れた: ' + msg); };

function check(s) {
  // 札の総数（72枚）が保たれ、同じ札が2か所にない
  const ids = [];
  s.hands.forEach((h) => h.forEach((c) => ids.push(c.id)));
  s.deck.forEach((c) => ids.push(c.id));
  s.discard.forEach((c) => ids.push(c.id));
  s.prize.forEach((c) => ids.push(c.id));
  s.score.forEach((h) => h.forEach((c) => ids.push(c.id)));
  s.played.forEach((x) => ids.push(x.c.id));
  if (ids.length !== s.cards.length || new Set(ids).size !== s.cards.length) fail('札の枚数 ' + ids.length + ' / 重なりなし ' + new Set(ids).size);
  for (let p = 0; p < 4; p++) { const t = G.total(s, p); if (t < 0 || !Number.isFinite(t)) fail('得点がおかしい ' + t); }
  if (s.cards.length !== 72) fail('札の総数が72でない ' + s.cards.length);
  if (s.phase === 'play' && s.played.length === 0) for (let p = 0; p < 4; p++) if (s.hands[p].length < 3 && (s.deck.length || s.discard.length)) fail('手札が3枚を下回った ' + s.hands[p].length);
}

for (let g = 0; g < N; g++) {
  const s = G.create({ seed: 777 + g });
  let t = 0;
  try {
    while (!G.over(s) && t < 2000) {
      const p = G.current(s);
      const acts = G.legal(s, p);
      if (!acts.length) { fail('手番の人に合法手がない'); break; }
      const a = g % 10 === 0 ? G.cpu(s, p, { samples: 4 }) : acts[Math.floor(Math.random() * acts.length)];
      G.apply(s, a);
      t++;
      check(s);
    }
    if (g % 10 === 0) cpuGames++;
    if (!G.over(s)) unfinished++;
    else {
      if (s.history.length !== G.ROUNDS) fail('局数が12でない ' + s.history.length);
      const oyaCnt = [0, 0, 0, 0];
      s.history.forEach((h, k) => {
        oyaCnt[h.oya]++;
        // 相殺: 同じ動物が2枚以上の札だけ
        const cnt = {};
        h.eff.forEach((a) => { cnt[a] = (cnt[a] || 0) + 1; });
        h.eff.forEach((a, i) => { if (h.cancel[i] !== (cnt[a] >= 2)) fail('相殺の判定'); });
        // 勝者: 卯の勝ち以外は、力が単独で一番大きい
        if (h.win >= 0 && !h.usagi) {
          const wi = h.played.findIndex((x) => x.p === h.win);
          h.pw.forEach((v, i) => { if (i !== wi && v != null && v >= h.pw[wi]) fail('勝者の力が一番でない'); });
        }
        if (h.win < 0 && !h.tie && h.pw.some((v) => v != null)) fail('残った札があるのに勝者なし');
        // 2倍の場: 最終局だけ
        if (h.double !== (h.round === G.ROUNDS - 1)) fail('2倍の場の判定');
        if (h.umaOn0 && (h.copy || (h.tori && h.tori.redraw))) fail('午がいるのに申・酉の能力が働いた');
        if (h.copy && h.copy.a === 8) fail('申が申をコピーした');
      });
      if (oyaCnt.some((c) => c !== 3)) fail('親の回数が3回ずつでない ' + oyaCnt);
    }
  } catch (e) { bad++; console.log('例外', g, e.stack); }
}

// 異常系: 手札にない札・形のおかしい手・手番でない人の手
const s = G.create({ seed: 1 });
const p = G.current(s);
for (const a of [{ type: 'play', i: 99 }, { type: 'play', i: -1 }, { type: 'play', i: 1.5 }, { type: 'play', i: '0' }, { type: 'x', i: 0 }, null, undefined, 5,
  { type: 'tori', redraw: true }, { type: 'saru', a: 3 }, { type: 'target', q: 1 }]) {
  tried++;
  try { G.apply(s, a); } catch (e) { rejected++; }
}
// 酉の判断待ちに、関係ない手・ほかの人の札を出す
let found = false;
for (let seed = 5; seed < 100 && !found; seed++) {
 const s2 = G.create({ seed });
 for (let k = 0; k < 400 && !G.over(s2) && !found; k++) {
  if (s2.phase === 'tori' || s2.phase === 'saru' || s2.phase === 'target') {
    found = true;
    for (const a of [{ type: 'play', i: 0 }, { type: 'tori', redraw: 'yes' }, { type: 'saru', a: 8 }, { type: 'saru', a: 99 }, { type: 'target', q: s2.pend.p }, { type: 'target', q: 9 }]) {
      tried++;
      try { G.apply(s2, a); } catch (e) { rejected++; }
    }
  } else { const L = G.legal(s2, G.current(s2)); G.apply(s2, L[(k * 7) % L.length]); }
 }
}
console.log('例外: ' + bad + '  未完了: ' + unfinished + '  決まりの崩れ: ' + broken + '  不正な手の拒否: ' + rejected + '/' + tried + '  （' + N + '戦・うちCPU入り ' + cpuGames + '）');
