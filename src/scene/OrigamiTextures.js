import * as THREE from 'three';

export function loadPaperArt(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Could not load ' + url));
    image.src = url;
  });
}

function toTexture(canvas, { repeatX = 1, repeatY = 1, wrap = false } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  if (wrap) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

function addCottonGrain(ctx, w, h, alpha = 0.045, count = 1100) {
  for (let i = 0; i < count; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const r = 0.6 + Math.random() * 1.9;
    ctx.fillStyle =
      i % 2 === 0 ? `rgba(255, 252, 244, ${alpha})` : `rgba(136, 102, 62, ${alpha * 0.85})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawStar(ctx, cx, cy, outerR, innerR) {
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

/**
 * 奶油棉纸背面纹理（带细腻纸纤维与手折折痕，360° 绕到折纸卡片背面时极具手工立体书质感）
 */
export function createCottonPaperBackTexture() {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#fcf6e8');
  g.addColorStop(0.5, '#f6ebd5');
  g.addColorStop(1, '#efe0c3');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Subtle horizontal & vertical paper fiber lines
  ctx.strokeStyle = 'rgba(176, 146, 106, 0.09)';
  ctx.lineWidth = 1;
  for (let y = 8; y < h; y += 12) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y + (Math.random() - 0.5) * 4);
    ctx.stroke();
  }

  // Subtle vertical origami fold crease & soft craft-paper border
  const creaseGrad = ctx.createLinearGradient(w * 0.47, 0, w * 0.53, 0);
  creaseGrad.addColorStop(0, 'rgba(150, 118, 78, 0)');
  creaseGrad.addColorStop(0.45, 'rgba(150, 118, 78, 0.12)');
  creaseGrad.addColorStop(0.55, 'rgba(255, 253, 248, 0.25)');
  creaseGrad.addColorStop(1, 'rgba(150, 118, 78, 0)');
  ctx.fillStyle = creaseGrad;
  ctx.fillRect(w * 0.46, 0, w * 0.08, h);

  // Faint storybook craft stamp at center back
  ctx.strokeStyle = 'rgba(172, 138, 92, 0.22)';
  ctx.lineWidth = 2;
  ctx.setLineDash([7, 6]);
  ctx.strokeRect(20, 20, w - 40, h - 40);
  ctx.setLineDash([]);

  ctx.fillStyle = 'rgba(182, 146, 98, 0.24)';
  drawStar(ctx, w * 0.5, h * 0.5, 24, 10);

  addCottonGrain(ctx, w, h, 0.055, 1300);
  return toTexture(canvas);
}

/**
 * 天蓝色精装布面绘本封面纹理（带柔和亚麻布纹与烫金边角）
 */
export function createClothCoverTexture(front = false) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const g = ctx.createLinearGradient(0, 0, size, size);
  g.addColorStop(0, '#85b7db');
  g.addColorStop(0.5, '#72a7ce');
  g.addColorStop(1, '#5f94bc');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  // Fine linen cross-hatch weave
  ctx.strokeStyle = 'rgba(255, 252, 244, 0.08)';
  ctx.lineWidth = 1;
  for (let i = 0; i < size; i += 6) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  // Embossed golden border frame
  ctx.strokeStyle = 'rgba(248, 217, 136, 0.58)';
  ctx.lineWidth = 5;
  ctx.strokeRect(22, 22, size - 44, size - 44);
  ctx.lineWidth = 2;
  ctx.strokeRect(32, 32, size - 64, size - 64);

  if (front) {
    ctx.fillStyle = '#497f9f';
    ctx.fillRect(0, 0, 36, size);
    ctx.strokeStyle = '#ffe59c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(264, 208, 76, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.fillStyle = '#3f7190';
    ctx.beginPath();
    ctx.arc(264, 208, 67, 0, 2 * Math.PI);
    ctx.fill();
    ctx.fillStyle = '#ffda78';
    drawStar(ctx, 264, 208, 49, 23);
    for (const [x,y,r] of [[96,98,7],[394,116,9],[117,272,5],[424,243,5],[361,406,4],[159,402,4]]) {
      drawStar(ctx, x, y, r, r/3);
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff2bf';
    ctx.font = 'bold 45px "Microsoft YaHei", sans-serif';
    ctx.fillText('刷牙超人小宇', 264, 350);
    ctx.font = '20px "Microsoft YaHei", sans-serif';
    ctx.fillText('晚 安 小 熊 绘 本', 264, 410);
  }
  addCottonGrain(ctx, size, size, 0.035, 900);
  return toTexture(canvas);
}

/**
 * 书页叠层侧边纹理（横纹奶油厚书页，绕 360° 可见真实层叠厚度）
 */
export function createPageStackEdgeTexture() {
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#f5ead3';
  ctx.fillRect(0, 0, w, h);

  for (let y = 0; y < h; y += 4) {
    ctx.fillStyle = y % 8 === 0 ? 'rgba(164, 132, 92, 0.28)' : 'rgba(255, 252, 245, 0.5)';
    ctx.fillRect(0, y, w, 1.5);
  }
  return toTexture(canvas, { repeatX: 2, repeatY: 1, wrap: true });
}

/**
 * 翻开立体书的左右双页水彩棉纸地面纹理（左页暖卧室绒毯，右页星星泡泡乐园，带书脊中缝阴影与页码）
 */
export function createBookSpreadPageTexture(side = 'left') {
  const w = 1024;
  const h = 1280;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Warm cream watercolor paper base
  const baseGrad = ctx.createLinearGradient(0, 0, w, h);
  baseGrad.addColorStop(0, '#fffcf3');
  baseGrad.addColorStop(0.6, '#fbf2df');
  baseGrad.addColorStop(1, '#f4e6ca');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  // Soft watercolor wash on page floor matching story zone
  if (side === 'left') {
    // Cozy moonlit bedroom woven rug & lavender-honey watercolor wash
    const wash = ctx.createRadialGradient(w * 0.52, h * 0.58, 40, w * 0.52, h * 0.58, 420);
    wash.addColorStop(0, 'rgba(247, 224, 178, 0.62)');
    wash.addColorStop(0.6, 'rgba(218, 226, 242, 0.34)');
    wash.addColorStop(1, 'rgba(255, 251, 242, 0)');
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, w, h);

    // Painted oval braided bedroom rug on the left page!
    const rx = w * 0.54;
    const ry = h * 0.62;
    const rings = [
      { a: 310, b: 225, fill: 'rgba(239, 219, 184, 0.68)', stroke: 'rgba(202, 169, 120, 0.55)' },
      { a: 258, b: 185, fill: 'rgba(250, 239, 216, 0.72)', stroke: 'rgba(214, 184, 138, 0.48)' },
      { a: 196, b: 140, fill: 'rgba(242, 225, 192, 0.65)', stroke: 'rgba(202, 169, 120, 0.42)' },
      { a: 132, b: 92, fill: 'rgba(255, 249, 234, 0.75)', stroke: 'rgba(220, 192, 148, 0.4)' }
    ];
    for (const r of rings) {
      ctx.fillStyle = r.fill;
      ctx.strokeStyle = r.stroke;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(rx, ry, r.a, r.b, -0.06, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Gentle stepping path leading toward center spine
    ctx.fillStyle = 'rgba(242, 212, 152, 0.52)';
    const stones = [
      [w * 0.72, h * 0.66, 36, 24],
      [w * 0.84, h * 0.63, 40, 26],
      [w * 0.94, h * 0.61, 34, 24]
    ];
    for (const [sx, sy, sa, sb] of stones) {
      ctx.beginPath();
      ctx.ellipse(sx, sy, sa, sb, 0.1, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Right page: sunny pastel sky-blue bathroom tile & soap-bubble garden wash
    const wash = ctx.createRadialGradient(w * 0.48, h * 0.58, 40, w * 0.48, h * 0.58, 440);
    wash.addColorStop(0, 'rgba(206, 236, 250, 0.58)');
    wash.addColorStop(0.58, 'rgba(253, 236, 194, 0.42)');
    wash.addColorStop(1, 'rgba(255, 251, 242, 0)');
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, w, h);

    // Soft pastel watercolor meadow / bath mat oval
    ctx.fillStyle = 'rgba(218, 240, 252, 0.62)';
    ctx.strokeStyle = 'rgba(146, 194, 224, 0.46)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(w * 0.48, h * 0.61, 305, 220, 0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner dashed bubble-stitch ring
    ctx.save();
    ctx.setLineDash([12, 10]);
    ctx.strokeStyle = 'rgba(238, 190, 96, 0.55)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.ellipse(w * 0.48, h * 0.61, 262, 186, 0.06, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Stepping stones from center spine
    ctx.fillStyle = 'rgba(242, 212, 152, 0.52)';
    const stones = [
      [w * 0.08, h * 0.61, 36, 24],
      [w * 0.20, h * 0.63, 40, 26],
      [w * 0.32, h * 0.65, 34, 24]
    ];
    for (const [sx, sy, sa, sb] of stones) {
      ctx.beginPath();
      ctx.ellipse(sx, sy, sa, sb, -0.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Hand-drawn storybook page border frame
  const padL = side === 'left' ? 46 : 24;
  const padR = side === 'left' ? 24 : 46;
  ctx.strokeStyle = 'rgba(182, 148, 100, 0.42)';
  ctx.lineWidth = 3.5;
  ctx.strokeRect(padL, 42, w - padL - padR, h - 84);
  ctx.strokeStyle = 'rgba(182, 148, 100, 0.22)';
  ctx.lineWidth = 1.8;
  ctx.strokeRect(padL + 10, 52, w - padL - padR - 20, h - 104);

  // Cute tiny painted stars in corners
  ctx.fillStyle = 'rgba(234, 178, 72, 0.58)';
  drawStar(ctx, side === 'left' ? 84 : w - 84, 86, 13, 5.5);
  drawStar(ctx, side === 'left' ? 84 : w - 84, h - 86, 13, 5.5);

  // Page number & story running header
  ctx.font = 'bold 26px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillStyle = 'rgba(140, 106, 68, 0.55)';
  ctx.textAlign = side === 'left' ? 'left' : 'right';
  ctx.fillText(
    side === 'left' ? '· 01 · 晚安小熊的秘密卧室' : '刷牙超人小宇的泡泡乐园 · 02 ·',
    side === 'left' ? 112 : w - 112,
    h - 76
  );

  // Center gutter fold shadow (right edge for left page, left edge for right page)
  const gutterGrad =
    side === 'left'
      ? ctx.createLinearGradient(w - 110, 0, w, 0)
      : ctx.createLinearGradient(0, 0, 110, 0);
  if (side === 'left') {
    gutterGrad.addColorStop(0, 'rgba(116, 82, 42, 0)');
    gutterGrad.addColorStop(0.75, 'rgba(116, 82, 42, 0.14)');
    gutterGrad.addColorStop(1, 'rgba(92, 62, 28, 0.34)');
    ctx.fillStyle = gutterGrad;
    ctx.fillRect(w - 110, 0, 110, h);
  } else {
    gutterGrad.addColorStop(0, 'rgba(92, 62, 28, 0.34)');
    gutterGrad.addColorStop(0.25, 'rgba(116, 82, 42, 0.14)');
    gutterGrad.addColorStop(1, 'rgba(116, 82, 42, 0)');
    ctx.fillStyle = gutterGrad;
    ctx.fillRect(0, 0, 110, h);
  }

  addCottonGrain(ctx, w, h, 0.045, 2200);
  return toTexture(canvas);
}

/**
 * 将真实 Gemini 透明贴纸 PNG 动态生成同轮廓的奶油棉纸背面纹理
 */
export function createBackSilhouetteTexture(img) {
  const w = img.naturalWidth || img.width || 256;
  const h = img.naturalHeight || img.height || 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // The rear plane faces the other way. Mirror its stencil to match both edges.
  ctx.save();
  ctx.translate(w, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(img, 0, 0, w, h);
  ctx.restore();

  // Replace RGB inside alpha mask with warm cream cotton paper
  ctx.globalCompositeOperation = 'source-in';
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#fcf6e8');
  g.addColorStop(0.55, '#f5ead2');
  g.addColorStop(1, '#ebdcc0');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  ctx.globalCompositeOperation = 'source-atop';
  // Decorate within the existing silhouette without erasing its alpha.
  const crease = ctx.createLinearGradient(w * 0.45, 0, w * 0.55, 0);
  crease.addColorStop(0, 'rgba(155, 122, 80, 0)');
  crease.addColorStop(0.5, 'rgba(155, 122, 80, 0.14)');
  crease.addColorStop(1, 'rgba(155, 122, 80, 0)');
  ctx.fillStyle = crease;
  ctx.fillRect(w * 0.44, 0, w * 0.12, h);

  addCottonGrain(ctx, w, h, 0.055, 420);
  ctx.globalCompositeOperation = 'source-over';

  return toTexture(canvas);
}

/**
 * 手绘水彩折纸「牙齿小城堡」背景立牌贴图（带暖白纸边与微笑城堡城垛）
 */
export function createToothCastleCutoutTexture(sparkling = false) {
  const w = 640;
  const h = 480;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  // Outer warm-white die-cut paper silhouette backing
  const drawCastleSilhouette = (expand = 0) => {
    ctx.beginPath();
    ctx.roundRect(70 - expand, 170 - expand, 500 + expand * 2, 286 + expand * 2, 46 + expand);
    // Left tower
    ctx.roundRect(96 - expand, 88 - expand, 118 + expand * 2, 160 + expand * 2, 48 + expand);
    // Center crown tower
    ctx.roundRect(230 - expand, 48 - expand, 180 + expand * 2, 190 + expand * 2, 68 + expand);
    // Right tower
    ctx.roundRect(426 - expand, 88 - expand, 118 + expand * 2, 160 + expand * 2, 48 + expand);
  };

  // White cotton-paper die-cut sticker rim
  ctx.save();
  ctx.fillStyle = '#fffcf4';
  ctx.strokeStyle = '#dfd0b4';
  ctx.lineWidth = 4;
  drawCastleSilhouette(16);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Castle body watercolor gradient (gleaming pearl-cream & pastel sky blue)
  const bodyG = ctx.createLinearGradient(0, 48, 0, 456);
  if (sparkling) {
    bodyG.addColorStop(0, '#ffffff');
    bodyG.addColorStop(0.55, '#eef8ff');
    bodyG.addColorStop(1, '#dcf0fd');
  } else {
    bodyG.addColorStop(0, '#fffdf7');
    bodyG.addColorStop(0.6, '#f6f3ea');
    bodyG.addColorStop(1, '#e7eff7');
  }

  ctx.save();
  drawCastleSilhouette(0);
  ctx.fillStyle = bodyG;
  ctx.fill();
  ctx.strokeStyle = '#89a9c4';
  ctx.lineWidth = 5;
  ctx.stroke();

  // Cute crown scallops along top of towers (tooth-crown silhouette!)
  ctx.fillStyle = '#a3d1ef';
  ctx.strokeStyle = '#6793b8';
  ctx.lineWidth = 4;
  // Little pastel flags on left & right towers
  const flags = [
    [155, 88, '#f6b3c2'],
    [320, 48, '#f7cd6b'],
    [485, 88, '#a6d6f2']
  ];
  for (const [fx, fy, col] of flags) {
    ctx.strokeStyle = '#9c7852';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(fx, fy + 6);
    ctx.lineTo(fx, fy - 34);
    ctx.stroke();

    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(fx, fy - 34);
    ctx.lineTo(fx + 36, fy - 22);
    ctx.lineTo(fx, fy - 10);
    ctx.closePath();
    ctx.fill();
  }

  // Arched castle doorway in warm sky blue
  ctx.fillStyle = '#c8e4f7';
  ctx.strokeStyle = '#739fc2';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.arc(320, 326, 78, Math.PI, 0);
  ctx.lineTo(398, 454);
  ctx.lineTo(242, 454);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Cute round castle windows ("上排小窗户")
  for (const wx of [155, 485]) {
    ctx.fillStyle = '#fff5cf';
    ctx.strokeStyle = '#7ea6c8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(wx, 238, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Castle banner badge
  ctx.fillStyle = sparkling ? '#fff5cc' : '#fff9ea';
  ctx.strokeStyle = '#e3b868';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.roundRect(190, 126, 260, 56, 28);
  ctx.fill();
  ctx.stroke();

  ctx.font = 'bold 28px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillStyle = '#5a3d24';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(sparkling ? '✨ 亮晶晶牙齿城堡 ✨' : '🫧 牙齿小城堡', 320, 155);

  // Sparkle stars
  ctx.fillStyle = sparkling ? '#f7be38' : '#f2cf78';
  drawStar(ctx, 136, 134, 15, 6);
  drawStar(ctx, 508, 134, 15, 6);
  if (sparkling) {
    drawStar(ctx, 250, 88, 14, 6);
    drawStar(ctx, 390, 88, 14, 6);
    drawStar(ctx, 320, 260, 18, 7);
  }
  ctx.restore();

  return toTexture(canvas);
}

/**
 * 手绘水彩折纸「晚安小熊月亮夜灯卡」透明贴纸纹理
 */
export function createNightlightCardTexture(isMoonlight = false) {
  const w = 440;
  const h = 520;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  // Outer scalloped moon-arch sticker border
  const drawArch = (pad = 0) => {
    ctx.beginPath();
    ctx.arc(220, 198, 168 + pad, Math.PI, 0);
    ctx.lineTo(388 + pad, 468 + pad);
    ctx.quadraticCurveTo(388 + pad, 492 + pad, 364 + pad, 492 + pad);
    ctx.lineTo(76 - pad, 492 + pad);
    ctx.quadraticCurveTo(52 - pad, 492 + pad, 52 - pad, 468 + pad);
    ctx.closePath();
  };

  // Warm-white cotton-paper die-cut sticker halo
  ctx.fillStyle = '#fffcf4';
  ctx.strokeStyle = '#dfcfb4';
  ctx.lineWidth = 4;
  drawArch(16);
  ctx.fill();
  ctx.stroke();

  // Inner watercolor night sky / warm twilight card
  ctx.save();
  drawArch(0);
  ctx.clip();

  const skyG = ctx.createLinearGradient(0, 20, 0, 492);
  if (isMoonlight) {
    skyG.addColorStop(0, '#223462');
    skyG.addColorStop(0.65, '#3b548f');
    skyG.addColorStop(1, '#6882b8');
  } else {
    skyG.addColorStop(0, '#44588a');
    skyG.addColorStop(0.55, '#7f93bd');
    skyG.addColorStop(1, '#f7dca4');
  }
  ctx.fillStyle = skyG;
  ctx.fillRect(40, 20, 360, 480);

  // Luminous golden crescent moon
  ctx.fillStyle = '#fff1b5';
  ctx.shadowColor = 'rgba(255, 224, 120, 0.85)';
  ctx.shadowBlur = 24;
  ctx.beginPath();
  ctx.arc(276, 134, 54, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;

  ctx.fillStyle = isMoonlight ? '#2d4175' : '#586d9d';
  ctx.beginPath();
  ctx.arc(298, 120, 46, 0, Math.PI * 2);
  ctx.fill();

  // Twinkling stars
  ctx.fillStyle = '#fff8cf';
  drawStar(ctx, 132, 118, 14, 6);
  drawStar(ctx, 184, 86, 10, 4.5);
  drawStar(ctx, 110, 186, 9, 4);
  drawStar(ctx, 338, 206, 11, 5);

  // Cute glowing little bear nightlight silhouette at bottom center
  const bx = 220;
  const by = 342;
  const bearGlow = ctx.createRadialGradient(bx, by, 18, bx, by, 136);
  bearGlow.addColorStop(0, isMoonlight ? 'rgba(255, 232, 155, 0.55)' : 'rgba(255, 222, 126, 0.88)');
  bearGlow.addColorStop(1, 'rgba(255, 222, 126, 0)');
  ctx.fillStyle = bearGlow;
  ctx.beginPath();
  ctx.arc(bx, by, 136, 0, Math.PI * 2);
  ctx.fill();

  // Bear ears
  ctx.fillStyle = '#ffe594';
  ctx.strokeStyle = '#996a36';
  ctx.lineWidth = 4.5;
  for (const ex of [bx - 48, bx + 48]) {
    ctx.beginPath();
    ctx.arc(ex, by - 78, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Bear body (soft rounded pear lamp)
  const bGrad = ctx.createLinearGradient(bx, by - 95, bx, by + 115);
  bGrad.addColorStop(0, '#fff7cc');
  bGrad.addColorStop(0.5, '#ffe593');
  bGrad.addColorStop(1, '#f5c55d');
  ctx.fillStyle = bGrad;
  ctx.beginPath();
  ctx.roundRect(bx - 76, by - 88, 152, 198, 72);
  ctx.fill();
  ctx.stroke();

  // Cute bear face
  ctx.fillStyle = '#4e331e';
  ctx.beginPath();
  ctx.arc(bx - 24, by - 36, 5.5, 0, Math.PI * 2);
  ctx.arc(bx + 24, by - 36, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(bx, by - 25, 6, 4.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Signature glowing tiny house on bear's belly
  ctx.fillStyle = '#fffef2';
  ctx.strokeStyle = '#a47038';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(bx, by + 2);
  ctx.lineTo(bx + 36, by + 30);
  ctx.lineTo(bx + 30, by + 30);
  ctx.lineTo(bx + 30, by + 72);
  ctx.lineTo(bx - 30, by + 72);
  ctx.lineTo(bx - 30, by + 30);
  ctx.lineTo(bx - 36, by + 30);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Wooden base
  ctx.fillStyle = '#c48d56';
  ctx.beginPath();
  ctx.roundRect(bx - 88, by + 98, 176, 26, 13);
  ctx.fill();
  ctx.stroke();

  ctx.restore();

  // Crisp inner storybook rim
  ctx.strokeStyle = '#e5be70';
  ctx.lineWidth = 4;
  drawArch(0);
  ctx.stroke();

  return toTexture(canvas);
}

/**
 * 悬浮手绘折纸云朵与星星弯月贴片纹理
 */
export function createPaperCloudTexture(kind = 'cloud') {
  const w = 320;
  const h = 200;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  if (kind === 'moon') {
    const cx = 160;
    const cy = 100;
    // Die-cut white border halo
    ctx.fillStyle = '#fffcf4';
    ctx.strokeStyle = '#dfd0b4';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 74, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Golden watercolor crescent moon
    ctx.fillStyle = '#ffe58c';
    ctx.strokeStyle = '#c49038';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, 58, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Cute sleepy smile on moon
    ctx.strokeStyle = '#8b5e24';
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx - 16, cy - 6, 8, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx + 16, cy - 6, 8, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy + 12, 12, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();

    ctx.fillStyle = 'rgba(244, 152, 122, 0.45)';
    ctx.beginPath();
    ctx.ellipse(cx - 28, cy + 8, 9, 6, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 28, cy + 8, 9, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    return toTexture(canvas);
  }

  // Fluffy hand-painted cloud cutout
  const drawCloud = (pad = 0) => {
    ctx.beginPath();
    ctx.arc(100, 114, 44 + pad, 0, Math.PI * 2);
    ctx.arc(154, 84, 54 + pad, 0, Math.PI * 2);
    ctx.arc(216, 108, 46 + pad, 0, Math.PI * 2);
    ctx.roundRect(78 - pad, 108, 164 + pad * 2, 48 + pad, 24);
  };

  ctx.fillStyle = '#fffcf4';
  drawCloud(10);
  ctx.fill();

  const cg = ctx.createLinearGradient(0, 34, 0, 160);
  cg.addColorStop(0, '#ffffff');
  cg.addColorStop(0.75, '#f2f6fb');
  cg.addColorStop(1, '#dce9f7');
  ctx.fillStyle = cg;
  drawCloud(0);
  ctx.fill();

  ctx.strokeStyle = 'rgba(146, 174, 206, 0.55)';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(154, 84, 52, Math.PI * 1.1, Math.PI * 1.9);
  ctx.stroke();

  return toTexture(canvas);
}

/**
 * 将真实 Gemini 插画（卧室、浴室、绘本封面）封装进带暖白棉纸切边与拱形画框的折纸立牌贴图
 */
export function createFramedArchCardTexture(img, { borderColor = '#e6c993', isGolden = false, cropMode = 'cover' } = {}) {
  const w = 680;
  const h = 760;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  const drawArch = (inset = 0) => {
    const left = 18 + inset;
    const right = w - 18 - inset;
    const top = 18 + inset;
    const bottom = h - 18 - inset;
    const r = (right - left) / 2;
    ctx.beginPath();
    ctx.arc(w / 2, top + r, r, Math.PI, 0);
    ctx.lineTo(right, bottom - 22);
    ctx.quadraticCurveTo(right, bottom, right - 22, bottom);
    ctx.lineTo(left + 22, bottom);
    ctx.quadraticCurveTo(left, bottom, left, bottom - 22);
    ctx.closePath();
  };

  // Warm cream cotton-paper die-cut arch border
  ctx.fillStyle = '#fffcf4';
  ctx.strokeStyle = isGolden ? '#eab449' : '#d8c5a2';
  ctx.lineWidth = isGolden ? 7 : 5;
  drawArch(0);
  ctx.fill();
  ctx.stroke();

  // Clip inner arch & draw REAL Gemini watercolor artwork cleanly
  ctx.save();
  drawArch(18);
  ctx.clip();

  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const boxW = w - 72;
  const boxH = h - 72;
  const scale =
    cropMode === 'contain' ? Math.min(boxW / iw, boxH / ih) : Math.max(boxW / iw, boxH / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  const dx = (w - dw) / 2;
  // Slightly bias upward so character faces and moons stay prominently framed!
  const dy = (h - dh) * 0.36;

  ctx.fillStyle = '#f8eed8';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, dx, dy, dw, dh);

  // Subtle paper vignette along bottom hinge
  const botGrad = ctx.createLinearGradient(0, h - 140, 0, h - 20);
  botGrad.addColorStop(0, 'rgba(92, 64, 34, 0)');
  botGrad.addColorStop(1, 'rgba(92, 64, 34, 0.16)');
  ctx.fillStyle = botGrad;
  ctx.fillRect(0, h - 140, w, 120);
  ctx.restore();

  // Inner decorative storybook arch frame line
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 5;
  drawArch(18);
  ctx.stroke();

  if (isGolden) {
    ctx.strokeStyle = 'rgba(255, 238, 165, 0.9)';
    ctx.lineWidth = 3;
    drawArch(8);
    ctx.stroke();
  }

  return toTexture(canvas);
}
