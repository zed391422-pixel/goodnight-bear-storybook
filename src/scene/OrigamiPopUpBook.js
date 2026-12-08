import * as THREE from 'three';
import { BookCamera, smooth } from './BookCamera.js';
import { STORY_META, CUTOUT_ASSETS } from '../data/storyData.js';
import { PaperXiaoyu } from './PaperXiaoyu.js';
import {
  createWoodPlankTexture,
  createSoftGlowTexture,
  createStardustTexture,
  createSoapBubbleTexture
} from './WatercolorTextures.js';
import {
  loadPaperArt,
  createCottonPaperBackTexture,
  createClothCoverTexture,
  createPageStackEdgeTexture,
  createBookSpreadPageTexture,
  createBackSilhouetteTexture,
  createToothCastleCutoutTexture,
  createNightlightCardTexture,
  createPaperCloudTexture,
  createFramedArchCardTexture
} from './OrigamiTextures.js';

const BOOK_HALF_W = 3.24;
const BOOK_DEPTH = 4.34;
const BOOK_BASE_Y = 0.22;

/**
 * 精准计算翻开书页任意 (x, z) 坐标处的拱形曲面高度，让所有折纸底座、贴片卡舌与纸片小宇严丝合缝
 */
function samplePageArchY(x) {
  const absX = Math.min(BOOK_HALF_W, Math.abs(x));
  const t = absX / BOOK_HALF_W; // 0 at spine gutter, 1 at outer page edge
  const arch = Math.sin(t * Math.PI * 0.9) * 0.145 + t * 0.025;
  return BOOK_BASE_Y + arch;
}

/**
 * 构建带优雅弧度的翻开立体书单页几何体
 */
function createCurvedSpreadPageGeometry(width, depth, sideSign) {
  const segX = 20;
  const segZ = 8;
  const geo = new THREE.PlaneGeometry(width, depth, segX, segZ);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const localX = pos.getX(i); // -width/2 .. +width/2
    const worldX = sideSign > 0 ? localX + width / 2 : localX - width / 2;
    const archY = samplePageArchY(worldX) - BOOK_BASE_Y;
    pos.setY(i, archY);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * 弹簧纸艺缓动（像真实手工立体书翻开时轻快弹起的纸板质感）
 */
function easeOutBackPaper(t) {
  const c1 = 1.38;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

/**
 * 晚安小熊 3D 立体折纸翻开绘本舞台（全 360° 环绕 + 真实 Gemini 2D 水彩折纸立牌 + 纸片小宇漫游）
 */
export class OrigamiPopUpBook {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.callbacks = callbacks;

    this.isPaused = false;
    this.isMoonlightMode = false;
    this.brushingCompleted = false;
    this.rafId = null;
    this.lastTime = 0;
    this.elapsed = 0;
    this.bookState = 'closed';
    this.unfoldTime = 0;
    this.unfoldDuration = 2.32;
    this.captureAt = null;
    this.popUpHinges = [];
    this.destination = null;
    this.keyInput = { x: 0, y: 0 };

    // Theme blend (0 = warm reading desk lamp, 1 = starry moonlit night)
    this.themeBlend = 0;
    this.themeTarget = 0;

    // Interactive registries
    this.clickableMeshes = [];
    this.walkablePageMeshes = [];

    // Animated props & particles
    this.candyMonsterStandees = [];
    this.floatingPaperDecor = [];
    this.floatingParticles = [];
    this.tapRipples = [];

    // Reusable math helpers
    this._raycaster = new THREE.Raycaster();
    this._ndc = new THREE.Vector2();
    this._camDir = new THREE.Vector3();
    this._camRight = new THREE.Vector3();
    this._up = new THREE.Vector3(0, 1, 0);
    this._tmpVec = new THREE.Vector3();
    this.gesture = null;

    this._initRenderer();
    this._initSceneAndLights();
    this.rig = new BookCamera(this.camera);
    this._initSharedMaterials();
    this._buildReadingDeskAndBook();
    this.artLoads = [];
    this._buildPopUpScenery();
    this._buildPaperXiaoyu();
    this.artReady = Promise.all([...this.artLoads, this.xiaoyu.artReady]);
    this._buildAmbientParticles();
    this._applyUnfoldPose(0);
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
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = .96;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }

  _initSceneAndLights() {
    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(36, 1, 0.1, 70);
    // Warm storybook hemisphere light
    this.hemiLight = new THREE.HemisphereLight(0xfff7e6, 0xd9b892, 1.48);
    this.scene.add(this.hemiLight);

    // Soft overhead desk lamp key light casting crisp paper-craft shadows
    this.keyLight = new THREE.DirectionalLight(0xffebc8, 1.32);
    this.keyLight.position.set(-3.4, 8.6, 5.4);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.width = 1024;
    this.keyLight.shadow.mapSize.height = 1024;
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 26;
    this.keyLight.shadow.camera.left = -5.6;
    this.keyLight.shadow.camera.right = 5.6;
    this.keyLight.shadow.camera.top = 5.6;
    this.keyLight.shadow.camera.bottom = -5.6;
    this.keyLight.shadow.bias = -0.0006;
    this.keyLight.shadow.radius = 3.2;
    this.scene.add(this.keyLight);

    // Soft fill light from front-right so paper faces & Gemini colors stay vibrant
    this.fillLight = new THREE.DirectionalLight(0xfff2dc, 0.56);
    this.fillLight.position.set(4.6, 4.4, 4.2);
    this.scene.add(this.fillLight);

    // Warm bear-moon nightlight glow on left page
    this.nightlightPoint = new THREE.PointLight(0xffc966, 2.2, 6.2, 1.65);
    this.nightlightPoint.position.set(-2.26, 1.35, 0.02);
    this.scene.add(this.nightlightPoint);

    // Magical golden storybook glow on front-right page
    this.storybookGlowLight = new THREE.PointLight(0xffd778, 1.45, 4.8, 1.7);
    this.storybookGlowLight.position.set(2.18, 1.15, 1.32);
    this.scene.add(this.storybookGlowLight);

    // Cool silver-blue moonlight accent (fades in during Starry Moonlight mode)
    this.moonLight = new THREE.DirectionalLight(0xa9cbff, 0.08);
    this.moonLight.position.set(3.8, 7.2, -4.5);
    this.scene.add(this.moonLight);
  }

  _initSharedMaterials() {
    this.cottonBackTex = createCottonPaperBackTexture();
    this.cottonBackMat = new THREE.MeshStandardMaterial({
      map: this.cottonBackTex,
      roughness: 0.94,
      metalness: 0.0
    });
    this.paperEdgeMat = new THREE.MeshStandardMaterial({
      color: 0xf4e7ce,
      roughness: 0.92,
      metalness: 0.0
    });
    this.strutMat = new THREE.MeshStandardMaterial({
      color: 0xf7ecd6,
      roughness: 0.93,
      metalness: 0.0,
      side: THREE.DoubleSide
    });
    this.shadowTex = createSoftGlowTexture(
      'rgba(96, 64, 30, 0.38)',
      'rgba(96, 64, 30, 0.14)',
      'rgba(96, 64, 30, 0)'
    );
    this.stardustTex = createStardustTexture();
    this.bubbleTex = createSoapBubbleTexture();
    this.warmHaloTex = createSoftGlowTexture(
      'rgba(255, 232, 152, 0.85)',
      'rgba(255, 206, 98, 0.34)',
      'rgba(255, 206, 98, 0)'
    );
  }

  _buildReadingDeskAndBook() {
    // 1. Warm honey-oak reading desk tabletop beneath the open pop-up book
    const deskTex = createWoodPlankTexture({
      baseHex: '#C89D78',
      grainHex: '#A67F5E',
      highlightHex: '#D5AD87',
      planks: 8
    });
    const deskGeo = new THREE.CylinderGeometry(8.8, 9.0, 0.36, 48);
    const deskMat = new THREE.MeshStandardMaterial({
      map: deskTex,
      roughness: 0.88,
      metalness: 0.02
    });
    deskTex.center.set(.5, .5);
    deskTex.rotation = Math.PI / 2;
    this.deskMesh = new THREE.Mesh(deskGeo, deskMat);
    this.deskMesh.position.set(0, -0.22, 0.15);
    this.deskMesh.receiveShadow = true;
    this.scene.add(this.deskMesh);

    // Subtle rim bevel around honey-wood tabletop
    const rimGeo = new THREE.TorusGeometry(8.78, 0.06, 10, 64);
    rimGeo.rotateX(Math.PI / 2);
    const rimMesh = new THREE.Mesh(
      rimGeo,
      new THREE.MeshStandardMaterial({ color: 0xb9824a, roughness: 0.82 })
    );
    rimMesh.position.set(0, -0.05, 0.15);
    this.scene.add(rimMesh);

    // Soft grounded ambient shadow directly under the hardcover book
    const bookDropShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(8.2, 5.8),
      new THREE.MeshBasicMaterial({
        map: this.shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.72
      })
    );
    bookDropShadow.rotation.x = -Math.PI / 2;
    bookDropShadow.position.set(0, -0.032, 0.06);
    this.scene.add(bookDropShadow);
    this.bookShadow = bookDropShadow;

    // 2. Open Hardcover Pop-Up Book Root
    this.bookRoot = new THREE.Group();
    this.bookRoot.name = 'OrigamiBookRoot';
    this.scene.add(this.bookRoot);

    const clothTex = createClothCoverTexture();
    const coverMat = new THREE.MeshStandardMaterial({
      map: clothTex,
      roughness: 0.86,
      metalness: 0.04
    });
    const spineMat = new THREE.MeshStandardMaterial({
      color: 0x5c8fb7,
      roughness: 0.84,
      metalness: 0.05
    });
    const pageEdgeTex = createPageStackEdgeTexture();
    const pageEdgeMat = new THREE.MeshStandardMaterial({
      map: pageEdgeTex,
      roughness: 0.92,
      metalness: 0.0
    });

    // Central rounded cloth spine resting on desk
    const spineMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, BOOK_DEPTH + 0.3, 18, 1, false, Math.PI, Math.PI),
      spineMat
    );
    spineMesh.rotation.x = Math.PI / 2;
    spineMesh.position.set(0, 0.08, 0);
    spineMesh.castShadow = true;
    spineMesh.receiveShadow = true;
    this.bookRoot.add(spineMesh);

    // Inner ribbon bookmark peeking gently from the bottom spine!
    const ribbonMat = new THREE.MeshStandardMaterial({
      color: 0xe68b6b,
      roughness: 0.8,
      side: THREE.DoubleSide
    });
    const ribbonGeo = new THREE.PlaneGeometry(0.18, 0.82);
    ribbonGeo.rotateX(-Math.PI / 2);
    const ribbonMesh = new THREE.Mesh(ribbonGeo, ribbonMat);
    ribbonMesh.position.set(0.04, 0.02, BOOK_DEPTH / 2 + 0.36);
    ribbonMesh.rotation.y = 0.14;
    this.bookRoot.add(ribbonMesh);

    // Left & Right hinged book halves (unfold gently from slightly closed on enter!)
    this.leftBookHalf = new THREE.Group();
    this.rightBookHalf = new THREE.Group();
    this.bookRoot.add(this.leftBookHalf);
    this.bookRoot.add(this.rightBookHalf);

    const buildBookHalf = (halfGroup, sideSign) => {
      const coverW = BOOK_HALF_W + 0.22;
      const coverD = BOOK_DEPTH + 0.32;
      const coverMesh = new THREE.Mesh(new THREE.BoxGeometry(coverW, 0.095, coverD), coverMat);
      coverMesh.position.set(sideSign * (coverW / 2), 0.02, 0);
      coverMesh.castShadow = true;
      coverMesh.receiveShadow = true;
      halfGroup.add(coverMesh);

      // Thick fanned cream page-edge stack block beneath the top curved spread page
      const stackW = BOOK_HALF_W - 0.02;
      const stackD = BOOK_DEPTH;
      const stackMesh = new THREE.Mesh(
        new THREE.BoxGeometry(stackW, 0.155, stackD),
        [pageEdgeMat, pageEdgeMat, this.paperEdgeMat, this.paperEdgeMat, pageEdgeMat, pageEdgeMat]
      );
      stackMesh.position.set(sideSign * (stackW / 2 + 0.01), 0.145, 0);
      stackMesh.castShadow = true;
      stackMesh.receiveShadow = true;
      halfGroup.add(stackMesh);

      // Stepped secondary thin cream paper sheet right below top page (delicate fanned look!)
      const fanSheet = new THREE.Mesh(
        new THREE.BoxGeometry(stackW + 0.05, 0.022, stackD + 0.03),
        this.paperEdgeMat
      );
      fanSheet.position.set(sideSign * (stackW / 2 + 0.025), 0.19, 0);
      fanSheet.receiveShadow = true;
      halfGroup.add(fanSheet);

      // Top curved open watercolor cotton page!
      const pageTex = createBookSpreadPageTexture(sideSign < 0 ? 'left' : 'right');
      const pageGeo = createCurvedSpreadPageGeometry(BOOK_HALF_W, BOOK_DEPTH, sideSign);
      const pageMat = new THREE.MeshStandardMaterial({
        map: pageTex,
        roughness: 0.9,
        metalness: 0.0,
        side: THREE.DoubleSide
      });
      const pageMesh = new THREE.Mesh(pageGeo, pageMat);
      pageMesh.position.set(sideSign * (BOOK_HALF_W / 2), BOOK_BASE_Y, 0);
      pageMesh.receiveShadow = true;
      pageMesh.userData.walkablePage = true;
      halfGroup.add(pageMesh);
      this.walkablePageMeshes.push(pageMesh);
    };

    buildBookHalf(this.leftBookHalf, -1);
    buildBookHalf(this.rightBookHalf, 1);
    const jacket = new THREE.Mesh(
      new THREE.PlaneGeometry(BOOK_HALF_W + .22, BOOK_DEPTH + .32),
      new THREE.MeshStandardMaterial({ map: createClothCoverTexture(true), roughness: .74 })
    );
    jacket.rotation.set(Math.PI / 2, 0, Math.PI);
    jacket.position.set(-(BOOK_HALF_W + .22) / 2, -.030, 0);
    this.leftBookHalf.add(jacket);
    const star = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const angle = Math.PI / 2 + i * Math.PI / 5;
      const radius = (i % 2 ? 23 : 49) / 512;
      const x = Math.cos(angle) * radius * (BOOK_HALF_W + .22);
      const y = Math.sin(angle) * radius * (BOOK_DEPTH + .32);
      if (i === 0) star.moveTo(x, y);
      else star.lineTo(x, y);
    }
    star.closePath();
    const badge = new THREE.Mesh(
      new THREE.ExtrudeGeometry(star, { depth: .009, bevelThickness: .004, bevelSize: .004, bevelSegments: 1 }),
      new THREE.MeshStandardMaterial({ color: 0xffcf6d, metalness: .36, roughness: .44 })
    );
    badge.position.set((264/512-.5)*(BOOK_HALF_W+.22), (.5-208/512)*(BOOK_DEPTH+.32), .001);
    jacket.add(badge);
  }

  /**
   * 构造一枚带真实纸板厚度、奶油棉纸背面与 V 型折纸支撑翼的立体折纸立牌
   */
  _createOrigamiCard({
    width,
    height,
    x,
    z,
    rotY = 0,
    frontTexture = null,
    backTexture = null,
    isDieCut = false,
    thickness = 0.026,
    addVStrut = true,
    delay = 0.18,
    stationId = null
  }) {
    const parentHalf = x < 0 ? this.leftBookHalf : this.rightBookHalf;
    const baseY = samplePageArchY(x);

    const anchor = new THREE.Group();
    anchor.position.set(x, baseY, z);
    anchor.rotation.y = rotY;
    parentHalf.add(anchor);

    const hingePivot = new THREE.Group();
    anchor.add(hingePivot);

    const planeGeo = new THREE.PlaneGeometry(width, height);

    const frontMat = new THREE.MeshStandardMaterial({
      map: frontTexture,
      color: 0xffffff,
      roughness: 0.84,
      metalness: 0.0,
      transparent: true,
      alphaTest: 0.2,
      side: THREE.FrontSide
    });
    const frontMesh = new THREE.Mesh(planeGeo, frontMat);
    frontMesh.position.set(0, height / 2 + 0.005, thickness / 2);
    frontMesh.castShadow = true;
    frontMesh.receiveShadow = true;
    hingePivot.add(frontMesh);

    const backMat = new THREE.MeshStandardMaterial({
      map: backTexture || this.cottonBackTex,
      color: 0xffffff,
      roughness: 0.94,
      metalness: 0.0,
      transparent: true,
      alphaTest: 0.2,
      side: THREE.FrontSide
    });
    const backMesh = new THREE.Mesh(planeGeo, backMat);
    backMesh.position.set(0, height / 2 + 0.005, -thickness / 2);
    backMesh.rotation.y = Math.PI;
    backMesh.castShadow = false;
    backMesh.receiveShadow = true;
    hingePivot.add(backMesh);

    // Subtle cream cardstock middle slice for genuine edge thickness when orbiting to side!
    if (!isDieCut) {
      const coreMesh = new THREE.Mesh(
        new THREE.BoxGeometry(width * 0.94, height * 0.62, thickness * 0.85),
        this.paperEdgeMat
      );
      coreMesh.position.set(0, height * 0.34, 0);
      hingePivot.add(coreMesh);
    }

    // Folded cream-paper bottom glue tab resting on the book page
    const footTab = new THREE.Mesh(
      new THREE.BoxGeometry(Math.min(width * 0.68, 1.35), 0.016, 0.24),
      this.paperEdgeMat
    );
    footTab.position.set(0, 0.009, -0.09);
    footTab.receiveShadow = true;
    hingePivot.add(footTab);

    // Folded triangular V-strut origami support tab behind the card (signature SlashZ pop-up craft!)
    if (addVStrut) {
      const strutH = Math.min(height * 0.44, 0.95);
      const strutD = Math.min(height * 0.32, 0.62);
      const triShape = new THREE.Shape();
      triShape.moveTo(0, 0);
      triShape.lineTo(strutD, 0);
      triShape.lineTo(0, strutH);
      triShape.closePath();

      const triGeo = new THREE.ShapeGeometry(triShape);
      triGeo.rotateY(Math.PI / 2); // Align in YZ plane extending backward (-Z)

      const offsets = width > 1.6 ? [-width * 0.26, width * 0.26] : [0];
      for (const ox of offsets) {
        const strut = new THREE.Mesh(triGeo, this.strutMat);
        strut.position.set(ox, 0.01, -thickness / 2 - 0.004);
        strut.castShadow = true;
        strut.receiveShadow = true;
        hingePivot.add(strut);
      }
    }

    // Soft hinge shadow decal on book page
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(width * 0.96, 0.46),
      new THREE.MeshBasicMaterial({
        map: this.shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.72
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(0, 0.012, -0.04);
    anchor.add(shadow);

    if (stationId) {
      frontMesh.userData.stationId = stationId;
      backMesh.userData.stationId = stationId;
      this.clickableMeshes.push(frontMesh, backMesh);
    }

    this.popUpHinges.push({
      pivot: hingePivot,
      delay,
      duration: 0.78
    });

    return { anchor, hingePivot, frontMesh, backMesh, frontMat, backMat };
  }

  _loadImageTexture(url, onReady) {
    this.artLoads.push(loadPaperArt(url).then(onReady));
  }

  _buildPopUpScenery() {
    // =====================================================================
    // 1. BACK POP-UP ARCH BACKDROPS (Real Gemini Watercolor Art!)
    // =====================================================================

    // Left Back Arch: Cozy Moonlit Bedroom (room_bed_refusal.jpg)
    this.leftBackdropCard = this._createOrigamiCard({
      width: 2.34,
      height: 2.62,
      x: -1.66,
      z: -1.56,
      rotY: 0.16,
      stationId: 'bedroom',
      delay: 0.12,
      addVStrut: true
    });
    this._loadImageTexture(STORY_META.roomImageUrl, (img) => {
      const tex = createFramedArchCardTexture(img, { borderColor: '#d9c094' });
      const backMaskTex = createBackSilhouetteTexture(tex.image);
      this.leftBackdropCard.frontMat.map = tex;
      this.leftBackdropCard.frontMat.needsUpdate = true;
      this.leftBackdropCard.backMat.map = backMaskTex;
      this.leftBackdropCard.backMat.needsUpdate = true;
    });

    // Right Back Arch: Sunny Cozy Bathroom Mirror World (page_07.jpg)
    this.rightBackdropCard = this._createOrigamiCard({
      width: 2.34,
      height: 2.62,
      x: 1.66,
      z: -1.56,
      rotY: -0.16,
      delay: 0.18,
      stationId: 'brushing_game',
      addVStrut: true
    });
    this._loadImageTexture(STORY_META.bathroomImageUrl, (img) => {
      const tex = createFramedArchCardTexture(img, { borderColor: '#b7d4ea' });
      const backMaskTex = createBackSilhouetteTexture(tex.image);
      this.rightBackdropCard.frontMat.map = tex;
      this.rightBackdropCard.frontMat.needsUpdate = true;
      this.rightBackdropCard.backMat.map = backMaskTex;
      this.rightBackdropCard.backMat.needsUpdate = true;
    });

    // =====================================================================
    // 2. FLOATING DIE-CUT PAPER CLOUDS & GOLDEN MOON ON DELICATE PAPER TABS
    // =====================================================================
    const cloudTex = createPaperCloudTexture('cloud');
    const cloudBackTex = createBackSilhouetteTexture(cloudTex.image);
    const moonTex = createPaperCloudTexture('moon');
    const moonBackTex = createBackSilhouetteTexture(moonTex.image);

    const addArchMountedPaperDecor = ({ parentCard, localX, localY, localZ, w, h, tex, backTex, phase = 0 }) => {
      const holder = new THREE.Group();
      holder.position.set(localX, localY, localZ);
      parentCard.hingePivot.add(holder);

      // Tiny folded cream paper connector tab glued cleanly onto the top rim of the arch!
      const tab = new THREE.Mesh(
        new THREE.BoxGeometry(0.05, 0.24, 0.012),
        this.paperEdgeMat
      );
      tab.position.set(0, -h * 0.34, -0.014);
      holder.add(tab);

      const pGeo = new THREE.PlaneGeometry(w, h);
      const fMesh = new THREE.Mesh(
        pGeo,
        new THREE.MeshStandardMaterial({
          map: tex,
          roughness: 0.85,
          transparent: true,
          alphaTest: 0.22
        })
      );
      fMesh.position.z = 0.01;
      holder.add(fMesh);

      const bMesh = new THREE.Mesh(
        pGeo,
        new THREE.MeshStandardMaterial({
          map: backTex,
          roughness: 0.94,
          transparent: true,
          alphaTest: 0.22
        })
      );
      bMesh.position.z = -0.01;
      bMesh.rotation.y = Math.PI;
      holder.add(bMesh);

      this.floatingPaperDecor.push({ holder, baseY: localY, phase });
    };

    // Crescent moon peeking charmingly from top-inner edge of left bedroom arch!
    addArchMountedPaperDecor({
      parentCard: this.leftBackdropCard,
      localX: 0.96,
      localY: 2.66,
      localZ: 0.06,
      w: 0.82,
      h: 0.54,
      tex: moonTex,
      backTex: moonBackTex,
      phase: 0.2
    });
    // Fluffy die-cut paper clouds mounted on top outer rims of left & right arches!
    addArchMountedPaperDecor({
      parentCard: this.leftBackdropCard,
      localX: -0.96,
      localY: 2.48,
      localZ: 0.08,
      w: 0.96,
      h: 0.6,
      tex: cloudTex,
      backTex: cloudBackTex,
      phase: 1.4
    });
    addArchMountedPaperDecor({
      parentCard: this.rightBackdropCard,
      localX: 0.96,
      localY: 2.48,
      localZ: 0.08,
      w: 0.96,
      h: 0.6,
      tex: cloudTex,
      backTex: cloudBackTex,
      phase: 2.7
    });

    // =====================================================================
    // 3. INTERACTIVE STATION A: 🫧 糖果小怪兽刷牙区 (`brushing_game`)
    //    Tooth Castle Cutout + ALL 3 REAL Gemini Die-Cut Paper Candy Monsters!
    // =====================================================================
    this.toothCastleNormalTex = createToothCastleCutoutTexture(false);
    this.toothCastleSparkleTex = createToothCastleCutoutTexture(true);
    const castleBackTex = createBackSilhouetteTexture(this.toothCastleNormalTex.image);

    this.toothCastleCard = this._createOrigamiCard({
      width: 1.98,
      height: 1.55,
      x: 1.34,
      z: -0.32,
      rotY: 0.10,
      frontTexture: this.toothCastleNormalTex,
      backTexture: castleBackTex,
      isDieCut: true,
      delay: 0.28,
      stationId: 'brushing_game'
    });

    // 3 REAL Gemini 2D Die-Cut Candy Monsters arranged in an unobstructed semi-arc in front of Tooth Castle!
    const monsterDefs = [
      { key: 'pink', url: CUTOUT_ASSETS.monsterPink, x: 0.72, z: 0.22, rotY: -0.06, delay: 0.36, phase: 0.0, size: 0.68 },
      { key: 'yellow', url: CUTOUT_ASSETS.monsterYellow, x: 1.34, z: 0.32, rotY: -0.14, delay: 0.42, phase: 1.8, size: 0.66 },
      { key: 'purple', url: CUTOUT_ASSETS.monsterPurple, x: 1.94, z: 0.20, rotY: -0.22, delay: 0.48, phase: 3.5, size: 0.68 }
    ];

    monsterDefs.forEach((m) => {
      const standee = this._createOrigamiCard({
        width: m.size,
        height: m.size,
        x: m.x,
        z: m.z,
        rotY: m.rotY,
        isDieCut: true,
        thickness: 0.018,
        addVStrut: false,
        delay: m.delay,
        stationId: 'brushing_game'
      });

      this._loadImageTexture(m.url, (img) => {
        const frontTex = new THREE.Texture(img);
        frontTex.colorSpace = THREE.SRGBColorSpace;
        frontTex.anisotropy = 4;
        frontTex.needsUpdate = true;
        const backTex = createBackSilhouetteTexture(img);

        const aspect = img.naturalWidth / Math.max(1, img.naturalHeight);
        const h = m.size;
        const w = h * aspect;

        standee.frontMesh.scale.set(w / m.size, 1, 1);
        standee.backMesh.scale.set(w / m.size, 1, 1);
        standee.frontMat.map = frontTex;
        standee.frontMat.needsUpdate = true;
        standee.backMat.map = backTex;
        standee.backMat.needsUpdate = true;
      });

      this.candyMonsterStandees.push({
        key: m.key,
        anchor: standee.anchor,
        frontMesh: standee.frontMesh,
        backMesh: standee.backMesh,
        baseRotY: m.rotY,
        phase: m.phase,
        baseY: samplePageArchY(m.x)
      });
    });

    // =====================================================================
    // 4. INTERACTIVE STATION B: ✨ 发光魔法绘本立牌 (`storybook`) — staggered outer-right front!
    // =====================================================================
    this.storybookCard = this._createOrigamiCard({
      width: 1.04,
      height: 1.16,
      x: 2.22,
      z: 1.28,
      rotY: -0.38,
      delay: 0.32,
      addVStrut: true,
      stationId: 'storybook'
    });
    this._loadImageTexture(STORY_META.deskBookImageUrl, (img) => {
      const tex = createFramedArchCardTexture(img, {
        borderColor: '#f3be54',
        isGolden: true,
        cropMode: 'cover'
      });
      const backMaskTex = createBackSilhouetteTexture(tex.image);
      this.storybookCard.frontMat.map = tex;
      this.storybookCard.frontMat.needsUpdate = true;
      this.storybookCard.backMat.map = backMaskTex;
      this.storybookCard.backMat.needsUpdate = true;
    });

    // Subtle golden magic aura behind the glowing storybook standee
    this.storybookHalo = new THREE.Mesh(
      new THREE.PlaneGeometry(1.65, 1.65),
      new THREE.MeshBasicMaterial({
        map: this.warmHaloTex,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        opacity: 0.56
      })
    );
    this.storybookHalo.position.set(0, 0.64, -0.05);
    this.storybookCard.hingePivot.add(this.storybookHalo);

    // =====================================================================
    // 5. INTERACTIVE STATION C: ☾ 晚安夜灯月亮折纸卡 (`nightlight`) — staggered outer-left mid!
    // =====================================================================
    this.nightlightWarmTex = createNightlightCardTexture(false);
    this.nightlightMoonTex = createNightlightCardTexture(true);
    const nightlightBackTex = createBackSilhouetteTexture(this.nightlightWarmTex.image);

    this.nightlightCard = this._createOrigamiCard({
      width: 1.08,
      height: 1.28,
      x: -2.26,
      z: -0.08,
      rotY: 0.34,
      frontTexture: this.nightlightWarmTex,
      backTexture: nightlightBackTex,
      isDieCut: true,
      delay: 0.3,
      addVStrut: true,
      stationId: 'nightlight'
    });

    this.nightlightHalo = new THREE.Mesh(
      new THREE.PlaneGeometry(1.6, 1.6),
      new THREE.MeshBasicMaterial({
        map: this.warmHaloTex,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        opacity: 0.48
      })
    );
    this.nightlightHalo.position.set(0, 0.7, -0.05);
    this.nightlightCard.hingePivot.add(this.nightlightHalo);

    // =====================================================================
    // 6. INTERACTIVE STATION D: 📖 8 页手绘绘本立牌 (`bookshelf`) — staggered inner-left front!
    // =====================================================================
    this.bookshelfCard = this._createOrigamiCard({
      width: 0.98,
      height: 1.12,
      x: -1.24,
      z: 1.32,
      rotY: 0.28,
      delay: 0.31,
      addVStrut: true,
      stationId: 'bookshelf'
    });
    this._loadImageTexture(STORY_META.page1ImageUrl, (img) => {
      const tex = createFramedArchCardTexture(img, {
        borderColor: '#9fc5df',
        cropMode: 'cover'
      });
      const backMaskTex = createBackSilhouetteTexture(tex.image);
      this.bookshelfCard.frontMat.map = tex;
      this.bookshelfCard.frontMat.needsUpdate = true;
      this.bookshelfCard.backMat.map = backMaskTex;
      this.bookshelfCard.backMat.needsUpdate = true;
    });

    this.approaches = {
      bedroom: [-1.62, -.88], nightlight: [-2.22, .62], bookshelf: [-1.04, .72],
      brushing_game: [1.24, 1.03], storybook: [2.18, .62]
    };
  }

  _buildPaperXiaoyu() {
    this.xiaoyu = new PaperXiaoyu({
      getSurfaceY: (x) => samplePageArchY(x)
    });
    this.bookRoot.add(this.xiaoyu.group);
  }

  _buildAmbientParticles() {
    // Gentle golden stardust & moonlit fireflies floating above the open pop-up book
    const count = 42;
    const positions = new Float32Array(count * 3);
    this.stardustMeta = [];
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 6.4;
      const y = 0.5 + Math.random() * 2.8;
      const z = (Math.random() - 0.5) * 4.0;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      this.stardustMeta.push({
        baseX: x,
        baseY: y,
        baseZ: z,
        speed: 0.25 + Math.random() * 0.45,
        phase: Math.random() * Math.PI * 2
      });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.stardustMat = new THREE.PointsMaterial({
      map: this.stardustTex,
      size: 0.12,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    this.stardustPoints = new THREE.Points(geo, this.stardustMat);
    this.scene.add(this.stardustPoints);
  }

  _spawnTapRipple(x, z) {
    const ringGeo = new THREE.RingGeometry(0.08, 0.16, 28);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xf7c552,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(ringGeo, ringMat);
    mesh.position.set(x, samplePageArchY(x) + 0.022, z);
    this.bookRoot.add(mesh);
    this.tapRipples.push({ mesh, age: 0, maxAge: 0.65 });
  }

  _spawnBurstParticles(origin, { count = 10, type = 'star' } = {}) {
    const tex = type === 'bubble' ? this.bubbleTex : this.stardustTex;
    for (let i = 0; i < count; i++) {
      const mat = new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        opacity: 0.95,
        depthWrite: false
      });
      const sprite = new THREE.Sprite(mat);
      const sz = type === 'bubble' ? 0.18 + Math.random() * 0.18 : 0.16 + Math.random() * 0.14;
      sprite.scale.set(sz, sz, 1);
      sprite.position.set(
        origin.x + (Math.random() - 0.5) * 0.45,
        origin.y + 0.35 + Math.random() * 0.35,
        origin.z + (Math.random() - 0.5) * 0.35
      );
      this.scene.add(sprite);
      this.floatingParticles.push({
        sprite,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 0.9,
          0.65 + Math.random() * 0.85,
          (Math.random() - 0.5) * 0.9
        ),
        age: 0,
        maxAge: 1.0 + Math.random() * 0.65
      });
    }
  }

  /**
   * 展开立体折纸绘本：精装封底缓慢平铺，所有折纸建筑、角色、云朵错落弹簧式立起！
   */
  unfoldBook() {
    this.destination = null;
    this.xiaoyu.teleportTo(-.35, .72);
    this.xiaoyu.jumpTimer = 0;
    this.keyInput.x = this.keyInput.y = 0;
    this.rig.select('full');
    this.rig.goalYaw = this.rig.heroYaw;
    this.bookState = 'opening';
    this.unfoldTime = 0;
    this.gesture = null;
    for (const p of this.floatingParticles) p.age = p.maxAge;
    for (const r of this.tapRipples) r.age = r.maxAge;
    this._applyUnfoldPose(0);
    this.rig.frame(0, 0);
    this.canvas.dataset.bookState = 'opening';
    this.lastTime = performance.now();
  }

  _applyUnfoldPose(seconds) {
    const cover = smooth(Math.pow(Math.min(1, seconds / 1.05), 2.35));
    const angle = -(1 - cover) * Math.PI;
    this.leftBookHalf.rotation.z = angle;
    this.leftBookHalf.position.set(.29 * Math.sin(angle), .29 * (1 - Math.cos(angle)), 0);
    this.bookShadow.scale.x = .55 + .45 * cover;
    this.bookShadow.position.x = 1.65 * (1 - cover);
    for (const item of this.popUpHinges) {
      const t = THREE.MathUtils.clamp((seconds - .65 - (item.delay - .12) * 1.7) / .65, 0, 1);
      item.pivot.parent.visible = t > 0;
      item.pivot.rotation.x = (1 - easeOutBackPaper(t)) * Math.PI / 2;
    }
    const t = THREE.MathUtils.clamp((seconds - 1.48) / .48, 0, 1);
    this.xiaoyu.group.visible = t > 0;
    this.xiaoyu.setUnfoldFactor(easeOutBackPaper(t));
    this.stardustPoints.visible = seconds > .75;
    this.canvas.dataset.openingProgress = (seconds / this.unfoldDuration).toFixed(3);
  }

  _bindEvents() {
    window.addEventListener('resize', () => this.resize());
    this.canvas.addEventListener('pointerdown', e => {
      if (this.bookState !== 'open' || this.isPaused || !e.isPrimary || e.button !== 0) return;
      this.gesture = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0, lastX: e.clientX, axis: null };
      this.canvas.setPointerCapture(e.pointerId);
    });
    this.canvas.addEventListener('pointermove', e => {
      const g = this.gesture;
      if (!g || g.id !== e.pointerId) return;
      const dx = e.clientX - g.x, dy = e.clientY - g.y;
      g.moved = Math.max(g.moved, Math.hypot(dx, dy));
      if (!g.axis && Math.max(Math.abs(dx), Math.abs(dy)) > 12) {
        g.axis = Math.abs(dx) > Math.abs(dy) * 1.2 ? 'x' : 'y';
      }
      if (g.axis === 'x') this.rig.goalYaw -= (e.clientX - g.lastX) * .0024;
      g.lastX = e.clientX;
    });
    this.canvas.addEventListener('pointerup', e => {
      const g = this.gesture;
      if (!g || g.id !== e.pointerId) return;
      this.gesture = null;
      if (Math.max(g.moved, Math.hypot(e.clientX-g.x, e.clientY-g.y)) < 10) this._handleTap(e.clientX, e.clientY);
    });
    this.canvas.addEventListener('lostpointercapture', e => {
      if (this.gesture?.id === e.pointerId) this.gesture = null;
    });
  }

  _handleTap(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    this._ndc.set((clientX - rect.left) / rect.width * 2 - 1, 1 - (clientY - rect.top) / rect.height * 2);
    this._raycaster.setFromCamera(this._ndc, this.camera);
    const hits = this._raycaster.intersectObjects([...this.clickableMeshes, ...this.walkablePageMeshes]);
    for (const hit of hits) {
      const id = hit.object.userData.stationId;
      if (id && !this._opaqueAt(hit)) continue;
      const [x, z] = id ? this.approaches[id] : [hit.point.x, hit.point.z];
      this.xiaoyu.setTarget(x, z);
      this.destination = id || null;
      this._spawnTapRipple(x, z);
      break;
    }
  }

  _opaqueAt(hit) {
    const img = hit.object.material.map?.image;
    if (!img || !hit.uv) return true;
    // Cache a tiny alpha mask so transparent cutout corners remain tappable ground.
    if (!hit.object.userData.hitMask) {
      const mask = document.createElement('canvas');
      mask.width = mask.height = 64;
      const ctx = mask.getContext('2d');
      ctx.drawImage(img, 0, 0, 64, 64);
      hit.object.userData.hitMask = ctx.getImageData(0, 0, 64, 64).data;
    }
    const x = Math.min(63, Math.floor(hit.uv.x * 64));
    const y = Math.min(63, Math.floor((1-hit.uv.y) * 64));
    return hit.object.userData.hitMask[(y * 64 + x) * 4 + 3] > 50;
  }

  resize() {
    const width = this.canvas.clientWidth, height = this.canvas.clientHeight;
    const top = document.getElementById('room-hud').getBoundingClientRect().bottom + 10;
    const bottom = height - document.getElementById('room-controls').getBoundingClientRect().top + 10;
    this.rig.resize(width, height, top, bottom);
    this.renderer.setSize(width, height, false);
    this.rig.frame(0, this.bookState === 'open' ? null : this.unfoldTime);
    this.canvas.dataset.bookState = this.bookState;
  }

  start() {
    if (this.rafId !== null) return;
    this.isPaused = false;
    this.lastTime = performance.now();
    const tick = (now) => {
      if (this.isPaused) return;
      this.rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
      const elapsed = Math.max(0, (now - this.lastTime) / 1000);
      this.lastTime = now;
      this._update(dt, elapsed);
      this.renderer.render(this.scene, this.camera);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  pause() {
    this.isPaused = true;
    this.destination = null;
    this.xiaoyu.clearTarget();
    this.keyInput.x = this.keyInput.y = 0;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  resume() {
    if (!this.isPaused) return;
    this.start();
  }

  setKeyInput(x, y) {
    this.keyInput.x = x;
    this.keyInput.y = y;
  }

  setCapeUnlocked(unlocked) {
    this.xiaoyu.setSuperheroMode(unlocked);
    if (unlocked) {
      this._spawnBurstParticles(this.xiaoyu.position, { count: 16, type: 'star' });
    }
  }

  setBrushingCompleted(done) {
    this.brushingCompleted = Boolean(done);
    if (this.toothCastleCard) {
      this.toothCastleCard.frontMat.map = done
        ? this.toothCastleSparkleTex
        : this.toothCastleNormalTex;
      this.toothCastleCard.frontMat.needsUpdate = true;
    }
    if (done) {
      this._spawnBurstParticles(new THREE.Vector3(1.48, 0.65, 0.05), { count: 18, type: 'bubble' });
    }
  }

  triggerJumpWave() {
    this.xiaoyu.triggerJumpWave();
    this._spawnBurstParticles(this.xiaoyu.position, { count: 10, type: 'star' });
  }

  toggleMoonlightMode() {
    this.isMoonlightMode = !this.isMoonlightMode;
    this.themeTarget = this.isMoonlightMode ? 1 : 0;
    if (this.nightlightCard) {
      this.nightlightCard.frontMat.map = this.isMoonlightMode
        ? this.nightlightMoonTex
        : this.nightlightWarmTex;
      this.nightlightCard.frontMat.needsUpdate = true;
    }
    this._spawnBurstParticles(new THREE.Vector3(-1.58, 0.85, -0.14), { count: 12, type: 'star' });
    return this.isMoonlightMode;
  }

  getDebugState() {
    return {
      isPaused: this.isPaused,
      bookState: this.bookState, openingProgress: this.unfoldTime / this.unfoldDuration,
      coverDegrees: 180 + THREE.MathUtils.radToDeg(this.leftBookHalf.rotation.z),
      visibleHinges: this.popUpHinges.filter(h => h.pivot.parent.visible).length,
      cameraPreset: this.rig.preset, cameraAzimuth: this.rig.pose.yaw,
      cameraPolar: this.rig.pose.polar, cameraDistance: this.rig.distance,
      bounds: this.rig.bounds(), walking: Boolean(this.xiaoyu.targetPos),
      destination: this.destination, ripples: this.tapRipples.length, jumping: this.xiaoyu.jumpTimer > 0,
      xiaoyuPos: {
        x: Number(this.xiaoyu.position.x.toFixed(2)),
        y: Number(this.xiaoyu.position.y.toFixed(2)),
        z: Number(this.xiaoyu.position.z.toFixed(2))
      },
      superheroMode: this.xiaoyu.superheroMode,
      pixelRatio: this.renderer.getPixelRatio()
    };
  }

  _update(dt, elapsed) {
    if (this.bookState === 'opening' && this.captureAt !== null && this.unfoldTime >= this.captureAt) return;
    this.elapsed += dt;
    if (this.bookState === 'opening') {
      const previous = this.unfoldTime;
      this.unfoldTime = Math.min(previous + elapsed, this.captureAt ?? this.unfoldDuration, this.unfoldDuration);
      this._applyUnfoldPose(this.unfoldTime);
      for (const beat of [.81, 1.08, 1.37]) {
        if (previous < beat && this.unfoldTime >= beat) {
          this._spawnBurstParticles(new THREE.Vector3(0, .48, (beat - 1) * 4), { count: 8 });
        }
      }
      if (previous < 1.86 && this.unfoldTime >= 1.86) this.xiaoyu.triggerJumpWave();
      if (this.unfoldTime >= this.unfoldDuration) {
        this.bookState = this.canvas.dataset.bookState = 'open';
        this.callbacks.onOpened();
      }
    }
    this.rig.frame(elapsed, this.bookState === 'open' ? null : this.unfoldTime);

    // 2. Smooth theme lighting transition (Warm Desk Lamp <-> Starry Moonlight)
    this.themeBlend += (this.themeTarget - this.themeBlend) * Math.min(1, dt * 3.2);
    const tb = this.themeBlend;
    this.hemiLight.color.setRGB(
      1.0 - tb * 0.34,
      0.96 - tb * 0.22,
      0.90 + tb * 0.10
    );
    this.hemiLight.intensity = 1.48 - tb * 0.45;
    this.keyLight.intensity = 1.32 - tb * 0.72;
    this.fillLight.intensity = 0.56 - tb * 0.24;
    this.moonLight.intensity = 0.08 + tb * 1.15;
    this.nightlightPoint.intensity = 2.0 + tb * 1.85 + Math.sin(this.elapsed * 2.6) * 0.18;
    this.storybookGlowLight.intensity = 1.35 + tb * 1.15 + Math.sin(this.elapsed * 3.1) * 0.18;

    if (this.storybookHalo) {
      this.storybookHalo.material.opacity = 0.44 + tb * 0.28 + Math.sin(this.elapsed * 2.8) * 0.1;
    }
    if (this.nightlightHalo) {
      this.nightlightHalo.material.opacity = 0.36 + tb * 0.34 + Math.sin(this.elapsed * 2.4) * 0.1;
    }

    // 3. Camera-relative manual velocity for Paper-Xiaoyu
    const inX = Math.max(-1, Math.min(1, this.keyInput.x));
    const inY = Math.max(-1, Math.min(1, this.keyInput.y));
    let manualVel = null;
    if (Math.hypot(inX, inY) > 0.05) {
      this.camera.getWorldDirection(this._camDir);
      this._camDir.y = 0;
      if (this._camDir.lengthSq() < 0.0001) this._camDir.set(0, 0, -1);
      this._camDir.normalize();
      this._camRight.crossVectors(this._camDir, this._up).normalize();
      this._tmpVec
        .set(0, 0, 0)
        .addScaledVector(this._camRight, inX)
        .addScaledVector(this._camDir, inY);
      if (this._tmpVec.length() > 1) this._tmpVec.normalize();
      manualVel = this._tmpVec;
    }
    if (manualVel) this.destination = null;
    this.xiaoyu.update(dt, manualVel);
    if (this.destination && !this.xiaoyu.targetPos && !manualVel) {
      const id = this.destination;
      this.destination = null;
      this.callbacks.onStationTrigger(id);
    }

    // 4. Playful Candy Monster paper-tab wobble (gentler & joyful once brushing mini-game is won!)
    for (const m of this.candyMonsterStandees) {
      const wobbleSpeed = this.brushingCompleted ? 2.4 : 4.2;
      const wobbleAmp = this.brushingCompleted ? 0.045 : 0.095;
      const hop = this.brushingCompleted
        ? Math.abs(Math.sin(this.elapsed * 2.2 + m.phase)) * 0.03
        : Math.abs(Math.sin(this.elapsed * 3.8 + m.phase)) * 0.065;
      m.anchor.position.y = m.baseY + hop;
      m.anchor.rotation.z = Math.sin(this.elapsed * wobbleSpeed + m.phase) * wobbleAmp;
    }

    // 5. Floating paper clouds & moon gentle sway
    for (const d of this.floatingPaperDecor) {
      d.holder.position.y = d.baseY + Math.sin(this.elapsed * 1.45 + d.phase) * 0.065;
      d.holder.rotation.z = Math.sin(this.elapsed * 1.1 + d.phase) * 0.035;
    }

    // 6. Ambient stardust & fireflies drifting upward
    const posAttr = this.stardustPoints.geometry.attributes.position;
    for (let i = 0; i < this.stardustMeta.length; i++) {
      const meta = this.stardustMeta[i];
      const y = meta.baseY + ((this.elapsed * meta.speed * 0.45 + meta.phase) % 2.4) * 0.45;
      const x = meta.baseX + Math.sin(this.elapsed * meta.speed + meta.phase) * 0.16;
      const z = meta.baseZ + Math.cos(this.elapsed * meta.speed * 0.8 + meta.phase) * 0.14;
      posAttr.setXYZ(i, x, y, z);
    }
    posAttr.needsUpdate = true;
    this.stardustMat.opacity = 0.33 + tb * 0.38;

    // 7. Tap-to-walk golden star ripples
    for (let i = this.tapRipples.length - 1; i >= 0; i--) {
      const r = this.tapRipples[i];
      r.age += dt;
      const t = r.age / r.maxAge;
      if (t >= 1) {
        this.bookRoot.remove(r.mesh);
        r.mesh.geometry.dispose();
        r.mesh.material.dispose();
        this.tapRipples.splice(i, 1);
      } else {
        const s = 1 + t * 2.4;
        r.mesh.scale.set(s, 1, s);
        r.mesh.material.opacity = (1 - t) * 0.85;
      }
    }

    // 8. Burst sparkle & bubble sprites
    for (let i = this.floatingParticles.length - 1; i >= 0; i--) {
      const p = this.floatingParticles[i];
      p.age += dt;
      const t = p.age / p.maxAge;
      if (t >= 1) {
        this.scene.remove(p.sprite);
        p.sprite.material.dispose();
        this.floatingParticles.splice(i, 1);
      } else {
        p.sprite.position.addScaledVector(p.vel, dt);
        p.vel.y *= 0.985;
        p.sprite.material.opacity = (1 - t) * 0.92;
      }
    }

  }
}
