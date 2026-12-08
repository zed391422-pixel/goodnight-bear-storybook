import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'public', 'assets', 'cutouts');
const QA_DIR = path.join(ROOT, 'qa_screenshots');

const SRC_CHAR_SHEET =
  'C:\\Users\\Administrator\\AppData\\Roaming\\orca\\agy-sessions\\0a500c5c1adc7f4d782f49ecebee1098\\brain\\3dfe8aee-ae69-4b8e-aac7-dc4eb42381a3\\scratch\\ep01-brush-teeth\\00_character_sheet.jpg';
const SRC_DESK_BOOK =
  'C:\\Users\\Administrator\\AppData\\Roaming\\orca\\agy-sessions\\0a500c5c1adc7f4d782f49ecebee1098\\brain\\3dfe8aee-ae69-4b8e-aac7-dc4eb42381a3\\shot_0b_reading_desk_storybook_v2_1796697110154.jpg';

const CHROME_CANDIDATES = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
];

function findBrowser() {
  for (const p of CHROME_CANDIDATES) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('No Chrome/Edge binary found.');
}

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(QA_DIR, { recursive: true });

// HTML page executed inside headless Chrome to perform precision Canvas extraction
const HTML_PAGE = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>Cutout Extractor</title></head>
<body style="margin:0;background:#1d2542;">
<script>
function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });
}

function rgbDist(r1, g1, b1, r2, g2, b2) {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(dr * dr * 1.15 + dg * dg * 1.0 + db * db * 0.9);
}

/**
 * Precision border flood-fill + connected component isolation + Euclidean die-cut sticker outline
 */
function extractCutout(img, spec) {
  const sw = Math.round((spec.x1 - spec.x0) * img.naturalWidth);
  const sh = Math.round((spec.y1 - spec.y0) * img.naturalHeight);
  const sx = Math.round(spec.x0 * img.naturalWidth);
  const sy = Math.round(spec.y0 * img.naturalHeight);

  // Add 16px virtual cream pad around crop so flood-fill wraps smoothly on all sides
  const pad = 16;
  const w = sw + pad * 2;
  const h = sh + pad * 2;

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = w;
  srcCanvas.height = h;
  const ctx = srcCanvas.getContext('2d', { willReadFrequently: true });

  // Sample background reference color from inner margin of the crop
  const tmpC = document.createElement('canvas');
  tmpC.width = sw;
  tmpC.height = sh;
  const tmpCtx = tmpC.getContext('2d', { willReadFrequently: true });
  tmpCtx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
  const raw = tmpCtx.getImageData(0, 0, sw, sh).data;

  // Sample border pixels along top, left, right edges (and bottom if not clipped at waist)
  const samples = [];
  const sampleEdge = (x, y) => {
    const idx = (y * sw + x) * 4;
    const r = raw[idx], g = raw[idx + 1], b = raw[idx + 2];
    // Only take bright warm cream pixels as background reference
    if (r > 215 && g > 205 && b > 185) {
      samples.push([r, g, b]);
    }
  };
  for (let x = 0; x < sw; x += 3) {
    sampleEdge(x, 2);
    if (!spec.openBottom) sampleEdge(x, sh - 3);
  }
  for (let y = 0; y < sh; y += 3) {
    sampleEdge(2, y);
    sampleEdge(sw - 3, y);
  }
  samples.sort((a, b) => (a[0] + a[1] + a[2]) - (b[0] + b[1] + b[2]));
  const med = samples.length ? samples[Math.floor(samples.length * 0.65)] : [252, 249, 240];
  const [bgR, bgG, bgB] = med;

  // Fill padded canvas with reference cream color, then draw crop inside
  ctx.fillStyle = \`rgb(\${bgR},\${bgG},\${bgB})\`;
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(tmpC, pad, pad);

  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  // Flood fill background from outer border (and skip bottom seed if character touches bottom edge)
  const bg = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let qHead = 0, qTail = 0;

  const baseThresh = spec.bgThreshold || 36;
  const shadowThresh = spec.shadowThreshold || 50;
  const shadowYStart = pad + Math.floor(sh * (spec.shadowBandStart ?? 0.80));

  const isBgPixel = (x, y) => {
    const i = (y * w + x) * 4;
    const r = d[i], g = d[i + 1], b = d[i + 2];
    const dist = rgbDist(r, g, b, bgR, bgG, bgB);
    if (dist <= baseThresh) return true;
    // Soft neutral tan ground shadow right under feet on character_sheet
    if (!spec.openBottom && y >= shadowYStart) {
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC - minC;
      const lum = (r + g + b) / 3;
      // Ground shadow is pale warm beige (low saturation, high luminance, warmer than skin/monster)
      if (dist <= shadowThresh && lum > 176 && sat < 48 && r >= g - 4 && g >= b - 4) {
        return true;
      }
    }
    return false;
  };

  const push = (x, y) => {
    const p = y * w + x;
    if (bg[p]) return;
    if (x < pad || x >= w - pad || y < pad || y >= h - pad) {
      // Virtual border outside crop: always bg unless openBottom on bottom border
      if (spec.openBottom && y >= h - pad) return;
      bg[p] = 1;
      queue[qTail++] = p;
      return;
    }
    if (isBgPixel(x, y)) {
      bg[p] = 1;
      queue[qTail++] = p;
    }
  };

  for (let x = 0; x < w; x++) {
    push(x, 0);
    if (!spec.openBottom) push(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    push(0, y);
    push(w - 1, y);
  }

  while (qHead < qTail) {
    const p = queue[qHead++];
    const x = p % w;
    const y = (p - x) / w;
    if (x > 0) push(x - 1, y);
    if (x < w - 1) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y < h - 1) push(x, y + 1);
  }

  // Mark openBottom virtual padding as background after flood-fill so bottom edge stays crisp
  if (spec.openBottom) {
    for (let y = h - pad; y < h; y++) {
      for (let x = 0; x < w; x++) bg[y * w + x] = 1;
    }
  }

  // Foreground binary mask
  const fg = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) fg[i] = bg[i] ? 0 : 1;

  // Keep only the main connected foreground component (drops tiny stray stars/specks)
  const labels = new Int32Array(w * h);
  let nextLabel = 1;
  const counts = [0];
  for (let i = 0; i < w * h; i++) {
    if (!fg[i] || labels[i]) continue;
    const lbl = nextLabel++;
    let cnt = 0;
    qHead = 0; qTail = 0;
    labels[i] = lbl;
    queue[qTail++] = i;
    while (qHead < qTail) {
      const p = queue[qHead++];
      cnt++;
      const x = p % w;
      const y = (p - x) / w;
      if (x > 0 && fg[p - 1] && !labels[p - 1]) { labels[p - 1] = lbl; queue[qTail++] = p - 1; }
      if (x < w - 1 && fg[p + 1] && !labels[p + 1]) { labels[p + 1] = lbl; queue[qTail++] = p + 1; }
      if (y > 0 && fg[p - w] && !labels[p - w]) { labels[p - w] = lbl; queue[qTail++] = p - w; }
      if (y < h - 1 && fg[p + w] && !labels[p + w]) { labels[p + w] = lbl; queue[qTail++] = p + w; }
    }
    counts.push(cnt);
  }

  let mainLabel = 1;
  let maxCount = 0;
  for (let l = 1; l < counts.length; l++) {
    if (counts[l] > maxCount) { maxCount = counts[l]; mainLabel = l; }
  }

  const keepRatio = spec.keepAllLargeComponents ? 0.08 : 0.99;
  for (let i = 0; i < w * h; i++) {
    const l = labels[i];
    fg[i] = (l === mainLabel || (l > 0 && counts[l] >= maxCount * keepRatio)) ? 1 : 0;
  }

  // Slight 1px foreground trim on pale cream halo pixels along the outer edge
  const fgClean = new Uint8Array(fg);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const p = y * w + x;
      if (!fg[p]) continue;
      if (!fg[p - 1] || !fg[p + 1] || !fg[p - w] || !fg[p + w]) {
        const i = p * 4;
        const dist = rgbDist(d[i], d[i + 1], d[i + 2], bgR, bgG, bgB);
        if (dist < baseThresh + 20) {
          fgClean[p] = 0;
        }
      }
    }
  }

  // Find tight bounding box of fgClean
  let minX = w, minY = h, maxX = 0, maxY = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (fgClean[y * w + x]) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  // Die-cut paper sticker border thickness scaled proportionally to character size
  const fgH = maxY - minY + 1;
  const fgW = maxX - minX + 1;
  const borderPx = Math.max(7, Math.round(Math.max(fgW, fgH) * (spec.borderRatio || 0.022)));
  const outPad = borderPx + 10;

  const outW = fgW + outPad * 2;
  const outH = fgH + outPad * 2;

  // Compute exact Euclidean distance from fgClean for all pixels in output box
  // Using fast 2-pass Felzenszwalb-Huttenlocher 1D squared distance transform (exact & O(N)!)
  const INF = 1e9;
  const distSq = new Float32Array(outW * outH);
  for (let oy = 0; oy < outH; oy++) {
    const sy2 = minY + oy - outPad;
    for (let ox = 0; ox < outW; ox++) {
      const sx2 = minX + ox - outPad;
      const isFg = sx2 >= 0 && sx2 < w && sy2 >= 0 && sy2 < h && fgClean[sy2 * w + sx2];
      distSq[oy * outW + ox] = isFg ? 0 : INF;
    }
  }

  function dt1d(f, n, out) {
    const v = new Int32Array(n);
    const z = new Float32Array(n + 1);
    let k = 0;
    v[0] = 0;
    z[0] = -INF;
    z[1] = INF;
    for (let q = 1; q < n; q++) {
      let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (s <= z[k]) {
        k--;
        s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      }
      k++;
      v[k] = q;
      z[k] = s;
      z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < n; q++) {
      while (z[k + 1] < q) k++;
      const dq = q - v[k];
      out[q] = dq * dq + f[v[k]];
    }
  }

  const rowBuf = new Float32Array(Math.max(outW, outH));
  const rowOut = new Float32Array(Math.max(outW, outH));
  // Transform rows
  for (let y = 0; y < outH; y++) {
    const off = y * outW;
    for (let x = 0; x < outW; x++) rowBuf[x] = distSq[off + x];
    dt1d(rowBuf, outW, rowOut);
    for (let x = 0; x < outW; x++) distSq[off + x] = rowOut[x];
  }
  // Transform cols
  for (let x = 0; x < outW; x++) {
    for (let y = 0; y < outH; y++) rowBuf[y] = distSq[y * outW + x];
    dt1d(rowBuf, outH, rowOut);
    for (let y = 0; y < outH; y++) distSq[y * outW + x] = rowOut[y];
  }

  // Render crisp die-cut sticker onto output canvas
  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const octx = outCanvas.getContext('2d');
  const outImg = octx.createImageData(outW, outH);
  const od = outImg.data;

  const paperR = 255, paperG = 252, paperB = 244; // Warm cotton paper #fffcf4
  const rimR = 228, rimG = 213, rimB = 186;       // Delicate cotton paper edge

  let opaquePixels = 0;

  for (let oy = 0; oy < outH; oy++) {
    const sy2 = minY + oy - outPad;
    for (let ox = 0; ox < outW; ox++) {
      const sx2 = minX + ox - outPad;
      const op = (oy * outW + ox) * 4;
      const dist = Math.sqrt(distSq[oy * outW + ox]);

      if (dist === 0) {
        const sp = (sy2 * w + sx2) * 4;
        // Blend super subtle cream edges cleanly into cotton paper
        od[op] = d[sp];
        od[op + 1] = d[sp + 1];
        od[op + 2] = d[sp + 2];
        od[op + 3] = 255;
        opaquePixels++;
      } else if (dist <= borderPx + 1.5) {
        // Warm white cotton-paper die-cut sticker halo with hair-thin paper rim
        const rimT = Math.max(0, Math.min(1, (dist - (borderPx - 1.3)) / 1.4));
        const r = Math.round(paperR + (rimR - paperR) * rimT * 0.85);
        const g = Math.round(paperG + (rimG - paperG) * rimT * 0.85);
        const b = Math.round(paperB + (rimB - paperB) * rimT * 0.85);
        const aa = Math.max(0, Math.min(1, (borderPx + 1.2 - dist) / 1.4));
        od[op] = r;
        od[op + 1] = g;
        od[op + 2] = b;
        od[op + 3] = Math.round(aa * 255);
        if (aa > 0.5) opaquePixels++;
      } else {
        od[op] = 0;
        od[op + 1] = 0;
        od[op + 2] = 0;
        od[op + 3] = 0;
      }
    }
  }

  octx.putImageData(outImg, 0, 0);

  // Downscale neatly to max 620px for fast web loading while preserving razor-sharp artwork
  const maxDim = 620;
  const scale = Math.min(1, maxDim / Math.max(outW, outH));
  const finalW = Math.round(outW * scale);
  const finalH = Math.round(outH * scale);
  const finalCanvas = document.createElement('canvas');
  finalCanvas.width = finalW;
  finalCanvas.height = finalH;
  const fctx = finalCanvas.getContext('2d');
  fctx.imageSmoothingEnabled = true;
  fctx.imageSmoothingQuality = 'high';
  fctx.drawImage(outCanvas, 0, 0, finalW, finalH);

  // Verify all 4 corners are 100% transparent
  const fData = fctx.getImageData(0, 0, finalW, finalH).data;
  const cornerAlphas = [
    fData[3],
    fData[((finalW - 1) * 4) + 3],
    fData[((finalH - 1) * finalW * 4) + 3],
    fData[(((finalH - 1) * finalW + (finalW - 1)) * 4) + 3]
  ];

  return {
    name: spec.name,
    width: finalW,
    height: finalH,
    coverage: Number((opaquePixels / (outW * outH)).toFixed(3)),
    cornerAlphas,
    bgRef: med,
    canvas: finalCanvas,
    dataUrl: finalCanvas.toDataURL('image/png')
  };
}

window.runExtraction = async function () {
  const charSheet = await loadImage('/char_sheet.jpg');
  const deskBook = await loadImage('/desk_book.jpg');

  const specs = [
    // Top row of 00_character_sheet.jpg (3 Xiaoyu poses)
    { img: charSheet, name: 'xiaoyu_front', x0: 0.04, y0: 0.05, x1: 0.365, y1: 0.555, bgThreshold: 36, shadowThreshold: 76, shadowBandStart: 0.86 },
    { img: charSheet, name: 'xiaoyu_side', x0: 0.36, y0: 0.05, x1: 0.65, y1: 0.555, bgThreshold: 36, shadowThreshold: 76, shadowBandStart: 0.86 },
    { img: charSheet, name: 'xiaoyu_threequarter', x0: 0.65, y0: 0.05, x1: 0.965, y1: 0.555, bgThreshold: 36, shadowThreshold: 76, shadowBandStart: 0.86 },

    // Bottom row of 00_character_sheet.jpg (3 Candy Monsters)
    { img: charSheet, name: 'monster_pink', x0: 0.04, y0: 0.58, x1: 0.365, y1: 0.86, bgThreshold: 36, shadowThreshold: 78, shadowBandStart: 0.72 },
    { img: charSheet, name: 'monster_yellow', x0: 0.365, y0: 0.58, x1: 0.655, y1: 0.86, bgThreshold: 36, shadowThreshold: 78, shadowBandStart: 0.72 },
    { img: charSheet, name: 'monster_purple', x0: 0.655, y0: 0.58, x1: 0.965, y1: 0.86, bgThreshold: 36, shadowThreshold: 78, shadowBandStart: 0.72 },

    // Superhero Cape Xiaoyu from right page of desk_storybook.jpg
    { img: deskBook, name: 'xiaoyu_superhero', x0: 0.535, y0: 0.525, x1: 0.922, y1: 0.774, bgThreshold: 38, openBottom: true, borderRatio: 0.025 }
  ];

  const results = specs.map((s) => extractCutout(s.img, s));

  // Build visual QA contact sheet on BOTH dark indigo AND warm honey wood
  const qaW = 1400;
  const qaH = 780;
  const qaCanvas = document.createElement('canvas');
  qaCanvas.width = qaW;
  qaCanvas.height = qaH;
  const qctx = qaCanvas.getContext('2d');

  // Top half: dark midnight indigo (instantly exposes any ugly white box halo!)
  const gTop = qctx.createLinearGradient(0, 0, 0, qaH / 2);
  gTop.addColorStop(0, '#1c2647');
  gTop.addColorStop(1, '#2c3a66');
  qctx.fillStyle = gTop;
  qctx.fillRect(0, 0, qaW, qaH / 2);

  // Subtle checkerboard pattern on top half
  qctx.fillStyle = 'rgba(255,255,255,0.045)';
  for (let y = 0; y < qaH / 2; y += 24) {
    for (let x = ((y / 24) % 2) * 24; x < qaW; x += 48) {
      qctx.fillRect(x, y, 24, 24);
    }
  }

  // Bottom half: warm honey-wood desk tone
  const gBot = qctx.createLinearGradient(0, qaH / 2, 0, qaH);
  gBot.addColorStop(0, '#d8a56e');
  gBot.addColorStop(1, '#c38b52');
  qctx.fillStyle = gBot;
  qctx.fillRect(0, qaH / 2, qaW, qaH / 2);

  // Section titles
  qctx.font = 'bold 20px sans-serif';
  qctx.fillStyle = '#fff8e8';
  qctx.fillText('Cutout Alpha Check on Dark Midnight Indigo (Zero Box Halo Verification)', 24, 34);
  qctx.fillStyle = '#3f2713';
  qctx.fillText('Cutout Sticker Rim Check on Warm Honey-Wood Reading Desk', 24, qaH / 2 + 34);

  const cellW = qaW / results.length;
  results.forEach((r, idx) => {
    const cx = idx * cellW + cellW / 2;
    const maxW = cellW - 24;
    const maxH = 290;
    const sc = Math.min(maxW / r.width, maxH / r.height);
    const dw = r.width * sc;
    const dh = r.height * sc;

    // Top row (dark bg)
    qctx.save();
    qctx.shadowColor = 'rgba(0,0,0,0.45)';
    qctx.shadowBlur = 14;
    qctx.shadowOffsetY = 6;
    qctx.drawImage(r.canvas, cx - dw / 2, 54 + (maxH - dh) / 2, dw, dh);
    qctx.restore();

    qctx.font = 'bold 13px monospace';
    qctx.fillStyle = '#e8effc';
    qctx.textAlign = 'center';
    qctx.fillText(r.name + '.png', cx, 366);
    qctx.font = '11px monospace';
    qctx.fillStyle = '#a8bee8';
    qctx.fillText(r.width + 'x' + r.height + ' | corners:' + r.cornerAlphas.join(','), cx, 382);

    // Bottom row (warm wood bg)
    qctx.save();
    qctx.shadowColor = 'rgba(72,42,16,0.32)';
    qctx.shadowBlur = 12;
    qctx.shadowOffsetY = 8;
    qctx.drawImage(r.canvas, cx - dw / 2, qaH / 2 + 54 + (maxH - dh) / 2, dw, dh);
    qctx.restore();

    qctx.font = 'bold 13px monospace';
    qctx.fillStyle = '#3c2410';
    qctx.fillText('cov: ' + Math.round(r.coverage * 100) + '%', cx, qaH - 18);
  });

  return {
    items: results.map(({ canvas, ...rest }) => rest),
    contactSheet: qaCanvas.toDataURL('image/png')
  };
};
</script>
</body>
</html>`;

async function run() {
  const server = http.createServer((req, res) => {
    if (req.url === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(HTML_PAGE);
    } else if (req.url === '/char_sheet.jpg') {
      res.writeHead(200, { 'Content-Type': 'image/jpeg' });
      fs.createReadStream(SRC_CHAR_SHEET).pipe(res);
    } else if (req.url === '/desk_book.jpg') {
      res.writeHead(200, { 'Content-Type': 'image/jpeg' });
      fs.createReadStream(SRC_DESK_BOOK).pipe(res);
    } else {
      res.writeHead(404);
      res.end();
    }
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const debugPort = 9322;
  const browserBin = findBrowser();
  const userDataDir = path.join(ROOT, '.tmp_chrome_cutout');
  fs.rmSync(userDataDir, { recursive: true, force: true });

  const chrome = spawn(
    browserBin,
    [
      '--headless=new',
      `--remote-debugging-port=${debugPort}`,
      `--user-data-dir=${userDataDir}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-gpu',
      `http://127.0.0.1:${port}/`
    ],
    { stdio: 'ignore' }
  );

  try {
    // Wait for CDP endpoint
    let wsUrl = null;
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 150));
      try {
        const resp = await fetch(`http://127.0.0.1:${debugPort}/json`);
        const pages = await resp.json();
        const page = pages.find((p) => p.type === 'page' && p.webSocketDebuggerUrl);
        if (page) {
          wsUrl = page.webSocketDebuggerUrl;
          break;
        }
      } catch {
        // retry
      }
    }
    if (!wsUrl) throw new Error('Failed to connect to headless Chrome CDP');

    const ws = new WebSocket(wsUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true });
      ws.addEventListener('error', reject, { once: true });
    });

    let msgId = 1;
    const sendCdp = (method, params = {}) =>
      new Promise((resolve, reject) => {
        const id = msgId++;
        const onMsg = (ev) => {
          const data = JSON.parse(ev.data);
          if (data.id === id) {
            ws.removeEventListener('message', onMsg);
            if (data.error) reject(new Error(data.error.message));
            else resolve(data.result);
          }
        };
        ws.addEventListener('message', onMsg);
        ws.send(JSON.stringify({ id, method, params }));
      });

    // Wait briefly for page load
    await new Promise((r) => setTimeout(r, 400));

    const evalRes = await sendCdp('Runtime.evaluate', {
      expression: 'window.runExtraction()',
      awaitPromise: true,
      returnByValue: true
    });

    if (evalRes.exceptionDetails) {
      throw new Error('Extraction JS error: ' + JSON.stringify(evalRes.exceptionDetails));
    }

    const { items, contactSheet } = evalRes.result.value;

    for (const item of items) {
      const b64 = item.dataUrl.replace(/^data:image\/png;base64,/, '');
      const outPath = path.join(OUT_DIR, `${item.name}.png`);
      fs.writeFileSync(outPath, Buffer.from(b64, 'base64'));
      const kb = (fs.statSync(outPath).size / 1024).toFixed(1);
      console.log(
        `Saved ${item.name}.png (${item.width}x${item.height}, ${kb} KB, cov=${item.coverage}, corners=[${item.cornerAlphas.join(',')}])`
      );
    }

    const qaB64 = contactSheet.replace(/^data:image\/png;base64,/, '');
    const qaPath = path.join(QA_DIR, 'qa_v3_01_cutouts_check.png');
    fs.writeFileSync(qaPath, Buffer.from(qaB64, 'base64'));
    console.log(`Saved QA sheet: ${qaPath}`);

    ws.close();
  } finally {
    chrome.kill();
    server.close();
    setTimeout(() => {
      try {
        fs.rmSync(userDataDir, { recursive: true, force: true });
      } catch {
        // ignore cleanup race
      }
    }, 300);
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
