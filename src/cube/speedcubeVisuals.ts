import * as THREE from 'three';

export type RoundedCornerRadii = [number, number, number, number]; // [BL, BR, TR, TL]

/**
 * Creates a crisp rounded-rectangle raised tile with independent radii per corner
 * [bottomLeft, bottomRight, topRight, topLeft] for authentic speedcube Florian cuts.
 * Back face rests at z = 0, top surface at z = thickness + bevel * 2.
 */
export function createFlorianTileGeometry(
  size: number,
  radii: RoundedCornerRadii,
  thickness: number,
  bevel: number,
  curveSegments = 7,
): THREE.ExtrudeGeometry {
  const inner = Math.max(0.01, size - bevel * 2);
  const half = inner / 2;
  const cap = (r: number) => Math.max(0.004, Math.min(r, half * 0.88));
  const [rBL, rBR, rTR, rTL] = [cap(radii[0]), cap(radii[1]), cap(radii[2]), cap(radii[3])];

  const shape = new THREE.Shape();
  shape.moveTo(-half + rBL, -half);
  shape.lineTo(half - rBR, -half);
  shape.quadraticCurveTo(half, -half, half, -half + rBR);
  shape.lineTo(half, half - rTR);
  shape.quadraticCurveTo(half, half, half - rTR, half);
  shape.lineTo(-half + rTL, half);
  shape.quadraticCurveTo(-half, half, -half, half - rTL);
  shape.lineTo(-half, -half + rBL);
  shape.quadraticCurveTo(-half, -half, -half + rBL, -half);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments,
  });

  // Shift so back face sits flush at z = 0
  geo.translate(0, 0, bevel);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a crisp rounded-rectangle raised tile with uniform corner radius.
 */
export function createRoundedTileGeometry(
  size: number,
  cornerRadius: number,
  thickness: number,
  bevel: number,
  curveSegments = 5,
): THREE.ExtrudeGeometry {
  return createFlorianTileGeometry(
    size,
    [cornerRadius, cornerRadius, cornerRadius, cornerRadius],
    thickness,
    bevel,
    curveSegments,
  );
}

/**
 * Creates a raised, chamfered 3D tile for arbitrary planar polygons
 * (used by Pyraminx, Megaminx, Ghost Cube, and Helicopter Cube).
 * Always produces outward-facing normals aligned with `faceNormal`.
 */
export function createBeveledPlanarTileGeometry(
  pts3D: THREE.Vector3[],
  faceNormal: THREE.Vector3,
  insetScale: number,
  baseLift: number,
  height: number,
  bevelRatio = 0.90,
): THREE.BufferGeometry {
  const n = pts3D.length;
  const centroid = new THREE.Vector3();
  for (const p of pts3D) centroid.add(p);
  centroid.divideScalar(n || 1);

  const baseRing: THREE.Vector3[] = [];
  const topRing: THREE.Vector3[] = [];
  for (let i = 0; i < n; i++) {
    const p = pts3D[i];
    const outer = centroid.clone().lerp(p, insetScale);
    const inner = centroid.clone().lerp(p, insetScale * bevelRatio);
    baseRing.push(outer.clone().addScaledVector(faceNormal, baseLift));
    topRing.push(inner.clone().addScaledVector(faceNormal, baseLift + height));
  }

  if (n >= 3) {
    const ab = new THREE.Vector3().subVectors(topRing[1], topRing[0]);
    const ac = new THREE.Vector3().subVectors(topRing[2], topRing[0]);
    const cross = new THREE.Vector3().crossVectors(ab, ac);
    if (cross.dot(faceNormal) < 0) {
      baseRing.reverse();
      topRing.reverse();
    }
  }

  const topCenter = centroid.clone().addScaledVector(faceNormal, baseLift + height * 1.06);
  const positions: number[] = [];

  const pushTri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  };

  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    pushTri(topCenter, topRing[i], topRing[j]);
  }

  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    pushTri(baseRing[i], baseRing[j], topRing[j]);
    pushTri(baseRing[i], topRing[j], topRing[i]);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a photorealistic recessed GAN-style circular magnet capsule texture.
 * - 'silver': crisp frosted white/silver translucent capsule used on corner pieces
 * - 'lime': iconic chartreuse/yellow-green translucent capsule used on edge pieces
 */
export function createMagnetCapsuleTexture(
  variant: 'silver' | 'lime',
): THREE.CanvasTexture {
  const size = 256;
  const cx = size / 2;
  const cy = size / 2;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);

  // Outer recessed dark socket ring seated into the matte black internal wall
  ctx.beginPath();
  ctx.arc(cx, cy, 122, 0, Math.PI * 2);
  ctx.fillStyle = '#0f1115';
  ctx.fill();

  // Machined bezel ring
  const bezelGrad = ctx.createRadialGradient(cx, cy, 92, cx, cy, 118);
  bezelGrad.addColorStop(0, '#1c2026');
  bezelGrad.addColorStop(0.55, '#475569');
  bezelGrad.addColorStop(0.85, '#1e242b');
  bezelGrad.addColorStop(1, '#090a0d');
  ctx.beginPath();
  ctx.arc(cx, cy, 116, 0, Math.PI * 2);
  ctx.fillStyle = bezelGrad;
  ctx.fill();

  // Colored translucent capsule housing (silver-white vs lime-gold)
  const rimGrad = ctx.createRadialGradient(cx - 12, cy - 12, 16, cx, cy, 102);
  if (variant === 'silver') {
    rimGrad.addColorStop(0, '#f8fafc');
    rimGrad.addColorStop(0.58, '#cbd5e1');
    rimGrad.addColorStop(0.86, '#94a3b8');
    rimGrad.addColorStop(1, '#475569');
  } else {
    rimGrad.addColorStop(0, '#f7fee7');
    rimGrad.addColorStop(0.45, '#bef264');
    rimGrad.addColorStop(0.80, '#84cc16');
    rimGrad.addColorStop(1, '#3f6212');
  }
  ctx.beginPath();
  ctx.arc(cx, cy, 100, 0, Math.PI * 2);
  ctx.fillStyle = rimGrad;
  ctx.fill();

  // Subtle concentric adjuster ring grooves (real flagship magnet capsule detail)
  ctx.strokeStyle = variant === 'silver' ? 'rgba(30, 41, 59, 0.35)' : 'rgba(54, 83, 20, 0.45)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, 80, 0, Math.PI * 2);
  ctx.stroke();

  // Radial calibration ticks around the capsule rim
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.fillStyle = variant === 'silver' ? 'rgba(15, 23, 42, 0.42)' : 'rgba(26, 46, 5, 0.48)';
    ctx.fillRect(-3.5, -96, 7, 15);
  }
  ctx.restore();

  // Inner metallic neodymium core disc
  const coreGrad = ctx.createLinearGradient(cx - 52, cy - 52, cx + 52, cy + 52);
  coreGrad.addColorStop(0, '#ffffff');
  coreGrad.addColorStop(0.32, '#cbd5e1');
  coreGrad.addColorStop(0.56, '#64748b');
  coreGrad.addColorStop(0.78, '#e2e8f0');
  coreGrad.addColorStop(1, '#475569');
  ctx.beginPath();
  ctx.arc(cx, cy, 56, 0, Math.PI * 2);
  ctx.fillStyle = coreGrad;
  ctx.fill();

  // Inner recessed dark lip around neodymium rod
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 56, 0, Math.PI * 2);
  ctx.stroke();

  // Center brushed glint dot + subtle cross notch
  ctx.beginPath();
  ctx.arc(cx, cy, 34, 0, Math.PI * 2);
  ctx.fillStyle = variant === 'silver' ? 'rgba(255, 255, 255, 0.42)' : 'rgba(217, 249, 157, 0.42)';
  ctx.fill();

  ctx.strokeStyle = 'rgba(15, 23, 42, 0.25)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 24, 0, Math.PI * 2);
  ctx.stroke();

  // Specular top-left glass lens highlight
  const glintGrad = ctx.createRadialGradient(cx - 32, cy - 34, 4, cx - 24, cy - 26, 48);
  glintGrad.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
  glintGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.14)');
  glintGrad.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
  ctx.beginPath();
  ctx.arc(cx, cy, 94, 0, Math.PI * 2);
  ctx.fillStyle = glintGrad;
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a subtle radial studio gradient texture matching a crisp light product studio.
 */
export function createStudioBackdropTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(256, 230, 30, 256, 256, 360);
  grad.addColorStop(0, '#fcfdfe');
  grad.addColorStop(0.58, '#f1f5f9');
  grad.addColorStop(1, '#e2e8f0');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a subtle linear micro-grain roughness map for precision molded matte-black ABS shells.
 */
export function createShellRoughnessTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < size * size; i++) {
    const v = Math.round(168 + (rand() - 0.5) * 26); // subtle ~0.60–0.71 matte-satin black ABS
    const idx = i * 4;
    img.data[idx] = v;
    img.data[idx + 1] = v;
    img.data[idx + 2] = v;
    img.data[idx + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

/**
 * Generates a soft grounded contact shadow texture for product-studio presentation.
 */
export function createStudioShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 122);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.28)');
  grad.addColorStop(0.35, 'rgba(15, 23, 42, 0.14)');
  grad.addColorStop(0.7, 'rgba(15, 23, 42, 0.04)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Magnetic detent easing curve resembling real N52 neodymium speedcube magnets.
 */
export function easeMagneticTurn(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const smooth = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  if (t > 0.72) {
    const u = (t - 0.72) / 0.28;
    const snap = Math.sin(u * Math.PI) * Math.exp(-u * 1.9) * 0.048;
    return smooth + snap;
  }
  return smooth;
}

// --- Shared Web Audio Magnetic Speedcube Synthesizer (Zero external files) ---
let sharedAudioCtx: AudioContext | null = null;
let sharedMasterGain: GainNode | null = null;
let sharedCompressor: DynamicsCompressorNode | null = null;
let sharedSnapNoiseBuffer: AudioBuffer | null = null;
let sharedSlideNoiseBuffer: AudioBuffer | null = null;

function ensureAudioNodes(): { ctx: AudioContext; out: AudioNode } | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new AudioCtx();
      sharedCompressor = sharedAudioCtx.createDynamicsCompressor();
      sharedCompressor.threshold.setValueAtTime(-16, sharedAudioCtx.currentTime);
      sharedCompressor.knee.setValueAtTime(12, sharedAudioCtx.currentTime);
      sharedCompressor.ratio.setValueAtTime(6, sharedAudioCtx.currentTime);
      sharedCompressor.attack.setValueAtTime(0.002, sharedAudioCtx.currentTime);
      sharedCompressor.release.setValueAtTime(0.08, sharedAudioCtx.currentTime);

      sharedMasterGain = sharedAudioCtx.createGain();
      sharedMasterGain.gain.setValueAtTime(0.95, sharedAudioCtx.currentTime);

      sharedMasterGain.connect(sharedCompressor);
      sharedCompressor.connect(sharedAudioCtx.destination);
    } catch {
      return null;
    }
  }
  if (!sharedMasterGain) return null;
  return { ctx: sharedAudioCtx, out: sharedMasterGain };
}

function withRunningAudio(fn: (ctx: AudioContext, out: AudioNode) => void): void {
  const nodes = ensureAudioNodes();
  if (!nodes) return;
  const { ctx, out } = nodes;
  if (ctx.state === 'running') {
    fn(ctx, out);
    return;
  }
  const requestedAt = performance.now();
  ctx
    .resume()
    .then(() => {
      if (ctx.state === 'running' && performance.now() - requestedAt < 180) {
        fn(ctx, out);
      }
    })
    .catch(() => {});
}

/**
 * Unlocks the Web Audio context synchronously inside a user gesture so even the
 * very first turn or scramble plays magnetic speedcube audio immediately.
 */
export function unlockMagneticAudio(): void {
  try {
    const nodes = ensureAudioNodes();
    if (!nodes) return;
    if (nodes.ctx.state === 'suspended') {
      nodes.ctx.resume().catch(() => {});
    }
  } catch {
    // Audio silently skipped when unavailable or blocked
  }
}

function getSnapNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (sharedSnapNoiseBuffer && sharedSnapNoiseBuffer.sampleRate === ctx.sampleRate) {
    return sharedSnapNoiseBuffer;
  }
  const len = Math.floor(ctx.sampleRate * 0.045);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) {
    // Sharp initial plastic impact transient followed by rapid exponential decay
    const t = i / ctx.sampleRate;
    const attack = Math.min(1, t / 0.0005);
    const env = attack * Math.exp(-t / 0.0048);
    data[i] = (Math.random() * 2 - 1) * env;
  }
  sharedSnapNoiseBuffer = buffer;
  return buffer;
}

function getSlideNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (sharedSlideNoiseBuffer && sharedSlideNoiseBuffer.sampleRate === ctx.sampleRate) {
    return sharedSlideNoiseBuffer;
  }
  const len = Math.floor(ctx.sampleRate * 0.35);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    // Slightly smoothed noise resembling lubricated ABS plastic glide
    const white = Math.random() * 2 - 1;
    last = last * 0.52 + white * 0.48;
    data[i] = last;
  }
  sharedSlideNoiseBuffer = buffer;
  return buffer;
}

function jitter(amount = 0.08): number {
  return 1 + (Math.random() * 2 - 1) * amount;
}

/**
 * Plays a soft magnetic breakaway tick + silky lubricated plastic glide as a layer starts rotating.
 */
export function playMagneticTurnStartSound(
  durationMs: number,
  isDouble: boolean,
  isBig: boolean,
  isTip = false,
): void {
  try {
    withRunningAudio((ctx, out) => {
      const now = ctx.currentTime;
      const durSec = Math.max(0.045, Math.min(1.2, durationMs / 1000));
      const pJitter = jitter(0.09);

      // Subtle magnet separation micro-tick
      const tick = ctx.createBufferSource();
      tick.buffer = getSnapNoiseBuffer(ctx);
      const tickFilter = ctx.createBiquadFilter();
      tickFilter.type = 'bandpass';
      tickFilter.frequency.setValueAtTime(
        (isTip ? 3400 : isBig ? 1850 : 2550) * pJitter,
        now,
      );
      tickFilter.Q.setValueAtTime(3.2, now);
      const tickGain = ctx.createGain();
      tickGain.gain.setValueAtTime(isTip ? 0.04 : isBig ? 0.055 : 0.048, now);
      tickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.016);
      tick.connect(tickFilter);
      tickFilter.connect(tickGain);
      tickGain.connect(out);
      tick.start(now);

      // Brushed lubricated ABS plastic glide across the turn
      const slide = ctx.createBufferSource();
      slide.buffer = getSlideNoiseBuffer(ctx);
      slide.loop = true;
      const slideFilter = ctx.createBiquadFilter();
      slideFilter.type = 'bandpass';
      const baseSlide = isTip ? 1900 : isBig ? 820 : 1220;
      slideFilter.frequency.setValueAtTime(baseSlide * 0.8 * pJitter, now);
      slideFilter.frequency.linearRampToValueAtTime(
        baseSlide * (isDouble ? 1.42 : 1.24) * pJitter,
        now + durSec * 0.45,
      );
      slideFilter.frequency.linearRampToValueAtTime(baseSlide * 0.9 * pJitter, now + durSec);
      slideFilter.Q.setValueAtTime(isBig ? 1.7 : 2.1, now);

      const slideGain = ctx.createGain();
      const slowAtten = durSec > 0.35 ? 0.6 : 1;
      const peak = (isTip ? 0.022 : isBig ? 0.052 : 0.038) * slowAtten;
      slideGain.gain.setValueAtTime(0.001, now);
      slideGain.gain.linearRampToValueAtTime(peak, now + Math.min(0.03, durSec * 0.25));
      slideGain.gain.exponentialRampToValueAtTime(0.001, now + durSec);

      slide.connect(slideFilter);
      slideFilter.connect(slideGain);
      slideGain.connect(out);
      slide.start(now);
      slide.stop(now + durSec + 0.01);
    });
  } catch {
    // Audio silently skipped when unavailable or blocked
  }
}

/**
 * Plays a light magnetic detent pass click midway through a 180° double turn.
 */
export function playMagneticDetentPassSound(isBig: boolean): void {
  try {
    withRunningAudio((ctx, out) => {
      const now = ctx.currentTime;
      const pJitter = jitter(0.08);
      const src = ctx.createBufferSource();
      src.buffer = getSnapNoiseBuffer(ctx);

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime((isBig ? 1700 : 2450) * pJitter, now);
      filter.Q.setValueAtTime(3.0, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(isBig ? 0.075 : 0.068, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.02);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      src.start(now);
    });
  } catch {
    // Audio silently skipped when unavailable or blocked
  }
}

/**
 * Plays a realistic magnetic speedcube snap-clack when a turn locks into place:
 * sharp plastic impact transient + hollow ABS core resonance + subtle secondary magnet bounce.
 */
export function playMagneticSnapSound(
  isDouble: boolean,
  isBig: boolean,
  isTip = false,
): void {
  try {
    withRunningAudio((ctx, out) => {
      const now = ctx.currentTime;
      const pJitter = jitter(0.085);
      const gJitter = jitter(0.1);

      // 1) Primary crisp ABS plastic clack
      const clack = ctx.createBufferSource();
      clack.buffer = getSnapNoiseBuffer(ctx);
      const clackFilter = ctx.createBiquadFilter();
      clackFilter.type = 'bandpass';
      const clackFreq = isTip ? 3200 : isBig ? 1720 : isDouble ? 2480 : 2320;
      clackFilter.frequency.setValueAtTime(clackFreq * pJitter, now);
      clackFilter.Q.setValueAtTime(isTip ? 2.9 : 2.35, now);

      const clackGain = ctx.createGain();
      clackGain.gain.setValueAtTime((isTip ? 0.14 : isBig ? 0.24 : 0.21) * gJitter, now);
      clackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.032);

      clack.connect(clackFilter);
      clackFilter.connect(clackGain);
      clackGain.connect(out);
      clack.start(now);

      // 2) Crisp high-frequency neodymium magnet click edge
      const ping = ctx.createBufferSource();
      ping.buffer = getSnapNoiseBuffer(ctx);
      const pingFilter = ctx.createBiquadFilter();
      pingFilter.type = 'highpass';
      pingFilter.frequency.setValueAtTime((isTip ? 4200 : isBig ? 2800 : 3600) * pJitter, now);
      const pingGain = ctx.createGain();
      pingGain.gain.setValueAtTime((isTip ? 0.055 : 0.075) * gJitter, now);
      pingGain.gain.exponentialRampToValueAtTime(0.001, now + 0.015);
      ping.connect(pingFilter);
      pingFilter.connect(pingGain);
      pingGain.connect(out);
      ping.start(now);

      // 3) Hollow ABS cubie body thock resonance
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      const baseFreq = isTip ? 460 : isBig ? 225 : isDouble ? 350 : 320;
      osc.frequency.setValueAtTime(baseFreq * 1.48 * pJitter, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.42 * pJitter, now + 0.034);

      const oscGain = ctx.createGain();
      oscGain.gain.setValueAtTime((isTip ? 0.06 : isBig ? 0.13 : 0.105) * gJitter, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.038);

      osc.connect(oscGain);
      oscGain.connect(out);
      osc.start(now);
      osc.stop(now + 0.042);

      // 4) Subtle secondary magnetic attraction micro-bounce ("clack-tik")
      const bounceDelay = (isTip ? 0.007 : isBig ? 0.012 : 0.0095) * jitter(0.14);
      const bounceAt = now + bounceDelay;
      const bounce = ctx.createBufferSource();
      bounce.buffer = getSnapNoiseBuffer(ctx);
      const bounceFilter = ctx.createBiquadFilter();
      bounceFilter.type = 'bandpass';
      bounceFilter.frequency.setValueAtTime(clackFreq * 1.28 * pJitter, bounceAt);
      bounceFilter.Q.setValueAtTime(3.1, bounceAt);
      const bounceGain = ctx.createGain();
      bounceGain.gain.setValueAtTime((isTip ? 0.045 : isBig ? 0.072 : 0.062) * gJitter, bounceAt);
      bounceGain.gain.exponentialRampToValueAtTime(0.001, bounceAt + 0.02);

      bounce.connect(bounceFilter);
      bounceFilter.connect(bounceGain);
      bounceGain.connect(out);
      bounce.start(bounceAt);
    });
  } catch {
    // Audio silently skipped when unavailable or blocked
  }
}
