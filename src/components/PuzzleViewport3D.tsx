import { forwardRef, memo, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import {
  BLANK_COLOR_HEX,
  COLOR_PALETTE,
  FaceId,
  StickerColor,
} from '../cube/cubeModel';
import {
  PYRAMINX_FACE_ORDER,
  PYRAMINX_PALETTE,
  PyraminxColor,
  PyraminxFace,
} from '../cube/pyraminx';
import {
  MEGAMINX_FACE_GEOMETRY,
  MEGAMINX_FACE_NORMALS,
  MEGAMINX_FACE_ORDER,
  MEGAMINX_PALETTE,
  MEGAMINX_TOPOLOGY,
  MegaminxColor,
  MegaminxFace,
} from '../cube/megaminx';
import {
  FACE_ORDER,
  GHOST_BASIS,
  GHOST_GEOMETRY,
} from '../cube/ghostCube';
import {
  HELICOPTER_EDGE_AXES,
  HELICOPTER_GEOMETRY,
  HELICOPTER_SHELL_HALF,
  HelicopterColor,
  HelicopterMove,
} from '../cube/helicopterCube';
import {
  createBeveledPlanarTileGeometry,
  createFlorianTileGeometry,
  createMagnetCapsuleTexture,
  createShellRoughnessTexture,
  createStudioBackdropTexture,
  createStudioShadowTexture,
  easeMagneticTurn,
  playMagneticDetentPassSound,
  playMagneticSnapSound,
  playMagneticTurnStartSound,
  RoundedCornerRadii,
} from '../cube/speedcubeVisuals';
import { AnySticker, PuzzleType } from '../cube/puzzleTypes';

export type CameraPreset = 'iso' | 'front' | 'back';

export interface AnimatedMoveRequest {
  move: string;
  fromStickers?: AnySticker[];
  fromCenterOri?: number[];
  nextStickers: AnySticker[];
  nextCenterOri?: number[];
  durationMs?: number;
  onComplete?: () => void;
}

export interface PuzzleViewport3DHandle {
  enqueueMove: (req: AnimatedMoveRequest) => void;
  clearQueue: () => void;
  setCameraPreset: (preset: CameraPreset) => void;
}

interface PuzzleViewport3DProps {
  puzzle: PuzzleType;
  stickers: AnySticker[];
  ghostCenterOri?: number[];
  paintModeEnabled: boolean;
  showFaceLabels: boolean;
  showTurnArrows?: boolean;
  magnetView?: boolean;
  magnetSound?: boolean;
  previewMove?: string | null;
  onStickerClick?: (stickerIndex: number) => void;
}

function getNxNStickerIndex(
  n: number,
  ix: number,
  iy: number,
  iz: number,
  face: FaceId,
): number {
  const perFace = n * n;
  switch (face) {
    case 'U':
      return 0 * perFace + iz * n + ix;
    case 'R':
      return 1 * perFace + (n - 1 - iy) * n + (n - 1 - iz);
    case 'F':
      return 2 * perFace + (n - 1 - iy) * n + ix;
    case 'D':
      return 3 * perFace + (n - 1 - iz) * n + ix;
    case 'L':
      return 4 * perFace + (n - 1 - iy) * n + iz;
    case 'B':
      return 5 * perFace + (n - 1 - iy) * n + (n - 1 - ix);
  }
}

function createContactShadowTexture(): THREE.CanvasTexture {
  return createStudioShadowTexture();
}

function createFaceLabelTexture(tag: string, sublabel: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 144;
  canvas.height = 84;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 144, 84);

  ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(10, 10, 124, 64, 12);
  } else {
    ctx.rect(10, 10, 124, 64);
  }
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 24px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(tag, 72, 33);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(sublabel, 72, 56);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPolyhedronGeometry(
  triangles: [THREE.Vector3, THREE.Vector3, THREE.Vector3][],
  shrinkFactor = 1.0,
): THREE.BufferGeometry {
  const centroid = new THREE.Vector3();
  const pts: THREE.Vector3[] = [];
  for (const tri of triangles) {
    pts.push(tri[0], tri[1], tri[2]);
  }
  for (const p of pts) centroid.add(p);
  centroid.divideScalar(pts.length || 1);

  const positions = new Float32Array(triangles.length * 9);
  let ptr = 0;
  for (const [a, b, c] of triangles) {
    for (const v of [a, b, c]) {
      positions[ptr++] = centroid.x + (v.x - centroid.x) * shrinkFactor;
      positions[ptr++] = centroid.y + (v.y - centroid.y) * shrinkFactor;
      positions[ptr++] = centroid.z + (v.z - centroid.z) * shrinkFactor;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

function createOutwardOrientedTriangle(
  a: THREE.Vector3,
  b: THREE.Vector3,
  c: THREE.Vector3,
  outwardRef: THREE.Vector3,
): [THREE.Vector3, THREE.Vector3, THREE.Vector3] {
  const ab = new THREE.Vector3().subVectors(b, a);
  const ac = new THREE.Vector3().subVectors(c, a);
  const n = new THREE.Vector3().crossVectors(ab, ac);
  const triCenter = new THREE.Vector3().add(a).add(b).add(c).divideScalar(3);
  if (n.dot(new THREE.Vector3().subVectors(triCenter, outwardRef)) < 0) {
    return [a, c, b];
  }
  return [a, b, c];
}

function createConvexPolyGeometryFromTriangles(
  tris: [THREE.Vector3, THREE.Vector3, THREE.Vector3][],
  shrinkFactor: number,
): THREE.BufferGeometry {
  const center = new THREE.Vector3();
  let count = 0;
  for (const t of tris) {
    center.add(t[0]).add(t[1]).add(t[2]);
    count += 3;
  }
  center.divideScalar(count || 1);
  const oriented = tris.map(([a, b, c]) => createOutwardOrientedTriangle(a, b, c, center));
  return createPolyhedronGeometry(oriented, shrinkFactor);
}

function createInsetTriangleStickerGeometry(
  a: THREE.Vector3,
  b: THREE.Vector3,
  c: THREE.Vector3,
  faceNormal: THREE.Vector3,
  insetScale = 0.84,
  lift = 0.008,
): THREE.BufferGeometry {
  return createBeveledPlanarTileGeometry([a, b, c], faceNormal, insetScale, lift, 0.026, 0.88);
}

function createPlanarPolygonStickerGeometry(
  pts3D: THREE.Vector3[],
  faceNormal: THREE.Vector3,
  insetScale: number,
  lift: number,
): THREE.BufferGeometry {
  return createBeveledPlanarTileGeometry(pts3D, faceNormal, insetScale, lift, 0.028, 0.88);
}

function createBevelWedgeGeometry(
  outerPolys: THREE.Vector3[][],
  innerPoint: THREE.Vector3,
  centroidRef: THREE.Vector3,
  shrink = 0.96,
): THREE.BufferGeometry {
  const tris: [THREE.Vector3, THREE.Vector3, THREE.Vector3][] = [];
  for (const poly of outerPolys) {
    const polyCtr = new THREE.Vector3();
    for (const p of poly) polyCtr.add(p);
    polyCtr.divideScalar(poly.length || 1);
    const shrunk = poly.map((p) => polyCtr.clone().lerp(p, shrink));
    for (let i = 1; i < shrunk.length - 1; i++) {
      tris.push([shrunk[0], shrunk[i], shrunk[i + 1]]);
    }
    for (let i = 0; i < shrunk.length; i++) {
      tris.push([shrunk[i], shrunk[(i + 1) % shrunk.length], innerPoint]);
    }
  }
  const oriented = tris.map(([a, b, c]) => createOutwardOrientedTriangle(a, b, c, centroidRef));
  return createPolyhedronGeometry(oriented, 1.0);
}

interface ArrowLayoutSpec {
  planeOffset: number;
  shape: 'roundRect' | 'circle';
  radius: number;
  cornerRadius?: number;
  isDouble: boolean;
  isTip?: boolean;
  isRingOnly?: boolean;
}

function buildRibbonLayerTriangles(
  center: THREE.Vector3,
  u: THREE.Vector3,
  v: THREE.Vector3,
  axisVec: THREE.Vector3,
  startAng: number,
  arcSpan: number,
  dir: number,
  rBase: number,
  shaftHalfW: number,
  headHalfW: number,
  headLen: number,
  barbBack: number,
  tailBackExt: number,
  tailHalfW: number,
  isDouble: boolean,
  pad: number,
  zOffsets: number[],
): THREE.BufferGeometry {
  const SEG = 26;
  const cx: number[] = [];
  const cy: number[] = [];

  for (let i = 0; i <= SEG; i++) {
    const t = i / SEG;
    const theta = startAng + dir * t * arcSpan;
    const rad = rBase * (0.72 + 0.28 * t);
    cx.push(Math.cos(theta) * rad);
    cy.push(Math.sin(theta) * rad);
  }

  const tx: number[] = [];
  const ty: number[] = [];
  const px: number[] = [];
  const py: number[] = [];
  for (let i = 0; i <= SEG; i++) {
    const i0 = Math.max(0, i - 1);
    const i1 = Math.min(SEG, i + 1);
    const dx = cx[i1] - cx[i0];
    const dy = cy[i1] - cy[i0];
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    tx.push(ux);
    ty.push(uy);
    px.push(-uy);
    py.push(ux);
  }

  if (tailBackExt > 0) {
    cx[0] -= tx[0] * tailBackExt;
    cy[0] -= ty[0] * tailBackExt;
  }

  const lx: number[] = [];
  const ly: number[] = [];
  const rx: number[] = [];
  const ry: number[] = [];
  for (let i = 0; i <= SEG; i++) {
    const t = i / SEG;
    const w =
      tailHalfW > 0
        ? Math.pow(t, 0.72) * (shaftHalfW - pad) + pad * (0.35 + 0.65 * Math.pow(t, 0.35))
        : Math.pow(t, 0.72) * shaftHalfW;
    lx.push(cx[i] + px[i] * w);
    ly.push(cy[i] + py[i] * w);
    rx.push(cx[i] - px[i] * w);
    ry.push(cy[i] - py[i] * w);
  }

  const tris2D: [number, number, number, number, number, number][] = [];
  const pushTri2D = (ax: number, ay: number, bx: number, by: number, ccx: number, ccy: number) => {
    tris2D.push([ax, ay, bx, by, ccx, ccy]);
  };

  for (let i = 0; i < SEG; i++) {
    pushTri2D(lx[i], ly[i], rx[i], ry[i], lx[i + 1], ly[i + 1]);
    pushTri2D(rx[i], ry[i], rx[i + 1], ry[i + 1], lx[i + 1], ly[i + 1]);
  }

  // Primary swept arrowhead
  const endCx = cx[SEG];
  const endCy = cy[SEG];
  const endTx = tx[SEG];
  const endTy = ty[SEG];
  const endPx = px[SEG];
  const endPy = py[SEG];

  const apexX = endCx + endTx * headLen;
  const apexY = endCy + endTy * headLen;
  const lBarbX = endCx + endTx * barbBack + endPx * headHalfW;
  const lBarbY = endCy + endTy * barbBack + endPy * headHalfW;
  const rBarbX = endCx + endTx * barbBack - endPx * headHalfW;
  const rBarbY = endCy + endTy * barbBack - endPy * headHalfW;

  pushTri2D(lx[SEG], ly[SEG], lBarbX, lBarbY, apexX, apexY);
  pushTri2D(lx[SEG], ly[SEG], apexX, apexY, rx[SEG], ry[SEG]);
  pushTri2D(rx[SEG], ry[SEG], apexX, apexY, rBarbX, rBarbY);

  // Secondary stacked chevron barbs for 180° / 144° double turns
  if (isDouble) {
    const k = Math.floor(SEG * 0.62);
    const kLead = Math.min(SEG - 1, k + 3);
    const kW = headHalfW * 0.88;
    const kBack = barbBack * 0.85;
    const lkBarbX = cx[k] + tx[k] * kBack + px[k] * kW;
    const lkBarbY = cy[k] + ty[k] * kBack + py[k] * kW;
    const rkBarbX = cx[k] + tx[k] * kBack - px[k] * kW;
    const rkBarbY = cy[k] + ty[k] * kBack - py[k] * kW;
    pushTri2D(lx[k], ly[k], lkBarbX, lkBarbY, lx[kLead], ly[kLead]);
    pushTri2D(rx[k], ry[k], rx[kLead], ry[kLead], rkBarbX, rkBarbY);
  }

  const positions = new Float32Array(tris2D.length * zOffsets.length * 9);
  let ptr = 0;
  for (const zOff of zOffsets) {
    const baseZ = center.clone().addScaledVector(axisVec, zOff);
    for (const [ax, ay, bx, by, ccx, ccy] of tris2D) {
      positions[ptr++] = baseZ.x + u.x * ax + v.x * ay;
      positions[ptr++] = baseZ.y + u.y * ax + v.y * ay;
      positions[ptr++] = baseZ.z + u.z * ax + v.z * ay;

      positions[ptr++] = baseZ.x + u.x * bx + v.x * by;
      positions[ptr++] = baseZ.y + u.y * bx + v.y * by;
      positions[ptr++] = baseZ.z + u.z * bx + v.z * by;

      positions[ptr++] = baseZ.x + u.x * ccx + v.x * ccy;
      positions[ptr++] = baseZ.y + u.y * ccx + v.y * ccy;
      positions[ptr++] = baseZ.z + u.z * ccx + v.z * ccy;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

// Module-scope scratch math objects (zero allocations inside tick loop)
const _axis = new THREE.Vector3();
const _camTargetPos = new THREE.Vector3();
const _pointer = new THREE.Vector2();
const _turnMat = new THREE.Matrix4();
const _mat4 = new THREE.Matrix4();
const _unitVec = new THREE.Vector3(1, 1, 1);
const _tmpVec = new THREE.Vector3();
const _tmpQuat = new THREE.Quaternion();
const _tmpEuler = new THREE.Euler();

const CAMERA_PRESETS: Record<PuzzleType, Record<CameraPreset, [number, number, number]>> = {
  '2x2': {
    iso: [4.2, 3.5, 4.7],
    front: [0.0, 0.35, 6.4],
    back: [-4.2, 3.1, -4.7],
  },
  '3x3': {
    iso: [4.7, 3.9, 5.2],
    front: [0.0, 0.4, 7.1],
    back: [-4.7, 3.4, -5.2],
  },
  '4x4': {
    iso: [4.9, 4.0, 5.4],
    front: [0.0, 0.4, 7.3],
    back: [-4.9, 3.5, -5.4],
  },
  '5x5': {
    iso: [5.0, 4.1, 5.5],
    front: [0.0, 0.4, 7.4],
    back: [-5.0, 3.6, -5.5],
  },
  '6x6': {
    iso: [5.1, 4.2, 5.6],
    front: [0.0, 0.4, 7.5],
    back: [-5.1, 3.6, -5.6],
  },
  '7x7': {
    iso: [5.2, 4.3, 5.7],
    front: [0.0, 0.4, 7.6],
    back: [-5.2, 3.7, -5.7],
  },
  ghost: {
    iso: [4.9, 4.1, 5.5],
    front: [0.0, 0.4, 7.4],
    back: [-4.9, 3.5, -5.5],
  },
  pyraminx: {
    iso: [3.2, 2.7, 4.9],
    front: [0.0, 0.5, 5.9],
    back: [-3.4, 2.4, -4.7],
  },
  megaminx: {
    iso: [4.1, 3.5, 5.0],
    front: [0.0, 1.4, 6.4],
    back: [-4.1, -2.5, -5.0],
  },
  helicopter: {
    iso: [4.8, 4.0, 5.4],
    front: [0.0, 0.4, 7.2],
    back: [-4.8, 3.5, -5.4],
  },
};

export const PuzzleViewport3D = memo(
  forwardRef<PuzzleViewport3DHandle, PuzzleViewport3DProps>(function PuzzleViewport3D(
    {
      puzzle,
      stickers,
      ghostCenterOri,
      paintModeEnabled,
      showFaceLabels,
      showTurnArrows = true,
      magnetView = false,
      magnetSound = true,
      previewMove = null,
      onStickerClick,
    },
    ref,
  ) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const [webglError, setWebglError] = useState<string | null>(null);

    const stickersRef = useRef(stickers);
    stickersRef.current = stickers;
    const ghostOriRef = useRef(ghostCenterOri ?? [0, 0, 0, 0, 0, 0]);
    ghostOriRef.current = ghostCenterOri ?? [0, 0, 0, 0, 0, 0];
    const paintModeRef = useRef(paintModeEnabled);
    paintModeRef.current = paintModeEnabled;
    const onStickerClickRef = useRef(onStickerClick);
    onStickerClickRef.current = onStickerClick;
    const showArrowsRef = useRef(showTurnArrows);
    showArrowsRef.current = showTurnArrows;
    const magnetViewRef = useRef(magnetView);
    magnetViewRef.current = magnetView;
    const magnetSoundRef = useRef(magnetSound);
    magnetSoundRef.current = magnetSound;
    const previewMoveRef = useRef(previewMove);
    previewMoveRef.current = previewMove;

    const controlsApiRef = useRef<{
      syncStickers: (s: AnySticker[], ori?: number[]) => void;
      enqueueMove: (req: AnimatedMoveRequest) => void;
      clearQueue: () => void;
      setCameraPreset: (preset: CameraPreset) => void;
      setLabelsVisible: (visible: boolean) => void;
      setMagnetView: (enabled: boolean) => void;
      refreshArrow: () => void;
    } | null>(null);

    useImperativeHandle(ref, () => ({
      enqueueMove: (req) => controlsApiRef.current?.enqueueMove(req),
      clearQueue: () => controlsApiRef.current?.clearQueue(),
      setCameraPreset: (preset) => controlsApiRef.current?.setCameraPreset(preset),
    }));

    useEffect(() => {
      controlsApiRef.current?.syncStickers(stickers, ghostCenterOri);
    }, [stickers, ghostCenterOri, puzzle]);

    useEffect(() => {
      controlsApiRef.current?.setLabelsVisible(showFaceLabels);
    }, [showFaceLabels]);

    useEffect(() => {
      controlsApiRef.current?.setMagnetView(magnetView);
    }, [magnetView]);

    useEffect(() => {
      controlsApiRef.current?.refreshArrow();
    }, [previewMove, showTurnArrows, puzzle]);

    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const isSoftwareGl = (() => {
        try {
          const probe = document.createElement('canvas').getContext('webgl2');
          if (!probe) return true;
          const ext = probe.getExtension('WEBGL_debug_renderer_info');
          const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
          const gpu = String(probe.getParameter(param));
          probe.getExtension('WEBGL_lose_context')?.loseContext();
          return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
        } catch {
          return true;
        }
      })();

      const width = container.clientWidth || 640;
      const height = container.clientHeight || 470;

      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: !isSoftwareGl,
          powerPreference: 'high-performance',
        });
      } catch {
        setWebglError(
          'WebGL is currently disabled or unavailable in your browser. You can still paint and solve using the 2D net.',
        );
        return;
      }

      const disposableGeos: THREE.BufferGeometry[] = [];
      const disposableMats: THREE.Material[] = [];
      const disposableTextures: THREE.Texture[] = [];

      const scene = new THREE.Scene();
      const backdropTex = createStudioBackdropTexture();
      disposableTextures.push(backdropTex);
      scene.background = backdropTex;

      const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 80);
      camera.position.set(...CAMERA_PRESETS[puzzle].iso);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.06;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
      renderer.setSize(width, height);
      renderer.shadowMap.enabled = false;
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.outline = 'none';

      // Studio environment reflections (RoomEnvironment PMREM) on all devices
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      const envRT = pmremGenerator.fromScene(roomEnv, 0.04);
      scene.environment = envRT.texture;
      roomEnv.dispose();
      pmremGenerator.dispose();

      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      // Balanced warm/cool 3-point studio lighting rig
      const hemiLight = new THREE.HemisphereLight(0xf8fbff, 0xcbd5e1, 0.90);
      scene.add(hemiLight);

      const keyLight = new THREE.DirectionalLight(0xfff6e8, 1.25);
      keyLight.position.set(6, 9, 7);
      scene.add(keyLight);

      const fillLight = new THREE.DirectionalLight(0xe2e8f0, 0.55);
      fillLight.position.set(-6, 3, 5);
      scene.add(fillLight);

      const rimLight = new THREE.DirectionalLight(0xbae6fd, 0.85);
      rimLight.position.set(-5, -3, -7);
      scene.add(rimLight);

      if (!isSoftwareGl) {
        RectAreaLightUniformsLib.init();
        const softboxTop = new THREE.RectAreaLight(0xffffff, 1.6, 8, 8);
        softboxTop.position.set(2, 8, 4);
        softboxTop.lookAt(0, 0, 0);
        scene.add(softboxTop);

        const softboxSide = new THREE.RectAreaLight(0xdbeafe, 1.2, 6, 5);
        softboxSide.position.set(-7, 2, -2);
        softboxSide.lookAt(0, 0, 0);
        scene.add(softboxSide);
      }

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enablePan = false;
      controls.enableZoom = true;
      controls.minDistance = 4.0;
      controls.maxDistance = 12;
      // Disable damping on software WebGL to prevent trailing frame lag
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.14;
      controls.rotateSpeed = 0.9;

      // Grounded contact shadow
      const shadowTex = createContactShadowTexture();
      disposableTextures.push(shadowTex);
      const shadowGeo = new THREE.PlaneGeometry(5.2, 5.2);
      disposableGeos.push(shadowGeo);
      const shadowMat = new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.72,
      });
      disposableMats.push(shadowMat);
      const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
      shadowPlane.rotation.x = -Math.PI / 2;
      shadowPlane.position.y = puzzle === 'pyraminx' ? -1.48 : -2.10;
      shadowPlane.matrixAutoUpdate = false;
      shadowPlane.updateMatrix();
      scene.add(shadowPlane);

      const puzzleRoot = new THREE.Group();
      scene.add(puzzleRoot);

      // Subtle micro-grain roughness map for precision molded ABS internal shells
      const shellRoughTex = createShellRoughnessTexture();
      disposableTextures.push(shellRoughTex);

      const bodyMat = new THREE.MeshStandardMaterial({
        color: 0x111318,
        roughness: 0.68,
        roughnessMap: shellRoughTex,
        metalness: 0.04,
        envMapIntensity: 0.65,
      });
      disposableMats.push(bodyMat);

      // Authentic GAN-style recessed circular magnet capsule materials
      const silverCapTex = createMagnetCapsuleTexture('silver');
      const limeCapTex = createMagnetCapsuleTexture('lime');
      const maxAniso = renderer.capabilities.getMaxAnisotropy();
      silverCapTex.anisotropy = maxAniso;
      limeCapTex.anisotropy = maxAniso;
      disposableTextures.push(silverCapTex, limeCapTex);

      const silverMagMat = new THREE.MeshStandardMaterial({
        map: silverCapTex,
        transparent: true,
        alphaTest: 0.08,
        roughness: 0.24,
        metalness: 0.35,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      });
      const limeMagMat = new THREE.MeshStandardMaterial({
        map: limeCapTex,
        transparent: true,
        alphaTest: 0.08,
        roughness: 0.24,
        metalness: 0.35,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      });
      disposableMats.push(silverMagMat, limeMagMat);

      const makeTileMaterial = (hex: string, doubleSide = false) =>
        new THREE.MeshPhysicalMaterial({
          color: hex,
          roughness: 0.12,
          metalness: 0.0,
          clearcoat: 1.0,
          clearcoatRoughness: 0.05,
          reflectivity: 0.92,
          side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        });

      const cubeMaterials: Record<StickerColor, THREE.MeshPhysicalMaterial> = {
        U: makeTileMaterial(COLOR_PALETTE.U.hex),
        R: makeTileMaterial(COLOR_PALETTE.R.hex),
        F: makeTileMaterial(COLOR_PALETTE.F.hex),
        D: makeTileMaterial(COLOR_PALETTE.D.hex),
        L: makeTileMaterial(COLOR_PALETTE.L.hex),
        B: makeTileMaterial(COLOR_PALETTE.B.hex),
        X: makeTileMaterial(BLANK_COLOR_HEX),
      };
      disposableMats.push(...Object.values(cubeMaterials));

      const cubeInstanceColors: Record<StickerColor, THREE.Color> = {
        U: new THREE.Color(COLOR_PALETTE.U.hex),
        R: new THREE.Color(COLOR_PALETTE.R.hex),
        F: new THREE.Color(COLOR_PALETTE.F.hex),
        D: new THREE.Color(COLOR_PALETTE.D.hex),
        L: new THREE.Color(COLOR_PALETTE.L.hex),
        B: new THREE.Color(COLOR_PALETTE.B.hex),
        X: new THREE.Color(BLANK_COLOR_HEX),
      };

      const pyrMaterials: Record<PyraminxColor, THREE.MeshPhysicalMaterial> = {
        F: makeTileMaterial(PYRAMINX_PALETTE.F.hex, true),
        R: makeTileMaterial(PYRAMINX_PALETTE.R.hex, true),
        L: makeTileMaterial(PYRAMINX_PALETTE.L.hex, true),
        D: makeTileMaterial(PYRAMINX_PALETTE.D.hex, true),
        X: makeTileMaterial(BLANK_COLOR_HEX, true),
      };
      disposableMats.push(...Object.values(pyrMaterials));

      const megaMaterials = {
        X: makeTileMaterial(BLANK_COLOR_HEX, true),
      } as Record<MegaminxColor, THREE.MeshPhysicalMaterial>;
      for (const f of MEGAMINX_FACE_ORDER) {
        megaMaterials[f] = makeTileMaterial(MEGAMINX_PALETTE[f].hex, true);
      }
      disposableMats.push(...Object.values(megaMaterials));

      interface StickerSpatialMeta {
        center: THREE.Vector3;
        normal: THREE.Vector3;
        size: number;
      }

      interface StickerInstanceSlot {
        stickerIndex: number;
        groupMesh: THREE.InstancedMesh;
        localIdx: number;
        restMatrix: THREE.Matrix4;
        center: THREE.Vector3;
        normal: THREE.Vector3;
        size: number;
      }

      interface MagnetInstanceSlot {
        groupMesh: THREE.InstancedMesh;
        localIdx: number;
        restMatrix: THREE.Matrix4;
      }

      interface PieceRecord {
        group?: THREE.Group;
        restPos: THREE.Vector3;
        instanceIdx?: number;
        restMatrix?: THREE.Matrix4;
        stickerSlots?: StickerInstanceSlot[];
        magnetSlots?: MagnetInstanceSlot[];
        stickerMetas?: StickerSpatialMeta[];
        tags: Record<string, boolean>;
        centerFace?: FaceId;
        ix?: number;
        iy?: number;
        iz?: number;
      }

      const pieces: PieceRecord[] = [];
      const stickerMeshesByIndex: THREE.Mesh[] = [];
      const stickerRaycastTargets: THREE.Object3D[] = [];
      let cubieBodyInstanced: THREE.InstancedMesh | null = null;
      const stickerInstMeshes: THREE.InstancedMesh[] = [];
      const stickerSlotByGlobalIdx: { mesh: THREE.InstancedMesh; localIdx: number }[] = [];
      let silverMagInstanced: THREE.InstancedMesh | null = null;
      let limeMagInstanced: THREE.InstancedMesh | null = null;
      let nxnTotalStickers = 0;

      // Flush recessed GAN-style circular magnet capsule disc for non-instanced puzzles
      const sharedPieceMagGeo = new THREE.CircleGeometry(0.14, 24);
      disposableGeos.push(sharedPieceMagGeo);
      const _zAxis = new THREE.Vector3(0, 0, 1);

      const addPieceMagnet = (
        grp: THREE.Group,
        pos: THREE.Vector3,
        dirOut: THREE.Vector3,
        variant: 'silver' | 'lime',
        scale = 1.0,
      ) => {
        const mag = new THREE.Mesh(
          sharedPieceMagGeo,
          variant === 'silver' ? silverMagMat : limeMagMat,
        );
        mag.position.copy(pos);
        mag.quaternion.setFromUnitVectors(_zAxis, dirOut.clone().normalize());
        mag.scale.setScalar(scale);
        mag.matrixAutoUpdate = false;
        mag.updateMatrix();
        grp.add(mag);
      };

      let getTurnSpec: (move: string) => {
        axis: [number, number, number];
        targetAngle: number;
        pred: (p: PieceRecord) => boolean;
        arrow: ArrowLayoutSpec;
      };

      const labelGroup = new THREE.Group();
      scene.add(labelGroup);

      if (puzzle === 'pyraminx') {
        const edgeLen = 3.85;
        const rBase = edgeLen / Math.sqrt(3);
        const H = edgeLen * Math.sqrt(2 / 3);
        const yTop = 0.72 * H;
        const yBot = -0.28 * H;

        const vU = new THREE.Vector3(0, yTop, 0);
        const vB = new THREE.Vector3(0, yBot, -rBase);
        const vL = new THREE.Vector3(-edgeLen / 2, yBot, rBase / 2);
        const vR = new THREE.Vector3(edgeLen / 2, yBot, rBase / 2);


        const pyrCoreGeo = new THREE.SphereGeometry(0.45, 16, 12);
        disposableGeos.push(pyrCoreGeo);
        const pyrCoreMesh = new THREE.Mesh(pyrCoreGeo, bodyMat);
        pyrCoreMesh.matrixAutoUpdate = false;
        pyrCoreMesh.updateMatrix();
        puzzleRoot.add(pyrCoreMesh);

        const pyrFaces: {
          id: PyraminxFace;
          verts: [THREE.Vector3, THREE.Vector3, THREE.Vector3];
        }[] = [
          { id: 'F', verts: [vU, vL, vR] },
          { id: 'R', verts: [vU, vR, vB] },
          { id: 'L', verts: [vU, vB, vL] },
          { id: 'D', verts: [vB, vL, vR] },
        ];

        const subTriCoords: Record<number, [[number, number], [number, number], [number, number]]> = {
          0: [[0, 0], [1 / 3, 0], [0, 1 / 3]],
          1: [[1 / 3, 0], [2 / 3, 0], [1 / 3, 1 / 3]],
          2: [[1 / 3, 0], [1 / 3, 1 / 3], [0, 1 / 3]],
          3: [[0, 1 / 3], [1 / 3, 1 / 3], [0, 2 / 3]],
          4: [[2 / 3, 0], [1, 0], [2 / 3, 1 / 3]],
          5: [[2 / 3, 0], [2 / 3, 1 / 3], [1 / 3, 1 / 3]],
          6: [[1 / 3, 1 / 3], [2 / 3, 1 / 3], [1 / 3, 2 / 3]],
          7: [[1 / 3, 1 / 3], [1 / 3, 2 / 3], [0, 2 / 3]],
          8: [[0, 2 / 3], [1 / 3, 2 / 3], [0, 1]],
        };

        const stickerTriVerts = new Array<[THREE.Vector3, THREE.Vector3, THREE.Vector3]>(36);
        const stickerNormals = new Array<THREE.Vector3>(36);

        pyrFaces.forEach(({ verts: [A, B, C] }, fIdx) => {
          const n = new THREE.Vector3()
            .crossVectors(new THREE.Vector3().subVectors(B, A), new THREE.Vector3().subVectors(C, A))
            .normalize();
          const fCenter = new THREE.Vector3().add(A).add(B).add(C).divideScalar(3);
          if (n.dot(fCenter) < 0) n.negate();

          for (let local = 0; local < 9; local++) {
            const [uv0, uv1, uv2] = subTriCoords[local];
            const pt = (u: number, v: number) =>
              A.clone()
                .addScaledVector(new THREE.Vector3().subVectors(B, A), u)
                .addScaledVector(new THREE.Vector3().subVectors(C, A), v);
            const idx = fIdx * 9 + local;
            stickerTriVerts[idx] = [pt(uv0[0], uv0[1]), pt(uv1[0], uv1[1]), pt(uv2[0], uv2[1])];
            stickerNormals[idx] = n;
          }
        });

        const addPieceStickers = (
          group: THREE.Group,
          indices: number[],
          metas: StickerSpatialMeta[],
        ) => {
          for (const idx of indices) {
            const [a, b, c] = stickerTriVerts[idx];
            const n = stickerNormals[idx];
            const stGeo = createInsetTriangleStickerGeometry(a, b, c, n, 0.89, 0.008);
            disposableGeos.push(stGeo);
            const col = (stickersRef.current[idx] as PyraminxColor) ?? 'X';
            const mesh = new THREE.Mesh(stGeo, pyrMaterials[col]);
            mesh.userData.stickerIndex = idx;
            mesh.layers.enable(1);
            mesh.matrixAutoUpdate = false;
            mesh.updateMatrix();
            group.add(mesh);
            stickerMeshesByIndex[idx] = mesh;
            stickerRaycastTargets.push(mesh);

            const ctr = new THREE.Vector3().add(a).add(b).add(c).divideScalar(3).addScaledVector(n, 0.044);
            const rad = ((ctr.distanceTo(a) + ctr.distanceTo(b) + ctr.distanceTo(c)) / 3) * 0.78;
            metas.push({ center: ctr, normal: n.clone(), size: Math.min(rad, 0.42) });
          }
        };

        const tipSpecs: {
          tag: string;
          vertex: THREE.Vector3;
          others: [THREE.Vector3, THREE.Vector3, THREE.Vector3];
          stickers: number[];
        }[] = [
          { tag: 'u', vertex: vU, others: [vL, vR, vB], stickers: [0, 18, 9] },
          { tag: 'l', vertex: vL, others: [vU, vR, vB], stickers: [4, 31, 26] },
          { tag: 'r', vertex: vR, others: [vU, vL, vB], stickers: [8, 13, 35] },
          { tag: 'b', vertex: vB, others: [vU, vL, vR], stickers: [17, 22, 27] },
        ];

        for (const spec of tipSpecs) {
          const p0 = spec.vertex;
          const p1 = spec.vertex.clone().lerp(spec.others[0], 1 / 3);
          const p2 = spec.vertex.clone().lerp(spec.others[1], 1 / 3);
          const p3 = spec.vertex.clone().lerp(spec.others[2], 1 / 3);
          const geo = createConvexPolyGeometryFromTriangles(
            [
              [p0, p1, p2],
              [p0, p2, p3],
              [p0, p3, p1],
              [p1, p2, p3],
            ],
            0.97,
          );
          disposableGeos.push(geo);
          const bodyMesh = new THREE.Mesh(geo, bodyMat);
          bodyMesh.matrixAutoUpdate = false;
          bodyMesh.updateMatrix();
          const grp = new THREE.Group();
          grp.add(bodyMesh);
          // Recessed silver magnet capsule on the inner tip mating wall
          const tipDir = spec.vertex.clone().normalize();
          addPieceMagnet(grp, spec.vertex.clone().multiplyScalar(0.675), tipDir.clone().negate(), 'silver', 0.92);
          const metas: StickerSpatialMeta[] = [];
          addPieceStickers(grp, spec.stickers, metas);
          puzzleRoot.add(grp);
          pieces.push({
            group: grp,
            restPos: new THREE.Vector3(0, 0, 0),
            stickerMetas: metas,
            tags: { [spec.tag]: true, [spec.tag.toUpperCase()]: true },
          });
        }

        const centerSpecs: {
          layer: 'U' | 'L' | 'R' | 'B';
          v: THREE.Vector3;
          w: [THREE.Vector3, THREE.Vector3, THREE.Vector3];
          stickers: number[];
        }[] = [
          { layer: 'U', v: vU, w: [vL, vR, vB], stickers: [2, 20, 11] },
          { layer: 'L', v: vL, w: [vU, vR, vB], stickers: [5, 32, 25] },
          { layer: 'R', v: vR, w: [vU, vL, vB], stickers: [7, 14, 34] },
          { layer: 'B', v: vB, w: [vU, vL, vR], stickers: [16, 23, 29] },
        ];

        for (const spec of centerSpecs) {
          const t0 = spec.v.clone().lerp(spec.w[0], 1 / 3);
          const t1 = spec.v.clone().lerp(spec.w[1], 1 / 3);
          const t2 = spec.v.clone().lerp(spec.w[2], 1 / 3);
          const c01 = new THREE.Vector3().add(spec.v).add(spec.w[0]).add(spec.w[1]).divideScalar(3);
          const c12 = new THREE.Vector3().add(spec.v).add(spec.w[1]).add(spec.w[2]).divideScalar(3);
          const c20 = new THREE.Vector3().add(spec.v).add(spec.w[2]).add(spec.w[0]).divideScalar(3);
          const geo = createConvexPolyGeometryFromTriangles(
            [
              [t0, t1, t2],
              [c01, c12, c20],
              [t0, t1, c01],
              [t1, t2, c12],
              [t2, t0, c20],
              [t0, c01, c20],
              [t1, c12, c01],
              [t2, c20, c12],
            ],
            0.97,
          );
          disposableGeos.push(geo);
          const bodyMesh = new THREE.Mesh(geo, bodyMat);
          bodyMesh.matrixAutoUpdate = false;
          bodyMesh.updateMatrix();
          const grp = new THREE.Group();
          grp.add(bodyMesh);
          const metas: StickerSpatialMeta[] = [];
          addPieceStickers(grp, spec.stickers, metas);
          puzzleRoot.add(grp);
          pieces.push({
            group: grp,
            restPos: new THREE.Vector3(0, 0, 0),
            stickerMetas: metas,
            tags: { [spec.layer]: true },
          });
        }

        const edgeSpecs: {
          layers: [string, string];
          v1: THREE.Vector3;
          v2: THREE.Vector3;
          o1: THREE.Vector3;
          o2: THREE.Vector3;
          stickers: number[];
        }[] = [
          { layers: ['U', 'L'], v1: vU, v2: vL, o1: vR, o2: vB, stickers: [1, 21] },
          { layers: ['U', 'R'], v1: vU, v2: vR, o1: vL, o2: vB, stickers: [3, 10] },
          { layers: ['L', 'R'], v1: vL, v2: vR, o1: vU, o2: vB, stickers: [6, 33] },
          { layers: ['U', 'B'], v1: vU, v2: vB, o1: vL, o2: vR, stickers: [19, 12] },
          { layers: ['L', 'B'], v1: vL, v2: vB, o1: vU, o2: vR, stickers: [24, 28] },
          { layers: ['R', 'B'], v1: vR, v2: vB, o1: vU, o2: vL, stickers: [15, 30] },
        ];

        for (const spec of edgeSpecs) {
          const p1 = spec.v1.clone().lerp(spec.v2, 1 / 3);
          const p2 = spec.v1.clone().lerp(spec.v2, 2 / 3);
          const ca = new THREE.Vector3().add(spec.v1).add(spec.v2).add(spec.o1).divideScalar(3);
          const cb = new THREE.Vector3().add(spec.v1).add(spec.v2).add(spec.o2).divideScalar(3);
          const geo = createConvexPolyGeometryFromTriangles(
            [
              [p1, p2, ca],
              [p1, p2, cb],
              [p1, ca, cb],
              [p2, ca, cb],
            ],
            0.97,
          );
          disposableGeos.push(geo);
          const bodyMesh = new THREE.Mesh(geo, bodyMat);
          bodyMesh.matrixAutoUpdate = false;
          bodyMesh.updateMatrix();
          const grp = new THREE.Group();
          grp.add(bodyMesh);
          const edgeMid = p1.clone().add(p2).multiplyScalar(0.5);
          const eDir = edgeMid.clone().normalize();
          const perpDir = new THREE.Vector3().subVectors(p2, p1).normalize();
          addPieceMagnet(grp, edgeMid.clone().addScaledVector(eDir, -0.30).addScaledVector(perpDir, 0.24), perpDir, 'lime', 0.88);
          addPieceMagnet(grp, edgeMid.clone().addScaledVector(eDir, -0.30).addScaledVector(perpDir, -0.24), perpDir.clone().negate(), 'lime', 0.88);
          const metas: StickerSpatialMeta[] = [];
          addPieceStickers(grp, spec.stickers, metas);
          puzzleRoot.add(grp);
          pieces.push({
            group: grp,
            restPos: new THREE.Vector3(0, 0, 0),
            stickerMetas: metas,
            tags: { [spec.layers[0]]: true, [spec.layers[1]]: true },
          });
        }

        const pyrLabels: { tag: string; sub: string; pos: THREE.Vector3 }[] = [
          { tag: 'U', sub: 'Top Apex', pos: vU.clone().multiplyScalar(1.22) },
          { tag: 'L', sub: 'Left Apex', pos: vL.clone().multiplyScalar(1.20) },
          { tag: 'R', sub: 'Right Apex', pos: vR.clone().multiplyScalar(1.20) },
          { tag: 'B', sub: 'Back Apex', pos: vB.clone().multiplyScalar(1.22) },
        ];
        for (const def of pyrLabels) {
          const tex = createFaceLabelTexture(def.tag, def.sub);
          disposableTextures.push(tex);
          const spMat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
          disposableMats.push(spMat);
          const sp = new THREE.Sprite(spMat);
          sp.position.copy(def.pos);
          sp.scale.set(0.68, 0.40, 1);
          sp.renderOrder = 20;
          labelGroup.add(sp);
        }

        const vertexMap: Record<string, THREE.Vector3> = { u: vU, l: vL, r: vR, b: vB };
        const axesMap: Record<string, [number, number, number]> = {
          u: vU.clone().normalize().toArray() as [number, number, number],
          l: vL.clone().normalize().toArray() as [number, number, number],
          r: vR.clone().normalize().toArray() as [number, number, number],
          b: vB.clone().normalize().toArray() as [number, number, number],
        };

        getTurnSpec = (move: string) => {
          const base = move[0];
          const prime = move.endsWith("'");
          const key = base.toLowerCase();
          const axis = axesMap[key];
          const vLen = vertexMap[key].length();
          const isTip = base === key;
          const targetAngle = prime ? (2 * Math.PI) / 3 : (-2 * Math.PI) / 3;
          return {
            axis,
            targetAngle,
            pred: (p: PieceRecord) => Boolean(p.tags[base]),
            arrow: {
              planeOffset: isTip ? vLen * 0.72 : vLen * 0.44,
              shape: 'circle',
              radius: isTip ? 0.56 : 1.05,
              isDouble: false,
              isTip,
              isRingOnly: true,
            },
          };
        };
      } else if (puzzle === 'megaminx') {
        const MEGA_SCALE = 1.48;

        const poly2Dto3D = (face: MegaminxFace, poly: [number, number][]): THREE.Vector3[] => {
          const g = MEGAMINX_FACE_GEOMETRY[face];
          return poly.map(([lx, ly]) =>
            new THREE.Vector3(
              (g.normal.x + g.right.x * lx + g.up.x * ly) * MEGA_SCALE,
              (g.normal.y + g.right.y * lx + g.up.y * ly) * MEGA_SCALE,
              (g.normal.z + g.right.z * lx + g.up.z * ly) * MEGA_SCALE,
            ),
          );
        };

        const megaCoreGeo = new THREE.SphereGeometry(0.95, 18, 14);
        disposableGeos.push(megaCoreGeo);
        const megaCoreMesh = new THREE.Mesh(megaCoreGeo, bodyMat);
        megaCoreMesh.matrixAutoUpdate = false;
        megaCoreMesh.updateMatrix();
        puzzleRoot.add(megaCoreMesh);

        const addMegaStickerMesh = (
          group: THREE.Group,
          stickerIdx: number,
          inset: number,
          metas: StickerSpatialMeta[],
        ) => {
          const faceIdx = Math.floor(stickerIdx / 11);
          const localIdx = stickerIdx % 11;
          const face = MEGAMINX_FACE_ORDER[faceIdx];
          const geom = MEGAMINX_FACE_GEOMETRY[face];
          const normal = new THREE.Vector3(geom.normal.x, geom.normal.y, geom.normal.z);
          const pts3D = poly2Dto3D(face, geom.stickerPolygons2D[localIdx]);
          const stGeo = createPlanarPolygonStickerGeometry(pts3D, normal, inset, 0.014);
          disposableGeos.push(stGeo);

          const col = (stickersRef.current[stickerIdx] as MegaminxColor) ?? 'X';
          const mesh = new THREE.Mesh(stGeo, megaMaterials[col]);
          mesh.userData.stickerIndex = stickerIdx;
          mesh.layers.enable(1);
          mesh.matrixAutoUpdate = false;
          mesh.updateMatrix();
          group.add(mesh);
          stickerMeshesByIndex[stickerIdx] = mesh;
          stickerRaycastTargets.push(mesh);

          const ctr = new THREE.Vector3();
          for (const p of pts3D) ctr.add(p);
          ctr.divideScalar(pts3D.length || 1).addScaledVector(normal, 0.046);
          let avgR = 0;
          for (const p of pts3D) avgR += ctr.distanceTo(p);
          avgR = (avgR / (pts3D.length || 1)) * inset;
          metas.push({ center: ctr, normal: normal.clone(), size: Math.min(avgR * 1.4, 0.42) });
        };

        for (let f = 0; f < 12; f++) {
          const face = MEGAMINX_FACE_ORDER[f];
          const geom = MEGAMINX_FACE_GEOMETRY[face];
          const pts3D = poly2Dto3D(face, geom.stickerPolygons2D[10]);
          const innerPt = new THREE.Vector3(
            geom.normal.x * MEGA_SCALE * 0.72,
            geom.normal.y * MEGA_SCALE * 0.72,
            geom.normal.z * MEGA_SCALE * 0.72,
          );
          const centroidRef = new THREE.Vector3(
            geom.normal.x * MEGA_SCALE * 0.86,
            geom.normal.y * MEGA_SCALE * 0.86,
            geom.normal.z * MEGA_SCALE * 0.86,
          );
          const bodyGeo = createBevelWedgeGeometry([pts3D], innerPt, centroidRef, 0.96);
          disposableGeos.push(bodyGeo);

          const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
          bodyMesh.matrixAutoUpdate = false;
          bodyMesh.updateMatrix();
          const grp = new THREE.Group();
          grp.add(bodyMesh);
          const metas: StickerSpatialMeta[] = [];
          addMegaStickerMesh(grp, f * 11 + 10, 0.91, metas);
          puzzleRoot.add(grp);
          pieces.push({
            group: grp,
            restPos: new THREE.Vector3(0, 0, 0),
            stickerMetas: metas,
            tags: { [face]: true },
          });
        }

        for (const [s0, s1] of MEGAMINX_TOPOLOGY.edges) {
          const f0 = MEGAMINX_FACE_ORDER[Math.floor(s0 / 11)];
          const f1 = MEGAMINX_FACE_ORDER[Math.floor(s1 / 11)];
          const p0 = poly2Dto3D(f0, MEGAMINX_FACE_GEOMETRY[f0].stickerPolygons2D[s0 % 11]);
          const p1 = poly2Dto3D(f1, MEGAMINX_FACE_GEOMETRY[f1].stickerPolygons2D[s1 % 11]);
          const n0 = MEGAMINX_FACE_NORMALS[f0];
          const n1 = MEGAMINX_FACE_NORMALS[f1];
          const midDir = new THREE.Vector3(n0.x + n1.x, n0.y + n1.y, n0.z + n1.z).normalize();
          const innerPt = midDir.clone().multiplyScalar(MEGA_SCALE * 0.75);
          const centroidRef = midDir.clone().multiplyScalar(MEGA_SCALE * 0.92);

          const bodyGeo = createBevelWedgeGeometry([p0, p1], innerPt, centroidRef, 0.96);
          disposableGeos.push(bodyGeo);

          const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
          bodyMesh.matrixAutoUpdate = false;
          bodyMesh.updateMatrix();
          const grp = new THREE.Group();
          grp.add(bodyMesh);
          const tanDir = new THREE.Vector3().crossVectors(
            new THREE.Vector3(n0.x, n0.y, n0.z),
            new THREE.Vector3(n1.x, n1.y, n1.z),
          ).normalize();
          addPieceMagnet(grp, midDir.clone().multiplyScalar(MEGA_SCALE * 0.88).addScaledVector(tanDir, 0.19), tanDir, 'lime', 0.72);
          addPieceMagnet(grp, midDir.clone().multiplyScalar(MEGA_SCALE * 0.88).addScaledVector(tanDir, -0.19), tanDir.clone().negate(), 'lime', 0.72);
          const metas: StickerSpatialMeta[] = [];
          addMegaStickerMesh(grp, s0, 0.91, metas);
          addMegaStickerMesh(grp, s1, 0.91, metas);
          puzzleRoot.add(grp);
          pieces.push({
            group: grp,
            restPos: new THREE.Vector3(0, 0, 0),
            stickerMetas: metas,
            tags: { [f0]: true, [f1]: true },
          });
        }

        for (const [s0, s1, s2] of MEGAMINX_TOPOLOGY.corners) {
          const f0 = MEGAMINX_FACE_ORDER[Math.floor(s0 / 11)];
          const f1 = MEGAMINX_FACE_ORDER[Math.floor(s1 / 11)];
          const f2 = MEGAMINX_FACE_ORDER[Math.floor(s2 / 11)];
          const p0 = poly2Dto3D(f0, MEGAMINX_FACE_GEOMETRY[f0].stickerPolygons2D[s0 % 11]);
          const p1 = poly2Dto3D(f1, MEGAMINX_FACE_GEOMETRY[f1].stickerPolygons2D[s1 % 11]);
          const p2 = poly2Dto3D(f2, MEGAMINX_FACE_GEOMETRY[f2].stickerPolygons2D[s2 % 11]);
          const n0 = MEGAMINX_FACE_NORMALS[f0];
          const n1 = MEGAMINX_FACE_NORMALS[f1];
          const n2 = MEGAMINX_FACE_NORMALS[f2];
          const triDir = new THREE.Vector3(n0.x + n1.x + n2.x, n0.y + n1.y + n2.y, n0.z + n1.z + n2.z).normalize();
          const innerPt = triDir.clone().multiplyScalar(MEGA_SCALE * 0.75);
          const centroidRef = triDir.clone().multiplyScalar(MEGA_SCALE * 0.95);

          const bodyGeo = createBevelWedgeGeometry([p0, p1, p2], innerPt, centroidRef, 0.96);
          disposableGeos.push(bodyGeo);

          const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
          bodyMesh.matrixAutoUpdate = false;
          bodyMesh.updateMatrix();
          const grp = new THREE.Group();
          grp.add(bodyMesh);
          addPieceMagnet(grp, triDir.clone().multiplyScalar(MEGA_SCALE * 0.88), triDir.clone().negate(), 'silver', 0.78);
          const metas: StickerSpatialMeta[] = [];
          addMegaStickerMesh(grp, s0, 0.91, metas);
          addMegaStickerMesh(grp, s1, 0.91, metas);
          addMegaStickerMesh(grp, s2, 0.91, metas);
          puzzleRoot.add(grp);
          pieces.push({
            group: grp,
            restPos: new THREE.Vector3(0, 0, 0),
            stickerMetas: metas,
            tags: { [f0]: true, [f1]: true, [f2]: true },
          });
        }

        for (const face of MEGAMINX_FACE_ORDER) {
          const n = MEGAMINX_FACE_NORMALS[face];
          const tex = createFaceLabelTexture(face, MEGAMINX_PALETTE[face].nameVi);
          disposableTextures.push(tex);
          const spMat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
          disposableMats.push(spMat);
          const sp = new THREE.Sprite(spMat);
          sp.position.set(n.x * MEGA_SCALE * 1.24, n.y * MEGA_SCALE * 1.24, n.z * MEGA_SCALE * 1.24);
          sp.scale.set(0.56, 0.33, 1);
          sp.renderOrder = 20;
          labelGroup.add(sp);
        }

        getTurnSpec = (move: string) => {
          const is2Prime = move.endsWith("2'");
          const is2 = !is2Prime && move.endsWith('2');
          const isPrime = !is2Prime && move.endsWith("'");
          const base = is2Prime
            ? move.slice(0, -2)
            : is2 || isPrime
              ? move.slice(0, -1)
              : move;
          const n = MEGAMINX_FACE_NORMALS[base as MegaminxFace];
          const unit = (2 * Math.PI) / 5;
          let targetAngle = -unit;
          if (isPrime) targetAngle = unit;
          else if (is2) targetAngle = -2 * unit;
          else if (is2Prime) targetAngle = 2 * unit;
          return {
            axis: [n.x, n.y, n.z] as [number, number, number],
            targetAngle,
            pred: (p: PieceRecord) => Boolean(p.tags[base]),
            arrow: {
              planeOffset: 1.56,
              shape: 'circle',
              radius: 0.74,
              isDouble: is2 || is2Prime,
            },
          };
        };
      } else if (puzzle === 'ghost') {
        const ghostCoreGeo = new THREE.BoxGeometry(1.15, 1.15, 1.15);
        disposableGeos.push(ghostCoreGeo);
        const ghostCoreMesh = new THREE.Mesh(ghostCoreGeo, bodyMat);
        const basisMat = new THREE.Matrix4().makeBasis(
          new THREE.Vector3(GHOST_BASIS.ax.x, GHOST_BASIS.ax.y, GHOST_BASIS.ax.z),
          new THREE.Vector3(GHOST_BASIS.ay.x, GHOST_BASIS.ay.y, GHOST_BASIS.ay.z),
          new THREE.Vector3(GHOST_BASIS.az.x, GHOST_BASIS.az.y, GHOST_BASIS.az.z),
        );
        ghostCoreMesh.quaternion.setFromRotationMatrix(basisMat);
        ghostCoreMesh.matrixAutoUpdate = false;
        ghostCoreMesh.updateMatrix();
        puzzleRoot.add(ghostCoreMesh);

        for (const piece of GHOST_GEOMETRY.pieces) {
          const tris3: [THREE.Vector3, THREE.Vector3, THREE.Vector3][] = piece.bodyTris.map(
            ([a, b, c]) => [
              new THREE.Vector3(a.x, a.y, a.z),
              new THREE.Vector3(b.x, b.y, b.z),
              new THREE.Vector3(c.x, c.y, c.z),
            ],
          );
          const bodyGeo = createPolyhedronGeometry(tris3, 0.968);
          disposableGeos.push(bodyGeo);

          const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
          bodyMesh.matrixAutoUpdate = false;
          bodyMesh.updateMatrix();
          const grp = new THREE.Group();
          grp.add(bodyMesh);

          const stickerMetas: StickerSpatialMeta[] = [];
          for (const fl of piece.facelets) {
            const pts = fl.poly3D.map((p) => new THREE.Vector3(p.x, p.y, p.z));
            const n = new THREE.Vector3(fl.normal.x, fl.normal.y, fl.normal.z);
            const stGeo = createPlanarPolygonStickerGeometry(pts, n, 0.91, 0.008);
            disposableGeos.push(stGeo);

            const col = (stickersRef.current[fl.stickerIndex] as StickerColor) ?? 'X';
            const stMesh = new THREE.Mesh(stGeo, cubeMaterials[col]);
            stMesh.userData.stickerIndex = fl.stickerIndex;
            stMesh.layers.enable(1);
            stMesh.matrixAutoUpdate = false;
            stMesh.updateMatrix();
            grp.add(stMesh);
            stickerMeshesByIndex[fl.stickerIndex] = stMesh;
            stickerRaycastTargets.push(stMesh);

            const ctr = new THREE.Vector3();
            for (const pt of pts) ctr.add(pt);
            ctr.divideScalar(pts.length || 1).addScaledVector(n, 0.046);
            let avgR = 0;
            for (const pt of pts) avgR += ctr.distanceTo(pt);
            avgR = (avgR / (pts.length || 1)) * 0.85;
            stickerMetas.push({ center: ctr, normal: n.clone(), size: Math.min(avgR * 1.25, 0.48) });
          }

          if (!piece.isCenterFace && piece.bodyTris.length > 0) {
            const pc = new THREE.Vector3();
            let cnt = 0;
            for (const tri of tris3) {
              pc.add(tri[0]).add(tri[1]).add(tri[2]);
              cnt += 3;
            }
            pc.divideScalar(cnt || 1);
            const pDir = pc.clone().normalize();
            const isGhostCorner = (piece.ix !== 1 ? 1 : 0) + (piece.iy !== 1 ? 1 : 0) + (piece.iz !== 1 ? 1 : 0) === 3;
            addPieceMagnet(grp, pc.clone().multiplyScalar(0.84), pDir.clone().negate(), isGhostCorner ? 'silver' : 'lime', 0.88);
          }

          puzzleRoot.add(grp);
          pieces.push({
            group: grp,
            restPos: new THREE.Vector3(0, 0, 0),
            stickerMetas,
            tags: {},
            centerFace: piece.isCenterFace,
            ix: piece.ix,
            iy: piece.iy,
            iz: piece.iz,
          });
        }

        const labelDist = 2.18;
        const labelDefs: { face: FaceId; sub: string; pos: [number, number, number] }[] = [
          { face: 'U', sub: 'Top', pos: [GHOST_BASIS.ay.x * labelDist, GHOST_BASIS.ay.y * labelDist, GHOST_BASIS.ay.z * labelDist] },
          { face: 'D', sub: 'Bottom', pos: [-GHOST_BASIS.ay.x * labelDist, -GHOST_BASIS.ay.y * labelDist, -GHOST_BASIS.ay.z * labelDist] },
          { face: 'F', sub: 'Front', pos: [GHOST_BASIS.az.x * labelDist, GHOST_BASIS.az.y * labelDist, GHOST_BASIS.az.z * labelDist] },
          { face: 'B', sub: 'Back', pos: [-GHOST_BASIS.az.x * labelDist, -GHOST_BASIS.az.y * labelDist, -GHOST_BASIS.az.z * labelDist] },
          { face: 'R', sub: 'Right', pos: [GHOST_BASIS.ax.x * labelDist, GHOST_BASIS.ax.y * labelDist, GHOST_BASIS.ax.z * labelDist] },
          { face: 'L', sub: 'Left', pos: [-GHOST_BASIS.ax.x * labelDist, -GHOST_BASIS.ax.y * labelDist, -GHOST_BASIS.ax.z * labelDist] },
        ];
        for (const def of labelDefs) {
          const tex = createFaceLabelTexture(def.face, def.sub);
          disposableTextures.push(tex);
          const spMat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
          disposableMats.push(spMat);
          const sp = new THREE.Sprite(spMat);
          sp.position.set(...def.pos);
          sp.scale.set(0.70, 0.40, 1);
          sp.renderOrder = 20;
          labelGroup.add(sp);
        }

        const ghostAxes: Record<FaceId, [number, number, number]> = {
          U: [GHOST_BASIS.ay.x, GHOST_BASIS.ay.y, GHOST_BASIS.ay.z],
          D: [-GHOST_BASIS.ay.x, -GHOST_BASIS.ay.y, -GHOST_BASIS.ay.z],
          R: [GHOST_BASIS.ax.x, GHOST_BASIS.ax.y, GHOST_BASIS.ax.z],
          L: [-GHOST_BASIS.ax.x, -GHOST_BASIS.ax.y, -GHOST_BASIS.ax.z],
          F: [GHOST_BASIS.az.x, GHOST_BASIS.az.y, GHOST_BASIS.az.z],
          B: [-GHOST_BASIS.az.x, -GHOST_BASIS.az.y, -GHOST_BASIS.az.z],
        };

        getTurnSpec = (move: string) => {
          const suffix = move.endsWith("'") ? "'" : move.endsWith('2') ? '2' : '';
          const face = (suffix ? move.slice(0, -1) : move) as FaceId;
          let targetAngle = -Math.PI / 2;
          if (suffix === "'") targetAngle = Math.PI / 2;
          else if (suffix === '2') targetAngle = -Math.PI;

          const axis = ghostAxes[face];
          const pred = (p: PieceRecord) => {
            switch (face) {
              case 'U': return p.iy === 2;
              case 'D': return p.iy === 0;
              case 'R': return p.ix === 2;
              case 'L': return p.ix === 0;
              case 'F': return p.iz === 2;
              case 'B': return p.iz === 0;
            }
          };
          return {
            axis,
            targetAngle,
            pred,
            arrow: {
              planeOffset: 2.02,
              shape: 'circle',
              radius: 0.82,
              isDouble: suffix === '2',
            },
          };
        };
      } else if (puzzle === 'helicopter') {
        const heliCoreGeo = new THREE.SphereGeometry(0.82, 18, 14);
        disposableGeos.push(heliCoreGeo);
        const heliCoreMesh = new THREE.Mesh(heliCoreGeo, bodyMat);
        heliCoreMesh.matrixAutoUpdate = false;
        heliCoreMesh.updateMatrix();
        puzzleRoot.add(heliCoreMesh);

        for (const piece of HELICOPTER_GEOMETRY.pieces) {
          const tris3: [THREE.Vector3, THREE.Vector3, THREE.Vector3][] = piece.bodyTris.map(
            ([a, b, c]) => [
              new THREE.Vector3(a.x, a.y, a.z),
              new THREE.Vector3(b.x, b.y, b.z),
              new THREE.Vector3(c.x, c.y, c.z),
            ],
          );
          const bodyGeo = createPolyhedronGeometry(tris3, 0.968);
          disposableGeos.push(bodyGeo);

          const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
          bodyMesh.matrixAutoUpdate = false;
          bodyMesh.updateMatrix();
          const grp = new THREE.Group();
          grp.add(bodyMesh);

          const stickerMetas: StickerSpatialMeta[] = [];
          for (const fl of piece.facelets) {
            const pts = fl.poly3D.map((p) => new THREE.Vector3(p.x, p.y, p.z));
            const n = new THREE.Vector3(fl.normal.x, fl.normal.y, fl.normal.z);
            const stGeo = createPlanarPolygonStickerGeometry(pts, n, 0.91, 0.008);
            disposableGeos.push(stGeo);

            const col = (stickersRef.current[fl.stickerIndex] as HelicopterColor) ?? 'X';
            const stMesh = new THREE.Mesh(stGeo, cubeMaterials[col]);
            stMesh.userData.stickerIndex = fl.stickerIndex;
            stMesh.layers.enable(1);
            stMesh.matrixAutoUpdate = false;
            stMesh.updateMatrix();
            grp.add(stMesh);
            stickerMeshesByIndex[fl.stickerIndex] = stMesh;
            stickerRaycastTargets.push(stMesh);

            const ctr = new THREE.Vector3();
            for (const pt of pts) ctr.add(pt);
            ctr.divideScalar(pts.length || 1).addScaledVector(n, 0.046);
            let avgR = 0;
            for (const pt of pts) avgR += ctr.distanceTo(pt);
            avgR = (avgR / (pts.length || 1)) * 0.85;
            stickerMetas.push({ center: ctr, normal: n.clone(), size: Math.min(avgR * 1.25, 0.44) });
          }

          if (piece.bodyTris.length > 0) {
            const pc = new THREE.Vector3();
            let cnt = 0;
            for (const tri of tris3) {
              pc.add(tri[0]).add(tri[1]).add(tri[2]);
              cnt += 3;
            }
            pc.divideScalar(cnt || 1);
            const pDir = pc.clone().normalize();
            addPieceMagnet(grp, pc.clone().multiplyScalar(0.84), pDir.clone().negate(), Object.keys(piece.tags).length >= 3 ? 'silver' : 'lime', 0.86);
          }

          puzzleRoot.add(grp);
          pieces.push({
            group: grp,
            restPos: new THREE.Vector3(0, 0, 0),
            stickerMetas,
            tags: piece.tags,
          });
        }

        const labelDist = HELICOPTER_SHELL_HALF + 0.68;
        const heliLabels: { face: FaceId; sub: string; pos: [number, number, number] }[] = [
          { face: 'U', sub: 'Top', pos: [0, labelDist, 0] },
          { face: 'D', sub: 'Bottom', pos: [0, -labelDist, 0] },
          { face: 'F', sub: 'Front', pos: [0, 0, labelDist] },
          { face: 'B', sub: 'Back', pos: [0, 0, -labelDist] },
          { face: 'R', sub: 'Right', pos: [labelDist, 0, 0] },
          { face: 'L', sub: 'Left', pos: [-labelDist, 0, 0] },
        ];
        for (const def of heliLabels) {
          const tex = createFaceLabelTexture(def.face, def.sub);
          disposableTextures.push(tex);
          const spMat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
          disposableMats.push(spMat);
          const sp = new THREE.Sprite(spMat);
          sp.position.set(...def.pos);
          sp.scale.set(0.70, 0.40, 1);
          sp.renderOrder = 20;
          labelGroup.add(sp);
        }

        getTurnSpec = (move: string) => {
          const axis =
            HELICOPTER_EDGE_AXES[move as HelicopterMove] ??
            ([0, 1 / Math.SQRT2, 1 / Math.SQRT2] as [number, number, number]);
          return {
            axis,
            targetAngle: -Math.PI,
            pred: (p: PieceRecord) => Boolean(p.tags[move]),
            arrow: {
              planeOffset: 1.98,
              shape: 'circle',
              radius: 0.78,
              isDouble: true,
            },
          };
        };
      } else {
        // --- Instanced NxN Cube (2x2..7x7 -> 3 draw calls total instead of up to 513) ---
        const n =
          puzzle === '2x2'
            ? 2
            : puzzle === '4x4'
              ? 4
              : puzzle === '5x5'
                ? 5
                : puzzle === '6x6'
                  ? 6
                  : puzzle === '7x7'
                    ? 7
                    : 3;
        const spacing =
          n === 2
            ? 1.25
            : n === 3
              ? 1.0
              : n === 4
                ? 0.78
                : n === 5
                  ? 0.64
                  : n === 6
                    ? 0.54
                    : 0.47;
        const cubieSize = spacing * 0.992;
        const stickerSize = spacing * 0.962;
        const stickerThickness = Math.max(0.014, spacing * 0.026);
        const stickerBevel = Math.max(0.004, spacing * 0.009);
        const stickerOffset = cubieSize / 2 - 0.001;
        const half = (n - 1) / 2;
        const cubeHalf = (n * spacing) / 2;
        nxnTotalStickers = 6 * n * n;

        // Sleek, crisp GAN-style stickerless shell (deep matte black internal walls)
        const cubieRadius = Math.min(cubieSize * 0.045, 0.032);
        const cubieGeo = new RoundedBoxGeometry(cubieSize, cubieSize, cubieSize, 2, cubieRadius);
        disposableGeos.push(cubieGeo);

        // Compact matte black internal core sphere (visible only inside deep corner cuts)
        const innerCoreGeo = new THREE.SphereGeometry(Math.max(0.45, cubeHalf * 0.62), 18, 14);
        disposableGeos.push(innerCoreGeo);
        const innerCoreMesh = new THREE.Mesh(innerCoreGeo, bodyMat);
        innerCoreMesh.matrixAutoUpdate = false;
        innerCoreMesh.updateMatrix();
        puzzleRoot.add(innerCoreMesh);

        const exteriorCount = n * n * n - Math.max(0, n - 2) ** 3;
        cubieBodyInstanced = new THREE.InstancedMesh(cubieGeo, bodyMat, exteriorCount);
        cubieBodyInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        cubieBodyInstanced.frustumCulled = false;

        const stickerInstMat = new THREE.MeshPhysicalMaterial({
          color: 0xffffff,
          roughness: 0.12,
          metalness: 0.0,
          clearcoat: 1.0,
          clearcoatRoughness: 0.05,
          reflectivity: 0.92,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        });
        disposableMats.push(stickerInstMat);

        // Canonical Florian-cut tile geometry bucketing (only 1-4 draw calls total!)
        interface TempStickerDef {
          idx: number;
          pieceIdx: number;
          color: StickerColor;
          matrix: THREE.Matrix4;
          center: THREE.Vector3;
          normal: THREE.Vector3;
        }
        const shapeBuckets = new Map<string, { radii: RoundedCornerRadii; items: TempStickerDef[] }>();

        interface TempMagDef {
          pieceIdx: number;
          pos: THREE.Vector3;
          dir: THREE.Vector3;
          variant: 'silver' | 'lime';
        }
        const silverMags: TempMagDef[] = [];
        const limeMags: TempMagDef[] = [];

        const faceConfigs: {
          face: FaceId;
          check: (ix: number, iy: number, iz: number) => boolean;
          pos: [number, number, number];
          rot: [number, number, number];
        }[] = [
          { face: 'U', check: (_, iy) => iy === n - 1, pos: [0, stickerOffset, 0], rot: [-Math.PI / 2, 0, 0] },
          { face: 'D', check: (_, iy) => iy === 0, pos: [0, -stickerOffset, 0], rot: [Math.PI / 2, 0, 0] },
          { face: 'R', check: (ix) => ix === n - 1, pos: [stickerOffset, 0, 0], rot: [0, Math.PI / 2, 0] },
          { face: 'L', check: (ix) => ix === 0, pos: [-stickerOffset, 0, 0], rot: [0, -Math.PI / 2, 0] },
          { face: 'F', check: (_, __, iz) => iz === n - 1, pos: [0, 0, stickerOffset], rot: [0, 0, 0] },
          { face: 'B', check: (_, __, iz) => iz === 0, pos: [0, 0, -stickerOffset], rot: [0, Math.PI, 0] },
        ];

        const innerFaces = [
          { dx: 1, dy: 0, dz: 0, check: (ix: number) => ix < n - 1 },
          { dx: -1, dy: 0, dz: 0, check: (ix: number) => ix > 0 },
          { dx: 0, dy: 1, dz: 0, check: (_: number, iy: number) => iy < n - 1 },
          { dx: 0, dy: -1, dz: 0, check: (_: number, iy: number) => iy > 0 },
          { dx: 0, dy: 0, dz: 1, check: (_: number, __: number, iz: number) => iz < n - 1 },
          { dx: 0, dy: 0, dz: -1, check: (_: number, __: number, iz: number) => iz > 0 },
        ];

        const localCorners: [number, number][] = [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ];
        const borderThresh = cubeHalf - spacing * 0.28;
        const _cornerWorld = new THREE.Vector3();
        const _rollQuat = new THREE.Quaternion();
        const _magOff = cubieSize / 2 + 0.005;
        const _faceBias = cubieSize * 0.21;

        let pieceIdx = 0;
        for (let ix = 0; ix < n; ix++) {
          for (let iy = 0; iy < n; iy++) {
            for (let iz = 0; iz < n; iz++) {
              if (ix > 0 && ix < n - 1 && iy > 0 && iy < n - 1 && iz > 0 && iz < n - 1) {
                continue;
              }
              const px = (ix - half) * spacing;
              const py = (iy - half) * spacing;
              const pz = (iz - half) * spacing;
              const restPos = new THREE.Vector3(px, py, pz);
              const restMatrix = new THREE.Matrix4().makeTranslation(px, py, pz);
              cubieBodyInstanced.setMatrixAt(pieceIdx, restMatrix);

              const extCount =
                (ix === 0 || ix === n - 1 ? 1 : 0) +
                (iy === 0 || iy === n - 1 ? 1 : 0) +
                (iz === 0 || iz === n - 1 ? 1 : 0);
              const isCorner = extCount === 3;
              const isEdge = extCount === 2;

              for (const cfg of faceConfigs) {
                if (!cfg.check(ix, iy, iz)) continue;
                const idx = getNxNStickerIndex(n, ix, iy, iz, cfg.face);
                const col = (stickersRef.current[idx] as StickerColor) ?? 'X';
                _tmpEuler.set(...cfg.rot);
                _tmpQuat.setFromEuler(_tmpEuler);
                _tmpVec.set(px + cfg.pos[0], py + cfg.pos[1], pz + cfg.pos[2]);
                const stNormal = new THREE.Vector3(0, 0, 1).applyQuaternion(_tmpQuat).normalize();

                // Compute exact Florian corner radii from world-space corner positions
                const absNx = Math.abs(stNormal.x) > 0.5;
                const absNy = Math.abs(stNormal.y) > 0.5;
                const desired: RoundedCornerRadii = [0, 0, 0, 0];
                for (let ci = 0; ci < 4; ci++) {
                  const [sx, sy] = localCorners[ci];
                  _cornerWorld
                    .set(sx * stickerSize * 0.48, sy * stickerSize * 0.48, 0)
                    .applyQuaternion(_tmpQuat)
                    .add(_tmpVec);
                  const bX = !absNx && Math.abs(_cornerWorld.x) > borderThresh;
                  const bY = !absNy && Math.abs(_cornerWorld.y) > borderThresh;
                  const bZ = absNx || absNy ? Math.abs(_cornerWorld.z) > borderThresh : false;
                  const borderHits = (bX ? 1 : 0) + (bY ? 1 : 0) + (bZ ? 1 : 0);

                  if (n === 2) {
                    desired[ci] =
                      borderHits >= 2
                        ? stickerSize * 0.03
                        : borderHits === 1
                          ? stickerSize * 0.05
                          : stickerSize * 0.24;
                  } else if (n === 3) {
                    if (borderHits >= 2) {
                      desired[ci] = stickerSize * 0.025;
                    } else if (borderHits === 1) {
                      desired[ci] = stickerSize * 0.045;
                    } else if (extCount === 1) {
                      // Center cap squircle
                      desired[ci] = stickerSize * 0.30;
                    } else if (isCorner) {
                      // Iconic deep Florian corner arc facing center
                      desired[ci] = stickerSize * 0.35;
                    } else {
                      // Edge piece inner arcs matching center squircle
                      desired[ci] = stickerSize * 0.31;
                    }
                  } else {
                    desired[ci] =
                      borderHits >= 2
                        ? stickerSize * 0.03
                        : borderHits === 1
                          ? stickerSize * 0.05
                          : stickerSize * 0.14;
                  }
                }

                // Canonicalize radii under 90° Z-rotations to minimize draw calls
                let bestShift = 0;
                let bestKey = '';
                let bestRadii: RoundedCornerRadii = desired;
                for (let k = 0; k < 4; k++) {
                  const cand: RoundedCornerRadii = [
                    desired[(0 + k) % 4],
                    desired[(1 + k) % 4],
                    desired[(2 + k) % 4],
                    desired[(3 + k) % 4],
                  ];
                  const key = cand.map((v) => Math.round(v * 1000)).join('_');
                  if (k === 0 || key < bestKey) {
                    bestKey = key;
                    bestShift = k;
                    bestRadii = cand;
                  }
                }

                if (bestShift !== 0) {
                  _rollQuat.setFromAxisAngle(_zAxis, bestShift * (Math.PI / 2));
                  _tmpQuat.multiply(_rollQuat);
                }
                const stRest = new THREE.Matrix4().compose(_tmpVec, _tmpQuat, _unitVec);

                if (!shapeBuckets.has(bestKey)) {
                  shapeBuckets.set(bestKey, { radii: bestRadii, items: [] });
                }
                shapeBuckets.get(bestKey)!.items.push({
                  idx,
                  pieceIdx,
                  color: col,
                  matrix: stRest,
                  center: _tmpVec.clone().addScaledVector(stNormal, stickerThickness + stickerBevel * 2),
                  normal: stNormal,
                });
              }

              // Place flush recessed GAN-style circular magnet capsules on corner & edge internal sidewalls
              if (isCorner || isEdge) {
                for (const inf of innerFaces) {
                  if (!inf.check(ix, iy, iz)) continue;
                  const dir = new THREE.Vector3(inf.dx, inf.dy, inf.dz);
                  const bx = inf.dx === 0 ? (ix === n - 1 ? _faceBias : ix === 0 ? -_faceBias : 0) : 0;
                  const by = inf.dy === 0 ? (iy === n - 1 ? _faceBias : iy === 0 ? -_faceBias : 0) : 0;
                  const bz = inf.dz === 0 ? (iz === n - 1 ? _faceBias : iz === 0 ? -_faceBias : 0) : 0;
                  const mPos = new THREE.Vector3(
                    px + inf.dx * _magOff + bx,
                    py + inf.dy * _magOff + by,
                    pz + inf.dz * _magOff + bz,
                  );
                  if (isCorner) {
                    silverMags.push({ pieceIdx, pos: mPos, dir, variant: 'silver' });
                  } else {
                    limeMags.push({ pieceIdx, pos: mPos, dir, variant: 'lime' });
                  }
                }
              }

              pieces.push({
                restPos,
                instanceIdx: pieceIdx,
                restMatrix,
                stickerSlots: [],
                magnetSlots: [],
                tags: {},
                ix,
                iy,
                iz,
              });
              pieceIdx++;
            }
          }
        }

        // Build one InstancedMesh per canonical Florian tile shape
        const tileCurveSegs = n >= 6 ? 4 : 7;
        for (const bucket of shapeBuckets.values()) {
          const bGeo = createFlorianTileGeometry(
            stickerSize,
            bucket.radii,
            stickerThickness,
            stickerBevel,
            tileCurveSegs,
          );
          disposableGeos.push(bGeo);

          const mesh = new THREE.InstancedMesh(bGeo, stickerInstMat, bucket.items.length);
          mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          mesh.frustumCulled = false;
          mesh.layers.enable(1);
          const indexMap: number[] = [];

          bucket.items.forEach((item, localIdx) => {
            mesh.setMatrixAt(localIdx, item.matrix);
            mesh.setColorAt(localIdx, cubeInstanceColors[item.color] ?? cubeInstanceColors.X);
            indexMap[localIdx] = item.idx;
            stickerSlotByGlobalIdx[item.idx] = { mesh, localIdx };
            pieces[item.pieceIdx].stickerSlots!.push({
              stickerIndex: item.idx,
              groupMesh: mesh,
              localIdx,
              restMatrix: item.matrix,
              center: item.center,
              normal: item.normal,
              size: stickerSize,
            });
          });
          mesh.userData.stickerIndexMap = indexMap;
          mesh.instanceMatrix.needsUpdate = true;
          if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
          stickerInstMeshes.push(mesh);
          stickerRaycastTargets.push(mesh);
          puzzleRoot.add(mesh);
        }

        // Build flush GAN-style circular magnet capsule InstancedMeshes (silver corners + lime edges)
        const podRadius = Math.max(0.06, Math.min(0.18, spacing * 0.21));
        const podGeo = new THREE.CircleGeometry(podRadius, 24);
        disposableGeos.push(podGeo);

        const buildMagInstanced = (defs: TempMagDef[], mat: THREE.Material) => {
          if (defs.length === 0) return null;
          const im = new THREE.InstancedMesh(podGeo, mat, defs.length);
          im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          im.frustumCulled = false;
          defs.forEach((md, localIdx) => {
            _tmpQuat.setFromUnitVectors(_zAxis, md.dir);
            const mRest = new THREE.Matrix4().compose(md.pos, _tmpQuat, _unitVec);
            im.setMatrixAt(localIdx, mRest);
            pieces[md.pieceIdx].magnetSlots!.push({
              groupMesh: im,
              localIdx,
              restMatrix: mRest,
            });
          });
          im.instanceMatrix.needsUpdate = true;
          puzzleRoot.add(im);
          return im;
        };

        silverMagInstanced = buildMagInstanced(silverMags, silverMagMat);
        limeMagInstanced = buildMagInstanced(limeMags, limeMagMat);

        cubieBodyInstanced.instanceMatrix.needsUpdate = true;
        puzzleRoot.add(cubieBodyInstanced);

        const labelDist = (half + 0.5) * spacing + 0.65;
        const labelDefs: { face: FaceId; sub: string; pos: [number, number, number] }[] = [
          { face: 'U', sub: 'Top', pos: [0, labelDist, 0] },
          { face: 'D', sub: 'Bottom', pos: [0, -labelDist + 0.1, 0] },
          { face: 'F', sub: 'Front', pos: [0, 0, labelDist] },
          { face: 'B', sub: 'Back', pos: [0, 0, -labelDist] },
          { face: 'R', sub: 'Right', pos: [labelDist, 0, 0] },
          { face: 'L', sub: 'Left', pos: [-labelDist, 0, 0] },
        ];
        for (const def of labelDefs) {
          const tex = createFaceLabelTexture(def.face, def.sub);
          disposableTextures.push(tex);
          const spMat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
          disposableMats.push(spMat);
          const sp = new THREE.Sprite(spMat);
          sp.position.set(...def.pos);
          sp.scale.set(0.72, 0.42, 1);
          sp.renderOrder = 20;
          labelGroup.add(sp);
        }

        getTurnSpec = (move: string) => {
          const suffix = move.endsWith("'") ? "'" : move.endsWith('2') ? '2' : '';
          const base = suffix ? move.slice(0, -1) : move;
          const isDouble = suffix === '2';
          let targetAngle = -Math.PI / 2;
          if (suffix === "'") targetAngle = Math.PI / 2;
          else if (isDouble) targetAngle = -Math.PI;

          const ringRadius = cubeHalf + 0.34;
          const faceArrowRadius = cubeHalf * 0.62;
          const faceArrowOffset = cubeHalf + 0.115;

          if (base === 'M') {
            return {
              axis: [-1, 0, 0],
              targetAngle,
              pred: (p) => p.ix === Math.floor(n / 2),
              arrow: { planeOffset: 0, shape: 'circle', radius: ringRadius, isDouble, isRingOnly: true },
            };
          }
          if (base === 'E') {
            return {
              axis: [0, -1, 0],
              targetAngle,
              pred: (p) => p.iy === Math.floor(n / 2),
              arrow: { planeOffset: 0, shape: 'circle', radius: ringRadius, isDouble, isRingOnly: true },
            };
          }
          if (base === 'S') {
            return {
              axis: [0, 0, 1],
              targetAngle,
              pred: (p) => p.iz === Math.floor(n / 2),
              arrow: { planeOffset: 0, shape: 'circle', radius: ringRadius, isDouble, isRingOnly: true },
            };
          }

          const is3Wide = base.startsWith('3') && base.endsWith('w');
          const isWide = !is3Wide && base.endsWith('w');
          const isInner3 = base.startsWith('3') && !base.endsWith('w');
          const isInner2 = base.startsWith('2');
          const face = (is3Wide || isInner3 || isInner2 ? base[1] : base[0]) as FaceId;

          const isInteriorSlice = isInner3 || isInner2;
          const planeOffset = isInner3
            ? (half - 2.0) * spacing
            : isInner2
              ? (half - 1.0) * spacing
              : faceArrowOffset;

          const predDepth = (coord: number | undefined, posMax: boolean) => {
            if (coord === undefined) return false;
            const d = posMax ? n - 1 - coord : coord;
            if (is3Wide) return d <= 2;
            if (isWide) return d <= 1;
            if (isInner3) return d === 2;
            if (isInner2) return d === 1;
            return d === 0;
          };

          const arrow: ArrowLayoutSpec = {
            planeOffset,
            shape: 'circle',
            radius: isInteriorSlice ? ringRadius : faceArrowRadius,
            isDouble,
            isRingOnly: isInteriorSlice,
          };

          switch (face) {
            case 'U':
              return { axis: [0, 1, 0], targetAngle, pred: (p) => predDepth(p.iy, true), arrow };
            case 'D':
              return { axis: [0, -1, 0], targetAngle, pred: (p) => predDepth(p.iy, false), arrow };
            case 'R':
              return { axis: [1, 0, 0], targetAngle, pred: (p) => predDepth(p.ix, true), arrow };
            case 'L':
              return { axis: [-1, 0, 0], targetAngle, pred: (p) => predDepth(p.ix, false), arrow };
            case 'F':
              return { axis: [0, 0, 1], targetAngle, pred: (p) => predDepth(p.iz, true), arrow };
            case 'B':
              return { axis: [0, 0, -1], targetAngle, pred: (p) => predDepth(p.iz, false), arrow };
          }
        };
      }

      labelGroup.visible = showFaceLabels;

      // --- 3D Turn Arrow Overlay (tapered charcoal ribbon + white halo + side sticker triangles) ---
      const arrowGroup = new THREE.Group();
      const ribbonGroup = new THREE.Group();
      const sideTrianglesGroup = new THREE.Group();
      arrowGroup.add(ribbonGroup, sideTrianglesGroup);
      scene.add(arrowGroup);

      const arrowRibbonFillMat = new THREE.MeshBasicMaterial({
        color: 0x262930,
        side: THREE.DoubleSide,
      });
      const arrowRibbonHaloMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        side: THREE.DoubleSide,
      });
      const sideTriFillMat = new THREE.MeshBasicMaterial({
        color: 0x0f172a,
        transparent: true,
        opacity: 0.80,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const sideTriHaloMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
        depthWrite: false,
      });

      disposableMats.push(
        arrowRibbonFillMat,
        arrowRibbonHaloMat,
        sideTriFillMat,
        sideTriHaloMat,
      );

      let dynamicArrowGeos: THREE.BufferGeometry[] = [];
      let displayedArrowMove: string | null = null;
      let displayedArrowVisible = false;
      let arrowSpinAxis: [number, number, number] = [0, 1, 0];

      function clearDynamicArrow() {
        while (ribbonGroup.children.length > 0) {
          ribbonGroup.remove(ribbonGroup.children[0]);
        }
        while (sideTrianglesGroup.children.length > 0) {
          sideTrianglesGroup.remove(sideTrianglesGroup.children[0]);
        }
        for (const g of dynamicArrowGeos) g.dispose();
        dynamicArrowGeos = [];
      }

      function rebuildArrowForMove(move: string | null, visible: boolean) {
        if (!visible || !move) {
          if (displayedArrowMove !== null || displayedArrowVisible) {
            clearDynamicArrow();
            displayedArrowMove = null;
            displayedArrowVisible = false;
          }
          arrowGroup.visible = false;
          return;
        }
        if (displayedArrowMove === move && displayedArrowVisible === visible) {
          arrowGroup.visible = true;
          return;
        }

        clearDynamicArrow();
        displayedArrowMove = move;
        displayedArrowVisible = true;
        arrowGroup.visible = true;
        ribbonGroup.rotation.set(0, 0, 0);
        sideTrianglesGroup.rotation.set(0, 0, 0);

        const spec = getTurnSpec(move);
        arrowSpinAxis = spec.axis;
        const axisVec = new THREE.Vector3(...spec.axis).normalize();
        const ref = Math.abs(axisVec.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
        const u = new THREE.Vector3().crossVectors(ref, axisVec).normalize();
        const v = new THREE.Vector3().crossVectors(axisVec, u).normalize();
        const center = axisVec.clone().multiplyScalar(spec.arrow.planeOffset);

        const dir = spec.targetAngle >= 0 ? 1 : -1;
        const layout = spec.arrow;
        const radius = layout.radius;

        // 1. Curved tapered ribbon arrow(s) with crisp white halo on the turning face / ring
        const pad = layout.isTip ? 0.032 : 0.044;
        if (layout.isRingOnly) {
          const shaftHalfW = radius * (layout.isTip ? 0.065 : 0.085);
          const headHalfW = shaftHalfW * 2.1;
          const headLen = headHalfW * 1.45;
          const barbBack = -headHalfW * 0.25;
          const arcSpan = layout.isDouble ? Math.PI * 0.64 : Math.PI * 0.54;
          const startAngles = [Math.PI * 0.22, Math.PI * 1.22];

          for (const startAng of startAngles) {
            const haloGeo = buildRibbonLayerTriangles(
              center, u, v, axisVec, startAng, arcSpan, dir, radius,
              shaftHalfW + pad, headHalfW + pad * 1.15, headLen + pad * 1.45, barbBack - pad * 0.65,
              pad * 1.3, pad, layout.isDouble, pad, [0],
            );
            const fillGeo = buildRibbonLayerTriangles(
              center, u, v, axisVec, startAng, arcSpan, dir, radius,
              shaftHalfW, headHalfW, headLen, barbBack,
              0, 0, layout.isDouble, 0, [0.007, -0.007],
            );
            dynamicArrowGeos.push(haloGeo, fillGeo);

            const haloMesh = new THREE.Mesh(haloGeo, arrowRibbonHaloMat);
            haloMesh.renderOrder = 15;
            const fillMesh = new THREE.Mesh(fillGeo, arrowRibbonFillMat);
            fillMesh.renderOrder = 16;
            ribbonGroup.add(haloMesh, fillMesh);
          }
        } else {
          const shaftHalfW = radius * 0.195;
          const headHalfW = shaftHalfW * 2.15;
          const headLen = headHalfW * 1.48;
          const barbBack = -headHalfW * 0.28;
          const startAng = dir < 0 ? Math.PI * 1.28 : -Math.PI * 0.28;
          const arcSpan = layout.isDouble ? Math.PI * 1.20 : Math.PI * 1.04;

          const haloGeo = buildRibbonLayerTriangles(
            center, u, v, axisVec, startAng, arcSpan, dir, radius,
            shaftHalfW + pad, headHalfW + pad * 1.15, headLen + pad * 1.45, barbBack - pad * 0.65,
            pad * 1.4, pad, layout.isDouble, pad, [0],
          );
          const fillGeo = buildRibbonLayerTriangles(
            center, u, v, axisVec, startAng, arcSpan, dir, radius,
            shaftHalfW, headHalfW, headLen, barbBack,
            0, 0, layout.isDouble, 0, [0.008, -0.008],
          );
          dynamicArrowGeos.push(haloGeo, fillGeo);

          const haloMesh = new THREE.Mesh(haloGeo, arrowRibbonHaloMat);
          haloMesh.renderOrder = 15;
          const fillMesh = new THREE.Mesh(fillGeo, arrowRibbonFillMat);
          fillMesh.renderOrder = 16;
          ribbonGroup.add(haloMesh, fillMesh);
        }

        // 2. Side-sticker directional triangles pointing along exact turn velocity
        const affectedPieces = pieces.filter(spec.pred);
        const sideFillPos: number[] = [];
        const sideHaloPos: number[] = [];
        const velTmp = new THREE.Vector3();
        const fwdTmp = new THREE.Vector3();
        const sideTmp = new THREE.Vector3();

        const appendSideTriangle = (
          ctr: THREE.Vector3,
          nrm: THREE.Vector3,
          fwd: THREE.Vector3,
          side: THREE.Vector3,
          r: number,
          shiftAlongFwd: number,
        ) => {
          const baseCtr = ctr.clone().addScaledVector(fwd, shiftAlongFwd);
          const pushTri = (arr: number[], scale: number, lift: number) => {
            const rs = r * scale;
            const tipX = baseCtr.x + fwd.x * (rs * 0.68) + nrm.x * lift;
            const tipY = baseCtr.y + fwd.y * (rs * 0.68) + nrm.y * lift;
            const tipZ = baseCtr.z + fwd.z * (rs * 0.68) + nrm.z * lift;

            const blX = baseCtr.x - fwd.x * (rs * 0.45) + side.x * (rs * 0.48) + nrm.x * lift;
            const blY = baseCtr.y - fwd.y * (rs * 0.45) + side.y * (rs * 0.48) + nrm.y * lift;
            const blZ = baseCtr.z - fwd.z * (rs * 0.45) + side.z * (rs * 0.48) + nrm.z * lift;

            const brX = baseCtr.x - fwd.x * (rs * 0.45) - side.x * (rs * 0.48) + nrm.x * lift;
            const brY = baseCtr.y - fwd.y * (rs * 0.45) - side.y * (rs * 0.48) + nrm.y * lift;
            const brZ = baseCtr.z - fwd.z * (rs * 0.45) - side.z * (rs * 0.48) + nrm.z * lift;

            arr.push(tipX, tipY, tipZ, blX, blY, blZ, brX, brY, brZ);
          };
          pushTri(sideHaloPos, 1.24, 0.015);
          pushTri(sideFillPos, 1.0, 0.020);
        };

        for (const p of affectedPieces) {
          const metas: StickerSpatialMeta[] = p.stickerSlots ?? p.stickerMetas ?? [];
          for (const meta of metas) {
            if (Math.abs(meta.normal.dot(axisVec)) >= 0.72) continue;
            velTmp.crossVectors(axisVec, meta.center).multiplyScalar(dir);
            fwdTmp.copy(velTmp).addScaledVector(meta.normal, -velTmp.dot(meta.normal));
            if (fwdTmp.lengthSq() < 1e-6) continue;
            fwdTmp.normalize();
            sideTmp.crossVectors(meta.normal, fwdTmp).normalize();

            if (layout.isDouble) {
              const r = meta.size * 0.25;
              appendSideTriangle(meta.center, meta.normal, fwdTmp, sideTmp, r, meta.size * 0.16);
              appendSideTriangle(meta.center, meta.normal, fwdTmp, sideTmp, r, -meta.size * 0.15);
            } else {
              const r = meta.size * 0.35;
              appendSideTriangle(meta.center, meta.normal, fwdTmp, sideTmp, r, 0);
            }
          }
        }

        if (sideFillPos.length > 0) {
          const sHaloGeo = new THREE.BufferGeometry();
          sHaloGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(sideHaloPos), 3));
          const sFillGeo = new THREE.BufferGeometry();
          sFillGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(sideFillPos), 3));
          dynamicArrowGeos.push(sHaloGeo, sFillGeo);

          const sHaloMesh = new THREE.Mesh(sHaloGeo, sideTriHaloMat);
          sHaloMesh.renderOrder = 11;
          const sFillMesh = new THREE.Mesh(sFillGeo, sideTriFillMat);
          sFillMesh.renderOrder = 12;
          sideTrianglesGroup.add(sHaloMesh, sFillMesh);
        }
      }

      // Animation & On-demand Render Loop
      const pivotGroup = new THREE.Group();
      puzzleRoot.add(pivotGroup);

      interface ActiveTurn {
        req: AnimatedMoveRequest;
        affected: PieceRecord[];
        axisVec: [number, number, number];
        targetAngle: number;
        startTime: number;
        durationMs: number;
        isDouble: boolean;
        isTip: boolean;
        midDetentPlayed: boolean;
      }

      const moveQueue: AnimatedMoveRequest[] = [];
      let activeTurn: ActiveTurn | null = null;
      let pendingCameraTarget: [number, number, number] | null = null;

      const ghostCenterAxisMap: Record<FaceId, THREE.Vector3> = {
        U: new THREE.Vector3(GHOST_BASIS.ay.x, GHOST_BASIS.ay.y, GHOST_BASIS.ay.z),
        D: new THREE.Vector3(-GHOST_BASIS.ay.x, -GHOST_BASIS.ay.y, -GHOST_BASIS.ay.z),
        R: new THREE.Vector3(GHOST_BASIS.ax.x, GHOST_BASIS.ax.y, GHOST_BASIS.ax.z),
        L: new THREE.Vector3(-GHOST_BASIS.ax.x, -GHOST_BASIS.ax.y, -GHOST_BASIS.ax.z),
        F: new THREE.Vector3(GHOST_BASIS.az.x, GHOST_BASIS.az.y, GHOST_BASIS.az.z),
        B: new THREE.Vector3(-GHOST_BASIS.az.x, -GHOST_BASIS.az.y, -GHOST_BASIS.az.z),
      };

      // Smooth twist-open Magnet Showcase Peek state (shows real GAN-style internal capsules!)
      const peekMove = puzzle === 'helicopter' ? 'UF' : 'U';
      const peekTargetAngle =
        puzzle === 'helicopter'
          ? -0.82
          : puzzle === 'pyraminx'
            ? -0.74
            : puzzle === 'megaminx'
              ? -0.58
              : -0.66;
      let peekCurrentAngle = 0;
      let peekActive = false;
      let peekAffected: PieceRecord[] = [];
      let peekAxisVec: [number, number, number] = [0, 1, 0];

      function attachPeekPivot() {
        const spec = getTurnSpec(peekMove);
        peekAxisVec = spec.axis;
        peekAffected = pieces.filter(spec.pred);
        if (!cubieBodyInstanced) {
          pivotGroup.rotation.set(0, 0, 0);
          for (const p of peekAffected) {
            if (p.group) {
              puzzleRoot.remove(p.group);
              pivotGroup.add(p.group);
            }
          }
        }
        peekActive = true;
      }

      function detachPeekPivot() {
        if (!peekActive) return;
        if (cubieBodyInstanced) {
          for (const p of peekAffected) {
            cubieBodyInstanced.setMatrixAt(p.instanceIdx!, p.restMatrix!);
            for (const slot of p.stickerSlots!) {
              slot.groupMesh.setMatrixAt(slot.localIdx, slot.restMatrix);
            }
            for (const ms of p.magnetSlots!) {
              ms.groupMesh.setMatrixAt(ms.localIdx, ms.restMatrix);
            }
          }
          cubieBodyInstanced.instanceMatrix.needsUpdate = true;
          for (const im of stickerInstMeshes) im.instanceMatrix.needsUpdate = true;
          if (silverMagInstanced) silverMagInstanced.instanceMatrix.needsUpdate = true;
          if (limeMagInstanced) limeMagInstanced.instanceMatrix.needsUpdate = true;
        } else {
          pivotGroup.rotation.set(0, 0, 0);
          for (const p of peekAffected) {
            if (p.group) {
              pivotGroup.remove(p.group);
              puzzleRoot.add(p.group);
              p.group.position.copy(p.restPos);
              p.group.rotation.set(0, 0, 0);
            }
          }
        }
        peekCurrentAngle = 0;
        peekActive = false;
        peekAffected = [];
      }

      function applyInstancedRotation(affected: PieceRecord[], axisVec: [number, number, number], angle: number) {
        _axis.set(...axisVec);
        _turnMat.makeRotationAxis(_axis, angle);
        for (const p of affected) {
          _mat4.multiplyMatrices(_turnMat, p.restMatrix!);
          cubieBodyInstanced!.setMatrixAt(p.instanceIdx!, _mat4);
          for (const slot of p.stickerSlots!) {
            _mat4.multiplyMatrices(_turnMat, slot.restMatrix);
            slot.groupMesh.setMatrixAt(slot.localIdx, _mat4);
          }
          for (const ms of p.magnetSlots!) {
            _mat4.multiplyMatrices(_turnMat, ms.restMatrix);
            ms.groupMesh.setMatrixAt(ms.localIdx, _mat4);
          }
        }
        cubieBodyInstanced!.instanceMatrix.needsUpdate = true;
        for (const im of stickerInstMeshes) im.instanceMatrix.needsUpdate = true;
        if (silverMagInstanced) silverMagInstanced.instanceMatrix.needsUpdate = true;
        if (limeMagInstanced) limeMagInstanced.instanceMatrix.needsUpdate = true;
      }

      function resetInstancedAffected(affected: PieceRecord[]) {
        for (const p of affected) {
          cubieBodyInstanced!.setMatrixAt(p.instanceIdx!, p.restMatrix!);
          for (const slot of p.stickerSlots!) {
            slot.groupMesh.setMatrixAt(slot.localIdx, slot.restMatrix);
          }
          for (const ms of p.magnetSlots!) {
            ms.groupMesh.setMatrixAt(ms.localIdx, ms.restMatrix);
          }
        }
        cubieBodyInstanced!.instanceMatrix.needsUpdate = true;
        for (const im of stickerInstMeshes) im.instanceMatrix.needsUpdate = true;
        if (silverMagInstanced) silverMagInstanced.instanceMatrix.needsUpdate = true;
        if (limeMagInstanced) limeMagInstanced.instanceMatrix.needsUpdate = true;
      }

      function syncStickersImmediate(next: AnySticker[], centerOri?: number[]) {
        if (stickerInstMeshes.length > 0) {
          for (let i = 0; i < nxnTotalStickers; i++) {
            const slot = stickerSlotByGlobalIdx[i];
            if (!slot) continue;
            const colorKey = (next[i] as StickerColor) ?? 'X';
            slot.mesh.setColorAt(slot.localIdx, cubeInstanceColors[colorKey] ?? cubeInstanceColors.X);
          }
          for (const im of stickerInstMeshes) {
            if (im.instanceColor) im.instanceColor.needsUpdate = true;
          }
          return;
        }

        const matDict =
          puzzle === 'pyraminx'
            ? pyrMaterials
            : puzzle === 'megaminx'
              ? megaMaterials
              : cubeMaterials;
        for (let i = 0; i < stickerMeshesByIndex.length; i++) {
          const mesh = stickerMeshesByIndex[i];
          if (!mesh) continue;
          const colorKey = next[i] ?? 'X';
          const targetMat = matDict[colorKey as keyof typeof matDict];
          if (targetMat && mesh.material !== targetMat) {
            mesh.material = targetMat;
          }
        }
        if (puzzle === 'ghost') {
          const ori = centerOri ?? ghostOriRef.current;
          for (const p of pieces) {
            if (!p.centerFace || !p.group) continue;
            const fi = FACE_ORDER.indexOf(p.centerFace);
            const steps = ori[fi] ?? 0;
            if (steps === 0) {
              p.group.quaternion.identity();
            } else {
              p.group.quaternion.setFromAxisAngle(ghostCenterAxisMap[p.centerFace], (-Math.PI / 2) * steps);
            }
          }
        }
      }

      if (puzzle === 'ghost') {
        syncStickersImmediate(stickersRef.current, ghostOriRef.current);
      }

      function syncDisplayedArrow() {
        const queuedMove = activeTurn ? activeTurn.req.move : moveQueue[0]?.move;
        const moveToShow =
          queuedMove ??
          (showArrowsRef.current ? (previewMoveRef.current ?? null) : null);
        rebuildArrowForMove(moveToShow, showArrowsRef.current);
      }

      function startNextTurn(now: number) {
        if (activeTurn || moveQueue.length === 0) return;
        if (peekActive) detachPeekPivot();
        const req = moveQueue.shift()!;
        if (req.fromStickers) {
          syncStickersImmediate(req.fromStickers, req.fromCenterOri);
        }
        const { axis, targetAngle, pred } = getTurnSpec(req.move);
        const affected = pieces.filter(pred);

        if (!cubieBodyInstanced) {
          pivotGroup.rotation.set(0, 0, 0);
          for (const p of affected) {
            if (p.group) {
              puzzleRoot.remove(p.group);
              pivotGroup.add(p.group);
            }
          }
        }

        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const isDouble = req.move.endsWith('2') || req.move.endsWith("2'");
        const isBig =
          puzzle === '4x4' ||
          puzzle === '5x5' ||
          puzzle === '6x6' ||
          puzzle === '7x7' ||
          puzzle === 'megaminx';
        const isTip =
          puzzle === 'pyraminx' &&
          req.move.length > 0 &&
          req.move[0] === req.move[0].toLowerCase();
        const durationMs = reducedMotion ? 16 : (req.durationMs ?? (isDouble ? 270 : 200));

        activeTurn = {
          req,
          affected,
          axisVec: axis,
          targetAngle,
          startTime: now,
          durationMs,
          isDouble,
          isTip,
          midDetentPlayed: false,
        };
        if (magnetSoundRef.current) {
          playMagneticTurnStartSound(durationMs, isDouble, isBig, isTip);
        }
        syncDisplayedArrow();
      }

      function finishActiveTurn() {
        if (!activeTurn) return;
        const { req, affected } = activeTurn;

        if (cubieBodyInstanced) {
          resetInstancedAffected(affected);
        } else {
          pivotGroup.rotation.set(0, 0, 0);
          for (const p of affected) {
            if (p.group) {
              pivotGroup.remove(p.group);
              puzzleRoot.add(p.group);
              p.group.position.copy(p.restPos);
              p.group.rotation.set(0, 0, 0);
            }
          }
        }

        if (magnetSoundRef.current) {
          const isBig =
            puzzle === '4x4' ||
            puzzle === '5x5' ||
            puzzle === '6x6' ||
            puzzle === '7x7' ||
            puzzle === 'megaminx';
          playMagneticSnapSound(activeTurn.isDouble, isBig, activeTurn.isTip);
        }

        syncStickersImmediate(req.nextStickers, req.nextCenterOri);
        activeTurn = null;
        ribbonGroup.rotation.set(0, 0, 0);
        sideTrianglesGroup.rotation.set(0, 0, 0);
        syncDisplayedArrow();
        req.onComplete?.();
      }

      let rafId = 0;
      let timeoutId = 0;
      let scheduled = false;
      let lastTime = performance.now();
      let disposed = false;

      function scheduleFrame(delayMs = 0) {
        if (disposed || scheduled) return;
        scheduled = true;
        if (delayMs > 0) {
          timeoutId = window.setTimeout(() => {
            if (!disposed) {
              rafId = requestAnimationFrame(tick);
            }
          }, delayMs);
        } else {
          rafId = requestAnimationFrame(tick);
        }
      }

      function tick(now: number) {
        scheduled = false;
        if (disposed) return;

        const delta = Math.min((now - lastTime) / 1000, 0.05);
        lastTime = now;

        let needsAnother = false;

        if (pendingCameraTarget) {
          _camTargetPos.set(...pendingCameraTarget);
          const lambda = 10;
          camera.position.x = THREE.MathUtils.damp(camera.position.x, _camTargetPos.x, lambda, delta);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, _camTargetPos.y, lambda, delta);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, _camTargetPos.z, lambda, delta);
          camera.lookAt(0, 0, 0);
          if (camera.position.distanceTo(_camTargetPos) < 0.02) {
            camera.position.copy(_camTargetPos);
            pendingCameraTarget = null;
          } else {
            needsAnother = true;
          }
        }

        if (controls.update()) {
          needsAnother = true;
        }

        if (!activeTurn && moveQueue.length > 0) {
          startNextTurn(now);
        }
        if (activeTurn) {
          const elapsed = now - activeTurn.startTime;
          const rawT = Math.min(elapsed / activeTurn.durationMs, 1);
          if (
            activeTurn.isDouble &&
            !activeTurn.midDetentPlayed &&
            rawT >= 0.48 &&
            magnetSoundRef.current
          ) {
            activeTurn.midDetentPlayed = true;
            const isBig =
              puzzle === '4x4' ||
              puzzle === '5x5' ||
              puzzle === '6x6' ||
              puzzle === '7x7' ||
              puzzle === 'megaminx';
            playMagneticDetentPassSound(isBig);
          }
          const eased = easeMagneticTurn(rawT);
          const angle = activeTurn.targetAngle * eased;

          if (cubieBodyInstanced) {
            applyInstancedRotation(activeTurn.affected, activeTurn.axisVec, angle);
          } else {
            _axis.set(...activeTurn.axisVec);
            pivotGroup.setRotationFromAxisAngle(_axis, angle);
          }

          if (arrowGroup.visible) {
            _axis.set(...arrowSpinAxis);
            ribbonGroup.setRotationFromAxisAngle(_axis, angle * 0.25);
            sideTrianglesGroup.setRotationFromAxisAngle(_axis, angle);
          }

          if (rawT >= 1) {
            finishActiveTurn();
            if (moveQueue.length > 0) {
              startNextTurn(now);
              needsAnother = true;
            }
          } else {
            needsAnother = true;
          }
        } else {
          // Smooth twist-open peek when Magnets button is toggled ON (no active turn)
          const wantPeek = magnetViewRef.current;
          const targetAngle = wantPeek ? peekTargetAngle : 0;
          if (wantPeek && !peekActive) {
            attachPeekPivot();
          }
          if (peekActive) {
            const prev = peekCurrentAngle;
            peekCurrentAngle = THREE.MathUtils.damp(peekCurrentAngle, targetAngle, 12, delta);
            if (Math.abs(peekCurrentAngle - targetAngle) < 0.004) {
              peekCurrentAngle = targetAngle;
              if (!wantPeek) {
                detachPeekPivot();
                if (prev !== 0 && magnetSoundRef.current) {
                  playMagneticSnapSound(false, false);
                }
              }
            } else {
              needsAnother = true;
            }
            if (peekActive) {
              if (cubieBodyInstanced) {
                applyInstancedRotation(peekAffected, peekAxisVec, peekCurrentAngle);
              } else {
                _axis.set(...peekAxisVec);
                pivotGroup.setRotationFromAxisAngle(_axis, peekCurrentAngle);
              }
            }
          }
        }

        const tRenderStart = performance.now();
        renderer.render(scene, camera);
        const renderElapsed = performance.now() - tRenderStart;

        if (needsAnother) {
          scheduleFrame(isSoftwareGl && renderElapsed > 40 ? 16 : 0);
        }
      }

      const handleControlsStart = () => {
        pendingCameraTarget = null;
      };
      const handleControlsChange = () => {
        scheduleFrame();
      };
      controls.addEventListener('start', handleControlsStart);
      controls.addEventListener('change', handleControlsChange);

      // Raycasting click-to-paint vs orbit drag
      const raycaster = new THREE.Raycaster();
      raycaster.layers.set(1);
      let downX = 0;
      let downY = 0;
      let isPointerDown = false;
      let lastHoverRaycast = 0;

      const handlePointerDown = (e: PointerEvent) => {
        isPointerDown = true;
        downX = e.clientX;
        downY = e.clientY;
      };

      const handlePointerUp = (e: PointerEvent) => {
        isPointerDown = false;
        if (!paintModeRef.current || !onStickerClickRef.current) return;
        const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
        if (dist > 6) return;

        const rect = renderer.domElement.getBoundingClientRect();
        _pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        _pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

        raycaster.setFromCamera(_pointer, camera);
        const hits = raycaster.intersectObjects(stickerRaycastTargets, false);
        if (hits.length > 0) {
          const hit = hits[0];
          const indexMap = hit.object.userData.stickerIndexMap as number[] | undefined;
          const idx =
            typeof hit.instanceId === 'number' && indexMap
              ? indexMap[hit.instanceId]
              : typeof hit.instanceId === 'number'
                ? hit.instanceId
                : hit.object.userData.stickerIndex;
          if (typeof idx === 'number') {
            onStickerClickRef.current(idx);
          }
        }
      };

      const handlePointerMove = (e: PointerEvent) => {
        if (isPointerDown || !paintModeRef.current || activeTurn) {
          if (renderer.domElement.style.cursor !== 'grab') {
            renderer.domElement.style.cursor = 'grab';
          }
          return;
        }
        const now = performance.now();
        if (now - lastHoverRaycast < 110) return;
        lastHoverRaycast = now;

        const rect = renderer.domElement.getBoundingClientRect();
        _pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        _pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(_pointer, camera);
        const hits = raycaster.intersectObjects(stickerRaycastTargets, false);
        renderer.domElement.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
      };

      renderer.domElement.addEventListener('pointerdown', handlePointerDown);
      renderer.domElement.addEventListener('pointerup', handlePointerUp);
      renderer.domElement.addEventListener('pointermove', handlePointerMove);

      const handleContextLost = (e: Event) => {
        e.preventDefault();
        cancelAnimationFrame(rafId);
        clearTimeout(timeoutId);
        scheduled = false;
      };
      const handleContextRestored = () => {
        scheduleFrame();
      };
      renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

      const resizeObserver = new ResizeObserver(() => {
        if (!container || disposed) return;
        const w = container.clientWidth;
        const h = container.clientHeight;
        if (w <= 0 || h <= 0) return;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        scheduleFrame();
      });
      resizeObserver.observe(container);

      controlsApiRef.current = {
        syncStickers: (s, ori) => {
          if (!activeTurn && moveQueue.length === 0) {
            syncStickersImmediate(s, ori);
            scheduleFrame();
          }
        },
        enqueueMove: (req) => {
          moveQueue.push(req);
          scheduleFrame();
        },
        clearQueue: () => {
          moveQueue.length = 0;
          if (activeTurn) {
            const { affected } = activeTurn;
            if (cubieBodyInstanced) {
              resetInstancedAffected(affected);
            } else {
              pivotGroup.rotation.set(0, 0, 0);
              for (const p of affected) {
                if (p.group) {
                  pivotGroup.remove(p.group);
                  puzzleRoot.add(p.group);
                  p.group.position.copy(p.restPos);
                  p.group.rotation.set(0, 0, 0);
                }
              }
            }
            activeTurn = null;
          }
          if (peekActive) detachPeekPivot();
          ribbonGroup.rotation.set(0, 0, 0);
          sideTrianglesGroup.rotation.set(0, 0, 0);
          syncStickersImmediate(stickersRef.current, ghostOriRef.current);
          syncDisplayedArrow();
          scheduleFrame();
        },
        setCameraPreset: (preset) => {
          pendingCameraTarget = CAMERA_PRESETS[puzzle][preset];
          scheduleFrame();
        },
        setLabelsVisible: (visible) => {
          labelGroup.visible = visible;
          scheduleFrame();
        },
        setMagnetView: () => {
          scheduleFrame();
        },
        refreshArrow: () => {
          syncDisplayedArrow();
          scheduleFrame();
        },
      };

      syncDisplayedArrow();
      scheduleFrame();

      return () => {
        disposed = true;
        cancelAnimationFrame(rafId);
        clearTimeout(timeoutId);
        resizeObserver.disconnect();
        controls.removeEventListener('start', handleControlsStart);
        controls.removeEventListener('change', handleControlsChange);
        controls.dispose();

        renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
        renderer.domElement.removeEventListener('pointerup', handlePointerUp);
        renderer.domElement.removeEventListener('pointermove', handlePointerMove);
        renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

        clearDynamicArrow();
        cubieBodyInstanced?.dispose();
        for (const im of stickerInstMeshes) im.dispose();
        silverMagInstanced?.dispose();
        limeMagInstanced?.dispose();
        envRT.dispose();
        disposableGeos.forEach((g) => g.dispose());
        disposableMats.forEach((m) => m.dispose());
        disposableTextures.forEach((t) => t.dispose());
        renderer.dispose();
        controlsApiRef.current = null;
      };
    }, [puzzle]);

    if (webglError) {
      return (
        <div className="w-full h-full min-h-[380px] flex items-center justify-center p-6 bg-slate-100 text-center">
          <div className="max-w-sm rounded-xl bg-white border border-slate-200 p-5 text-sm text-slate-700">
            <p className="font-semibold text-slate-900 mb-1">Unable to initialize 3D viewport</p>
            <p className="text-slate-600">{webglError}</p>
          </div>
        </div>
      );
    }

    return (
      <div
        ref={mountRef}
        className="w-full h-full min-h-[380px] select-none touch-none"
        aria-label={`Interactive 3D ${puzzle} puzzle model`}
      />
    );
  }),
);
