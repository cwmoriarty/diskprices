// Generates 1200x630 Open Graph / X social preview PNGs and 180x180 Apple touch icon
// matching the diskprices.app Graphite dark + milkweed green design system.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const PUBLIC_DIR = path.resolve(process.cwd(), 'public');
const CHROME_BIN = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9341;

const CARDS = [
  {
    file: 'og-card.png',
    brand: 'diskprices.app',
    kicker: 'HARDWARE PRICE LEDGER',
    headline: 'CPU, GPU, RAM, SSD/HDD Prices',
    sub: 'Sorted by price per TB, GB, and benchmark score across live retailers.',
    pills: ['Disk · $/TB', 'RAM · $/GB', 'CPUs · $/PM', 'GPUs · $/G3D'],
    axisY: 'Performance / Capacity',
    dots: [
      [58, 222, '#74c69d', true], [112, 178, '#74c69d', true], [176, 134, '#6cb6ff', true],
      [252, 92, '#74c69d', true], [344, 62, '#74c69d', true],
      [96, 232, '#f0b44c', false], [148, 206, '#6cb6ff', false], [210, 172, '#f07178', false],
      [278, 152, '#6cb6ff', false], [318, 128, '#f07178', false], [190, 222, '#b392f0', false],
      [296, 198, '#74c69d', false], [362, 146, '#f0b44c', false], [134, 244, '#6cb6ff', false],
    ],
    labels: [[176, 120, 'Frontier'], [344, 48, 'Best ↖']],
  },
  {
    file: 'og-storage.png',
    brand: 'diskprices.app',
    kicker: 'DISK · HARD DRIVES & SSDS',
    headline: 'Disk Prices Sorted by $/TB',
    sub: 'CMR NAS HDDs, M.2 NVMe, SAS, and U.2 enterprise SSDs sorted by $/TB.',
    pills: ['SATA / SAS HDD', 'M.2 NVMe', 'U.2 Enterprise', 'CMR Filter'],
    axisY: 'TB',
    dots: [
      [48, 232, '#74c69d', true], [92, 184, '#74c69d', true], [146, 132, '#74c69d', true],
      [212, 86, '#74c69d', true], [336, 54, '#74c69d', true],
      [110, 228, '#6cb6ff', false], [168, 212, '#6cb6ff', false], [234, 192, '#6cb6ff', false],
      [194, 150, '#f0b44c', false], [268, 124, '#f0b44c', false], [308, 176, '#6cb6ff', false],
      [82, 248, '#b392f0', false], [132, 240, '#b392f0', false], [260, 204, '#6cb6ff', false],
    ],
    labels: [[146, 118, '16 TB CMR'], [212, 72, '24 TB HDD']],
  },
  {
    file: 'og-ram.png',
    brand: 'ramprices.app',
    kicker: 'MEMORY · DESKTOP, LAPTOP & ECC',
    headline: 'RAM Prices Sorted by $/GB',
    sub: 'DDR5, DDR4, SO-DIMM, and server ECC RDIMM/LRDIMM kits sorted by $/GB.',
    pills: ['DDR5 UDIMM', 'DDR4 Kits', 'Laptop SO-DIMM', 'Server ECC'],
    axisY: 'GB',
    dots: [
      [56, 226, '#f0b44c', true], [116, 180, '#6cb6ff', true], [186, 134, '#74c69d', true],
      [272, 84, '#74c69d', true], [352, 56, '#74c69d', true],
      [96, 232, '#6cb6ff', false], [154, 204, '#6cb6ff', false], [228, 168, '#74c69d', false],
      [294, 146, '#74c69d', false], [140, 224, '#f0b44c', false], [248, 198, '#6cb6ff', false],
      [322, 120, '#74c69d', false],
    ],
    labels: [[186, 120, '64 GB DDR5'], [272, 70, '128 GB ECC']],
  },
  {
    file: 'og-cpus.png',
    brand: 'cpuprices.app',
    kicker: 'PROCESSORS · DESKTOP & SERVER',
    headline: 'CPU Prices per PassMark & GB',
    sub: 'Filter by socket, core count, and $/PM or $/GB across desktop and server CPUs.',
    pills: ['AMD AM5 / AM4', 'Intel LGA1851 / 1700', 'EPYC SP3 / SP5', 'Xeon Server'],
    axisY: 'PM / GB',
    dots: [
      [54, 218, '#6cb6ff', true], [108, 166, '#f07178', true], [174, 116, '#f07178', true],
      [256, 78, '#f07178', true], [348, 52, '#f07178', true],
      [92, 220, '#6cb6ff', false], [144, 186, '#6cb6ff', false], [210, 152, '#6cb6ff', false],
      [278, 128, '#6cb6ff', false], [160, 196, '#f07178', false], [298, 142, '#f07178', false],
      [234, 168, '#6cb6ff', false],
    ],
    labels: [[108, 152, 'Ryzen AM5'], [256, 64, 'EPYC / Threadripper']],
  },
  {
    file: 'og-gpus.png',
    brand: 'diskprices.app / GPUs',
    kicker: 'GRAPHICS CARDS · GAMING & AI',
    headline: 'GPU Prices per G3D, VRAM & TFLOP',
    sub: 'Compare GeForce RTX, Radeon RX, workstation, and AI GPUs on an interactive XY Plot.',
    pills: ['$/G3D', '$/VRAM', '$/TFLOP', 'XY Plot'],
    axisY: 'G3D',
    dots: [
      [58, 220, '#74c69d', true], [116, 168, '#74c69d', true], [174, 126, '#f07178', true],
      [246, 86, '#74c69d', true], [346, 56, '#74c69d', true],
      [104, 214, '#74c69d', false], [154, 188, '#f07178', false], [208, 162, '#74c69d', false],
      [278, 142, '#74c69d', false], [316, 116, '#74c69d', false], [186, 202, '#6cb6ff', false],
      [260, 186, '#74c69d', false],
    ],
    labels: [[174, 112, 'RX 9070 / RTX 5070'], [346, 44, 'RTX 5080 / 4090']],
  },
];

function cardHtml(c) {
  const frontierPts = c.dots.filter((d) => d[3]);
  const frontierPath = frontierPts.map((d, i) => `${i === 0 ? 'M' : 'L'} ${d[0]} ${d[1]}`).join(' ');
  const dotsSvg = c.dots
    .map(([x, y, fill, isFront]) =>
      `<circle cx="${x}" cy="${y}" r="${isFront ? 6.5 : 5}" fill="${fill}" fill-opacity="${isFront ? '1' : '0.78'}" stroke="${isFront ? '#ededed' : '#19191b'}" stroke-width="${isFront ? 2 : 1.2}" />`
    )
    .join('');
  const labelsSvg = c.labels
    .map(([x, y, text]) =>
      `<text x="${x > 260 ? x - 12 : x - 8}" y="${y - 6}" text-anchor="${x > 260 ? 'end' : 'end'}" fill="#ededed" stroke="#131314" stroke-width="4" paint-order="stroke" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="11.5" font-weight="600">${text}</text>`
    )
    .join('');

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: 1200px;
    height: 630px;
    background: #111312;
    color: #ebede9;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
    display: flex;
    padding: 46px 52px;
    overflow: hidden;
  }
  .frame {
    width: 100%;
    height: 100%;
    border: 1px solid rgba(235, 237, 233, 0.14);
    border-left: 4px solid #74c69d;
    border-radius: 6px;
    background: #161817;
    padding: 44px 48px;
    display: grid;
    grid-template-columns: 1.15fr 0.85fr;
    gap: 36px;
    align-items: center;
  }
  .left {
    display: flex;
    flex-direction: column;
    height: 100%;
    justify-content: space-between;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 12px;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 22px;
    font-weight: 600;
    letter-spacing: -0.02em;
    color: #ebede9;
  }
  .kicker {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 13px;
    font-weight: 600;
    letter-spacing: 0.08em;
    color: #74c69d;
    margin-bottom: 14px;
  }
  h1 {
    font-size: 46px;
    line-height: 1.08;
    letter-spacing: -0.03em;
    font-weight: 650;
    color: #ebede9;
    margin-bottom: 18px;
  }
  .sub {
    font-size: 19px;
    line-height: 1.45;
    color: #a6aba6;
    max-width: 530px;
  }
  .pills {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }
  .pill {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 14px;
    font-weight: 500;
    color: #74c69d;
    background: rgba(116, 198, 157, 0.14);
    border: 1px solid rgba(116, 198, 157, 0.34);
    padding: 6px 12px;
    border-radius: 4px;
  }
  .chart-card {
    background: #121514;
    border: 1px solid rgba(235, 237, 233, 0.12);
    border-radius: 4px;
    padding: 18px 18px 14px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .chart-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 12px;
    color: #a8a8ad;
  }
  .chart-badge {
    color: #74c69d;
    font-weight: 600;
  }
</style>
</head>
<body>
  <div class="frame">
    <div class="left">
      <div class="brand">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#74c69d" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <rect x="4" y="2" width="16" height="20" rx="2"/>
          <circle cx="12" cy="10" r="4"/>
          <circle cx="12" cy="10" r="1"/>
          <line x1="8" y1="18" x2="16" y2="18"/>
        </svg>
        <span>${c.brand || 'diskprices.app'}</span>
      </div>
      <div>
        <div class="kicker">${c.kicker}</div>
        <h1>${c.headline}</h1>
        <p class="sub">${c.sub}</p>
      </div>
      <div class="pills">
        ${c.pills.map((p) => `<span class="pill">${p}</span>`).join('')}
      </div>
    </div>
    <div class="chart-card">
      <div class="chart-head">
        <span>XY Plot</span>
        <span class="chart-badge">↖ Best</span>
      </div>
      <svg width="390" height="300" viewBox="0 0 390 300">
        <line x1="36" y1="36" x2="36" y2="262" stroke="rgba(237,237,237,0.22)" stroke-width="1"/>
        <line x1="36" y1="262" x2="376" y2="262" stroke="rgba(237,237,237,0.22)" stroke-width="1"/>
        <line x1="36" y1="88" x2="376" y2="88" stroke="rgba(237,237,237,0.08)" stroke-width="1"/>
        <line x1="36" y1="146" x2="376" y2="146" stroke="rgba(237,237,237,0.08)" stroke-width="1"/>
        <line x1="36" y1="204" x2="376" y2="204" stroke="rgba(237,237,237,0.08)" stroke-width="1"/>
        <line x1="120" y1="36" x2="120" y2="262" stroke="rgba(237,237,237,0.08)" stroke-width="1"/>
        <line x1="206" y1="36" x2="206" y2="262" stroke="rgba(237,237,237,0.08)" stroke-width="1"/>
        <line x1="292" y1="36" x2="292" y2="262" stroke="rgba(237,237,237,0.08)" stroke-width="1"/>
        <line x1="36" y1="262" x2="352" y2="96" stroke="rgba(237,237,237,0.24)" stroke-width="1.2" stroke-dasharray="5 5"/>
        <path d="${frontierPath}" fill="none" stroke="#74c69d" stroke-width="2.2" stroke-dasharray="4 4"/>
        ${dotsSvg}
        ${labelsSvg}
        <text x="206" y="286" text-anchor="middle" fill="#848a84" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="11.5">$ (log)</text>
        <text x="16" y="150" text-anchor="middle" transform="rotate(-90 16 150)" fill="#848a84" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="11.5">${c.axisY}</text>
      </svg>
    </div>
  </div>
</body>
</html>`;
}

const TOUCH_ICON_HTML = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { width: 180px; height: 180px; background: #111312; display: flex; align-items: center; justify-content: center; }
</style></head>
<body>
  <svg width="118" height="118" viewBox="0 0 24 24" fill="none" stroke="#74c69d" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
    <rect x="4" y="2" width="16" height="20" rx="2"/>
    <circle cx="12" cy="10" r="4"/>
    <circle cx="12" cy="10" r="1"/>
    <line x1="8" y1="18" x2="16" y2="18"/>
  </svg>
</body>
</html>`;

const chrome = spawn(CHROME_BIN, [
  '--headless=new',
  `--remote-debugging-port=${PORT}`,
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-gpu',
  'about:blank',
], { stdio: 'ignore' });

try {
  let wsUrl;
  for (let i = 0; i < 40; i++) {
    try {
      const targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      wsUrl = targets.find((t) => t.type === 'page')?.webSocketDebuggerUrl;
      if (wsUrl) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let seq = 0;
  const pending = new Map();
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const { res, rej } = pending.get(m.id);
      pending.delete(m.id);
      m.error ? rej(new Error(m.error.message)) : res(m.result);
    }
  };
  const send = (method, params = {}) => new Promise((res, rej) => {
    const id = ++seq;
    pending.set(id, { res, rej });
    ws.send(JSON.stringify({ id, method, params }));
  });

  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 630, deviceScaleFactor: 1, mobile: false });

  for (const card of CARDS) {
    await send('Page.setDocumentContent', {
      frameId: (await send('Page.getFrameTree')).frameTree.frame.id,
      html: cardHtml(card),
    });
    await new Promise((r) => setTimeout(r, 120));
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    const outPath = path.join(PUBLIC_DIR, card.file);
    fs.writeFileSync(outPath, Buffer.from(shot.data, 'base64'));
    console.log(`[og] Wrote ${card.file} (${fs.statSync(outPath).size} bytes)`);
  }

  await send('Emulation.setDeviceMetricsOverride', { width: 180, height: 180, deviceScaleFactor: 1, mobile: false });
  await send('Page.setDocumentContent', {
    frameId: (await send('Page.getFrameTree')).frameTree.frame.id,
    html: TOUCH_ICON_HTML,
  });
  await new Promise((r) => setTimeout(r, 120));
  const iconShot = await send('Page.captureScreenshot', { format: 'png' });
  const iconPath = path.join(PUBLIC_DIR, 'apple-touch-icon.png');
  fs.writeFileSync(iconPath, Buffer.from(iconShot.data, 'base64'));
  console.log(`[og] Wrote apple-touch-icon.png (${fs.statSync(iconPath).size} bytes)`);

  ws.close();
} finally {
  chrome.kill('SIGKILL');
}
