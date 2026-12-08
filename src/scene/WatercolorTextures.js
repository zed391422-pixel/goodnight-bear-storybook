import * as THREE from 'three';

function finalizeTexture(canvas, { repeatX = 1, repeatY = 1, wrap = false } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (wrap) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

function addPaperSpeckle(ctx, w, h, alpha = 0.055, count = 900) {
  for (let i = 0; i < count; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const r = 0.6 + Math.random() * 1.8;
    ctx.fillStyle = i % 2 === 0 ? `rgba(255,250,240,${alpha})` : `rgba(110,76,42,${alpha * 0.85})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * 暖蜂蜜橡木手绘水彩木纹（用于地板、木床、书桌、小书架、木质小屋背板）
 */
export function createWoodPlankTexture({
  baseHex = '#D7A46F',
  grainHex = '#B57B45',
  highlightHex = '#E9BE8E',
  planks = 6,
  repeatX = 1,
  repeatY = 1
} = {}) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  const plankH = size / planks;
  for (let p = 0; p < planks; p++) {
    const y0 = p * plankH;
    // Slight watercolor tonal variation per plank
    const grad = ctx.createLinearGradient(0, y0, size, y0 + plankH);
    grad.addColorStop(0, p % 2 === 0 ? highlightHex : baseHex);
    grad.addColorStop(0.5, baseHex);
    grad.addColorStop(1, p % 2 === 0 ? highlightHex : baseHex);
    ctx.globalAlpha = 0.42;
    ctx.fillStyle = grad;
    ctx.fillRect(0, y0, size, plankH);
    ctx.globalAlpha = 1;

    // Gentle hand-painted wavy wood grain lines
    ctx.strokeStyle = grainHex;
    for (let g = 0; g < 7; g++) {
      const gy = y0 + ((g + 0.5) / 7) * plankH;
      ctx.globalAlpha = 0.14 + (g % 3) * 0.06;
      ctx.lineWidth = 1.2 + (g % 2) * 1.2;
      ctx.beginPath();
      const waveAmp = 2 + (g % 3) * 1.8;
      const phase = p * 1.7 + g * 0.9;
      for (let x = 0; x <= size; x += 16) {
        const yy = gy + Math.sin((x / size) * Math.PI * 2 + phase) * waveAmp;
        if (x === 0) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Soft plank seam
    if (planks > 1) {
      ctx.strokeStyle = 'rgba(118, 76, 38, 0.34)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, y0);
      ctx.lineTo(size, y0);
      ctx.stroke();

      // Occasional vertical plank joint
      const jx = ((p * 173 + 90) % (size - 80)) + 40;
      ctx.strokeStyle = 'rgba(118, 76, 38, 0.25)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(jx, y0);
      ctx.lineTo(jx, y0 + plankH);
      ctx.stroke();
    }
  }

  addPaperSpeckle(ctx, size, size, 0.045, 700);
  return finalizeTexture(canvas, { repeatX, repeatY, wrap: repeatX > 1 || repeatY > 1 });
}

/**
 * 柔和薰衣草蓝水彩棉纸卧室墙面纹理
 */
export function createWallPaperTexture() {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#B9CBE6');
  grad.addColorStop(0.55, '#C9D7EC');
  grad.addColorStop(1, '#DCE4F0');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Watercolor wash blooms
  const washes = [
    { x: 110, y: 120, r: 170, c: 'rgba(255, 245, 224, 0.22)' },
    { x: 380, y: 190, r: 190, c: 'rgba(154, 178, 220, 0.18)' },
    { x: 240, y: 390, r: 210, c: 'rgba(255, 248, 232, 0.24)' }
  ];
  for (const wash of washes) {
    const rg = ctx.createRadialGradient(wash.x, wash.y, 12, wash.x, wash.y, wash.r);
    rg.addColorStop(0, wash.c);
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, w, h);
  }

  // Subtle pastel painted stars scattered gently on upper wall
  ctx.fillStyle = 'rgba(255, 249, 224, 0.45)';
  const starPts = [
    [68, 72, 6], [176, 118, 4.5], [286, 66, 5.5], [412, 92, 6],
    [130, 210, 4], [335, 195, 5], [456, 220, 4.5], [85, 290, 4]
  ];
  for (const [sx, sy, sr] of starPts) {
    drawTinyStar(ctx, sx, sy, sr, sr * 0.45);
  }

  addPaperSpeckle(ctx, w, h, 0.05, 1100);
  return finalizeTexture(canvas);
}

/**
 * 编织奶油色毛线流苏圆角地毯纹理
 */
export function createBraidedRugTexture() {
  const w = 512;
  const h = 384;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, w, h);

  // Outer fringe tassels
  ctx.strokeStyle = '#DFC7A2';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  const cx = w / 2;
  const cy = h / 2;
  const rx = 216;
  const ry = 152;
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    const x1 = cx + Math.cos(a) * (rx - 4);
    const y1 = cy + Math.sin(a) * (ry - 4);
    const x2 = cx + Math.cos(a) * (rx + 18 + (i % 2) * 4);
    const y2 = cy + Math.sin(a) * (ry + 15 + (i % 2) * 3);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  // Concentric braided cream oval bands
  const rings = [
    { scale: 1.0, fill: '#F1DFC1', stroke: '#D7BC93' },
    { scale: 0.90, fill: '#FAF0DC', stroke: '#E4CEAA' },
    { scale: 0.78, fill: '#F4E5CA', stroke: '#DEC49C' },
    { scale: 0.65, fill: '#FDF6E7', stroke: '#E7D4B4' },
    { scale: 0.50, fill: '#F5E7CE', stroke: '#DEC59F' },
    { scale: 0.34, fill: '#FFF9EC', stroke: '#E8D5B6' }
  ];

  for (const ring of rings) {
    ctx.fillStyle = ring.fill;
    ctx.strokeStyle = ring.stroke;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx * ring.scale, ry * ring.scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Soft dashed braid stitch
    ctx.save();
    ctx.setLineDash([8, 9]);
    ctx.strokeStyle = 'rgba(176, 141, 96, 0.28)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx * (ring.scale - 0.04), ry * (ring.scale - 0.04), 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  addPaperSpeckle(ctx, w, h, 0.04, 650);
  return finalizeTexture(canvas);
}

function drawTinyStar(ctx, cx, cy, outerR, innerR) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
}

function drawCuteDino(ctx, x, y, s = 1, flip = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s * flip, s);
  ctx.fillStyle = '#8BC484';
  ctx.strokeStyle = '#557E52';
  ctx.lineWidth = 2.2;

  // Tail + chubby body
  ctx.beginPath();
  ctx.moveTo(-18, 8);
  ctx.quadraticCurveTo(-8, 12, -2, 8);
  ctx.arc(4, 2, 10, Math.PI * 0.85, Math.PI * 2.15);
  ctx.quadraticCurveTo(16, 12, 10, 14);
  ctx.lineTo(-14, 14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Head & neck
  ctx.beginPath();
  ctx.arc(10, -10, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Cute eye
  ctx.fillStyle = '#3B2C20';
  ctx.beginPath();
  ctx.arc(12.5, -11, 1.5, 0, Math.PI * 2);
  ctx.fill();

  // Tiny back spikes
  ctx.fillStyle = '#A8D89E';
  ctx.beginPath();
  ctx.arc(-2, -6, 2.6, 0, Math.PI * 2);
  ctx.arc(2, -11, 2.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawCuteCloud(ctx, x, y, s = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = 'rgba(255, 253, 248, 0.92)';
  ctx.beginPath();
  ctx.arc(-8, 2, 6.5, 0, Math.PI * 2);
  ctx.arc(0, -2, 8, 0, Math.PI * 2);
  ctx.arc(9, 2, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * 蓝黄格纹恐龙拼布小被子纹理（高度还原 room_bed_refusal.jpg 里的手绘被子！）
 */
export function createPatchworkQuiltTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const cols = 4;
  const rows = 4;
  const cw = size / cols;
  const ch = size / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const isBlue = (r + c) % 2 === 0;
      const x = c * cw;
      const y = r * ch;

      // Watercolor patch gradient
      const g = ctx.createLinearGradient(x, y, x + cw, y + ch);
      if (isBlue) {
        g.addColorStop(0, '#B8DAF0');
        g.addColorStop(1, '#9AC6E3');
      } else {
        g.addColorStop(0, '#FCE9A8');
        g.addColorStop(1, '#F3D783');
      }
      ctx.fillStyle = g;
      ctx.fillRect(x, y, cw, ch);

      // Quilted dashed seam border
      ctx.save();
      ctx.strokeStyle = 'rgba(130, 108, 84, 0.28)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      ctx.strokeRect(x + 4, y + 4, cw - 8, ch - 8);
      ctx.restore();

      // Motifs: cute green dinosaurs & painted stars
      if ((r + c * 2) % 3 === 0) {
        drawCuteDino(ctx, x + cw * 0.5, y + ch * 0.54, 1.35, r % 2 === 0 ? 1 : -1);
      } else {
        ctx.fillStyle = isBlue ? '#FCE89B' : '#A9D2EC';
        ctx.strokeStyle = 'rgba(104, 82, 58, 0.35)';
        ctx.lineWidth = 2;
        drawTinyStar(ctx, x + cw * 0.34, y + ch * 0.36, 12, 5.5);
        ctx.stroke();
        drawTinyStar(ctx, x + cw * 0.68, y + ch * 0.68, 9, 4.2);
        ctx.stroke();
      }
    }
  }

  addPaperSpeckle(ctx, size, size, 0.05, 800);
  return finalizeTexture(canvas);
}

/**
 * 小宇的天蓝色恐龙云朵睡衣纹理（还原 character_sheet.jpg！）
 */
export function createPajamaTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#CBE7F8');
  grad.addColorStop(1, '#B5DCF2');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Pattern of tiny green dinosaurs and white clouds
  const coords = [
    [64, 72, 1], [190, 96, -1], [330, 74, 1], [446, 104, -1],
    [110, 214, -1], [256, 200, 1], [398, 224, -1],
    [72, 352, 1], [214, 342, -1], [358, 360, 1], [456, 332, -1],
    [140, 456, 1], [304, 462, -1], [430, 454, 1]
  ];
  for (const [x, y, flip] of coords) {
    drawCuteDino(ctx, x, y, 0.92, flip);
  }

  const clouds = [
    [136, 52], [274, 134], [400, 50], [44, 166],
    [184, 276], [330, 286], [468, 178],
    [122, 412], [270, 404], [412, 408]
  ];
  for (const [cx, cy] of clouds) {
    drawCuteCloud(ctx, cx, cy, 1.05);
  }

  // Front pajama button placket down center (u ~ 0.5)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.fillRect(size * 0.47, 0, size * 0.06, size);
  ctx.strokeStyle = 'rgba(108, 145, 175, 0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(size * 0.5, 0);
  ctx.lineTo(size * 0.5, size);
  ctx.stroke();

  // Cute round pajama buttons
  for (let i = 0; i < 4; i++) {
    const by = 115 + i * 95;
    ctx.fillStyle = '#F8FBFE';
    ctx.strokeStyle = '#739BBA';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(size * 0.5, by, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  addPaperSpeckle(ctx, size, size, 0.04, 550);
  return finalizeTexture(canvas);
}

/**
 * 小宇手绘水彩萌娃表情贴图（支持睁眼微笑 + 温柔眨眼）
 * Sphere UV: front center of sphere is u=0.5 (when rotated to +Z), v=0.5
 */
export function createXiaoyuFaceTexture(isBlinking = false) {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Warm soft peach toddler skin
  ctx.fillStyle = '#FDE1C8';
  ctx.fillRect(0, 0, w, h);

  // Gentle soft cheek warmth
  const cx = w * 0.5;
  const cy = h * 0.54;

  const drawCheek = (x, y) => {
    const g = ctx.createRadialGradient(x, y, 2, x, y, 24);
    g.addColorStop(0, 'rgba(242, 138, 120, 0.56)');
    g.addColorStop(0.55, 'rgba(244, 158, 138, 0.26)');
    g.addColorStop(1, 'rgba(244, 158, 138, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, 24, 17, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  drawCheek(cx - 46, cy + 16);
  drawCheek(cx + 46, cy + 16);

  // Soft eyebrows
  ctx.strokeStyle = '#3C2A21';
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx - 32, cy - 19, 13, Math.PI * 1.15, Math.PI * 1.78);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx + 32, cy - 19, 13, Math.PI * 1.22, Math.PI * 1.85);
  ctx.stroke();

  if (isBlinking) {
    // Happy curved closed-eye blink
    ctx.strokeStyle = '#2B1D16';
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.arc(cx - 30, cy - 1, 11, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx + 30, cy - 1, 11, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
  } else {
    // Big sparkling storybook dark eyes
    for (const dir of [-1, 1]) {
      const ex = cx + dir * 30;
      const ey = cy - 4;
      ctx.fillStyle = '#2B1D16';
      ctx.beginPath();
      ctx.ellipse(ex, ey, 10.5, 11.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Bright twinkle highlight
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ex - 3.5, ey - 3.8, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ex + 3.2, ey + 3.5, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Cute tiny button nose
  ctx.strokeStyle = '#C78A68';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(cx, cy + 8, 4.2, Math.PI * 0.15, Math.PI * 0.85);
  ctx.stroke();

  // Sweet warm toddler smile
  ctx.strokeStyle = '#733D29';
  ctx.lineWidth = 3.8;
  ctx.beginPath();
  ctx.arc(cx, cy + 16, 15, Math.PI * 0.16, Math.PI * 0.84);
  ctx.stroke();

  addPaperSpeckle(ctx, w, h, 0.025, 320);
  return finalizeTexture(canvas);
}

/**
 * 小熊暖夜灯手绘正面贴图（萌萌小眼睛 + 暖发光小木屋肚子！）
 */
export function createBearNightlightTexture() {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Warm cream lantern glow gradient
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#FFF1B8');
  grad.addColorStop(0.5, '#FFE28A');
  grad.addColorStop(1, '#F9CC66');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const cx = w * 0.5;
  // Cute bear face on upper front
  ctx.fillStyle = '#4A311E';
  ctx.beginPath();
  ctx.arc(cx - 28, 86, 5.5, 0, Math.PI * 2);
  ctx.arc(cx + 28, 86, 5.5, 0, Math.PI * 2);
  ctx.fill();

  // Tiny bear nose & gentle mouth
  ctx.beginPath();
  ctx.ellipse(cx, 95, 5.5, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#4A311E';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx - 5, 100, 5, 0, Math.PI * 0.85);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx + 5, 100, 5, Math.PI * 0.15, Math.PI);
  ctx.stroke();

  // Rosy warm cheeks
  ctx.fillStyle = 'rgba(242, 148, 92, 0.35)';
  ctx.beginPath();
  ctx.ellipse(cx - 42, 98, 10, 6.5, 0, 0, Math.PI * 2);
  ctx.ellipse(cx + 42, 98, 10, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Signature glowing tiny cozy house window on bear's belly!
  const hx = cx;
  const hy = 158;
  ctx.fillStyle = '#FFFCE8';
  ctx.strokeStyle = '#9E6833';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(hx, hy - 34);
  ctx.lineTo(hx + 34, hy - 6);
  ctx.lineTo(hx + 28, hy - 6);
  ctx.lineTo(hx + 28, hy + 30);
  ctx.lineTo(hx - 28, hy + 30);
  ctx.lineTo(hx - 28, hy - 6);
  ctx.lineTo(hx - 34, hy - 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Little arched door inside the belly house
  ctx.fillStyle = '#F6C667';
  ctx.beginPath();
  ctx.arc(hx, hy + 10, 10, Math.PI, 0);
  ctx.lineTo(hx + 10, hy + 30);
  ctx.lineTo(hx - 10, hy + 30);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  return finalizeTexture(canvas);
}

/**
 * 8:30 奶油表盘纹理（用于 3D 木质晚安闹钟）
 */
export function createClockDialTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#FFF9EC';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#8F633E';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(128, 128, 118, 0, Math.PI * 2);
  ctx.stroke();

  // Hour ticks
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    const r1 = i % 3 === 0 ? 84 : 94;
    const r2 = 108;
    ctx.strokeStyle = '#6B482B';
    ctx.lineWidth = i % 3 === 0 ? 7 : 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * r1, 128 + Math.sin(a) * r1);
    ctx.lineTo(128 + Math.cos(a) * r2, 128 + Math.sin(a) * r2);
    ctx.stroke();
  }

  // Hands set to 8:30 bedtime
  ctx.strokeStyle = '#472E1B';
  ctx.lineCap = 'round';
  // Hour hand
  const hAngle = (8.5 / 12) * Math.PI * 2 - Math.PI / 2;
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(128 + Math.cos(hAngle) * 58, 128 + Math.sin(hAngle) * 58);
  ctx.stroke();

  // Minute hand (6 o'clock)
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(128, 204);
  ctx.stroke();

  // Center golden star pin
  ctx.fillStyle = '#F1B644';
  ctx.beginPath();
  ctx.arc(128, 128, 12, 0, Math.PI * 2);
  ctx.fill();

  return finalizeTexture(canvas);
}

/**
 * 窗外夜空水彩画纹理
 */
export function createNightSkyWindowTexture() {
  const w = 256;
  const h = 384;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#22335C');
  grad.addColorStop(0.55, '#3E5587');
  grad.addColorStop(1, '#7888B2');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Soft diagonal moonlight sheen
  ctx.fillStyle = 'rgba(255, 248, 224, 0.12)';
  ctx.beginPath();
  ctx.moveTo(0, 170);
  ctx.lineTo(w, 85);
  ctx.lineTo(w, 155);
  ctx.lineTo(0, 245);
  ctx.closePath();
  ctx.fill();

  // Painted twinkling stars
  ctx.fillStyle = '#FFF6CF';
  const stars = [
    [48, 62, 6], [92, 118, 4], [202, 134, 5], [58, 194, 3.5],
    [146, 56, 4.5], [186, 214, 4], [84, 260, 3.5], [218, 68, 5]
  ];
  for (const [sx, sy, sr] of stars) {
    drawTinyStar(ctx, sx, sy, sr, sr * 0.42);
  }

  // Dreamy twilight cloud puff at bottom
  ctx.fillStyle = 'rgba(218, 226, 245, 0.25)';
  ctx.beginPath();
  ctx.arc(54, 344, 48, 0, Math.PI * 2);
  ctx.arc(122, 356, 56, 0, Math.PI * 2);
  ctx.arc(204, 348, 50, 0, Math.PI * 2);
  ctx.fill();

  return finalizeTexture(canvas);
}

/**
 * 墙壁小画框里的温暖月光小熊水彩画
 */
export function createWallArtTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const g = ctx.createLinearGradient(0, 0, 0, size);
  g.addColorStop(0, '#445887');
  g.addColorStop(0.7, '#758AB8');
  g.addColorStop(1, '#F4DFC0');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  // Crescent moon
  ctx.fillStyle = '#FFE99D';
  ctx.beginPath();
  ctx.arc(178, 72, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#536796';
  ctx.beginPath();
  ctx.arc(192, 64, 30, 0, Math.PI * 2);
  ctx.fill();

  // Fluffy cloud
  drawCuteCloud(ctx, 84, 152, 4.2);
  drawCuteCloud(ctx, 174, 178, 3.2);

  // Tiny stars
  ctx.fillStyle = '#FFF5C4';
  drawTinyStar(ctx, 64, 62, 10, 4.5);
  drawTinyStar(ctx, 114, 92, 7, 3.2);
  drawTinyStar(ctx, 212, 134, 8, 3.6);

  return finalizeTexture(canvas);
}

/**
 * 柔和径向光晕精灵纹理
 */
export function createSoftGlowTexture(innerHex, midHex, outerRgba = 'rgba(255, 232, 175, 0)') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(128, 128, 8, 128, 128, 126);
  grad.addColorStop(0, innerHex);
  grad.addColorStop(0.45, midHex);
  grad.addColorStop(1, outerRgba);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  return finalizeTexture(canvas);
}

/**
 * 金色星尘粒子纹理
 */
export function createStardustTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const cx = 64;
  const cy = 64;

  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 56);
  glow.addColorStop(0, 'rgba(255, 250, 224, 1)');
  glow.addColorStop(0.32, 'rgba(255, 224, 138, 0.72)');
  glow.addColorStop(0.7, 'rgba(255, 208, 112, 0.16)');
  glow.addColorStop(1, 'rgba(255, 208, 112, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 128, 128);

  ctx.fillStyle = 'rgba(255, 253, 240, 0.96)';
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? 24 : 7;
    const a = (i * Math.PI) / 4;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();

  return finalizeTexture(canvas);
}

/**
 * 虹彩肥皂泡泡纹理（用于赶跑糖果小怪兽与发光绘本）
 */
export function createSoapBubbleTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const cx = 64;
  const cy = 64;

  const grad = ctx.createRadialGradient(cx - 12, cy - 12, 8, cx, cy, 54);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.28)');
  grad.addColorStop(0.62, 'rgba(182, 232, 255, 0.24)');
  grad.addColorStop(0.84, 'rgba(255, 198, 232, 0.56)');
  grad.addColorStop(0.95, 'rgba(255, 245, 195, 0.78)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, 54, 0, Math.PI * 2);
  ctx.fill();

  // Crisp glossy soap highlight arc
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.beginPath();
  ctx.ellipse(cx - 18, cy - 20, 12, 7, -0.55, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx + 22, cy + 20, 4.5, 0, Math.PI * 2);
  ctx.fill();

  return finalizeTexture(canvas);
}

/**
 * 跳动金色小音符纹理（用于晚安小闹钟互动）
 */
export function createMusicalNoteTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#F5BA47';
  ctx.strokeStyle = '#9D621B';
  ctx.lineWidth = 4;

  // Note head
  ctx.beginPath();
  ctx.ellipse(48, 88, 17, 13, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Stem & flag
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#F5BA47';
  ctx.beginPath();
  ctx.moveTo(62, 82);
  ctx.lineTo(62, 26);
  ctx.quadraticCurveTo(96, 34, 92, 58);
  ctx.stroke();

  return finalizeTexture(canvas);
}

/**
 * 柔和渐变月光光束贴图（避免生硬矩形边缘）
 */
export function createMoonBeamTexture() {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  const vGrad = ctx.createLinearGradient(0, 0, 0, h);
  vGrad.addColorStop(0, 'rgba(218, 236, 255, 0.85)');
  vGrad.addColorStop(0.55, 'rgba(186, 216, 255, 0.35)');
  vGrad.addColorStop(1, 'rgba(186, 216, 255, 0)');
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, w, h);

  ctx.globalCompositeOperation = 'destination-in';
  const hGrad = ctx.createLinearGradient(0, 0, w, 0);
  hGrad.addColorStop(0, 'rgba(255,255,255,0)');
  hGrad.addColorStop(0.22, 'rgba(255,255,255,1)');
  hGrad.addColorStop(0.78, 'rgba(255,255,255,1)');
  hGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = hGrad;
  ctx.fillRect(0, 0, w, h);

  return finalizeTexture(canvas);
}
