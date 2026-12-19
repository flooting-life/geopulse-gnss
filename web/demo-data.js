// 纯模拟教学样本，位置和位移均由公式生成。
(() => {
  'use strict';
  const start = Date.UTC(2020, 0, 1) / 86400000;
  const days = Date.UTC(2025, 0, 1) / 86400000 - start;
  let seed = 32117;
  const rand = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296;
  const noise = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
  const round = x => Math.round(x * 1e4) / 1e4;
  let drift = 0;
  const common = Array.from({length: days}, (_, i) => {
    drift = 0.91 * drift + 0.34 * noise();
    return 1.2 * drift + 0.85 * Math.sin(i / 16) + 0.46 * noise();
  });
  const data = new Map();
  window.stations = Array.from({length: 16}, (_, k) => {
    const id = 'S' + String(k + 1).padStart(3, '0');
    const lon = round(95 + k % 4 * 6.5 + rand() * 5);
    const lat = round(25 + Math.floor(k / 4) * 3.8 + rand() * 3.5);
    const height = round(45 + rand() * 1450);
    const velocity = [-11 + 7 * rand(), 18 + 10 * rand(), rand() * 2 - 1];
    const rows = [];
    for (let i = 0; i < days; i++) {
      if (i && i !== days - 1 && (rand() < .012 || Math.abs(i - (400 + k * 65)) < 6)) continue;
      const phase = 2 * Math.PI * i / 365.25;
      const sig = [1.5, 1.9, 5.4].map(x => round(x * (.8 + .46 * rand() + .09 * Math.cos(phase))));
      const residual = [1, 1.25, 3.8].map((a,j) => round(
        a * (.86 + .02 * k) * common[i] + a * Math.sin(phase + j + k * .33) + sig[j] * noise()
      ));
      const raw = velocity.map((v,j) => round(v * i / 365.25 + residual[j]));
      rows.push([start+i, ...raw, ...sig, ...residual]);
    }
    data.set(id, rows);
    const count = rows.length;
    return {id,lon,lat,height,first:start,last:start+days-1,count,rawCount:count,refCount:count};
  });
  window.demoRows = id => data.get(id);
})();
