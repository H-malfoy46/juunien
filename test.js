// 能力ごとの単体テスト: node test.js
// 決まった場面を作って、期待どおりの結果になるかを確かめる
const G = require('./engine.js');
const { NE, USHI, TORA, USAGI, TATSU, MI, UMA, HITSUJI, SARU, TORI, INU, INO } = G.A;
let ok = 0, ng = 0;
function t(name, cond, info) {
  if (cond) ok++;
  else { ng++; console.log('NG: ' + name + (info !== undefined ? '  ' + JSON.stringify(info) : '')); }
}

// 場面を作る。hands: 各席の手札の動物 / prize: 賞札 / deck: 山（末尾から引く） / score: 得点札
function setup(o) {
  const n = o.hands.length;
  const s = G.create({ seed: o.seed || 1, n });
  let id = 1000;
  const all = [];
  const mk = (a, r, ow) => { const c = { id: id++, a, r: !!r, o: r ? ow : -1 }; all.push(c); return c; };
  s.round = o.round || 0;
  s.oya = o.oya || 0;
  s.oya0 = (s.oya - s.round + 60 * n) % n;
  s.hands = o.hands.map((h, p) => h.map((a) => mk(a, true, p)));
  s.prize = (o.prize || []).map((a) => mk(a));
  s.deck = (o.deck || []).map((a) => mk(a));
  s.discard = (o.discard || []).map((a) => mk(a));
  s.score = (o.score || Array.from({ length: n }, () => [])).map((h) => h.map((a) => Object.assign(mk(a), { m: 1, v: G.NUM[a] })));
  s.cards = all;
  s.double = !!o.double;
  s.carry = false;
  s.order = Array.from({ length: n }, (_, k) => (s.oya + k) % n).filter((q) => s.hands[q].length);
  s.played = [];
  s.phase = 'play';
  s.events = [];
  s.history = [];
  return s;
}
function playAll(s, an) {
  const rd = s.round;
  while (s.phase === 'play' && !s.over && s.round === rd) {
    const p = G.current(s);
    const i = s.hands[p].findIndex((c) => c.a === an[p]);
    if (i < 0) throw new Error('手札にない ' + p + ' ' + an[p]);
    G.apply(s, { type: 'play', i });
  }
}
const last = (s) => s.history[s.history.length - 1];
const pwOf = (h, p) => h.pw[h.played.findIndex((x) => x.p === p)];
const evs = (s, t) => s.events.filter((e) => e.t === t);
const FILL = [NE, USHI, TORA, USAGI, TATSU, MI, UMA, HITSUJI, SARU, TORI, INU, INO];
const DECK = () => [NE, NE, USHI, USHI, NE, NE, USHI, USHI, NE, NE, USHI, USHI];

// ---- 判定だけ（judge） ----
const J = (as) => G.judge(as.map((a, p) => ({ p, a })));
{
  let j = J([NE, INO, USHI, TORI]);
  t('子: 亥がいれば13', j.pw[0] === 13 && j.win === 0, j);
  j = J([NE, USHI, TORA, TORI]);
  t('子: 亥がいなければ1', j.pw[0] === 1);
  j = J([NE, INO, INO, INU]);
  t('子: 相殺された亥も数える（子・亥・亥・戌 → 子13の勝ち）', j.pw[0] === 13 && j.cancel[1] && j.cancel[2] && j.win === 0, j.pw);
  j = J([NE, NE, INO, INU]);
  t('子: 子どうしが相殺なら能力なし（亥の勝ち）', j.cancel[0] && j.cancel[1] && j.win === 2);
  j = J([TORA, INO, INO, NE]);
  t('寅: 相殺された亥2枚も数える 3+8=11', j.pw[0] === 11, j.pw);
  j = J([TORA, USHI, USHI, INO]);
  t('寅: 相殺された丑は守られない（ただし丑は下なので数に入らない）', j.pw[0] === 7, j.pw);
  j = J([TATSU, USHI, USHI, INO]);
  t('辰: 相殺された丑は守られず数える 5+6=11', j.pw[0] === 11, j.pw);
  j = J([TORA, USHI, INO, INU]);
  t('寅: 戌も力の計算には数える（亥・戌で 3+8=11）', j.pw[0] === 11, j.pw);
  j = J([TORA, SARU, INO, MI]);
  t('寅: 上の札3枚で 3+12=15', j.pw[0] === 15 && j.win === 0, j.pw);
  j = J([TATSU, NE, USHI, USAGI]);
  t('辰: 丑も力の計算には数える（子・丑・卯で 5+9=14）', j.pw[0] === 14 && j.win === 0, j.pw);
  j = J([TATSU, NE, INU, TORA]);
  t('辰: 戌は数えない・上の札は関係なし（子・寅で11）', j.pw[0] === 11, j.pw);
  j = J([USAGI, INO, INO, NE]);
  t('卯: ほかの動物で相殺があれば勝ち', j.win === 0 && j.usagi);
  j = J([USAGI, USAGI, INO, NE]);
  t('卯: 卯どうしの相殺では卯の勝ちにならない', !j.usagi && j.win === 3 && j.pw[3] === 13, j);
  j = J([USAGI, NE, USHI, MI]);
  t('卯: 相殺がなければ力4のまま', !j.usagi && j.pw[0] === 4 && j.win === 3);
  j = J([UMA, NE, INO, TORA]);
  t('午: ほかの能力を消す（子1・寅3、亥の勝ち）', j.umaOn && j.pw[1] === 1 && j.pw[3] === 3 && j.win === 2, j.pw);
  j = J([UMA, UMA, INO, NE]);
  t('午: 午が相殺されたら、ほかの能力は残る', !j.umaOn && j.pw[3] === 13 && j.win === 3);
  j = J([USAGI, UMA, INO, INO]);
  t('午: 卯の能力も消す', !j.usagi && j.win === 1, j);
  j = J([INU, NE, MI, TORA]);
  t('同点（戌11と寅 3+4×2=11）は勝者なし', j.win === -1 && j.tie, j.pw);
  j = J([TORA, INO, INU, HITSUJI]);
  t('寅・亥・戌・未: 寅は 3+4×3=15 で勝ち', j.pw[0] === 15 && j.win === 0, j.pw);
  j = J([INO, INO, NE, NE]);
  t('全部相殺は勝者なし', j.win === -1 && !j.tie);
  j = J([INO, INO, INO, NE]);
  t('3枚そろうと triple', j.triple && j.win === 3);
}

// ---- 局の処理 ----
{ // 亥・親の2倍・札の戻し・補充
  const s = setup({ oya: 0, hands: [FILL, FILL, FILL, FILL], prize: [INO], deck: DECK() });
  playAll(s, [INO, TORA, USHI, MI]);
  const h = last(s);
  t('亥: 力12で勝ち', h.win === 0 && pwOf(h, 0) === 12);
  t('親の2倍: 亥(12)×2=24点', G.total(s, 0) === 24, G.total(s, 0));
  t('勝者の札は手札に戻る（親なので巳に2枚取られて10枚）', s.hands[0].length === 10 && evs(s, 'snake').filter((x) => x.q === 0).length === 2 && evs(s, 'back').some((x) => x.p === 0) && evs(s, 'snake').some((x) => x.q === 0), s.hands[0].length);
  t('負けた人は捨てて1枚引く（巳は奪い、丑は得点）', s.hands[1].length === 12 - 1 - 1 + 1 && s.discard.length >= 1, [s.hands[1].length]);
}
{ // 丑: 負けても +5 点。出した丑はふつうに捨て山へ
  const s = setup({ oya: 1, hands: [FILL, FILL, FILL, FILL], prize: [NE], deck: DECK() });
  playAll(s, [USHI, INO, HITSUJI, INU]);
  t('丑: 負けても5点の点の札をもらう', G.total(s, 0) === 5 && s.score[0].length === 1 && s.score[0][0].tok && evs(s, 'ushi').length === 1);
  t('丑: 出した丑は捨て山へ、負けたので1枚引く', s.discard.some((c) => c.a === USHI && c.o === 0) && s.hands[0].length === 12);
}
{ // 丑: 勝っても +5 点（賞札＋5点）
  const s = setup({ oya: 1, hands: [FILL, FILL, FILL, FILL], prize: [TORA], deck: DECK() });
  playAll(s, [USHI, NE, NE, NE]);
  t('丑: 勝つと賞札（寅3）＋5点＝8点、丑は手札に戻る', last(s).win === 0 && G.total(s, 0) === 8 && s.hands[0].length === 12, G.total(s, 0));
  t('丑: 5点は賞札を取った直後、札が動く前にもらう', evs(s, 'ushi')[0].seq > evs(s, 'take')[0].seq && evs(s, 'ushi')[0].seq < evs(s, 'back')[0].seq && evs(s, 'ushi')[0].seq < evs(s, 'discard')[0].seq);
}
{ // 丑・戌: 相手の能力を受けない（午に封じられない）
  const s = setup({ oya: 1, hands: [FILL, FILL, FILL, FILL], prize: [NE], deck: DECK() });
  playAll(s, [USHI, UMA, NE, INO]);
  t('丑: 午がいても能力は残る（5点）', G.total(s, 0) === 5);
  const j = J([INU, UMA, NE, TORA]);
  t('戌: 午がいても能力は残る（寅は封じられる）', j.umaOn && j.abil[0] && !j.abil[3] && j.pw[3] === 3, j);
}
{ // 申: 場の丑・戌はまねできない。賞札の丑はまねできる
  const s = setup({ oya: 0, hands: [FILL, FILL, FILL, FILL], prize: [NE], deck: DECK() });
  playAll(s, [SARU, USHI, TORA, MI]);
  t('申: 場の丑は化ける先に入らない', s.phase === 'saru' && !s.pend.opts.includes(USHI) && s.pend.opts.includes(TORA), s.pend && s.pend.opts);
  const s2 = setup({ oya: 0, hands: [FILL, FILL, FILL, FILL], prize: [USHI], deck: DECK() });
  playAll(s2, [SARU, INU, TORA, MI]);
  t('申: 賞札の丑には化けられる・場の戌は入らない', s2.phase === 'saru' && s2.pend.opts.includes(USHI) && !s2.pend.opts.includes(INU), s2.pend && s2.pend.opts);
}
{ // 酉: 山の1枚目を見て、賞札をどちらにするか選ぶ（選ばなかった方は捨て山へ）
  const s = setup({ oya: 0, hands: [FILL, FILL, FILL, FILL], prize: [NE], deck: [NE, INO] });
  playAll(s, [TORI, NE, TORA, MI]);
  t('酉: 選ぶ番になり、めくった札（亥）が見える', s.phase === 'tori' && s.pend.p === 0 && s.pend.nw.a === INO && s.pend.old.a === NE, s.pend);
  G.apply(s, { type: 'tori', redraw: true });
  const e = evs(s, 'tori')[0];
  t('酉: めくった亥を選ぶと、賞札が亥になり、子は捨て山へ', e.redraw && e.nw.a === INO && s.score[last(s).win].some((c) => c.id === e.nw.id) && !s.score[last(s).win].some((c) => c.id === e.old.id), e);
  const s2 = setup({ oya: 0, hands: [FILL, FILL, FILL, FILL], prize: [INO], deck: [NE, NE] });
  playAll(s2, [TORI, NE, TORA, MI]);
  G.apply(s2, { type: 'tori', redraw: false });
  const e2 = evs(s2, 'tori')[0];
  t('酉: 今の賞札のままにすると、めくった札は捨て山へ', !e2.redraw && s2.score[last(s2).win].some((c) => c.id === e2.old.id) && !s2.score[last(s2).win].some((c) => c.id === e2.nw.id), e2);
}
{ // 寅: 勝てば相手の手札を捨てさせる。丑は選べない
  const s = setup({ oya: 0, hands: [FILL, FILL, FILL, FILL], prize: [NE], deck: DECK() });
  playAll(s, [TORA, USHI, USAGI, MI]);
  const e = evs(s, 'tora');
  t('寅: 勝つと丑以外の全員（P3・P4）が手札を1枚ずつ捨てる', last(s).win === 0 && e.length === 2 && e[0].q === 2 && e[1].q === 3 && e.every((x) => s.discard.some((c) => c.id === x.c.id)), e.map((x) => x.q));
  t('寅: 選ぶ番は来ない', s.phase === 'play');
}
{ // 辰: 勝てば得点札のあるほかの全員から1枚ずつもらう（丑・戌の人は除く）
  const s = setup({ oya: 0, hands: [FILL, FILL, FILL, FILL], prize: [NE], deck: DECK(), score: [[], [TORA], [INO], [INO, TORA]] });
  playAll(s, [TATSU, NE, USHI, USAGI]);
  const e = evs(s, 'tatsu');
  t('辰: P2とP4から1枚ずつ（丑を出したP3は除く）', e.length === 2 && e[0].q === 1 && e[1].q === 3 && s.score[1].length === 0 && s.score[3].length === 1, e.map((x) => x.q));
  t('辰: もらった札は自分の得点札に入る（賞札 1×2 ＋ もらった札）', G.total(s, 0) === 2 + e[0].gain + e[1].gain && e.every((x) => s.score[0].some((c) => c.id === x.c.id)), G.total(s, 0));
  t('辰: 捨て札にはならない', !e.some((x) => s.discard.some((c) => c.id === x.c.id)));
  t('辰: 守られたP3の得点札は減らない', s.score[2].length === 2);
}
{ // 辰: もらう札は倍率なし（動物の数字の点）
  const s = setup({ oya: 1, hands: [FILL, FILL, FILL, FILL], prize: [NE], deck: DECK(), score: [[], [INO], [], []] });
  Object.assign(s.score[1][0], { m: 3, v: 36 });
  playAll(s, [TATSU, NE, MI, USAGI]);
  const e = evs(s, 'tatsu');
  t('辰: 3倍の亥(36点)を取られた人は-36、辰の人は+12', e.length === 1 && G.total(s, 1) === 0 && G.total(s, 0) === 1 + 12 && e[0].pts === 36 && e[0].gain === 12, [G.total(s, 0), G.total(s, 1)]);
}
{ // 辰: 得点札のある相手がいなければ何も起きない
  const s = setup({ oya: 0, hands: [FILL, FILL, FILL, FILL], prize: [NE], deck: DECK() });
  playAll(s, [TATSU, NE, HITSUJI, USAGI]);
  t('辰: だれも得点札がなければ何もしない', evs(s, 'tatsu').length === 0);
}
{ // 親は受ける攻撃が2倍: 辰で2枚取られる
  const s = setup({ oya: 1, hands: [FILL, FILL, FILL, FILL], prize: [NE], deck: DECK(), score: [[], [INO, TORA, NE], [], [UMA]] });
  playAll(s, [TATSU, NE, MI, USAGI]);
  const e = evs(s, 'tatsu');
  t('親: 辰に得点札を2枚取られる（ほかの人は1枚）', e.filter((x) => x.q === 1).length === 2 && s.score[1].length === 1 && e.filter((x) => x.q === 3).length === 1, e.map((x) => x.q));
}
{ // 親は受ける攻撃が2倍: 寅で2枚捨てる。丑・戌の守りは親でも同じ
  const s = setup({ oya: 1, hands: [FILL, FILL, FILL, FILL], prize: [NE], deck: DECK() });
  playAll(s, [TORA, INO, INU, HITSUJI]);
  const e = evs(s, 'tora');
  t('親: 寅に手札を2枚捨てさせられる（戌のP3は守られる）', last(s).win === 0 && e.map((x) => x.q).join() === '1,1,3', e.map((x) => x.q));
}
{ // 親でも丑・戌を出していれば受けない
  const s = setup({ oya: 1, hands: [FILL, FILL, FILL, FILL], prize: [NE], deck: DECK() });
  playAll(s, [TORA, INU, INO, HITSUJI]);
  const e = evs(s, 'tora');
  t('親: 戌を出していれば寅の攻撃を受けない', e.every((x) => x.q !== 1), e.map((x) => x.q));
}
{ // 巳: 数字に関係なく、ほかの全員から1枚ずつ（丑・戌で守られている人は除く）
  const s = setup({ oya: 0, hands: [FILL, FILL, FILL, FILL], prize: [NE], deck: DECK() });
  playAll(s, [MI, INO, INU, USAGI]);
  const e = evs(s, 'snake');
  t('巳: 上の数字の人からも奪う。戌のP3からは奪わない', e.length === 2 && e.every((x) => x.p === 0) && e[0].q === 1 && e[1].q === 3, e.map((x) => x.q));
  t('巳: 巳の手札 11+2+補充1=14', s.hands[0].length === 14, s.hands[0].length);
  t('巳: 奪われたP2・P4は11枚、守られたP3は12枚', s.hands[1].length === 11 && s.hands[2].length === 12 && s.hands[3].length === 11, [1, 2, 3].map((q) => s.hands[q].length));
}
{ // 能力は親から時計回り: 申（親）が先に酉に化けると、酉どうしで相殺になり、酉は選べない
  const s = setup({ oya: 0, hands: [FILL, FILL, FILL, FILL], prize: [NE], deck: DECK() });
  playAll(s, [SARU, TORI, NE, INO]);
  t('順番: 親の申が先に選ぶ', s.phase === 'saru' && s.pend.p === 0, [s.phase, s.pend && s.pend.p]);
  G.apply(s, { type: 'saru', a: TORI });
  const h = last(s);
  t('順番: 申が酉に化けると酉と相殺、酉の番は来ない（子13の勝ち）', s.phase === 'play' && h.cancel[0] && h.cancel[1] && !h.tori && h.win === 2, h);
}
{ // 親の酉が先: めくり直した賞札を、後の申が写せる
  const s = setup({ oya: 0, hands: [FILL, FILL, FILL, FILL], prize: [NE], deck: [NE, NE, NE, NE, INO] });
  playAll(s, [TORI, SARU, USHI, MI]);
  t('順番: 親の酉が先に選ぶ', s.phase === 'tori' && s.pend.p === 0);
  G.apply(s, { type: 'tori', redraw: true });
  t('順番: 次に申。めくり直した亥を写せる', s.phase === 'saru' && s.pend.p === 1 && s.pend.opts.includes(INO), s.pend);
}
{ // 申が賞札の午に化けると、後の酉は封じられる
  const s = setup({ oya: 0, hands: [FILL, FILL, FILL, FILL], prize: [UMA], deck: DECK() });
  playAll(s, [SARU, TORI, NE, MI]);
  G.apply(s, { type: 'saru', a: UMA });
  t('順番: 申が午に化けると、後の酉は選べない', s.phase === 'play' && !last(s).tori, last(s).tori);
}
{ // 申がほかの動物に化けても、後の酉の番は来る
  const s = setup({ oya: 0, hands: [FILL, FILL, FILL, FILL], prize: [NE], deck: DECK() });
  playAll(s, [SARU, TORI, NE, MI]);
  G.apply(s, { type: 'saru', a: MI });
  t('順番: 申が巳に化けた後、酉の番が来る', s.phase === 'tori' && s.pend.p === 1, [s.phase, s.pend]);
}
{ // 引く決まり: 相殺されずに負けた人だけ引く。相殺された人は捨てるだけ
  const s = setup({ oya: 0, hands: [FILL, FILL, FILL, FILL], prize: [NE], deck: DECK() });
  playAll(s, [INO, INO, NE, TORA]);
  t('相殺された2人は引かずに11枚', s.hands[0].length === 11 && s.hands[1].length === 11, [s.hands[0].length, s.hands[1].length]);
  t('勝った子の人は札が戻って12枚、相殺されずに負けた寅の人は引いて12枚', last(s).win === 2 && s.hands[2].length === 12 && s.hands[3].length === 12, [s.hands[2].length, s.hands[3].length]);
  const s2 = setup({ oya: 0, hands: [FILL, FILL, FILL, FILL], prize: [NE], deck: DECK() });
  playAll(s2, [INO, INO, NE, NE]);
  t('全員相殺: 全員捨てるだけで11枚', s2.hands.every((h) => h.length === 11) && s2.carry, s2.hands.map((h) => h.length));
}
{ // 手札が0枚になった時だけ、山から1枚引く（3枚を保つ決まりはなくした）
  const s = setup({ oya: 0, hands: [[INO], [INO], [TORA, MI], [USAGI, MI]], prize: [NE], deck: DECK() });
  playAll(s, [INO, INO, TORA, USAGI]);
  t('相殺されて0枚になった2人は、1枚ずつ引く', s.hands[0].length === 1 && s.hands[1].length === 1 && evs(s, 'draw').filter((e) => e.why === 'empty').length === 2, s.hands.map((h) => h.length));
  t('手札が残っている人は、3枚まで引かない（負けた寅の人は1枚引いて2枚）', s.hands[2].length === 2 && !evs(s, 'draw').some((e) => e.why === 'keep'), s.hands.map((h) => h.length));
}
{ // 札の枚数: 赤48＋黄24＝72
  const s = G.create({ seed: 3 });
  t('札は全部で72枚、山は黄24枚から賞札1枚を引いた23枚', s.cards.length === 72 && s.deck.length === 23 && s.cards.filter((c) => !c.r).length === 24, [s.cards.length, s.deck.length]);
}
{ // 午: 勝てば山から1枚、賞札に足す
  const s = setup({ oya: 1, hands: [FILL, FILL, FILL, FILL], prize: [TORA], deck: [NE, NE, INO] });
  playAll(s, [UMA, NE, USHI, MI]);
  t('午: 勝って賞札が2枚（寅＋亥）', last(s).win === 0 && s.score[0].length === 2 && G.total(s, 0) === 15, s.score[0]);
}
{ // 未: 勝った次の局に、自分の札の力 +3・丑・戌以外のほかの人の能力を封じる
  const JB = (as, buff) => G.judge(as.map((a, p) => ({ p, a })), buff);
  let j = J([HITSUJI, NE, USHI, TORA]);
  t('未: 出した局は力8のまま・封じない', j.pw[0] === 8 && !j.buffOn && j.abil[3], j.pw);
  j = JB([TORA, NE, INO, MI], 0);
  t('未の効果: 効果の人の寅は能力が残り 3+4×2+3=14', j.buffOn && j.abil[0] && j.pw[0] === 3 + 4 * 2 + 3, j.pw);
  j = JB([NE, INO, TORA, USHI], 2);
  t('未の効果: 子の能力は封じられて1、効果の人の寅は 3+4+3=10', !j.abil[0] && j.pw[0] === 1 && j.pw[2] === 10 && j.win === 1, j.pw);
  j = JB([MI, USHI, INU, TATSU], 0);
  t('未の効果: 丑・戌も、辰も封じられる', !j.abil[1] && !j.abil[2] && !j.abil[3] && j.pw[3] === 5, j);
  j = JB([NE, UMA, INO, TORA], 0);
  t('未の効果: ほかの人の午も封じられる（午の封じは起きない）', !j.umaOn && !j.abil[1] && j.abil[0] && j.pw[0] === 1 + 12 + 3, j);
  j = JB([NE, NE, INO, TORA], 0);
  t('未の効果: 効果の人が相殺されたら +3 なし（封じは残る）', j.pw[0] == null && !j.abil[3] && j.win === 2, j);
  j = JB([TORI, INU, NE, MI], 1);
  t('未の効果: 戌11+3=14 で勝ち（数字が変わっても相殺は同じ動物どうしだけ）', j.pw[1] === 14 && j.win === 1 && !j.cancel[1], j.pw);
  // 実際の流れ: 未で勝つ → 次の局に効く → その次は消える
  const s = setup({ oya: 1, hands: [FILL, FILL, FILL, FILL], prize: [NE], deck: [NE, NE, NE, USHI, USHI, USHI, TORA, TORA, TORA, MI, MI, MI] });
  playAll(s, [HITSUJI, NE, USHI, TORA]);
  t('未で勝つと、次の局に効果がつく', last(s).win === 0 && s.hitsuji === 0 && evs(s, 'start').some((e) => e.hitsuji === 0), s.hitsuji);
  playAll(s, [TORA, USAGI, INO, UMA]);
  const h = last(s);
  t('次の局: 寅は 3+4×3+3=18 で勝ち、午は封じられる', pwOf(h, 0) === 18 && h.win === 0 && !h.umaOn && h.buff === 0, h.pw);
  t('その次の局には効果が残らない', s.hitsuji === -1);
}
{ // 申: 亥をコピーして亥と相殺
  const s = setup({ oya: 0, hands: [FILL, FILL, FILL, FILL], prize: [NE], deck: DECK() });
  playAll(s, [SARU, INO, TORA, USHI]);
  t('申: コピーを選ぶ番になる', s.phase === 'saru' && s.pend.p === 0 && s.pend.opts.includes(INO) && !s.pend.opts.includes(SARU), s.pend);
  G.apply(s, { type: 'saru', a: INO });
  const h = last(s);
  t('申: 寅が勝ち、丑以外の2人が手札を捨てる（親のP1は2枚）', evs(s, 'tora').map((x) => x.q).join() === '0,0,1', evs(s, 'tora').map((x) => x.q));
  t('申: 亥をコピーして相手の亥と相殺', h.cancel[0] && h.cancel[1] && h.copy && h.copy.a === INO);
  t('申: 残った寅が勝つ（相殺された亥2枚を数えて 3+8=11）', h.win === 2 && pwOf(h, 2) === 11, h.pw);
}
{ // 申: コピーしない
  const s = setup({ oya: 0, hands: [FILL, FILL, FILL, FILL], prize: [NE], deck: DECK() });
  playAll(s, [SARU, NE, TORA, USHI]);
  G.apply(s, { type: 'saru', a: -1 });
  t('申: コピーしなければ力9のまま勝ち', last(s).win === 0 && pwOf(last(s), 0) === 9);
}
{ // 申: 賞札の動物をコピー（亥になって勝つ）
  const s = setup({ oya: 1, hands: [FILL, FILL, FILL, FILL], prize: [INO], deck: DECK() });
  playAll(s, [SARU, INU, TORA, USHI]);
  t('申: 賞札の動物も選べる', s.pend.opts.includes(INO));
  G.apply(s, { type: 'saru', a: INO });
  t('申: 亥になって力12で勝つ', last(s).win === 0 && pwOf(last(s), 0) === 12);
}
{ // 申が2枚 → 相殺で能力なし
  const s = setup({ oya: 0, hands: [FILL, FILL, FILL, FILL], prize: [NE], deck: DECK() });
  playAll(s, [SARU, SARU, NE, USHI]);
  t('申が2枚は相殺（コピーの番は来ない）', s.phase === 'play' && last(s).cancel[0] && last(s).cancel[1] && last(s).win === 3);
}
{ // 酉: めくり直し
  const s = setup({ oya: 1, hands: [FILL, FILL, FILL, FILL], prize: [NE], deck: [USHI, USHI, USHI, USHI, USHI, INO] });
  playAll(s, [TORI, NE, USHI, USAGI]);
  t('酉: めくり直すかを選ぶ番になる', s.phase === 'tori' && s.pend.p === 0);
  G.apply(s, { type: 'tori', redraw: true });
  t('酉: 新しい賞札（亥）を取る', last(s).win === 0 && G.total(s, 0) === 12, s.score[0]);
  t('酉: 古い賞札（子）は捨て札', s.discard.some((c) => c.a === NE && c.o === -1));
}
{ // 酉: 午がいれば選べない
  const s = setup({ oya: 1, hands: [FILL, FILL, FILL, FILL], prize: [NE], deck: DECK() });
  playAll(s, [TORI, UMA, USHI, USAGI]);
  t('酉: 午がいると能力なし', s.phase === 'play' && s.history.length === 1);
}
{ // 戌: 最下位で勝てば1枚多く
  const s = setup({ oya: 1, hands: [FILL, FILL, FILL, FILL], prize: [NE], deck: [USHI, USHI, USHI, USHI, USHI, TORA], score: [[], [NE], [NE], [NE]] });
  playAll(s, [INU, NE, USHI, USAGI]);
  t('戌: ひとりだけ最下位で勝つと山の1枚も得点 → 1+3=4', G.total(s, 0) === 4 && evs(s, 'inu').length === 1, s.score[0]);
  const s2 = setup({ oya: 1, hands: [FILL, FILL, FILL, FILL], prize: [NE], deck: [USHI, USHI, USHI, USHI, USHI, TORA] });
  playAll(s2, [INU, NE, USHI, USAGI]);
  t('戌: 同点の最下位（全員0点）では働かない', G.total(s2, 0) === 1 && evs(s2, 'inu').length === 0, s2.score[0]);
}
{ // 最終局は全員が倍
  const s = setup({ round: 10, oya: 1, hands: [FILL, FILL, FILL, FILL], prize: [NE], deck: DECK() });
  playAll(s, [USHI, NE, TORA, MI]);
  t('第11局のあと、最終局は倍の局になる', s.double === true && s.round === 11, [s.double, s.round]);
}
{ // 戌: 最下位でなければ何もない
  const s = setup({ oya: 1, hands: [FILL, FILL, FILL, FILL], prize: [NE], deck: DECK(), score: [[INO], [], [], []] });
  playAll(s, [INU, NE, USHI, USAGI]);
  t('戌: 最下位でなければ追加なし', G.total(s, 0) === 13 && evs(s, 'inu').length === 0);
}
{ // 持ち越し・2倍の場
  const s = setup({ oya: 1, hands: [FILL, FILL, FILL, FILL], prize: [INO], deck: [NE, NE, NE, NE, NE, NE, NE, NE, TORA, TORA] });
  playAll(s, [INU, NE, MI, TORA]);
  t('同点で持ち越し: 賞札が2枚になる', s.carry && s.prize.length === 2 && s.round === 1, s.prize);
  const s2 = setup({ oya: 1, hands: [FILL, FILL, FILL, FILL], prize: [TORA], deck: DECK() });
  playAll(s2, [INO, INO, INO, NE]);
  t('3枚そろっても、次の局は倍にならない', s2.double === false && last(s2).win === 3);
  const s4 = setup({ round: 11, double: true, oya: 1, hands: [FILL, FILL, FILL, FILL], prize: [TORA], deck: DECK() });
  playAll(s4, [HITSUJI, TORA, USHI, NE]);
  const h = last(s4);
  t('倍の場（最終局）: 勝者の得点札は2倍（親でなければ×2）', h.win === 0 && h.double && s4.score[0].some((c) => c.m === 2), s4.score[0]);
  const s3 = setup({ round: 11, double: true, oya: 2, hands: [FILL, FILL, FILL, FILL], prize: [TORA], deck: DECK() });
  playAll(s3, [NE, USHI, HITSUJI, TORA]);
  const h3 = last(s3);
  t('親が倍の場で勝つと3倍（4倍ではない）', h3.win === 2 && h3.oya === 2 && h3.double && s3.score[2].length > 0 && s3.score[2].every((c) => c.m === 3), [h3.win, h3.oya, s3.score[2]]);
}
{ // 最終局の持ち越しは誰も取らずに終わる
  const s = setup({ round: 11, oya: 1, hands: [FILL, FILL, FILL, FILL], prize: [INO], deck: DECK() });
  playAll(s, [INO, INO, NE, NE]);
  t('最終局の持ち越し: 誰も取らず終了', s.over && [0, 1, 2, 3].every((p) => G.total(s, p) === 0));
}
{ // 山が尽きたら捨て札を戻す
  const s = setup({ oya: 1, hands: [FILL, FILL, FILL, FILL], prize: [NE], deck: [], discard: [TORA, TORA, TORA, TORA, TORA, TORA] });
  playAll(s, [INO, NE, USHI, MI]);
  t('山が尽きたら捨て札をまぜて山にする', s.reshuffles >= 1 && evs(s, 'reshuffle').length >= 1);
}
{ // 卯（3人）: ほかの2人が相殺したら、山から2枚引いて手札と得点札に1枚ずつ（自分で選ぶ）
  const s = setup({ oya: 0, hands: [FILL, FILL, FILL], prize: [TORA], deck: [NE, NE, INO, MI] });
  playAll(s, [USAGI, NE, NE]);
  t('卯3人: 相殺で選ぶ番になり、山の2枚（亥・巳）が見える', s.phase === 'usagi' && s.pend.p === 0 && s.pend.cards.map((c) => c.a).sort().join() === [MI, INO].sort().join(), s.pend);
  const toH = s.pend.cards.findIndex((c) => c.a === MI);
  G.apply(s, { type: 'usagi', k: toH });
  t('卯3人: 巳は手札へ、亥は得点札へ（親なので 12×2＝24点）・賞札の寅3×2も', s.hands[0].some((c) => c.a === MI && !c.r) && s.score[0].some((c) => c.a === INO && c.v === 24) && G.total(s, 0) === 30, G.total(s, 0));
  t('卯3人: 卯は勝ったので手札に戻る（12−1＋1＋1＝13枚）', s.hands[0].length === 13 && last(s).usagi3 && last(s).usagi3.pts === 24, s.hands[0].length);
  const s4 = setup({ oya: 0, hands: [FILL, FILL, FILL, FILL], prize: [TORA], deck: [NE, NE, INO, MI] });
  playAll(s4, [USAGI, NE, NE, TORA]);
  t('卯4人: 2枚は引かず、これまでどおり勝つだけ', s4.phase === 'play' && last(s4).win === 0 && !last(s4).usagi3 && evs(s4, 'usagiPeek').length === 0);
  const s1 = setup({ oya: 1, hands: [FILL, FILL, FILL], prize: [TORA], deck: [INO] });
  playAll(s1, [USAGI, NE, NE]);
  t('卯3人: 1枚しか引けない時は、手札か得点札を選ぶ', s1.phase === 'usagi' && s1.pend.cards.length === 1 && G.legal(s1, 0).length === 2);
  G.apply(s1, { type: 'usagi', k: -1 });
  t('卯3人: 1枚を得点札にした', s1.score[0].some((c) => c.a === INO && c.v === 12));
  const sc = setup({ oya: 0, hands: [FILL, FILL, FILL], prize: [TORA], deck: [NE, NE, INO, MI] });
  playAll(sc, [USAGI, NE, NE]);
  const a = G.cpu(sc, 0);
  t('卯3人: CPUは大きい方（亥）を得点札にする', sc.pend.cards[a.k].a === MI, a);
  t('卯3人: 説明は3人だけ変わる', G.hint(USAGI, 3) !== G.hint(USAGI, 4) && G.hint(USAGI, 4) === G.HINT[USAGI]);
}
{ // 未: 午がいても、勝てば次の局の効果は出る（午の封じはその局だけ）
  const s = setup({ oya: 0, hands: [FILL, FILL, FILL, FILL], prize: [NE], deck: DECK() });
  playAll(s, [HITSUJI, UMA, NE, USHI]);
  t('未: 午がいる局で勝っても、次の局の効果が出る', last(s).win === 0 && s.hitsuji === 0, [last(s).win, s.hitsuji]);
  const s2 = setup({ oya: 0, hands: [FILL, FILL, FILL, FILL], prize: [NE], deck: DECK() });
  playAll(s2, [HITSUJI, HITSUJI, INO, NE]);
  t('未: 相殺された未は効果なし', s2.hitsuji === -1);
}
{ // 12局で親が3回ずつ
  const s = G.create({ seed: 3 });
  while (!G.over(s)) G.apply(s, G.legal(s, G.current(s))[0]);
  const c = [0, 0, 0, 0];
  s.history.forEach((h) => c[h.oya]++);
  t('12局・親は3回ずつ', s.history.length === 12 && c.every((x) => x === 3), c);
}
{ // 3人・5人
  const s3 = G.create({ seed: 5, n: 3 });
  t('3人: 赤36＋黄24＝60枚・12局', s3.n === 3 && s3.cards.length === 60 && s3.rounds === 12 && s3.hands.length === 3, [s3.cards.length, s3.rounds]);
  const s5 = G.create({ seed: 5, n: 5 });
  t('5人: 赤60＋黄24＝84枚・15局', s5.n === 5 && s5.cards.length === 84 && s5.rounds === 15 && s5.hands.length === 5, [s5.cards.length, s5.rounds]);
  [3, 4, 5].forEach((n) => {
    const s = G.create({ seed: 11 + n, n });
    let guard = 0;
    while (!G.over(s) && guard++ < 5000) G.apply(s, G.cpu(s, G.current(s), { samples: 4 }));
    const oya = Array(n).fill(0);
    s.history.forEach((h) => oya[h.oya]++);
    t(n + '人: CPUだけで最後まで進み、全員が同じ回数だけ親', G.over(s) && s.history.length === s.rounds && oya.every((v) => v === s.rounds / n), oya);
    t(n + '人: 最終局だけ倍', s.history.every((h, k) => !!h.double === (k === s.rounds - 1)));
  });
}
{ // CPUの強さ
  const s = G.create({ seed: 21 });
  const ok3 = ['easy', 'normal', 'strong'].every((lv) => { const a = G.cpu(s, G.current(s), { level: lv }); return G.legal(s, G.current(s)).some((x) => x.type === a.type && x.i === a.i); });
  t('CPUの強さ（弱い・ふつう・強い）は、どれも正しい手を返す', ok3);
}

console.log('単体テスト: ' + ok + ' 件OK / ' + ng + ' 件NG');
if (ng) process.exitCode = 1;
