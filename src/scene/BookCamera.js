import { MathUtils, Vector3 } from 'three';

const { clamp, lerp, degToRad } = MathUtils;
const presets = {
  full:     { yaw: 0.045, polar: 1.02, lens: 0, padding: 0.91 },
  bedroom:  { yaw: -0.87, polar: 0.94, lens: 17, padding: 0.94 },
  castle:   { yaw: 0.54, polar: 0.88, lens: 27, padding: 0.94 },
  overhead: { yaw: 0, polar: 0.55, lens: -5, padding: 0.92 }
};

// Extremities of the cloth boards, ribbon, arches and their raised paper tabs.
const silhouette = [];
for (const x of [-3.46, 3.46]) {
  for (const z of [-2.33, 2.33]) silhouette.push(new Vector3(x, 0, z));
}
for (const x of [-3.13, -0.44, 0.44, 3.13]) {
  silhouette.push(new Vector3(x, 3.26, -1.33), new Vector3(x, 3.26, -1.79));
}
silhouette.push(new Vector3(0.13, 0.02, 2.95));

export function smooth(t) {
  t = clamp(t, 0, 1);
  return t * t * (3 - 2 * t);
}

// Analytic critically damped spring; a second tap retains the current velocity.
function spring(state, field, target, dt) {
  const speed = 8.5, v = field + 'Velocity', delta = state[field] - target;
  const b = state[v] + speed * delta, decay = Math.exp(-speed * dt);
  state[field] = target + (delta + b * dt) * decay;
  state[v] = (state[v] - speed * b * dt) * decay;
}

export class BookCamera {
  constructor(camera) {
    this.camera = camera;
    this.preset = 'full';
    this.center = new Vector3(0, 0.92, 0);
    this.back = new Vector3();
    this.right = new Vector3();
    this.up = new Vector3();
    this.lastFrame = null;
    this.heroYaw = presets.full.yaw;
    this.goalYaw = this.heroYaw;
    this.pose = { yaw: this.goalYaw, polar: presets.full.polar, lens: 0, padding: presets.full.padding,
      yawVelocity: 0, polarVelocity: 0, lensVelocity: 0, paddingVelocity: 0 };
  }

  resize(width, height, top, bottom) {
    this.width = width;
    this.height = height;
    this.top = top;
    this.bottom = bottom;
    this.aspect = width / height;
    this.baseFov = clamp(42 / Math.sqrt(this.aspect), 34, 57);
    this.camera.aspect = this.aspect;
    this.lastFrame = null;
    this.hero = this.fit(presets.full.yaw, presets.full.polar, this.baseFov, presets.full.padding);
  }

  select(name) {
    if (!presets[name]) return;
    const wanted = presets[name].yaw;
    const offset = this.pose.yaw - wanted;
    this.goalYaw = wanted + Math.round(offset / (2 * Math.PI)) * 2 * Math.PI;
    this.preset = name;
  }

  frame(dt, openingTime = null) {
    const p = this.pose, preset = presets[this.preset];
    if (openingTime !== null) {
      const travel = smooth(openingTime / 1.42);
      p.yaw = lerp(-1.10, presets.full.yaw, travel);
      p.polar = lerp(0.63, presets.full.polar, travel);
      p.lens = 0;
      p.padding = presets.full.padding;
      p.yawVelocity = p.polarVelocity = p.lensVelocity = p.paddingVelocity = 0;
    } else {
      spring(p, 'yaw', this.goalYaw, dt);
      spring(p, 'polar', preset.polar, dt);
      spring(p, 'lens', preset.lens, dt);
      spring(p, 'padding', preset.padding, dt);
    }

    const travel = openingTime === null ? 1 : smooth(openingTime / 1.42);
    const last = this.lastFrame;
    if (last && Math.abs(last.yaw-p.yaw) < 1e-6 && Math.abs(last.polar-p.polar) < 1e-6 &&
        Math.abs(last.lens-p.lens) < 1e-5 && Math.abs(last.padding-p.padding) < 1e-6 && last.travel === travel) return;
    this.lastFrame = {yaw:p.yaw, polar:p.polar, lens:p.lens, padding:p.padding, travel};
    this.center.set(lerp(1.72, 0, travel), lerp(0.29, 0.92, travel), 0);
    const fov = this.baseFov + p.lens;
    const fit = travel < 1 ? this.hero : this.fit(p.yaw, p.polar, fov, p.padding);
    const camera = this.camera;
    this.distance = fit.distance * lerp(1.35, 1, travel);
    this.back.setFromSphericalCoords(1, clamp(p.polar, .55, 1.08), p.yaw);
    camera.position.copy(this.center).addScaledVector(this.back, this.distance);
    camera.lookAt(this.center);
    camera.fov = fov;
    camera.setViewOffset(this.width, this.height, fit.shiftX * travel,
      (this.bottom - this.top) / 2 + fit.shiftY * travel, this.width, this.height);
    camera.updateMatrixWorld();
  }

  fit(yaw, polar, fov, padding) {
    this.back.setFromSphericalCoords(1, polar, yaw);
    this.right.set(Math.cos(yaw), 0, -Math.sin(yaw));
    this.up.crossVectors(this.back, this.right);
    const tanY = Math.tan(degToRad(fov) / 2), tanX = tanY * this.aspect;
    const safeY = Math.max(.35, (this.height - this.top - this.bottom) / this.height) * .91;
    const points = silhouette.map(pt => ({
      x: pt.dot(this.right) / tanX, y: (pt.dot(this.up) - .92 * this.up.y) / tanY,
      z: pt.dot(this.back) - .92 * this.back.y
    }));
    // Fit the full projection, then center it optically. Oblique views need
    // different margins on their near and far sides in perspective.
    let near = Math.max(...points.map(p => p.z)) + .1, far = 60;
    let shiftX = 0, shiftY = 0;
    for (let i=0; i<14; i++) {
      const d = (near + far) / 2;
      let l=Infinity, r=-Infinity, b=Infinity, t=-Infinity;
      for (const pt of points) {
        const x = pt.x / (d-pt.z), y = pt.y / (d-pt.z);
        l=Math.min(l,x); r=Math.max(r,x);
        b=Math.min(b,y); t=Math.max(t,y);
      }
      if (r-l > 2*padding || t-b > 2*safeY) {
        near = d;
      } else {
        far = d;
        shiftX = (l+r)*this.width/4;
        shiftY = -(t+b)*this.height/4;
      }
    }
    return { distance: far, shiftX, shiftY };
  }

  screen(point) {
    const p = point.clone().project(this.camera);
    return { x: (p.x + 1) * this.width / 2, y: (1 - p.y) * this.height / 2 };
  }

  bounds() {
    const points = silhouette.map(p => this.screen(p));
    return { left: Math.min(...points.map(p => p.x)), right: Math.max(...points.map(p => p.x)),
      top: Math.min(...points.map(p => p.y)), bottom: Math.max(...points.map(p => p.y)) };
  }
}
