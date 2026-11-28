/* 十二宴 ゲームロジック（node／ブラウザ両対応）
   ・3〜5人（3人・4人は12局、5人は15局）。赤札: 各自 子〜亥の12枚。黄札: 共通の山 24枚（12匹×2）
   ・力＝数字（子1 … 亥12）。赤と黄は性能同じ
   ・全12局。毎局、山から賞札を1枚めくる（持ち越しがあれば複数枚）
   ・全員が1枚ずつ伏せて出し、一斉に開く。同じ動物どうしは相殺
   ・勝者は賞札を得点札として取る（親は2倍、2倍の場はさらに2倍）。勝者の札は手札に戻る
   ・勝てなかった人は出した札を捨て、山から1枚引く
   処理順: 開く → 相殺 → 午 → 酉 → 申（コピー後に相殺をやり直す）→ 力（子・寅・辰）→ 卯 → 勝敗
           → 勝者の能力（午・戌・寅・辰）→ 巳・未・丑 → 札の戻し・補充 */
(function (root, factory) {
  const C = typeof require === 'function' ? require('./common.js') : root.JCommon;
  const E = factory(C);
  if (typeof module === 'object' && module.exports) module.exports = E;
  else root.Game1 = E;
})(typeof self !== 'undefined' ? self : this, function (C) {
  const { rng } = C;
  const N = 4, ROUNDS = 12, COPIES = 2; // 4人が基本。黄札は各動物2枚（24枚）
  const roundsFor = (n) => (n === 5 ? 15 : 12); // 5人は15局（全員3回ずつ親）、3人・4人は12局
  const range = (n) => Array.from({ length: n }, (_, i) => i);
  const NUM = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  const NE = 0, USHI = 1, TORA = 2, USAGI = 3, TATSU = 4, MI = 5, UMA = 6, HITSUJI = 7, SARU = 8, TORI = 9, INU = 10, INO = 11;
  const GUARD = (a) => a === USHI || a === INU; // 相手の能力を受けない（丑・戌）

  // 札をタップした時に出す説明
  const HINT = [
    '場に亥がいる時 +12',
    '相手の能力を受けない。勝敗に関わらず +5 点を得る',
    '自分より数字の大きい札1枚ごとに +4。勝った時、全員の手札をランダムに1枚ずつ捨てさせる',
    '相殺が発生した場合、勝利する',
    '自分より数字の小さい札1枚ごとに +3。勝った時、全員の得点札をランダムに1枚ずつもらう',
    '勝敗に関わらず、全員から手札をランダムに1枚ずつもらう',
    '相手の札の能力を封じる。勝った時、山札の1枚目を得点に加える',
    '勝った時、次の局は自分の札の数字を +3 し、相手の札の能力を封じる',
    '場に出ている動物に化けられる',
    '山札の1枚目を見て、賞札を変更できる',
    '相手の能力を受けない。勝った時、自分が最下位であれば山札の1枚目を得点に加える',
    '能力なし',
  ];

  // 3人戦の卯（ほかの2人が相殺すると、卯は相殺がなくても勝つので、2枚もらえるようにした 2026-11-28）
  const HINT_USAGI3 = '相殺が発生した時、山札から2枚引き、手札と得点札に1枚ずつ加える';
  const hint = (a, n) => (a === USAGI && n === 3 ? HINT_USAGI3 : HINT[a]);

  function emit(s, e) { e.seq = s.events.length; s.events.push(e); }
  const total = (s, p) => s.score[p].reduce((t, c) => t + c.v, 0);
  const prizeValue = (s) => s.prize.reduce((t, c) => t + NUM[c.a], 0);
  // 親で2倍、倍の場で2倍、両方そろうと3倍（掛け算の4倍にはしない）
  const mult = (s, p) => 1 + (p === s.oya ? 1 : 0) + (s.double ? 1 : 0);

  function create(opts) {
    opts = opts || {};
    const s = { rs: opts.seed == null ? (Math.random() * 1e9) | 0 : opts.seed };
    const n = opts.n === 3 || opts.n === 5 ? opts.n : N;
    s.n = n; s.rounds = roundsFor(n);
    let id = 0;
    s.cards = [];
    s.hands = [];
    for (let p = 0; p < n; p++) {
      const h = [];
      for (let a = 0; a < 12; a++) { const c = { id: id++, a, r: true, o: p }; h.push(c); s.cards.push(c); }
      s.hands.push(h);
    }
    const deck = [];
    for (let a = 0; a < 12; a++) for (let k = 0; k < COPIES; k++) { const c = { id: id++, a, r: false, o: -1 }; deck.push(c); s.cards.push(c); }
    s.deck = rng.shuffle(s, deck); // 末尾から引く
    s.discard = [];
    s.prize = [];
    s.score = Array.from({ length: n }, () => []); // 得点札 {id,a,r,o,m,v}（丑の5点は tok: true の点の札）
    s.redGone = Array.from({ length: n }, () => Array(12).fill(false)); // 公開情報: 手放したのが見えた赤札
    s.tok = 0;
    s.round = 0;
    s.oya0 = rng.int(s, n);
    s.oya = s.oya0;
    s.double = false;
    s.carry = false;
    s.hitsuji = -1; // 前の局に未で勝った人
    s.played = [];
    s.order = [];
    s.phase = 'play';
    s.pend = null;
    s.rv = null;
    s.history = [];
    s.events = [];
    s.reshuffles = 0;
    s.over = false;
    startRound(s);
    return s;
  }

  function drawCard(s) {
    if (!s.deck.length && s.discard.length) {
      s.deck = rng.shuffle(s, s.discard);
      s.discard = [];
      s.reshuffles++;
      emit(s, { t: 'reshuffle', n: s.deck.length });
    }
    return s.deck.length ? s.deck.pop() : null;
  }

  function startRound(s) {
    s.oya = (s.oya0 + s.round) % s.n;
    emit(s, { t: 'start', round: s.round, oya: s.oya, double: s.double, carry: s.carry, hitsuji: s.hitsuji });
    const c = drawCard(s);
    if (c) { s.prize.push(c); emit(s, { t: 'prize', c }); }
    s.order = [];
    for (let k = 0; k < s.n; k++) { const q = (s.oya + k) % s.n; if (s.hands[q].length) s.order.push(q); }
    s.played = [];
    s.phase = 'play';
    if (!s.order.length) { s.over = true; emit(s, { t: 'end' }); }
  }

  const current = (s) => {
    if (s.over) return null;
    if (s.phase === 'play') return s.order[s.played.length];
    return s.pend ? s.pend.p : null;
  };
  const over = (s) => s.over;

  function legal(s, p) {
    if (s.over || p !== current(s)) return [];
    if (s.phase === 'play') return s.hands[p].map((c, i) => ({ type: 'play', i }));
    const pd = s.pend;
    // 酉: redraw=false は今の賞札のまま（めくった札は捨て山へ）、true はめくった札に変える（今の賞札は捨て山へ）
    if (pd.type === 'tori') return [{ type: 'tori', redraw: false }, { type: 'tori', redraw: true }];
    if (pd.type === 'saru') return [{ type: 'saru', a: -1 }].concat(pd.opts.map((a) => ({ type: 'saru', a })));
    if (pd.type === 'target') return pd.opts.map((q) => ({ type: 'target', q }));
    // 卯（3人）: k は手札にする札の番号（もう1枚は得点札）。1枚しか引けなかった時は k = -1 で得点札にする
    if (pd.type === 'usagi') return pd.cards.length > 1 ? [{ type: 'usagi', k: 0 }, { type: 'usagi', k: 1 }] : [{ type: 'usagi', k: 0 }, { type: 'usagi', k: -1 }];
    return [];
  }
  const same = (x, a) => !!a && typeof a === 'object' && x.type === a.type && x.i === a.i && x.redraw === a.redraw && x.a === a.a && x.q === a.q && x.k === a.k;

  // 1局の判定（純粋関数）。pl: [{p, a}]（a は申のコピー後の動物）
  // buff: 前の局に未で勝った人（この局は力 +3、丑・戌以外のほかの人の能力を封じる）。いなければ -1
  function judge(pl, buff) {
    const cnt = {};
    pl.forEach((x) => { cnt[x.a] = (cnt[x.a] || 0) + 1; });
    const cancel = pl.map((x) => cnt[x.a] >= 2);
    const triple = Object.keys(cnt).some((a) => cnt[a] >= 3);
    const act = (i) => !cancel[i];
    const bi = buff != null && buff >= 0 ? pl.findIndex((x) => x.p === buff) : -1;
    const buffOn = bi >= 0;
    const sealed = (i) => buffOn && i !== bi; // 未の効果: 自分以外の全員の能力を封じる（丑・戌も）
    const umaOn = pl.some((x, i) => act(i) && !sealed(i) && x.a === UMA);
    // 午は相手の能力を封じる。丑・戌は相手の能力を受けないので、午には封じられない
    const abil = pl.map((x, i) => act(i) && !sealed(i) && (!umaOn || x.a === UMA || GUARD(x.a)));
    // 午にだけ封じられた札（午の封じはその局だけなので、未の「次の局」の効果は残る 2026-11-29）
    const umaOff = pl.map((x, i) => act(i) && !sealed(i) && !abil[i]);
    const pw = pl.map((x, i) => {
      if (!act(i)) return null;
      let v = NUM[x.a];
      if (abil[i]) {
        // 相殺された札も、ほかの人の能力からは数えられる（使えないのは出した本人の能力だけ）
        if (x.a === NE && pl.some((y, j) => j !== i && y.a === INO)) v += 12;
        if (x.a === TORA) v += 4 * pl.filter((y, j) => j !== i && NUM[y.a] > NUM[TORA]).length;
        if (x.a === TATSU) v += 3 * pl.filter((y, j) => j !== i && NUM[y.a] < NUM[TATSU]).length;
      }
      if (i === bi) v += 3; // 未の効果
      return v;
    });
    let win = -1, usagi = false, tie = false;
    const ui = pl.findIndex((x, i) => abil[i] && x.a === USAGI);
    if (ui >= 0 && pl.some((x, i) => cancel[i] && x.a !== USAGI)) { win = ui; usagi = true; }
    else {
      let mx = -1, c = 0;
      pw.forEach((v, i) => { if (v == null) return; if (v > mx) { mx = v; win = i; c = 1; } else if (v === mx) c++; });
      if (c > 1) { win = -1; tie = true; }
    }
    return { cancel, triple, umaOn, buffOn, abil, umaOff, pw, win, usagi, tie };
  }

  // 相手の能力を受けない人（能力が生きている丑・戌を出した人。相殺されたり未に封じられたりすると守られない）
  function immune(rv, j, q) {
    const i = rv.played.findIndex((x) => x.p === q);
    return i >= 0 && j.abil[i] && GUARD(rv.eff[i]);
  }

  function apply(s, a) {
    const p = current(s);
    if (p == null) throw new Error('不正な手');
    const L = legal(s, p);
    if (!L.some((x) => same(x, a))) throw new Error('不正な手');
    if (s.phase === 'play') {
      const c = s.hands[p].splice(a.i, 1)[0];
      s.played.push({ p, c });
      emit(s, { t: 'play', p, c });
      if (s.played.length === s.order.length) reveal(s);
    } else if (s.phase === 'tori') {
      const rv = s.rv;
      const nw = s.pend.nw;
      rv.tori = { p, redraw: a.redraw };
      // 選ばなかった方を捨て山へ
      const old = s.prize[s.prize.length - 1];
      if (a.redraw) { s.prize.pop(); s.prize.push(nw); }
      const out = a.redraw ? old : nw;
      s.discard.push(out);
      if (out.r) s.redGone[out.o][out.a] = true;
      rv.tori.old = old; rv.tori.nw = nw;
      emit(s, { t: 'tori', p, old, nw, redraw: a.redraw });
      s.pend = null;
      s.phase = 'play';
      nextSkill(s);
    } else if (s.phase === 'saru') {
      const rv = s.rv;
      const i = rv.played.findIndex((x) => x.p === p);
      if (a.a >= 0) { rv.eff[i] = a.a; rv.copy = { p, a: a.a }; }
      emit(s, { t: 'saru', p, a: a.a });
      s.pend = null;
      s.phase = 'play';
      nextSkill(s);
    } else if (s.phase === 'target') {
      s.pend = null;
      settle(s, a.q);
    } else if (s.phase === 'usagi') {
      const cs = s.pend.cards;
      const toHand = a.k >= 0 ? cs[a.k] : null;
      const toScore = cs.find((c) => c !== toHand) || null;
      if (toHand) s.hands[p].push(toHand);
      let sc = null;
      if (toScore) {
        const m = mult(s, p);
        sc = Object.assign({}, toScore, { m, v: NUM[toScore.a] * m });
        if (toScore.r) s.redGone[toScore.o][toScore.a] = true;
        s.score[p].push(sc);
      }
      s.rv.usagi = { p, hand: toHand, score: sc };
      emit(s, { t: 'usagi', p, hand: toHand, score: sc, pts: sc ? sc.v : 0 });
      s.pend = null;
      s.phase = 'play';
      settle(s);
    }
    return {};
  }

  function reveal(s) {
    const rv = { round: s.round, oya: s.oya, double: s.double, played: s.played.map((x) => ({ p: x.p, c: x.c })), copy: null, tori: null };
    rv.eff = rv.played.map((x) => x.c.a);
    s.rv = rv;
    const j0 = judge(rv.played.map((x, i) => ({ p: x.p, a: rv.eff[i] })), s.hitsuji);
    rv.j0 = j0;
    emit(s, { t: 'reveal', cards: rv.played.map((x) => ({ p: x.p, c: x.c })), cancel: rv.played.filter((x, i) => j0.cancel[i]).map((x) => x.p), umaOn: j0.umaOn, buff: j0.buffOn ? s.hitsuji : -1 });
    rv.step = 0;
    nextSkill(s);
  }

  // 開いた後に選ぶ能力（酉・申）を、親から時計回り（出した順）に1人ずつ処理する。
  // 前の人の能力で場が変わるので（申が化けて相殺が増える・午に化けて封じる など）、毎回その時の場で判定し直す
  function nextSkill(s) {
    const rv = s.rv;
    for (let i = rv.step; i < rv.played.length; i++) {
      const j = judge(rv.played.map((x, k) => ({ p: x.p, a: rv.eff[k] })), s.hitsuji);
      rv.step = i + 1;
      if (!j.abil[i]) continue;
      if (rv.eff[i] === TORI && rv.played[i].c.a === TORI && s.prize.length && (s.deck.length || s.discard.length)) {
        // 山の1枚目をめくって見せ（酉の持ち主だけが選ぶ）、今の賞札とどちらにするかを選ぶ
        const nw = drawCard(s);
        if (nw) {
          s.phase = 'tori';
          s.pend = { type: 'tori', p: rv.played[i].p, nw, old: s.prize[s.prize.length - 1] };
          emit(s, { t: 'toriPeek', p: rv.played[i].p });
          return;
        }
      }
      if (rv.eff[i] === SARU && rv.played[i].c.a === SARU) {
        const opts = saruOpts(s, rv, i, j);
        if (opts.length) {
          s.phase = 'saru';
          s.pend = { type: 'saru', p: rv.played[i].p, opts };
          return;
        }
      }
    }
    afterSaru(s);
  }

  // 申が化けられる動物: 場のほかの札と賞札。丑・戌（能力が生きている）を出した人の札はまねできない。賞札の丑・戌はまねできる
  function saruOpts(s, rv, i, j) {
    const set = new Set();
    rv.played.forEach((x, k) => { if (k !== i && !(j && j.abil[k] && GUARD(rv.eff[k]))) set.add(rv.eff[k]); });
    s.prize.forEach((c) => set.add(c.a));
    set.delete(SARU);
    return [...set].sort((x, y) => x - y);
  }


  function afterSaru(s) {
    const rv = s.rv;
    const j = judge(rv.played.map((x, i) => ({ p: x.p, a: rv.eff[i] })), s.hitsuji);
    rv.j = j;
    const winP = j.win >= 0 ? rv.played[j.win].p : -1;
    emit(s, { t: 'judge', eff: rv.eff.slice(), cancel: rv.played.filter((x, i) => j.cancel[i]).map((x) => x.p), pw: rv.played.map((x, i) => ({ p: x.p, v: j.pw[i] })), win: winP, usagi: j.usagi, tie: j.tie, umaOn: j.umaOn });
    // 3人戦の卯: 相殺が起きたら山から2枚引き、手札と得点札に1枚ずつ（どちらにするかは卯の持ち主が選ぶ）
    if (s.n === 3 && j.usagi && winP >= 0) {
      const cards = [];
      for (let k = 0; k < 2; k++) { const c = drawCard(s); if (c) cards.push(c); }
      if (cards.length) {
        s.phase = 'usagi';
        s.pend = { type: 'usagi', p: winP, cards };
        emit(s, { t: 'usagiPeek', p: winP, n: cards.length });
        return;
      }
    }
    settle(s);
  }

  function settle(s) {
    const rv = s.rv, j = rv.j, pl = rv.played;
    const winP = j.win >= 0 ? pl[j.win].p : -1;
    const wa = winP >= 0 ? rv.eff[j.win] : -1;
    const wAbil = winP >= 0 && j.abil[j.win];
    const toDiscard = (c) => { s.discard.push(c); if (c.r) s.redGone[c.o][c.a] = true; };
    rv.prizeTaken = 0;
    if (winP >= 0) {
      const m = mult(s, winP);
      const tots = range(s.n).map((q) => total(s, q));
      // 戌: ひとりだけ最下位の時だけ（同点の最下位では働かない）
      const isLow = tots.every((t, q) => q === winP || tots[winP] < t);
      if (wAbil && wa === UMA) { const c = drawCard(s); if (c) { s.prize.push(c); emit(s, { t: 'uma', p: winP, c }); } }
      const got = s.prize.map((c) => Object.assign({}, c, { m, v: NUM[c.a] * m }));
      if (got.length) {
        s.prize.forEach((c) => { if (c.r) s.redGone[c.o][c.a] = true; });
        s.score[winP].push(...got);
        rv.prizeTaken = got.reduce((t, c) => t + c.v, 0);
        emit(s, { t: 'take', p: winP, cards: got, pts: rv.prizeTaken });
      }
      s.prize = [];
      s.carry = false;
      if (wAbil && wa === INU && isLow) {
        const c = drawCard(s);
        if (c) {
          const sc = Object.assign({}, c, { m, v: NUM[c.a] * m });
          if (c.r) s.redGone[c.o][c.a] = true;
          s.score[winP].push(sc);
          emit(s, { t: 'inu', p: winP, c: sc, pts: sc.v });
        }
      }
    } else {
      s.carry = s.prize.length > 0;
      emit(s, { t: 'carry', n: s.prize.length });
    }
    // 丑: 勝敗に関わらず +5 点（賞札の点が入った直後、札が動く前に受け取る 2026-11-28）
    pl.forEach((x, i) => {
      if (!j.abil[i] || rv.eff[i] !== USHI) return;
      const sc = { id: -1 - s.tok++, a: USHI, r: false, o: -1, m: 1, v: 5, tok: true };
      s.score[x.p].push(sc);
      emit(s, { t: 'ushi', p: x.p, c: sc, pts: 5 });
    });
    // 寅・辰（勝った人）と巳は、親から時計回り（出した順）に働く。丑・戌で守られている人は受けない
    // 親は点が2倍になる代わりに、受ける攻撃も2倍（2枚ずつ）
    const hits = (q) => (q === rv.oya ? 2 : 1);
    const others = (p0) => range(s.n - 1).map((k) => (p0 + k + 1) % s.n);
    pl.forEach((x, i) => {
      if (!j.abil[i]) return;
      const a = rv.eff[i];
      if (i === j.win && a === TORA) {
        others(winP).forEach((q) => {
          for (let k = 0; k < hits(q); k++) {
            if (immune(rv, j, q) || !s.hands[q].length) return;
            const c = s.hands[q].splice(rng.int(s, s.hands[q].length), 1)[0];
            toDiscard(c);
            emit(s, { t: 'tora', p: winP, q, c });
          }
        });
      }
      if (i === j.win && a === TATSU) {
        others(winP).forEach((q) => {
          for (let k = 0; k < hits(q); k++) {
            if (immune(rv, j, q) || !s.score[q].length) return;
            const c = s.score[q].splice(rng.int(s, s.score[q].length), 1)[0];
            const nc = Object.assign({}, c, { m: 1, v: NUM[c.a] }); // 倍率はかからない（動物の数字の点）
            s.score[winP].push(nc);
            emit(s, { t: 'tatsu', p: winP, q, c: nc, pts: c.v, gain: nc.v });
          }
        });
      }
      if (a === MI) {
        others(x.p).forEach((q) => {
          for (let k = 0; k < hits(q); k++) {
            if (immune(rv, j, q) || !s.hands[q].length) return;
            const c = s.hands[q].splice(rng.int(s, s.hands[q].length), 1)[0];
            s.hands[x.p].push(c);
            emit(s, { t: 'snake', p: x.p, q, c });
          }
        });
      }
    });
    // 札の戻し・捨て札。引くのは、相殺されずに負けた人だけ（相殺された人は捨てるだけ）
    const losers = [];
    pl.forEach((x, i) => {
      if (i === j.win) { s.hands[x.p].push(x.c); emit(s, { t: 'back', p: x.p, c: x.c }); return; }
      if (!j.cancel[i]) losers.push(x.p);
      toDiscard(x.c);
      emit(s, { t: 'discard', p: x.p, c: x.c });
    });
    losers.forEach((q) => {
      const c = drawCard(s);
      if (c) { s.hands[q].push(c); emit(s, { t: 'draw', p: q, c }); }
    });
    // 手札が0枚になった人は、山から1枚引く（親から時計回り）
    range(s.n).map((k) => (rv.oya + k) % s.n).forEach((q) => {
      if (s.hands[q].length) return;
      const c = drawCard(s);
      if (c) { s.hands[q].push(c); emit(s, { t: 'draw', p: q, c, why: 'empty' }); }
    });
    const h = {
      round: rv.round, oya: rv.oya, double: rv.double, played: pl.map((x) => ({ p: x.p, a: x.c.a, r: x.c.r })), eff: rv.eff.slice(),
      cancel: j.cancel.slice(), pw: j.pw.slice(), win: winP, winA: wa, usagi: j.usagi, tie: j.tie, umaOn: j.umaOn, buff: j.buffOn ? s.hitsuji : -1, umaOn0: rv.j0.umaOn, triple: j.triple,
      copy: rv.copy, tori: rv.tori ? { p: rv.tori.p, redraw: rv.tori.redraw } : null, prizeTaken: rv.prizeTaken,
      usagi3: rv.usagi ? { p: rv.usagi.p, pts: rv.usagi.score ? rv.usagi.score.v : 0 } : null,
    };
    s.history.push(h);
    s.played = [];
    s.rv = null;
    s.pend = null;
    s.round++;
    // 未で勝った人は、次の局に効果が出る
    s.hitsuji = (wAbil || (winP >= 0 && j.umaOff[j.win])) && wa === HITSUJI ? winP : -1;
    // 最終局だけが倍の局（同じ動物が3枚以上出た次の局の倍は、2026-11-25 にやめた）
    s.double = s.round === s.rounds - 1;
    if (s.round >= s.rounds) { s.over = true; s.phase = 'over'; emit(s, { t: 'end' }); }
    else startRound(s);
  }

  function result(s) {
    const scores = range(s.n).map((p) => total(s, p));
    const mx = Math.max(...scores);
    return { winners: scores.map((v, i) => (v === mx ? i : -1)).filter((i) => i >= 0), scores };
  }

  // ---- CPU ----
  // 手元に残す価値の目安（残り局が多いほど重い）
  const KEEP = [1.3, 1.4, 1.6, 1.7, 1.6, 1.6, 1.8, 1.6, 2.1, 2.0, 2.3, 2.7];
  const AVGK = KEEP.reduce((a, b) => a + b, 0) / 12;
  const TEMP = 3; // CPUの手のばらけ具合（0でいつも一番の手）

  // 局の結果のおおよその損得（点・手札の枚数）
  function quickEval(s, pl, j, pv) {
    const n = s.n;
    const pts = range(n).map(() => 0), cards = range(n).map(() => 0), kept = {};
    pl.forEach((x, i) => { if (j.cancel[i]) cards[x.p] -= 1; }); // 相殺されると引けない
    const winP = j.win >= 0 ? pl[j.win].p : -1;
    const tots = range(n).map((q) => total(s, q));
    const guarded = (q) => pl.some((x, i) => x.p === q && j.abil[i] && GUARD(x.a));
    if (winP >= 0) {
      const m = mult(s, winP);
      const wa = pl[j.win].a, ab = j.abil[j.win];
      kept[winP] = true;
      let v = pv;
      if (ab && wa === UMA) v += 6.5;
      if ((ab || j.umaOff[j.win]) && wa === HITSUJI && s.round < s.rounds - 1) pts[winP] += 4;
      if (n === 3 && j.usagi) { pts[winP] += 7 * m; cards[winP] += 1; } // 3人戦の卯: 2枚もらう
      pts[winP] += v * m;
      if (ab && wa === INU && tots[winP] <= Math.min(...tots)) pts[winP] += 6.5 * m;
      if (ab && wa === TORA) range(n).forEach((q) => { if (q !== winP && !guarded(q)) cards[q] -= (q === s.oya ? 2 : 1); });
      if (ab && wa === TATSU) range(n).forEach((q) => { if (q === winP || !s.score[q].length || guarded(q)) return; const g = tots[q] / s.score[q].length * Math.min(s.score[q].length, q === s.oya ? 2 : 1); pts[q] -= g; pts[winP] += g * 0.6; });
    }
    pl.forEach((x, i) => {
      if (!j.abil[i]) return;
      if (x.a === MI) pl.forEach((y) => { if (y.p !== x.p && !guarded(y.p)) { const h = y.p === s.oya ? 2 : 1; cards[y.p] -= h; cards[x.p] += h; } });
      if (x.a === USHI) pts[x.p] += 5;
    });
    return { pts, cards, kept, winP };
  }

  function utility(s, p, ev, myCard, left) {
    const f = Math.min(1, left / 4);
    let oppMax = -1e9, oppSum = 0;
    for (let q = 0; q < s.n; q++) if (q !== p) { oppMax = Math.max(oppMax, ev.pts[q]); oppSum += ev.pts[q]; }
    let u = ev.pts[p] - 0.45 * oppMax - 0.12 * oppSum + ev.cards[p] * 1.6 * f;
    if (!ev.kept[p] && myCard != null) u -= (KEEP[myCard] - AVGK) * f + (myCard === USHI ? 0 : 0);
    if (ev.kept[p] && myCard != null) u += 0.3 * f;
    return u;
  }

  // 申の持ち主が選ぶ（全員の札が見えている前提）
  function bestSaru(s, pl, si, opts, pv, left) {
    let best = -1, bu = -1e9;
    [-1].concat(opts).forEach((a) => {
      const q = pl.map((x, i) => (i === si && a >= 0 ? { p: x.p, a } : x));
      const j = judge(q, s.hitsuji);
      const u = utility(s, pl[si].p, quickEval(s, q, j, pv), SARU, left);
      if (u > bu + 1e-9) { bu = u; best = a; }
    });
    return best;
  }

  // 相手の出す札の読み: 賞が大きいほど強い札。これまでによく出た動物ほど出やすい（公開情報）
  function guessPlay(rs, cards, pv, m, freq) {
    if (rng.next(rs) < 0.2) return cards[rng.int(rs, cards.length)];
    const want = Math.max(0.15, Math.min(1, 0.55 + (pv * m - 6.5) / 16));
    let tot = 0;
    const w = cards.map((c) => { const v = Math.exp(-3 * Math.abs(NUM[c.a] / 12 - want)) * Math.sqrt(freq[c.a]); tot += v; return v; });
    let r = rng.next(rs) * tot;
    for (let k = 0; k < cards.length; k++) { r -= w[k]; if (r <= 0) return cards[k]; }
    return cards[cards.length - 1];
  }

  function cpuPlay(s, p, opt) {
    const hand = s.hands[p];
    const rs = { rs: (s.rs ^ (s.round * 7919) ^ (p * 104729) ^ (s.played.length * 31) ^ (opt.salt || 0)) | 0 };
    // 赤札は、だれが持っているか全員に見えている（公開情報）。見えないのは、ほかの人の手札の黄札と山の順番だけ
    const known = new Set();
    hand.forEach((c) => known.add(c.id));
    s.discard.forEach((c) => known.add(c.id));
    s.prize.forEach((c) => known.add(c.id));
    s.score.forEach((sc) => sc.forEach((c) => known.add(c.id)));
    const pool = s.cards.filter((c) => !c.r && !known.has(c.id));
    const pv = prizeValue(s);
    const left = s.rounds - s.round - 1;
    const others = s.order.filter((q) => q !== p);
    const reds = {};
    others.forEach((q) => {
      const pd = s.played.find((x) => x.p === q); // 伏せて出した札も、赤か黄かは見えている（どの赤札かは分からない）
      reds[q] = s.hands[q].filter((c) => c.r).concat(pd && pd.c.r ? [pd.c] : []);
    });
    const freq = Array(12).fill(2);
    s.history.forEach((h) => h.played.forEach((x) => { if (x.p !== p) freq[x.a] += 1; }));
    const SAMPLES = opt.samples || 24;
    const pd0 = (q) => s.played.find((x) => x.p === q);
    const cand = [];
    const seen = {};
    hand.forEach((c, i) => { if (!seen[c.a]) { seen[c.a] = 1; cand.push(i); } });
    const sc = cand.map(() => 0);
    for (let t = 0; t < SAMPLES; t++) {
      const guess = {};
      // 伏せて出した札の色は見えているので、赤なら見えている赤札の中から、黄なら黄札の中から推測する
      others.forEach((q) => { const pd = pd0(q); guess[q] = pd ? (pd.c.r ? reds[q].slice() : []) : reds[q].slice(); });
      const bag = rng.shuffle(rs, pool);
      let bi = 0;
      others.forEach((q) => {
        const cs = guess[q].slice();
        const yel = pd0(q) ? (pd0(q).c.r ? 0 : 1) : s.hands[q].length - reds[q].length;
        for (let y = 0; y < yel && bi < bag.length; y++) cs.push(bag[bi++]);
        guess[q] = cs.length ? guessPlay(rs, cs, pv, mult(s, q), freq) : { a: INO };
      });
      cand.forEach((hi, ci) => {
        const a = hand[hi].a;
        const pl = s.order.map((q) => ({ p: q, a: q === p ? a : guess[q].a }));
        const j0 = judge(pl, s.hitsuji);
        const si = pl.findIndex((x, i) => x.a === SARU && j0.abil[i]);
        let q = pl;
        if (si >= 0) {
          const set = new Set();
          pl.forEach((x, i) => { if (i !== si && !(j0.abil[i] && GUARD(x.a))) set.add(x.a); });
          s.prize.forEach((c) => set.add(c.a));
          set.delete(SARU);
          const b = bestSaru(s, pl, si, [...set], pv, left);
          if (b >= 0) q = pl.map((x, i) => (i === si ? { p: x.p, a: b } : x));
        }
        const j = q === pl ? j0 : judge(q, s.hitsuji);
        sc[ci] += utility(s, p, quickEval(s, q, j, pv), a, left);
      });
    }
    let best = 0;
    cand.forEach((hi, ci) => {
      if (opt.noise) sc[ci] += (rng.next(rs) - 0.5) * opt.noise * SAMPLES;
      if (sc[ci] > sc[best]) best = ci;
    });
    // 毎回いちばん良い1手だけだと、全員が同じ札（亥・戌など）に集まりやすい。
    // 点の近い手の中から、良い手ほど選ばれやすいように、くじで選ぶ
    const T = opt.temp == null ? TEMP : opt.temp;
    if (T > 0) {
      const avg = sc.map((v) => v / SAMPLES), top = avg[best];
      const w = avg.map((v) => (top - v <= T * 3 ? Math.exp((v - top) / T) : 0));
      let r = rng.next(rs) * w.reduce((a, b) => a + b, 0);
      for (let ci = 0; ci < w.length; ci++) { r -= w[ci]; if (w[ci] > 0 && r <= 0) return { type: 'play', i: cand[ci] }; }
    }
    return { type: 'play', i: cand[best] };
  }

  // CPU の強さ: easy（読みが浅く、迷いが大きい）・normal・strong（読みが深く、迷いが小さい）
  const LEVEL = {
    easy: { samples: 6, temp: 9, noise: 2 },
    normal: { samples: 24, temp: TEMP },
    strong: { samples: 64, temp: 0.8 },
  };

  function cpu(s, p, opt) {
    opt = Object.assign({}, opt && opt.level ? LEVEL[opt.level] || {} : {}, opt || {});
    const L = legal(s, p);
    if (L.length <= 1) return L[0];
    const rv = s.rv;
    const left = s.rounds - s.round - 1;
    if (s.phase === 'tori') {
      // めくった札と今の賞札を見比べる。自分が勝ちそうなら大きい方、ほかの人が勝ちそうなら小さい方
      const pl = rv.played.map((x, i) => ({ p: x.p, a: rv.eff[i] }));
      const j = judge(pl, s.hitsuji);
      const wp = j.win >= 0 ? pl[j.win].p : -1;
      const old = NUM[s.pend.old.a], nw = NUM[s.pend.nw.a];
      const redraw = wp === p ? nw > old : wp >= 0 ? nw < old : nw > old;
      return { type: 'tori', redraw };
    }
    if (s.phase === 'saru') {
      const pl = rv.played.map((x, i) => ({ p: x.p, a: rv.eff[i] }));
      const si = pl.findIndex((x) => x.p === p);
      return { type: 'saru', a: bestSaru(s, pl, si, s.pend.opts, prizeValue(s), left) };
    }
    if (s.phase === 'usagi') {
      // 数字の大きい方を得点札に、小さい方を手札に
      const cs = s.pend.cards;
      if (cs.length < 2) return { type: 'usagi', k: -1 };
      return { type: 'usagi', k: NUM[cs[0].a] <= NUM[cs[1].a] ? 0 : 1 };
    }
    if (s.phase === 'target') {
      let b = s.pend.opts[0];
      s.pend.opts.forEach((q) => {
        const tq = total(s, q), tb = total(s, b);
        if (tq > tb || (tq === tb && s.hands[q].length > s.hands[b].length)) b = q;
      });
      return { type: 'target', q: b };
    }
    return cpuPlay(s, p, opt);
  }

  return {
    name: '十二宴', N, ROUNDS, COPIES, NUM, HINT, hint, roundsFor, A: { NE, USHI, TORA, USAGI, TATSU, MI, UMA, HITSUJI, SARU, TORI, INU, INO },
    create, current, over, legal, apply, result, cpu, judge, total, prizeValue, mult, drawCard,
  };
});
