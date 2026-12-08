import * as THREE from 'three';
import { STORY_META } from '../data/storyData.js';

/**
 * 创建圆角矩形 2D Shape（用于挤出带纸艺厚度的棉纸卡片）
 */
function createRoundedRectShape(width, height, radius) {
  const x = -width / 2;
  const y = -height / 2;
  const r = Math.min(radius, width / 2, height / 2);
  const shape = new THREE.Shape();
  shape.moveTo(x + r, y);
  shape.lineTo(x + width - r, y);
  shape.quadraticCurveTo(x + width, y, x + width, y + r);
  shape.lineTo(x + width, y + height - r);
  shape.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  shape.lineTo(x + r, y + height);
  shape.quadraticCurveTo(x, y + height, x, y + height - r);
  shape.lineTo(x, y + r);
  shape.quadraticCurveTo(x, y, x + r, y);
  return shape;
}

/**
 * 为 ExtrudeGeometry 重新映射正面 UV（使插画完整贴合圆角棉纸正面）
 */
function normalizeFrontUVs(geometry, width, height, uvBounds = { u0: 0, u1: 1, v0: 0, v1: 1 }) {
  const pos = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  const { u0, u1, v0, v1 } = uvBounds;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const nx = (px + width / 2) / width;
    const ny = (py + height / 2) / height;
    const u = u0 + nx * (u1 - u0);
    const v = v0 + ny * (v1 - v0);
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
}

/**
 * 柔和径向光晕精灵纹理
 */
function createSoftGlowTexture(innerHex, midHex, outerAlpha = 0) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(128, 128, 8, 128, 128, 126);
  grad.addColorStop(0, innerHex);
  grad.addColorStop(0.45, midHex);
  grad.addColorStop(1, `rgba(255, 232, 175, ${outerAlpha})`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 金色星尘粒子纹理（柔和四芒星 + 柔光圆晕）
 */
function createStardustTexture() {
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

  // Subtle 4-point storybook star core
  ctx.fillStyle = 'rgba(255, 253, 240, 0.95)';
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? 22 : 6;
    const a = (i * Math.PI) / 4;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 手绘水彩风 2.5D 晚安小闹钟纸艺徽章纹理（8:30 睡前时间）
 */
function createAlarmClockTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  // Little feet
  ctx.fillStyle = '#B87D4B';
  ctx.strokeStyle = '#5D4029';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.ellipse(78, 212, 16, 12, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(178, 212, 16, 12, 0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Top bells
  ctx.fillStyle = '#F2C166';
  ctx.beginPath();
  ctx.arc(68, 66, 26, Math.PI * 0.85, Math.PI * 2.15);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(188, 66, 26, Math.PI * 0.85, Math.PI * 2.15);
  ctx.fill();
  ctx.stroke();

  // Warm wood body
  const woodGrad = ctx.createRadialGradient(112, 106, 12, 128, 134, 96);
  woodGrad.addColorStop(0, '#E3AF77');
  woodGrad.addColorStop(1, '#BE824C');
  ctx.fillStyle = woodGrad;
  ctx.beginPath();
  ctx.arc(128, 136, 86, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Cream dial
  ctx.fillStyle = '#FFF9EA';
  ctx.beginPath();
  ctx.arc(128, 136, 66, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#8B6240';
  ctx.stroke();

  // Hour ticks
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    const r1 = i % 3 === 0 ? 48 : 53;
    const r2 = 59;
    ctx.beginPath();
    ctx.lineWidth = i % 3 === 0 ? 5 : 3;
    ctx.strokeStyle = '#6E4C30';
    ctx.moveTo(128 + Math.cos(a) * r1, 136 + Math.sin(a) * r1);
    ctx.lineTo(128 + Math.cos(a) * r2, 136 + Math.sin(a) * r2);
    ctx.stroke();
  }

  // Hands at 8:30
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#4A311E';
  // Hour hand (8:30 -> 255 deg from 12)
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(128, 136);
  const hAngle = ((8.5 / 12) * Math.PI * 2) - Math.PI / 2;
  ctx.lineTo(128 + Math.cos(hAngle) * 34, 136 + Math.sin(hAngle) * 34);
  ctx.stroke();

  // Minute hand (6 o'clock)
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(128, 136);
  ctx.lineTo(128, 182);
  ctx.stroke();

  // Center golden star pin
  ctx.fillStyle = '#F2B84B';
  ctx.beginPath();
  ctx.arc(128, 136, 7, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 手绘纸艺云朵卡片纹理
 */
function createPaperCloudTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 140;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 140);

  ctx.fillStyle = '#FFF9EE';
  ctx.strokeStyle = '#DECBB0';
  ctx.lineWidth = 5;

  ctx.beginPath();
  ctx.arc(82, 82, 32, Math.PI * 0.5, Math.PI * 1.5);
  ctx.arc(118, 58, 36, Math.PI * 1.0, Math.PI * 1.9);
  ctx.arc(162, 66, 32, Math.PI * 1.15, Math.PI * 2.0);
  ctx.arc(182, 86, 26, Math.PI * 1.5, Math.PI * 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Tiny gold star accent
  ctx.fillStyle = '#F2C15A';
  ctx.beginPath();
  ctx.arc(214, 42, 6, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Three.js 2.5D 纸艺立体书卧室舞台
 */
export class PopUpRoomScene {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.callbacks = callbacks;

    this.isPaused = false;
    this.isMoonlightMode = false;
    this.isTransitioningToBook = false;
    this.rafId = null;
    this.lastTime = 0;
    this.elapsed = 0;

    // Clamped parallax state (strictly bounded so no edges break)
    this.targetRotY = 0;
    this.targetRotX = 0;
    this.currentRotY = 0;
    this.currentRotX = 0;
    this.isPointerDragging = false;
    this.pointerDownPos = { x: 0, y: 0 };
    this.pointerMovedDist = 0;

    // Camera transition state
    this.baseCameraPos = new THREE.Vector3(0, 0.12, 8.2);
    this.baseLookAt = new THREE.Vector3(0, 0.02, 0);
    this.cameraFocusAmount = 0; // 0 = room overview, 1 = zoomed into glowing storybook
    this.cameraFocusTarget = 0;

    // Clock elastic wobble animation timer
    this.clockWobble = 0;

    // Theme blend (0 = warm bedtime nightlight, 1 = starry moonlit dream)
    this.themeBlend = 0;
    this.themeTarget = 0;

    // Interactive hotspot registry
    this.clickableMeshes = [];
    this.hotspotAnchors = {};
    this.cloudLeftBaseX = -1.38;
    this.cloudRightBaseX = 1.44;
    this.bookBaseY = -1.36;
    this.shelfBaseY = -1.58;

    this._initRenderer();
    this._initSceneAndLights();
    this._buildPopUpDiorama();
    this._buildStardust();
    this._bindEvents();
    this.resize();
    this.start();
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance'
    });
    // Performance baseline: DPR capped at 2
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }

  _initSceneAndLights() {
    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(36, 1, 0.1, 40);
    this.camera.position.copy(this.baseCameraPos);

    // Warm storybook hemisphere lighting
    this.hemiLight = new THREE.HemisphereLight(0xfff6e5, 0xd8be9d, 1.32);
    this.scene.add(this.hemiLight);

    // Main warm bedside key light with soft shadows
    this.keyLight = new THREE.DirectionalLight(0xffe6bd, 1.28);
    this.keyLight.position.set(-2.4, 3.8, 5.2);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.width = 1024;
    this.keyLight.shadow.mapSize.height = 1024;
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 16;
    this.keyLight.shadow.camera.left = -4.5;
    this.keyLight.shadow.camera.right = 4.5;
    this.keyLight.shadow.camera.top = 5.5;
    this.keyLight.shadow.camera.bottom = -5.5;
    this.keyLight.shadow.bias = -0.0008;
    this.keyLight.shadow.radius = 4;
    this.scene.add(this.keyLight);

    // Bear nightlight warm amber point light positioned right over the bedside bear lamp
    this.bearLampLight = new THREE.PointLight(0xffb84d, 2.2, 6.2, 1.6);
    this.bearLampLight.position.set(-1.32, -0.34, 0.55);
    this.scene.add(this.bearLampLight);

    // Subtle cool moonlight rim from top-right window
    this.moonRimLight = new THREE.PointLight(0x9ec4f5, 0.75, 7.5, 1.5);
    this.moonRimLight.position.set(1.5, 2.2, 0.85);
    this.scene.add(this.moonRimLight);

    // Glow over the foreground open storybook
    this.bookGlowLight = new THREE.PointLight(0xffd27a, 1.55, 4.2, 1.8);
    this.bookGlowLight.position.set(1.28, -1.25, 1.05);
    this.scene.add(this.bookGlowLight);

    this.stageGroup = new THREE.Group();
    this.scene.add(this.stageGroup);
  }

  _buildPopUpDiorama() {
    const loader = new THREE.TextureLoader();

    const loadSRGB = (url) => {
      const tex = loader.load(url);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
      return tex;
    };

    const roomTex = loadSRGB(STORY_META.roomImageUrl);
    const deskBookTex = loadSRGB(STORY_META.deskBookImageUrl);
    const page1Tex = loadSRGB('./assets/pages/page_01.jpg');

    // Warm cotton-paper edge material shared across 2.5D die-cut paperboard layers
    const cottonEdgeMat = new THREE.MeshStandardMaterial({
      color: 0xf4e7cf,
      roughness: 0.92,
      metalness: 0.0
    });
    const warmWoodEdgeMat = new THREE.MeshStandardMaterial({
      color: 0xd6b489,
      roughness: 0.82,
      metalness: 0.02
    });
    const goldEdgeMat = new THREE.MeshStandardMaterial({
      color: 0xeac273,
      roughness: 0.55,
      metalness: 0.14
    });

    // 1. Open Pop-Up Book Base Plinth (giving unmistakable tabletop picture-book staging)
    const baseShape = createRoundedRectShape(4.45, 2.35, 0.28);
    const baseGeo = new THREE.ExtrudeGeometry(baseShape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.03,
      bevelSegments: 3
    });
    baseGeo.center();
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0xeddcc0,
      roughness: 0.9,
      metalness: 0.0
    });
    const bookPlinth = new THREE.Mesh(baseGeo, [baseMat, warmWoodEdgeMat]);
    bookPlinth.rotation.x = -Math.PI / 2 + 0.12;
    bookPlinth.position.set(0, -2.54, 0.25);
    bookPlinth.receiveShadow = true;
    this.stageGroup.add(bookPlinth);

    // Subtle open-book spine crease line on the plinth
    const spineGeo = new THREE.BoxGeometry(0.06, 0.02, 2.15);
    const spineMat = new THREE.MeshStandardMaterial({ color: 0xcab08c, roughness: 0.9 });
    const spineMesh = new THREE.Mesh(spineGeo, spineMat);
    spineMesh.position.set(0, -2.45, 0.25);
    spineMesh.rotation.x = 0.12;
    this.stageGroup.add(spineMesh);

    // 2. Outer Cotton-Paper Mat Backing Board (deepest shadow layer, z = -0.26)
    const matW = 3.24;
    const matH = 5.38;
    const matShape = createRoundedRectShape(matW, matH, 0.28);
    const matGeo = new THREE.ExtrudeGeometry(matShape, {
      depth: 0.12,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.025,
      bevelSegments: 3
    });
    matGeo.center();
    const matFace = new THREE.MeshStandardMaterial({
      color: 0xfbf4e6,
      roughness: 0.95,
      metalness: 0.0
    });
    const backingMat = new THREE.Mesh(matGeo, [matFace, cottonEdgeMat]);
    backingMat.position.set(0, 0.14, -0.24);
    backingMat.receiveShadow = true;
    backingMat.castShadow = true;
    this.stageGroup.add(backingMat);

    // 3. Main Hero Bedroom Watercolor Pop-Up Card (room_bed_refusal.jpg, 768x1376)
    const roomW = 2.96;
    const roomH = 5.10;
    const roomShape = createRoundedRectShape(roomW, roomH, 0.22);
    const roomGeo = new THREE.ExtrudeGeometry(roomShape, {
      depth: 0.08,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 3
    });
    roomGeo.center();
    normalizeFrontUVs(roomGeo, roomW, roomH, { u0: 0, u1: 1, v0: 0.02, v1: 0.98 });

    const roomFrontMat = new THREE.MeshStandardMaterial({
      map: roomTex,
      roughness: 0.88,
      metalness: 0.0
    });
    this.roomCard = new THREE.Mesh(roomGeo, [roomFrontMat, cottonEdgeMat]);
    this.roomCard.position.set(0, 0.14, -0.06);
    this.roomCard.receiveShadow = true;
    this.roomCard.castShadow = true;
    this.stageGroup.add(this.roomCard);

    // 4. Moon Window Soft Halo (top right of room illustration)
    const moonGlowTex = createSoftGlowTexture(
      'rgba(255, 245, 200, 0.78)',
      'rgba(176, 208, 255, 0.34)',
      0
    );
    this.moonHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: moonGlowTex,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    this.moonHalo.position.set(1.16, 2.26, 0.16);
    this.moonHalo.scale.set(1.45, 1.45, 1);
    this.stageGroup.add(this.moonHalo);

    // 5. Floating Die-Cut Paper Clouds (upper framing depth)
    const cloudTex = createPaperCloudTexture();
    const cloudMat = new THREE.MeshStandardMaterial({
      map: cloudTex,
      transparent: true,
      alphaTest: 0.08,
      roughness: 0.92
    });
    this.cloudLeft = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.63), cloudMat);
    this.cloudLeft.position.set(-1.38, 2.22, 0.34);
    this.cloudLeft.rotation.z = 0.05;
    this.stageGroup.add(this.cloudLeft);

    this.cloudRight = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.50), cloudMat);
    this.cloudRight.position.set(1.44, 1.24, 0.28);
    this.cloudRight.rotation.z = -0.04;
    this.stageGroup.add(this.cloudRight);

    // =========================================================================
    // HOTSPOT 1: 发光定制绘本立体卡片 (Main entry -> <video> cinema)
    // Positioned as a foreground 2.5D pop-up desk card on the lower right
    // =========================================================================
    this.bookGroup = new THREE.Group();
    this.bookGroup.position.set(1.14, -1.36, 0.54);
    this.bookGroup.rotation.set(-0.08, -0.22, -0.02);

    const bookW = 1.56;
    const bookH = 1.54;
    const bookShape = createRoundedRectShape(bookW, bookH, 0.16);
    const bookGeo = new THREE.ExtrudeGeometry(bookShape, {
      depth: 0.11,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 3
    });
    bookGeo.center();
    // Crop UV cleanly onto the lower-middle glowing open book + golden stardust bubbles of desk_storybook.jpg
    normalizeFrontUVs(bookGeo, bookW, bookH, { u0: 0.02, u1: 0.98, v0: 0.12, v1: 0.74 });

    const bookFrontMat = new THREE.MeshStandardMaterial({
      map: deskBookTex,
      roughness: 0.72,
      metalness: 0.02,
      emissive: new THREE.Color(0xffe19c),
      emissiveIntensity: 0.09
    });
    this.bookMesh = new THREE.Mesh(bookGeo, [bookFrontMat, goldEdgeMat]);
    this.bookMesh.castShadow = true;
    this.bookMesh.receiveShadow = true;
    this.bookMesh.userData.hotspotId = 'storybook';
    this.bookGroup.add(this.bookMesh);
    this.clickableMeshes.push(this.bookMesh);

    // Warm golden aura behind the glowing storybook card
    const bookAuraTex = createSoftGlowTexture(
      'rgba(255, 224, 130, 0.92)',
      'rgba(255, 190, 92, 0.36)',
      0
    );
    this.bookAura = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: bookAuraTex,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    this.bookAura.position.set(0, 0.08, -0.09);
    this.bookAura.scale.set(2.35, 2.25, 1);
    this.bookGroup.add(this.bookAura);

    this.stageGroup.add(this.bookGroup);

    // =========================================================================
    // HOTSPOT 2: 小熊暖夜灯 (Aligned right over the bedside bear lamp)
    // =========================================================================
    this.lampGroup = new THREE.Group();
    // In room_bed_refusal.jpg, the bear lamp sits around left-mid nightstand
    this.lampGroup.position.set(-1.14, -0.34, 0.24);

    const lampGlowTex = createSoftGlowTexture(
      'rgba(255, 232, 145, 0.95)',
      'rgba(255, 196, 94, 0.42)',
      0
    );
    this.lampHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: lampGlowTex,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    this.lampHalo.scale.set(1.22, 1.22, 1);
    this.lampGroup.add(this.lampHalo);

    // Invisible tactile hit-target sphere/disc right over the bear nightlight
    const lampHitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
    const lampHitMesh = new THREE.Mesh(new THREE.CircleGeometry(0.42, 24), lampHitMat);
    lampHitMesh.userData.hotspotId = 'nightlight';
    this.lampGroup.add(lampHitMesh);
    this.clickableMeshes.push(lampHitMesh);

    this.stageGroup.add(this.lampGroup);

    // =========================================================================
    // HOTSPOT 3: 晚安小闹钟 (2.5D layered wooden clock pop-up medallion)
    // =========================================================================
    this.clockGroup = new THREE.Group();
    this.clockGroup.position.set(-0.62, -0.30, 0.36);

    const clockTex = createAlarmClockTexture();
    const clockMat = new THREE.MeshStandardMaterial({
      map: clockTex,
      transparent: true,
      alphaTest: 0.12,
      roughness: 0.78
    });
    // Back paperboard silhouette for 2.5D thickness
    const clockBackMat = new THREE.MeshStandardMaterial({
      color: 0xf4e6cc,
      roughness: 0.92
    });
    const clockBacking = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.045, 28), clockBackMat);
    clockBacking.rotation.x = Math.PI / 2;
    clockBacking.position.set(0, -0.02, -0.03);
    clockBacking.castShadow = true;
    this.clockGroup.add(clockBacking);

    this.clockFaceMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.68), clockMat);
    this.clockFaceMesh.userData.hotspotId = 'clock';
    this.clockGroup.add(this.clockFaceMesh);
    this.clickableMeshes.push(this.clockFaceMesh);

    this.stageGroup.add(this.clockGroup);

    // =========================================================================
    // HOTSPOT 4: 8 页翻页书架立体卡片 (Layered mini hardcover picture book)
    // Positioned foreground lower-left for balanced composition
    // =========================================================================
    this.shelfBookGroup = new THREE.Group();
    this.shelfBookGroup.position.set(-1.26, -1.58, 0.48);
    this.shelfBookGroup.rotation.set(-0.05, 0.24, 0.04);

    const miniW = 1.08;
    const miniH = 1.40;
    const miniShape = createRoundedRectShape(miniW, miniH, 0.11);
    const miniGeo = new THREE.ExtrudeGeometry(miniShape, {
      depth: 0.08,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 2
    });
    miniGeo.center();
    normalizeFrontUVs(miniGeo, miniW, miniH, { u0: 0.04, u1: 0.96, v0: 0.02, v1: 0.76 });

    // Stacked cream paper pages behind cover
    const stackPageMat = new THREE.MeshStandardMaterial({ color: 0xfdf6e8, roughness: 0.92 });
    const backPage1 = new THREE.Mesh(miniGeo, stackPageMat);
    backPage1.position.set(-0.05, -0.03, -0.06);
    backPage1.rotation.z = 0.04;
    this.shelfBookGroup.add(backPage1);

    const miniCoverMat = new THREE.MeshStandardMaterial({
      map: page1Tex,
      roughness: 0.82,
      metalness: 0.0
    });
    this.shelfBookMesh = new THREE.Mesh(miniGeo, [miniCoverMat, cottonEdgeMat]);
    this.shelfBookMesh.castShadow = true;
    this.shelfBookMesh.receiveShadow = true;
    this.shelfBookMesh.userData.hotspotId = 'bookshelf';
    this.shelfBookGroup.add(this.shelfBookMesh);
    this.clickableMeshes.push(this.shelfBookMesh);

    this.stageGroup.add(this.shelfBookGroup);

    // Register 3D anchor points for projected HTML pulse rings & labels
    // Staggered cleanly so bear nightlight & alarm clock pills never overlap,
    // and foreground book cards stay visually unobstructed
    this.hotspotAnchors = {
      storybook: { object: this.bookGroup, offset: new THREE.Vector3(0, -0.44, 0.14) },
      nightlight: { object: this.lampGroup, offset: new THREE.Vector3(-0.34, 0.56, 0.12) },
      clock: { object: this.clockGroup, offset: new THREE.Vector3(0.32, 0.18, 0.12) },
      bookshelf: { object: this.shelfBookGroup, offset: new THREE.Vector3(0, -0.42, 0.12) }
    };
  }

  _buildStardust() {
    const count = window.innerWidth < 600 ? 72 : 115;
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 6.4;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 6.6;
      positions[i * 3 + 2] = -0.3 + Math.random() * 1.9;
      seeds[i] = Math.random() * Math.PI * 2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.stardustBasePositions = positions.slice();
    this.stardustSeeds = seeds;

    const starTex = createStardustTexture();
    this.stardustMat = new THREE.PointsMaterial({
      map: starTex,
      size: 0.24,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      color: new THREE.Color(0xffe194)
    });

    this.stardust = new THREE.Points(geo, this.stardustMat);
    this.stageGroup.add(this.stardust);
  }

  _bindEvents() {
    this.raycaster = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();

    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);

    this._onPointerDown = (e) => {
      if (this.isPaused || this.isTransitioningToBook) return;
      this.isPointerDragging = true;
      this.pointerMovedDist = 0;
      this.pointerDownPos.x = e.clientX;
      this.pointerDownPos.y = e.clientY;
    };

    this._onPointerMove = (e) => {
      if (this.isPaused || this.isTransitioningToBook) return;
      const rect = this.canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;

      if (this.isPointerDragging) {
        const dx = e.clientX - this.pointerDownPos.x;
        const dy = e.clientY - this.pointerDownPos.y;
        this.pointerMovedDist = Math.hypot(dx, dy);
        // Safe clamped drag rotation — never reveals edges
        this.targetRotY = THREE.MathUtils.clamp(nx * 0.17, -0.17, 0.17);
        this.targetRotX = THREE.MathUtils.clamp(ny * 0.085, -0.085, 0.085);
      } else if (e.pointerType === 'mouse') {
        // Gentle desktop hover parallax
        this.targetRotY = THREE.MathUtils.clamp(nx * 0.12, -0.12, 0.12);
        this.targetRotX = THREE.MathUtils.clamp(ny * 0.06, -0.06, 0.06);
        this._updateCursor(e.clientX, e.clientY);
      }
    };

    this._onPointerUp = (e) => {
      if (!this.isPointerDragging) return;
      this.isPointerDragging = false;
      if (this.isPaused || this.isTransitioningToBook) return;

      // Treat short taps/clicks as hotspot raycasts
      if (this.pointerMovedDist < 14) {
        const hitId = this._raycastHotspot(e.clientX, e.clientY);
        if (hitId && this.callbacks.onHotspotClick) {
          this.callbacks.onHotspotClick(hitId);
        }
      }
    };

    this.canvas.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('pointercancel', this._onPointerUp);
  }

  _raycastHotspot(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    this.ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.clickableMeshes, false);
    if (hits.length > 0) {
      return hits[0].object.userData.hotspotId || null;
    }
    return null;
  }

  _updateCursor(clientX, clientY) {
    const hitId = this._raycastHotspot(clientX, clientY);
    this.canvas.style.cursor = hitId ? 'pointer' : 'grab';
  }

  resize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    if (!width || !height) return;

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height, false);

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();

    // Responsive framing so the entire pop-up diorama + all 4 hotspots fit
    // cleanly inside mobile portrait (360-390px) and desktop landscape (1280x800)
    const aspect = width / height;
    if (aspect < 0.72) {
      // Mobile portrait (360x740, 375x667, 390x844): pull camera back and tuck
      // foreground books inward so neither left nor right card edges ever clip
      const narrowBoost = aspect < 0.5 ? 0.55 : 0;
      this.baseCameraPos.set(0, -0.02, 12.2 + narrowBoost);
      this.baseLookAt.set(0, -0.24, 0);
      this.stageGroup.scale.setScalar(0.95);

      this.bookBaseY = -1.42;
      this.shelfBaseY = -1.56;
      this.bookGroup.position.set(0.82, this.bookBaseY, 0.54);
      this.bookGroup.scale.setScalar(0.82);
      this.shelfBookGroup.position.set(-0.90, this.shelfBaseY, 0.48);
      this.shelfBookGroup.scale.setScalar(0.82);
      this.cloudLeftBaseX = -1.04;
      this.cloudRightBaseX = 1.12;

      if (this.hotspotAnchors.nightlight) {
        this.hotspotAnchors.nightlight.offset.set(-0.18, 0.56, 0.12);
      }
      if (this.hotspotAnchors.clock) {
        this.hotspotAnchors.clock.offset.set(0.28, 0.24, 0.12);
      }
      if (this.hotspotAnchors.storybook) {
        this.hotspotAnchors.storybook.offset.set(0, -0.46, 0.14);
      }
      if (this.hotspotAnchors.bookshelf) {
        this.hotspotAnchors.bookshelf.offset.set(0, -0.44, 0.12);
      }
    } else if (aspect < 1.15) {
      // Tablet / square
      this.baseCameraPos.set(0, -0.08, 9.8);
      this.baseLookAt.set(0, -0.18, 0);
      this.stageGroup.scale.setScalar(0.97);

      this.bookBaseY = -1.36;
      this.shelfBaseY = -1.58;
      this.bookGroup.position.set(1.06, this.bookBaseY, 0.54);
      this.bookGroup.scale.setScalar(0.95);
      this.shelfBookGroup.position.set(-1.18, this.shelfBaseY, 0.48);
      this.shelfBookGroup.scale.setScalar(0.95);
      this.cloudLeftBaseX = -1.28;
      this.cloudRightBaseX = 1.34;
    } else {
      // Desktop landscape (e.g. 1280x800 -> aspect 1.6)
      this.baseCameraPos.set(0, -0.08, 9.5);
      this.baseLookAt.set(0, -0.24, 0);
      this.stageGroup.scale.setScalar(0.95);

      this.bookBaseY = -1.36;
      this.shelfBaseY = -1.58;
      this.bookGroup.position.set(1.14, this.bookBaseY, 0.54);
      this.bookGroup.scale.setScalar(1);
      this.shelfBookGroup.position.set(-1.26, this.shelfBaseY, 0.48);
      this.shelfBookGroup.scale.setScalar(1);
      this.cloudLeftBaseX = -1.38;
      this.cloudRightBaseX = 1.44;

      if (this.hotspotAnchors.nightlight) {
        this.hotspotAnchors.nightlight.offset.set(-0.34, 0.56, 0.12);
      }
      if (this.hotspotAnchors.clock) {
        this.hotspotAnchors.clock.offset.set(0.32, 0.18, 0.12);
      }
      if (this.hotspotAnchors.storybook) {
        this.hotspotAnchors.storybook.offset.set(0, -0.44, 0.14);
      }
      if (this.hotspotAnchors.bookshelf) {
        this.hotspotAnchors.bookshelf.offset.set(0, -0.42, 0.12);
      }
    }

    if (!this.isPaused) {
      this._renderOnce(0);
    }
  }

  toggleMoonlightMode() {
    this.isMoonlightMode = !this.isMoonlightMode;
    this.themeTarget = this.isMoonlightMode ? 1 : 0;
    return this.isMoonlightMode;
  }

  triggerClockWobble() {
    this.clockWobble = 1.0;
  }

  /**
   * 镜头平滑推进聚焦到发光绘本中心，完成后回调打开视频浮层并暂停 WebGL 循环
   */
  focusStorybookAndEnter(onComplete) {
    if (this.isTransitioningToBook) return;
    this.isTransitioningToBook = true;
    this.cameraFocusTarget = 1;

    setTimeout(() => {
      if (onComplete) onComplete();
    }, 620);
  }

  /**
   * 退出视频浮层后恢复 Three.js 渲染循环并将镜头丝滑退回立体书屋
   */
  returnFromStorybook() {
    this.isTransitioningToBook = false;
    this.cameraFocusTarget = 0;
    this.resume();
  }

  start() {
    if (this.rafId !== null) return;
    this.isPaused = false;
    this.lastTime = performance.now();
    const loop = (now) => {
      if (this.isPaused) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;
      this._renderOnce(dt);
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  pause() {
    this.isPaused = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  resume() {
    if (!this.isPaused) return;
    this.isPaused = false;
    this.lastTime = performance.now();
    this.start();
  }

  _renderOnce(dt) {
    this.elapsed += dt;
    const t = this.elapsed;

    // 1. Damped safe parallax rotation
    const lerpSpeed = Math.min(1, dt * 5.2);
    this.currentRotY += (this.targetRotY - this.currentRotY) * lerpSpeed;
    this.currentRotX += (this.targetRotX - this.currentRotX) * lerpSpeed;
    this.stageGroup.rotation.y = this.currentRotY + Math.sin(t * 0.45) * 0.015;
    this.stageGroup.rotation.x = this.currentRotX + Math.cos(t * 0.38) * 0.008;

    // 2. Gentle breathing float for foreground paper-craft props
    this.bookGroup.position.y = this.bookBaseY + Math.sin(t * 1.65) * 0.055;
    this.bookGroup.rotation.z = -0.02 + Math.sin(t * 1.1) * 0.018;
    const auraPulse = 1 + Math.sin(t * 2.4) * 0.09;
    this.bookAura.scale.set(2.35 * auraPulse, 2.25 * auraPulse, 1);

    this.shelfBookGroup.position.y = this.shelfBaseY + Math.sin(t * 1.35 + 1.4) * 0.045;

    this.cloudLeft.position.x = this.cloudLeftBaseX + Math.sin(t * 0.52) * 0.08;
    this.cloudRight.position.x = this.cloudRightBaseX + Math.cos(t * 0.44) * 0.07;

    // 3. Alarm clock elastic wobble & hop animation when clicked
    if (this.clockWobble > 0.001) {
      this.clockWobble = Math.max(0, this.clockWobble - dt * 1.35);
      const decay = this.clockWobble * this.clockWobble;
      const shake = Math.sin(t * 36) * 0.28 * decay;
      const hop = Math.abs(Math.sin(t * 14)) * 0.16 * decay;
      const squash = 1 + Math.sin(t * 26) * 0.12 * decay;
      this.clockGroup.rotation.z = shake;
      this.clockGroup.position.y = -0.30 + hop;
      this.clockGroup.scale.set(squash, 1 / Math.sqrt(squash), 1);
    } else {
      this.clockGroup.rotation.z = Math.sin(t * 1.2) * 0.02;
      this.clockGroup.position.y = -0.30;
      this.clockGroup.scale.set(1, 1, 1);
    }

    // 4. Smooth theme lighting interpolation (Warm Nightlight <-> Dreamy Moonlight)
    this.themeBlend += (this.themeTarget - this.themeBlend) * Math.min(1, dt * 3.8);
    const m = this.themeBlend;

    // Hemisphere + Key + Bear Lamp + Moonlight colors & intensities
    this.hemiLight.color.setHex(0xfff6e5).lerp(new THREE.Color(0xcbdcff), m);
    this.hemiLight.groundColor.setHex(0xd8be9d).lerp(new THREE.Color(0x52618c), m);
    this.hemiLight.intensity = THREE.MathUtils.lerp(1.32, 0.92, m);

    this.keyLight.color.setHex(0xffe6bd).lerp(new THREE.Color(0xb8d1ff), m);
    this.keyLight.intensity = THREE.MathUtils.lerp(1.28, 0.85, m);

    // Bear nightlight glows extra cozy warm amber in warm mode, softer dreamy golden-blue halo in moonlight mode
    this.bearLampLight.intensity =
      THREE.MathUtils.lerp(2.4, 1.35, m) + Math.sin(t * 2.8) * 0.18;
    this.lampHalo.material.opacity =
      THREE.MathUtils.lerp(0.86, 0.55, m) + Math.sin(t * 2.6) * 0.08;

    // Moon halo & rim light shine brighter in moonlight mode
    this.moonRimLight.intensity = THREE.MathUtils.lerp(0.65, 2.35, m);
    this.moonHalo.material.opacity = THREE.MathUtils.lerp(0.45, 0.95, m) + Math.sin(t * 1.8) * 0.06;

    // Stardust brightness & tint
    this.stardustMat.opacity = THREE.MathUtils.lerp(0.76, 1.0, m);
    this.stardustMat.size = THREE.MathUtils.lerp(0.22, 0.30, m);
    this.stardustMat.color.setHex(0xffe194).lerp(new THREE.Color(0xfff1bf), m);

    // Animate drifting golden stardust
    const posAttr = this.stardust.geometry.attributes.position;
    const arr = posAttr.array;
    const base = this.stardustBasePositions;
    const seeds = this.stardustSeeds;
    for (let i = 0; i < seeds.length; i++) {
      const idx = i * 3;
      const seed = seeds[i];
      arr[idx] = base[idx] + Math.sin(t * 0.6 + seed) * 0.16;
      const rise = ((t * 0.22 + seed) % 6.6) - 3.3;
      arr[idx + 1] = rise;
      arr[idx + 2] = base[idx + 2] + Math.cos(t * 0.7 + seed) * 0.08;
    }
    posAttr.needsUpdate = true;

    // 5. Smooth camera zoom toward glowing storybook when entering cinema
    this.cameraFocusAmount += (this.cameraFocusTarget - this.cameraFocusAmount) * Math.min(1, dt * 6.5);
    const f = this.cameraFocusAmount;
    const bookWorldPos = new THREE.Vector3();
    this.bookGroup.getWorldPosition(bookWorldPos);

    const focusCamPos = new THREE.Vector3(
      bookWorldPos.x * 0.85,
      bookWorldPos.y * 0.82 + 0.05,
      2.65
    );
    this.camera.position.lerpVectors(this.baseCameraPos, focusCamPos, f);
    const lookTarget = new THREE.Vector3().lerpVectors(this.baseLookAt, bookWorldPos, f);
    this.camera.lookAt(lookTarget);

    this.renderer.render(this.scene, this.camera);

    // 6. Project 3D hotspot anchors to 2D viewport pixels for tactile HTML pulse rings
    if (this.callbacks.onProjectHotspots) {
      const rect = this.canvas.getBoundingClientRect();
      const projected = {};
      const tmp = new THREE.Vector3();
      for (const [id, info] of Object.entries(this.hotspotAnchors)) {
        tmp.copy(info.offset);
        info.object.localToWorld(tmp);
        tmp.project(this.camera);
        projected[id] = {
          x: (tmp.x * 0.5 + 0.5) * rect.width,
          y: (-tmp.y * 0.5 + 0.5) * rect.height,
          visible: tmp.z < 1 && f < 0.35
        };
      }
      this.callbacks.onProjectHotspots(projected);
    }
  }

  destroy() {
    this.pause();
    window.removeEventListener('resize', this._onResize);
    this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    window.removeEventListener('pointercancel', this._onPointerUp);
    this.renderer.dispose();
  }
}
