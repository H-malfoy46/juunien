/* 十二支ゲーム共通部品（node でもブラウザでも動く） */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.JCommon = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  // 十二支。idx 0=子 ... 11=亥
  const BR = [
    { k: '子', n: '鼠', yy: 0, el: '水' },
    { k: '丑', n: '牛', yy: 1, el: '土' },
    { k: '寅', n: '虎', yy: 0, el: '木' },
    { k: '卯', n: '兎', yy: 1, el: '木' },
    { k: '辰', n: '龍', yy: 0, el: '土' },
    { k: '巳', n: '蛇', yy: 1, el: '火' },
    { k: '午', n: '馬', yy: 0, el: '火' },
    { k: '未', n: '羊', yy: 1, el: '土' },
    { k: '申', n: '猿', yy: 0, el: '金' },
    { k: '酉', n: '鶏', yy: 1, el: '金' },
    { k: '戌', n: '犬', yy: 0, el: '土' },
    { k: '亥', n: '猪', yy: 1, el: '水' },
  ];
  // 三合（申子辰・巳酉丑・寅午戌・亥卯未）。idx % 4 が同じ3体
  const GROUPS = [
    { name: '水の三合', m: [8, 0, 4] },
    { name: '金の三合', m: [5, 9, 1] },
    { name: '火の三合', m: [2, 6, 10] },
    { name: '木の三合', m: [11, 3, 7] },
  ];
  const groupOf = (i) => i % 4;
  // 六冲（真向かい）
  const opposite = (i) => (i + 6) % 12;
  const circ = (a, b) => { const d = Math.abs(a - b) % 12; return Math.min(d, 12 - d); };

  // 乱数（state.rs に種を持たせるので、状態を複製しても再現できる）
  function next(s) {
    s.rs = (s.rs + 0x6D2B79F5) | 0;
    let t = Math.imul(s.rs ^ (s.rs >>> 15), 1 | s.rs);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const int = (s, n) => Math.floor(next(s) * n);
  function shuffle(s, arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = int(s, i + 1);
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  const pick = (s, arr) => arr[int(s, arr.length)];
  const clone = (o) => JSON.parse(JSON.stringify(o));
  return { BR, GROUPS, groupOf, opposite, circ, rng: { next, int, shuffle, pick }, clone };
});
