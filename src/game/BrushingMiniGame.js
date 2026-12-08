import { CUTOUT_ASSETS } from '../data/storyData.js';

/**
 * 故事联动互动小游戏：「刷牙超人打怪小游戏」
 * 三段式亲子刷牙节奏：
 * 1. 点牙刷挤上白云泡泡（“泡泡冲锋车，出发！”）
 * 2. 亲手滑动黄色星星牙刷，刷出彩虹泡泡赶跑 3 只真实水彩糖果小怪兽！
 * 3. 胜利变身刷牙超人，解锁 3D 折纸书屋里的超人披风纸片小宇！
 */
export class BrushingMiniGame {
  constructor(domRefs, { sound, onVictory, onWatchVideo, onReturnBook }) {
    this.dom = domRefs;
    this.sound = sound;
    this.onVictory = onVictory;
    this.onWatchVideo = onWatchVideo;
    this.onReturnBook = onReturnBook;

    this.canvas = domRefs.canvas;
    this.ctx = this.canvas.getContext('2d');

    this.isOpen = false;
    this.rafId = null;
    this.lastTime = 0;
    this.elapsed = 0;

    // Logical canvas coordinate space (scales cleanly to any mobile or desktop screen!)
    this.W = 640;
    this.H = 440;

    // Game phase: 'foam' | 'scrub' | 'victory'
    this.phase = 'foam';
    this.hasWonOnce = false;

    // Toothbrush pointer state
    this.brush = {
      x: 320,
      y: 356,
      targetX: 320,
      targetY: 356,
      isDragging: false,
      hasFoam: false,
      angle: -0.22,
      scrubSpeed: 0
    };

    // Particles (rainbow soap bubbles, mint foam puffs, golden stars)
    this.bubbles = [];
    this.stars = [];

    // 12 cute rounded teeth (6 upper "上排小窗户" + 6 lower/back "后排小山洞")
    this.teeth = [];
    this.monsters = [];

    // Preload REAL Gemini transparent die-cut monster sprites
    this.sprites = {
      pink: this._loadImg(CUTOUT_ASSETS.monsterPink),
      yellow: this._loadImg(CUTOUT_ASSETS.monsterYellow),
      purple: this._loadImg(CUTOUT_ASSETS.monsterPurple)
    };

    this._initEntities();
    this._bindEvents();
  }

  _loadImg(src) {
    const img = new Image();
    img.src = src;
    return img;
  }

  _initEntities() {
    this.teeth = [];
    // Upper row: 6 friendly rounded teeth ("上排小窗户")
    const upperXs = [150, 218, 286, 354, 422, 490];
    upperXs.forEach((x, idx) => {
      const archOffset = Math.abs(idx - 2.5) * 6;
      this.teeth.push({
        row: 'upper',
        x,
        y: 128 + archOffset,
        w: 60,
        h: 72,
        clean: 0, // 0 = slightly dull candy stain, 1 = gleaming snowy white!
        sparklePhase: idx * 1.1
      });
    });

    // Lower/back row: 6 friendly rounded molars ("后排小山洞")
    const lowerXs = [150, 218, 286, 354, 422, 490];
    lowerXs.forEach((x, idx) => {
      const archOffset = Math.abs(idx - 2.5) * 5;
      this.teeth.push({
        row: 'lower',
        x,
        y: 250 - archOffset,
        w: 60,
        h: 68,
        clean: 0,
        sparklePhase: idx * 1.3 + 0.5
      });
    });

    // 3 REAL Gemini Candy Monsters positioned directly on the teeth zones
    this.monsters = [
      {
        id: 'pink',
        name: '草莓小怪兽',
        zoneLabel: '上排小窗户',
        homeX: 320,
        homeY: 138,
        x: 320,
        y: 138,
        size: 112,
        progress: 0, // 0..1
        cleaned: false,
        escapeT: 0,
        wobblePhase: 0,
        hitFlash: 0,
        toast: '第一只草莓小怪兽滑着泡泡滑梯溜走啦！'
      },
      {
        id: 'yellow',
        name: '柠檬小怪兽',
        zoneLabel: '左侧后排山洞',
        homeX: 196,
        homeY: 250,
        x: 196,
        y: 250,
        size: 108,
        progress: 0,
        cleaned: false,
        escapeT: 0,
        wobblePhase: 1.9,
        hitFlash: 0,
        toast: '第二只柠檬小怪兽坐着泡泡小船溜走啦！'
      },
      {
        id: 'purple',
        name: '葡萄小怪兽',
        zoneLabel: '右侧后排山洞',
        homeX: 446,
        homeY: 250,
        x: 446,
        y: 250,
        size: 110,
        progress: 0,
        cleaned: false,
        escapeT: 0,
        wobblePhase: 3.6,
        hitFlash: 0,
        toast: '最后一只葡萄小怪兽也咕噜咕噜游走啦！'
      }
    ];
  }

  _bindEvents() {
    // Beat 1: Squeeze cloud foam button
    this.dom.foamBtn.addEventListener('click', () => {
      if (this.phase === 'foam') {
        this._applyFoam();
      }
    });

    // Victory buttons
    this.dom.watchVideoBtn.addEventListener('click', () => {
      this.close();
      if (this.onWatchVideo) this.onWatchVideo();
    });

    this.dom.returnBookBtn.addEventListener('click', () => {
      this.close();
      if (this.onReturnBook) this.onReturnBook();
    });

    this.dom.replayBtn.addEventListener('click', () => {
      this.resetGame();
    });

    const getCanvasPos = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * this.W,
        y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * this.H
      };
    };

    this.canvas.addEventListener('pointerdown', (e) => {
      if (!this.isOpen) return;
      e.preventDefault();
      this.canvas.setPointerCapture(e.pointerId);
      const pt = getCanvasPos(e);

      // Tapping directly on the canvas during Beat 1 also squeezes the cloud foam!
      if (this.phase === 'foam') {
        this._applyFoam();
      }

      if (this.phase === 'scrub') {
        this.brush.isDragging = true;
        this.brush.targetX = pt.x;
        this.brush.targetY = pt.y;
        this.brush.x = pt.x;
        this.brush.y = pt.y;
        this._processScrub(pt.x, pt.y, 12);
      }
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.isOpen || this.phase !== 'scrub' || !this.brush.isDragging) return;
      e.preventDefault();
      const pt = getCanvasPos(e);
      const dist = Math.hypot(pt.x - this.brush.targetX, pt.y - this.brush.targetY);
      this.brush.targetX = pt.x;
      this.brush.targetY = pt.y;
      if (dist > 2) {
        this._processScrub(pt.x, pt.y, dist);
      }
    });

    const stopDrag = () => {
      this.brush.isDragging = false;
      this.brush.scrubSpeed = 0;
    };
    this.canvas.addEventListener('pointerup', stopDrag);
    this.canvas.addEventListener('pointercancel', stopDrag);
  }

  open() {
    this.isOpen = true;
    this.resetGame();
    this.dom.modal.classList.remove('is-hidden');
    this._resizeCanvas();
    this._startLoop();
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.dom.modal.classList.add('is-hidden');
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  resetGame() {
    this.phase = 'foam';
    this.bubbles = [];
    this.stars = [];
    this._initEntities();

    this.brush.x = 320;
    this.brush.y = 356;
    this.brush.targetX = 320;
    this.brush.targetY = 356;
    this.brush.hasFoam = false;
    this.brush.isDragging = false;

    this.dom.victoryOverlay.classList.add('is-hidden');
    this.dom.foamBtn.classList.remove('is-hidden');
    this._updateHUD();
  }

  _resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = this.W * dpr;
    this.canvas.height = this.H * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  _applyFoam() {
    this.phase = 'scrub';
    this.brush.hasFoam = true;
    this.dom.foamBtn.classList.add('is-hidden');
    if (this.sound) this.sound.playFoamSquirt();

    // Burst fluffy white foam & stars on toothbrush tip
    for (let i = 0; i < 16; i++) {
      this._spawnBubble(this.brush.x - 52 + (Math.random() - 0.5) * 44, this.brush.y - 10, true);
    }
    for (let i = 0; i < 10; i++) {
      this._spawnStar(this.brush.x - 52, this.brush.y - 12);
    }
    this._updateHUD('✨ 泡泡冲锋车出发！拖动星星牙刷，先把上排小窗户刷亮吧！');
  }

  _processScrub(x, y, dist) {
    this.brush.scrubSpeed = Math.min(40, dist);
    // Bristle head sits slightly left of the handle hold point
    const bx = x - 34;
    const by = y - 6;

    // Spawn lush rainbow bubbles & creamy mint foam along bristle path
    const spawnCount = Math.min(4, 1 + Math.floor(dist / 12));
    for (let i = 0; i < spawnCount; i++) {
      this._spawnBubble(bx + (Math.random() - 0.5) * 38, by + (Math.random() - 0.5) * 26, false);
    }

    if (this.sound && dist > 5) {
      this.sound.playBrushScrub();
    }

    // Clean nearby teeth smoothly
    for (const t of this.teeth) {
      const d = Math.hypot(bx - t.x, by - t.y);
      if (d < 78) {
        const prev = t.clean;
        t.clean = Math.min(1, t.clean + Math.min(0.16, dist * 0.0042));
        if (prev < 0.9 && t.clean >= 0.9) {
          this._spawnStar(t.x, t.y - 10);
        }
      }
    }

    // Scrub nearby Candy Monsters! Tuned so ~3 playful back-and-forth passes clean each monster
    let newlyCleanedToast = null;
    for (const m of this.monsters) {
      if (m.cleaned) continue;
      const d = Math.hypot(bx - m.homeX, by - m.homeY);
      if (d < 92) {
        m.progress = Math.min(1, m.progress + Math.min(0.11, dist * 0.0029));
        m.hitFlash = 0.25;
        if (Math.random() < 0.35) {
          this._spawnBubble(m.x + (Math.random() - 0.5) * 40, m.y + (Math.random() - 0.5) * 30, true);
        }
        if (m.progress >= 1) {
          m.cleaned = true;
          m.escapeT = 0.001;
          newlyCleanedToast = m.toast;
          if (this.sound) this.sound.playMonsterAway();
          for (let k = 0; k < 14; k++) {
            this._spawnBubble(m.homeX + (Math.random() - 0.5) * 56, m.homeY, true);
          }
          for (let k = 0; k < 8; k++) {
            this._spawnStar(m.homeX, m.homeY);
          }
        }
      }
    }

    if (newlyCleanedToast) {
      this._updateHUD(newlyCleanedToast);
    }

    // Check victory (all 3 Candy Monsters brushed away!)
    if (this.monsters.every((m) => m.cleaned) && this.phase === 'scrub') {
      // Polish all remaining teeth to 100% gleaming snowy white!
      for (const t of this.teeth) t.clean = 1;
      setTimeout(() => {
        if (this.isOpen && this.phase === 'scrub') {
          this._enterVictory();
        }
      }, 480);
    }
  }

  _enterVictory() {
    this.phase = 'victory';
    this.hasWonOnce = true;
    this.brush.isDragging = false;
    if (this.sound) this.sound.playVictoryFanfare();

    // Celebratory star & bubble burst
    for (let i = 0; i < 24; i++) {
      this._spawnStar(140 + Math.random() * 360, 120 + Math.random() * 180);
      this._spawnBubble(120 + Math.random() * 400, 140 + Math.random() * 180, true);
    }

    this.dom.victoryOverlay.classList.remove('is-hidden');
    this._updateHUD('🌟 哇！三只糖果小怪兽全部赶跑啦，小宇变身刷牙超人啦！');
    if (this.onVictory) this.onVictory();
  }

  _updateHUD(customPrompt = null) {
    const cleanedCount = this.monsters.filter((m) => m.cleaned).length;
    this.dom.progressText.textContent = `已赶跑 ${cleanedCount} / 3 只小怪兽`;

    this.dom.beatPills.forEach((el) => {
      const b = el.dataset.beat;
      const isActive =
        (b === '1' && this.phase === 'foam') ||
        (b === '2' && this.phase === 'scrub') ||
        (b === '3' && this.phase === 'victory');
      const isDone =
        (b === '1' && this.phase !== 'foam') ||
        (b === '2' && this.phase === 'victory');
      el.classList.toggle('is-active', isActive);
      el.classList.toggle('is-done', isDone);
    });

    if (customPrompt) {
      this.dom.promptText.textContent = customPrompt;
    } else if (this.phase === 'foam') {
      this.dom.promptText.textContent = '第一步：点一点黄色星星牙刷，挤上香喷喷的白云泡泡！';
    } else if (this.phase === 'scrub') {
      const nextMonster = this.monsters.find((m) => !m.cleaned);
      if (nextMonster && nextMonster.id === 'pink') {
        this.dom.promptText.textContent = '刷刷刷，上排小窗户擦一擦！赶跑草莓小怪兽！';
      } else {
        this.dom.promptText.textContent = '转圈圈，后排小山洞扫一扫！赶跑剩下的糖果小怪兽！';
      }
    } else {
      this.dom.promptText.textContent = '太棒啦！每颗小牙齿都亮晶晶，小宇变身刷牙超人啦！';
    }
  }

  _spawnBubble(x, y, isFoamPuff = false) {
    const hues = [195, 210, 330, 48, 175];
    this.bubbles.push({
      x,
      y,
      r: isFoamPuff ? 10 + Math.random() * 14 : 6 + Math.random() * 13,
      vx: (Math.random() - 0.5) * 44,
      vy: -(22 + Math.random() * 48),
      age: 0,
      maxAge: 0.75 + Math.random() * 0.7,
      hue: hues[Math.floor(Math.random() * hues.length)],
      isFoam: isFoamPuff
    });
  }

  _spawnStar(x, y) {
    this.stars.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 90,
      vy: -(35 + Math.random() * 85),
      r: 7 + Math.random() * 7,
      age: 0,
      maxAge: 0.7 + Math.random() * 0.55,
      rot: Math.random() * Math.PI
    });
  }

  _startLoop() {
    if (this.rafId !== null) return;
    this.lastTime = performance.now();
    const tick = (now) => {
      if (!this.isOpen) return;
      this.rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;
      this._update(dt);
      this._render();
    };
    this.rafId = requestAnimationFrame(tick);
  }

  _update(dt) {
    this.elapsed += dt;

    // Smooth toothbrush glide & scrub wiggle
    this.brush.x += (this.brush.targetX - this.brush.x) * Math.min(1, dt * 22);
    this.brush.y += (this.brush.targetY - this.brush.y) * Math.min(1, dt * 22);
    if (this.brush.isDragging) {
      this.brush.angle = -0.18 + Math.sin(this.elapsed * 26) * 0.14;
    } else {
      this.brush.angle = -0.22 + Math.sin(this.elapsed * 2.6) * 0.05;
    }

    // Update Candy Monsters (giggle bounce or bubble-slide escape!)
    for (const m of this.monsters) {
      if (m.hitFlash > 0) m.hitFlash = Math.max(0, m.hitFlash - dt);
      if (m.cleaned) {
        m.escapeT = Math.min(1, m.escapeT + dt * 1.45);
        const dir = m.id === 'yellow' ? -1 : 1;
        m.x = m.homeX + dir * m.escapeT * 290;
        m.y = m.homeY - Math.sin(m.escapeT * Math.PI) * 70 + m.escapeT * 50;
      } else {
        m.x = m.homeX + Math.sin(this.elapsed * 3.1 + m.wobblePhase) * 6;
        m.y = m.homeY + Math.cos(this.elapsed * 4.2 + m.wobblePhase) * 4.5;
      }
    }

    // Update soap bubbles
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      b.age += dt;
      if (b.age >= b.maxAge) {
        this.bubbles.splice(i, 1);
      } else {
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.vx *= 0.97;
      }
    }

    // Update golden stars
    for (let i = this.stars.length - 1; i >= 0; i--) {
      const s = this.stars[i];
      s.age += dt;
      if (s.age >= s.maxAge) {
        this.stars.splice(i, 1);
      } else {
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vy += 90 * dt;
        s.rot += dt * 3.5;
      }
    }
  }

  _drawFourPointStar(ctx, x, y, r, color, alpha = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const rad = i % 2 === 0 ? r : r * 0.34;
      const a = (i * Math.PI) / 4;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  _drawToothbrush(ctx, x, y, angle, hasFoam) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    // Subtle warm drop shadow
    ctx.shadowColor = 'rgba(104, 68, 28, 0.28)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 6;

    // Yellow star toothbrush handle (matching real Gemini Xiaoyu's yellow star toothbrush!)
    const handleG = ctx.createLinearGradient(-46, -12, 118, 12);
    handleG.addColorStop(0, '#ffe378');
    handleG.addColorStop(0.55, '#f6c344');
    handleG.addColorStop(1, '#e8a52c');
    ctx.fillStyle = handleG;
    ctx.strokeStyle = '#9e6820';
    ctx.lineWidth = 3.2;

    ctx.beginPath();
    ctx.roundRect(-58, -10, 174, 20, 10);
    ctx.fill();
    ctx.stroke();

    // Cute 5-point golden star cap at end of handle!
    ctx.fillStyle = '#ffe784';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const rad = i % 2 === 0 ? 22 : 10;
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const px = 116 + Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Soft white toothbrush bristles
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fffdf9';
    ctx.strokeStyle = '#9aa8b8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-54, -29, 44, 20, [8, 8, 2, 2]);
    ctx.fill();
    ctx.stroke();

    // Bristle lines
    ctx.strokeStyle = 'rgba(130, 152, 174, 0.55)';
    ctx.lineWidth = 1.6;
    for (let bx = -46; bx <= -18; bx += 7) {
      ctx.beginPath();
      ctx.moveTo(bx, -28);
      ctx.lineTo(bx, -11);
      ctx.stroke();
    }

    // Fluffy mint-white cloud toothpaste foam on bristles once Beat 1 is triggered!
    if (hasFoam) {
      const puffG = ctx.createRadialGradient(-34, -36, 4, -34, -34, 28);
      puffG.addColorStop(0, '#ffffff');
      puffG.addColorStop(0.65, '#e8fbff');
      puffG.addColorStop(1, '#c3effa');
      ctx.fillStyle = puffG;
      ctx.strokeStyle = '#89cce0';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(-46, -32, 12, 0, Math.PI * 2);
      ctx.arc(-32, -39, 16, 0, Math.PI * 2);
      ctx.arc(-18, -32, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Twinkle star on the foam cloud
      this._drawFourPointStar(ctx, -32, -42, 8, '#ffe066', 0.95);
    }

    ctx.restore();
  }

  _render() {
    const ctx = this.ctx;
    const W = this.W;
    const H = this.H;
    ctx.clearRect(0, 0, W, H);

    // 1. Warm watercolor storybook bathroom backdrop
    const bgG = ctx.createLinearGradient(0, 0, 0, H);
    bgG.addColorStop(0, '#eef7fd');
    bgG.addColorStop(0.55, '#fffaf0');
    bgG.addColorStop(1, '#f8ebd2');
    ctx.fillStyle = bgG;
    ctx.fillRect(0, 0, W, H);

    // Soft bathroom tile lines in background
    ctx.strokeStyle = 'rgba(176, 206, 228, 0.25)';
    ctx.lineWidth = 1.5;
    for (let gx = 48; gx < W; gx += 64) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, H);
      ctx.stroke();
    }
    for (let gy = 48; gy < H; gy += 64) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(W, gy);
      ctx.stroke();
    }

    // 2. Big friendly cartoon smiling mouth ("小宇的牙齿城堡")
    ctx.save();
    // Soft peach cheeks outside mouth
    ctx.fillStyle = 'rgba(248, 174, 156, 0.34)';
    ctx.beginPath();
    ctx.ellipse(68, 204, 42, 28, 0, 0, Math.PI * 2);
    ctx.ellipse(W - 68, 204, 42, 28, 0, 0, Math.PI * 2);
    ctx.fill();

    // Rosy outer lips rim
    const mouthPath = () => {
      ctx.beginPath();
      ctx.roundRect(74, 70, W - 148, 266, 118);
    };
    ctx.fillStyle = '#f39d99';
    ctx.strokeStyle = '#c46c6a';
    ctx.lineWidth = 5;
    mouthPath();
    ctx.fill();
    ctx.stroke();

    // Inner rosy mouth cavity
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(92, 86, W - 184, 234, 102);
    ctx.clip();

    const cavG = ctx.createRadialGradient(W / 2, 204, 30, W / 2, 204, 260);
    cavG.addColorStop(0, '#c8666a');
    cavG.addColorStop(1, '#9d4349');
    ctx.fillStyle = cavG;
    ctx.fillRect(88, 84, W - 176, 240);

    // Cute soft pink tongue peek in center
    ctx.fillStyle = '#e5888e';
    ctx.beginPath();
    ctx.ellipse(W / 2, 224, 138, 62, 0, 0, Math.PI * 2);
    ctx.fill();

    // Soft gums strips top & bottom
    ctx.fillStyle = '#f5a9a7';
    ctx.fillRect(88, 78, W - 176, 56);
    ctx.fillRect(88, 274, W - 176, 56);

    // 3. Draw 12 cute rounded teeth ("上排小窗户" + "后排小山洞")
    for (const t of this.teeth) {
      const c = t.clean;
      // Interpolate from dull candy-stained warm cream (#f4e5b5) -> gleaming snowy white (#ffffff)
      const r = Math.round(244 + (255 - 244) * c);
      const g = Math.round(229 + (255 - 229) * c);
      const b = Math.round(181 + (255 - 181) * c);

      ctx.save();
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.strokeStyle = c > 0.8 ? '#8bb8db' : '#c9b385';
      ctx.lineWidth = 3.2;

      const rx = t.x - t.w / 2;
      const ry = t.y - t.h / 2;
      const radii = t.row === 'upper' ? [12, 12, 22, 22] : [22, 22, 12, 12];
      ctx.beginPath();
      ctx.roundRect(rx, ry, t.w, t.h, radii);
      ctx.fill();
      ctx.stroke();

      // Sticky pastel candy smudge fades away as tooth gets cleaned!
      if (c < 0.92) {
        ctx.fillStyle = `rgba(235, 198, 108, ${(1 - c) * 0.45})`;
        ctx.beginPath();
        ctx.ellipse(t.x + 6, t.y + 4, 15, 10, 0.3, 0, Math.PI * 2);
        ctx.fill();
      }

      // Glossy snowy shine highlight
      ctx.fillStyle = `rgba(255, 255, 255, ${0.48 + c * 0.45})`;
      ctx.beginPath();
      ctx.ellipse(t.x - 10, t.y - 10, 7, 14, -0.2, 0, Math.PI * 2);
      ctx.fill();

      // Twinkling golden sparkle on cleaned teeth!
      if (c > 0.78) {
        const pulse = 0.65 + Math.sin(this.elapsed * 4.5 + t.sparklePhase) * 0.35;
        this._drawFourPointStar(ctx, t.x + 14, t.y - 12, 8 * pulse, '#ffd24c', c);
      }
      ctx.restore();
    }

    ctx.restore(); // End inner mouth clip

    // Subtle zone labels above & below mouth
    ctx.font = 'bold 14px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#8b6240';
    ctx.textAlign = 'center';
    ctx.fillText('✦ 上排小窗户 ✦', W / 2, 50);
    ctx.fillText('✦ 后排小山洞 ✦', W / 2, 356);
    ctx.restore();

    // 4. Draw our 3 REAL Gemini Cutout Candy Monsters + clean progress rings!
    for (const m of this.monsters) {
      if (m.cleaned && m.escapeT >= 1) continue;
      const sprite = this.sprites[m.id];

      ctx.save();
      ctx.translate(m.x, m.y);
      const scale = m.cleaned ? Math.max(0.2, 1 - m.escapeT * 0.65) : 1 + m.hitFlash * 0.28;
      const tilt = m.cleaned
        ? m.escapeT * 0.8
        : Math.sin(this.elapsed * 5 + m.wobblePhase) * 0.1 + (m.hitFlash > 0 ? Math.sin(this.elapsed * 40) * 0.14 : 0);
      ctx.scale(scale, scale);
      ctx.rotate(tilt);
      ctx.globalAlpha = m.cleaned ? Math.max(0, 1 - m.escapeT) : 1;

      if (sprite && sprite.complete && sprite.naturalWidth > 0) {
        const aspect = sprite.naturalWidth / sprite.naturalHeight;
        const dh = m.size;
        const dw = dh * aspect;
        ctx.shadowColor = 'rgba(92, 56, 26, 0.25)';
        ctx.shadowBlur = 10;
        ctx.shadowOffsetY = 5;
        ctx.drawImage(sprite, -dw / 2, -dh / 2, dw, dh);
      }
      ctx.restore();

      // Cute bubble progress ring under uncleaned monster so kids see instant feedback!
      if (!m.cleaned) {
        ctx.save();
        const ry = m.y + m.size * 0.44;
        ctx.fillStyle = 'rgba(255, 252, 244, 0.92)';
        ctx.strokeStyle = '#e2cca3';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(m.x - 38, ry - 8, 76, 16, 8);
        ctx.fill();
        ctx.stroke();

        // Mint-sky bubble fill bar
        if (m.progress > 0.01) {
          const fillW = Math.max(8, 70 * m.progress);
          const barG = ctx.createLinearGradient(m.x - 35, 0, m.x + 35, 0);
          barG.addColorStop(0, '#72d0f5');
          barG.addColorStop(1, '#f7c548');
          ctx.fillStyle = barG;
          ctx.beginPath();
          ctx.roundRect(m.x - 35, ry - 5, fillW, 10, 5);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    // Gentle pulsing scrub guide ring on the first active monster if user hasn't started dragging yet
    if (this.phase === 'scrub' && !this.brush.isDragging) {
      const target = this.monsters.find((m) => !m.cleaned);
      if (target) {
        const p = (this.elapsed * 1.4) % 1;
        ctx.save();
        ctx.strokeStyle = `rgba(255, 214, 96, ${(1 - p) * 0.85})`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(target.homeX, target.homeY, 36 + p * 34, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 5. Lush translucent rainbow soap bubbles & creamy mint foam!
    for (const b of this.bubbles) {
      const t = b.age / b.maxAge;
      const alpha = (1 - t) * (b.isFoam ? 0.92 : 0.84);
      ctx.save();
      ctx.globalAlpha = alpha;
      const grad = ctx.createRadialGradient(b.x - b.r * 0.3, b.y - b.r * 0.3, b.r * 0.1, b.x, b.y, b.r);
      if (b.isFoam) {
        grad.addColorStop(0, 'rgba(255,255,255,0.98)');
        grad.addColorStop(0.7, 'rgba(232,250,255,0.86)');
        grad.addColorStop(1, 'rgba(186,234,252,0.45)');
      } else {
        grad.addColorStop(0, 'rgba(255,255,255,0.5)');
        grad.addColorStop(0.65, `hsla(${b.hue}, 85%, 78%, 0.35)`);
        grad.addColorStop(0.92, `hsla(${(b.hue + 45) % 360}, 90%, 74%, 0.72)`);
        grad.addColorStop(1, 'rgba(255,255,255,0)');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();

      // Glossy highlight dot
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.arc(b.x - b.r * 0.32, b.y - b.r * 0.32, b.r * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 6. Celebratory twinkling golden stars
    for (const s of this.stars) {
      const alpha = Math.max(0, 1 - s.age / s.maxAge);
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.rot);
      this._drawFourPointStar(ctx, 0, 0, s.r, '#ffcf48', alpha);
      ctx.restore();
    }

    // 7. Yellow Star Toothbrush (resting happily at bottom in Beat 1, following drag in Beat 2!)
    if (this.phase !== 'victory') {
      this._drawToothbrush(ctx, this.brush.x, this.brush.y, this.brush.angle, this.brush.hasFoam);
    }
  }

  /**
   * QA 钩子：推进到 Beat 2 中途刷牙精彩瞬间（泡沫丰富、第一只草莓怪兽已滑走、牙刷正在刷黄/紫小怪兽）
   */
  simulateMidPlayForQA() {
    if (!this.isOpen) this.open();
    this._applyFoam();
    // Clean first monster (pink) & upper middle teeth
    this.monsters[0].progress = 1;
    this.monsters[0].cleaned = true;
    this.monsters[0].escapeT = 0.42;
    this.teeth[2].clean = 1;
    this.teeth[3].clean = 1;
    this.teeth[1].clean = 0.9;
    this.teeth[6].clean = 0.85;
    this.teeth[7].clean = 0.9;

    // Yellow monster halfway brushed!
    this.monsters[1].progress = 0.62;
    this.monsters[1].hitFlash = 0.2;

    // Position glowing foamy star toothbrush right over yellow monster with lush bubbles!
    this.brush.x = 248;
    this.brush.y = 244;
    this.brush.targetX = 248;
    this.brush.targetY = 244;
    this.brush.isDragging = true;

    for (let i = 0; i < 24; i++) {
      this._spawnBubble(175 + Math.random() * 190, 140 + Math.random() * 150, i % 3 === 0);
    }
    for (let i = 0; i < 10; i++) {
      this._spawnStar(180 + Math.random() * 260, 110 + Math.random() * 140);
    }
    this._updateHUD('刷刷刷！草莓小怪兽滑着滑梯溜走啦，再把后排小山洞刷亮晶晶！');
    this._render();
  }

  /**
   * QA 钩子：一键通关刷牙小游戏，触发胜利高光并解锁超人披风
   */
  completeForQA() {
    if (!this.isOpen) this.open();
    this.brush.hasFoam = true;
    this.dom.foamBtn.classList.add('is-hidden');
    for (const m of this.monsters) {
      m.progress = 1;
      m.cleaned = true;
      m.escapeT = 1;
    }
    for (const t of this.teeth) t.clean = 1;
    this._enterVictory();
    this._render();
  }
}
