/* 十二宴（もと 案1 十二支の宴） 画面（麻雀卓のように4方向。札の動きで結果を見せる） */
(function () {
  const G = Game1, A = JArt, NUM = G.NUM, KJ = A.KANJI;
  const app = document.getElementById('app');
  const fx = document.getElementById('fx');
  const XSVG = '<svg class="xm" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 2l6 6M8 2l-6 6"/></svg>';
  const IC = {
    help: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01"/></svg>',
    close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    fast: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6l7 6-7 6zM13 6l7 6-7 6z"/></svg>',
    pen: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1-4.5L15.5 5a2.1 2.1 0 0 1 3 3L8 18.5z"/><path d="M13.5 7l3 3"/></svg>',
    me: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20.5c.8-4 3.8-6.2 7.5-6.2s6.7 2.2 7.5 6.2"/></svg>',
    rec: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="3.5" width="14" height="17" rx="2"/><path d="M8.5 8h7M8.5 12h7M8.5 16h4"/></svg>',
  };
  const MINIBACK = '<i class="mb"></i>';
  const CUP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h18l-1.6 3.6a8 8 0 0 1-14.8 0z"/><path d="M12 16.5v2.5M8.5 20.5h7"/><path d="M8 6.2c.9-.9 1.8.9 2.7 0s1.8.9 2.7 0 1.8.9 2.7 0"/></svg>';

  let s = null;
  // 自分（P0）対 CPU。人数（3〜5人）と CPU の強さは、この端末に覚えておく
  let cfg = { n: 4, lv: 'normal', cpu: [false, true, true, true] };
  try {
    const n0 = +localStorage.getItem('juunien.n');
    if (n0 === 3 || n0 === 5) cfg.n = n0;
    const lv0 = localStorage.getItem('juunien.lv');
    if (lv0 === 'easy' || lv0 === 'strong') cfg.lv = lv0;
  } catch (e) { /* 覚えられなくても動く */ }
  let viewer = 0, lastShown = -1, gen = 0, evi = 0, D = null, SPD = 1;
  let sel = null, uiCur = -1, picking = null, playFrom = null, busy = false;
  try { SPD = +localStorage.getItem('juunien.spd') === 2 ? 2 : 1; } catch (e) { SPD = 1; }

  const PACE = 0.72; // 全体の速さ（小さいほど速い）
  const wait = (ms) => new Promise((r) => setTimeout(r, ms * PACE / SPD));
  const humans = () => cfg.cpu.filter((c) => !c).length;
  const range = (n) => Array.from({ length: n }, (_, i) => i);
  const NP = () => (s ? s.n : cfg.n);
  const rel = (p) => (p - viewer + NP()) % NP();
  // 席の場所: 0 下・1 左・2 上・3 右・4 左上・5 右上（人数ごとの並び）
  const LAYOUT = { 3: [0, 1, 3], 4: [0, 1, 2, 3], 5: [0, 1, 4, 5, 3] };
  const ROTP = [0, 90, 180, -90, 180, 180];
  const posOf = (p) => LAYOUT[NP()][rel(p)];
  const rotOf = (p) => ROTP[posOf(p)];
  // 名前（自分の名前は自由に打てるので、画面に出す前に必ず文字として扱う）
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const NAME_MAX = 8;
  let myName = 'あなた';
  try { const v = localStorage.getItem('juunien.name'); if (v && v.trim()) myName = Array.from(v.trim()).slice(0, NAME_MAX).join(""); } catch (e) { /* 既定の名前のまま */ }
  const nameOf = (p) => (p === 0 ? myName : 'CPU' + p);
  const pname = (p) => esc(nameOf(p));
  // 戦績の中の人の見分け方（自分は me、CPU は席ごとに cpu1〜cpu4）
  const pidOf = (p) => (p === 0 ? 'me' : 'cpu' + p);
  const nameOfId = (id) => (id === 'me' ? myName : /^cpu[1-4]$/.test(String(id)) ? 'CPU' + String(id).slice(3) : String(id));
  const $ = (q) => document.querySelector(q);

  // ---- 演出の切りかえ（ふつう／もりもり）と音 ----
  // ふつう: 今までと同じ動き。もりもり: 下の「演出もりもり」の動きを足す。音はどちらでも鳴らす
  let FX = 'mori';
  try { FX = localStorage.getItem('juunien.fx') === 'normal' ? 'normal' : 'mori'; } catch (e) { FX = 'mori'; }
  const MORI = () => FX === 'mori';
  let RM = false; // 動きを減らす設定（揺れ・点滅を弱める）
  try { RM = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { RM = false; }
  function snd(n) { try { window.JSound && JSound.play(n); } catch (e) { /* 音が鳴らなくても進む */ } }
  let sOnce = {}; // 能力の音は1局に1回
  function snd1(n) { if (sOnce[n]) return; sOnce[n] = 1; snd(n); }
  // 確かめ用の入口（?demo=1 で CPU だけで自動で進む。普段は使わない）
  let QS = null;
  try { QS = new URLSearchParams(location.search); } catch (e) { QS = null; }
  const DEMO = !!(QS && QS.get('demo') === '1');
  if (DEMO) {
    if (QS.get('fx')) FX = QS.get('fx') === 'normal' ? 'normal' : 'mori';
    if (QS.get('spd')) SPD = +QS.get('spd') === 2 ? 2 : 1;
    if (+QS.get('slow') > 1) SPD = 1 / +QS.get('slow'); // 撮影用にゆっくり
  }

  // ---- 札 ----
  function cardH(c, o) {
    o = o || {};
    if (!c) return '<div class="cd back' + (o.back ? ' ' + o.back : '') + '">' + A.backSvg() + '</div>';
    const cp = o.copy != null && o.copy >= 0;
    const a = cp ? o.copy : c.a;
    return '<div class="cd ' + (c.r ? 'red' : 'yel') + (o.cls ? ' ' + o.cls : '') + '" data-a="' + a + '">' + A.svg(a) +
      '<i class="num"><b>' + NUM[a] + '</b></i><i class="kj">' + KJ[a] + '</i>' +
      (cp ? '<i class="cp">' + A.svg(8, 'cpi') + '</i>' : '') + (o.x ? XSVG : '') + '</div>';
  }

  // ---- 表示用の状態（札の動きに合わせて少しずつ進める） ----
  function syncD() {
    const rv = s.rv;
    D = {
      round: s.round, oya: s.oya, double: s.double, carry: s.carry && !rv, buff: s.hitsuji,
      deckN: s.deck.length, disc: { top: s.discard[s.discard.length - 1] || null, n: s.discard.length },
      prize: s.prize.slice(),
      seats: range(s.n).map((p) => ({ score: G.total(s, p), hand: s.hands[p].length, yel: s.hands[p].filter((c) => !c.r).length })),
      slots: range(s.n).map(() => null),
    };
    if (rv) {
      const j = rv.j || rv.j0;
      rv.played.forEach((x, i) => {
        D.slots[x.p] = { c: x.c, face: true, x: j.cancel[i], copy: rv.copy && rv.copy.p === x.p ? rv.copy.a : -1, pw: rv.j ? j.pw[i] : null, win: rv.j ? j.win === i : false };
      });
    } else s.played.forEach((x) => { D.slots[x.p] = { c: x.c, face: false }; D.seats[x.p].hand++; if (!x.c.r) D.seats[x.p].yel++; }); // 伏せた札は開くまで手札に数える
    if (s.over && s.history.length) D.carry = false;
  }

  // ---- 卓 ----
  function boardH() {
    let h = '';
    h += '<div class="deck" id="deck">' + (D.deckN ? cardH(null) : '<div class="cd empty"></div>') + '<i class="cnt">' + D.deckN + '</i></div>';
    h += '<div class="disc" id="disc">' + (D.disc.top ? cardH(D.disc.top) : '<div class="cd empty"></div>') + '<i class="cnt">' + D.disc.n + '</i></div>';
    const pv = D.prize.reduce((t, c) => t + NUM[c.a], 0);
    h += '<div class="mid" id="mid"><div class="prize" style="--k:' + D.prize.length + '">' +
      D.prize.map((c, i) => '<div class="pz" style="--i:' + i + '">' + cardH(c) + '</div>').join('') + '</div>' +
      '<div class="pv">' + (D.prize.length ? '<b>' + pv + '</b>' : '') + (D.double ? '<i class="seal gold">倍</i>' : '') + '</div>' +
      (D.carry ? '<div class="carry">持ち越し</div>' : '') + '</div>';
    for (let p = 0; p < s.n; p++) {
      const r = posOf(p);
      const cur = uiCur === p;
      const pk = picking && picking.includes(p);
      h += '<div class="seat s' + r + (cur ? ' cur' : '') + (pk ? ' pick' : '') + (cfg.cpu[p] ? ' cpu' : '') + '" data-p="' + p + '">' +
        '<div class="nm"><span class="nn">' + pname(p) + '</span>' + (D.oya === p ? '<i class="seal">親</i>' : '') + (D.buff === p ? '<i class="seal sheep">未</i>' : '') + '</div>' +
        '<div class="pt">' + D.seats[p].score + '</div><div class="hc"><span class="yc"><i class="rb"></i>' + (D.seats[p].hand - D.seats[p].yel) + '</span><span class="yc"><i class="yb"></i>' + D.seats[p].yel + '</span></div></div>';
      const sl = D.slots[p];
      let inner;
      if (!sl) inner = '<div class="cd empty' + (cur ? ' think' : '') + '"></div>';
      else if (!sl.face) inner = cardH(null, { back: sl.c && sl.c.r ? 'rb' : 'yb' });
      else inner = cardH(sl.c, { copy: sl.copy, x: sl.x, cls: (sl.win ? 'win' : '') + (sl.x ? ' dead' : '') });
      h += '<div class="slot t' + r + '" data-slot="' + p + '">' + inner + '</div>';
      if (sl && sl.face && sl.pw != null) h += '<i class="pwb b' + r + (sl.win ? ' w' : '') + '">' + sl.pw + '</i>';
    }
    return h;
  }

  function renderBoard() {
    const b = $('#board');
    if (!b) return;
    b.innerHTML = boardH() + '<i class="rdb"><b>' + Math.min(D.round + 1, s.rounds) + '</b>/' + s.rounds + '</i>';
  }

  // ---- 手札 ----
  function handVisible() {
    if (!s || s.over) return false;
    if (humans() === 0) return true;
    if (cfg.cpu[viewer]) return false;
    if (humans() === 1) return true;
    return G.current(s) === viewer && lastShown === viewer; // 人が2人以上: 自分の番の間だけ見せる
  }
  function canPlay() { return !busy && s && !s.over && s.phase === 'play' && G.current(s) === viewer && !cfg.cpu[viewer]; }

  // 画面の割り付け: 盤は画面の幅いっぱい（前のまま）。手札の場所は、いつも3段分の高さを取っておき、
  // 札の枚数が変わっても盤・説明の枠・手札の場所が動かないようにする（札の大きさ・並び方は前のまま）
  const GAPX = 5, GAPY = 6, HPAD = 10, CARD_H = 1.4;
  function fitLayout(cols) {
    const g = $('.game'), el = $('#hand'), bar = $('.bar'), tp = $('#tip'), bd = $('#board');
    if (!g || !el || !bar || !tp || !bd) return;
    const cs = getComputedStyle(g);
    const W = g.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const avail = g.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - bar.offsetHeight - tp.offsetHeight - bd.offsetHeight - 2;
    const w6 = Math.min(68, (W - GAPX * 5) / 6); // 1段6枚の時の札の幅（横いっぱい・前と同じ）
    const cw = Math.min(68, (W - GAPX * (cols - 1)) / cols); // 7枚・8枚の段は自動で小さく
    const need = HPAD + 3 * w6 * CARD_H + GAPY * 2; // 3段分
    el.style.setProperty('--cols', cols);
    el.style.setProperty('--cw', Math.floor(cw) + 'px');
    el.style.height = Math.floor(Math.min(need, avail + parseFloat(cs.paddingBottom))) + 'px'; // 足りない時は下の余白まで使う
  }

  function renderHand() {
    const el = $('#hand');
    if (!el) return;
    if (!handVisible()) { el.innerHTML = ''; fitLayout(6); return; }
    const hand = s.hands[viewer];
    const idx = hand.map((c, i) => i).sort((x, y) => (hand[x].a - hand[y].a) || (hand[y].r - hand[x].r));
    const cols = Math.min(8, Math.max(6, Math.ceil(hand.length / 2))); // 1段は8枚まで。それ以上は3段目へ
    fitLayout(cols);
    el.innerHTML = idx.map((i) => '<button class="hb' + (sel === i ? ' sel' : '') + '" data-i="' + i + '" aria-label="' + KJ[hand[i].a] + '">' + cardH(hand[i]) + '</button>').join('');
    el.classList.toggle('live', canPlay());
  }

  function tip(a, extra) {
    const t = $('#tip');
    if (!t) return;
    if (a == null) { t.innerHTML = '<span class="tx"></span>' + (extra || ''); return; }
    t.innerHTML = '<span class="tx"><b>' + KJ[a] + '<i class="nb">' + NUM[a] + '</i></b><span class="sk">' + G.hint(a, NP()).split('\n').map((l) => '<span class="ln">' + l + '</span>').join('') + '</span></span>' + (extra || '');
  }

  // ---- 動き ----
  const cardW = () => { const b = $('#board'); return b ? b.clientWidth * 0.13 : 50; };
  function rectOf(x) {
    if (x && typeof x === 'object' && !x.getBoundingClientRect && x.width != null) return x; // 取ってある位置
    const el = typeof x === 'string' ? $(x) : x;
    return el ? el.getBoundingClientRect() : null;
  }
  const isCard = (r) => r && Math.abs(r.width - r.height) > 2;
  async function flight(f) {
    const a = f.from, b = f.to;
    if (!a || !b) return;
    const W = cardW(), H = W * 1.4;
    const el = document.createElement('div');
    el.className = 'fly';
    el.style.width = W + 'px';
    el.innerHTML = f.html;
    const cx0 = a.left + a.width / 2, cy0 = a.top + a.height / 2, cx1 = b.left + b.width / 2, cy1 = b.top + b.height / 2;
    const s0 = f.s0 || (isCard(a) ? Math.min(a.width, a.height) / W : 0.45);
    const s1 = f.s1 || (isCard(b) && !f.seat ? Math.min(b.width, b.height) / W : 0.45);
    el.style.left = (cx0 - W / 2) + 'px';
    el.style.top = (cy0 - H / 2) + 'px';
    el.style.transform = 'rotate(' + (f.r0 || 0) + 'deg) scale(' + s0 + ')';
    fx.appendChild(el);
    el.getBoundingClientRect();
    const d = (f.d || 420) * PACE / SPD;
    el.style.transition = 'transform ' + d + 'ms cubic-bezier(.35,.8,.3,1), opacity ' + d + 'ms';
    el.style.transform = 'translate(' + (cx1 - cx0) + 'px,' + (cy1 - cy0) + 'px) rotate(' + (f.r1 || 0) + 'deg) scale(' + s1 + ')';
    if (f.fade) el.style.opacity = '0.2';
    await wait(f.d || 420);
    el.remove();
  }
  function floatTxt(p, txt, neg, html) {
    const r = rectOf('.seat[data-p="' + p + '"]');
    if (!r) return;
    const el = document.createElement('div');
    el.className = 'ftx' + (neg ? ' neg' : '') + (html ? ' bt' : '');
    if (html) el.innerHTML = html; else el.textContent = txt;
    el.style.left = (r.left + r.width / 2) + 'px';
    el.style.top = (r.top + r.height / 2) + 'px';
    el.style.animationDuration = (1100 / SPD) + 'ms';
    fx.appendChild(el);
    setTimeout(() => el.remove(), 1200 / SPD);
  }
  function addCls(q, cls, all) {
    const els = all ? document.querySelectorAll(q) : [$(q)];
    els.forEach((el) => { if (el) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); el.style.animationDuration = ''; } });
  }
  // 丑の +5: 牛乳の哺乳瓶
  const BOTTLE = '<svg class="bottle" viewBox="0 6 40 58" aria-hidden="true">' +
    '<path d="M17 14c0-3.2 1.4-5.6 3-5.6s3 2.4 3 5.6z" fill="#cfcac1" stroke="#8a8378" stroke-width="1.4" stroke-linejoin="round"/>' +
    '<rect x="11.5" y="13" width="17" height="6.5" rx="2" fill="#dedad2" stroke="#8a8378" stroke-width="1.4"/>' +
    '<path d="M12.5 19.5h15v2c3 2 4.5 4.5 4.5 7.5v27a5 5 0 0 1-5 5H13a5 5 0 0 1-5-5V29c0-3 1.5-5.5 4.5-7.5z" fill="#eef4f7" stroke="#6f6a62" stroke-width="1.5" stroke-linejoin="round"/>' +
    '<path d="M8.9 30c3.7-2 7.4 1.6 11.1 0s7.4-2 11.1 0V56a4.2 4.2 0 0 1-4.2 4.2H13.1A4.2 4.2 0 0 1 8.9 56z" fill="#fffefa"/>' +
    '<text x="20" y="42" text-anchor="middle" font-size="7.2" font-weight="bold" letter-spacing=".4" fill="#7fa0b4" font-family="Arial, Helvetica, sans-serif">MILK</text></svg>';
  const tokH = (v) => '<div class="tok5">' + BOTTLE + '<b>+' + v + '</b></div>';
  const seatQ = (p) => '.seat[data-p="' + p + '"]';
  const slotQ = (p) => '.slot[data-slot="' + p + '"] .cd';
  const handTarget = (p) => (p === viewer && handVisible() ? '#hand' : seatQ(p));

  // 位置を先に取ってから表示を進め、新しい位置へ札を飛ばす
  async function moves(list) {
    const fl = list.map((m) => ({ m, from: rectOf(m.src) }));
    list.forEach((m) => m.mut && m.mut());
    renderBoard();
    const hidden = [];
    fl.forEach((f) => {
      const el = f.m.hold ? $(f.m.dst) : null;
      if (el) { el.classList.add('hold'); hidden.push(el); }
      f.to = rectOf(f.m.dst);
    });
    await Promise.all(fl.map((f, k) => wait(k * 90).then(() => flight({ from: f.from, to: f.to, html: f.m.html, r0: f.m.r0, r1: f.m.r1, seat: f.m.seat, d: f.m.d, s1: f.m.s1 }))));
    hidden.forEach((el) => { if (el.isConnected) el.classList.remove('hold'); });
    list.forEach((m) => m.after && m.after());
  }

  // ---- 演出もりもり（FX が 'mori' の時だけ使う） ----
  const AN = G.A;
  const T = (ms) => ms * PACE / SPD; // 早送りに合わせた実際の長さ
  const ctr = (r) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
  const ptR = (x, y) => ({ left: x - 1, top: y - 1, width: 2, height: 2 });
  const MS = {
    claw: '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M9 5l9 30M18 3l7 32M27 5l5 28"/></svg>',
    bolt: '<svg viewBox="0 0 40 60" aria-hidden="true"><path d="M25 2L7 33h12l-6 25 21-36H22z"/></svg>',
    hoof: '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M10 35V19a10 10 0 0 1 20 0v16"/><path d="M6 35h8M26 35h8M14 22h.01M26 22h.01M20 12h.01"/></svg>',
    cloud: '<svg viewBox="0 0 64 40" aria-hidden="true"><path d="M15 34a9 9 0 0 1-1-18 13 13 0 0 1 24-5 11 11 0 0 1 14 11 7 7 0 0 1-1 12z"/></svg>',
    shield: '<svg viewBox="0 0 40 44" aria-hidden="true"><path d="M20 3l15 6v12c0 10-7 17-15 20C12 38 5 31 5 21V9z"/><path d="M13 21l5 5 9-10"/></svg>',
    feather: '<svg viewBox="0 0 20 40" aria-hidden="true"><path d="M10 38V5M10 5c8 6 8 20 0 27C2 25 2 11 10 5M10 13l4-3M10 19l4-3M10 25l4-3M10 13l-4-3M10 19l-4-3M10 25l-4-3"/></svg>',
    star: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 1l2 7 7 2-7 2-2 7-2-7-7-2 7-2z"/></svg>',
    dash: '<svg viewBox="0 0 60 30" aria-hidden="true"><path d="M4 6h30M12 15h44M4 24h30"/></svg>',
  };
  // 演出用の要素を、ある位置の真ん中に置く。終わったら消す
  function fxAt(r, cls, html, dur, size) {
    if (!r || !fx) return null;
    const el = document.createElement('div');
    el.className = 'mfx ' + cls;
    const c = ctr(r);
    const w = size != null ? size : Math.max(r.width, r.height);
    el.style.left = (c.x - w / 2) + 'px';
    el.style.top = (c.y - w / 2) + 'px';
    el.style.width = w + 'px';
    el.style.height = w + 'px';
    el.style.setProperty('--d', T(dur) + 'ms');
    if (html) el.innerHTML = html;
    fx.appendChild(el);
    setTimeout(() => el.remove(), T(dur) + 80);
    return el;
  }
  // 要素に演出の class を一度だけ付ける（長さは早送りに合わせる）
  function fxCls(q, cls, dur) {
    const els = typeof q === 'string' ? Array.from(document.querySelectorAll(q)) : (q ? [q] : []);
    els.forEach((el) => {
      el.classList.remove(cls);
      void el.offsetWidth;
      el.style.setProperty('--d', T(dur) + 'ms');
      el.classList.add(cls);
      setTimeout(() => el.classList.remove(cls), T(dur) + 40);
    });
  }
  function shake(px) {
    if (RM) return;
    const b = $('#board');
    if (!b) return;
    b.style.setProperty('--amp', px + 'px');
    fxCls(b, 'mshake', 420);
  }
  function flash(cls) { if (RM) return; const b = $('#board'); if (!b) return; fxAt(b.getBoundingClientRect(), 'mflash ' + (cls || ''), '', 420); }
  // 火花（数は少なめ）
  function sparks(r, n, col) {
    if (!r) return;
    n = RM ? Math.ceil(n / 2) : n;
    let h = '';
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + Math.random() * 0.6, d = 26 + Math.random() * 30;
      h += '<i style="--x:' + (Math.cos(a) * d).toFixed(0) + 'px;--y:' + (Math.sin(a) * d).toFixed(0) + 'px"></i>';
    }
    fxAt(r, 'mspk' + (col ? ' ' + col : ''), h, 620, 10);
  }
  // 煙
  function smoke(r, big) {
    if (!r) return;
    let h = '';
    const n = big ? 6 : 4;
    for (let k = 0; k < n; k++) h += '<i style="--x:' + ((Math.random() - 0.5) * 40).toFixed(0) + '%;--y:' + ((Math.random() - 0.5) * 40).toFixed(0) + '%;animation-delay:calc(var(--d) * ' + (k * 0.06).toFixed(2) + ')"></i>';
    fxAt(r, 'msmoke' + (big ? ' big' : ''), h, big ? 760 : 900);
  }
  function popTxt(r, txt, cls) {
    if (!r) return;
    const el = fxAt(r, 'mpop ' + (cls || ''), '', 900, 10);
    if (el) el.setAttribute('data-t', txt);
  }
  function ring(r) {
    if (!r) return;
    fxAt(r, 'mring', '<i></i><i></i>', 900, Math.max(r.width, r.height) * 1.1);
  }
  // 位置と大きさを決めて札を写した要素を作る（ぶつかる・跳ねる動きに使う）
  function ghost(p) {
    const r = rectOf(slotQ(p));
    const sl = D.slots[p];
    if (!r || !sl) return null;
    const W = cardW(), H = W * 1.4, c = ctr(r);
    const el = document.createElement('div');
    el.className = 'fly';
    el.style.width = W + 'px';
    el.style.left = (c.x - W / 2) + 'px';
    el.style.top = (c.y - H / 2) + 'px';
    el.innerHTML = cardH(sl.c, { copy: sl.copy });
    const base = 'rotate(' + rotOf(p) + 'deg) scale(' + (Math.min(r.width, r.height) / W) + ')';
    el.style.transform = base;
    fx.appendChild(el);
    return { el, c, base, r };
  }

  // 1枚ずつ順にめくって光る。強い札は卓が揺れる
  async function moriReveal(e) {
    for (let k = 0; k < e.cards.length; k++) {
      const x = e.cards[k];
      const sl = $('.slot[data-slot="' + x.p + '"]');
      if (sl) {
        sl.innerHTML = cardH(x.c);
        fxCls(sl.firstChild, 'mflip', 480);
      }
      snd('card_flip');
      const v = NUM[x.c.a];
      if (v >= 10 && sl) {
        shake(v - 7);
        if (v === 12) sparks(rectOf(sl.firstChild), 8);
      }
      await wait(k === e.cards.length - 1 ? 560 : 330);
    }
    renderBoard();
  }

  // 相殺: 同じ動物どうしがぶつかって火花、煙で暗くなる
  async function moriClash(ps) {
    const groups = {};
    ps.forEach((p) => { const sl = D.slots[p]; if (!sl) return; const a = sl.c.a; (groups[a] = groups[a] || []).push(p); });
    const gs = [];
    Object.keys(groups).forEach((a) => {
      const g = groups[a].map(ghost).filter(Boolean);
      if (!g.length) return;
      const cx = g.reduce((t, o) => t + o.c.x, 0) / g.length, cy = g.reduce((t, o) => t + o.c.y, 0) / g.length;
      groups[a].forEach((p) => { const el = $(slotQ(p)); if (el) el.classList.add('hold'); });
      gs.push({ g, cx, cy });
    });
    const all = [];
    gs.forEach((o) => o.g.forEach((q) => {
      all.push(q);
      q.el.getBoundingClientRect();
      q.el.style.transition = 'transform ' + T(230) + 'ms cubic-bezier(.6,0,.9,.4)';
      q.el.style.transform = 'translate(' + ((o.cx - q.c.x) * 0.42).toFixed(1) + 'px,' + ((o.cy - q.c.y) * 0.42).toFixed(1) + 'px) ' + q.base;
    }));
    await wait(230);
    gs.forEach((o) => sparks(ptR(o.cx, o.cy), 12));
    snd('clash');
    shake(5);
    all.forEach((q) => {
      q.el.style.transition = 'transform ' + T(320) + 'ms cubic-bezier(.2,.9,.3,1.2)';
      q.el.style.transform = q.base;
    });
    await wait(330);
    ps.forEach((p) => { if (D.slots[p]) D.slots[p].x = true; });
    renderBoard();
    all.forEach((q) => q.el.remove());
    ps.forEach((p) => { const cd = $(slotQ(p)); if (cd) { fxCls(cd, 'mdie', 700); smoke(rectOf(cd)); } });
    await wait(620);
  }

  // 未の効果（雲で封じる）・午の封じ（蹄で封じる）
  function moriSeal(e, kind) {
    e.cards.forEach((x) => {
      if (e.cancel.includes(x.p)) return;
      const cd = $(slotQ(x.p));
      const r = rectOf(cd);
      const me = kind === 'buff' ? x.p === e.buff : x.c.a === AN.UMA;
      if (me) { ring(r); fxCls(cd, 'mpow', 700); return; }
      if (kind === 'uma' && (x.c.a === AN.USHI || x.c.a === AN.INU)) { fxAt(r, 'mshield', MS.shield, 800); return; }
      if (kind === 'buff') fxAt(r, 'mcloud', MS.cloud, 1100);
      else fxAt(r, 'mhoof', MS.hoof, 900);
    });
  }

  // 子が亥の背に乗る
  async function rider(pn, pi) {
    const a = rectOf(slotQ(pn)), b = rectOf(slotQ(pi));
    if (!a || !b) return;
    const W = cardW() * 0.6;
    await flight({ from: a, to: { left: b.left, top: b.top - b.height * 0.3, width: b.width, height: b.height }, html: '<div class="mrider">' + A.svg(AN.NE) + '</div>', s0: W / cardW(), s1: W / cardW(), d: 420 });
    fxAt({ left: b.left, top: b.top - b.height * 0.3, width: b.width, height: b.height }, 'mride', '<div class="mrider">' + A.svg(AN.NE) + '</div>', 520, W);
    await wait(380);
    sparks(a, 8);
  }

  // 蛇が這う線
  function snakeLine(p, q) {
    const a = rectOf(slotQ(p)), b = rectOf(seatQ(q));
    if (!a || !b) return;
    const A0 = ctr(a), B0 = ctr(b);
    const dx = B0.x - A0.x, dy = B0.y - A0.y, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
    const n = 6;
    let d = 'M' + A0.x.toFixed(1) + ' ' + A0.y.toFixed(1);
    for (let k = 1; k <= n; k++) {
      const t0 = (k - 0.5) / n, t1 = k / n, amp = (k % 2 ? 1 : -1) * 11;
      d += ' Q' + (A0.x + dx * t0 + nx * amp).toFixed(1) + ' ' + (A0.y + dy * t0 + ny * amp).toFixed(1) + ' ' + (A0.x + dx * t1).toFixed(1) + ' ' + (A0.y + dy * t1).toFixed(1);
    }
    const el = document.createElement('div');
    el.className = 'mfx msnake';
    el.style.setProperty('--d', T(900) + 'ms');
    el.innerHTML = '<svg width="' + innerWidth + '" height="' + innerHeight + '" aria-hidden="true"><path d="' + d + '" pathLength="100"/></svg>';
    fx.appendChild(el);
    setTimeout(() => el.remove(), T(900) + 80);
    fxAt(b, 'mbite', A.svg(AN.MI), 900, Math.min(b.width, b.height) * 1.1);
  }

  // 寅・辰・巳の攻撃を丑・戌の盾ではじく（攻撃が出る直前に1回だけ）
  let pendShield = [], curBuff = -1;
  function abilOf(e, i) {
    const p = e.pw[i].p, a = e.eff[i];
    if (e.cancel.includes(p)) return false;
    if (curBuff >= 0 && p !== curBuff) return false;
    if (e.umaOn && a !== AN.UMA && a !== AN.USHI && a !== AN.INU) return false;
    return true;
  }
  function planShield(e) {
    pendShield = [];
    const wi = e.pw.findIndex((x) => x.p === e.win);
    const atk = (wi >= 0 && abilOf(e, wi) && (e.eff[wi] === AN.TORA || e.eff[wi] === AN.TATSU)) || e.eff.some((a, i) => a === AN.MI && abilOf(e, i));
    if (!atk) return;
    e.pw.forEach((x, i) => { if (abilOf(e, i) && (e.eff[i] === AN.USHI || e.eff[i] === AN.INU)) pendShield.push({ p: x.p, a: e.eff[i] }); });
  }
  async function shieldNow() {
    if (!pendShield.length) return;
    const list = pendShield;
    pendShield = [];
    list.forEach((o) => snd1(o.a === AN.USHI ? 'skill_ushi' : 'skill_inu'));
    if (!MORI()) return;
    list.forEach((o) => { const r = rectOf(slotQ(o.p)) || rectOf(seatQ(o.p)); fxAt(r, 'mshield', MS.shield, 900); sparks(r, 6, 'blue'); });
    await wait(480);
  }

  // 判定（もりもり）: 力が上がる → 子の乗り・卯の跳ね → 勝ちの光の輪
  async function moriJudge(e, newX) {
    e.pw.forEach((x) => { const sl = D.slots[x.p]; if (sl) { sl.pw = x.v; sl.x = e.cancel.includes(x.p); sl.win = false; } });
    renderBoard();
    if (newX.length) {
      newX.forEach((p) => { const cd = $(slotQ(p)); const r = rectOf(cd); sparks(r, 10); smoke(r); fxCls(cd, 'mdie', 700); });
      snd('clash');
      shake(4);
      await wait(560);
    }
    let up = false, neP = -1, inoP = -1;
    e.pw.forEach((x, i) => {
      if (x.v == null) return;
      const a = e.eff[i], add = x.v - NUM[a];
      if (add <= 0) return;
      up = true;
      const cd = $(slotQ(x.p));
      popTxt(rectOf(cd), '+' + add);
      fxCls(cd, 'mpow', 700);
      if (a === AN.NE && add - (x.p === curBuff ? 3 : 0) > 0) {
        neP = x.p;
        const j = e.eff.findIndex((b, k) => k !== i && b === AN.INO);
        if (j >= 0) inoP = e.pw[j].p;
      }
      if (a === AN.TORA && add - (x.p === curBuff ? 3 : 0) > 0) { snd1('skill_tora'); fxAt(rectOf(cd), 'mclaw self', MS.claw, 700); }
      if (a === AN.TATSU && add - (x.p === curBuff ? 3 : 0) > 0) { snd1('skill_tatsu'); fxAt(rectOf(cd), 'mbolt self', MS.bolt, 700); }
    });
    if (up) snd('power');
    if (neP >= 0 && inoP >= 0) { snd1('skill_ne'); await rider(neP, inoP); } else if (up) await wait(560);
    if (e.usagi && e.win >= 0) {
      snd1('skill_usagi');
      fxCls($(slotQ(e.win)), 'mhop', 760);
      e.cancel.forEach((p, k) => { const r = rectOf(slotQ(p)); if (r) setTimeout(() => fxAt(r, 'mhopi', A.svg(AN.USAGI), 640, Math.min(r.width, r.height) * 0.9), T(k * 120)); });
      await wait(800);
    }
    if (e.win >= 0) {
      if (D.slots[e.win]) D.slots[e.win].win = true;
      renderBoard();
      const cd = $(slotQ(e.win));
      const r = rectOf(cd);
      fxCls(cd, 'mwin', 1000);
      ring(r);
      sparks(r, 10);
      snd('win_round');
      const i = e.pw.findIndex((x) => x.p === e.win);
      const a = e.eff[i];
      if (i >= 0 && abilOf(e, i) && a === AN.INO) { snd1('skill_ino'); fxAt(r, 'mdash', MS.dash, 800, r.width * 1.6); shake(4); }
      if (i >= 0 && abilOf(e, i) && a === AN.HITSUJI) { snd1('skill_hitsuji'); fxAt(r, 'mcloud gold', MS.cloud, 1100); popTxt(r, '次の局 +3', 'sm'); }
      await wait(1050);
    } else await wait(560);
  }

  // 点が数え上がる
  async function countUp(p, from, to) {
    if (to <= from) return;
    const n = Math.min(to - from, 12);
    let el = $(seatQ(p) + ' .pt');
    if (el) el.textContent = from;
    for (let k = 1; k <= n; k++) {
      await wait(48);
      el = $(seatQ(p) + ' .pt');
      if (!el) return;
      el.textContent = Math.round(from + (to - from) * k / n);
      if (k % 2 === 1 || k === n) snd('count');
    }
    fxCls(el, 'mbump', 360);
  }

  // 局の始まりの幕（もりもり）: 干支の動物が横切る。最終局は豪華な幕と背景
  async function moriBanner(e) {
    const lastR = e.round === s.rounds - 1;
    const el = document.createElement('div');
    el.className = 'rbn mori' + (lastR ? ' last' : '');
    const sh = e.hitsuji >= 0 ? '<div class="sb sh">' + pname(e.hitsuji) + ' 未の効果: 力 +3・ほかの全員の能力を封じる</div>' : '';
    const run = '<div class="mrun">' + A.svg(e.round % 12) + '</div>';
    const par = lastR ? '<div class="mpar">' + KJ.map((k, a) => '<span style="--k:' + a + '">' + A.svg(a) + '</span>').join('') + '</div>' : '';
    el.innerHTML = (lastR ? '<div class="mrays"></div>' : '') + run + par + (lastR
      ? '<div class="en">LAST ROUND</div><div class="jp">最終局</div><div class="sb"><i class="seal gold">倍</i> 全員の点が2倍</div>'
      : '<div class="jp">第' + (e.round + 1) + '局</div><div class="sb">親 ' + pname(e.oya) + (e.double ? ' <i class="seal gold">倍</i>' : '') + (e.carry ? ' ・持ち越し' : '') + '</div>') + sh;
    const dur = lastR ? 2700 : 1400;
    el.style.animationDuration = T(dur) + 'ms';
    el.style.setProperty('--d', T(dur) + 'ms');
    fx.appendChild(el);
    if (lastR) {
      const b = $('#board');
      if (b) b.classList.add('mlast');
      document.body.classList.add('mlastbg');
      setTimeout(() => { if (!RM) sparks(ptR(innerWidth / 2, innerHeight * 0.42), 14); }, T(500));
    }
    await wait(dur - 100);
    el.remove();
    if (e.hitsuji >= 0) { fxCls($(seatQ(e.hitsuji)), 'maura', 1000); await wait(300); }
  }

  // 結果の演出（もりもり）
  function fireworks() {
    const n = RM ? 2 : 4;
    const cols = ['#f3d27a', '#ff9d8f', '#fffaf0', '#c99a1e'];
    for (let k = 0; k < n; k++) {
      setTimeout(() => {
        const x = innerWidth * (0.2 + Math.random() * 0.6), y = innerHeight * (0.12 + Math.random() * 0.25);
        let h = '';
        const m = RM ? 8 : 12;
        for (let j = 0; j < m; j++) { const a = (j / m) * Math.PI * 2, d = 60 + Math.random() * 30; h += '<i style="--x:' + (Math.cos(a) * d).toFixed(0) + 'px;--y:' + (Math.sin(a) * d).toFixed(0) + 'px;color:' + cols[(k + j) % cols.length] + '"></i>'; }
        const el = document.createElement('div');
        el.className = 'mfire';
        el.style.left = x + 'px';
        el.style.top = y + 'px';
        el.innerHTML = h;
        document.body.appendChild(el);
        setTimeout(() => el.remove(), 1500);
      }, k * 420 + 200);
    }
  }
  function twinkle(n, silver) {
    const box = document.createElement('div');
    box.className = 'mtwk' + (silver ? ' silver' : '');
    let h = '';
    for (let k = 0; k < n; k++) h += '<i style="left:' + (8 + Math.random() * 84).toFixed(0) + '%;top:' + (10 + Math.random() * 50).toFixed(0) + '%;animation-delay:' + (k * 0.18).toFixed(2) + 's">' + MS.star + '</i>';
    box.innerHTML = h;
    document.body.appendChild(box);
    setTimeout(() => box.remove(), 3200);
  }
  function rain() {
    const box = document.createElement('div');
    box.className = 'mrain';
    let h = '';
    const n = RM ? 12 : 26;
    for (let k = 0; k < n; k++) h += '<i style="left:' + (Math.random() * 100).toFixed(1) + '%;animation-delay:' + (Math.random() * 1.2).toFixed(2) + 's;animation-duration:' + (0.7 + Math.random() * 0.4).toFixed(2) + 's"></i>';
    box.innerHTML = h;
    document.body.appendChild(box);
    setTimeout(() => box.remove(), 4200);
  }

  // 局の始まりの幕（最終局は特別）
  async function roundBanner(e) {
    const lastR = e.round === s.rounds - 1;
    const el = document.createElement('div');
    el.className = 'rbn' + (lastR ? ' last' : '');
    const sh = e.hitsuji >= 0 ? '<div class="sb sh">' + pname(e.hitsuji) + ' 未の効果: 力 +3・ほかの全員の能力を封じる</div>' : '';
    el.innerHTML = (lastR
      ? '<div class="en">LAST ROUND</div><div class="jp">最終局</div><div class="sb"><i class="seal gold">倍</i> 全員の点が2倍</div>'
      : '<div class="jp">第' + (e.round + 1) + '局</div><div class="sb">親 ' + pname(e.oya) + (e.double ? ' <i class="seal gold">倍</i>' : '') + (e.carry ? ' ・持ち越し' : '') + '</div>') + sh;
    el.style.animationDuration = ((lastR ? 2300 : 1150) * PACE / SPD) + 'ms';
    fx.appendChild(el);
    await wait(lastR ? 2200 : 1000);
    el.remove();
  }

  const GROUP = { back: 'g1', discard: 'g1', draw: 'g2', snake: 'g3', take: 'g4' };

  async function animate(e, g) {
    const t = e.t;
    if (t === 'start') {
      D.round = e.round; D.oya = e.oya; D.double = e.double; D.carry = e.carry; D.buff = e.hitsuji; D.slots = range(s.n).map(() => null);
      sOnce = {}; pendShield = []; curBuff = -1;
      renderBoard();
      snd(e.round === s.rounds - 1 ? 'last_round' : 'round_start');
      if (MORI()) await moriBanner(e);
      else await roundBanner(e);
    } else if (t === 'prize' || t === 'uma') {
      if (t === 'uma') { addCls(slotQ(e.p), 'pulse'); snd1('skill_uma'); if (MORI()) { const r = rectOf(slotQ(e.p)); fxAt(r, 'mhoof gold', MS.hoof, 800); sparks(r, 8); } }
      await moves([{ src: '#deck .cd', dst: '.pz:last-child .cd', html: cardH(null), hold: true, mut: () => { D.prize.push(e.c); D.deckN = Math.max(0, D.deckN - 1); } }]);
      addCls('.pz:last-child .cd', 'flipin');
      snd('card_flip');
      if (MORI() && t === 'uma') fxCls('.pz:last-child .cd', 'mpow', 600);
      await wait(380);
    } else if (t === 'reshuffle') {
      const disc = rectOf('#disc .cd'), deck = rectOf('#deck');
      D.deckN = e.n; D.disc = { top: null, n: 0 };
      snd('reshuffle');
      await Promise.all((MORI() ? [0, 1, 2, 3, 4, 5] : [0, 1, 2]).map((k) => wait(k * 80).then(() => flight({ from: disc, to: deck, html: cardH(null), d: 360 }))));
      renderBoard();
      if (MORI()) fxCls('#deck .cd', 'mpow', 500);
    } else if (t === 'play') {
      const src = e.p === viewer && playFrom ? playFrom : seatQ(e.p);
      playFrom = null;
      snd('card_place');
      const r = rotOf(e.p);
      await moves([{ src, dst: slotQ(e.p), html: cardH(null, { back: e.c.r ? 'rb' : 'yb' }), r0: src === seatQ(e.p) ? r : 0, r1: r, hold: true, d: 380, mut: () => { D.slots[e.p] = { face: false, c: e.c }; } }]);
    } else if (t === 'reveal') {
      e.cards.forEach((x) => { D.slots[x.p] = { c: x.c, face: true, x: false, copy: -1 }; D.seats[x.p].hand--; if (!x.c.r) D.seats[x.p].yel--; });
      curBuff = e.buff;
      if (MORI()) await moriReveal(e);
      else {
        renderBoard();
        e.cards.forEach((x, k) => { const el = $(slotQ(x.p)); if (el) { el.style.animationDelay = (k * 110 * PACE / SPD) + 'ms'; el.classList.add('flipin'); } setTimeout(() => snd('card_flip'), k * 110 * PACE / SPD); });
        await wait(520 + e.cards.length * 110);
      }
      if (e.cancel.length) {
        if (MORI()) await moriClash(e.cancel);
        else {
          e.cancel.forEach((p) => { D.slots[p].x = true; });
          renderBoard();
          e.cancel.forEach((p) => addCls(slotQ(p), 'bump'));
          snd('clash');
          await wait(560);
        }
      }
      if (e.buff >= 0) {
        // 前の局に未で勝った人: 力 +3、ほかの全員の能力を封じる（丑・戌も）
        e.cards.forEach((x) => { if (e.cancel.includes(x.p)) return; if (x.p === e.buff) addCls(slotQ(x.p), 'pulse'); else addCls(slotQ(x.p), 'hush'); });
        if (!e.cancel.includes(e.buff)) { floatTxt(e.buff, '+3'); snd('power'); }
        snd1('skill_hitsuji');
        snd('seal');
        if (MORI()) moriSeal(e, 'buff');
        await wait(MORI() ? 900 : 520);
      } else if (e.umaOn) {
        e.cards.forEach((x) => { if (e.cancel.includes(x.p)) return; if (x.c.a === G.A.UMA) addCls(slotQ(x.p), 'pulse'); else if (x.c.a !== G.A.USHI && x.c.a !== G.A.INU) addCls(slotQ(x.p), 'hush'); });
        snd1('skill_uma');
        snd('seal');
        if (MORI()) { moriSeal(e, 'uma'); shake(3); }
        await wait(MORI() ? 860 : 520);
      }
    } else if (t === 'toriPeek') {
      // 酉: 山の1枚目をめくって見る（中身は酉の持ち主だけが見る）
      addCls(slotQ(e.p), 'pulse');
      snd1('skill_tori');
      if (MORI()) {
        const r = rectOf('.pz:last-child .cd');
        if (r) {
          let h = '';
          const n = RM ? 3 : 6;
          for (let k = 0; k < n; k++) h += '<i style="--x:' + ((Math.random() - 0.5) * 140).toFixed(0) + '%;--r:' + ((Math.random() - 0.5) * 320).toFixed(0) + 'deg;left:' + (10 + Math.random() * 80).toFixed(0) + '%;animation-delay:calc(var(--d) * ' + (k * 0.07).toFixed(2) + ')">' + MS.feather + '</i>';
          fxAt(r, 'mfeather', h, 1100, Math.max(r.width, r.height) * 1.6);
        }
      }
      await wait(380);
    } else if (t === 'tori') {
      // 選んだ方を賞札に、選ばなかった方を捨て山へ
      if (e.redraw) {
        await moves([{ src: '.pz:last-child .cd', dst: '#disc .cd', html: cardH(e.old), hold: true, mut: () => { D.prize.pop(); D.disc = { top: e.old, n: D.disc.n + 1 }; } }]);
        await moves([{ src: '#deck .cd', dst: '.pz:last-child .cd', html: cardH(e.nw), hold: true, mut: () => { D.prize.push(e.nw); D.deckN = Math.max(0, D.deckN - 1); } }]);
        addCls('.pz:last-child .cd', 'flipin');
      } else {
        await moves([{ src: '#deck .cd', dst: '#disc .cd', html: cardH(e.nw), hold: true, d: 520, mut: () => { D.deckN = Math.max(0, D.deckN - 1); D.disc = { top: e.nw, n: D.disc.n + 1 }; } }]);
        addCls('.pz:last-child .cd', 'pulse');
      }
      await wait(380);
    } else if (t === 'saru') {
      if (e.a >= 0) {
        snd1('skill_saru');
        if (MORI()) { smoke(rectOf(slotQ(e.p)), true); await wait(260); }
        D.slots[e.p].copy = e.a;
        renderBoard();
        addCls(slotQ(e.p), 'morph');
        if (MORI()) { const r = rectOf(slotQ(e.p)); setTimeout(() => sparks(r, 8), T(300)); }
        await wait(620);
      } else { addCls(slotQ(e.p), 'pulse'); await wait(360); }
    } else if (t === 'judge') {
      const newX = e.cancel.filter((p) => D.slots[p] && !D.slots[p].x);
      planShield(e);
      if (MORI()) await moriJudge(e, newX);
      else {
        e.pw.forEach((x) => { const sl = D.slots[x.p]; if (sl) { sl.pw = x.v; sl.x = e.cancel.includes(x.p); sl.win = x.p === e.win; } });
        renderBoard();
        newX.forEach((p) => addCls(slotQ(p), 'bump'));
        if (newX.length) snd('clash');
        if (e.usagi) snd1('skill_usagi');
        if (e.win >= 0) { addCls(slotQ(e.win), 'shine'); snd('win_round'); }
        await wait(e.win >= 0 ? 760 : 520);
      }
    } else if (t === 'take') {
      const m = e.cards && e.cards.length ? e.cards[0].m : 1;
      if (m >= 3) snd('triple'); else if (m === 2) snd('double');
      if (MORI() && m >= 2) {
        const why = m >= 3 ? '親・倍' : D.oya === e.p ? '親' : '倍';
        const r = rectOf('#mid .prize');
        fxAt(r, 'mmult' + (m >= 3 ? ' x3' : ''), '<b>×' + m + '</b><small>' + why + '</small>', 1000, r ? r.width * 1.4 : 60);
        if (r) sparks(r, m >= 3 ? 14 : 10);
        shake(m >= 3 ? 5 : 3);
        await wait(620);
      }
      const from = D.seats[e.p].score;
      const list = D.prize.map((c, i) => ({ src: '.pz:nth-child(' + (i + 1) + ') .cd', dst: seatQ(e.p), seat: true, html: cardH(c), d: 480 }));
      const n = list.length;
      if (n) list[n - 1].mut = () => { D.prize = []; D.seats[e.p].score += e.pts; D.carry = false; };
      await moves(list);
      snd('take');
      floatTxt(e.p, '+' + e.pts);
      addCls(seatQ(e.p), 'gain');
      if (MORI()) await countUp(e.p, from, from + e.pts);
      await wait(300);
    } else if (t === 'carry') {
      D.carry = e.n > 0;
      renderBoard();
      addCls('.carry', 'pulse');
      if (e.n > 0) snd('carry');
      if (MORI() && e.n > 0) { fxCls('.pz .cd', 'mquake', 760); fxCls('.carry', 'mstamp', 600); await wait(300); }
      await wait(560);
    } else if (t === 'inu') {
      addCls(slotQ(e.p), 'pulse');
      snd1('skill_inu');
      if (MORI()) { const r = rectOf(seatQ(e.p)); fxAt(r, 'mbite gold', A.svg(AN.INU), 900, r ? Math.min(r.width, r.height) * 1.2 : 40); sparks(rectOf(slotQ(e.p)), 8); }
      await moves([{ src: '#deck .cd', dst: seatQ(e.p), seat: true, html: cardH(e.c), mut: () => { D.deckN = Math.max(0, D.deckN - 1); D.seats[e.p].score += e.pts; } }]);
      floatTxt(e.p, '+' + e.pts);
      await wait(200);
    } else if (t === 'tora') {
      await shieldNow();
      addCls(slotQ(e.p), 'pulse');
      snd1('skill_tora');
      snd('steal');
      if (MORI()) { const r = rectOf(seatQ(e.q)); fxAt(r, 'mclaw', MS.claw, 700, r ? Math.max(r.width, r.height) * 0.9 : 40); shake(3); await wait(260); }
      await moves([{ src: seatQ(e.q), dst: '#disc .cd', html: cardH(e.c), hold: true, d: 520, mut: () => { D.seats[e.q].hand--; if (!e.c.r) D.seats[e.q].yel--; D.disc = { top: e.c, n: D.disc.n + 1 }; } }]);
      addCls(seatQ(e.q), 'hit');
      await wait(200);
    } else if (t === 'tatsu') {
      await shieldNow();
      addCls(slotQ(e.p), 'pulse');
      snd1('skill_tatsu');
      snd('steal');
      if (MORI()) { const r = rectOf(seatQ(e.q)); fxAt(r, 'mbolt', MS.bolt, 700, r ? Math.max(r.width, r.height) * 1.1 : 50); flash(); shake(4); await wait(300); }
      await moves([{ src: seatQ(e.q), dst: seatQ(e.p), seat: true, html: cardH(e.c), d: 560, mut: () => { D.seats[e.q].score -= e.pts; D.seats[e.p].score += e.gain; } }]);
      floatTxt(e.q, '-' + e.pts, true);
      floatTxt(e.p, '+' + e.gain);
      addCls(seatQ(e.q), 'hit');
      await wait(250);
    } else if (t === 'ushi') {
      // 丑: 勝敗に関わらず +5。点の札が卓の真ん中から席へ飛び、点が数え上がるのを見てから次の局へ
      snd1('skill_ushi');
      const seat = rectOf(seatQ(e.p));
      if (MORI() && seat) { fxAt(seat, 'mshield', MS.shield, 800); sparks(seat, 8, 'blue'); }
      const from = D.seats[e.p].score;
      await moves([{ src: '#mid', dst: seatQ(e.p), seat: true, html: tokH(e.pts), d: 520, s1: 0.6, mut: () => { D.seats[e.p].score += e.pts; } }]);
      snd('take');
      floatTxt(e.p, '', false, BOTTLE + '<b>+' + e.pts + '</b>');
      addCls(seatQ(e.p), 'gain');
      if (MORI()) await countUp(e.p, from, from + e.pts);
      await wait(MORI() ? 450 : 550);
    } else if (t === 'usagiPeek') {
      // 卯（3人戦）: 相殺が起きたので、山から2枚引く（中身は卯の持ち主だけが見る）
      addCls(slotQ(e.p), 'pulse');
      snd1('skill_usagi');
      await wait(380);
    } else if (t === 'usagi') {
      // 選んだ1枚は手札へ、もう1枚は得点札へ
      const list = [];
      if (e.score) list.push({ src: '#deck .cd', dst: seatQ(e.p), seat: true, html: cardH(e.score), d: 480, mut: () => { D.deckN = Math.max(0, D.deckN - 1); D.seats[e.p].score += e.pts; } });
      if (e.hand) list.push({ src: '#deck .cd', dst: handTarget(e.p), seat: true, html: e.hand.r ? cardH(e.hand) : cardH(null, { back: 'yb' }), d: 480, mut: () => { D.deckN = Math.max(0, D.deckN - 1); D.seats[e.p].hand++; if (!e.hand.r) D.seats[e.p].yel++; } });
      await moves(list);
      if (e.score) { snd('take'); floatTxt(e.p, '+' + e.pts); addCls(seatQ(e.p), 'gain'); }
      await wait(320);
    } else if (t === 'end') {
      await wait(200);
    }
  }

  function moveOf(e) {
    const t = e.t;
    if (t === 'snake') return { src: seatQ(e.q), dst: handTarget(e.p), seat: true, html: e.c.r ? cardH(e.c) : cardH(null, { back: 'yb' }), d: 460, mut: () => { D.seats[e.q].hand--; D.seats[e.p].hand++; if (!e.c.r) { D.seats[e.q].yel--; D.seats[e.p].yel++; } } };
    if (t === 'draw') return { src: '#deck .cd', dst: handTarget(e.p), seat: true, html: e.c.r ? cardH(e.c) : cardH(null, { back: 'yb' }), d: 400, mut: () => { D.deckN = Math.max(0, D.deckN - 1); D.seats[e.p].hand++; if (!e.c.r) D.seats[e.p].yel++; } };
    if (t === 'back') return { src: slotQ(e.p), dst: handTarget(e.p), seat: true, html: cardH(D.slots[e.p] ? D.slots[e.p].c : e.c, { copy: D.slots[e.p] ? D.slots[e.p].copy : -1 }), r0: rotOf(e.p), r1: rotOf(e.p), d: 420, mut: () => { D.slots[e.p] = null; D.seats[e.p].hand++; if (!e.c.r) D.seats[e.p].yel++; } };
    if (t === 'discard') return { src: slotQ(e.p), dst: '#disc .cd', html: cardH(e.c), hold: true, r0: rotOf(e.p), r1: 0, d: 420, mut: () => { D.slots[e.p] = null; D.disc = { top: e.c, n: D.disc.n + 1 }; } };
    return null;
  }

  async function playEvents(g) {
    while (s && evi < s.events.length) {
      if (g !== gen) return;
      const e = s.events[evi];
      const grp = GROUP[e.t];
      if (grp && grp !== 'g4') {
        const list = [], evs = [];
        while (evi < s.events.length && GROUP[s.events[evi].t] === grp) { evs.push(s.events[evi]); const m = moveOf(s.events[evi]); if (m) list.push(m); evi++; }
        try {
          if (e.t === 'snake') {
            addCls(slotQ(e.p), 'pulse');
            await shieldNow();
            snd1('skill_mi');
            snd('steal');
            if (MORI()) { evs.forEach((x, k) => setTimeout(() => snakeLine(x.p, x.q), T(k * 140))); await wait(520 + evs.length * 140); }
          }
          if (grp === 'g1' && evs.some((x) => x.t === 'discard')) snd('discard');
          if (grp === 'g2') snd('draw');
          await moves(list);
        } catch (err) { console.error(err); }
        if (grp === 'g1') await wait(120);
        continue;
      }
      evi++;
      try { await animate(e, g); } catch (err) { console.error(err); } // 動きで失敗しても対局は止めない
    }
  }

  // ---- 人の入力 ----
  let resolver = null;
  function waitAct() { return new Promise((r) => { resolver = r; }); }
  function act(a) { if (resolver) { const r = resolver; resolver = null; r(a); } }

  function askPanel(html) {
    const el = $('#ask');
    el.innerHTML = html;
    el.classList.toggle('on', !!html);
  }

  function prepareHuman(p) {
    const pd = s.pend;
    picking = null;
    if (s.phase === 'play') { askPanel(''); tip(null); return; }
    if (pd.type === 'tori') {
      askPanel('<div class="q">' + A.svg(G.A.TORI, 'qi') + '<span>賞札をどちらにする？（選ばなかった方は捨て山へ）</span></div><div class="opts two">' +
        '<button class="ob" data-v="0">' + cardH(pd.old) + '<small>今の賞札</small></button>' +
        '<button class="ob" data-v="1">' + cardH(pd.nw) + '<small>めくった札</small></button></div>');
      $('#ask').querySelectorAll('[data-v]').forEach((b) => { b.onclick = () => act({ type: 'tori', redraw: b.dataset.v === '1' }); });
      addCls('.pz:last-child .cd', 'pulse');
    } else if (pd.type === 'usagi') {
      const cs = pd.cards;
      const opts = cs.length > 1
        ? cs.map((c, k) => '<button class="ob" data-k="' + k + '">' + cardH(c) + '<small>手札へ</small></button>').join('')
        : '<button class="ob" data-k="0">' + cardH(cs[0]) + '<small>手札へ</small></button><button class="ob" data-k="-1">' + cardH(cs[0]) + '<small>得点札へ</small></button>';
      askPanel('<div class="q">' + A.svg(G.A.USAGI, 'qi') + '<span>' + (cs.length > 1 ? '手札にする札は？（残りは得点札）' : '引いた札をどちらへ？') + '</span></div><div class="opts two">' + opts + '</div>');
      $('#ask').querySelectorAll('[data-k]').forEach((b) => { b.onclick = () => act({ type: 'usagi', k: +b.dataset.k }); });
    } else if (pd.type === 'saru') {
      askPanel('<div class="q">' + A.svg(G.A.SARU, 'qi') + '<span>化ける動物</span></div><div class="opts">' + pd.opts.map((a) => '<button class="ob" data-a="' + a + '">' + cardH({ a, r: false }) + '</button>').join('') +
        '</div><div class="row"><button class="btn" data-a="-1">このまま</button></div>');
      $('#ask').querySelectorAll('[data-a]').forEach((b) => { b.onclick = () => act({ type: 'saru', a: +b.dataset.a }); });
    } else if (pd.type === 'target') {
      picking = pd.opts.slice();
      renderBoard();
      const k = pd.kind === 'tora' ? G.A.TORA : G.A.TATSU;
      askPanel('<div class="q">' + A.svg(k, 'qi') + '<span>' + (pd.kind === 'tora' ? '手札を1枚捨てさせる相手' : '得点札を1枚捨てさせる相手') + '</span></div><div class="row">' +
        pd.opts.map((q) => '<button class="btn" data-q="' + q + '">' + pname(q) + '<small>' + G.total(s, q) + '点・' + s.hands[q].length + '枚</small></button>').join('') + '</div>');
      $('#ask').querySelectorAll('[data-q]').forEach((b) => { b.onclick = () => act({ type: 'target', q: +b.dataset.q }); });
    }
  }

  function veil(p) {
    return new Promise((res) => {
      const v = document.createElement('div');
      v.className = 'veil';
      v.innerHTML = '<div class="big">' + pname(p) + '</div><div>の番です</div><button class="btn pri">見る</button>';
      document.body.appendChild(v);
      v.querySelector('button').onclick = () => { v.remove(); res(); };
    });
  }

  // ---- 進行 ----
  async function loop(g) {
    while (g === gen) {
      busy = true;
      uiCur = -1;
      renderHand();
      await playEvents(g);
      if (g !== gen) return;
      syncD();
      if (s.over) { renderBoard(); renderHand(); await wait(700); if (g !== gen) return; showFinal(); return; }
      const p = G.current(s);
      if (cfg.cpu[p]) {
        uiCur = s.phase === 'play' ? p : -1;
        renderBoard();
        await wait(s.phase === 'play' ? 380 : 520);
        if (g !== gen) return;
        G.apply(s, G.cpu(s, p, { level: cfg.lv }));
        continue;
      }
      if (humans() > 1 && lastShown !== p) {
        viewer = p;
        lastShown = -1;
        $('#hand').innerHTML = '';
        await veil(p);
        if (g !== gen) return;
        lastShown = p;
        syncD();
      }
      viewer = p;
      lastShown = p;
      uiCur = s.phase === 'play' ? p : -1;
      busy = false;
      sel = null;
      renderBoard();
      renderHand();
      prepareHuman(p);
      const a = await waitAct();
      if (g !== gen) return;
      busy = true;
      askPanel('');
      picking = null;
      tip(null);
      sel = null;
      try { G.apply(s, a); } catch (err) { continue; }
    }
  }

  function playSel() {
    if (sel == null || !canPlay()) return;
    const b = document.querySelector('#hand [data-i="' + sel + '"] .cd');
    playFrom = b ? b.getBoundingClientRect() : null;
    const i = sel;
    sel = null;
    const btn = document.querySelector('#hand [data-i="' + i + '"]');
    if (btn) btn.style.visibility = 'hidden';
    tip(null);
    act({ type: 'play', i });
  }

  // ---- 席の詳しい情報（タップで出す） ----
  function seatInfo(p) {
    const m = document.createElement('div');
    m.className = 'modal';
    const rc = Array(12).fill(0);
    s.hands[p].forEach((c) => { if (c.r) rc[c.a]++; });
    const fd = D.slots[p] && !D.slots[p].face ? D.slots[p].c : null; // 伏せた札（どれを出したかは見せない）
    if (fd && fd.r) rc[fd.a]++;
    const reds = KJ.map((k, a) => '<span class="ri' + (rc[a] ? '' : ' gone') + '">' + A.svg(a) + (rc[a] > 1 ? '<b class="rn">×' + rc[a] + '</b>' : '') + '</span>').join('');
    const sc = s.score[p].map((c) => '<span class="sci">' + (c.tok ? tokH(c.v) : cardH(c)) + (c.m > 1 ? '<em class="mx">' + (c.m === 2 ? '' : c.m) + '倍</em>' : '') + '</span>').join('');
    m.innerHTML = '<div class="box sm fixh seatw"><div class="bh"><b>' + pname(p) + (cfg.cpu[p] ? '<small>CPU</small>' : '') + '</b><span class="bhr"><b class="big">' + G.total(s, p) + '<small>点</small></b><button class="ib" id="xr" aria-label="閉じる">' + IC.close + '</button></span></div><div class="bd">' +
      '<div class="lb cnt"><i class="rb"></i>赤札 ×' + (D.seats[p].hand - D.seats[p].yel) + '</div><div class="reds">' + reds + '</div>' +
      '<div class="lb cnt"><i class="yb"></i>黄札 ×' + D.seats[p].yel + '</div>' +
      '<div class="lb">得点札</div><div class="scs">' + (sc || '<span class="none">なし</span>') + '</div>' +
      '</div><div class="row ft"><button class="btn" id="pp">' + (p === 0 ? 'マイページ' : pname(p) + 'のページ') + '</button></div></div>';
    document.body.appendChild(m);
    m.onclick = () => m.remove();
    m.querySelector('#pp').onclick = (ev) => { ev.stopPropagation(); m.remove(); playerPage(pidOf(p)); };
  }

  // ---- 札の情報: 残り札（山と相手の手札＝まだ見えていない札）・使用札（捨て札と得点札） ----
  function usedCounts(red) {
    const cnt = Array(12).fill(0);
    const add = (c) => { if (!c.tok && !!c.r === red) cnt[c.a]++; };
    s.discard.slice(0, D.disc.n).forEach(add);
    s.score.forEach((sc) => sc.forEach(add));
    return cnt;
  }
  // 全部の札から、自分の手札・使用札・場や賞札で見えている札を引いた残り（勝って手札に戻った札は残り札）
  function restCounts(red) {
    const cnt = Array(12).fill(red ? s.n : G.COPIES);
    const sub = (c) => { if (c && !c.tok && !!c.r === red) cnt[c.a]--; };
    s.hands[viewer].forEach(sub);
    const used = usedCounts(red);
    used.forEach((v, a) => { cnt[a] -= v; });
    D.prize.forEach(sub);
    range(s.n).forEach((p) => { const sl = D.slots[p]; if (sl && (sl.face || p === viewer)) sub(sl.c); });
    return cnt.map((v) => Math.max(0, v));
  }
  const poolH = (cnt, red) => cnt.map((n, a) => '<span class="pc' + (red ? ' red' : '') + (n ? '' : ' zero') + '">' + A.svg(a) + '<b>' + n + '</b></span>').join('');
  // 中身が変わっても大きさの変わらない窓（見出しは止まったまま、中だけスクロール）
  function fixedModal(cls, head, body) {
    const m = document.createElement('div');
    m.className = 'modal';
    m.innerHTML = '<div class="box sm fixh ' + cls + '"><div class="bh">' + head + '<button class="ib" id="xr" aria-label="閉じる">' + IC.close + '</button></div><div class="bd">' + body + '</div></div>';
    document.body.appendChild(m);
    m.querySelector('#xr').onclick = () => m.remove();
    m.onclick = (ev) => { if (ev.target === m) m.remove(); };
    return m;
  }
  function cardsInfo(tab) {
    tab = tab || 'rest';
    const sum = (c) => c.reduce((t, n) => t + n, 0);
    const rr = restCounts(true), ry = restCounts(false), ur = usedCounts(true), uy = usedCounts(false);
    const tabs = [['rest', '残り札'], ['used', '使用札']];
    const panes = {
      rest:         '<div class="lb">赤札 ' + sum(rr) + '枚</div><div class="pool">' + poolH(rr, true) + '</div>' +
        '<div class="lb">黄札 ' + sum(ry) + '枚</div><div class="pool">' + poolH(ry) + '</div>',
      used:         '<div class="lb">赤札 ' + sum(ur) + '枚</div><div class="pool">' + poolH(ur, true) + '</div>' +
        '<div class="lb">黄札 ' + sum(uy) + '枚</div><div class="pool">' + poolH(uy) + '</div>',
    };
    const m = fixedModal('cards', '<b>札情報</b>', tabs.map(([k]) => '<div class="pane' + (k === tab ? ' on' : '') + '" data-k="' + k + '">' + panes[k] + '</div>').join(''));
    m.querySelector('.bh').insertAdjacentHTML('afterend', '<div class="tabs">' + tabs.map(([k, n]) => '<button class="tb' + (k === tab ? ' on' : '') + '" data-k="' + k + '">' + n + '</button>').join('') + '</div>');
    m.querySelectorAll('.tb').forEach((bt) => {
      bt.onclick = () => m.querySelectorAll('.tb, .pane').forEach((x) => x.classList.toggle('on', x.dataset.k === bt.dataset.k));
    });
  }
  // ---- バトルログ（各局のみんなの札と、勝った人の点） ----
  function logInfo() {
    const hs = s.history.filter((h) => s.over || h.round < D.round);
    let rows = '';
    hs.forEach((h) => {
      let cells = '';
      for (let p = 0; p < s.n; p++) {
        const i = h.played.findIndex((x) => x.p === p);
        if (i < 0) { cells += '<td></td>'; continue; }
        const a = h.eff[i];
        const cls = (h.cancel[i] ? 'dead' : '') + (h.win === p ? ' win' : '') + (h.played[i].r ? ' red' : ' yel');
        cells += '<td><span class="hc2 ' + cls + '">' + A.svg(a) + (a !== h.played[i].a ? '<i class="cpm">' + KJ[h.played[i].a] + '</i>' : '') + '</span></td>';
      }
      const res = h.win >= 0 ? '<b>' + h.prizeTaken + '</b>' : '<small>持越</small>';
      rows += '<tr><th>' + (h.round + 1) + (h.double ? '<i class="seal gold">倍</i>' : '') + '</th>' + cells + '<td class="rs">' + res + '</td></tr>';
    });
    const now = rows ? '<table class="hist"><tr><th>局</th>' + range(s.n).map((p) => '<th' + (p === viewer ? ' class="me"' : '') + '>' + pname(p) + '</th>').join('') + '<th>点</th></tr>' + rows + '</table>' : '<span class="none">まだありません</span>';
    const tabs = [['now', 'この対局'], ['tot', '通算']];
    const m = fixedModal('rec', '<b>対局の流れ</b>', '<div class="pane on" data-k="now">' + now + '</div><div class="pane" data-k="tot"><div class="none">読み込んでいます…</div></div>');
    m.querySelector('.bh').insertAdjacentHTML('afterend', '<div class="tabs">' + tabs.map(([k, n], i) => '<button class="tb' + (i ? '' : ' on') + '" data-k="' + k + '">' + n + '</button>').join('') + '</div>');
    m.querySelectorAll('.tb').forEach((bt) => {
      bt.onclick = () => m.querySelectorAll('.tb, .pane').forEach((x) => x.classList.toggle('on', x.dataset.k === bt.dataset.k));
    });
    const n = s.n, ids = range(n).map(pidOf);
    loadRecs().then((all) => {
      if (!m.isConnected) return;
      m.querySelector('.pane[data-k="tot"]').innerHTML = totChart(all.filter((g) => g.scores.length === n), ids);
    }).catch(() => {});
  }
  // 対局ごとの通算点の移り変わり（同じ人数の対局。最大30戦）
  const LCOL = ['#c99a1e', '#b5372f', '#3f7f8c', '#6c8a3a', '#7a5aa0'];
  function totChart(list, ids) {
    const gs = list.slice(-30);
    if (!gs.length) return '<div class="none">まだありません</div>';
    const base = list.length - gs.length;
    const pre = ids.map((id) => statsOf(list.slice(0, base), id).tot);
    const lines = ids.map((id, k) => {
      let t = pre[k];
      return [t].concat(gs.map((g) => { const p = idsOf(g).indexOf(id); if (p >= 0) t += num(g.scores[p]) + num(g.rankPts && g.rankPts[p]); return t; }));
    });
    const all = lines.flat(), lo = Math.min(0, ...all), hi = Math.max(1, ...all);
    const W = 320, H = 170, L = 38, R = 10, T = 10, B = 18;
    const x = (i) => L + (W - L - R) * i / gs.length;
    const y = (v) => T + (H - T - B) * (1 - (v - lo) / (hi - lo));
    let h = '<svg class="rchart tchart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="通算点の移り変わり">';
    [lo, (lo + hi) / 2, hi].forEach((v) => { h += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v).toFixed(1) + '" y2="' + y(v).toFixed(1) + '" class="gl"/><text x="2" y="' + (y(v) + 4).toFixed(1) + '" class="gt">' + Math.round(v) + '</text>'; });
    h += '<text x="' + L + '" y="' + (H - 4) + '" class="gt">' + (base + 0) + '</text><text x="' + (W - R) + '" y="' + (H - 4) + '" class="gt" text-anchor="end">' + list.length + '戦</text>';
    lines.forEach((ln, k) => {
      h += '<polyline fill="none" stroke="' + LCOL[k % LCOL.length] + '" stroke-width="' + (ids[k] === 'me' ? 2.6 : 1.8) + '" stroke-linejoin="round" stroke-linecap="round" points="' + ln.map((v, i) => x(i).toFixed(1) + ',' + y(v).toFixed(1)).join(' ') + '"/>';
    });
    h += '</svg><div class="lgd">' + ids.map((id, k) => '<span><i style="background:' + LCOL[k % LCOL.length] + '"></i>' + esc(nameOfId(id)) + ' <b>' + fmtPt(lines[k][lines[k].length - 1]) + '</b></span>').join('') + '</div>';
    // 通算ポイントの表（対局の後に出る表と同じ形）
    const rows = ids.map((id) => ({ id, st: statsOf(list, id) })).sort((a, b) => b.st.tot - a.st.tot);
    const place = (v) => 1 + rows.filter((o) => o.st.tot > v).length;
    h += '<table class="hist sum ttl"><tr><th>順位</th><th></th><th>素点</th><th>順位点</th><th>合計</th></tr>' +
      rows.map((o) => '<tr class="' + (o.id === 'me' ? 'me' : '') + '"><td><b>' + place(o.st.tot) + '</b></td><th>' + esc(nameOfId(o.id)) + '</th><td>' + o.st.sc + '</td><td>' + fmtPt(o.st.rp) + '</td><td><b>' + fmtPt(o.st.tot) + '</b></td></tr>').join('') + '</table>';
    return h;
  }

  // ---- 画面 ----
  function gameScreen() {
    app.innerHTML = '<div class="game">' +
      '<header class="bar"><span class="sp"></span><button class="ib" id="tot" aria-label="マイページ">' + IC.me + '</button>' +
      '<button class="ib" id="rec" aria-label="対局の流れ">' + IC.rec + '</button>' +
      '<button class="ib' + (SPD === 2 ? ' on' : '') + '" id="spd" aria-label="速さ">' + IC.fast + '</button>' +
      '<button class="ib" id="hlp" aria-label="あそびかた">' + IC.help + '</button>' +
      '<button class="ib" id="quit" aria-label="やめる">' + IC.close + '</button></header>' +
      '<div class="gsp t"></div>' +
      '<div class="board n' + s.n + '" id="board"></div>' +
      '<div class="tip" id="tip"></div>' +
      '<div class="hand" id="hand"></div>' +
      '<div class="gsp b"></div>' +
      '<div class="ask" id="ask"></div></div>';
    tip(null); fitLayout(6); // 最初の1回目から高さを決めて、画面ができた直後にガタッと動かないようにする
    $('#spd').onclick = () => { SPD = SPD === 2 ? 1 : 2; try { localStorage.setItem('juunien.spd', SPD); } catch (e) { /* 保存できなくても動く */ } $('#spd').classList.toggle('on', SPD === 2); };
    $('#hlp').onclick = openRules;
    $('#rec').onclick = () => { if (s && D) logInfo(); };
    $('#tot').onclick = () => playerPage('me');
    refreshTot();
    $('#quit').onclick = () => confirmBox('最初の画面にもどりますか？', 'もどる', setup);
    $('#board').addEventListener('click', (ev) => {
      const seat = ev.target.closest('.seat');
      if (seat && picking && picking.includes(+seat.dataset.p)) { act({ type: 'target', q: +seat.dataset.p }); return; }
      if (ev.target.closest('#deck')) { cardsInfo('rest'); return; }
      if (ev.target.closest('#disc')) { cardsInfo('used'); return; }
      const cd = ev.target.closest('.cd[data-a]');
      if (cd) { tip(+cd.dataset.a); return; }
      if (seat) seatInfo(+seat.dataset.p);
    });
    const hand = $('#hand');
    let lp = null;
    hand.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-i]');
      if (!b) return;
      const i = +b.dataset.i;
      const c = s.hands[viewer][i];
      if (!c) return;
      if (!canPlay()) { tip(c.a); return; }
      if (sel === i) { playSel(); return; }
      sel = i;
      snd('ui_select');
      hand.querySelectorAll('.hb').forEach((x) => x.classList.toggle('sel', +x.dataset.i === i));
      tip(c.a, '<button class="btn pri go" id="go">召喚</button>');
      $('#go').onclick = playSel;
    });
    hand.addEventListener('contextmenu', (ev) => ev.preventDefault());
    hand.addEventListener('pointerdown', (ev) => {
      const b = ev.target.closest('[data-i]');
      if (!b) return;
      clearTimeout(lp);
      lp = setTimeout(() => { const c = s.hands[viewer][+b.dataset.i]; if (c) tip(c.a, sel != null && canPlay() ? '<button class="btn pri go" id="go">召喚</button>' : ''); const g = $('#go'); if (g) g.onclick = playSel; }, 450);
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((n) => hand.addEventListener(n, () => clearTimeout(lp)));
  }

  function startGame() {
    gen++;
    const seed = DEMO && QS.get('seed') ? +QS.get('seed') : (Math.random() * 1e9) | 0;
    cfg.cpu = range(cfg.n).map((p) => DEMO || p !== 0); // 確かめ用（?demo=1）は全員 CPU
    s = G.create({ seed, n: cfg.n });
    s.seed0 = seed;
    s.lv = cfg.lv;
    evi = 0;
    viewer = cfg.cpu.indexOf(false);
    if (viewer < 0) viewer = 0;
    lastShown = humans() > 1 ? -1 : viewer;
    sel = null; picking = null; uiCur = -1;
    gameScreen();
    document.body.classList.remove('mlastbg');
    D = { round: 0, oya: -1, double: false, carry: false, deckN: s.deck.length + (s.prize.length), disc: { top: null, n: 0 }, prize: [], seats: range(s.n).map(() => ({ score: 0, hand: 12, yel: 0 })), buff: -1, slots: range(s.n).map(() => null) };
    if (DEMO && +QS.get('r') > 0) demoSkip(+QS.get('r'));
    renderBoard();
    renderHand();
    loop(gen);
  }

  // 確かめ用: 指定の局まで動きなしで進め、その局の始まりから見せる（?demo=1&r=局 のときだけ）
  function demoSkip(R) {
    while (!s.over && s.round < R) G.apply(s, G.cpu(s, G.current(s)));
    let k = s.events.length - 1;
    while (k > 0 && s.events[k].t !== 'start') k--;
    evi = k;
    syncD();
    for (let j = k; j < s.events.length; j++) if (s.events[j].t === 'prize') { D.prize.pop(); D.deckN++; }
  }

  function showFinal() {
    const r = G.result(s);
    const order = range(s.n).sort((a, b) => r.scores[b] - r.scores[a]);
    const m = document.createElement('div');
    m.className = 'modal final';
    let rank = 0;
    const rk = [];
    order.forEach((p, k) => { if (k === 0 || r.scores[p] !== r.scores[order[k - 1]]) rank = k + 1; rk[p] = rank; });
    // 自分の順位を上に大きく出す（人が1人ならその人、複数なら人の中で一番上の人、全員CPUなら1位の人）
    const hs = range(s.n).filter((p) => !cfg.cpu[p]);
    let me = hs.length ? hs.slice().sort((a, b) => rk[a] - rk[b])[0] : order[0];
    if (DEMO && +QS.get('rk') >= 1 && +QS.get('rk') <= s.n) me = order[+QS.get('rk') - 1]; // 確かめ用
    const myRank = rk[me];
    const tied = order.filter((p) => rk[p] === myRank).length > 1;
    const rp = window.JRec ? JRec.rankOf(r.scores) : null; // 順位点（同点は等分）
    const last = myRank === s.n && myRank > 1;
    const rcls = myRank === 1 ? 1 : last ? 4 : myRank === 2 ? 2 : 3; // 見た目と音は 1位・2位・中ほど・最下位 の4種類
    const msg = myRank === 1 ? (tied ? '同点で1位' : '宴の主') : last ? 'また次の宴で' : myRank === 2 ? 'あと一歩' : '健闘';
    const who = hs.length > 1 || !hs.length ? '<div class="who">' + pname(me) + '</div>' : '';
    m.innerHTML = '<div class="box sm r' + rcls + '"><div class="myrk">' + (myRank === 1 ? '<div class="crown">' + CUP + '</div>' : '') + who +
      '<div class="big"><b>' + myRank + '</b>位</div><div class="msg2">' + msg + '</div></div>' +
      order.map((p) => '<div class="rk' + (r.winners.includes(p) ? ' top' : '') + (p === me ? ' me' : '') + '"><span class="n">' + rk[p] + '</span><span>' + pname(p) + (cfg.cpu[p] ? '<small>CPU</small>' : '') + '</span><b>' + r.scores[p] + '<small>点</small>' + (rp ? '<small class="rp">+' + fmtPt(rp.pts[p]) + '</small>' : '') + '</b></div>').join('') +
      (rp ? '<div class="recmsg" id="recmsg">記録しています…</div>' : '') +
      '<div class="row"><button class="btn pri" id="again">もう一度</button><button class="btn" id="home">最初へ</button></div></div>';
    document.body.appendChild(m);
    snd('rank_' + rcls);
    if (myRank === 1) confetti();
    else if (last) addCls(seatQ(me), 'hit');
    else addCls(seatQ(me), 'gain');
    if (MORI()) {
      if (myRank === 1) fireworks();
      else if (rcls === 2) twinkle(RM ? 4 : 8);
      else if (rcls === 3) twinkle(RM ? 3 : 5, true);
      else rain();
    }
    m.querySelector('#again').onclick = () => { m.remove(); startGame(); };
    m.querySelector('#home').onclick = () => { m.remove(); setup(); };
    // 人が1人以上いる対局だけ、戦績に残す（確かめ用の ?demo=1 は残さない）
    if (rp && !DEMO && hs.length && !s.saved) {
      s.saved = true;
      const rec = buildRecord(r, rp, hs);
      const savingP = JRec.save(rec);
      // 結果の次に、通算ポイントの画面を挟む
      const row = m.querySelector('.row');
      row.innerHTML = '<button class="btn pri" id="next">通算を見る</button>';
      row.querySelector('#next').onclick = () => { m.remove(); showTotals(savingP, rec); };
      savingP.then((res) => {
        refreshTot();
        const el = document.getElementById('recmsg');
        if (el) el.textContent = res.where === 'none' ? '記録できませんでした' : '戦績に記録しました（マイページで見られます）';
      });
    }
  }

  const fmtPt = (v) => (Math.round(v * 10) / 10).toString();

  // 1戦の記録（各局の出した札・勝ち・取った点・能力の動きも残す）
  function buildRecord(r, rp, hs) {
    const fx = [];
    let rd = -1;
    s.events.forEach((e) => {
      if (e.t === 'start') rd = e.round;
      if (['take', 'uma', 'inu', 'tora', 'tatsu', 'snake', 'ushi', 'tori', 'saru', 'usagi'].includes(e.t)) {
        const o = { r: rd + 1, t: e.t, p: e.p };
        if (e.q != null) o.q = e.q;
        if (e.c) o.a = e.c.a;
        if (e.cards) o.cards = e.cards.map((c) => [c.a, c.m]);
        if (e.pts != null) o.pts = e.pts;
        if (e.gain != null) o.gain = e.gain;
        if (e.t === 'tori') o.redraw = !!e.old;
        if (e.t === 'saru') o.a = e.a;
        if (e.t === 'usagi' && e.score) o.a = e.score.a;
        fx.push(o);
      }
    });
    const now = new Date();
    return {
      v: 2, ts: now.getTime(), at: now.toLocaleString('ja-JP'), seed: s.seed0, oya0: s.oya0,
      n: s.n, lv: s.lv, ids: range(s.n).map(pidOf), names: range(s.n).map(nameOf),
      cpu: cfg.cpu.slice(), humans: hs.slice(), fx: FX,
      scores: r.scores.slice(), rank: rp.rank.slice(), rankPts: rp.pts.slice(), total: r.scores.map((v, p) => v + rp.pts[p]),
      rounds: s.history.map((h) => ({
        r: h.round + 1, oya: h.oya, dbl: !!h.double, pl: h.played.map((x) => [x.p, x.a, x.r ? 1 : 0]), eff: h.eff.slice(),
        cancel: h.played.filter((x, i) => h.cancel[i]).map((x) => x.p), pw: h.pw.slice(), win: h.win, usagi: !!h.usagi, tie: !!h.tie,
        pts: h.prizeTaken || 0, buff: h.buff, copy: h.copy || null,
      })),
      log: fx,
    };
  }

  // ---- 戦績・マイページ ----
  const num = (v) => (Number.isFinite(+v) ? +v : 0);
  const kj = (a) => (KJ[a] != null ? KJ[a] : '?');
  const ptsText = (n) => (window.JRec && JRec.ptsFor ? JRec.ptsFor(n) : [50, 30, 10, 0]).map((v, k) => (k + 1) + '位' + v).join('・');
  const validRec = (g) => g && Array.isArray(g.scores) && g.scores.length >= 3 && g.scores.length <= 5 && Array.isArray(g.rank) && g.rank.length === g.scores.length;
  const idsOf = (g) => (Array.isArray(g.ids) && g.ids.length === g.scores.length ? g.ids : g.scores.map((_, p) => pidOf(p)));
  const recName = (g, p) => nameOfId(idsOf(g)[p]); // 表示は今の名前（自分の名前を変えても、CPU の呼び方を変えても、そろう）
  async function loadRecs() {
    const res = window.JRec ? await JRec.load() : { list: [] };
    return res.list.filter(validRec);
  }
  // ある人の成績（list は古い順）
  function statsOf(list, id) {
    const gs = [];
    list.forEach((g) => {
      const p = idsOf(g).indexOf(id);
      if (p >= 0) gs.push({ g, p, n: g.scores.length, rank: num(g.rank[p]), sc: num(g.scores[p]), rp: num(g.rankPts && g.rankPts[p]) });
    });
    const sum = (f) => gs.reduce((t, x) => t + f(x), 0);
    const n = gs.length;
    return { gs, n, sc: sum((x) => x.sc), rp: sum((x) => x.rp), tot: sum((x) => x.sc + x.rp), avg: n ? sum((x) => x.rank) / n : 0, first: gs.filter((x) => x.rank === 1).length };
  }
  // 最近 k 戦でいちばん多く出した札
  function favCard(st, k) {
    const cnt = Array(12).fill(0);
    st.gs.slice(-k).forEach(({ g, p }) => (Array.isArray(g.rounds) ? g.rounds : []).forEach((rd) => (Array.isArray(rd.pl) ? rd.pl : []).forEach((x) => {
      const a = num(x[1]);
      if (num(x[0]) === p && a >= 0 && a < 12) cnt[a]++;
    })));
    let best = -1;
    cnt.forEach((v, a) => { if (v > 0 && (best < 0 || v > cnt[best])) best = a; });
    return best < 0 ? null : { a: best, c: cnt[best] };
  }
  // 直近の順位の折れ線（最大20戦）
  function rankChart(st, maxN) {
    const gs = st.gs.slice(-20);
    if (!gs.length) return '<div class="none">まだ対局がありません</div>';
    const W = 320, H = 132, L = 34, R = 10, T = 12, B = 12;
    const x = (k) => (gs.length === 1 ? (L + W - R) / 2 : L + (W - L - R) * k / (gs.length - 1));
    const y = (r) => T + (H - T - B) * (r - 1) / Math.max(1, maxN - 1);
    let h = '<svg class="rchart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="直近の順位">';
    for (let r = 1; r <= maxN; r++) h += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(r) + '" y2="' + y(r) + '" class="gl"/><text x="2" y="' + (y(r) + 4) + '" class="gt">' + r + '位</text>';
    h += '<polyline class="ln" points="' + gs.map((o, k) => x(k).toFixed(1) + ',' + y(o.rank).toFixed(1)).join(' ') + '"/>';
    h += gs.map((o, k) => '<circle class="dt' + (o.rank === 1 ? ' top' : '') + '" cx="' + x(k).toFixed(1) + '" cy="' + y(o.rank).toFixed(1) + '" r="' + (o.rank === 1 ? 5 : 3.6) + '"/>').join('');
    return h + '</svg>';
  }
  // 順位の割合の棒
  function rankBars(st, maxN) {
    if (!st.n) return '';
    let h = '<div class="rbars">';
    for (let r = 1; r <= maxN; r++) {
      const c = st.gs.filter((o) => o.rank === r).length;
      const pc = Math.round(c * 1000 / st.n) / 10;
      h += '<div class="rb2 r' + Math.min(r, 5) + '"><span>' + r + '位</span><i style="--w:' + pc + '%"></i><b>' + pc + '%</b></div>';
    }
    return h + '</div>';
  }

  // マイページ（相手の席からは、その人のページ）
  async function playerPage(id, nf) {
    nf = nf === 3 || nf === 4 || nf === 5 ? nf : NP(); // 順位の重みが人数で違うので、人数ごとにだけ出す

    document.querySelectorAll('.modal.pp').forEach((x) => x.remove());
    const m = document.createElement('div');
    m.className = 'modal pp';
    m.innerHTML = '<div class="box sm fixh mypage"><div class="bh"><b>' + esc(nameOfId(id)) + '</b><button class="ib" id="xr" aria-label="閉じる">' + IC.close + '</button></div><div class="bd"><div class="none">読み込んでいます…</div></div></div>';
    document.body.appendChild(m);
    m.querySelector('#xr').onclick = () => m.remove();
    const all = await loadRecs();
    if (!m.isConnected) return;
    const list = all.filter((g) => g.scores.length === nf);
    const st = statsOf(list, id);
    const maxN = nf;
    const fav = favCard(st, 10);
    const isMe = id === 'me';
    let h = '<div class="bh"><b>' + (isMe ? 'マイページ' : esc(nameOfId(id)) + 'のページ') + '</b><button class="ib" id="xr" aria-label="閉じる">' + IC.close + '</button></div>';
    const avA = [G.A.USHI, G.A.TORA, G.A.USAGI, G.A.TATSU][(+String(id).slice(3) - 1)];
    h += '<div class="pf"><div class="av' + (isMe ? ' me' : '') + '">' + (isMe ? '<b>宴</b>' : A.svg(avA != null ? avA : G.A.NE)) + '</div><div class="pn"><div class="pnr"><b id="pnm">' + esc(nameOfId(id)) + '</b>' +
      (isMe ? '<button class="ib pen" id="edn" aria-label="名前を変える">' + IC.pen + '</button>' : '') + '</div>' + (isMe ? '' : '<small>CPU</small>') + '</div></div>';
    h += '<div class="tabs">' + [[3, '3人'], [4, '4人'], [5, '5人']].map(([k, t]) => '<button class="tb' + (k === nf ? ' on' : '') + '" data-nf="' + k + '">' + t + '</button>').join('') + '</div><div class="bd">';
    h += '<div class="kpi"><div><small>対局</small><b>' + st.n + '<i>戦</i></b></div><div><small>平均順位</small><b>' + (st.n ? st.avg.toFixed(2) : '-') + '</b></div>' +
      '<div><small>1位率</small><b>' + (st.n ? Math.round(st.first * 100 / st.n) : 0) + '<i>%</i></b></div><div><small>通算</small><b>' + fmtPt(st.tot) + '<i>点</i></b></div></div>';
    h += '<div class="lb">直近20戦</div>' + rankChart(st, maxN);
    h += '<div class="pr2"><div class="half"><div class="lb">順位の割合</div>' + (rankBars(st, maxN) || '<div class="none">-</div>') + '</div>' +
      '<div class="half fav"><div class="lb">よく使う札</div>' + (fav ? '<div class="fc">' + cardH({ a: fav.a, r: true }) + '<small>最近10戦で' + fav.c + '回</small></div>' : '<div class="none">-</div>') + '</div></div>';
    const recent = st.gs.slice(-10).reverse();
    if (recent.length) {
      h += '<div class="lb">最近の対局</div><div class="glist">' + recent.map((o, k) =>
        '<button class="gi r' + (o.rank === 1 ? 1 : o.rank === o.n ? 4 : 2) + '" data-k="' + k + '"><b>' + o.rank + '位</b><span>' + esc(String(o.g.at || '')) + '</span><i>' + o.sc + '点<small>+' + fmtPt(o.rp) + '</small></i></button>').join('') + '</div>';
    }
    h += '</div>';
    m.querySelector('.box').innerHTML = h;
    m.querySelector('#xr').onclick = () => m.remove();
    m.querySelectorAll('[data-nf]').forEach((b) => { b.onclick = () => playerPage(id, +b.dataset.nf); });
    m.querySelectorAll('.gi').forEach((b) => { b.onclick = () => { const o = recent[+b.dataset.k]; showGame(o.g); }; });
    const ed = m.querySelector('#edn');
    if (ed) ed.onclick = () => {
      const box = m.querySelector('.pn');
      box.innerHTML = '<input id="nmin" maxlength="' + NAME_MAX + '" autocomplete="off" aria-label="名前"><button class="btn sm pri" id="nmok">決める</button>';
      const inp = box.querySelector('#nmin');
      inp.value = myName;
      inp.focus();
      const ok = () => {
        const v = Array.from(inp.value.replace(/\s+/g, " ").trim()).slice(0, NAME_MAX).join("");
        if (v) { myName = v; try { localStorage.setItem('juunien.name', v); } catch (e) { /* 覚えられなくても、この間は使う */ } }
        playerPage(id, nf);
        refreshTot();
        if (!s) setup();
      };
      box.querySelector('#nmok').onclick = ok;
      inp.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') ok(); });
    };
  }

  // 上の帯の通算成績（自分）
  async function refreshTot() {
    return; // 上の帯の通算の数字は 2026-11-29 にやめた（人のアイコンからマイページへ）
    const el = $('#tot');
    if (!el || !window.JRec) return;
    const g0 = gen;
    const n = NP();
    const st = statsOf((await loadRecs()).filter((g) => g.scores.length === n), 'me');
    if (g0 !== gen || !el.isConnected) return;
    el.innerHTML = '<small>' + n + '人 ' + st.n + '戦</small><b>' + fmtPt(st.tot) + '</b><small>点</small>';
  }

  // 1戦の結果の後に挟む、通算ポイントの画面（同じ人数の対局の通算）
  async function showTotals(savingP, rec) {
    const m = document.createElement('div');
    m.className = 'modal';
    m.innerHTML = '<div class="box sm rec2"><div class="bh"><b>通算ポイント</b></div><div class="none">集計しています…</div></div>';
    document.body.appendChild(m);
    try { await savingP; } catch (e) { /* 記録できなくても、手元の分で出す */ }
    const n = rec.scores.length;
    const list = (await loadRecs()).filter((g) => g.scores.length === n);
    if (!m.isConnected) return;
    const rows = rec.ids.map((id, p) => ({ id, p, st: statsOf(list, id) }));
    rows.sort((a, b) => b.st.tot - a.st.tot);
    const place = (v) => 1 + rows.filter((o) => o.st.tot > v).length;
    let h = '<div class="bh"><b>通算ポイント</b><small>' + n + '人・' + rows[0].st.n + '戦</small></div>';
    h += '<table class="hist sum ttl"><tr><th>順位</th><th></th><th>今回</th><th>素点</th><th>順位点</th><th>合計</th></tr>' +
      rows.map((o) => '<tr class="' + (o.id === 'me' ? 'me' : '') + '"><td><b>' + place(o.st.tot) + '</b></td><th>' + esc(nameOfId(o.id)) + '</th>' +
        '<td class="up">+' + fmtPt(num(rec.scores[o.p]) + num(rec.rankPts[o.p])) + '</td><td>' + o.st.sc + '</td><td>' + fmtPt(o.st.rp) + '</td><td><b>' + fmtPt(o.st.tot) + '</b></td></tr>').join('') + '</table>';
    h += '<div class="lb">今回 = 素点 + 順位点（' + ptsText(n) + '）</div>';
    h += '<div class="row"><button class="btn pri" id="again">もう一度</button><button class="btn" id="home">最初へ</button></div>';
    m.querySelector('.box').innerHTML = h;
    m.querySelector('#again').onclick = () => { m.remove(); startGame(); };
    m.querySelector('#home').onclick = () => { m.remove(); setup(); };
  }

  // 1戦の中身（各局の出した札）
  function showGame(g) {
    const n = g.scores.length;
    const P = range(n);
    const m = document.createElement('div');
    m.className = 'modal';
    const rows = (Array.isArray(g.rounds) ? g.rounds : []).map((rd) => {
      const cells = P.map((p) => {
        const i = (Array.isArray(rd.pl) ? rd.pl : []).findIndex((x) => x[0] === p);
        if (i < 0) return '<td></td>';
        const a = num(rd.pl[i][1]), e = rd.eff ? num(rd.eff[i]) : a;
        const dead = (rd.cancel || []).includes(p);
        return '<td class="' + (dead ? 'dead' : '') + (rd.win === p ? ' w1' : '') + (rd.pl[i][2] ? ' red' : ' yel') + '">' + kj(a) + (e !== a ? '<small>→' + kj(e) + '</small>' : '') + (rd.pw && rd.pw[i] != null ? '<i>' + num(rd.pw[i]) + '</i>' : '') + '</td>';
      }).join('');
      const res = rd.win >= 0 ? esc(recName(g, num(rd.win))) + ' ' + num(rd.pts) : (rd.tie ? '同点' : '相殺') + '・持ち越し';
      return '<tr><th>' + num(rd.r) + (rd.dbl ? '<i class="seal gold">倍</i>' : '') + '<small>親 ' + esc(recName(g, num(rd.oya))) + '</small></th>' + cells + '<td class="rs">' + res + '</td></tr>';
    }).join('');
    m.innerHTML = '<div class="box sm fixh rec2"><div class="bh"><b>' + n + '人の対局</b><button class="ib" id="xr" aria-label="閉じる">' + IC.close + '</button></div><div class="bd">' +
      '<div class="lb"></div>' +
      '<table class="hist games"><tr><th>局</th>' + P.map((p) => '<th>' + esc(recName(g, p)) + '</th>').join('') + '<th>勝ち</th></tr>' + rows + '</table>' +
      '<div class="lb">結果</div><table class="hist sum"><tr><th></th><th>素点</th><th>順位</th><th>順位点</th><th>合計</th></tr>' +
      P.map((p) => '<tr class="' + (idsOf(g)[p] === 'me' ? 'me' : '') + '"><th>' + esc(recName(g, p)) + '</th><td>' + num(g.scores[p]) + '</td><td>' + num(g.rank[p]) + '</td><td>' + fmtPt(num(g.rankPts && g.rankPts[p])) + '</td><td><b>' + fmtPt(num(g.scores[p]) + num(g.rankPts && g.rankPts[p])) + '</b></td></tr>').join('') + '</table></div></div>';
    m.querySelector('.lb').textContent = String(g.at || '');
    document.body.appendChild(m);
    m.querySelector('#xr').onclick = () => m.remove();
  }

  // 1位の紙吹雪（朱・金・白の小さな紙）
  function confetti() {
    const box = document.createElement('div');
    box.className = 'cft';
    const cols = ['#b5372f', '#c99a1e', '#f3d27a', '#fffaf0', '#7d211c'];
    let h = '';
    for (let k = 0; k < 46; k++) {
      h += '<i style="left:' + (Math.random() * 100).toFixed(1) + '%;background:' + cols[k % cols.length] +
        ';animation-delay:' + (Math.random() * 0.9).toFixed(2) + 's;animation-duration:' + (2.2 + Math.random() * 1.6).toFixed(2) + 's;--dx:' + ((Math.random() - 0.5) * 120).toFixed(0) + 'px;--rt:' + ((Math.random() - 0.5) * 1080).toFixed(0) + 'deg"></i>';
    }
    box.innerHTML = h;
    document.body.appendChild(box);
    setTimeout(() => box.remove(), 4500);
  }

  function confirmBox(text, yes, onYes) {
    const m = document.createElement('div');
    m.className = 'modal';
    m.innerHTML = '<div class="box sm"><p class="msg">' + text + '</p><div class="row"><button class="btn pri" id="y">' + yes + '</button><button class="btn" id="n">やめる</button></div></div>';
    document.body.appendChild(m);
    m.querySelector('#y').onclick = () => { m.remove(); onYes(); };
    m.querySelector('#n').onclick = () => m.remove();
  }

  function openRules() {
    const m = document.createElement('div');
    m.className = 'modal';
    m.innerHTML = '<div class="box rules-box"><div class="bh"><b>あそびかた</b><button class="ib" id="xr" aria-label="閉じる">' + IC.close + '</button></div><iframe src="rules.html?in=1" title="あそびかた"></iframe></div>';
    document.body.appendChild(m);
    m.querySelector('#xr').onclick = () => m.remove();
    m.addEventListener('click', (e) => { if (e.target === m) m.remove(); });
  }

  // 切りかえのスイッチ
  const swH = (key, on, label) => '<div class="srow"><b>' + label + '</b><button class="sw' + (on ? ' on' : '') + '" role="switch" aria-checked="' + (on ? 'true' : 'false') + '" aria-label="' + label + '" data-sw="' + key + '"><i></i></button></div>';
  const segH = (key, cur, opts, label) => '<div class="srow"><b>' + label + '</b><div class="tg sm">' + opts.map(([v, t]) => '<button class="' + (v === cur ? 'on' : '') + '" data-' + key + '="' + v + '">' + t + '</button>').join('') + '</div></div>';

  function setup() {
    gen++;
    s = null;
    document.querySelectorAll('.modal,.veil').forEach((x) => x.remove());
    fx.innerHTML = '';
    document.body.classList.remove('mlastbg');
    let sv = null;
    try { sv = window.JSound && JSound.get ? JSound.get() : null; } catch (e) { sv = null; }
    if (sv === 'B' || sv === 'C') { try { JSound.set('A'); } catch (e) { /* 音が無くても動く */ } sv = 'A'; } // 音は A かなしだけ
    let h = '<div class="setup"><h1>十二宴</h1><div class="parade">' + KJ.map((k, a) => '<span>' + A.svg(a) + '</span>').join('') + '</div>';
    h += '<button class="who-me" id="mine"><small>プレイヤー</small><b>' + esc(myName) + '</b><span>マイページ</span></button>';
    h += '<div class="seats4 opt">' +
      segH('n', String(cfg.n), [['3', '3人'], ['4', '4人'], ['5', '5人']], '人数') +
      segH('lv', cfg.lv, [['easy', 'やさしい'], ['normal', 'ふつう'], ['strong', 'つよい']], '強さ') +
      swH('fx', FX === 'mori', '演出') +
      (window.JSound ? swH('snd', sv !== 'off', '音') : '') + '</div>';
    h += '<button class="btn pri big" id="go">はじめる</button><a class="lnk" href="rules.html">あそびかた</a></div>';
    app.innerHTML = h;
    const save = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* 覚えられなくても動く */ } };
    app.querySelectorAll('[data-n]').forEach((b) => { b.onclick = () => { cfg.n = +b.dataset.n; save('juunien.n', cfg.n); setup(); }; });
    app.querySelectorAll('[data-lv]').forEach((b) => { b.onclick = () => { cfg.lv = b.dataset.lv; save('juunien.lv', cfg.lv); setup(); }; });
    app.querySelectorAll('[data-sw]').forEach((b) => {
      b.onclick = () => {
        if (b.dataset.sw === 'fx') { FX = MORI() ? 'normal' : 'mori'; save('juunien.fx', FX); }
        else { try { JSound.set(sv === 'off' ? 'A' : 'off'); } catch (e) { /* 音が無くても動く */ } }
        setup();
      };
    });
    $('#go').onclick = startGame;
    $('#mine').onclick = () => playerPage('me');
  }

  // iPhone: 最初に画面に触れた時（どこでも・1回だけ）に音を有効にする
  let unlocked = false;
  function unlockOnce() {
    if (unlocked) return;
    unlocked = true;
    try { window.JSound && JSound.unlock(); } catch (e) { /* 音が無くても動く */ }
    document.removeEventListener('touchstart', unlockOnce, true);
    document.removeEventListener('pointerdown', unlockOnce, true);
  }
  document.addEventListener('touchstart', unlockOnce, { capture: true, passive: true });
  document.addEventListener('pointerdown', unlockOnce, true);
  // ボタンの音（手札は ui_select を別に鳴らす）
  document.addEventListener('click', (ev) => {
    const b = ev.target && ev.target.closest ? ev.target.closest('button') : null;
    if (!b) return;
    if (b.classList.contains('hb')) return;
    snd('ui_tap');
  }, true);

  let rz = null;
  window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (s && D && $('#board')) { renderBoard(); if (!busy) renderHand(); } }, 150); });
  if (DEMO) {
    // 撮影用: freeze=<CSSセレクタ> の要素が出てから fd ミリ秒後に、動きを止めてその場面のままにする
    if (QS.get('freeze')) {
      const sel = QS.get('freeze'), fd = +QS.get('fd') || 0;
      const mo = new MutationObserver(() => {
        if (!document.querySelector(sel)) return;
        mo.disconnect();
        setTimeout(() => {
          const at = QS.get('at') != null ? +QS.get('at') : -1; // 動きの途中（0〜1）を見る
          if (document.getAnimations) document.getAnimations().forEach((a) => { a.pause(); try { if (at >= 0) a.currentTime = a.effect.getComputedTiming().duration * at; } catch (e) { /* 撮影用 */ } });
          const last = setTimeout(() => 0, 0);
          for (let k = 0; k <= last; k++) clearTimeout(k);
          window.setTimeout = () => 0;
        }, fd);
      });
      mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    }
    if (+QS.get('n') >= 3 && +QS.get('n') <= 5) cfg.n = +QS.get('n');
    startGame();
  } else setup();
})();
