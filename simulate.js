// 案1 第3版 自動対戦: node simulate.js [対戦数]
// CPU 同士で対戦し、終わるか・席ごとの勝率・持ち越し・動物ごとの出された回数と勝った回数などを数字で見る
const G = require('./engine.js');
const BR = require('./common.js').BR;
const N = parseInt(process.argv[2] || '1000', 10);
const pct = (a, b) => (b ? (a / b * 100).toFixed(1) : '-') + '%';

const seatWin = [0, 0, 0, 0];
let finished = 0, draws = 0, maxActs = 0, rounds = 0, carry = 0, tie = 0, allX = 0, dbl = 0, resh = 0, reshGames = 0;
let ptsSum = 0, winPtsSum = 0, gapSum = 0, oyaTake = 0, oyaWins = 0, umaKill = 0, emptyHand = 0;
const perA = Array.from({ length: 12 }, () => ({ played: 0, won: 0, cancel: 0, ptsWon: 0 }));
const ev = { snake: 0, hitsuji: 0, ushi: 0, tora: 0, tatsu: 0, inu: 0, uma: 0, toriRe: 0, saruCopy: 0, usagi: 0 };
const t0 = Date.now();
for (let g = 0; g < N; g++) {
  const s = G.create({ seed: 1000 + g * 17 });
  let acts = 0;
  while (!G.over(s) && acts < 400) {
    const p = G.current(s);
    G.apply(s, G.cpu(s, p, { samples: 16 }));
    acts++;
    if (s.phase === 'play' && s.played.length === 0) for (let q = 0; q < 4; q++) if (!s.hands[q].length) emptyHand++;
  }
  maxActs = Math.max(maxActs, acts);
  if (!G.over(s)) continue;
  finished++;
  const r = G.result(s);
  r.winners.forEach((w) => { seatWin[w] += 1 / r.winners.length; });
  if (r.winners.length > 1) draws++;
  ptsSum += r.scores.reduce((a, b) => a + b, 0);
  winPtsSum += Math.max(...r.scores);
  gapSum += Math.max(...r.scores) - Math.min(...r.scores);
  resh += s.reshuffles;
  if (s.reshuffles) reshGames++;
  s.history.forEach((h) => {
    rounds++;
    if (h.win < 0) { carry++; if (h.tie) tie++; else allX++; }
    if (h.double) dbl++;
    if (h.win >= 0 && h.win === h.oya) { oyaWins++; oyaTake += h.prizeTaken; }
    if (h.usagi) ev.usagi++;
    if (h.copy) ev.saruCopy++;
    if (h.tori && h.tori.redraw) ev.toriRe++;
    h.played.forEach((x, i) => {
      const c = perA[x.a];
      c.played++;
      if (h.cancel[i]) c.cancel++;
      if (h.win === x.p) { c.won++; c.ptsWon += h.prizeTaken; }
    });
  });
  s.events.forEach((e) => { if (ev[e.t] != null && e.t !== 'usagi') ev[e.t]++; else if (e.t === 'draw' && e.why === 'hitsuji') ev.hitsuji++; });
}
console.log('=== 4人 / ' + N + '戦（' + ((Date.now() - t0) / 1000).toFixed(1) + '秒） ===');
console.log('最後まで終了: ' + finished + '/' + N + '  最大手数: ' + maxActs + '  同点首位: ' + draws);
console.log('席ごとの勝率(同点は按分): ' + seatWin.map((w, i) => 'P' + (i + 1) + '=' + pct(w, finished)).join('  ') + '  （公平なら 25.0%）');
console.log('持ち越しの起きた局: ' + pct(carry, rounds) + '（同点 ' + pct(tie, rounds) + ' / 全部相殺 ' + pct(allX, rounds) + '）  2倍の場: ' + pct(dbl, rounds));
console.log('親が勝った局: ' + pct(oyaWins, rounds) + '（親の勝ち1回の平均点 ' + (oyaWins ? (oyaTake / oyaWins).toFixed(1) : '-') + '）');
console.log('平均得点(1人): ' + (ptsSum / finished / 4).toFixed(1) + '  優勝者の平均点: ' + (winPtsSum / finished).toFixed(1) + '  首位と最下位の平均差: ' + (gapSum / finished).toFixed(1));
console.log('山が尽きて捨て札を戻した回数: 合計 ' + resh + '（1戦あたり ' + (resh / finished).toFixed(2) + '、起きた試合 ' + pct(reshGames, finished) + '）  局の始めに手札0枚の人: ' + emptyHand + '人回');
console.log('能力の発動(1戦あたり): ' + Object.keys(ev).map((k) => k + '=' + (ev[k] / finished).toFixed(2)).join(' '));
console.log('札  出された回数  勝った回数  勝率  相殺率  勝った時の平均点');
perA.forEach((c, i) => {
  console.log(BR[i].k + '  ' + String(c.played).padStart(8) + '  ' + String(c.won).padStart(8) + '  ' + pct(c.won, c.played).padStart(6) + '  ' + pct(c.cancel, c.played).padStart(6) + '  ' + (c.won ? (c.ptsWon / c.won).toFixed(1) : '-').padStart(6));
});
