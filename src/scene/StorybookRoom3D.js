import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { STORY_META } from '../data/storyData.js';
import { XiaoyuCharacter } from './XiaoyuCharacter.js';
import {
  createWoodPlankTexture,
  createWallPaperTexture,
  createBraidedRugTexture,
  createPatchworkQuiltTexture,
  createBearNightlightTexture,
  createClockDialTexture,
  createNightSkyWindowTexture,
  createWallArtTexture,
  createSoftGlowTexture,
  createStardustTexture,
  createSoapBubbleTexture,
  createMusicalNoteTexture,
  createMoonBeamTexture
} from './WatercolorTextures.js';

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
 * 构建带拱形弯曲弧度的 3D 翻开绘本单页几何体，并精准裁剪 UV 贴合真实绘本插画
 */
function createArchedBookPageGeometry(width, height, sideSign, uvRect) {
  const segX = 12;
  const segZ = 4;
  const geo = new THREE.PlaneGeometry(width, height, segX, segZ);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i); // -width/2 .. +width/2
    const pz = pos.getZ(i); // -height/2 .. +height/2
    // t = 0 at spine edge, 1 at outer page edge
    const t = sideSign > 0 ? (px + width / 2) / width : (width / 2 - px) / width;
    // Gentle open-book arch rising from spine and dipping slightly toward outer edge
    const archY = Math.sin(t * Math.PI * 0.88) * 0.068 + t * 0.012;
    pos.setY(i, archY);

    const nx = (px + width / 2) / width;
    const nz = 1 - (pz + height / 2) / height;
    const u = uvRect.u0 + nx * (uvRect.u1 - uvRect.u0);
    const v = uvRect.v0 + nz * (uvRect.v1 - uvRect.v0);
    uv.setXY(i, u, v);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * 晚安小熊 3D 立体可旋转可漫游绘本卧室
 */
export class StorybookRoom3D {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.callbacks = callbacks;

    this.isPaused = false;
    this.isMoonlightMode = false;
    this.isTransitioningToBook = false;
    this.cameraMode = 'orbit'; // 'orbit' | 'follow'
    this.rafId = null;
    this.lastTime = 0;
    this.elapsed = 0;

    // Input state from virtual joystick + keyboard (screen-space x: right, y: forward)
    this.joystickInput = { x: 0, y: 0 };
    this.keyInput = { x: 0, y: 0 };

    // Theme blend (0 = warm amber nightlight, 1 = starry moonlit dream)
    this.themeBlend = 0;
    this.themeTarget = 0;

    // Camera transition state (swoop into storybook or reset view)
    this.cameraAnim = null;
    this.savedCameraPos = new THREE.Vector3();
    this.savedTarget = new THREE.Vector3();

    // Interactive station registry
    this.clickableMeshes = [];
    this.walkableFloorMeshes = [];
    this.stationList = [];
    this.nearestStationId = null;

    // Micro-animation timers
    this.clockWobble = 0;
    this.monsterScatterTimer = 0;
    this.monsterData = [];
    this.floatingParticles = []; // bubbles, notes, footstep puffs, sparkle bursts
    this.tapRipples = [];

    // Reusable math helpers
    this._raycaster = new THREE.Raycaster();
    this._ndc = new THREE.Vector2();
    this._camDir = new THREE.Vector3();
    this._camRight = new THREE.Vector3();
    this._up = new THREE.Vector3(0, 1, 0);
    this._tmpVec = new THREE.Vector3();
    this._pointerDown = { x: 0, y: 0, active: false, moved: 0 };

    this._initRenderer();
    this._initSceneAndLights();
    this._initControls();
    this._initSharedSprites();
    this._buildBedroomDiorama();
    this._buildXiaoyu();
    this._buildAmbientParticles();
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
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }

  _initSceneAndLights() {
    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 60);
    this.defaultCamPos = new THREE.Vector3(-6.2, 5.5, 7.6);
    this.defaultTarget = new THREE.Vector3(0.05, 0.72, -0.05);
    this.camera.position.copy(this.defaultCamPos);

    // Warm storybook watercolor hemisphere light
    this.hemiLight = new THREE.HemisphereLight(0xfff4e0, 0xd8b892, 1.38);
    this.scene.add(this.hemiLight);

    // Soft warm directional key light casting gentle cozy shadows
    this.keyLight = new THREE.DirectionalLight(0xffe7c2, 1.25);
    this.keyLight.position.set(-4.5, 8.2, 5.5);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.width = 1024;
    this.keyLight.shadow.mapSize.height = 1024;
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 24;
    this.keyLight.shadow.camera.left = -5.5;
    this.keyLight.shadow.camera.right = 5.5;
    this.keyLight.shadow.camera.top = 5.5;
    this.keyLight.shadow.camera.bottom = -5.5;
    this.keyLight.shadow.bias = -0.0007;
    this.keyLight.shadow.radius = 3.5;
    this.scene.add(this.keyLight);

    // Warm amber bear nightlight point light on bedside table
    this.bearLampLight = new THREE.PointLight(0xffbe55, 2.6, 7.2, 1.6);
    this.bearLampLight.position.set(-2.48, 1.25, -2.18);
    this.scene.add(this.bearLampLight);

    // Warm golden glow above the open desk storybook (soft so page artwork stays crisp)
    this.bookGlowLight = new THREE.PointLight(0xffd272, 1.15, 4.6, 1.8);
    this.bookGlowLight.position.set(1.98, 1.62, 1.05);
    this.scene.add(this.bookGlowLight);

    // Cool silver-blue moonlight rim from the right-wall window
    this.moonRimLight = new THREE.PointLight(0x9ec8ff, 0.85, 10.5, 1.45);
    this.moonRimLight.position.set(2.45, 2.35, -0.95);
    this.scene.add(this.moonRimLight);

    this.roomRoot = new THREE.Group();
    this.scene.add(this.roomRoot);
  }

  _initControls() {
    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.target.copy(this.defaultTarget);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.075;
    this.controls.enablePan = false;
    this.controls.rotateSpeed = 0.85;
    this.controls.zoomSpeed = 0.85;
    this.controls.minDistance = 4.6;
    this.controls.maxDistance = 15.2;
    this.controls.minPolarAngle = 0.24;
    // Safe polar clamp so camera never dips below floor plane
    this.controls.maxPolarAngle = Math.PI * 0.465;
    // Full 360-degree orbit around the wooden dollhouse diorama!
    this.controls.minAzimuthAngle = -Infinity;
    this.controls.maxAzimuthAngle = Infinity;
    this.controls.update();
  }

  _initSharedSprites() {
    this.stardustTex = createStardustTexture();
    this.bubbleTex = createSoapBubbleTexture();
    this.noteTex = createMusicalNoteTexture();
    this.warmGlowTex = createSoftGlowTexture(
      'rgba(255, 236, 168, 0.94)',
      'rgba(255, 198, 96, 0.38)'
    );
    this.moonGlowTex = createSoftGlowTexture(
      'rgba(235, 245, 255, 0.9)',
      'rgba(148, 194, 255, 0.36)',
      'rgba(148, 194, 255, 0)'
    );
  }

  _registerClickable(object, stationId) {
    object.traverse((child) => {
      if (child.isMesh) {
        child.userData.stationId = stationId;
        this.clickableMeshes.push(child);
      }
    });
  }

  _buildBedroomDiorama() {
    const loader = new THREE.TextureLoader();
    const loadSRGB = (url) => {
      const tex = loader.load(url);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
      return tex;
    };

    const deskBookTex = loadSRGB(STORY_META.deskBookImageUrl);
    const page1Tex = loadSRGB(STORY_META.page1ImageUrl);

    // Procedural watercolor textures
    const floorWoodTex = createWoodPlankTexture({
      baseHex: '#D8A874',
      grainHex: '#B67D47',
      highlightHex: '#EBC69A',
      planks: 8,
      repeatX: 2,
      repeatY: 2
    });
    const furnitureWoodTex = createWoodPlankTexture({
      baseHex: '#CC935B',
      grainHex: '#9E6533',
      highlightHex: '#DFAD79',
      planks: 4
    });
    const exteriorWoodTex = createWoodPlankTexture({
      baseHex: '#EAD7B8',
      grainHex: '#CBB18A',
      highlightHex: '#F7EBCE',
      planks: 6,
      repeatX: 2,
      repeatY: 1
    });
    const wallPaperTex = createWallPaperTexture();
    const rugTex = createBraidedRugTexture();
    const quiltTex = createPatchworkQuiltTexture();

    // Shared matte storybook materials (anti-plastic, high roughness!)
    const woodMat = new THREE.MeshStandardMaterial({
      map: furnitureWoodTex,
      roughness: 0.84,
      metalness: 0.0
    });
    const darkWoodMat = new THREE.MeshStandardMaterial({
      color: 0xa67142,
      roughness: 0.86,
      metalness: 0.0
    });
    const creamMat = new THREE.MeshStandardMaterial({
      color: 0xfbf4e4,
      roughness: 0.92,
      metalness: 0.0
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0xf2e3c8,
      roughness: 0.88,
      metalness: 0.0
    });
    this.wallMat = new THREE.MeshStandardMaterial({
      map: wallPaperTex,
      color: 0xffffff,
      roughness: 0.93,
      metalness: 0.0
    });
    const exteriorWallMat = new THREE.MeshStandardMaterial({
      map: exteriorWoodTex,
      roughness: 0.88,
      metalness: 0.0
    });

    // =========================================================================
    // 1. Beveled Cream Storybook Base Plinth & Honey-Oak Floor + Braided Rug
    //    (Plinth sits cleanly below y = -0.02 so honey-oak planks & braided rug
    //    are 100% visible right at y = 0!)
    // =========================================================================
    const plinthShape = createRoundedRectShape(6.92, 6.92, 0.42);
    const plinthGeo = new THREE.ExtrudeGeometry(plinthShape, {
      depth: 0.34,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.05,
      bevelSegments: 3
    });
    plinthGeo.rotateX(Math.PI / 2);
    const plinthMesh = new THREE.Mesh(plinthGeo, [creamMat, trimMat]);
    // After rotateX(+PI/2), geometry spans y in [-0.39, +0.05]; place at y = -0.07
    // so plinth top sits cleanly at y = -0.02 beneath the wooden plank floor!
    plinthMesh.position.y = -0.07;
    plinthMesh.receiveShadow = true;
    this.roomRoot.add(plinthMesh);

    const floorShape = createRoundedRectShape(6.32, 6.32, 0.24);
    const floorGeo = new THREE.ExtrudeGeometry(floorShape, {
      depth: 0.06,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.012,
      bevelSegments: 2
    });
    floorGeo.rotateX(Math.PI / 2);
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorWoodTex,
      roughness: 0.85,
      metalness: 0.0
    });
    // Normalize top UVs for ExtrudeGeometry floor
    const fPos = floorGeo.attributes.position;
    const fUv = floorGeo.attributes.uv;
    for (let i = 0; i < fPos.count; i++) {
      fUv.setXY(i, (fPos.getX(i) + 3.16) / 6.32, (fPos.getZ(i) + 3.16) / 6.32);
    }
    fUv.needsUpdate = true;

    const floorMesh = new THREE.Mesh(floorGeo, [floorMat, woodMat]);
    // Top face sits cleanly at y = 0.0
    floorMesh.position.y = -0.012;
    floorMesh.receiveShadow = true;
    this.roomRoot.add(floorMesh);
    this.walkableFloorMeshes.push(floorMesh);

    // Cozy braided oval cream rug in the center walking area
    const rugGeo = new THREE.PlaneGeometry(3.55, 2.65);
    rugGeo.rotateX(-Math.PI / 2);
    const rugMat = new THREE.MeshStandardMaterial({
      map: rugTex,
      transparent: true,
      alphaTest: 0.12,
      roughness: 0.95,
      metalness: 0.0
    });
    const rugMesh = new THREE.Mesh(rugGeo, rugMat);
    rugMesh.position.set(-0.22, 0.016, 0.78);
    rugMesh.receiveShadow = true;
    this.roomRoot.add(rugMesh);
    this.walkableFloorMeshes.push(rugMesh);

    // =========================================================================
    // 2. Two Cutaway Dollhouse Walls (Back Wall z=-3.08, Right Wall x=+3.08)
    //    Graceful exterior wood-paneled trim so 360° orbit looks charming!
    // =========================================================================
    const wallH = 3.55;
    const wallT = 0.24;

    // Back wall (z = -3.08)
    const backWallMats = [
      trimMat, // +x
      trimMat, // -x
      trimMat, // +y top
      trimMat, // -y bottom
      this.wallMat, // +z interior
      exteriorWallMat // -z dollhouse back!
    ];
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(6.36, wallH, wallT), backWallMats);
    backWall.position.set(0.06, wallH / 2, -3.08);
    backWall.receiveShadow = true;
    backWall.castShadow = true;
    this.roomRoot.add(backWall);

    // Right wall (x = +3.08)
    const rightWallMats = [
      exteriorWallMat, // +x dollhouse exterior!
      this.wallMat, // -x interior
      trimMat,
      trimMat,
      trimMat,
      trimMat
    ];
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, wallH, 6.36), rightWallMats);
    rightWall.position.set(3.08, wallH / 2, 0.06);
    rightWall.receiveShadow = true;
    rightWall.castShadow = true;
    this.roomRoot.add(rightWall);

    // Interior warm cream wooden baseboards + crown molding
    const backBaseboard = new THREE.Mesh(new THREE.BoxGeometry(6.16, 0.24, 0.06), trimMat);
    backBaseboard.position.set(-0.02, 0.12, -2.94);
    backBaseboard.receiveShadow = true;
    this.roomRoot.add(backBaseboard);

    const rightBaseboard = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 6.16), trimMat);
    rightBaseboard.position.set(2.94, 0.12, -0.02);
    rightBaseboard.receiveShadow = true;
    this.roomRoot.add(rightBaseboard);

    const backCrown = new THREE.Mesh(new THREE.BoxGeometry(6.48, 0.12, 0.34), woodMat);
    backCrown.position.set(0.08, wallH + 0.05, -3.08);
    this.roomRoot.add(backCrown);

    const rightCrown = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 6.48), woodMat);
    rightCrown.position.set(3.08, wallH + 0.05, 0.08);
    this.roomRoot.add(rightCrown);

    // Cute exterior dollhouse wainscoting ribs & little wooden roof corner trim
    for (const bx of [-2.2, -0.7, 0.8, 2.3]) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.1, wallH - 0.18, 0.05), woodMat);
      rib.position.set(bx, wallH / 2, -3.22);
      this.roomRoot.add(rib);
    }
    for (const bz of [-2.1, -0.6, 0.9, 2.3]) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.05, wallH - 0.18, 0.1), woodMat);
      rib.position.set(3.22, wallH / 2, bz);
      this.roomRoot.add(rib);
    }

    // Framed watercolor wall art above the bed
    const frameGroup = new THREE.Group();
    frameGroup.position.set(-1.12, 2.35, -2.93);
    const frameBorder = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.86, 0.05), woodMat);
    frameGroup.add(frameBorder);
    const wallArtMat = new THREE.MeshStandardMaterial({
      map: createWallArtTexture(),
      roughness: 0.9
    });
    const artCanvas = new THREE.Mesh(new THREE.PlaneGeometry(0.90, 0.70), wallArtMat);
    artCanvas.position.z = 0.03;
    frameGroup.add(artCanvas);
    this.roomRoot.add(frameGroup);

    // Warm fairy string lights draped gently across the upper back wall
    this._buildFairyLights();

    // =========================================================================
    // 3. 3D Moonlit Bedroom Window on Right Wall (x = 2.96, y = 2.05, z = -0.95)
    // =========================================================================
    this._buildMoonlitWindow(woodMat, creamMat);

    // =========================================================================
    // 4. STATION 1 & 2: Cozy Honey-Wood Bed + Round Nightstand + 3D Bear Nightlight + Alarm Clock
    // =========================================================================
    this._buildCozyBed(woodMat, creamMat, quiltTex);
    this._buildNightstandLampAndClock(woodMat, darkWoodMat);

    // =========================================================================
    // 5. STATION 3: Glowing Honey-Wood Reading Desk + Open 3D Hardcover Storybook
    // =========================================================================
    this._buildReadingDeskAndBook(woodMat, creamMat, deskBookTex);

    // =========================================================================
    // 6. STATION 4: 3D Wooden Mini Bookshelf (8-page Flip Reader)
    // =========================================================================
    this._buildMiniBookshelf(woodMat, creamMat, page1Tex);

    // =========================================================================
    // 7. STATION 5: 3 Playful 3D Candy Monsters Hide-and-Seek on Rug
    // =========================================================================
    this._buildCandyMonsters();

    // Register furniture collision boxes for Xiaoyu's smooth movement
    this.furnitureObstacles = [
      { minX: -2.08, maxX: -0.16, minZ: -2.92, maxZ: -0.45 }, // Bed
      { minX: -2.94, maxX: -1.96, minZ: -2.72, maxZ: -1.66 }, // Nightstand
      { minX: 0.32, maxX: 2.04, minZ: -2.95, maxZ: -2.18 },   // Bookshelf
      { minX: 1.48, maxX: 2.95, minZ: 0.14, maxZ: 1.98 }      // Reading desk & stool
    ];

    // Register 5 station interaction coordinates & radii
    this.stationList = [
      { id: 'storybook', pos: new THREE.Vector3(1.85, 0.9, 1.05), interactRadius: 1.55 },
      { id: 'nightlight', pos: new THREE.Vector3(-2.52, 0.9, -2.25), interactRadius: 1.55 },
      { id: 'clock', pos: new THREE.Vector3(-2.14, 0.85, -1.88), interactRadius: 1.45 },
      { id: 'monsters', pos: new THREE.Vector3(-1.38, 0.35, 1.52), interactRadius: 1.42 },
      { id: 'bookshelf', pos: new THREE.Vector3(1.18, 0.8, -2.55), interactRadius: 1.55 }
    ];
  }

  _buildFairyLights() {
    this.fairyBulbs = [];
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xfff0b2,
      emissive: 0xffc852,
      emissiveIntensity: 1.35,
      roughness: 0.4
    });
    this.fairyBulbMat = bulbMat;

    const pts = [];
    const count = 9;
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const x = -2.75 + t * 5.4;
      const sag = Math.sin(t * Math.PI) * 0.32;
      const y = 3.24 - sag;
      const z = -2.91;
      pts.push(new THREE.Vector3(x, y, z));

      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 10), bulbMat);
      bulb.position.set(x, y - 0.04, z + 0.02);
      this.roomRoot.add(bulb);
      this.fairyBulbs.push(bulb);
    }

    const curve = new THREE.CatmullRomCurve3(pts);
    const cordGeo = new THREE.TubeGeometry(curve, 24, 0.011, 6, false);
    const cordMat = new THREE.MeshStandardMaterial({ color: 0x8f6b47, roughness: 0.9 });
    this.roomRoot.add(new THREE.Mesh(cordGeo, cordMat));
  }

  _buildMoonlitWindow(woodMat, creamMat) {
    const winGroup = new THREE.Group();
    winGroup.position.set(2.95, 2.02, -0.92);
    winGroup.rotation.y = -Math.PI / 2;

    const winW = 1.62;
    const winH = 1.72;

    // Night sky windowpane recessed slightly into the right wall
    this.windowSkyMat = new THREE.MeshStandardMaterial({
      map: createNightSkyWindowTexture(),
      emissive: new THREE.Color(0x3a528a),
      emissiveIntensity: 0.48,
      roughness: 0.78
    });
    const skyPane = new THREE.Mesh(new THREE.PlaneGeometry(winW - 0.14, winH - 0.14), this.windowSkyMat);
    skyPane.position.z = 0.015;
    winGroup.add(skyPane);

    // 3D Glowing Crescent Moon inside window
    const moonShape = new THREE.Shape();
    moonShape.absarc(0, 0, 0.22, 0.42, Math.PI * 1.92, false);
    moonShape.absarc(0.11, 0.06, 0.18, Math.PI * 1.78, 0.56, true);
    const moonGeo = new THREE.ExtrudeGeometry(moonShape, { depth: 0.04, bevelEnabled: false });
    this.moonMat = new THREE.MeshStandardMaterial({
      color: 0xfff2b0,
      emissive: 0xffdf78,
      emissiveIntensity: 1.05,
      roughness: 0.4
    });
    this.crescentMoon = new THREE.Mesh(moonGeo, this.moonMat);
    this.crescentMoon.position.set(0.24, 0.34, 0.03);
    winGroup.add(this.crescentMoon);

    // Moon soft glow sprite
    this.moonGlowSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.moonGlowTex,
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    this.moonGlowSprite.position.set(0.26, 0.36, 0.08);
    this.moonGlowSprite.scale.set(1.25, 1.25, 1);
    winGroup.add(this.moonGlowSprite);

    // Honey-oak window frame (top, bottom sill, left, right, center crossbars)
    const barThick = 0.09;
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.1, barThick, 0.14), woodMat);
    topBar.position.set(0, winH / 2, 0.05);
    winGroup.add(topBar);

    const sill = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.24, 0.11, 0.22), woodMat);
    sill.position.set(0, -winH / 2, 0.09);
    sill.castShadow = true;
    winGroup.add(sill);

    for (const side of [-1, 1]) {
      const stile = new THREE.Mesh(new THREE.BoxGeometry(barThick, winH, 0.14), woodMat);
      stile.position.set(side * (winW / 2), 0, 0.05);
      winGroup.add(stile);
    }
    const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.05, winH - 0.12, 0.08), woodMat);
    mullionV.position.set(0, 0, 0.06);
    winGroup.add(mullionV);
    const mullionH = new THREE.Mesh(new THREE.BoxGeometry(winW - 0.12, 0.05, 0.08), woodMat);
    mullionH.position.set(0, -0.05, 0.06);
    winGroup.add(mullionH);

    // Curtain rod + soft watercolor cream curtains on left & right edges
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, winW + 0.56, 12), woodMat);
    rod.rotation.z = Math.PI / 2;
    rod.position.set(0, winH / 2 + 0.14, 0.14);
    winGroup.add(rod);

    const curtainMat = new THREE.MeshStandardMaterial({
      color: 0xfdf5e6,
      roughness: 0.94,
      metalness: 0.0
    });
    for (const side of [-1, 1]) {
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 10), woodMat);
      finial.position.set(side * (winW / 2 + 0.29), winH / 2 + 0.14, 0.14);
      winGroup.add(finial);

      const curtain = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, winH + 0.28, 12), curtainMat);
      curtain.scale.set(1.05, 1, 0.42);
      curtain.position.set(side * (winW / 2 + 0.04), -0.02, 0.15);
      curtain.rotation.z = side * 0.05;
      curtain.castShadow = true;
      winGroup.add(curtain);
    }

    // Soft feathered diagonal moonlight beam falling from window onto floor
    this.moonBeamMat = new THREE.MeshBasicMaterial({
      map: createMoonBeamTexture(),
      color: 0xd4e6ff,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(1.72, 3.6), this.moonBeamMat);
    beam.position.set(0, -0.78, 1.25);
    beam.rotation.x = -0.62;
    winGroup.add(beam);

    this.roomRoot.add(winGroup);
  }

  _buildCozyBed(woodMat, creamMat, quiltTex) {
    const bed = new THREE.Group();
    bed.position.set(-1.12, 0, -1.72);

    const bedW = 1.82;
    const bedL = 2.26;

    // Base wooden frame rails
    const frame = new THREE.Mesh(new THREE.BoxGeometry(bedW, 0.28, bedL), woodMat);
    frame.position.y = 0.34;
    frame.castShadow = true;
    frame.receiveShadow = true;
    bed.add(frame);

    // 4 Corner posts + signature storybook wooden ball finials!
    const postSpecs = [
      { x: -bedW / 2 + 0.07, z: -bedL / 2 + 0.07, h: 1.48 },
      { x: bedW / 2 - 0.07, z: -bedL / 2 + 0.07, h: 1.48 },
      { x: -bedW / 2 + 0.07, z: bedL / 2 - 0.07, h: 0.92 },
      { x: bedW / 2 - 0.07, z: bedL / 2 - 0.07, h: 0.92 }
    ];
    for (const p of postSpecs) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.074, p.h, 14), woodMat);
      post.position.set(p.x, p.h / 2, p.z);
      post.castShadow = true;
      bed.add(post);

      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 14), woodMat);
      ball.position.set(p.x, p.h + 0.07, p.z);
      ball.castShadow = true;
      bed.add(ball);
    }

    // Arched headboard panel
    const headArchShape = new THREE.Shape();
    headArchShape.moveTo(-bedW / 2 + 0.07, 0);
    headArchShape.lineTo(bedW / 2 - 0.07, 0);
    headArchShape.lineTo(bedW / 2 - 0.07, 0.92);
    headArchShape.quadraticCurveTo(0, 1.32, -bedW / 2 + 0.07, 0.92);
    headArchShape.closePath();
    const headGeo = new THREE.ExtrudeGeometry(headArchShape, {
      depth: 0.09,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 2
    });
    const headboard = new THREE.Mesh(headGeo, woodMat);
    headboard.position.set(0, 0.34, -bedL / 2 + 0.03);
    headboard.castShadow = true;
    headboard.receiveShadow = true;
    bed.add(headboard);

    // Lower footboard panel
    const footboard = new THREE.Mesh(new THREE.BoxGeometry(bedW - 0.14, 0.44, 0.08), woodMat);
    footboard.position.set(0, 0.58, bedL / 2 - 0.07);
    footboard.castShadow = true;
    bed.add(footboard);

    // Soft cream mattress
    const mattress = new THREE.Mesh(new THREE.BoxGeometry(bedW - 0.12, 0.24, bedL - 0.16), creamMat);
    mattress.position.set(0, 0.54, 0);
    mattress.receiveShadow = true;
    bed.add(mattress);

    // Fluffy pillow
    const pillow = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 16), creamMat);
    pillow.scale.set(1.52, 0.42, 0.85);
    pillow.position.set(0, 0.75, -0.68);
    pillow.rotation.x = 0.14;
    pillow.castShadow = true;
    pillow.receiveShadow = true;
    bed.add(pillow);

    // Folded cream top sheet edge
    const sheetFold = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, bedW - 0.08, 16), creamMat);
    sheetFold.rotation.z = Math.PI / 2;
    sheetFold.position.set(0, 0.69, -0.25);
    sheetFold.scale.set(1, 1, 1.15);
    sheetFold.castShadow = true;
    bed.add(sheetFold);

    // Blue & yellow dinosaur patchwork quilt draped cozily across the bed!
    const quiltMat = new THREE.MeshStandardMaterial({
      map: quiltTex,
      roughness: 0.92,
      metalness: 0.0
    });
    const quilt = new THREE.Mesh(new THREE.BoxGeometry(bedW - 0.02, 0.18, 1.38), quiltMat);
    quilt.position.set(0, 0.67, 0.36);
    quilt.castShadow = true;
    quilt.receiveShadow = true;
    bed.add(quilt);

    // Soft rounded side overhang of quilt
    for (const side of [-1, 1]) {
      const drape = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.28, 1.32), quiltMat);
      drape.position.set(side * (bedW / 2 - 0.01), 0.56, 0.36);
      drape.castShadow = true;
      bed.add(drape);
    }

    this.roomRoot.add(bed);
  }

  _buildNightstandLampAndClock(woodMat, darkWoodMat) {
    // Round honey-wood nightstand beside bed headboard
    const tableGroup = new THREE.Group();
    tableGroup.position.set(-2.42, 0, -2.14);

    const topDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.46, 0.07, 24), woodMat);
    topDisc.position.y = 0.68;
    topDisc.castShadow = true;
    topDisc.receiveShadow = true;
    tableGroup.add(topDisc);

    // Three tapered wooden legs
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.35;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.03, 0.68, 12), woodMat);
      leg.position.set(Math.cos(a) * 0.31, 0.34, Math.sin(a) * 0.31);
      leg.rotation.z = -Math.cos(a) * 0.07;
      leg.rotation.x = Math.sin(a) * 0.07;
      leg.castShadow = true;
      tableGroup.add(leg);
    }
    this.roomRoot.add(tableGroup);

    // -------------------------------------------------------------------------
    // STATION: 3D Glowing Bear Nightlight ('nightlight')
    // -------------------------------------------------------------------------
    this.bearLampGroup = new THREE.Group();
    this.bearLampGroup.position.set(-2.55, 0.72, -2.26);
    this.bearLampGroup.rotation.y = 0.55;

    const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.20, 0.05, 20), darkWoodMat);
    lampBase.position.y = 0.025;
    lampBase.castShadow = true;
    this.bearLampGroup.add(lampBase);

    const bearTex = createBearNightlightTexture();
    this.bearLampMat = new THREE.MeshStandardMaterial({
      map: bearTex,
      emissive: new THREE.Color(0xffbe52),
      emissiveIntensity: 0.62,
      roughness: 0.72,
      metalness: 0.0
    });
    const bearBody = new THREE.Mesh(new THREE.SphereGeometry(0.175, 22, 18), this.bearLampMat);
    bearBody.scale.set(1.0, 1.24, 0.94);
    bearBody.position.y = 0.23;
    bearBody.rotation.y = -Math.PI / 2;
    bearBody.castShadow = true;
    this.bearLampGroup.add(bearBody);

    // Cute round glowing bear ears
    const bearEarMat = new THREE.MeshStandardMaterial({
      color: 0xffe48f,
      emissive: new THREE.Color(0xffbd4f),
      emissiveIntensity: 0.55,
      roughness: 0.75
    });
    this.bearEarMat = bearEarMat;
    for (const dir of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.055, 14, 12), bearEarMat);
      ear.position.set(dir * 0.115, 0.415, 0.01);
      this.bearLampGroup.add(ear);
    }

    // Warm soft halo sprite around the bear nightlight
    this.lampHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.warmGlowTex,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    this.lampHalo.position.set(0, 0.26, 0);
    this.lampHalo.scale.set(1.15, 1.15, 1);
    this.bearLampGroup.add(this.lampHalo);

    this._registerClickable(this.bearLampGroup, 'nightlight');
    this.roomRoot.add(this.bearLampGroup);

    // -------------------------------------------------------------------------
    // STATION: 3D Wooden Alarm Clock ('clock')
    // -------------------------------------------------------------------------
    this.clockGroup = new THREE.Group();
    this.clockGroup.position.set(-2.16, 0.72, -1.90);
    this.clockGroup.rotation.y = 0.42;

    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xf2c15a,
      roughness: 0.42,
      metalness: 0.22
    });

    // Little clock feet
    for (const dir of [-1, 1]) {
      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), darkWoodMat);
      foot.position.set(dir * 0.095, 0.032, 0);
      this.clockGroup.add(foot);
    }

    // Round wooden clock casing
    const casing = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.155, 0.10, 24), woodMat);
    casing.rotation.x = Math.PI / 2;
    casing.position.y = 0.175;
    casing.castShadow = true;
    this.clockGroup.add(casing);

    // Cream 8:30 clock dial
    const dialMat = new THREE.MeshStandardMaterial({
      map: createClockDialTexture(),
      roughness: 0.84
    });
    const dial = new THREE.Mesh(new THREE.CircleGeometry(0.128, 24), dialMat);
    dial.position.set(0, 0.175, 0.053);
    this.clockGroup.add(dial);

    // Twin brass alarm bells on top
    for (const dir of [-1, 1]) {
      const bell = new THREE.Mesh(
        new THREE.SphereGeometry(0.058, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6),
        brassMat
      );
      bell.position.set(dir * 0.11, 0.31, 0);
      bell.rotation.z = -dir * 0.45;
      this.clockGroup.add(bell);
    }
    // Tiny bell hammer
    const hammer = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.06, 8), brassMat);
    hammer.position.set(0, 0.34, 0);
    this.clockGroup.add(hammer);

    this._registerClickable(this.clockGroup, 'clock');
    this.roomRoot.add(this.clockGroup);
  }

  _buildReadingDeskAndBook(woodMat, creamMat, deskBookTex) {
    const deskGroup = new THREE.Group();
    deskGroup.position.set(2.22, 0, 1.05);
    deskGroup.rotation.y = -Math.PI / 2; // Front faces -X toward the center rug!

    // Desk top with rounded feel
    const deskTop = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.09, 0.94), woodMat);
    deskTop.position.y = 0.78;
    deskTop.castShadow = true;
    deskTop.receiveShadow = true;
    deskGroup.add(deskTop);

    // Warm desk apron drawer under tabletop
    const apron = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.16, 0.78), woodMat);
    apron.position.y = 0.66;
    apron.castShadow = true;
    deskGroup.add(apron);

    // Drawer brass knob
    const knob = new THREE.Mesh(
      new THREE.SphereGeometry(0.032, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xf2c25f, roughness: 0.45, metalness: 0.15 })
    );
    knob.position.set(0, 0.66, 0.41);
    deskGroup.add(knob);

    // 4 Rounded wooden legs
    for (const sx of [-0.72, 0.72]) {
      for (const sz of [-0.36, 0.36]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.036, 0.76, 12), woodMat);
        leg.position.set(sx, 0.38, sz);
        leg.castShadow = true;
        deskGroup.add(leg);
      }
    }

    // Matching cute little wooden stool tucked slightly beside the desk
    const stool = new THREE.Group();
    stool.position.set(0.05, 0, 0.66);
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.23, 0.06, 20), woodMat);
    seat.position.y = 0.42;
    seat.castShadow = true;
    stool.add(seat);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const sLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.022, 0.42, 10), woodMat);
      sLeg.position.set(Math.cos(a) * 0.14, 0.21, Math.sin(a) * 0.14);
      sLeg.castShadow = true;
      stool.add(sLeg);
    }
    deskGroup.add(stool);

    // -------------------------------------------------------------------------
    // Open 3D Hardcover Glowing Storybook on the Desk ('storybook' station)
    // -------------------------------------------------------------------------
    this.openBookGroup = new THREE.Group();
    this.openBookGroup.position.set(0, 0.84, 0.04);
    this.openBookGroup.rotation.y = 0.08;

    const coverMat = new THREE.MeshStandardMaterial({
      color: 0x7cb1d4,
      roughness: 0.82,
      metalness: 0.02
    });
    const goldEdgeMat = new THREE.MeshStandardMaterial({
      color: 0xf4c762,
      roughness: 0.55,
      metalness: 0.12
    });

    // Hardcover base boards (left + right + spine)
    const leftBoard = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.03, 0.60), [goldEdgeMat, coverMat, coverMat, coverMat, coverMat, coverMat]);
    leftBoard.position.set(-0.23, 0.015, 0);
    leftBoard.rotation.z = -0.05;
    leftBoard.castShadow = true;
    this.openBookGroup.add(leftBoard);

    const rightBoard = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.03, 0.60), [coverMat, goldEdgeMat, coverMat, coverMat, coverMat, coverMat]);
    rightBoard.position.set(0.23, 0.015, 0);
    rightBoard.rotation.z = 0.05;
    rightBoard.castShadow = true;
    this.openBookGroup.add(rightBoard);

    // Thick cream paper page blocks underneath arched top sheets
    const leftStack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.055, 0.54), creamMat);
    leftStack.position.set(-0.215, 0.048, 0);
    leftStack.rotation.z = -0.05;
    this.openBookGroup.add(leftStack);

    const rightStack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.055, 0.54), creamMat);
    rightStack.position.set(0.215, 0.048, 0);
    rightStack.rotation.z = 0.05;
    this.openBookGroup.add(rightStack);

    // Gently arched top left & right illustrated pages using desk_storybook.jpg!
    const pageMat = new THREE.MeshStandardMaterial({
      map: deskBookTex,
      roughness: 0.84,
      metalness: 0.0,
      emissive: new THREE.Color(0xffe19c),
      emissiveIntensity: 0.08
    });
    this.openBookPageMat = pageMat;

    const leftPageGeo = createArchedBookPageGeometry(0.42, 0.53, -1, { u0: 0.11, u1: 0.50, v0: 0.19, v1: 0.51 });
    const leftPage = new THREE.Mesh(leftPageGeo, pageMat);
    leftPage.position.set(-0.21, 0.072, 0);
    this.openBookGroup.add(leftPage);

    const rightPageGeo = createArchedBookPageGeometry(0.42, 0.53, 1, { u0: 0.50, u1: 0.90, v0: 0.19, v1: 0.51 });
    const rightPage = new THREE.Mesh(rightPageGeo, pageMat);
    rightPage.position.set(0.21, 0.072, 0);
    this.openBookGroup.add(rightPage);

    // Warm golden magic halo hovering gently above the open storybook
    this.bookAura = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.warmGlowTex,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    this.bookAura.position.set(0, 0.44, 0);
    this.bookAura.scale.set(1.25, 1.15, 1);
    this.openBookGroup.add(this.bookAura);

    // Subtle rising soap bubbles hovering right above the magical open book
    this.bookHoverBubbles = [];
    for (let i = 0; i < 4; i++) {
      const b = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.bubbleTex,
          transparent: true,
          opacity: 0.85,
          depthWrite: false
        })
      );
      const s = 0.13 + (i % 3) * 0.045;
      b.scale.set(s, s, 1);
      b.userData.seed = i * 1.65;
      b.userData.radius = 0.16 + (i % 2) * 0.12;
      this.openBookGroup.add(b);
      this.bookHoverBubbles.push(b);
    }

    deskGroup.add(this.openBookGroup);
    this._registerClickable(deskGroup, 'storybook');
    this.roomRoot.add(deskGroup);
    this.deskGroup = deskGroup;
  }

  _buildMiniBookshelf(woodMat, creamMat, page1Tex) {
    const shelf = new THREE.Group();
    shelf.position.set(1.18, 0, -2.58);

    const w = 1.56;
    const h = 1.24;
    const d = 0.52;

    // Side panels, top, middle shelf, bottom base, back board
    for (const side of [-1, 1]) {
      const sidePanel = new THREE.Mesh(new THREE.BoxGeometry(0.08, h, d), woodMat);
      sidePanel.position.set(side * (w / 2 - 0.04), h / 2, 0);
      sidePanel.castShadow = true;
      sidePanel.receiveShadow = true;
      shelf.add(sidePanel);
    }
    const backPanel = new THREE.Mesh(new THREE.BoxGeometry(w - 0.08, h - 0.06, 0.05), creamMat);
    backPanel.position.set(0, h / 2, -d / 2 + 0.03);
    shelf.add(backPanel);

    for (const sy of [0.1, 0.64, h - 0.04]) {
      const board = new THREE.Mesh(new THREE.BoxGeometry(w, 0.07, d), woodMat);
      board.position.set(0, sy, 0);
      board.castShadow = true;
      board.receiveShadow = true;
      shelf.add(board);
    }

    // Colorful pastel picture books stocked neatly across lower & upper shelves
    const pastelColors = [0xf2a69c, 0xf6cf74, 0x9ac8e6, 0xa8d4a2, 0xc9b0e0, 0xf7b97c, 0x89c4d8];
    let bx = -0.58;
    for (let i = 0; i < 8; i++) {
      const bw = 0.085 + (i % 3) * 0.02;
      const bh = 0.34 + (i % 3) * 0.06;
      const mat = new THREE.MeshStandardMaterial({
        color: pastelColors[i % pastelColors.length],
        roughness: 0.86
      });
      const bk = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.34), mat);
      bk.position.set(bx, 0.14 + bh / 2, 0.02);
      if (i === 7) bk.rotation.z = -0.18;
      bk.castShadow = true;
      shelf.add(bk);
      bx += bw + 0.026;
    }

    // Upper shelf books on the left half
    let ux = -0.56;
    for (let i = 0; i < 5; i++) {
      const bw = 0.085;
      const bh = 0.36 + (i % 2) * 0.05;
      const mat = new THREE.MeshStandardMaterial({
        color: pastelColors[(i + 2) % pastelColors.length],
        roughness: 0.86
      });
      const bk = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.32), mat);
      bk.position.set(ux, 0.68 + bh / 2, 0.02);
      bk.castShadow = true;
      shelf.add(bk);
      ux += bw + 0.024;
    }

    // Featured display storybook easel on top of the mini bookshelf featuring page_01.jpg!
    const displayGroup = new THREE.Group();
    displayGroup.position.set(0.24, h + 0.27, 0.02);
    displayGroup.rotation.x = -0.18;
    displayGroup.rotation.y = -0.15;

    const coverMat = new THREE.MeshStandardMaterial({
      map: page1Tex,
      roughness: 0.82
    });
    const displayBook = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.06), [
      creamMat, creamMat, creamMat, creamMat, coverMat, woodMat
    ]);
    displayBook.castShadow = true;
    displayGroup.add(displayBook);
    shelf.add(displayGroup);

    // Cute little pastel wooden star toy next to the display book
    const toyBlock = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.18, 0.18),
      new THREE.MeshStandardMaterial({ color: 0xf7cf72, roughness: 0.85 })
    );
    toyBlock.position.set(-0.42, h + 0.09, 0.04);
    toyBlock.rotation.y = 0.35;
    toyBlock.castShadow = true;
    shelf.add(toyBlock);

    this._registerClickable(shelf, 'bookshelf');
    this.roomRoot.add(shelf);
    this.bookshelfGroup = shelf;
  }

  _buildCandyMonsters() {
    this.monstersRoot = new THREE.Group();
    this.monstersRoot.position.set(-1.38, 0, 1.52);

    const specs = [
      {
        name: 'strawberry',
        color: 0xec7c8a,
        offset: new THREE.Vector3(-0.38, 0, 0.08),
        scale: 1.0,
        rotY: 0.45,
        phase: 0
      },
      {
        name: 'lemon',
        color: 0xf6d448,
        offset: new THREE.Vector3(0.04, 0, -0.22),
        scale: 0.94,
        rotY: 0.15,
        phase: 2.1
      },
      {
        name: 'grape',
        color: 0x9571b8,
        offset: new THREE.Vector3(0.40, 0, 0.14),
        scale: 1.02,
        rotY: -0.35,
        phase: 4.2
      }
    ];

    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 });
    const pupilMat = new THREE.MeshStandardMaterial({ color: 0x261a14, roughness: 0.3 });
    const mouthMat = new THREE.MeshStandardMaterial({ color: 0x7d2b35, roughness: 0.65 });
    const blushMat = new THREE.MeshStandardMaterial({ color: 0xf599a0, roughness: 0.85 });

    for (const spec of specs) {
      const m = new THREE.Group();
      m.position.copy(spec.offset);
      m.rotation.y = spec.rotY;
      m.scale.setScalar(spec.scale);

      const jellyMat = new THREE.MeshStandardMaterial({
        color: spec.color,
        roughness: 0.58,
        metalness: 0.02
      });

      // Plump jelly dome body (rounded teardrop blob)
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.19, 20, 16), jellyMat);
      body.scale.set(1.04, 1.06, 0.96);
      body.position.y = 0.21;
      body.castShadow = true;
      m.add(body);

      // Cute wavy jelly skirt bumps around bottom
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2;
        const bump = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), jellyMat);
        bump.position.set(Math.cos(a) * 0.145, 0.11, Math.sin(a) * 0.13);
        m.add(bump);
      }

      // Stubby playful arms & little feet
      for (const dir of [-1, 1]) {
        const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.06, 6, 10), jellyMat);
        arm.position.set(dir * 0.20, 0.21, 0.02);
        arm.rotation.z = dir * 1.15;
        m.add(arm);

        const foot = new THREE.Mesh(new THREE.SphereGeometry(0.046, 10, 8), jellyMat);
        foot.position.set(dir * 0.075, 0.045, 0.02);
        m.add(foot);

        // Big glossy cute eyes
        const eyeWhite = new THREE.Mesh(new THREE.SphereGeometry(0.044, 12, 10), whiteMat);
        eyeWhite.position.set(dir * 0.062, 0.25, 0.16);
        m.add(eyeWhite);

        const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), pupilMat);
        pupil.position.set(dir * 0.062, 0.25, 0.195);
        m.add(pupil);

        const blush = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), blushMat);
        blush.scale.set(1.2, 0.65, 0.5);
        blush.position.set(dir * 0.105, 0.205, 0.162);
        m.add(blush);
      }

      // Cheerful cheeky mouth
      const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.034, 10, 8), mouthMat);
      mouth.scale.set(1.3, 0.72, 0.5);
      mouth.position.set(0, 0.18, 0.175);
      m.add(mouth);

      this.monstersRoot.add(m);
      this.monsterData.push({
        group: m,
        baseOffset: spec.offset.clone(),
        baseRotY: spec.rotY,
        phase: spec.phase,
        scatterDir: new THREE.Vector2(spec.offset.x * 2.1 + (spec.name === 'lemon' ? 0.15 : 0), spec.offset.z * 2.1 + 0.35).normalize()
      });
    }

    // Invisible soft click dome around all 3 monsters for effortless tapping on phones
    const hitDome = new THREE.Mesh(
      new THREE.CylinderGeometry(0.66, 0.66, 0.55, 16),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    hitDome.position.y = 0.28;
    this.monstersRoot.add(hitDome);

    this._registerClickable(this.monstersRoot, 'monsters');
    this.roomRoot.add(this.monstersRoot);
  }

  _buildXiaoyu() {
    this.xiaoyu = new XiaoyuCharacter({
      onFootstep: (pos) => this._spawnFootstepDust(pos),
      onWaveSparkle: (pos) => this._spawnToothbrushSparkles(pos)
    });
    this.xiaoyu.setObstacles(this.furnitureObstacles);
    this.roomRoot.add(this.xiaoyu.group);
  }

  _buildAmbientParticles() {
    const count = window.innerWidth < 600 ? 64 : 105;
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 6.4;
      positions[i * 3 + 1] = 0.45 + Math.random() * 3.4;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 6.4;
      seeds[i] = Math.random() * Math.PI * 2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.stardustBase = positions.slice();
    this.stardustSeeds = seeds;

    this.stardustMat = new THREE.PointsMaterial({
      map: this.stardustTex,
      size: 0.22,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      color: new THREE.Color(0xffe192)
    });
    this.stardust = new THREE.Points(geo, this.stardustMat);
    this.roomRoot.add(this.stardust);
  }

  _spawnTapRipple(x, z) {
    const ringGeo = new THREE.RingGeometry(0.10, 0.16, 24);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffd166,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.set(x, 0.025, z);
    this.roomRoot.add(ring);
    this.tapRipples.push({ mesh: ring, age: 0, maxAge: 0.75 });
  }

  _spawnFootstepDust(pos) {
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.warmGlowTex,
        transparent: true,
        opacity: 0.42,
        depthWrite: false
      })
    );
    sprite.position.copy(pos);
    sprite.scale.setScalar(0.16);
    this.roomRoot.add(sprite);
    this.floatingParticles.push({
      sprite,
      vel: new THREE.Vector3((Math.random() - 0.5) * 0.22, 0.35 + Math.random() * 0.15, (Math.random() - 0.5) * 0.22),
      age: 0,
      maxAge: 0.45,
      baseScale: 0.16,
      growRate: 0.35
    });
  }

  _spawnToothbrushSparkles(pos) {
    for (let i = 0; i < 8; i++) {
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.stardustTex,
          transparent: true,
          opacity: 0.95,
          depthWrite: false,
          blending: THREE.AdditiveBlending
        })
      );
      sprite.position.copy(pos);
      const s = 0.16 + Math.random() * 0.12;
      sprite.scale.setScalar(s);
      this.roomRoot.add(sprite);
      const a = (i / 8) * Math.PI * 2 + Math.random() * 0.4;
      this.floatingParticles.push({
        sprite,
        vel: new THREE.Vector3(Math.cos(a) * 0.8, 0.75 + Math.random() * 0.55, Math.sin(a) * 0.8),
        age: 0,
        maxAge: 0.85,
        baseScale: s,
        growRate: -0.1
      });
    }
  }

  spawnSoapBubbles(origin, count = 16) {
    for (let i = 0; i < count; i++) {
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.bubbleTex,
          transparent: true,
          opacity: 0.92,
          depthWrite: false
        })
      );
      sprite.position.set(
        origin.x + (Math.random() - 0.5) * 0.95,
        origin.y + 0.15 + Math.random() * 0.35,
        origin.z + (Math.random() - 0.5) * 0.95
      );
      const s = 0.14 + Math.random() * 0.18;
      sprite.scale.setScalar(s);
      this.roomRoot.add(sprite);
      this.floatingParticles.push({
        sprite,
        vel: new THREE.Vector3((Math.random() - 0.5) * 0.55, 0.65 + Math.random() * 0.65, (Math.random() - 0.5) * 0.55),
        age: 0,
        maxAge: 1.55 + Math.random() * 0.75,
        baseScale: s,
        growRate: 0.12,
        wobble: 2.2 + Math.random() * 2
      });
    }
  }

  spawnMusicalNotes(origin, count = 6) {
    for (let i = 0; i < count; i++) {
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.noteTex,
          transparent: true,
          opacity: 0.95,
          depthWrite: false
        })
      );
      sprite.position.set(
        origin.x + (Math.random() - 0.5) * 0.35,
        origin.y + 0.32,
        origin.z + (Math.random() - 0.5) * 0.35
      );
      const s = 0.22 + Math.random() * 0.08;
      sprite.scale.setScalar(s);
      this.roomRoot.add(sprite);
      this.floatingParticles.push({
        sprite,
        vel: new THREE.Vector3((Math.random() - 0.5) * 0.45, 0.72 + Math.random() * 0.35, (Math.random() - 0.5) * 0.45),
        age: 0,
        maxAge: 1.35 + Math.random() * 0.35,
        baseScale: s,
        growRate: 0.06,
        wobble: 3.5
      });
    }
  }

  _bindEvents() {
    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);

    this._onPointerDown = (e) => {
      if (this.isPaused || this.isTransitioningToBook) return;
      this._pointerDown.active = true;
      this._pointerDown.x = e.clientX;
      this._pointerDown.y = e.clientY;
      this._pointerDown.moved = 0;
    };

    this._onPointerMove = (e) => {
      if (this.isPaused || this.isTransitioningToBook) return;
      if (this._pointerDown.active) {
        this._pointerDown.moved = Math.hypot(
          e.clientX - this._pointerDown.x,
          e.clientY - this._pointerDown.y
        );
      } else if (e.pointerType === 'mouse') {
        const hitStation = this._raycastStation(e.clientX, e.clientY);
        this.canvas.style.cursor = hitStation ? 'pointer' : 'grab';
      }
    };

    this._onPointerUp = (e) => {
      if (!this._pointerDown.active) return;
      this._pointerDown.active = false;
      if (this.isPaused || this.isTransitioningToBook) return;

      // Only treat crisp taps (< 10px drag) as 3D object clicks or tap-to-walk;
      // longer drags are handled smoothly by OrbitControls!
      if (this._pointerDown.moved < 10) {
        const hitStation = this._raycastStation(e.clientX, e.clientY);
        if (hitStation) {
          const st = this.stationList.find((s) => s.id === hitStation);
          if (st) this.xiaoyu.faceToward(st.pos.x, st.pos.z);
          if (this.callbacks.onStationTrigger) {
            this.callbacks.onStationTrigger(hitStation);
          }
          return;
        }

        // Tap-to-walk on bedroom floor or braided rug!
        const floorPt = this._raycastFloor(e.clientX, e.clientY);
        if (floorPt) {
          this.xiaoyu.setWalkTarget(floorPt.x, floorPt.z);
          this._spawnTapRipple(floorPt.x, floorPt.z);
        }
      }
    };

    this.canvas.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('pointercancel', this._onPointerUp);
  }

  _setNdc(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    this._ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this._ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  }

  _raycastStation(clientX, clientY) {
    this._setNdc(clientX, clientY);
    this._raycaster.setFromCamera(this._ndc, this.camera);
    const hits = this._raycaster.intersectObjects(this.clickableMeshes, false);
    if (hits.length > 0) {
      return hits[0].object.userData.stationId || null;
    }
    return null;
  }

  _raycastFloor(clientX, clientY) {
    this._setNdc(clientX, clientY);
    this._raycaster.setFromCamera(this._ndc, this.camera);
    const hits = this._raycaster.intersectObjects(this.walkableFloorMeshes, false);
    if (hits.length > 0) {
      return hits[0].point;
    }
    return null;
  }

  setJoystickInput(x, y) {
    this.joystickInput.x = x;
    this.joystickInput.y = y;
  }

  setKeyInput(x, y) {
    this.keyInput.x = x;
    this.keyInput.y = y;
  }

  setCameraMode(mode) {
    this.cameraMode = mode === 'follow' ? 'follow' : 'orbit';
    if (this.cameraMode === 'orbit') {
      // Gently ease target back to room center
      this._animateCameraTo(this.camera.position.clone(), this.defaultTarget.clone(), 0.45);
    }
    return this.cameraMode;
  }

  resetCamera() {
    this.cameraMode = 'orbit';
    this._animateCameraTo(this.defaultCamPos.clone(), this.defaultTarget.clone(), 0.65);
  }

  _animateCameraTo(toPos, toTarget, durationSec = 0.65, onComplete = null) {
    this.cameraAnim = {
      fromPos: this.camera.position.clone(),
      toPos: toPos.clone(),
      fromTarget: this.controls.target.clone(),
      toTarget: toTarget.clone(),
      age: 0,
      duration: Math.max(0.05, durationSec),
      onComplete
    };
  }

  resize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    if (!width || !height) return;

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height, false);

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();

    const aspect = width / height;
    const wasDefault = this.elapsed < 0.25;
    if (aspect < 0.72) {
      // Mobile portrait: balanced hero angle showing all 5 interactive stations
      // (bear nightlight, alarm clock, bed, bookshelf, window, desk book, candy monsters + Xiaoyu!)
      const narrowBoost = aspect < 0.5 ? 1.1 : 0;
      this.defaultCamPos.set(-6.1 - narrowBoost * 0.4, 7.6 + narrowBoost * 0.4, 11.4 + narrowBoost * 0.8);
      this.defaultTarget.set(-0.08, 0.55, -0.18);
    } else if (aspect < 1.1) {
      this.defaultCamPos.set(-5.8, 6.2, 9.2);
      this.defaultTarget.set(-0.05, 0.65, -0.12);
    } else {
      // Desktop landscape hero framing
      this.defaultCamPos.set(-5.2, 5.1, 7.8);
      this.defaultTarget.set(-0.05, 0.75, -0.18);
    }

    if (wasDefault) {
      this.camera.position.copy(this.defaultCamPos);
      this.controls.target.copy(this.defaultTarget);
      this.controls.update();
    }
  }

  toggleMoonlightMode() {
    this.isMoonlightMode = !this.isMoonlightMode;
    this.themeTarget = this.isMoonlightMode ? 1 : 0;
    this.xiaoyu.triggerJumpWave();
    return this.isMoonlightMode;
  }

  triggerClockWobble() {
    this.clockWobble = 1.0;
    this.xiaoyu.faceToward(this.clockGroup.position.x, this.clockGroup.position.z);
    this.xiaoyu.triggerJumpWave();
    this.spawnMusicalNotes(this.clockGroup.position, 7);
  }

  triggerCandyMonstersPlay() {
    this.monsterScatterTimer = 2.6;
    this.xiaoyu.faceToward(this.monstersRoot.position.x, this.monstersRoot.position.z);
    this.xiaoyu.triggerJumpWave();
    this.spawnSoapBubbles(this.monstersRoot.position, 22);
  }

  triggerJumpWave() {
    this.xiaoyu.triggerJumpWave();
  }

  setCapeUnlocked(unlocked) {
    const wasUnlocked = this.xiaoyu.capeUnlocked;
    this.xiaoyu.setCapeUnlocked(unlocked);
    if (unlocked && !wasUnlocked) {
      this.xiaoyu.triggerJumpWave();
      this.spawnSoapBubbles(this.xiaoyu.group.position, 14);
    }
  }

  focusStorybookAndEnter(onReady) {
    if (this.isTransitioningToBook) return;
    this.isTransitioningToBook = true;
    this.controls.enabled = false;
    this.savedCameraPos.copy(this.camera.position);
    this.savedTarget.copy(this.controls.target);

    const bookWorld = new THREE.Vector3();
    this.openBookGroup.getWorldPosition(bookWorld);
    const camGoal = bookWorld.clone().add(new THREE.Vector3(-1.35, 1.15, 0.55));
    this.xiaoyu.faceToward(bookWorld.x, bookWorld.z);
    this.xiaoyu.triggerJumpWave();
    this.spawnSoapBubbles(bookWorld, 12);

    this._animateCameraTo(camGoal, bookWorld.clone().add(new THREE.Vector3(0, 0.12, 0)), 0.72, () => {
      if (onReady) onReady();
    });
  }

  returnFromStorybook() {
    this.resume();
    this._animateCameraTo(this.savedCameraPos.clone(), this.savedTarget.clone(), 0.65, () => {
      this.isTransitioningToBook = false;
      this.controls.enabled = true;
    });
  }

  getNearestStation() {
    return this.nearestStationId;
  }

  // Test & QA helpers (real 3D orbit + real character walk)
  orbitBy(dAzimuth = 0, dPolar = 0) {
    const offset = this.camera.position.clone().sub(this.controls.target);
    const sph = new THREE.Spherical().setFromVector3(offset);
    sph.theta += dAzimuth;
    sph.phi = THREE.MathUtils.clamp(
      sph.phi + dPolar,
      this.controls.minPolarAngle,
      this.controls.maxPolarAngle
    );
    offset.setFromSpherical(sph);
    this.camera.position.copy(this.controls.target).add(offset);
    this.controls.update();
    if (!this.isPaused) {
      this.renderer.render(this.scene, this.camera);
    }
  }

  walkTo(x, z, immediate = false) {
    if (immediate) {
      this.xiaoyu.teleportTo(x, z);
    } else {
      this.xiaoyu.setWalkTarget(x, z);
      this._spawnTapRipple(x, z);
    }
  }

  getDebugState() {
    const offset = this.camera.position.clone().sub(this.controls.target);
    const sph = new THREE.Spherical().setFromVector3(offset);
    return {
      isPaused: this.isPaused,
      isMoonlightMode: this.isMoonlightMode,
      cameraMode: this.cameraMode,
      cameraAzimuth: Number(sph.theta.toFixed(4)),
      cameraPolar: Number(sph.phi.toFixed(4)),
      cameraDistance: Number(sph.radius.toFixed(3)),
      xiaoyuPos: {
        x: Number(this.xiaoyu.group.position.x.toFixed(3)),
        z: Number(this.xiaoyu.group.position.z.toFixed(3))
      },
      capeUnlocked: this.xiaoyu.capeUnlocked,
      nearestStation: this.nearestStationId,
      pixelRatio: this.renderer.getPixelRatio()
    };
  }

  start() {
    if (this.rafId !== null) return;
    this.isPaused = false;
    this.lastTime = performance.now();
    const tick = (now) => {
      if (this.isPaused) {
        this.rafId = null;
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;
      this.elapsed += dt;
      this._update(dt);
      this.renderer.render(this.scene, this.camera);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  pause() {
    this.isPaused = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  resume() {
    if (!this.isPaused && this.rafId !== null) return;
    this.isPaused = false;
    this.start();
  }

  _computeCameraRelativeMove() {
    const ix = THREE.MathUtils.clamp(this.joystickInput.x + this.keyInput.x, -1, 1);
    const iy = THREE.MathUtils.clamp(this.joystickInput.y + this.keyInput.y, -1, 1);
    if (Math.abs(ix) < 0.04 && Math.abs(iy) < 0.04) {
      return { x: 0, z: 0 };
    }

    // Project camera forward vector onto horizontal XZ floor plane!
    this.camera.getWorldDirection(this._camDir);
    this._camDir.y = 0;
    if (this._camDir.lengthSq() < 0.0001) {
      this._camDir.set(0, 0, -1);
    } else {
      this._camDir.normalize();
    }
    // Right vector = forward x up
    this._camRight.crossVectors(this._camDir, this._up).normalize();

    return {
      x: this._camRight.x * ix + this._camDir.x * iy,
      z: this._camRight.z * ix + this._camDir.z * iy
    };
  }

  _update(dt) {
    const t = this.elapsed;

    // 1. Update camera animation or OrbitControls + Follow mode
    if (this.cameraAnim) {
      this.cameraAnim.age += dt;
      const raw = Math.min(1, this.cameraAnim.age / this.cameraAnim.duration);
      const eased = raw < 0.5 ? 4 * raw * raw * raw : 1 - Math.pow(-2 * raw + 2, 3) / 2;
      this.camera.position.lerpVectors(this.cameraAnim.fromPos, this.cameraAnim.toPos, eased);
      this.controls.target.lerpVectors(this.cameraAnim.fromTarget, this.cameraAnim.toTarget, eased);
      this.camera.lookAt(this.controls.target);
      if (raw >= 1) {
        const done = this.cameraAnim.onComplete;
        this.cameraAnim = null;
        if (done) done();
      }
    } else {
      if (this.cameraMode === 'follow') {
        const desiredTarget = this._tmpVec.set(
          this.xiaoyu.group.position.x * 0.72,
          0.72,
          this.xiaoyu.group.position.z * 0.72
        );
        const delta = desiredTarget.clone().sub(this.controls.target).multiplyScalar(Math.min(1, dt * 4.2));
        this.controls.target.add(delta);
        this.camera.position.add(delta);
      }
      this.controls.update();
    }

    // 2. Update Xiaoyu movement & animations
    if (!this.isTransitioningToBook) {
      const worldMove = this._computeCameraRelativeMove();
      this.xiaoyu.update(dt, t, worldMove);
    }

    // 3. Proximity check against the 5 interactive 3D stations
    let closestId = null;
    let closestDist = Infinity;
    const xp = this.xiaoyu.group.position;
    for (const st of this.stationList) {
      const d = Math.hypot(xp.x - st.pos.x, xp.z - st.pos.z);
      if (d <= st.interactRadius && d < closestDist) {
        closestDist = d;
        closestId = st.id;
      }
    }
    if (closestId !== this.nearestStationId) {
      this.nearestStationId = closestId;
      if (this.callbacks.onProximityChange) {
        this.callbacks.onProximityChange(closestId);
      }
    }

    // 4. Warm Nightlight <-> Starry Moonlight 3D theme blend
    this.themeBlend = THREE.MathUtils.lerp(this.themeBlend, this.themeTarget, Math.min(1, dt * 3.4));
    const b = this.themeBlend;

    this.hemiLight.color.setHex(0xfff4e0).lerp(new THREE.Color(0x9ab4e8), b);
    this.hemiLight.groundColor.setHex(0xd8b892).lerp(new THREE.Color(0x4a557c), b);
    this.hemiLight.intensity = THREE.MathUtils.lerp(1.38, 0.86, b);

    this.keyLight.color.setHex(0xffe7c2).lerp(new THREE.Color(0xa6c5f5), b);
    this.keyLight.intensity = THREE.MathUtils.lerp(1.25, 0.78, b);

    this.wallMat.color.setHex(0xffffff).lerp(new THREE.Color(0x7c8fbe), b);

    const lampPulse = Math.sin(t * 2.5) * 0.14;
    this.bearLampLight.intensity = THREE.MathUtils.lerp(2.6, 1.35, b) + lampPulse;
    this.bearLampMat.emissiveIntensity = THREE.MathUtils.lerp(0.66, 0.35, b) + lampPulse * 0.25;
    this.bearEarMat.emissiveIntensity = THREE.MathUtils.lerp(0.55, 0.28, b);
    this.lampHalo.material.opacity = THREE.MathUtils.lerp(0.80, 0.45, b) + Math.sin(t * 2.2) * 0.08;

    this.moonRimLight.intensity = THREE.MathUtils.lerp(0.85, 2.85, b);
    this.moonGlowSprite.material.opacity = THREE.MathUtils.lerp(0.48, 0.96, b) + Math.sin(t * 1.9) * 0.08;
    this.moonBeamMat.opacity = THREE.MathUtils.lerp(0.18, 0.46, b);
    this.windowSkyMat.emissiveIntensity = THREE.MathUtils.lerp(0.45, 0.85, b);
    this.fairyBulbMat.emissiveIntensity = THREE.MathUtils.lerp(1.15, 2.1, b) + Math.sin(t * 3.2) * 0.2;

    // 5. Open Glowing Storybook subtle breathing + floating magic bubbles
    const bookPulse = Math.sin(t * 2.4);
    this.bookAura.material.opacity = 0.36 + bookPulse * 0.09;
    this.bookGlowLight.intensity = 1.15 + bookPulse * 0.16;
    this.openBookPageMat.emissiveIntensity = 0.08 + bookPulse * 0.04;

    for (const hb of this.bookHoverBubbles) {
      const seed = hb.userData.seed;
      const cycle = ((t * 0.38 + seed) % 1);
      const angle = t * 0.9 + seed;
      hb.position.set(
        Math.cos(angle) * hb.userData.radius,
        0.16 + cycle * 0.88,
        Math.sin(angle) * hb.userData.radius * 0.8
      );
      hb.material.opacity = Math.sin(cycle * Math.PI) * 0.88;
    }

    // 6. Alarm Clock hop & wobble animation
    if (this.clockWobble > 0.001) {
      this.clockWobble = Math.max(0, this.clockWobble - dt * 1.45);
      const w = this.clockWobble;
      this.clockGroup.rotation.z = Math.sin(t * 36) * 0.28 * w;
      this.clockGroup.position.y = 0.72 + Math.abs(Math.sin(t * 18)) * 0.16 * w;
    } else {
      this.clockGroup.rotation.z = 0;
      this.clockGroup.position.y = 0.72;
    }

    // 7. 3 Playful Candy Monsters idle bobbing + playful bubble scatter & bounce back!
    if (this.monsterScatterTimer > 0) {
      this.monsterScatterTimer = Math.max(0, this.monsterScatterTimer - dt);
    }
    const scatterRatio = this.monsterScatterTimer > 0
      ? Math.sin((this.monsterScatterTimer / 2.6) * Math.PI)
      : 0;

    for (const md of this.monsterData) {
      const bob = Math.abs(Math.sin(t * 2.8 + md.phase)) * 0.055;
      if (scatterRatio > 0.01) {
        const hop = Math.abs(Math.sin(t * 13 + md.phase)) * 0.28 * scatterRatio;
        const spread = scatterRatio * 0.62;
        md.group.position.set(
          md.baseOffset.x + md.scatterDir.x * spread,
          hop,
          md.baseOffset.z + md.scatterDir.y * spread
        );
        md.group.rotation.y = md.baseRotY + (2.6 - this.monsterScatterTimer) * 6.5;
        md.group.scale.y = 0.92 + Math.sin(t * 22 + md.phase) * 0.14;
      } else {
        md.group.position.set(md.baseOffset.x, bob, md.baseOffset.z);
        md.group.rotation.y = md.baseRotY + Math.sin(t * 1.4 + md.phase) * 0.14;
        md.group.scale.y = 1;
      }
    }

    // 8. Ambient stardust & fireflies
    const posAttr = this.stardust.geometry.attributes.position;
    const arr = posAttr.array;
    for (let i = 0; i < this.stardustSeeds.length; i++) {
      const s = this.stardustSeeds[i];
      arr[i * 3] = this.stardustBase[i * 3] + Math.sin(t * 0.55 + s) * 0.16;
      arr[i * 3 + 1] = this.stardustBase[i * 3 + 1] + Math.cos(t * 0.45 + s * 1.2) * 0.14;
      arr[i * 3 + 2] = this.stardustBase[i * 3 + 2] + Math.sin(t * 0.4 + s * 0.7) * 0.12;
    }
    posAttr.needsUpdate = true;
    this.stardustMat.color.setHex(0xffe192).lerp(new THREE.Color(0xcce2ff), b * 0.75);
    this.stardustMat.opacity = THREE.MathUtils.lerp(0.68, 0.96, b);

    // 9. Update floating transient particles (bubbles, notes, dust, sparkles)
    for (let i = this.floatingParticles.length - 1; i >= 0; i--) {
      const p = this.floatingParticles[i];
      p.age += dt;
      if (p.age >= p.maxAge) {
        this.roomRoot.remove(p.sprite);
        p.sprite.material.dispose();
        this.floatingParticles.splice(i, 1);
        continue;
      }
      const prog = p.age / p.maxAge;
      p.sprite.position.addScaledVector(p.vel, dt);
      if (p.wobble) {
        p.sprite.position.x += Math.sin(t * p.wobble + i) * 0.28 * dt;
      }
      const s = Math.max(0.02, p.baseScale * (1 + p.growRate * prog));
      p.sprite.scale.setScalar(s);
      p.sprite.material.opacity = (1 - prog) * 0.92;
    }

    // 10. Update tap-to-walk floor ripple rings
    for (let i = this.tapRipples.length - 1; i >= 0; i--) {
      const r = this.tapRipples[i];
      r.age += dt;
      if (r.age >= r.maxAge) {
        this.roomRoot.remove(r.mesh);
        r.mesh.geometry.dispose();
        r.mesh.material.dispose();
        this.tapRipples.splice(i, 1);
        continue;
      }
      const prog = r.age / r.maxAge;
      r.mesh.scale.setScalar(0.6 + prog * 1.7);
      r.mesh.material.opacity = (1 - prog) * 0.85;
    }
  }
}
