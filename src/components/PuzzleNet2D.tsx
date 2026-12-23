import { memo, useState } from 'react';
import { Check, Eraser, Lock } from 'lucide-react';
import {
  BLANK_COLOR_HEX,
  CENTER_INDICES,
  COLOR_PALETTE,
  FACE_ORDER,
  FaceId,
  StickerColor,
} from '../cube/cubeModel';
import { ANCHOR_2X2_INDICES } from '../cube/cube2x2';
import { CENTER_5X5_INDICES } from '../cube/cube5x5';
import { CENTER_7X7_INDICES } from '../cube/cubeNxN';
import { GHOST_GEOMETRY } from '../cube/ghostCube';
import { HELICOPTER_GEOMETRY, HelicopterColor } from '../cube/helicopterCube';
import {
  CENTER_MEGAMINX_INDICES,
  MEGAMINX_FACE_GEOMETRY,
  MEGAMINX_FACE_ORDER,
  MEGAMINX_PALETTE,
  MegaminxColor,
  MegaminxFace,
} from '../cube/megaminx';
import {
  PYRAMINX_FACE_ORDER,
  PYRAMINX_PALETTE,
  PyraminxColor,
  PyraminxFace,
} from '../cube/pyraminx';
import { AnySticker, PuzzleType } from '../cube/puzzleTypes';

interface PuzzleNet2DProps {
  puzzle: PuzzleType;
  stickers: AnySticker[];
  ghostCenterOri?: number[];
  selectedColor: AnySticker;
  disabled?: boolean;
  onSelectColor: (color: AnySticker) => void;
  onPaintSticker: (index: number) => void;
}

const NET_LAYOUT: { face: FaceId; gridRow: number; gridCol: number; shortVi: string }[] = [
  { face: 'U', gridRow: 1, gridCol: 2, shortVi: 'Top' },
  { face: 'L', gridRow: 2, gridCol: 1, shortVi: 'Left' },
  { face: 'F', gridRow: 2, gridCol: 2, shortVi: 'Front' },
  { face: 'R', gridRow: 2, gridCol: 3, shortVi: 'Right' },
  { face: 'B', gridRow: 2, gridCol: 4, shortVi: 'Back' },
  { face: 'D', gridRow: 3, gridCol: 2, shortVi: 'Bottom' },
];

// Unfolded Pyraminx 2D SVG geometry (matching exact 0..8 local indices from pyraminx.ts)
const SUB_TRI_UV: Record<number, [[number, number], [number, number], [number, number]]> = {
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

const PYR_NET_FACES: {
  face: PyraminxFace;
  labelVi: string;
  labelPos: [number, number];
  A: [number, number];
  B: [number, number];
  C: [number, number];
}[] = [
  {
    face: 'F',
    labelVi: 'Front (F)',
    labelPos: [180, 102],
    A: [180, 20],
    B: [110, 141.24],
    C: [250, 141.24],
  },
  {
    face: 'R',
    labelVi: 'Right (R)',
    labelPos: [250, 56],
    A: [180, 20],
    B: [250, 141.24],
    C: [320, 20],
  },
  {
    face: 'L',
    labelVi: 'Left (L)',
    labelPos: [110, 56],
    A: [180, 20],
    B: [40, 20],
    C: [110, 141.24],
  },
  {
    face: 'D',
    labelVi: 'Bottom (D)',
    labelPos: [180, 190],
    A: [180, 262.48],
    B: [110, 141.24],
    C: [250, 141.24],
  },
];

// --- Precompute Unfolded Two-Flower Megaminx 2D Net ---
interface MegaFace2DLayout {
  face: MegaminxFace;
  faceIdx: number;
  cx: number;
  cy: number; // in SVG coordinates (+y down)
  outerPointsAttr: string;
  stickerPolysAttr: string[]; // 11 polygons
}

const MEGAMINX_NET_LAYOUT: MegaFace2DLayout[] = (() => {
  const gU = MEGAMINX_FACE_GEOMETRY.U;
  const apothem = Math.hypot(
    (gU.vertices2D[0][0] + gU.vertices2D[1][0]) / 2,
    (gU.vertices2D[0][1] + gU.vertices2D[1][1]) / 2,
  );
  const SVG_SCALE = 88;
  const PENT_SHRINK = 0.96;
  const STICKER_SHRINK = 0.85;

  const buildPlacedFace = (
    face: MegaminxFace,
    centerX: number,
    centerY: number, // local math-up coords before SVG Y-flip
    rotRad: number,
  ): MegaFace2DLayout => {
    const geom = MEGAMINX_FACE_GEOMETRY[face];
    const cos = Math.cos(rotRad);
    const sin = Math.sin(rotRad);
    const toSvg = (lx: number, ly: number, scaleFromLocal = 1.0): [number, number] => {
      const sx = lx * scaleFromLocal;
      const sy = ly * scaleFromLocal;
      const rx = sx * cos - sy * sin + centerX;
      const ry = sx * sin + sy * cos + centerY;
      return [rx * SVG_SCALE, -ry * SVG_SCALE];
    };

    const outerPts = geom.vertices2D
      .map(([px, py]) => {
        const [sx, sy] = toSvg(px, py, PENT_SHRINK);
        return `${sx.toFixed(1)},${sy.toFixed(1)}`;
      })
      .join(' ');

    const stickerPolysAttr = geom.stickerPolygons2D.map((poly) => {
      let mx = 0;
      let my = 0;
      for (const [px, py] of poly) {
        mx += px;
        my += py;
      }
      mx /= poly.length;
      my /= poly.length;

      return poly
        .map(([px, py]) => {
          const ix = mx + (px - mx) * STICKER_SHRINK;
          const iy = my + (py - my) * STICKER_SHRINK;
          const [sx, sy] = toSvg(ix, iy, PENT_SHRINK);
          return `${sx.toFixed(1)},${sy.toFixed(1)}`;
        })
        .join(' ');
    });

    return {
      face,
      faceIdx: MEGAMINX_FACE_ORDER.indexOf(face),
      cx: centerX * SVG_SCALE,
      cy: -centerY * SVG_SCALE,
      outerPointsAttr: outerPts,
      stickerPolysAttr,
    };
  };

  const items: MegaFace2DLayout[] = [];
  const edgeDir2D = (face: MegaminxFace, edgeIdx: number) => {
    const v = MEGAMINX_FACE_GEOMETRY[face].vertices2D;
    const mx = (v[edgeIdx][0] + v[(edgeIdx + 1) % 5][0]) / 2;
    const my = (v[edgeIdx][1] + v[(edgeIdx + 1) % 5][1]) / 2;
    return Math.atan2(my, mx);
  };

  const addFlower = (centerFace: MegaminxFace, originX: number, originY: number) => {
    items.push(buildPlacedFace(centerFace, originX, originY, 0));
    const gc = MEGAMINX_FACE_GEOMETRY[centerFace];
    for (let e = 0; e < 5; e++) {
      const nbr = gc.neighborsCW[e];
      const angOut = edgeDir2D(centerFace, e);
      const dist = apothem * 2.04;
      const nx = originX + Math.cos(angOut) * dist;
      const ny = originY + Math.sin(angOut) * dist;

      const gn = MEGAMINX_FACE_GEOMETRY[nbr];
      const backEdge = gn.neighborsCW.indexOf(centerFace);
      const angBack = edgeDir2D(nbr, backEdge);
      const rot = angOut + Math.PI - angBack;
      items.push(buildPlacedFace(nbr, nx, ny, rot));
    }
  };

  // Two flowers side by side: Left = U ring, Right = D ring
  addFlower('U', -2.35, 0);
  addFlower('D', 2.35, 0);
  return items;
})();

export const PuzzleNet2D = memo(function PuzzleNet2D({
  puzzle,
  stickers,
  ghostCenterOri,
  selectedColor,
  disabled = false,
  onSelectColor,
  onPaintSticker,
}: PuzzleNet2DProps) {
  const [isDraggingPaint, setIsDraggingPaint] = useState(false);

  if (puzzle === 'megaminx') {
    const megaCounts: Record<MegaminxFace, number> = {
      U: 0,
      F: 0,
      R: 0,
      BR: 0,
      BL: 0,
      L: 0,
      DL: 0,
      DR: 0,
      DBR: 0,
      DB: 0,
      DBL: 0,
      D: 0,
    };
    for (const s of stickers) {
      if (s !== 'X' && s in megaCounts) megaCounts[s as MegaminxFace]++;
    }

    return (
      <div
        className="flex flex-col gap-5"
        onPointerUp={() => setIsDraggingPaint(false)}
        onPointerLeave={() => setIsDraggingPaint(false)}
      >
        <div>
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-sm font-semibold text-slate-800">1. Choose a color (12 colors)</span>
            <span className="text-xs text-slate-500">12 faces × 11 pentagons</span>
          </div>

          <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5">
            {MEGAMINX_FACE_ORDER.map((face) => {
              const meta = MEGAMINX_PALETTE[face];
              const count = megaCounts[face];
              const isExact = count === 11;
              const isSelected = selectedColor === face;
              return (
                <button
                  key={face}
                  type="button"
                  disabled={disabled}
                  onClick={() => onSelectColor(face)}
                  className={`flex flex-col items-center justify-center py-2 px-1 rounded-lg border transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:opacity-50 ${
                    isSelected
                      ? 'border-slate-900 bg-slate-900 text-white shadow-sm'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <span
                    className="w-6 h-6 rounded-md border shadow-xs flex items-center justify-center mb-1"
                    style={{
                      backgroundColor: meta.hex,
                      borderColor: face === 'U' ? '#CBD5E1' : meta.borderHex,
                    }}
                  >
                    {isSelected && (
                      <Check
                        className="w-3.5 h-3.5"
                        style={{ color: meta.textOnColor }}
                        strokeWidth={3}
                      />
                    )}
                  </span>
                  <span className="text-[11px] font-semibold whitespace-nowrap">{meta.nameVi}</span>
                  <span
                    className={`text-[10px] tabular-nums ${
                      isSelected
                        ? 'text-slate-300'
                        : isExact
                          ? 'text-emerald-700 font-medium'
                          : 'text-amber-700 font-semibold'
                    }`}
                  >
                    {count}/11
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-2 flex items-center justify-between gap-2">
            <button
              type="button"
              disabled={disabled}
              onClick={() => onSelectColor('X')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:opacity-50 ${
                selectedColor === 'X'
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <Eraser className="w-3.5 h-3.5" />
              Color eraser
            </button>
            <span className="text-xs text-slate-500 flex items-center gap-1">
              <Lock className="w-3 h-3 text-slate-400 shrink-0" />
              12 fixed pentagonal centers
            </span>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-sm font-semibold text-slate-800">2. Megaminx 2D Net</span>
            <span className="text-xs text-slate-500">Upper half (U) · Lower half (D)</span>
          </div>

          <div className="bg-slate-100/80 border border-slate-200 rounded-xl p-2.5 flex justify-center">
            <svg
              viewBox="-418 -216 836 432"
              className="w-full h-auto select-none touch-none"
              role="img"
              aria-label="2D unfolded net of the 12-face Megaminx"
            >
              {MEGAMINX_NET_LAYOUT.map(({ face, faceIdx, cx, cy, outerPointsAttr, stickerPolysAttr }) => (
                <g key={face}>
                  <polygon
                    points={outerPointsAttr}
                    fill="#0F172A"
                    stroke="#0F172A"
                    strokeWidth={3}
                    strokeLinejoin="round"
                  />
                  {stickerPolysAttr.map((polyPts, localIdx) => {
                    const idx = faceIdx * 11 + localIdx;
                    const isCenter = CENTER_MEGAMINX_INDICES.has(idx);
                    const col = (stickers[idx] as MegaminxColor) ?? 'X';
                    const fillHex = col === 'X' ? BLANK_COLOR_HEX : MEGAMINX_PALETTE[col].hex;
                    return (
                      <polygon
                        key={idx}
                        points={polyPts}
                        fill={fillHex}
                        className={
                          isCenter
                            ? 'cursor-default'
                            : disabled
                              ? 'cursor-not-allowed opacity-85'
                              : 'cursor-pointer hover:opacity-90'
                        }
                        onPointerDown={(e) => {
                          if (disabled || isCenter) return;
                          e.preventDefault();
                          setIsDraggingPaint(true);
                          onPaintSticker(idx);
                        }}
                        onPointerEnter={() => {
                          if (disabled || isCenter || !isDraggingPaint) return;
                          onPaintSticker(idx);
                        }}
                      />
                    );
                  })}
                  <text
                    x={cx}
                    y={cy + 4}
                    textAnchor="middle"
                    fill={
                      stickers[faceIdx * 11 + 10] && stickers[faceIdx * 11 + 10] !== 'X'
                        ? MEGAMINX_PALETTE[stickers[faceIdx * 11 + 10] as MegaminxFace].textOnColor
                        : '#0F172A'
                    }
                    className="text-[11px] font-bold font-mono pointer-events-none select-none"
                  >
                    {face}
                  </text>
                </g>
              ))}
            </svg>
          </div>
        </div>
      </div>
    );
  }

  if (puzzle === 'pyraminx') {
    const pyrCounts: Record<PyraminxFace, number> = { F: 0, R: 0, L: 0, D: 0 };
    for (const s of stickers) {
      if (s !== 'X' && s in pyrCounts) pyrCounts[s as PyraminxFace]++;
    }

    return (
      <div
        className="flex flex-col gap-5"
        onPointerUp={() => setIsDraggingPaint(false)}
        onPointerLeave={() => setIsDraggingPaint(false)}
      >
        <div>
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-sm font-semibold text-slate-800">1. Choose a color</span>
            <span className="text-xs text-slate-500">4 faces × 9 triangles</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {PYRAMINX_FACE_ORDER.map((face) => {
              const meta = PYRAMINX_PALETTE[face];
              const count = pyrCounts[face];
              const isExact = count === 9;
              const isSelected = selectedColor === face;
              return (
                <button
                  key={face}
                  type="button"
                  disabled={disabled}
                  onClick={() => onSelectColor(face)}
                  className={`relative flex flex-col items-center justify-center py-2.5 px-2 rounded-lg border transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:opacity-50 ${
                    isSelected
                      ? 'border-slate-900 bg-slate-900 text-white shadow-sm'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <span
                    className="w-7 h-7 rounded-md border shadow-xs flex items-center justify-center mb-1.5"
                    style={{
                      backgroundColor: meta.hex,
                      borderColor: meta.borderHex,
                    }}
                  >
                    {isSelected && (
                      <Check
                        className="w-4 h-4"
                        style={{ color: meta.textOnColor }}
                        strokeWidth={3}
                      />
                    )}
                  </span>
                  <span className="text-xs font-semibold whitespace-nowrap">{meta.nameVi}</span>
                  <span
                    className={`text-[11px] tabular-nums mt-0.5 ${
                      isSelected
                        ? 'text-slate-300'
                        : isExact
                          ? 'text-emerald-700 font-medium'
                          : 'text-amber-700 font-semibold'
                    }`}
                  >
                    {count}/9
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-2 flex items-center justify-between">
            <button
              type="button"
              disabled={disabled}
              onClick={() => onSelectColor('X')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:opacity-50 ${
                selectedColor === 'X'
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <Eraser className="w-3.5 h-3.5" />
              Color eraser
            </button>
            <span className="text-xs text-slate-500">All triangular stickers are editable</span>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-sm font-semibold text-slate-800">2. Pyraminx 2D Net</span>
            <span className="text-xs text-slate-500">Click or drag to paint</span>
          </div>

          <div className="bg-slate-100/80 border border-slate-200 rounded-xl p-3 flex justify-center">
            <svg
              viewBox="24 8 312 272"
              className="w-full max-w-[340px] h-auto select-none touch-none"
              role="img"
              aria-label="2D unfolded net of the Pyraminx"
            >
              {PYR_NET_FACES.map(({ face, A, B, C }, fIdx) => {
                const offset = fIdx * 9;
                const pt = (u: number, v: number): [number, number] => [
                  A[0] + u * (B[0] - A[0]) + v * (C[0] - A[0]),
                  A[1] + u * (B[1] - A[1]) + v * (C[1] - A[1]),
                ];
                return (
                  <g key={face}>
                    <polygon
                      points={`${A[0]},${A[1]} ${B[0]},${B[1]} ${C[0]},${C[1]}`}
                      fill="#0F172A"
                      stroke="#0F172A"
                      strokeWidth={4}
                      strokeLinejoin="round"
                    />
                    {Array.from({ length: 9 }).map((_, local) => {
                      const idx = offset + local;
                      const [uv0, uv1, uv2] = SUB_TRI_UV[local];
                      const p0 = pt(uv0[0], uv0[1]);
                      const p1 = pt(uv1[0], uv1[1]);
                      const p2 = pt(uv2[0], uv2[1]);
                      const cx = (p0[0] + p1[0] + p2[0]) / 3;
                      const cy = (p0[1] + p1[1] + p2[1]) / 3;
                      const shrink = (p: [number, number]) =>
                        `${(cx + (p[0] - cx) * 0.87).toFixed(1)},${(cy + (p[1] - cy) * 0.87).toFixed(1)}`;
                      const col = (stickers[idx] as PyraminxColor) ?? 'X';
                      const fillHex = col === 'X' ? BLANK_COLOR_HEX : PYRAMINX_PALETTE[col].hex;

                      return (
                        <polygon
                          key={idx}
                          points={`${shrink(p0)} ${shrink(p1)} ${shrink(p2)}`}
                          fill={fillHex}
                          className={disabled ? 'cursor-not-allowed opacity-85' : 'cursor-pointer hover:opacity-90'}
                          onPointerDown={(e) => {
                            if (disabled) return;
                            e.preventDefault();
                            setIsDraggingPaint(true);
                            onPaintSticker(idx);
                          }}
                          onPointerEnter={() => {
                            if (disabled || !isDraggingPaint) return;
                            onPaintSticker(idx);
                          }}
                        />
                      );
                    })}
                  </g>
                );
              })}
              <text x="110" y="54" textAnchor="middle" className="fill-slate-900/70 text-[10px] font-bold font-mono pointer-events-none">L</text>
              <text x="180" y="106" textAnchor="middle" className="fill-slate-900/70 text-[10px] font-bold font-mono pointer-events-none">F</text>
              <text x="250" y="54" textAnchor="middle" className="fill-slate-900/70 text-[10px] font-bold font-mono pointer-events-none">R</text>
              <text x="180" y="186" textAnchor="middle" className="fill-slate-900/70 text-[10px] font-bold font-mono pointer-events-none">D</text>
            </svg>
          </div>
        </div>
      </div>
    );
  }

  // --- Ghost Cube Asymmetric 2D Net (6 unfolded faces sliced diagonally) ---
  if (puzzle === 'ghost') {
    const colorCounts: Record<FaceId, number> = { U: 0, R: 0, F: 0, D: 0, L: 0, B: 0 };
    for (const s of stickers) {
      if (s !== 'X' && s in colorCounts) colorCounts[s as FaceId]++;
    }

    const FACE_SQUARE_SIZE = 74;
    const FACE_GAP = 8;
    const CELL_STEP = FACE_SQUARE_SIZE + FACE_GAP;

    return (
      <div
        className="flex flex-col gap-5"
        onPointerUp={() => setIsDraggingPaint(false)}
        onPointerLeave={() => setIsDraggingPaint(false)}
      >
        <div>
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-sm font-semibold text-slate-800">1. Choose a color</span>
            <span className="text-xs text-slate-500">54 asymmetric diagonal cuts</span>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-3 xl:grid-cols-6 gap-2">
            {FACE_ORDER.map((face) => {
              const meta = COLOR_PALETTE[face];
              const count = colorCounts[face];
              const isExact = count === 9;
              const isSelected = selectedColor === face;
              return (
                <button
                  key={face}
                  type="button"
                  disabled={disabled}
                  onClick={() => onSelectColor(face)}
                  className={`group relative flex flex-col items-center justify-center py-2.5 px-2 rounded-lg border transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1 disabled:opacity-50 ${
                    isSelected
                      ? 'border-slate-900 bg-slate-900 text-white shadow-sm'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <span
                    className="w-7 h-7 rounded-md border shadow-xs flex items-center justify-center mb-1.5"
                    style={{
                      backgroundColor: meta.hex,
                      borderColor: face === 'U' ? '#CBD5E1' : meta.borderHex,
                    }}
                  >
                    {isSelected && (
                      <Check
                        className="w-4 h-4"
                        style={{ color: meta.textOnColor }}
                        strokeWidth={3}
                      />
                    )}
                  </span>
                  <span className="text-xs font-semibold whitespace-nowrap">{meta.nameVi}</span>
                  <span
                    className={`text-[11px] tabular-nums mt-0.5 ${
                      isSelected
                        ? 'text-slate-300'
                        : isExact
                          ? 'text-emerald-700 font-medium'
                          : 'text-amber-700 font-semibold'
                    }`}
                  >
                    {count}/9
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-2 flex items-center justify-between gap-2">
            <button
              type="button"
              disabled={disabled}
              onClick={() => onSelectColor('X')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:opacity-50 ${
                selectedColor === 'X'
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <Eraser className="w-3.5 h-3.5" />
              Color eraser
            </button>
            <span className="text-xs text-slate-500 flex items-center gap-1">
              <Lock className="w-3 h-3 text-slate-400 shrink-0" />
              6 fixed center colors (orientation-aware)
            </span>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-sm font-semibold text-slate-800">2. Ghost Cube 2D Net</span>
            <span className="text-xs text-slate-500">Click or drag to paint quickly</span>
          </div>

          <div className="bg-slate-100/80 border border-slate-200 rounded-xl p-3 flex justify-center">
            <svg
              viewBox={`0 0 ${4 * CELL_STEP + FACE_GAP} ${3 * CELL_STEP + 16}`}
              className="w-full max-w-[356px] h-auto select-none touch-none"
              role="img"
              aria-label="2D unfolded net of the 54-piece Ghost Cube"
            >
              {NET_LAYOUT.map(({ face, gridRow, gridCol, shortVi }) => {
                const faceIdx = FACE_ORDER.indexOf(face);
                const ox = (gridCol - 1) * CELL_STEP + FACE_GAP / 2;
                const oy = (gridRow - 1) * CELL_STEP + 4;
                const centerRot = ghostCenterOri?.[faceIdx] ?? 0;

                return (
                  <g key={face}>
                    <rect
                      x={ox}
                      y={oy}
                      width={FACE_SQUARE_SIZE}
                      height={FACE_SQUARE_SIZE}
                      rx={5}
                      fill="#0F172A"
                    />
                    {Array.from({ length: 9 }).map((_, localIdx) => {
                      const idx = faceIdx * 9 + localIdx;
                      const fl = GHOST_GEOMETRY.faceletsByIndex[idx];
                      if (!fl) return null;

                      let cx = 0;
                      let cy = 0;
                      const ptsAbs = fl.poly2D.map(([nx, ny]) => {
                        const x = ox + nx * FACE_SQUARE_SIZE;
                        const y = oy + ny * FACE_SQUARE_SIZE;
                        cx += x;
                        cy += y;
                        return [x, y] as [number, number];
                      });
                      cx /= ptsAbs.length;
                      cy /= ptsAbs.length;

                      const insetPts = ptsAbs
                        .map(([px, py]) => {
                          const ix = cx + (px - cx) * 0.87;
                          const iy = cy + (py - cy) * 0.87;
                          return `${ix.toFixed(1)},${iy.toFixed(1)}`;
                        })
                        .join(' ');

                      const isLocked = CENTER_INDICES.has(idx);
                      const col = (stickers[idx] as StickerColor) ?? 'X';
                      const fillHex = col === 'X' ? BLANK_COLOR_HEX : COLOR_PALETTE[col].hex;
                      const textCol =
                        col !== 'X' ? COLOR_PALETTE[col].textOnColor : '#0F172A';

                      return (
                        <g key={idx}>
                          <polygon
                            points={insetPts}
                            fill={fillHex}
                            className={
                              isLocked
                                ? 'cursor-default'
                                : disabled
                                  ? 'cursor-not-allowed opacity-85'
                                  : 'cursor-pointer hover:opacity-90'
                            }
                            onPointerDown={(e) => {
                              if (disabled || isLocked) return;
                              e.preventDefault();
                              setIsDraggingPaint(true);
                              onPaintSticker(idx);
                            }}
                            onPointerEnter={() => {
                              if (disabled || isLocked || !isDraggingPaint) return;
                              onPaintSticker(idx);
                            }}
                          />
                          {isLocked && (
                            <g className="pointer-events-none select-none">
                              <text
                                x={cx}
                                y={cy + 3.5}
                                textAnchor="middle"
                                fill={textCol}
                                className="text-[9px] font-bold font-mono"
                              >
                                {face}
                              </text>
                              {centerRot !== 0 && (
                                <circle
                                  cx={cx + (centerRot === 1 ? 6 : centerRot === 3 ? -6 : 0)}
                                  cy={cy + (centerRot === 2 ? -6 : centerRot === 1 || centerRot === 3 ? 0 : 6)}
                                  r={2}
                                  fill="#2563EB"
                                />
                              )}
                            </g>
                          )}
                        </g>
                      );
                    })}
                    <text
                      x={ox + FACE_SQUARE_SIZE / 2}
                      y={oy + FACE_SQUARE_SIZE + 10}
                      textAnchor="middle"
                      fill="#64748B"
                      className="text-[8.5px] font-medium pointer-events-none select-none"
                    >
                      {shortVi}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      </div>
    );
  }

  // --- Helicopter Cube 2D Net (6 unfolded faces, 4 corner + 4 center petal triangles each) ---
  if (puzzle === 'helicopter') {
    const colorCounts: Record<FaceId, number> = { U: 0, R: 0, F: 0, D: 0, L: 0, B: 0 };
    for (const s of stickers) {
      if (s !== 'X' && s in colorCounts) colorCounts[s as FaceId]++;
    }

    const FACE_SQUARE_SIZE = 74;
    const FACE_GAP = 8;
    const CELL_STEP = FACE_SQUARE_SIZE + FACE_GAP;

    return (
      <div
        className="flex flex-col gap-5"
        onPointerUp={() => setIsDraggingPaint(false)}
        onPointerLeave={() => setIsDraggingPaint(false)}
      >
        <div>
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-sm font-semibold text-slate-800">1. Choose a color</span>
            <span className="text-xs text-slate-500">48 triangles (24 corners + 24 petals)</span>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-3 xl:grid-cols-6 gap-2">
            {FACE_ORDER.map((face) => {
              const meta = COLOR_PALETTE[face];
              const count = colorCounts[face];
              const isExact = count === 8;
              const isSelected = selectedColor === face;
              return (
                <button
                  key={face}
                  type="button"
                  disabled={disabled}
                  onClick={() => onSelectColor(face)}
                  className={`group relative flex flex-col items-center justify-center py-2.5 px-2 rounded-lg border transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1 disabled:opacity-50 ${
                    isSelected
                      ? 'border-slate-900 bg-slate-900 text-white shadow-sm'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <span
                    className="w-7 h-7 rounded-md border shadow-xs flex items-center justify-center mb-1.5"
                    style={{
                      backgroundColor: meta.hex,
                      borderColor: face === 'U' ? '#CBD5E1' : meta.borderHex,
                    }}
                  >
                    {isSelected && (
                      <Check
                        className="w-4 h-4"
                        style={{ color: meta.textOnColor }}
                        strokeWidth={3}
                      />
                    )}
                  </span>
                  <span className="text-xs font-semibold whitespace-nowrap">{meta.nameVi}</span>
                  <span
                    className={`text-[11px] tabular-nums mt-0.5 ${
                      isSelected
                        ? 'text-slate-300'
                        : isExact
                          ? 'text-emerald-700 font-medium'
                          : 'text-amber-700 font-semibold'
                    }`}
                  >
                    {count}/8
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-2 flex items-center justify-between gap-2">
            <button
              type="button"
              disabled={disabled}
              onClick={() => onSelectColor('X')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:opacity-50 ${
                selectedColor === 'X'
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <Eraser className="w-3.5 h-3.5" />
              Color eraser
            </button>
            <span className="text-xs text-slate-500">
              No fixed centers · Hold White (U) on top, Green (F) in front
            </span>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-sm font-semibold text-slate-800">2. Helicopter Cube 2D Net</span>
            <span className="text-xs text-slate-500">Click or drag to paint quickly</span>
          </div>

          <div className="bg-slate-100/80 border border-slate-200 rounded-xl p-3 flex justify-center">
            <svg
              viewBox={`0 0 ${4 * CELL_STEP + FACE_GAP} ${3 * CELL_STEP + 16}`}
              className="w-full max-w-[356px] h-auto select-none touch-none"
              role="img"
              aria-label="2D unfolded net of the 48-triangle Helicopter Cube"
            >
              {NET_LAYOUT.map(({ face, gridRow, gridCol, shortVi }) => {
                const faceIdx = FACE_ORDER.indexOf(face);
                const ox = (gridCol - 1) * CELL_STEP + FACE_GAP / 2;
                const oy = (gridRow - 1) * CELL_STEP + 4;

                return (
                  <g key={face}>
                    <rect
                      x={ox}
                      y={oy}
                      width={FACE_SQUARE_SIZE}
                      height={FACE_SQUARE_SIZE}
                      rx={5}
                      fill="#0F172A"
                    />
                    {Array.from({ length: 8 }).map((_, localIdx) => {
                      const idx = faceIdx * 8 + localIdx;
                      const fl = HELICOPTER_GEOMETRY.faceletsByIndex[idx];
                      if (!fl) return null;

                      let cx = 0;
                      let cy = 0;
                      const ptsAbs = fl.poly2D.map(([nx, ny]) => {
                        const x = ox + nx * FACE_SQUARE_SIZE;
                        const y = oy + ny * FACE_SQUARE_SIZE;
                        cx += x;
                        cy += y;
                        return [x, y] as [number, number];
                      });
                      cx /= ptsAbs.length;
                      cy /= ptsAbs.length;

                      const insetPts = ptsAbs
                        .map(([px, py]) => {
                          const ix = cx + (px - cx) * 0.87;
                          const iy = cy + (py - cy) * 0.87;
                          return `${ix.toFixed(1)},${iy.toFixed(1)}`;
                        })
                        .join(' ');

                      const col = (stickers[idx] as HelicopterColor) ?? 'X';
                      const fillHex = col === 'X' ? BLANK_COLOR_HEX : COLOR_PALETTE[col].hex;

                      return (
                        <polygon
                          key={idx}
                          points={insetPts}
                          fill={fillHex}
                          className={
                            disabled
                              ? 'cursor-not-allowed opacity-85'
                              : 'cursor-pointer hover:opacity-90'
                          }
                          onPointerDown={(e) => {
                            if (disabled) return;
                            e.preventDefault();
                            setIsDraggingPaint(true);
                            onPaintSticker(idx);
                          }}
                          onPointerEnter={() => {
                            if (disabled || !isDraggingPaint) return;
                            onPaintSticker(idx);
                          }}
                        />
                      );
                    })}
                    <text
                      x={ox + FACE_SQUARE_SIZE / 2}
                      y={oy + FACE_SQUARE_SIZE + 10}
                      textAnchor="middle"
                      fill="#64748B"
                      className="text-[8.5px] font-medium pointer-events-none select-none"
                    >
                      {shortVi}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      </div>
    );
  }

  // --- NxN Cubes (2x2, 3x3, 4x4, 5x5, 6x6, 7x7) ---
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
  const perFace = n * n;
  const lockedIndices: Set<number> =
    puzzle === '2x2'
      ? ANCHOR_2X2_INDICES
      : puzzle === '5x5'
        ? CENTER_5X5_INDICES
        : puzzle === '7x7'
          ? CENTER_7X7_INDICES
          : puzzle === '3x3'
            ? CENTER_INDICES
            : new Set<number>();

  const isEvenBig = n === 4 || n === 6;

  const colorCounts: Record<FaceId, number> = { U: 0, R: 0, F: 0, D: 0, L: 0, B: 0 };
  for (const s of stickers) {
    if (s !== 'X' && s in colorCounts) colorCounts[s as FaceId]++;
  }

  const cellSizeClass =
    n === 7
      ? 'w-2.5 h-2.5 sm:w-[11px] sm:h-[11px] rounded-[1.5px]'
      : n === 6
        ? 'w-3 h-3 sm:w-[13px] sm:h-[13px] rounded-[1.5px]'
        : n === 5
          ? 'w-3.5 h-3.5 sm:w-[15px] sm:h-[15px] rounded-[2px]'
          : n === 4
            ? 'w-4 h-4 sm:w-[18px] sm:h-[18px] rounded-[2px]'
            : n === 2
              ? 'w-7 h-7 sm:w-8 sm:h-8 rounded-[4px]'
              : 'w-5 h-5 sm:w-[22px] sm:h-[22px] rounded-[3px]';

  const gridTemplateCol =
    n === 7
      ? 'repeat(4, minmax(82px, 92px))'
      : n === 6
        ? 'repeat(4, minmax(80px, 92px))'
        : n === 5
          ? 'repeat(4, minmax(76px, 88px))'
          : n === 4
            ? 'repeat(4, minmax(74px, 86px))'
            : 'repeat(4, minmax(64px, 76px))';

  return (
    <div
      className="flex flex-col gap-5"
      onPointerUp={() => setIsDraggingPaint(false)}
      onPointerLeave={() => setIsDraggingPaint(false)}
    >
      <div>
        <div className="flex items-center justify-between mb-2.5">
          <span className="text-sm font-semibold text-slate-800">1. Choose a color</span>
          <span className="text-xs text-slate-500">Click stickers on the 2D net or 3D model</span>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-3 xl:grid-cols-6 gap-2">
          {FACE_ORDER.map((face) => {
            const meta = COLOR_PALETTE[face];
            const count = colorCounts[face];
            const isExact = count === perFace;
            const isSelected = selectedColor === face;
            return (
              <button
                key={face}
                type="button"
                disabled={disabled}
                onClick={() => onSelectColor(face)}
                className={`group relative flex flex-col items-center justify-center py-2.5 px-2 rounded-lg border transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1 disabled:opacity-50 ${
                  isSelected
                    ? 'border-slate-900 bg-slate-900 text-white shadow-sm'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <span
                  className="w-7 h-7 rounded-md border shadow-xs flex items-center justify-center mb-1.5"
                  style={{
                    backgroundColor: meta.hex,
                    borderColor: face === 'U' ? '#CBD5E1' : meta.borderHex,
                  }}
                >
                  {isSelected && (
                    <Check
                      className="w-4 h-4"
                      style={{ color: meta.textOnColor }}
                      strokeWidth={3}
                    />
                  )}
                </span>
                <span className="text-xs font-semibold whitespace-nowrap">{meta.nameVi}</span>
                <span
                  className={`text-[11px] tabular-nums mt-0.5 ${
                    isSelected
                      ? 'text-slate-300'
                      : isExact
                        ? 'text-emerald-700 font-medium'
                        : 'text-amber-700 font-semibold'
                  }`}
                >
                  {count}/{perFace}
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-2 flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={disabled}
            onClick={() => onSelectColor('X')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:opacity-50 ${
              selectedColor === 'X'
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <Eraser className="w-3.5 h-3.5" />
            Color eraser
          </button>
          <span className="text-xs text-slate-500 flex items-center gap-1">
            {!isEvenBig && <Lock className="w-3 h-3 text-slate-400 shrink-0" />}
            {puzzle === '2x2'
              ? 'Fixed DBL anchor corner'
              : isEvenBig
                ? `${n}x${n} has no fixed centers`
                : '6 fixed center references'}
          </span>
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between mb-2.5">
          <span className="text-sm font-semibold text-slate-800">2. 2D Unfolded Net</span>
          <span className="text-xs text-slate-500">Click or drag to paint quickly</span>
        </div>

        <div className="bg-slate-100/80 border border-slate-200 rounded-xl p-3 sm:p-4 flex justify-center overflow-x-auto">
          <div
            className="grid gap-2 select-none touch-none"
            style={{
              gridTemplateColumns: gridTemplateCol,
              gridTemplateRows: 'repeat(3, auto)',
            }}
          >
            {NET_LAYOUT.map(({ face, gridRow, gridCol, shortVi }) => {
              const faceOffset = FACE_ORDER.indexOf(face) * perFace;
              return (
                <div
                  key={face}
                  style={{ gridRow, gridColumn: gridCol }}
                  className="flex flex-col items-center"
                >
                  <div
                    className={`grid ${n >= 4 ? 'gap-[1.5px] p-1' : 'gap-1 p-1'} bg-slate-900 rounded-lg shadow-xs`}
                    style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}
                  >
                    {Array.from({ length: perFace }).map((_, localIdx) => {
                      const idx = faceOffset + localIdx;
                      const color = (stickers[idx] as StickerColor) ?? 'X';
                      const isLocked = lockedIndices.has(idx);
                      const bgHex =
                        color === 'X' ? BLANK_COLOR_HEX : COLOR_PALETTE[color].hex;

                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={disabled || isLocked}
                          title={
                            isLocked
                              ? puzzle === '2x2'
                                ? `Reference anchor corner (${face})`
                                : `${shortVi} center (${face})`
                              : `${shortVi} sticker #${localIdx + 1}`
                          }
                          onPointerDown={(e) => {
                            if (disabled || isLocked) return;
                            e.preventDefault();
                            setIsDraggingPaint(true);
                            onPaintSticker(idx);
                          }}
                          onPointerEnter={() => {
                            if (disabled || isLocked || !isDraggingPaint) return;
                            onPaintSticker(idx);
                          }}
                          className={`relative ${cellSizeClass} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                            isLocked
                              ? 'cursor-default'
                              : disabled
                                ? 'cursor-not-allowed opacity-85'
                                : 'cursor-pointer hover:brightness-95'
                          }`}
                          style={{ backgroundColor: bgHex }}
                        >
                          {isLocked && (
                            <span
                              className="absolute inset-0 flex items-center justify-center text-[8px] font-bold font-mono"
                              style={{
                                color:
                                  color !== 'X'
                                    ? COLOR_PALETTE[color].textOnColor
                                    : '#0F172A',
                              }}
                            >
                              {puzzle === '2x2' ? '●' : face}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                  <span className="mt-1 text-[11px] font-medium text-slate-500">{shortVi}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
});
