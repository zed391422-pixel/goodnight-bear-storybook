import * as THREE from 'three';
import { createPajamaTexture, createXiaoyuFaceTexture } from './WatercolorTextures.js';

function createStarShape(outerR, innerR) {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

/**
 * 可控 3D 萌娃主角——刷牙超人小宇
 * 特点：
 * - 圆润手绘水彩比例（约 1.28 单位高），恐龙云朵天蓝睡衣、圆嘟嘟腮红笑脸、自动眨眼
 * - 右手握标志性黄色星星柄牙刷（挥动/跳跃时闪耀魔法星光）
 * - 集齐 4 颗探索星或看完动画后解锁天蓝色超人小斗篷（走路迎风轻飘）
 * - 支持虚拟摇杆/键盘相机朝向相对移动、点击地面寻路、家具柔和防穿模滑行
 */
export class XiaoyuCharacter {
  constructor({ onFootstep, onWaveSparkle } = {}) {
    this.onFootstep = onFootstep;
    this.onWaveSparkle = onWaveSparkle;

    this.group = new THREE.Group();
    this.group.position.set(-0.1, 0, 0.58);
    // Face softly toward front-left hero camera on load
    this.group.rotation.y = -0.52;

    this.bodyRoot = new THREE.Group();
    this.group.add(this.bodyRoot);

    this.speed = 2.35;
    this.walkPhase = 0;
    this.isMoving = false;
    this.currentSpeed = 0;
    this.targetYaw = this.group.rotation.y;

    // Tap-to-walk target
    this.walkTarget = null;

    // Jump & wave timers
    this.jumpTimer = 0;
    this.jumpDuration = 0.58;
    this.waveTimer = 0;
    this.waveDuration = 1.05;

    // Blink state
    this.blinkCooldown = 2.6;
    this.blinkRemaining = 0;
    this.isBlinking = false;

    // Footstep particle cadence
    this.stepAccum = 0;

    // Superhero cape state
    this.capeUnlocked = false;

    // Floor walkable bounds & furniture obstacle boxes
    this.bounds = { minX: -2.62, maxX: 2.55, minZ: -2.55, maxZ: 2.58 };
    this.obstacles = [];

    this._buildCharacter();
  }

  setObstacles(boxes) {
    this.obstacles = boxes;
  }

  _buildCharacter() {
    const pajamaTex = createPajamaTexture();
    this.faceOpenTex = createXiaoyuFaceTexture(false);
    this.faceBlinkTex = createXiaoyuFaceTexture(true);

    const pajamaMat = new THREE.MeshStandardMaterial({
      map: pajamaTex,
      roughness: 0.88,
      metalness: 0.0
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0xfde1c8,
      roughness: 0.86,
      metalness: 0.0
    });
    this.faceMat = new THREE.MeshStandardMaterial({
      map: this.faceOpenTex,
      roughness: 0.84,
      metalness: 0.0
    });
    const hairMat = new THREE.MeshStandardMaterial({
      color: 0x2a221e,
      roughness: 0.84,
      metalness: 0.0
    });
    const collarMat = new THREE.MeshStandardMaterial({
      color: 0xd9eefb,
      roughness: 0.88,
      metalness: 0.0
    });

    // Soft contact shadow disc right under Xiaoyu's feet
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x5c3e22,
      transparent: true,
      opacity: 0.24,
      depthWrite: false
    });
    this.contactShadow = new THREE.Mesh(new THREE.CircleGeometry(0.32, 24), shadowMat);
    this.contactShadow.rotation.x = -Math.PI / 2;
    this.contactShadow.position.y = 0.015;
    this.group.add(this.contactShadow);

    // -----------------------------------------------------------------------
    // 1. Legs (pajama trousers + cute bare toddler feet)
    // -----------------------------------------------------------------------
    const buildLeg = (side) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.115, 0.34, 0);

      const pant = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.072, 0.25, 16), pajamaMat);
      pant.position.y = -0.115;
      pant.castShadow = true;
      pivot.add(pant);

      // Cute pajama cuff
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.014, 10, 18), collarMat);
      cuff.rotation.x = Math.PI / 2;
      cuff.position.y = -0.235;
      pivot.add(cuff);

      // Barefoot toddler foot
      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.068, 16, 14), skinMat);
      foot.scale.set(0.95, 0.62, 1.38);
      foot.position.set(0, -0.285, 0.032);
      foot.castShadow = true;
      pivot.add(foot);

      this.bodyRoot.add(pivot);
      return pivot;
    };

    this.leftLegPivot = buildLeg(-1);
    this.rightLegPivot = buildLeg(1);

    // -----------------------------------------------------------------------
    // 2. Chubby Pajama Torso
    // -----------------------------------------------------------------------
    this.torsoGroup = new THREE.Group();
    this.torsoGroup.position.set(0, 0.55, 0);

    const torsoGeo = new THREE.CylinderGeometry(0.185, 0.22, 0.42, 22);
    const torsoMesh = new THREE.Mesh(torsoGeo, pajamaMat);
    // Rotate so pajama front buttons align with +Z!
    torsoMesh.rotation.y = -Math.PI / 2;
    torsoMesh.castShadow = true;
    torsoMesh.receiveShadow = true;
    this.torsoGroup.add(torsoMesh);

    // Rounded top/bottom caps for soft plush silhouette
    const bellyCap = new THREE.Mesh(new THREE.SphereGeometry(0.218, 20, 16), pajamaMat);
    bellyCap.scale.set(1, 0.45, 1);
    bellyCap.position.y = -0.17;
    bellyCap.rotation.y = -Math.PI / 2;
    this.torsoGroup.add(bellyCap);

    const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.186, 20, 16), pajamaMat);
    shoulderCap.scale.set(1, 0.48, 1);
    shoulderCap.position.y = 0.19;
    shoulderCap.rotation.y = -Math.PI / 2;
    this.torsoGroup.add(shoulderCap);

    // Cute folded pajama collar
    const collarLeft = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.045, 0.09), collarMat);
    collarLeft.position.set(-0.075, 0.23, 0.08);
    collarLeft.rotation.set(0.32, 0.25, -0.28);
    this.torsoGroup.add(collarLeft);

    const collarRight = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.045, 0.09), collarMat);
    collarRight.position.set(0.075, 0.23, 0.08);
    collarRight.rotation.set(0.32, -0.25, 0.28);
    this.torsoGroup.add(collarRight);

    this.bodyRoot.add(this.torsoGroup);

    // -----------------------------------------------------------------------
    // 3. Arms + Signature Yellow Star Toothbrush in Right Hand!
    // -----------------------------------------------------------------------
    const buildArm = (side) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.225, 0.69, 0.01);

      const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.064, 0.15, 8, 14), pajamaMat);
      sleeve.position.y = -0.10;
      sleeve.rotation.z = side * 0.18;
      sleeve.castShadow = true;
      pivot.add(sleeve);

      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.056, 14, 14), skinMat);
      hand.position.set(side * 0.032, -0.22, 0.018);
      hand.castShadow = true;
      pivot.add(hand);

      this.bodyRoot.add(pivot);
      return pivot;
    };

    this.leftArmPivot = buildArm(-1);
    this.rightArmPivot = buildArm(1);

    // 3D Yellow Star-Handle Toothbrush held proudly in Xiaoyu's right hand (+X side -> viewer's left when facing camera, wait: in right-handed coords with character facing +Z, character's RIGHT hand is -X! Let's attach to -X or +X; let's check character_sheet.jpg: Xiaoyu holds toothbrush in his RIGHT hand, which is on the viewer's left when facing us = -X!)
    this.toothbrushGroup = this._buildStarToothbrush();
    this.toothbrushGroup.position.set(-0.045, -0.21, 0.075);
    this.toothbrushGroup.rotation.set(0.35, 0.15, 0.14);
    this.leftArmPivot.add(this.toothbrushGroup);
    // Keep reference to toothbrush arm so wave lifts the toothbrush arm!
    this.brushArmPivot = this.leftArmPivot;
    this.freeArmPivot = this.rightArmPivot;
    // Slight proud ready pose holding the star toothbrush forward
    this.brushArmPivot.rotation.x = -0.58;

    // -----------------------------------------------------------------------
    // 4. Chibi Head (Watercolor Smiling Face + Fluffy Bowl-Cut Hair)
    // -----------------------------------------------------------------------
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.99, 0.01);

    // Neck
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.076, 0.08, 14), skinMat);
    neck.position.y = -0.21;
    this.headGroup.add(neck);

    // Chubby round toddler head
    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.255, 28, 24), this.faceMat);
    // SphereGeometry has u=0.5 at -X by default, rotate +Math.PI/2? Wait:
    // Let's verify Three.js SphereGeometry UV mapping:
    // phi=0 -> (-r, 0, 0) [u=0]; phi=pi/2 -> (0, 0, r) [u=0.25]; phi=pi -> (r, 0, 0) [u=0.5]; phi=3pi/2 -> (0, 0, -r) [u=0.75]
    // Wait: x = -r * cos(phi) * sin(theta), z = r * sin(phi) * sin(theta).
    // At u = 0.5 (phi = pi), x = +r, z = 0!
    // To rotate (+1, 0, 0) to (0, 0, +1), we rotate around Y by -Math.PI / 2!
    // Wait: rotation.y = -pi/2 maps (x, z) -> (x*cos(-pi/2) + z*sin(-pi/2), -x*sin(-pi/2) + z*cos(-pi/2)) = (0, +x) = (0, +r)!
    // Yes! rotation.y = -Math.PI / 2 puts u=0.5 squarely at +Z!
    headMesh.rotation.y = -Math.PI / 2;
    headMesh.scale.set(1.04, 0.98, 0.98);
    headMesh.castShadow = true;
    this.headGroup.add(headMesh);

    // Cute little ears
    for (const dir of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 12), skinMat);
      ear.scale.set(0.62, 0.95, 0.72);
      ear.position.set(dir * 0.255, -0.02, -0.01);
      this.headGroup.add(ear);
    }

    // Fluffy dark bowl-cut hair dome
    const hairCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.272, 26, 20, 0, Math.PI * 2, 0, Math.PI * 0.58),
      hairMat
    );
    hairCap.position.set(0, 0.022, -0.015);
    hairCap.rotation.x = -0.18;
    hairCap.castShadow = true;
    this.headGroup.add(hairCap);

    // Back hair volume so 360-degree back view looks super fluffy and complete
    const backHair = new THREE.Mesh(new THREE.SphereGeometry(0.258, 22, 18), hairMat);
    backHair.scale.set(1.02, 0.88, 0.85);
    backHair.position.set(0, 0.015, -0.055);
    this.headGroup.add(backHair);

    // Soft rounded bangs tufts across forehead
    const bangSpecs = [
      { x: -0.145, y: 0.135, z: 0.185, sx: 0.075, sy: 0.072, sz: 0.05, rz: 0.22 },
      { x: -0.068, y: 0.155, z: 0.215, sx: 0.082, sy: 0.068, sz: 0.05, rz: 0.08 },
      { x: 0.018, y: 0.156, z: 0.222, sx: 0.084, sy: 0.068, sz: 0.05, rz: -0.05 },
      { x: 0.102, y: 0.146, z: 0.205, sx: 0.078, sy: 0.068, sz: 0.05, rz: -0.18 },
      { x: 0.168, y: 0.118, z: 0.165, sx: 0.065, sy: 0.074, sz: 0.05, rz: -0.32 }
    ];
    for (const b of bangSpecs) {
      const tuft = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), hairMat);
      tuft.scale.set(b.sx, b.sy, b.sz);
      tuft.position.set(b.x, b.y, b.z);
      tuft.rotation.z = b.rz;
      this.headGroup.add(tuft);
    }

    // Playful little crown cowlick hair sprig
    const cowlick = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.095, 10), hairMat);
    cowlick.position.set(0.02, 0.305, 0.01);
    cowlick.rotation.z = -0.38;
    cowlick.rotation.x = -0.15;
    this.headGroup.add(cowlick);

    this.bodyRoot.add(this.headGroup);

    // -----------------------------------------------------------------------
    // 5. Unlockable 3D Sky-Blue Superhero Cape (Hidden until 4/4 stars or story!)
    // -----------------------------------------------------------------------
    this.capeGroup = this._buildSuperheroCape();
    this.capeGroup.position.set(0, 0.74, -0.04);
    this.capeGroup.visible = false;
    this.bodyRoot.add(this.capeGroup);
  }

  _buildStarToothbrush() {
    const g = new THREE.Group();
    const yellowMat = new THREE.MeshStandardMaterial({
      color: 0xf7c948,
      roughness: 0.62,
      metalness: 0.04,
      emissive: 0xffd25a,
      emissiveIntensity: 0.16
    });
    const bristleMat = new THREE.MeshStandardMaterial({
      color: 0xfffcf4,
      roughness: 0.92,
      metalness: 0.0
    });

    // Handle shaft
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.34, 12), yellowMat);
    handle.position.y = 0.08;
    handle.castShadow = true;
    g.add(handle);

    // Brush head backing
    const headBack = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.095, 0.026), yellowMat);
    headBack.position.set(0, 0.25, 0);
    g.add(headBack);

    // Soft white bristles
    const bristles = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.082, 0.038), bristleMat);
    bristles.position.set(0, 0.252, 0.028);
    g.add(bristles);

    // Signature golden star pommel at the bottom of the handle
    const starShape = createStarShape(0.056, 0.026);
    const starGeo = new THREE.ExtrudeGeometry(starShape, {
      depth: 0.022,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.006,
      bevelSegments: 2
    });
    starGeo.center();
    const starPommel = new THREE.Mesh(starGeo, yellowMat);
    starPommel.position.set(0, -0.105, 0);
    g.add(starPommel);

    return g;
  }

  _buildSuperheroCape() {
    const group = new THREE.Group();
    const capeMat = new THREE.MeshStandardMaterial({
      color: 0x72b6e6,
      roughness: 0.85,
      metalness: 0.0,
      side: THREE.DoubleSide
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x99cef2,
      roughness: 0.86,
      metalness: 0.0
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xf7ca52,
      roughness: 0.5,
      metalness: 0.12,
      emissive: 0xffcf52,
      emissiveIntensity: 0.22
    });

    // Cute sky-blue collar ring around neck
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.032, 10, 22), trimMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0.02, 0.04);
    group.add(collar);

    // Front golden star clasp
    const claspStar = new THREE.Mesh(new THREE.ExtrudeGeometry(createStarShape(0.044, 0.02), { depth: 0.012, bevelEnabled: false }), goldMat);
    claspStar.geometry.center();
    claspStar.position.set(0, 0.015, 0.195);
    group.add(claspStar);

    // Sculpted billowing cape cloth plane (subdivided so we can animate gentle flutter!)
    const capeGeo = new THREE.PlaneGeometry(0.54, 0.62, 8, 8);
    // Taper top narrower than bottom & curve slightly outward behind back
    const pos = capeGeo.attributes.position;
    this.capeBasePos = [];
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i); // +0.31 top -> -0.31 bottom
      const t = (0.31 - y) / 0.62; // 0 at shoulders, 1 at hem
      const widthScale = 0.48 + t * 0.72;
      const nx = x * widthScale;
      const ny = -t * 0.56;
      const nz = -0.14 - t * 0.19 - Math.sin(t * Math.PI) * 0.05;
      pos.setXYZ(i, nx, ny, nz);
      this.capeBasePos.push({ x: nx, y: ny, z: nz, t });
    }
    capeGeo.computeVertexNormals();

    this.capeMesh = new THREE.Mesh(capeGeo, capeMat);
    this.capeMesh.castShadow = true;
    group.add(this.capeMesh);

    // Golden hero star emblem on back of cape
    const backStar = new THREE.Mesh(
      new THREE.ExtrudeGeometry(createStarShape(0.072, 0.032), { depth: 0.01, bevelEnabled: false }),
      goldMat
    );
    backStar.geometry.center();
    backStar.position.set(0, -0.26, -0.285);
    backStar.rotation.x = -0.24;
    group.add(backStar);

    return group;
  }

  setCapeUnlocked(unlocked) {
    this.capeUnlocked = Boolean(unlocked);
    this.capeGroup.visible = this.capeUnlocked;
  }

  setWalkTarget(x, z) {
    const clamped = this._resolveCollision(x, z);
    this.walkTarget = new THREE.Vector2(clamped.x, clamped.z);
  }

  clearWalkTarget() {
    this.walkTarget = null;
  }

  teleportTo(x, z) {
    const clamped = this._resolveCollision(x, z);
    this.group.position.x = clamped.x;
    this.group.position.z = clamped.z;
    this.walkTarget = null;
  }

  faceToward(x, z) {
    const dx = x - this.group.position.x;
    const dz = z - this.group.position.z;
    if (dx * dx + dz * dz > 0.001) {
      this.targetYaw = Math.atan2(dx, dz);
    }
  }

  triggerJumpWave() {
    if (this.jumpTimer <= 0) {
      this.jumpTimer = this.jumpDuration;
    }
    this.waveTimer = this.waveDuration;
    if (this.onWaveSparkle) {
      const tipWorld = new THREE.Vector3(0, 0.28, 0.04);
      this.toothbrushGroup.localToWorld(tipWorld);
      this.onWaveSparkle(tipWorld);
    }
  }

  _resolveCollision(x, z) {
    const radius = 0.28;
    let cx = THREE.MathUtils.clamp(x, this.bounds.minX, this.bounds.maxX);
    let cz = THREE.MathUtils.clamp(z, this.bounds.minZ, this.bounds.maxZ);

    // Iterative circle-vs-AABB pushout so Xiaoyu glides smoothly around furniture
    for (let iter = 0; iter < 2; iter++) {
      for (const box of this.obstacles) {
        const nearestX = Math.max(box.minX, Math.min(cx, box.maxX));
        const nearestZ = Math.max(box.minZ, Math.min(cz, box.maxZ));
        const dx = cx - nearestX;
        const dz = cz - nearestZ;
        const distSq = dx * dx + dz * dz;

        if (distSq < radius * radius) {
          if (distSq > 0.00001) {
            const dist = Math.sqrt(distSq);
            const overlap = radius - dist;
            cx += (dx / dist) * overlap;
            cz += (dz / dist) * overlap;
          } else {
            // Inside box fallback: push out along nearest edge
            const dLeft = Math.abs(cx - box.minX);
            const dRight = Math.abs(box.maxX - cx);
            const dTop = Math.abs(cz - box.minZ);
            const dBottom = Math.abs(box.maxZ - cz);
            const m = Math.min(dLeft, dRight, dTop, dBottom);
            if (m === dLeft) cx = box.minX - radius;
            else if (m === dRight) cx = box.maxX + radius;
            else if (m === dTop) cz = box.minZ - radius;
            else cz = box.maxZ + radius;
          }
        }
      }
      cx = THREE.MathUtils.clamp(cx, this.bounds.minX, this.bounds.maxX);
      cz = THREE.MathUtils.clamp(cz, this.bounds.minZ, this.bounds.maxZ);
    }

    return { x: cx, z: cz };
  }

  /**
   * @param {number} dt
   * @param {number} elapsed
   * @param {{x: number, z: number}} worldMoveDir - normalized or scaled world-space input from joystick/keyboard
   */
  update(dt, elapsed, worldMoveDir = { x: 0, z: 0 }) {
    let moveX = worldMoveDir.x || 0;
    let moveZ = worldMoveDir.z || 0;
    const manualMag = Math.hypot(moveX, moveZ);

    if (manualMag > 0.08) {
      // Manual joystick/keyboard overrides tap-to-walk target
      this.walkTarget = null;
      const clampedMag = Math.min(1, manualMag);
      moveX = (moveX / manualMag) * clampedMag;
      moveZ = (moveZ / manualMag) * clampedMag;
    } else if (this.walkTarget) {
      const dx = this.walkTarget.x - this.group.position.x;
      const dz = this.walkTarget.y - this.group.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.14) {
        this.walkTarget = null;
        moveX = 0;
        moveZ = 0;
      } else {
        const ramp = Math.min(1, dist / 0.42);
        moveX = (dx / dist) * ramp;
        moveZ = (dz / dist) * ramp;
      }
    } else {
      moveX = 0;
      moveZ = 0;
    }

    const mag = Math.hypot(moveX, moveZ);
    this.isMoving = mag > 0.05;
    this.currentSpeed = THREE.MathUtils.lerp(this.currentSpeed, mag * this.speed, Math.min(1, dt * 12));

    if (this.isMoving) {
      const prevX = this.group.position.x;
      const prevZ = this.group.position.z;
      const next = this._resolveCollision(
        prevX + moveX * this.speed * dt,
        prevZ + moveZ * this.speed * dt
      );
      this.group.position.x = next.x;
      this.group.position.z = next.z;

      // Cancel tap target if completely blocked against furniture
      if (this.walkTarget && Math.hypot(next.x - prevX, next.z - prevZ) < 0.002 * dt * 60) {
        this.walkTarget = null;
      }

      this.targetYaw = Math.atan2(moveX, moveZ);
      this.walkPhase += dt * (8.5 + mag * 3.8);

      this.stepAccum += dt * mag;
      if (this.stepAccum > 0.34) {
        this.stepAccum = 0;
        if (this.onFootstep) {
          this.onFootstep(new THREE.Vector3(this.group.position.x, 0.05, this.group.position.z));
        }
      }
    } else {
      this.stepAccum = 0.2;
    }

    // Smooth shortest-angle yaw interpolation
    let diff = this.targetYaw - this.group.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.group.rotation.y += diff * Math.min(1, dt * 11);

    // Jump arc calculation
    let jumpY = 0;
    if (this.jumpTimer > 0) {
      this.jumpTimer = Math.max(0, this.jumpTimer - dt);
      const t = 1 - this.jumpTimer / this.jumpDuration;
      jumpY = Math.sin(t * Math.PI) * 0.44;
    }

    // Contact shadow shrinks softly while jumping
    const shadowScale = 1 - jumpY * 0.45;
    this.contactShadow.scale.setScalar(Math.max(0.55, shadowScale));

    // Walk waddle vs Idle gentle breathing
    const stride = this.isMoving ? Math.sin(this.walkPhase) : 0;
    const bounce = this.isMoving ? Math.abs(Math.sin(this.walkPhase)) * 0.075 : Math.sin(elapsed * 2.4) * 0.018;

    this.bodyRoot.position.y = bounce + jumpY;
    this.bodyRoot.rotation.z = THREE.MathUtils.lerp(
      this.bodyRoot.rotation.z,
      this.isMoving ? stride * 0.075 : 0,
      Math.min(1, dt * 10)
    );

    // Leg swing
    const legTarget = this.isMoving ? stride * 0.58 : 0;
    this.leftLegPivot.rotation.x = THREE.MathUtils.lerp(this.leftLegPivot.rotation.x, legTarget, Math.min(1, dt * 14));
    this.rightLegPivot.rotation.x = THREE.MathUtils.lerp(this.rightLegPivot.rotation.x, -legTarget, Math.min(1, dt * 14));

    // Arm swing + joyful toothbrush wave animation
    if (this.waveTimer > 0) {
      this.waveTimer = Math.max(0, this.waveTimer - dt);
      const wT = (this.waveDuration - this.waveTimer) * 14;
      this.brushArmPivot.rotation.x = THREE.MathUtils.lerp(this.brushArmPivot.rotation.x, -2.35, Math.min(1, dt * 14));
      this.brushArmPivot.rotation.z = THREE.MathUtils.lerp(
        this.brushArmPivot.rotation.z,
        -0.25 + Math.sin(wT) * 0.42,
        Math.min(1, dt * 16)
      );
      this.freeArmPivot.rotation.x = THREE.MathUtils.lerp(this.freeArmPivot.rotation.x, -0.5, Math.min(1, dt * 10));
      this.freeArmPivot.rotation.z = THREE.MathUtils.lerp(this.freeArmPivot.rotation.z, 0.35, Math.min(1, dt * 10));
    } else {
      const brushRestX = this.isMoving ? -0.52 - stride * 0.38 : -0.54 + Math.sin(elapsed * 2.2) * 0.05;
      const freeTargetX = this.isMoving ? stride * 0.52 : Math.sin(elapsed * 2.2 + 1.2) * 0.04;
      this.brushArmPivot.rotation.x = THREE.MathUtils.lerp(this.brushArmPivot.rotation.x, brushRestX, Math.min(1, dt * 12));
      this.brushArmPivot.rotation.z = THREE.MathUtils.lerp(this.brushArmPivot.rotation.z, -0.06, Math.min(1, dt * 10));
      this.freeArmPivot.rotation.x = THREE.MathUtils.lerp(this.freeArmPivot.rotation.x, freeTargetX, Math.min(1, dt * 12));
      this.freeArmPivot.rotation.z = THREE.MathUtils.lerp(this.freeArmPivot.rotation.z, 0.06, Math.min(1, dt * 10));
    }

    // Subtle curious head glance while idle
    const headLookY = this.isMoving ? 0 : Math.sin(elapsed * 0.85) * 0.14;
    const headTiltZ = this.waveTimer > 0 ? Math.sin(elapsed * 10) * 0.09 : Math.sin(elapsed * 1.4) * 0.03;
    this.headGroup.rotation.y = THREE.MathUtils.lerp(this.headGroup.rotation.y, headLookY, Math.min(1, dt * 6));
    this.headGroup.rotation.z = THREE.MathUtils.lerp(this.headGroup.rotation.z, headTiltZ, Math.min(1, dt * 8));

    // Periodic realistic eye blink
    if (this.isBlinking) {
      this.blinkRemaining -= dt;
      if (this.blinkRemaining <= 0) {
        this.isBlinking = false;
        this.faceMat.map = this.faceOpenTex;
        this.faceMat.needsUpdate = true;
        this.blinkCooldown = 2.6 + Math.random() * 2.2;
      }
    } else {
      this.blinkCooldown -= dt;
      if (this.blinkCooldown <= 0) {
        this.isBlinking = true;
        this.blinkRemaining = 0.14;
        this.faceMat.map = this.faceBlinkTex;
        this.faceMat.needsUpdate = true;
      }
    }

    // Dynamic superhero cape flutter
    if (this.capeUnlocked && this.capeMesh) {
      const pos = this.capeMesh.geometry.attributes.position;
      const flutterAmp = 0.025 + (this.currentSpeed / this.speed) * 0.065 + (jumpY > 0.02 ? 0.05 : 0);
      const liftBack = (this.currentSpeed / this.speed) * 0.16 + jumpY * 0.22;
      for (let i = 0; i < this.capeBasePos.length; i++) {
        const b = this.capeBasePos[i];
        const wave = Math.sin(elapsed * (5.2 + this.currentSpeed * 2.5) - b.t * 4.5 + b.x * 5) * flutterAmp * b.t;
        pos.setXYZ(i, b.x, b.y + liftBack * 0.25 * b.t, b.z - liftBack * b.t + wave);
      }
      pos.needsUpdate = true;
    }
  }
}
