/* 十二宴 戦績の記録（1戦ごとに、素点・順位・順位点と、各局の出した札を残す）
   保存先: このブラウザの中（localStorage の juunien.log）。どこにも送らない。
   （共有の保存が使える場所で開いた時だけ、そちらに残す分岐がある。Web 版では使われない） */
(function () {
  // 人数ごとの順位点（1位から順に）
  const PTS = { 3: [50, 20, 0], 4: [50, 30, 10, 0], 5: [50, 30, 15, 5, 0] };
  const ptsFor = (n) => (PTS[n] || PTS[4]).slice();
  const RANK_PTS = PTS[4];
  const LS = 'juunien.log';
  let dbP = null;

  // 共有の記録が使えるか（使えなければ null）
  function getDb() {
    if (!dbP) {
      dbP = (async () => {
        try {
          if (!window.claude || typeof window.claude.use !== 'function') return null;
          return await window.claude.use('db');
        } catch (e) { return null; }
      })();
    }
    return dbP;
  }

  // 順位と順位点（同点は、その順位どうしの順位点を等分する）
  function rankOf(scores) {
    const RANK_PTS = ptsFor(scores.length);
    const order = scores.map((v, p) => p).sort((a, b) => scores[b] - scores[a]);
    const rank = [], pts = [];
    let k = 0;
    while (k < order.length) {
      let e = k;
      while (e + 1 < order.length && scores[order[e + 1]] === scores[order[k]]) e++;
      let sum = 0;
      for (let q = k; q <= e; q++) sum += RANK_PTS[q];
      const share = sum / (e - k + 1);
      for (let q = k; q <= e; q++) { rank[order[q]] = k + 1; pts[order[q]] = share; }
      k = e + 1;
    }
    return { rank, pts };
  }

  function lsRead() {
    try { const v = JSON.parse(localStorage.getItem(LS) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; }
  }
  function lsWrite(list) {
    try { localStorage.setItem(LS, JSON.stringify(list)); return true; } catch (e) { return false; }
  }

  // 1戦を残す。resolve: { where: 'db' | 'local' | 'none' }
  async function save(rec) {
    const id = 'g' + rec.ts;
    const db = await getDb();
    if (db) {
      try { await db.collection('games').doc(id).set(rec); return { where: 'db' }; } catch (e) { /* 下のブラウザ保存へ */ }
    }
    const list = lsRead();
    list.push(Object.assign({ id }, rec));
    return { where: lsWrite(list) ? 'local' : 'none' };
  }

  // すべての記録（古い順）。resolve: { list, where, slow }
  async function load() {
    const db = await getDb();
    if (db) {
      try {
        const snap = await Promise.race([
          db.collection('games').orderBy('ts').limit(1000).get(),
          new Promise((_, rj) => setTimeout(() => rj({ code: 'timeout' }), 10000)),
        ]);
        return { list: snap.docs.map((d) => Object.assign({ id: d.id }, d.data())), where: 'db' };
      } catch (e) {
        return { list: lsRead(), where: 'local', slow: e && e.code === 'timeout' };
      }
    }
    return { list: lsRead(), where: 'local' };
  }

  window.JRec = { RANK_PTS, ptsFor, rankOf, save, load };
})();
