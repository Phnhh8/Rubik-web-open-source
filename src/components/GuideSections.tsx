import { memo } from 'react';
import { ArrowRight, Download, Monitor, RotateCw, Smartphone } from 'lucide-react';
import {
  COLOR_PALETTE,
  FAMOUS_PATTERNS,
  FaceId,
} from '../cube/cubeModel';
import { FAMOUS_PATTERNS_2X2 } from '../cube/cube2x2';
import { FAMOUS_PATTERNS_5X5 } from '../cube/cube5x5';
import {
  FAMOUS_PATTERNS_4X4,
  FAMOUS_PATTERNS_6X6,
  FAMOUS_PATTERNS_7X7,
} from '../cube/cubeNxN';
import { FAMOUS_PATTERNS_GHOST } from '../cube/ghostCube';
import {
  FAMOUS_PATTERNS_HELICOPTER,
  HELICOPTER_MOVES,
  HelicopterMove,
} from '../cube/helicopterCube';
import {
  FAMOUS_PATTERNS_MEGAMINX,
  MEGAMINX_FACE_ORDER,
  MEGAMINX_PALETTE,
  MegaminxFace,
} from '../cube/megaminx';
import { FAMOUS_PATTERNS_PYRAMINX } from '../cube/pyraminx';
import { PUZZLE_LIST, PuzzleType } from '../cube/puzzleTypes';

export const DOWNLOAD_LINKS = {
  android:
    'https://drive.usercontent.google.com/download?id=12kJ0UhaZqEk1r4mX-WQ_LzGkfb8kCd1i&export=download&authuser=0',
  windows:
    'https://drive.google.com/file/d/1inwiBonbt77vOl7nvMKuR1O6N1KqobU_/view?usp=sharing',
  ios:
    'https://drive.google.com/file/d/111-GNEdU8ogWWEuLB9kafd1rg8mK4prX/view?usp=sharing',
} as const;

export interface GenericPattern {
  id: string;
  nameVi: string;
  subtitleVi: string;
  moves: string[];
}

interface GuideSectionsProps {
  puzzle: PuzzleType;
  onApplyPattern: (pattern: GenericPattern) => void;
  onDemoMove: (move: string) => void;
}

const CUBE_NOTATION_ITEMS: {
  face: FaceId;
  nameVi: string;
  descVi: string;
}[] = [
  { face: 'U', nameVi: 'Top Face (Up)', descVi: 'Looking from above, rotate 90° clockwise.' },
  { face: 'D', nameVi: 'Bottom Face (Down)', descVi: 'Looking from below, rotate 90° clockwise.' },
  { face: 'R', nameVi: 'Right Face (Right)', descVi: 'Looking straight at the right side, rotate 90° clockwise.' },
  { face: 'L', nameVi: 'Left Face (Left)', descVi: 'Looking straight at the left side, rotate 90° clockwise.' },
  { face: 'F', nameVi: 'Front Face (Front)', descVi: 'Looking straight at the front, rotate 90° clockwise.' },
  { face: 'B', nameVi: 'Back Face (Back)', descVi: 'Looking straight at the back, rotate 90° clockwise.' },
];

const PYRAMINX_NOTATION_ITEMS: {
  vertex: 'U' | 'L' | 'R' | 'B';
  nameVi: string;
  descVi: string;
}[] = [
  { vertex: 'U', nameVi: 'Top Vertex (U / u)', descVi: 'Uppercase U turns the full top layer; lowercase u rotates only the small tip 120°.' },
  { vertex: 'L', nameVi: 'Left Vertex (L / l)', descVi: 'Uppercase L turns the full left layer; lowercase l rotates only the left tip 120°.' },
  { vertex: 'R', nameVi: 'Right Vertex (R / r)', descVi: 'Uppercase R turns the full right layer; lowercase r rotates only the right tip 120°.' },
  { vertex: 'B', nameVi: 'Back Vertex (B / b)', descVi: 'Uppercase B turns the full back layer; lowercase b rotates only the back tip 120°.' },
];

const MEGAMINX_FACE_TITLES: Record<MegaminxFace, string> = {
  U: 'Top Face (U)',
  F: 'Front Face (F)',
  R: 'Upper-Right (R)',
  BR: 'Back-Right (BR)',
  BL: 'Back-Left (BL)',
  L: 'Upper-Left (L)',
  DL: 'Down-Left (DL)',
  DR: 'Down-Right (DR)',
  DBR: 'Down-Back-Right (DBR)',
  DB: 'Down-Back (DB)',
  DBL: 'Down-Back-Left (DBL)',
  D: 'Bottom Face (D)',
};

const HELICOPTER_EDGE_GROUPS: {
  titleVi: string;
  descVi: string;
  moves: HelicopterMove[];
}[] = [
  {
    titleVi: '4 Top-Layer Edges (U)',
    descVi: 'Rotate 180° around the four edges between Top (U) and the side faces (F, R, B, L).',
    moves: ['UF', 'UR', 'UB', 'UL'],
  },
  {
    titleVi: '4 Middle-Belt Edges',
    descVi: 'Rotate 180° around the four vertical edges connecting Front/Back and Right/Left faces.',
    moves: ['FR', 'FL', 'BR', 'BL'],
  },
  {
    titleVi: '4 Bottom-Layer Edges (D)',
    descVi: 'Rotate 180° around the four edges between Bottom (D) and the side faces (F, R, B, L).',
    moves: ['DF', 'DR', 'DB', 'DL'],
  },
];

export const GuideSections = memo(function GuideSections({
  puzzle,
  onApplyPattern,
  onDemoMove,
}: GuideSectionsProps) {
  const meta = PUZZLE_LIST.find((p) => p.id === puzzle)!;
  const patterns: GenericPattern[] =
    puzzle === '2x2'
      ? FAMOUS_PATTERNS_2X2
      : puzzle === '4x4'
        ? FAMOUS_PATTERNS_4X4
        : puzzle === '5x5'
          ? FAMOUS_PATTERNS_5X5
          : puzzle === '6x6'
            ? FAMOUS_PATTERNS_6X6
            : puzzle === '7x7'
              ? FAMOUS_PATTERNS_7X7
              : puzzle === 'ghost'
                ? FAMOUS_PATTERNS_GHOST
                : puzzle === 'pyraminx'
                  ? FAMOUS_PATTERNS_PYRAMINX
                  : puzzle === 'megaminx'
                    ? FAMOUS_PATTERNS_MEGAMINX
                    : puzzle === 'helicopter'
                      ? FAMOUS_PATTERNS_HELICOPTER
                      : FAMOUS_PATTERNS;

  return (
    <div className="space-y-16 mt-16 pt-12 border-t border-slate-200">
      {/* Famous Patterns */}
      <section id="mau-hinh" className="scroll-mt-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">
              Famous {meta.label} Patterns
            </h2>
            <p className="text-sm text-slate-600 mt-1 max-w-2xl">
              Pick a classic pattern to apply it immediately onto the 3D puzzle, then click &ldquo;Solve {meta.label}&rdquo; to preview the step-by-step solution back to solved.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {patterns.map((pattern) => (
            <button
              key={pattern.id}
              type="button"
              onClick={() => onApplyPattern(pattern)}
              className="group text-left p-5 rounded-xl bg-white border border-slate-200 hover:border-slate-900 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold text-slate-900 group-hover:text-blue-600 transition-colors">
                  {pattern.nameVi}
                </h3>
                <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-blue-600 group-hover:translate-x-0.5 transition-all shrink-0" />
              </div>
              <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                {pattern.subtitleVi}
              </p>
              <div className="mt-4 pt-3 border-t border-slate-100 font-mono text-xs text-slate-500 truncate">
                {pattern.moves.join(' ')}
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Notation Guide */}
      <section id="ky-hieu" className="scroll-mt-20">
        <div className="mb-6">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            Standard {meta.label} Move Notation (WCA)
          </h2>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            {puzzle === 'pyraminx'
              ? "Click any notation button below to preview the 120° rotation on the 3D Pyraminx. An apostrophe (') indicates a counter-clockwise turn."
              : puzzle === 'megaminx'
                ? "Each turn on the Megaminx rotates a pentagonal face by 72° (or 144° with suffix 2). An apostrophe (') indicates a counter-clockwise turn."
                : puzzle === 'ghost'
                  ? "Ghost Cube turns around 3 tilted diagonal 3x3 axes (U, R, F, D, L, B), shape-shifting immediately after every 90° turn."
                  : puzzle === 'helicopter'
                    ? `Helicopter Cube turns around ${HELICOPTER_MOVES.length} edge axes (UF–DL). Every move is a 180° edge turn that swaps 2 corners and 4 adjacent center petals.`
                    : puzzle === '4x4' || puzzle === '5x5'
                      ? `In addition to outer faces (U, R, F, D, L, B), the ${puzzle} supports wide 2-layer turns (Uw, Rw...) and inner slices (2U, 2R...).`
                      : puzzle === '6x6' || puzzle === '7x7'
                        ? `The ${puzzle} supports outer faces (U–B), 2-layer wide turns (Uw), 3-layer wide turns (3Uw), and inner slices (2U, 3U...).`
                        : "Click any notation button below to preview the rotation on the 3D model. An apostrophe (') denotes a counter-clockwise turn, and 2 denotes a 180° turn."}
          </p>
        </div>

        {puzzle === 'helicopter' ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {HELICOPTER_EDGE_GROUPS.map((grp) => (
              <div
                key={grp.titleVi}
                className="p-5 rounded-xl bg-white border border-slate-200 flex flex-col justify-between gap-4"
              >
                <div>
                  <h3 className="text-base font-bold text-slate-900">{grp.titleVi}</h3>
                  <p className="text-sm text-slate-600 mt-2 leading-relaxed">{grp.descVi}</p>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-3 border-t border-slate-100">
                  {grp.moves.map((mv) => (
                    <button
                      key={mv}
                      type="button"
                      onClick={() => onDemoMove(mv)}
                      className="h-9 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-900 hover:text-white hover:border-slate-900 font-mono text-xs font-bold text-slate-800 transition-colors inline-flex items-center justify-center gap-1"
                    >
                      <RotateCw className="w-3 h-3" />
                      {mv}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : puzzle === 'megaminx' ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5">
            {MEGAMINX_FACE_ORDER.map((face) => {
              const cMeta = MEGAMINX_PALETTE[face];
              return (
                <div
                  key={face}
                  className="p-4 rounded-xl bg-white border border-slate-200 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className="w-5 h-5 rounded-sm border shrink-0"
                      style={{
                        backgroundColor: cMeta.hex,
                        borderColor: face === 'U' ? '#CBD5E1' : cMeta.borderHex,
                      }}
                    />
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-slate-900 truncate">
                        {MEGAMINX_FACE_TITLES[face]}
                      </h3>
                      <p className="text-xs text-slate-500">{cMeta.nameVi}</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 pt-2.5 border-t border-slate-100">
                    {[face, `${face}'`, `${face}2`, `${face}2'`].map((mv) => (
                      <button
                        key={mv}
                        type="button"
                        onClick={() => onDemoMove(mv)}
                        className="h-8 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-900 hover:text-white hover:border-slate-900 font-mono text-xs font-bold text-slate-800 transition-colors inline-flex items-center justify-center gap-1"
                      >
                        <RotateCw className="w-3 h-3" />
                        {mv}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        ) : puzzle === 'pyraminx' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {PYRAMINX_NOTATION_ITEMS.map(({ vertex, nameVi, descVi }) => {
              const tip = vertex.toLowerCase();
              return (
                <div
                  key={vertex}
                  className="p-5 rounded-xl bg-white border border-slate-200 flex flex-col justify-between gap-4"
                >
                  <div>
                    <h3 className="text-base font-bold text-slate-900">{nameVi}</h3>
                    <p className="text-sm text-slate-600 mt-2 leading-relaxed">{descVi}</p>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-3 border-t border-slate-100">
                    {[vertex, `${vertex}'`, tip, `${tip}'`].map((mv) => (
                      <button
                        key={mv}
                        type="button"
                        onClick={() => onDemoMove(mv)}
                        className="h-9 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-900 hover:text-white hover:border-slate-900 font-mono text-xs font-bold text-slate-800 transition-colors inline-flex items-center justify-center gap-1"
                      >
                        <RotateCw className="w-3 h-3" />
                        {mv}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {CUBE_NOTATION_ITEMS.map(({ face, nameVi, descVi }) => {
              const colorMeta = COLOR_PALETTE[face];
              const demoMoves =
                puzzle === '4x4' || puzzle === '5x5'
                  ? [face, `${face}'`, `${face}w`, `2${face}`]
                  : puzzle === '6x6' || puzzle === '7x7'
                    ? [face, `${face}w`, `3${face}w`, `2${face}`, `3${face}`]
                    : [face, `${face}'`, `${face}2`];
              return (
                <div
                  key={face}
                  className="p-5 rounded-xl bg-white border border-slate-200 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center gap-2.5">
                      <span
                        className="w-5 h-5 rounded-sm border shrink-0"
                        style={{
                          backgroundColor: colorMeta.hex,
                          borderColor: face === 'U' ? '#CBD5E1' : colorMeta.borderHex,
                        }}
                      />
                      <h3 className="text-base font-bold text-slate-900">{nameVi}</h3>
                    </div>
                    <p className="text-sm text-slate-600 mt-2 leading-relaxed">{descVi}</p>
                  </div>

                  <div className="flex items-center gap-2 pt-3 border-t border-slate-100">
                    {demoMoves.map((mv) => (
                      <button
                        key={mv}
                        type="button"
                        onClick={() => onDemoMove(mv)}
                        className="flex-1 h-9 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-900 hover:text-white hover:border-slate-900 font-mono text-xs font-bold text-slate-800 transition-colors inline-flex items-center justify-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                      >
                        <RotateCw className="w-3 h-3" />
                        {mv}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 3-Step Usage Guide */}
      <section id="huong-dan" className="scroll-mt-20">
        <div className="mb-6">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            How to Solve the {meta.label} in 3 Steps
          </h2>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            Follow this workflow to input colors from your physical puzzle and step through the 3D solution.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="p-6 rounded-xl bg-white border border-slate-200">
            <div className="text-xs font-mono font-bold text-blue-600 mb-2">
              01. ALIGN REFERENCE COLORS
            </div>
            <h3 className="text-base font-bold text-slate-900">
              Match your puzzle&apos;s orientation
            </h3>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              {puzzle === 'pyraminx'
                ? 'Hold the Green face (F) toward you with the Yellow face (D) on the bottom to match the 3D model.'
                : puzzle === 'megaminx'
                  ? 'Place the White center (U) on top and the Green center (F) facing you to match all 12 faces on the 2D net.'
                  : puzzle === '2x2'
                    ? 'Keep the Down-Back-Left (DBL) corner anchored with Yellow-Blue-Orange as the orientation reference for the 2x2 cube.'
                    : puzzle === '4x4' || puzzle === '6x6'
                      ? `The ${puzzle} has no fixed centers. Hold White on top (U) and Green in front (F) as your reference frame when entering colors.`
                      : puzzle === 'ghost'
                        ? 'Hold the Ghost Cube with the White tilted center (U) facing up and Green (F) facing front to match the diagonal 2D net.'
                        : puzzle === 'helicopter'
                          ? 'Hold the Helicopter Cube with White on top (U) and Green in front (F) to accurately map all 48 triangular stickers.'
                          : 'Hold your cube with the White center on top (U) and the Green center facing toward you (F).'}
            </p>
          </div>

          <div className="p-6 rounded-xl bg-white border border-slate-200">
            <div className="text-xs font-mono font-bold text-blue-600 mb-2">
              02. COLOR ALL {meta.stickerCount} STICKERS
            </div>
            <h3 className="text-base font-bold text-slate-900">
              Paint on the 2D net or 3D model
            </h3>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              Click &ldquo;Clear to paint&rdquo; to start from blank stickers, choose a color from the palette, then click or drag across the 2D net or paint directly on the 3D puzzle.
            </p>
          </div>

          <div className="p-6 rounded-xl bg-white border border-slate-200">
            <div className="text-xs font-mono font-bold text-blue-600 mb-2">
              03. FOLLOW STEP BY STEP
            </div>
            <h3 className="text-base font-bold text-slate-900">
              Turn along with 3D animations
            </h3>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              Click &ldquo;Solve {meta.label}&rdquo;. The solver checks physical validity (corner twists, edge flips, parity) and generates a visual step-by-step playback sequence.
            </p>
          </div>
        </div>
      </section>

      {/* App Downloads (Android, Desktop Windows .exe, iOS .ipa) */}
      <section id="downloads" className="scroll-mt-20">
        <div id="android-app" className="scroll-mt-20 mb-6">
          <div className="text-xs font-mono font-bold text-blue-600 mb-1">
            DOWNLOADS
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            Get Rubik Solver 3D for Your Device
          </h2>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            Download the installer package for Android, Windows Desktop, or iOS.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Android APK */}
          <div className="p-6 rounded-2xl bg-white border border-slate-200 flex flex-col justify-between gap-5">
            <div className="flex flex-col gap-3">
              <div className="w-11 h-11 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center shrink-0">
                <Smartphone className="w-5 h-5 text-blue-600" />
              </div>
              <div>
                <div className="text-[11px] font-mono font-bold text-blue-600">
                  ANDROID · .APK
                </div>
                <h3 className="text-lg font-bold text-slate-900 mt-0.5">
                  Android App
                </h3>
                <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                  Install directly on Android phones and tablets to solve puzzles anywhere.
                </p>
              </div>
            </div>

            <a
              href={DOWNLOAD_LINKS.android}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full inline-flex items-center justify-center gap-2 px-4 h-10 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold shadow-xs transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
            >
              <Download className="w-4 h-4 shrink-0" />
              Download .apk
            </a>
          </div>

          {/* Windows Desktop EXE */}
          <div className="p-6 rounded-2xl bg-white border border-slate-200 flex flex-col justify-between gap-5">
            <div className="flex flex-col gap-3">
              <div className="w-11 h-11 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                <Monitor className="w-5 h-5 text-slate-800" />
              </div>
              <div>
                <div className="text-[11px] font-mono font-bold text-slate-600">
                  WINDOWS DESKTOP · .EXE
                </div>
                <h3 className="text-lg font-bold text-slate-900 mt-0.5">
                  Desktop App (.exe)
                </h3>
                <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                  Run Rubik Solver 3D as a standalone Windows desktop application.
                </p>
              </div>
            </div>

            <a
              href={DOWNLOAD_LINKS.windows}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full inline-flex items-center justify-center gap-2 px-4 h-10 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold shadow-xs transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
            >
              <Download className="w-4 h-4 shrink-0" />
              Download .exe
            </a>
          </div>

          {/* iOS IPA */}
          <div className="p-6 rounded-2xl bg-white border border-slate-200 flex flex-col justify-between gap-5">
            <div className="flex flex-col gap-3">
              <div className="w-11 h-11 rounded-xl bg-sky-50 border border-sky-200 flex items-center justify-center shrink-0">
                <Smartphone className="w-5 h-5 text-sky-600" />
              </div>
              <div>
                <div className="text-[11px] font-mono font-bold text-sky-600">
                  IOS · .IPA
                </div>
                <h3 className="text-lg font-bold text-slate-900 mt-0.5">
                  iOS App (.ipa)
                </h3>
                <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                  Download the iOS IPA package to sideload on iPhone or iPad.
                </p>
              </div>
            </div>

            <a
              href={DOWNLOAD_LINKS.ios}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full inline-flex items-center justify-center gap-2 px-4 h-10 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-bold shadow-xs transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 focus-visible:ring-offset-2"
            >
              <Download className="w-4 h-4 shrink-0" />
              Download .ipa
            </a>
          </div>
        </div>
      </section>
    </div>
  );
});
