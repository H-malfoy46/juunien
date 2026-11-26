/*
 * 十二宴 効果音（sound.js）
 * 2026-11-25 第1版
 *
 * 音のファイルは使わず、ブラウザの中（Web Audio API）で波形を合成して鳴らす。
 * 外部の素材・音色データは使っていない（ライセンス: 自作）。
 *
 * 使い方
 *   JSound.unlock()            最初のタップで呼ぶ（iPhone は操作の中でないと音が出ないため）
 *   JSound.play('card_flip')   名前の音を鳴らす。opts は任意 { vol: 0〜2 }
 *   JSound.set('A'|'B'|'C'|'off') / JSound.get()   音の案の切りかえ（localStorage 'juunien.snd'）
 *
 * 案
 *   A 和太鼓・拍子木・鉦（かね）・三味線風のはじく音。力強い
 *   B 小鼓・鈴・琴・笛。華やかで上品
 *   C 軽いポップ（丸い電子音・キック・鉄琴風）
 *
 * 決まり: 知らない名前・音なし・AudioContext が無い時は何もしない（例外を出さない）。
 *         全体は主ボリューム＋コンプレッサー（リミッター代わり）を通し、同時に鳴っても割れにくくする。
 */
(function (root) {
  'use strict';

  var KEY = 'juunien.snd';
  var KITS = ['A', 'B', 'C', 'off'];
  var MASTER_VOL = 0.5;
  var MAX_VOICES = 80;

  var C = null;        // AudioContext
  var MASTER = null;   // 主ボリューム
  var BUS = null;      // 1回の play 用の音量
  var K = null;        // いま使う案（楽器のセット）
  var NOISE = null;    // ホワイトノイズの元
  var KS_CACHE = {};
  var KS_COUNT = 0;
  var ENDS = [];       // 鳴っている音の終わる時刻（同時に鳴る数の上限に使う）
  var last = {};
  var mode = 'A';

  // ---------- 設定の読み書き ----------
  try {
    var saved = root.localStorage && root.localStorage.getItem(KEY);
    if (saved && KITS.indexOf(saved) >= 0) mode = saved;
  } catch (e) { /* 読めなくても初期値 A */ }

  // ---------- 土台 ----------
  function getCtx() {
    if (C) return C;
    try {
      var AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return null;
      C = new AC();
      MASTER = C.createGain();
      MASTER.gain.value = MASTER_VOL;
      var comp = C.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.knee.value = 10;
      comp.ratio.value = 14;
      comp.attack.value = 0.002;
      comp.release.value = 0.12;
      MASTER.connect(comp);
      comp.connect(C.destination);
    } catch (e) {
      C = null;
    }
    return C;
  }

  function track(node, end) {
    ENDS.push(end);
    node.onended = function () { try { node.disconnect(); } catch (e) {} };
  }

  function noiseBuf() {
    if (NOISE) return NOISE;
    var n = Math.floor(C.sampleRate * 2);
    NOISE = C.createBuffer(1, n, C.sampleRate);
    var d = NOISE.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return NOISE;
  }

  function mf(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  // 陽音階（お正月・祭りの明るい五音）: レ ミ ソ ラ シ
  var YO = [0, 2, 5, 7, 9];
  // 都節（しっとり・さびしい五音）: ミ ファ ラ シ ド
  var MIYAKO = [0, 1, 5, 7, 8];
  function scale(sc, base, i) {
    var o = Math.floor(i / 5), k = ((i % 5) + 5) % 5;
    return mf(base + o * 12 + sc[k]);
  }
  function Y(i) { return scale(YO, 62 + K.oct, i); }
  function M(i) { return scale(MIYAKO, 64 + K.oct, i); }

  function pos(v) { return v > 0.0002 ? v : 0.0002; }

  // 基本の音（発振器＋包絡）
  // o: type, a(立ち上がり), hold, f2(行き先の高さ), glide, lp/hp(フィルター), q, vib{rate, depth}, det
  function tone(t, f, dur, v, o) {
    o = o || {};
    var s = C.createOscillator(), g = C.createGain();
    s.type = o.type || 'sine';
    s.frequency.setValueAtTime(f, t);
    if (o.f2) s.frequency.exponentialRampToValueAtTime(o.f2, t + (o.glide || dur));
    if (o.det) s.detune.value = o.det;
    var a = o.a || 0.004;
    v = pos(v);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + a);
    if (o.hold) g.gain.setValueAtTime(v, t + a + o.hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    var head = s;
    if (o.lp || o.hp) {
      var fl = C.createBiquadFilter();
      fl.type = o.lp ? 'lowpass' : 'highpass';
      fl.frequency.value = o.lp || o.hp;
      fl.Q.value = o.q || 0.7;
      s.connect(fl);
      head = fl;
    }
    head.connect(g);
    g.connect(BUS);
    if (o.vib) {
      var l = C.createOscillator(), lg = C.createGain();
      l.frequency.value = o.vib.rate;
      lg.gain.value = o.vib.depth;
      l.connect(lg);
      lg.connect(s.frequency);
      l.start(t);
      l.stop(t + dur + 0.03);
      track(l, t + dur);
    }
    s.start(t);
    s.stop(t + dur + 0.03);
    track(s, t + dur);
  }

  // ノイズ（紙・風・打面）
  // o: ft(フィルターの種類), ff(周波数), ff2(行き先), q, a
  function noise(t, dur, v, o) {
    o = o || {};
    var s = C.createBufferSource(), g = C.createGain(), fl = C.createBiquadFilter();
    s.buffer = noiseBuf();
    fl.type = o.ft || 'bandpass';
    fl.frequency.setValueAtTime(o.ff || 2000, t);
    if (o.ff2) fl.frequency.exponentialRampToValueAtTime(o.ff2, t + dur);
    fl.Q.value = o.q || 1;
    var a = o.a || 0.003;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(pos(v), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl);
    fl.connect(g);
    g.connect(BUS);
    s.start(t, Math.random() * 1.5);
    s.stop(t + dur + 0.03);
    track(s, t + dur);
  }

  // はじく弦（カープラス・ストロング法。琴・三味線風）
  function ksBuf(f, dur, bright, decay) {
    var key = Math.round(f) + '|' + dur.toFixed(2) + '|' + bright + '|' + decay;
    if (KS_CACHE[key]) return KS_CACHE[key];
    if (KS_COUNT > 120) { KS_CACHE = {}; KS_COUNT = 0; }
    var sr = C.sampleRate, n = Math.floor(sr * dur), N = Math.max(2, Math.round(sr / f));
    var b = C.createBuffer(1, n, sr), d = b.getChannelData(0);
    var p = 0, i, mx = 0;
    for (i = 0; i < N && i < n; i++) { p += bright * ((Math.random() * 2 - 1) - p); d[i] = p; if (Math.abs(p) > mx) mx = Math.abs(p); }
    var sc = mx > 0 ? 1 / mx : 1;
    for (i = 0; i < N && i < n; i++) d[i] *= sc;
    for (i = N; i < n; i++) d[i] = decay * 0.5 * (d[i - N] + d[i - N - 1 < 0 ? 0 : i - N - 1]);
    var fade = Math.min(n, Math.floor(sr * 0.02));
    for (i = 0; i < fade; i++) d[n - 1 - i] *= i / fade;
    KS_CACHE[key] = b;
    KS_COUNT++;
    return b;
  }
  function ks(t, f, dur, v, bright, decay) {
    var s = C.createBufferSource(), g = C.createGain();
    s.buffer = ksBuf(f, dur, bright, decay);
    g.gain.value = v;
    s.connect(g);
    g.connect(BUS);
    s.start(t);
    track(s, t + dur);
  }

  // 鐘・鈴（倍音がずれた正弦波を重ねる）
  function bellish(t, f, v, dur, ratios, amps) {
    for (var i = 0; i < ratios.length; i++) {
      tone(t, f * ratios[i], dur / (1 + i * 0.6), v * amps[i], { a: 0.002 });
    }
  }

  // 共通の部品
  function paper(t, v, f) {
    noise(t, 0.06, v, { ff: f || 2000, q: 0.8 });
    noise(t, 0.05, v * 0.5, { ft: 'lowpass', ff: 450 });
  }
  function swish(t, dur, v, f1, f2) {
    noise(t, dur, v, { ff: f1, ff2: f2, q: 1.2, a: dur * 0.45 });
  }

  // ---------- 案（楽器のセット） ----------
  var KIT = {
    // A 和太鼓・拍子木・鉦・三味線風
    A: {
      oct: 0, vt: 'triangle', cntF: 2100, cntT: 'sine',
      hit: function (t, v) {
        tone(t, 140, 0.6, v, { f2: 58, glide: 0.25 });
        tone(t, 72, 0.5, v * 0.6);
        noise(t, 0.08, v * 0.45, { ft: 'lowpass', ff: 700 });
      },
      tick: function (t, v, p) {
        p = p || 1;
        tone(t, 2350 * p, 0.07, v * 0.55);
        tone(t, 3520 * p, 0.05, v * 0.25);
        noise(t, 0.035, v * 0.5, { ff: 2800 * p, q: 6 });
      },
      pluck: function (t, f, v, dur) {
        ks(t, f, dur || 0.7, v, 0.95, 0.993);
        noise(t, 0.015, v * 0.3, { ff: 3200, q: 2 });
      },
      bell: function (t, f, v, dur) {
        bellish(t, f, v, dur || 1.2, [1, 2.76, 5.4, 8.93], [1, 0.5, 0.25, 0.12]);
      },
      lead: function (t, f, dur, v) { KIT.A.pluck(t, f, v, Math.max(0.4, dur + 0.25)); },
      low: function (t, v) {
        tone(t, 110, 0.9, v, { f2: 45, glide: 0.4 });
        tone(t, 55, 0.8, v * 0.7);
        noise(t, 0.1, v * 0.5, { ft: 'lowpass', ff: 500 });
      }
    },
    // B 小鼓・鈴・琴・笛
    B: {
      oct: 0, vt: 'sine', cntF: 3300, cntT: 'sine',
      hit: function (t, v) {
        tone(t, 420, 0.25, v * 0.8, { f2: 300, glide: 0.08 });
        tone(t, 840, 0.08, v * 0.15);
        noise(t, 0.03, v * 0.3, { ff: 1300, q: 1.5 });
      },
      tick: function (t, v, p) {
        p = p || 1;
        tone(t, 4200 * p, 0.12, v * 0.22);
        tone(t + 0.007, 5650 * p, 0.10, v * 0.18);
        tone(t + 0.013, 6900 * p, 0.08, v * 0.14);
        noise(t, 0.04, v * 0.15, { ft: 'highpass', ff: 7000 });
      },
      pluck: function (t, f, v, dur) { ks(t, f, dur || 1.0, v, 0.6, 0.996); },
      bell: function (t, f, v, dur) {
        bellish(t, f * 2, v * 0.7, dur || 1.0, [1, 2.0, 3.01, 4.2], [1, 0.35, 0.2, 0.1]);
        KIT.B.tick(t + 0.02, v * 0.6, 1);
      },
      lead: function (t, f, dur, v) {
        tone(t, f, dur, v, { a: 0.04, hold: dur * 0.5, vib: { rate: 5.5, depth: f * 0.012 } });
        tone(t, f * 2, dur, v * 0.12, { a: 0.05 });
        noise(t, dur, v * 0.12, { ff: f * 2, q: 2, a: 0.03 });
      },
      low: function (t, v) {
        tone(t, 170, 0.45, v, { f2: 110, glide: 0.15 });
        noise(t, 0.04, v * 0.3, { ff: 900, q: 1 });
      }
    },
    // C 軽いポップ
    C: {
      oct: 12, vt: 'square', cntF: 1760, cntT: 'square',
      hit: function (t, v) {
        tone(t, 160, 0.25, v, { f2: 45, glide: 0.12 });
        tone(t, 1800, 0.012, v * 0.12, { type: 'square' });
      },
      tick: function (t, v, p) {
        p = p || 1;
        tone(t, 1320 * p, 0.045, v * 0.3, { type: 'square', lp: 4000 });
      },
      pluck: function (t, f, v, dur) {
        var d = Math.min(0.45, (dur || 0.35));
        tone(t, f, d, v * 0.8);
        tone(t, f * 4, 0.06, v * 0.2);
      },
      bell: function (t, f, v, dur) {
        tone(t, f * 2, (dur || 0.8) * 0.7, v * 0.6);
        tone(t, f * 6, 0.25, v * 0.15);
      },
      lead: function (t, f, dur, v) {
        tone(t, f, dur, v * 0.55, { type: 'square', lp: 2400, a: 0.01, hold: dur * 0.5 });
      },
      low: function (t, v) {
        tone(t, 130, 0.4, v, { f2: 38, glide: 0.2 });
        noise(t, 0.05, v * 0.3, { ft: 'lowpass', ff: 1200 });
      }
    }
  };

  // ---------- 音の中身（案に共通のレシピ。楽器は K が案ごとに変わる） ----------
  var R = {};

  R.ui_tap = function (t) { K.tick(t, 0.32, 1.05); };
  R.ui_select = function (t) {
    K.tick(t, 0.25);
    K.pluck(t + 0.01, Y(7), 0.3, 0.35);
    K.pluck(t + 0.07, Y(9), 0.3, 0.4);
  };
  R.card_place = function (t) {
    paper(t, 0.45);
    tone(t, 200, 0.09, 0.25, { f2: 120 });
    K.tick(t + 0.005, 0.12, 0.7);
  };
  R.card_flip = function (t) {
    swish(t, 0.12, 0.3, 1500, 5000);
    paper(t + 0.1, 0.3, 2600);
    K.tick(t + 0.11, 0.2, 1.2);
  };
  R.clash = function (t) {
    K.hit(t, 0.6);
    K.hit(t + 0.035, 0.5);
    K.tick(t, 0.45, 0.8);
    K.tick(t + 0.035, 0.45, 0.9);
    K.bell(t, 622, 0.18, 0.5);
    K.bell(t, 659, 0.18, 0.5);
    swish(t + 0.03, 0.3, 0.22, 3000, 400);
  };
  R.seal = function (t) {
    swish(t, 0.18, 0.28, 600, 2500);
    K.tick(t + 0.16, 0.5, 0.85);
    K.tick(t + 0.22, 0.42, 0.7);
    K.hit(t + 0.22, 0.4);
    tone(t + 0.22, 180, 0.35, 0.18, { type: 'triangle', f2: 90 });
  };
  R.power = function (t) {
    for (var i = 0; i < 4; i++) K.pluck(t + i * 0.055, Y(5 + i), 0.26, 0.35);
    K.bell(t + 0.22, Y(10), 0.25, 0.45);
  };
  R.win_round = function (t) {
    K.hit(t, 0.55);
    K.pluck(t, Y(5), 0.28, 0.6);
    K.pluck(t + 0.07, Y(7), 0.28, 0.6);
    K.pluck(t + 0.14, Y(10), 0.32, 0.8);
    K.bell(t + 0.14, Y(10), 0.26, 1.0);
    K.tick(t + 0.14, 0.25, 1.2);
  };
  R.take = function (t) {
    swish(t, 0.15, 0.28, 800, 3000);
    K.pluck(t + 0.08, Y(7), 0.28, 0.3);
    K.pluck(t + 0.13, Y(10), 0.28, 0.4);
    paper(t + 0.16, 0.3);
  };
  R.count = function (t) {
    tone(t, K.cntF, 0.045, 0.12, { type: K.cntT, lp: 5000 });
  };
  R.carry = function (t) {
    swish(t, 0.25, 0.22, 500, 1500);
    K.pluck(t + 0.05, Y(7), 0.25, 0.5);
    K.pluck(t + 0.22, Y(7), 0.2, 0.45);
    K.tick(t + 0.22, 0.18, 0.9);
  };
  R.draw = function (t) {
    swish(t, 0.09, 0.28, 2500, 5000);
    paper(t + 0.06, 0.28, 2400);
  };
  R.discard = function (t) {
    swish(t, 0.14, 0.26, 3000, 800);
    paper(t + 0.1, 0.38, 1500);
    tone(t + 0.1, 160, 0.12, 0.18, { f2: 100 });
  };
  R.steal = function (t) {
    swish(t, 0.2, 0.28, 4000, 700);
    K.pluck(t, M(4), 0.26, 0.4);
    K.pluck(t + 0.09, M(3), 0.26, 0.4);
    K.pluck(t + 0.18, M(1), 0.28, 0.5);
    K.hit(t + 0.18, 0.28);
  };
  R.double = function (t) {
    K.hit(t, 0.6);
    K.hit(t + 0.13, 0.7);
    K.bell(t + 0.13, Y(10), 0.28, 0.8);
    K.tick(t + 0.13, 0.28, 1.3);
  };
  R.triple = function (t) {
    K.hit(t, 0.5);
    K.hit(t + 0.11, 0.6);
    K.hit(t + 0.22, 0.75);
    K.bell(t + 0.22, Y(10), 0.24, 1.0);
    K.bell(t + 0.22, Y(12), 0.18, 1.0);
    K.bell(t + 0.22, Y(15), 0.13, 1.0);
    for (var i = 0; i < 6; i++) K.tick(t + 0.3 + i * 0.05, 0.11, 1.4 + i * 0.05);
  };
  R.round_start = function (t) {
    K.tick(t, 0.55);
    K.tick(t + 0.2, 0.55);
    K.hit(t + 0.42, 0.55);
    var s = [0, 2, 4, 5];
    for (var i = 0; i < s.length; i++) K.pluck(t + 0.42 + i * 0.025, Y(s[i] + 5), 0.2, 0.7);
  };
  R.last_round = function (t) {
    // 拍子木の「刻み」（だんだん速く）→ 大きく一打 → 鐘と和音
    var gaps = [0.22, 0.18, 0.15, 0.12, 0.1, 0.08, 0.07, 0.06, 0.05, 0.05];
    var x = t;
    for (var i = 0; i < gaps.length; i++) {
      K.tick(x, 0.3 + i * 0.03, 1);
      x += gaps[i];
    }
    K.low(x, 0.8);
    K.hit(x, 0.5);
    K.bell(x, Y(5), 0.22, 1.2);
    K.bell(x, Y(10), 0.18, 1.2);
    var s = [5, 7, 9, 10, 12];
    for (var j = 0; j < s.length; j++) K.pluck(x + 0.02 + j * 0.03, Y(s[j]), 0.2, 0.9);
    K.hit(x + 0.3, 0.45);
  };
  R.reshuffle = function (t) {
    var off = [0, 0.04, 0.09, 0.13, 0.17, 0.22, 0.26, 0.3, 0.35, 0.39];
    for (var i = 0; i < off.length; i++) paper(t + off[i], 0.15 + (i % 2) * 0.05, 1600 + (i % 3) * 500);
    K.tick(t + 0.48, 0.3, 0.9);
  };

  // 動物の能力
  R.skill_ne = function (t) {
    for (var i = 0; i < 3; i++) tone(t + i * 0.085, 2200, 0.06, 0.16, { type: K.vt, f2: 3200, glide: 0.05, lp: 6000 });
    K.tick(t + 0.27, 0.18, 1.5);
  };
  R.skill_ushi = function (t) {
    K.hit(t, 0.65);
    tone(t + 0.05, 110, 0.55, 0.26, { f2: 85, type: 'sawtooth', lp: 500, a: 0.06 });
  };
  R.skill_tora = function (t) {
    noise(t, 0.5, 0.3, { ft: 'lowpass', ff: 900, a: 0.05 });
    tone(t, 170, 0.5, 0.26, { f2: 90, type: 'sawtooth', lp: 700, vib: { rate: 28, depth: 15 } });
    K.hit(t, 0.45);
  };
  R.skill_usagi = function (t) {
    tone(t, 420, 0.12, 0.26, { f2: 1000, glide: 0.1, type: K.vt, lp: 5000 });
    tone(t + 0.16, 520, 0.14, 0.26, { f2: 1250, glide: 0.1, type: K.vt, lp: 5000 });
    K.tick(t + 0.3, 0.22, 1.3);
  };
  R.skill_tatsu = function (t) {
    swish(t, 0.5, 0.28, 300, 3000);
    tone(t, 55, 0.9, 0.26, { a: 0.2, type: 'triangle' });
    K.hit(t + 0.45, 0.55);
    K.bell(t + 0.45, Y(5), 0.2, 0.9);
    K.bell(t + 0.45, Y(7), 0.16, 0.9);
    K.bell(t + 0.45, Y(10), 0.14, 0.9);
  };
  R.skill_mi = function (t) {
    noise(t, 0.55, 0.22, { ft: 'highpass', ff: 5000, a: 0.2 });
    tone(t, 300, 0.5, 0.1, { f2: 220, vib: { rate: 6, depth: 40 } });
  };
  R.skill_uma = function (t) {
    var off = [0, 0.07, 0.14, 0.32, 0.39, 0.46];
    for (var i = 0; i < off.length; i++) {
      K.tick(t + off[i], 0.3, 0.55);
      tone(t + off[i], 260, 0.06, 0.14, { f2: 180 });
    }
  };
  R.skill_hitsuji = function (t) {
    tone(t, Y(7), 0.3, 0.16, { type: K.vt, lp: 3000, a: 0.03, vib: { rate: 7, depth: Y(7) * 0.03 } });
    tone(t + 0.28, Y(6), 0.38, 0.14, { type: K.vt, lp: 3000, a: 0.03, vib: { rate: 7, depth: Y(6) * 0.03 } });
    K.bell(t + 0.05, Y(12), 0.08, 0.5);
  };
  R.skill_saru = function (t) {
    var n = [7, 9, 7, 10, 8, 11];
    for (var i = 0; i < n.length; i++) K.pluck(t + i * 0.045, Y(n[i]), 0.22, 0.25);
    K.tick(t + 0.3, 0.22, 1.2);
  };
  R.skill_tori = function (t) {
    var o = { type: K.vt, lp: 4000, a: 0.01 };
    tone(t, Y(10), 0.08, 0.18, o);
    tone(t + 0.1, Y(12), 0.08, 0.18, o);
    tone(t + 0.2, Y(12), 0.08, 0.18, o);
    tone(t + 0.3, Y(13), 0.4, 0.2, { type: K.vt, lp: 4000, a: 0.02, f2: Y(10), glide: 0.4 });
  };
  R.skill_inu = function (t) {
    tone(t, 620, 0.12, 0.26, { f2: 420, type: 'sawtooth', lp: 1500 });
    tone(t + 0.18, 640, 0.13, 0.26, { f2: 410, type: 'sawtooth', lp: 1500 });
  };
  R.skill_ino = function (t) {
    noise(t, 0.45, 0.28, { ft: 'lowpass', ff: 200, ff2: 1500, a: 0.35 });
    tone(t, 70, 0.45, 0.22, { f2: 120, type: 'sawtooth', lp: 400, a: 0.3 });
    K.low(t + 0.42, 0.75);
    paper(t + 0.42, 0.25, 900);
  };

  // 順位
  R.rank_1 = function (t) {
    K.hit(t, 0.6);
    var n = [5, 7, 8, 10];
    for (var i = 0; i < n.length; i++) K.lead(t + i * 0.12, Y(n[i]), 0.13, 0.28);
    K.hit(t + 0.48, 0.55);
    K.hit(t + 0.6, 0.6);
    K.lead(t + 0.48, Y(12), 0.55, 0.3);
    K.bell(t + 0.48, Y(10), 0.18, 1.0);
    K.bell(t + 0.48, Y(12), 0.15, 1.0);
    for (var j = 0; j < 5; j++) K.pluck(t + 0.5 + j * 0.03, Y(5 + j), 0.16, 0.8);
    for (var k = 0; k < 6; k++) K.tick(t + 0.7 + k * 0.06, 0.12, 1.3 + k * 0.04);
    K.low(t + 1.15, 0.7);
    K.bell(t + 1.15, Y(15), 0.22, 1.1);
    K.bell(t + 1.15, Y(10), 0.16, 1.1);
  };
  R.rank_2 = function (t) {
    K.hit(t, 0.5);
    var n = [5, 7, 9];
    for (var i = 0; i < n.length; i++) K.lead(t + i * 0.12, Y(n[i]), 0.13, 0.26);
    K.hit(t + 0.36, 0.5);
    K.bell(t + 0.36, Y(9), 0.18, 0.9);
    K.bell(t + 0.36, Y(12), 0.14, 0.9);
  };
  R.rank_3 = function (t) {
    K.tick(t, 0.35);
    K.pluck(t + 0.02, Y(5), 0.24, 0.5);
    K.pluck(t + 0.14, Y(7), 0.24, 0.6);
    K.bell(t + 0.14, Y(7), 0.14, 0.7);
  };
  R.rank_4 = function (t) {
    var n = [7, 6, 4, 3];
    for (var i = 0; i < n.length; i++) K.pluck(t + i * 0.22, M(n[i]), 0.2, 0.6);
    tone(t + 0.88, 300, 0.55, 0.1, { f2: 190, type: 'sine', a: 0.03 });
    K.hit(t + 0.9, 0.22);
  };

  // ---------- 公開する口 ----------
  var GAP = { count: 0.025 };

  function play(name, opts) {
    try {
      if (mode === 'off') return;
      var rec = R[name];
      if (!rec) return;
      var c = getCtx();
      if (!c || !MASTER) return;
      if (c.state !== 'running') {
        // 止まっている間に予約すると、再開した時にまとめて鳴ってしまうので、今回は鳴らさない
        if (c.resume) { try { c.resume(); } catch (e) {} }
        return;
      }
      var now = c.currentTime;
      ENDS = ENDS.filter(function (e) { return e > now; });
      if (ENDS.length > MAX_VOICES) return;
      var gap = GAP[name] !== undefined ? GAP[name] : 0.03;
      if (last[name] !== undefined && now - last[name] < gap) return;
      last[name] = now;
      var vol = opts && typeof opts.vol === 'number' ? opts.vol : 1;
      if (!(vol > 0)) return;
      if (vol > 2) vol = 2;
      BUS = c.createGain();
      BUS.gain.value = vol;
      BUS.connect(MASTER);
      K = KIT[mode] || KIT.A;
      rec(now + 0.01);
    } catch (e) {
      /* 音が鳴らなくてもゲームは止めない */
    }
  }

  function unlock() {
    try {
      var c = getCtx();
      if (!c) return;
      if (c.state === 'suspended' && c.resume) c.resume();
      // iPhone 向け: 無音を一度鳴らして音を出せる状態にする
      var b = c.createBuffer(1, 1, c.sampleRate);
      var s = c.createBufferSource();
      s.buffer = b;
      s.connect(c.destination);
      s.start(0);
    } catch (e) { /* 何もしない */ }
  }

  function set(x) {
    if (KITS.indexOf(x) < 0) return;
    mode = x;
    try { if (root.localStorage) root.localStorage.setItem(KEY, x); } catch (e) { /* 保存できなくても続ける */ }
  }

  function get() { return mode; }

  var api = {
    play: play,
    unlock: unlock,
    set: set,
    get: get,
    names: function () { return Object.keys(R); }
  };
  root.JSound = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
