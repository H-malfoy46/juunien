/* 案1 十二支の宴: 十二支の絵（オリジナルのSVG）。ゲーム画面とあそびかたの両方で使う */
(function (root) {
  const K = '#2a1d17';   // 墨
  const P = '#fffaf0';   // 生成り
  const R = '#b5372f';   // 朱
  const G = '#c99a1e';   // 金
  const g0 = '<g fill="' + P + '" stroke="' + K + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">';
  const ART = [
    // 子（鼠）: 横向き。丸い耳・とがった鼻・長いしっぽ
    '<path d="M50 44c8 3 9 11 1 13-6 2-8 5-3 7" fill="none"/>' +
    '<ellipse cx="36" cy="40" rx="16" ry="11" fill="#d9d2c6"/>' +
    '<circle cx="26" cy="27" r="6.5" fill="#e7b9a9"/><circle cx="26" cy="27" r="3" fill="#f3d6cb" stroke="none"/>' +
    '<path d="M6 41c4-7 12-12 21-10l3 13c-9 3-17 2-24-3z" fill="#d9d2c6"/>' +
    '<circle cx="17" cy="36" r="1.7" fill="' + K + '" stroke="none"/><circle cx="6.5" cy="41" r="1.6" fill="' + K + '" stroke="none"/>' +
    '<path d="M10 42l-7-2M10 43.5l-7 3" stroke-width="1.2" fill="none"/>' +
    '<path d="M30 50l-2 4M42 50l1 4" fill="none"/>',
    // 丑（牛）: 正面。角・鼻輪
    '<path d="M20 18C10 17 5 11 8 4c2 6 8 9 15 9z" fill="#efe1b8"/><path d="M44 18c10-1 15-7 12-14-2 6-8 9-15 9z" fill="#efe1b8"/>' +
    '<ellipse cx="11" cy="27" rx="7" ry="3.6" transform="rotate(-18 11 27)" fill="#4a3a30"/><ellipse cx="53" cy="27" rx="7" ry="3.6" transform="rotate(18 53 27)" fill="#4a3a30"/>' +
    '<path d="M18 17q14-6 28 0l1 20q0 8-7 11H24q-7-3-7-11z" fill="#4a3a30"/>' +
    '<path d="M27 16q5 6 10 0" fill="none" stroke="' + P + '"/>' +
    '<circle cx="25" cy="29" r="2" fill="' + P + '" stroke="none"/><circle cx="39" cy="29" r="2" fill="' + P + '" stroke="none"/>' +
    '<ellipse cx="32" cy="48" rx="13" ry="8" fill="#e7c9b0"/>' +
    '<ellipse cx="27" cy="48" rx="1.8" ry="2.4" fill="' + K + '" stroke="none"/><ellipse cx="37" cy="48" rx="1.8" ry="2.4" fill="' + K + '" stroke="none"/>' +
    '<path d="M28 53q4 7 8 0" fill="none" stroke="' + G + '" stroke-width="2.6"/>',
    // 寅（虎）: 正面。額の「王」の縞
    '<circle cx="15" cy="16" r="7" fill="#e3a446"/><circle cx="49" cy="16" r="7" fill="#e3a446"/>' +
    '<circle cx="15" cy="17" r="3" fill="' + P + '" stroke="none"/><circle cx="49" cy="17" r="3" fill="' + P + '" stroke="none"/>' +
    '<ellipse cx="32" cy="35" rx="22" ry="19" fill="#e3a446"/>' +
    '<path d="M26 20h12M25 24h14M27 28h10M32 20v8" fill="none" stroke-width="2.2"/>' +
    '<path d="M10 31l7 1.5M10 37l7-.5M54 31l-7 1.5M54 37l-7-.5" fill="none" stroke-width="2.2"/>' +
    '<ellipse cx="32" cy="44" rx="10" ry="7" fill="' + P + '"/>' +
    '<ellipse cx="24" cy="33" rx="2.8" ry="2" fill="' + K + '" stroke="none"/><ellipse cx="40" cy="33" rx="2.8" ry="2" fill="' + K + '" stroke="none"/>' +
    '<path d="M29 39h6l-3 3z" fill="' + K + '"/><path d="M32 42v2.5M32 44.5q-3 3-6 1M32 44.5q3 3 6 1" fill="none" stroke-width="1.6"/>',
    // 卯（兎）: 長い耳・赤い目
    '<ellipse cx="24" cy="17" rx="5.5" ry="14" transform="rotate(-8 24 17)"/><ellipse cx="40" cy="17" rx="5.5" ry="14" transform="rotate(8 40 17)"/>' +
    '<ellipse cx="24" cy="18" rx="2.2" ry="10" transform="rotate(-8 24 18)" fill="#efc2b6" stroke="none"/><ellipse cx="40" cy="18" rx="2.2" ry="10" transform="rotate(8 40 18)" fill="#efc2b6" stroke="none"/>' +
    '<circle cx="32" cy="42" r="16"/>' +
    '<circle cx="25.5" cy="40" r="2.2" fill="' + R + '" stroke="none"/><circle cx="38.5" cy="40" r="2.2" fill="' + R + '" stroke="none"/>' +
    '<ellipse cx="22" cy="47" rx="3" ry="1.8" fill="#f2cfc4" stroke="none"/><ellipse cx="42" cy="47" rx="3" ry="1.8" fill="#f2cfc4" stroke="none"/>' +
    '<path d="M30 45h4l-2 2z" fill="#d98b80"/><path d="M32 47q-2 3-4 2M32 47q2 3 4 2" fill="none" stroke-width="1.5"/>',
    // 辰（龍）: 横向き。角・ひげ・たてがみ
    '<path d="M48 26l9-5-3 8 8 2-7 4 6 6-10-1z" fill="' + R + '"/>' +
    '<path d="M34 21l6-13M38 13l6-2M42 22l8-12M47 14l7-1" fill="none" stroke="' + G + '" stroke-width="2.6"/>' +
    '<path d="M8 30c4-6 16-10 28-10 10 0 16 6 16 14s-6 12-14 12l-10-2c-6 0-14-2-18-6-4-2-4-6-2-8z" fill="#8fb39a"/>' +
    '<path d="M10 37c8 1 14 1 20-1" fill="none"/>' +
    '<circle cx="30" cy="28" r="3.2"/><circle cx="30.5" cy="28" r="1.5" fill="' + K + '" stroke="none"/>' +
    '<path d="M25 24q5-3 10 1" fill="none"/><circle cx="12" cy="31" r="1.2" fill="' + K + '" stroke="none"/>' +
    '<path d="M12 34c-8 6-8 16 0 20 4 2 6 6 2 8M17 39c-2 9 4 13 8 11" fill="none" stroke-width="1.5"/>' +
    '<path d="M40 46l2 5M46 44l3 4" fill="none" stroke-width="1.5"/>',
    // 巳（白蛇）: とぐろ・赤い舌
    '<path d="M14 54C4 54 4 42 16 42h26c14 0 14-15 0-15H28c-10 0-10-12 0-12h8" fill="none" stroke-width="10"/>' +
    '<path d="M14 54C4 54 4 42 16 42h26c14 0 14-15 0-15H28c-10 0-10-12 0-12h8" fill="none" stroke="' + P + '" stroke-width="6.5"/>' +
    '<path d="M18 42v0M26 42v0M34 42v0M42 27v0M34 27v0" stroke="#d8cdb8" stroke-width="3"/>' +
    '<path d="M14 54l-8 1" stroke-width="2"/>' +
    '<ellipse cx="41" cy="14" rx="7" ry="5"/><circle cx="42.5" cy="12" r="1.2" fill="' + R + '" stroke="none"/>' +
    '<path d="M48 14h5l2-2.5M53 14l2 2.5" fill="none" stroke="' + R + '" stroke-width="1.6"/>',
    // 午（馬）: 横向き。黒いたてがみ
    '<path d="M22 10c10-2 20 2 24 12l7 32H30V40c-4-2-10-2-16 0-6 2-10-2-8-8 2-6 8-14 16-22z" fill="#c8966a"/>' +
    '<path d="M22 10c10-6 24 0 28 14l8 28-5 2-8-32c-4-10-14-14-23-12z" fill="' + K + '"/>' +
    '<path d="M23 11l2-9 5 8z" fill="#c8966a"/>' +
    '<circle cx="22" cy="22" r="1.9" fill="' + K + '" stroke="none"/><circle cx="9.5" cy="35" r="1.3" fill="' + K + '" stroke="none"/>' +
    '<path d="M6 36q4 4 10 4" fill="none"/>',
    // 未（羊）: もこもこの毛・巻いた角
    '<g>' + [[32, 15], [45, 19], [51, 31], [47, 44], [35, 50], [21, 47], [13, 36], [17, 22]].map((c) => '<circle cx="' + c[0] + '" cy="' + c[1] + '" r="8"/>').join('') + '</g>' +
    '<circle cx="32" cy="33" r="16" stroke="none"/>' +
    '<path d="M22 22c-10-4-14 8-6 10 4 1 5-4 1-5" fill="none" stroke="' + G + '" stroke-width="3"/><path d="M42 22c10-4 14 8 6 10-4 1-5-4-1-5" fill="none" stroke="' + G + '" stroke-width="3"/>' +
    '<ellipse cx="20" cy="36" rx="5" ry="2.4" fill="#f1e6d2"/><ellipse cx="44" cy="36" rx="5" ry="2.4" fill="#f1e6d2"/>' +
    '<ellipse cx="32" cy="38" rx="9" ry="13" fill="#f1e6d2"/>' +
    '<path d="M26 35q2 1.5 4 0M34 35q2 1.5 4 0" fill="none" stroke-width="1.6"/><path d="M29.5 46q2.5 2.5 5 0" fill="none" stroke-width="1.6"/>',
    // 申（猿）: 正面。ハート形の顔
    '<circle cx="12" cy="32" r="7" fill="#e8b9a0"/><circle cx="52" cy="32" r="7" fill="#e8b9a0"/>' +
    '<circle cx="32" cy="32" r="20" fill="#8e623f"/>' +
    '<path d="M32 22c-6-8-18-2-14 10 2 10 8 18 14 18s12-8 14-18c4-12-8-18-14-10z" fill="#f0c9a8"/>' +
    '<circle cx="26" cy="30" r="2.1" fill="' + K + '" stroke="none"/><circle cx="38" cy="30" r="2.1" fill="' + K + '" stroke="none"/>' +
    '<circle cx="30" cy="38" r="1" fill="' + K + '" stroke="none"/><circle cx="34" cy="38" r="1" fill="' + K + '" stroke="none"/>' +
    '<path d="M26 43q6 4 12 0" fill="none"/><path d="M27 12q5-5 10 0" fill="none"/>',
    // 酉（鶏）: とさか・黒い尾羽
    '<path d="M44 34c2-16 12-24 18-20-4 4-4 12-2 20 0 6-4 10-12 12z" fill="' + K + '"/>' +
    '<path d="M48 32c4-10 8-14 12-16M47 38c5-6 9-8 13-8" fill="none" stroke="' + G + '" stroke-width="1.5"/>' +
    '<path d="M14 14c2-6 10-6 12 0 1 6 2 12 8 14 8 2 16 2 16 10s-8 14-18 14c-12 0-18-8-18-18 0-6-2-12 0-20z"/>' +
    '<path d="M15 10c-1-6 3-4 3-2 0-5 5-4 4 0 2-3 5-1 3 3z" fill="' + R + '"/>' +
    '<path d="M14 20c-2 4 2 6 2 1z" fill="' + R + '"/><path d="M14 14l-6 2 6 2z" fill="' + G + '"/>' +
    '<circle cx="19" cy="13.5" r="1.4" fill="' + K + '" stroke="none"/>' +
    '<path d="M28 38c6-4 16-2 18 4-6 2-14 2-18-4z" fill="#efe6d4"/>' +
    '<path d="M28 52l-1 8m-2 0h5M36 52l1 8m-2 0h5" fill="none" stroke="' + G + '" stroke-width="2.2"/>',
    // 戌（柴犬）: 正面。三角の耳・白い口もと・朱の首輪
    '<path d="M12 26L16 6l12 10z" fill="#d9944a"/><path d="M52 26L48 6 36 16z" fill="#d9944a"/>' +
    '<path d="M16 22l2-10 6 5z" fill="#f3d6b4" stroke="none"/><path d="M48 22l-2-10-6 5z" fill="#f3d6b4" stroke="none"/>' +
    '<path d="M12 26c0-10 10-12 20-12s20 2 20 12c2 14-6 26-20 28-14-2-22-14-20-28z" fill="#d9944a"/>' +
    '<path d="M18 37c4-6 10-2 14-2s10-4 14 2c0 10-6 15-14 15s-14-5-14-15z" fill="' + P + '" stroke="none"/>' +
    '<circle cx="24" cy="25" r="1.8" fill="' + P + '" stroke="none"/><circle cx="40" cy="25" r="1.8" fill="' + P + '" stroke="none"/>' +
    '<circle cx="24" cy="31" r="2.1" fill="' + K + '" stroke="none"/><circle cx="40" cy="31" r="2.1" fill="' + K + '" stroke="none"/>' +
    '<ellipse cx="32" cy="40" rx="3.4" ry="2.4" fill="' + K + '"/>' +
    '<path d="M32 42v3M32 45q-3 3-6 1M32 45q3 3 6 1" fill="none" stroke-width="1.6"/>' +
    '<path d="M20 51q12 6 24 0" fill="none" stroke="' + R + '" stroke-width="3.2"/>',
    // 亥（猪）: 横向き。牙・背中の毛
    '<path d="M58 34q6-2 3-7" fill="none"/>' +
    '<path d="M18 48v8h5v-8M44 48v8h5v-8" fill="#7a5a40"/>' +
    '<path d="M10 34c0-10 10-16 24-16s24 6 24 18c0 10-8 14-20 14H22c-8 0-12-8-12-16z" fill="#9a7352"/>' +
    '<path d="M28 19l3-5 2 5 3-5 2 5 3-4 2 5 3-3 1 4" fill="none" stroke-width="1.6"/>' +
    '<path d="M11 31l-7 2v7l7 1z" fill="#c9987a"/><ellipse cx="4.5" cy="36.5" rx="1.6" ry="3" fill="#7a5a40"/>' +
    '<path d="M9 40c0 5 5 5 6 1" fill="' + P + '"/>' +
    '<path d="M20 22l2-8 6 6z" fill="#9a7352"/>' +
    '<circle cx="17" cy="29" r="2.2" fill="' + P + '" stroke="none"/><circle cx="17.3" cy="29" r="1.3" fill="' + K + '" stroke="none"/>',
  ];

  function svg(a, cls) {
    return '<svg class="' + (cls || 'art') + '" viewBox="0 0 64 64" aria-hidden="true" focusable="false">' + g0 + ART[a] + '</g></svg>';
  }
  // 札の裏（漆に金の紋）
  function backSvg() {
    let dots = '';
    for (let k = 0; k < 12; k++) {
      const t = (k / 12) * Math.PI * 2;
      dots += '<circle cx="' + (32 + Math.sin(t) * 15).toFixed(1) + '" cy="' + (32 - Math.cos(t) * 15).toFixed(1) + '" r="1.6"/>';
    }
    return '<svg class="mon" viewBox="0 0 64 64" aria-hidden="true"><g fill="none" stroke="' + G + '" stroke-width="1.6">' +
      '<circle cx="32" cy="32" r="20"/><circle cx="32" cy="32" r="9"/><path d="M32 23v18M23 32h18"/></g><g fill="' + G + '">' + dots + '</g></svg>';
  }
  root.JArt = { svg, backSvg, KANJI: ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'] };
})(typeof self !== 'undefined' ? self : this);
