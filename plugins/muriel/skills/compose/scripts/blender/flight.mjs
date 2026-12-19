// SPDX-License-Identifier: MIT
import { vector } from './measure.mjs';

export function validateCamera({ eye, target, fov }) {
  if (!vector(eye, 3) || !vector(target, 3) || !Number.isFinite(fov) || fov <= 0 || fov >= 180
      || Math.hypot(eye[0] - target[0], eye[2] - target[2]) < 1e-7)
    throw Error('Expected a Y-up camera with distinct eye and target, 0 < vertical FOV < 180');
}

export function flightFrames(THREE, { keys, fps, seconds, width, height }) {
  const count = Math.round(fps * seconds);
  if (!Array.isArray(keys) || keys.length < 2 || !Number.isSafeInteger(fps) || fps < 1 || fps > 120
      || !Number.isFinite(seconds) || count < 2 || count > 36000
      || ![width, height].every(n => Number.isInteger(n) && n >= 2 && n % 2 === 0 && n <= 8192))
    throw Error('Flight needs at least two poses, 1–120 fps, 2–36000 frames and even video dimensions');
  keys.forEach(validateCamera);
  const path = name => new THREE.CatmullRomCurve3(
    keys.map(k => new THREE.Vector3(...k[name])), false, 'catmullrom', .46);
  const eye = path('eye'), target = path('target');
  return Array.from({ length: count }, (_, i) => {
    const t = i / (count - 1);
    // Ease both ends while keeping enough motion for a continuous pass.
    const u = t - .055 * Math.sin(2 * Math.PI * t);
    const s = u * (keys.length - 1);
    const k = Math.min(Math.floor(s), keys.length - 2);
    const fov = THREE.MathUtils.lerp(keys[k].fov, keys[k+1].fov, s - k);
    const pose = { eye: eye.getPoint(u).toArray(), target: target.getPoint(u).toArray(), fov };
    validateCamera(pose);
    return pose;
  });
}
