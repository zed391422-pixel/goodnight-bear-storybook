import * as THREE from 'three';
import { CUTOUT_ASSETS } from '../data/storyData.js';
import { createBackSilhouetteTexture } from './OrigamiTextures.js';
import { createSoftGlowTexture } from './WatercolorTextures.js';

/**
 * 纸片立体小宇（使用真实 Gemini 手绘透明贴纸切图 + 奶油棉纸背面 + 折纸底座卡舌 + Paper Mario 跳跃与翻面转向）
 */
export class PaperXiaoyu {
  constructor({ getSurfaceY }) {
    this.getSurfaceY = getSurfaceY || (() => 0.28);

    this.group = new THREE.Group();
    this.group.name = 'PaperXiaoyu';

    // Hinge pivot sits flush on the curved open book page for origami unfold animation
    this.unfoldPivot = new THREE.Group();
    this.group.add(this.unfoldPivot);

    // Motion & flip pivot (for Paper Mario hop, tilt, and 180° flip turn)
    this.cardPivot = new THREE.Group();
    this.unfoldPivot.add(this.cardPivot);

    // Movement & animation state
    this.position = new THREE.Vector3(-0.35, 0.28, 0.72);
    this.targetPos = null;
    this.moveSpeed = 2.05;
    this.walkPhase = 0;
    this.idlePhase = 0;
    this.isMoving = false;

    // Horizontal facing (+1 = facing right/default, -1 = facing left)
    this.facingDir = 1;
    this.flipProgress = 0; // 0 = steady, >0..1 = performing Paper Mario 3D flip spin
    this.pendingMirror = false;
    this.isMirrored = false;

    this.jumpTimer = 0;
    this.superheroMode = false;
    this.unfoldAngle = 0; // 0 = upright, -Math.PI*0.46 = folded flat

    // Cutout textures (front + matching cream cotton-paper back silhouette)
    this.poses = {
      front: { frontTex: null, backTex: null, aspect: 264 / 579 },
      walk: { frontTex: null, backTex: null, aspect: 278 / 574 },
      superhero: { frontTex: null, backTex: null, aspect: 302 / 336 }
    };
    this.activePoseKey = 'front';

    this._buildStandeeMesh();
    this._loadCutoutTextures();

    this.group.position.copy(this.position);
    this._syncSurfaceHeight();
  }

  _buildStandeeMesh() {
    this.baseHeight = 1.24;
    this.cardGeo = new THREE.PlaneGeometry(1, 1);

    // Front artwork material (real Gemini watercolor die-cut cutout)
    this.frontMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.84,
      metalness: 0.0,
      transparent: true,
      alphaTest: 0.22,
      side: THREE.FrontSide
    });

    // Back cream cotton-paper silhouette material (visible when orbiting behind!)
    this.backMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.94,
      metalness: 0.0,
      transparent: true,
      alphaTest: 0.22,
      side: THREE.FrontSide
    });

    this.frontMesh = new THREE.Mesh(this.cardGeo, this.frontMat);
    this.frontMesh.position.set(0, this.baseHeight / 2, 0.012);
    this.frontMesh.castShadow = true;
    this.frontMesh.receiveShadow = false;
    this.cardPivot.add(this.frontMesh);

    this.backMesh = new THREE.Mesh(this.cardGeo, this.backMat);
    this.backMesh.position.set(0, this.baseHeight / 2, -0.012);
    this.backMesh.rotation.y = Math.PI;
    this.backMesh.castShadow = false;
    this.backMesh.receiveShadow = true;
    this.cardPivot.add(this.backMesh);

    // Tiny folded cream cotton-paper L-base tab glued to the feet (authentic pop-up craft detail!)
    const tabMat = new THREE.MeshStandardMaterial({
      color: 0xf8eed9,
      roughness: 0.92,
      metalness: 0.0
    });
    this.baseTab = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.018, 0.22), tabMat);
    this.baseTab.position.set(0, 0.01, -0.07);
    this.baseTab.receiveShadow = true;
    this.cardPivot.add(this.baseTab);

    // Soft oval paper-contact shadow on the curved book page
    const shadowTex = createSoftGlowTexture(
      'rgba(92, 62, 32, 0.42)',
      'rgba(92, 62, 32, 0.16)',
      'rgba(92, 62, 32, 0)'
    );
    this.shadowMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.86, 0.52),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false
      })
    );
    this.shadowMesh.rotation.x = -Math.PI / 2;
    this.shadowMesh.position.set(0, 0.012, 0);
    this.group.add(this.shadowMesh);

    // Subtle golden hero halo ring under feet (appears when Superhero Cape is unlocked!)
    const haloTex = createSoftGlowTexture(
      'rgba(255, 232, 138, 0.72)',
      'rgba(255, 206, 84, 0.28)',
      'rgba(255, 206, 84, 0)'
    );
    this.heroHalo = new THREE.Mesh(
      new THREE.PlaneGeometry(1.28, 1.28),
      new THREE.MeshBasicMaterial({
        map: haloTex,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        opacity: 0
      })
    );
    this.heroHalo.rotation.x = -Math.PI / 2;
    this.heroHalo.position.set(0, 0.018, 0);
    this.group.add(this.heroHalo);
  }

  _loadCutoutTextures() {
    const loadOne = (key, url) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const frontTex = new THREE.Texture(img);
        frontTex.colorSpace = THREE.SRGBColorSpace;
        frontTex.anisotropy = 4;
        frontTex.needsUpdate = true;

        const backTex = createBackSilhouetteTexture(img);
        this.poses[key] = {
          frontTex,
          backTex,
          aspect: img.naturalWidth / Math.max(1, img.naturalHeight)
        };
        if (this.activePoseKey === key || (key === 'front' && !this.frontMat.map)) {
          this._applyPose(this.activePoseKey, true);
        }
      };
      img.src = url;
    };

    loadOne('front', CUTOUT_ASSETS.xiaoyuFront);
    loadOne('walk', CUTOUT_ASSETS.xiaoyuThreeQuarter);
    loadOne('superhero', CUTOUT_ASSETS.xiaoyuSuperhero);
  }

  _applyPose(poseKey, force = false) {
    if (!force && this.activePoseKey === poseKey && this.frontMat.map) return;
    const pose = this.poses[poseKey] || this.poses.front;
    if (!pose || !pose.frontTex) return;

    this.activePoseKey = poseKey;
    this.frontMat.map = pose.frontTex;
    this.frontMat.needsUpdate = true;
    this.backMat.map = pose.backTex;
    this.backMat.needsUpdate = true;

    // Superhero cutout is slightly wider (flowing cape!), so keep height nicely balanced
    const h = poseKey === 'superhero' ? 1.18 : this.baseHeight;
    const w = h * pose.aspect;

    const mirrorSign = this.isMirrored ? -1 : 1;
    this.frontMesh.scale.set(w * mirrorSign, h, 1);
    this.frontMesh.position.y = h / 2;

    this.backMesh.scale.set(w * mirrorSign, h, 1);
    this.backMesh.position.y = h / 2;
  }

  setSuperheroMode(enabled) {
    const next = Boolean(enabled);
    if (this.superheroMode === next) return;
    this.superheroMode = next;
    this._applyPose(next ? 'superhero' : this.isMoving ? 'walk' : 'front', true);
    if (next) {
      this.triggerJumpWave();
    }
  }

  setUnfoldFactor(t) {
    // t=0 folded almost flat (~8°), t=1 completely upright (90°)
    const clamped = Math.max(0, Math.min(1.15, t));
    this.unfoldPivot.rotation.x = -(1 - clamped) * Math.PI * 0.46;
  }

  setTarget(x, z) {
    const c = this._clampPosition(x, z);
    this.targetPos = new THREE.Vector3(c.x, this.getSurfaceY(c.x, c.z), c.z);
  }

  teleportTo(x, z) {
    const c = this._clampPosition(x, z);
    this.position.set(c.x, this.getSurfaceY(c.x, c.z), c.z);
    this.targetPos = null;
    this.group.position.copy(this.position);
  }

  clearTarget() {
    this.targetPos = null;
  }

  triggerJumpWave() {
    this.jumpTimer = 0.72;
  }

  _clampPosition(x, z) {
    // Keep Paper-Xiaoyu safely inside the open two-page spread margins
    let cx = Math.max(-2.65, Math.min(2.65, x));
    let cz = Math.max(-0.98, Math.min(1.66, z));

    // Soft push-out circles around staggered midground pop-up standees
    const obstacles = [
      { x: -2.26, z: -0.08, r: 0.58 }, // Nightlight moon-bear card
      { x: 1.36, z: 0.08, r: 0.82 },   // Candy Monsters & Tooth Castle
      { x: -1.24, z: 1.32, r: 0.54 },  // Mini 8-page storybook standee
      { x: 2.18, z: 1.28, r: 0.58 }    // Glowing magic storybook standee
    ];

    for (const ob of obstacles) {
      const dx = cx - ob.x;
      const dz = cz - ob.z;
      const d = Math.hypot(dx, dz);
      if (d < ob.r && d > 0.0001) {
        cx = ob.x + (dx / d) * ob.r;
        cz = ob.z + (dz / d) * ob.r;
      }
    }
    cx = Math.max(-2.65, Math.min(2.65, cx));
    cz = Math.max(-0.98, Math.min(1.66, cz));
    return { x: cx, z: cz };
  }

  _syncSurfaceHeight() {
    const sy = this.getSurfaceY(this.position.x, this.position.z);
    this.position.y = sy;
    this.group.position.set(this.position.x, sy, this.position.z);
  }

  update(dt, manualVelocity = null) {
    this.idlePhase += dt;

    let moveX = 0;
    let moveZ = 0;

    if (manualVelocity && (Math.abs(manualVelocity.x) > 0.02 || Math.abs(manualVelocity.z) > 0.02)) {
      this.targetPos = null;
      moveX = manualVelocity.x;
      moveZ = manualVelocity.z;
    } else if (this.targetPos) {
      const dx = this.targetPos.x - this.position.x;
      const dz = this.targetPos.z - this.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.06) {
        const speedFactor = Math.min(1, dist / 0.35);
        moveX = (dx / dist) * speedFactor;
        moveZ = (dz / dist) * speedFactor;
      } else {
        this.targetPos = null;
      }
    }

    const speedMag = Math.hypot(moveX, moveZ);
    this.isMoving = speedMag > 0.05;

    if (this.isMoving) {
      const next = this._clampPosition(
        this.position.x + moveX * this.moveSpeed * dt,
        this.position.z + moveZ * this.moveSpeed * dt
      );
      this.position.x = next.x;
      this.position.z = next.z;
      this.walkPhase += dt * (8.5 + speedMag * 3.5);

      // Trigger Paper Mario 180° paper-flip turn when reversing horizontal direction!
      if (Math.abs(moveX) > 0.14) {
        const desiredDir = moveX >= 0 ? 1 : -1;
        if (desiredDir !== this.facingDir) {
          this.facingDir = desiredDir;
          this.pendingMirror = desiredDir < 0;
          this.flipProgress = 0.001;
        }
      }
    } else {
      this.walkPhase = 0;
    }

    // Swap idle vs walking pose (when not in Superhero Cape mode)
    if (!this.superheroMode) {
      const wantPose = this.isMoving ? 'walk' : 'front';
      if (this.activePoseKey !== wantPose) {
        this._applyPose(wantPose);
      }
    } else if (this.activePoseKey !== 'superhero') {
      this._applyPose('superhero');
    }

    // Smooth Paper Mario 3D flip turn animation (rotates smoothly through 90° and swaps artwork mirror)
    let flipYaw = 0;
    if (this.flipProgress > 0) {
      const prev = this.flipProgress;
      this.flipProgress = Math.min(1, this.flipProgress + dt * 5.2);
      if (prev < 0.5 && this.flipProgress >= 0.5) {
        this.isMirrored = this.pendingMirror;
        this._applyPose(this.activePoseKey, true);
      }
      // Smooth sine bell from 0 -> PI/2 -> 0 (gives crisp 3D edge-on paper flip while keeping front facing viewer!)
      flipYaw = Math.sin(this.flipProgress * Math.PI) * (Math.PI * 0.48) * this.facingDir;
      if (this.flipProgress >= 1) {
        this.flipProgress = 0;
      }
    }

    // Celebratory jump-hop + 360° Paper Mario spin
    let jumpY = 0;
    let jumpSpin = 0;
    if (this.jumpTimer > 0) {
      this.jumpTimer = Math.max(0, this.jumpTimer - dt);
      const t = 1 - this.jumpTimer / 0.72;
      jumpY = Math.sin(t * Math.PI) * 0.56;
      jumpSpin = t * Math.PI * 2;
    }

    // Cute bouncy Paper Mario walking stride + playful tilt
    const walkHop = this.isMoving ? Math.abs(Math.sin(this.walkPhase)) * 0.13 : 0;
    const walkTilt = this.isMoving ? Math.sin(this.walkPhase) * 0.085 : Math.sin(this.idlePhase * 2.2) * 0.022;
    const gentleYawLean = this.isMoving ? moveX * 0.18 : Math.sin(this.idlePhase * 1.4) * 0.04;

    this.cardPivot.position.y = walkHop + jumpY;
    this.cardPivot.rotation.z = walkTilt;
    this.cardPivot.rotation.y = flipYaw + jumpSpin + gentleYawLean;

    // Shadow shrinks gently when Xiaoyu hops into the air
    const airRatio = Math.max(0.55, 1 - (walkHop + jumpY) * 0.65);
    this.shadowMesh.scale.set(airRatio, airRatio, 1);

    // Superhero golden star aura pulse
    const targetHaloOpacity = this.superheroMode ? 0.58 + Math.sin(this.idlePhase * 3.5) * 0.16 : 0;
    this.heroHalo.material.opacity += (targetHaloOpacity - this.heroHalo.material.opacity) * Math.min(1, dt * 6);
    if (this.superheroMode) {
      const s = 1 + Math.sin(this.idlePhase * 2.8) * 0.06;
      this.heroHalo.scale.set(s, s, 1);
    }

    this._syncSurfaceHeight();
  }
}
