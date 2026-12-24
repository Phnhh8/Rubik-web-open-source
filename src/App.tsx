import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  Loader2,
  Magnet,
  Navigation,
  Paintbrush,
  RotateCcw,
  Shuffle,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  applyMove,
  CENTER_INDICES,
  createBlankStickers,
  createSolvedStickers,
  FaceId,
  generateScrambleMoves,
  invertMove,
  isSolvedState,
  MoveNotation,
  StickerColor,
  validateCubeState,
} from './cube/cubeModel';
import {
  ANCHOR_2X2_INDICES,
  applyMove2x2,
  createBlank2x2,
  createSolved2x2,
  generateScramble2x2,
  invert2x2Move,
  isSolved2x2,
  Move2x2,
  validate2x2State,
} from './cube/cube2x2';
import {
  applyMove5x5,
  CENTER_5X5_INDICES,
  createBlank5x5,
  createSolved5x5,
  generateScramble5x5,
  invert5x5Move,
  isSolved5x5,
  Move5x5,
  validate5x5State,
} from './cube/cube5x5';
import {
  applyMoveNxN,
  CENTER_7X7_INDICES,
  createBlankNxN,
  createSolvedNxN,
  generateScrambleNxN,
  invertNxNMove,
  isSolvedNxN,
  NxNSize,
  validateNxNState,
} from './cube/cubeNxN';
import {
  applyMoveGhost,
  createBlankGhost,
  createSolvedGhost,
  generateScrambleGhost,
  invertGhostMove,
  isSolvedGhost,
  validateGhostState,
} from './cube/ghostCube';
import {
  applyMoveHelicopter,
  createBlankHelicopter,
  createSolvedHelicopter,
  generateScrambleHelicopter,
  HELICOPTER_MOVES,
  HelicopterColor,
  HelicopterMove,
  invertHelicopterMove,
  isSolvedHelicopter,
  validateHelicopterState,
} from './cube/helicopterCube';
import {
  applyMoveMegaminx,
  CENTER_MEGAMINX_INDICES,
  createBlankMegaminx,
  createSolvedMegaminx,
  generateScrambleMegaminx,
  invertMegaminxMove,
  isSolvedMegaminx,
  MEGAMINX_FACE_ORDER,
  MegaminxColor,
  MoveMegaminx,
  validateMegaminxState,
} from './cube/megaminx';
import {
  applyMovePyraminx,
  createBlankPyraminx,
  createSolvedPyraminx,
  generateScramblePyraminx,
  invertPyraminxMove,
  isSolvedPyraminx,
  MovePyraminx,
  PyraminxColor,
  validatePyraminxState,
} from './cube/pyraminx';
import { AnySticker, PUZZLE_LIST, PuzzleType } from './cube/puzzleTypes';
import { SolutionPhase } from './cube/solutionTypes';
import { solverClient } from './cube/solverClient';
import { playMagneticSnapSound, unlockMagneticAudio } from './cube/speedcubeVisuals';
import { DOWNLOAD_LINKS, GenericPattern, GuideSections } from './components/GuideSections';
import { PuzzleNet2D } from './components/PuzzleNet2D';
import {
  CameraPreset,
  PuzzleViewport3D,
  PuzzleViewport3DHandle,
} from './components/PuzzleViewport3D';
import { SolutionPlayer } from './components/SolutionPlayer';

const QUICK_TURN_FACES: FaceId[] = ['U', 'R', 'F', 'D', 'L', 'B'];
const PYRAMINX_VERTICES: ('U' | 'L' | 'R' | 'B')[] = ['U', 'L', 'R', 'B'];

type GhostCenterOri = [number, number, number, number, number, number];
const ZERO_GHOST_ORI: GhostCenterOri = [0, 0, 0, 0, 0, 0];

function nxnSizeOf(puzzle: PuzzleType): NxNSize | null {
  if (puzzle === '4x4') return 4;
  if (puzzle === '6x6') return 6;
  if (puzzle === '7x7') return 7;
  return null;
}

function createInitialStickers(puzzle: PuzzleType): AnySticker[] {
  switch (puzzle) {
    case '2x2':
      return createSolved2x2();
    case '3x3':
      return createSolvedStickers();
    case '4x4':
      return createSolvedNxN(4);
    case '5x5':
      return createSolved5x5();
    case '6x6':
      return createSolvedNxN(6);
    case '7x7':
      return createSolvedNxN(7);
    case 'ghost':
      return createSolvedGhost().stickers;
    case 'pyraminx':
      return createSolvedPyraminx();
    case 'megaminx':
      return createSolvedMegaminx();
    case 'helicopter':
      return createSolvedHelicopter();
  }
}

function applyAnyMove(puzzle: PuzzleType, state: AnySticker[], move: string): AnySticker[] {
  switch (puzzle) {
    case '2x2':
      return applyMove2x2(state as StickerColor[], move as Move2x2);
    case '3x3':
    case 'ghost':
      return applyMove(state as StickerColor[], move as MoveNotation);
    case '4x4':
      return applyMoveNxN(4, state as StickerColor[], move);
    case '5x5':
      return applyMove5x5(state as StickerColor[], move as Move5x5);
    case '6x6':
      return applyMoveNxN(6, state as StickerColor[], move);
    case '7x7':
      return applyMoveNxN(7, state as StickerColor[], move);
    case 'pyraminx':
      return applyMovePyraminx(state as PyraminxColor[], move as MovePyraminx);
    case 'megaminx':
      return applyMoveMegaminx(state as MegaminxColor[], move as MoveMegaminx);
    case 'helicopter':
      return applyMoveHelicopter(state as HelicopterColor[], move as HelicopterMove);
  }
}

function invertAnyMove(puzzle: PuzzleType, move: string): string {
  switch (puzzle) {
    case '2x2':
      return invert2x2Move(move as Move2x2);
    case '3x3':
      return invertMove(move as MoveNotation);
    case '4x4':
    case '6x6':
    case '7x7':
      return invertNxNMove(move);
    case '5x5':
      return invert5x5Move(move as Move5x5);
    case 'ghost':
      return invertGhostMove(move as MoveNotation);
    case 'pyraminx':
      return invertPyraminxMove(move as MovePyraminx);
    case 'megaminx':
      return invertMegaminxMove(move as MoveMegaminx);
    case 'helicopter':
      return invertHelicopterMove(move as HelicopterMove);
  }
}

export default function App() {
  const [puzzle, setPuzzle] = useState<PuzzleType>('3x3');
  const [stickers, setStickers] = useState<AnySticker[]>(() => createSolvedStickers());
  const stickersRef = useRef(stickers);
  stickersRef.current = stickers;

  const [ghostCenterOri, setGhostCenterOri] = useState<GhostCenterOri>(ZERO_GHOST_ORI);
  const ghostCenterOriRef = useRef(ghostCenterOri);
  ghostCenterOriRef.current = ghostCenterOri;

  const [selectedColor, setSelectedColor] = useState<AnySticker>('R');
  const [paintOn3D, setPaintOn3D] = useState<boolean>(true);
  const [showFaceLabels, setShowFaceLabels] = useState<boolean>(true);
  const [showTurnArrows, setShowTurnArrows] = useState<boolean>(true);
  const [magnetView, setMagnetView] = useState<boolean>(false);
  const [magnetSound, setMagnetSound] = useState<boolean>(true);
  const [sliceModeNxN, setSliceModeNxN] = useState<'outer' | 'wide' | 'wide3' | 'inner' | 'inner3'>('outer');
  const [megaDoubleTurn, setMegaDoubleTurn] = useState<boolean>(false);

  const [isSolving, setIsSolving] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const [solutionMoves, setSolutionMoves] = useState<string[]>([]);
  const [solutionPhases, setSolutionPhases] = useState<SolutionPhase[]>([]);
  const [solutionBaseStickers, setSolutionBaseStickers] = useState<AnySticker[] | null>(null);
  const [solutionBaseGhostOri, setSolutionBaseGhostOri] = useState<GhostCenterOri>(ZERO_GHOST_ORI);
  const [currentStep, setCurrentStep] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [speedMultiplier, setSpeedMultiplier] = useState<number>(1.0);

  const viewportRef = useRef<PuzzleViewport3DHandle | null>(null);
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;
  const playTimerRef = useRef<number | null>(null);

  const activeMeta = useMemo(
    () => PUZZLE_LIST.find((p) => p.id === puzzle)!,
    [puzzle],
  );

  // Warm up solver worker quietly in background
  useEffect(() => {
    solverClient.warmup().catch(() => {});
  }, []);

  const { solutionStates, solutionCenterOris } = useMemo(() => {
    if (!solutionBaseStickers || solutionMoves.length === 0) {
      return { solutionStates: [] as AnySticker[][], solutionCenterOris: [] as GhostCenterOri[] };
    }
    const states: AnySticker[][] = [solutionBaseStickers];
    const oris: GhostCenterOri[] = [solutionBaseGhostOri];
    let curr = solutionBaseStickers;
    let currOri = solutionBaseGhostOri;
    for (const m of solutionMoves) {
      if (puzzle === 'ghost') {
        const res = applyMoveGhost(
          { stickers: curr as StickerColor[], centerOri: currOri },
          m as MoveNotation,
        );
        curr = res.stickers;
        currOri = res.centerOri;
      } else {
        curr = applyAnyMove(puzzle, curr, m);
      }
      states.push(curr);
      oris.push(currOri);
    }
    return { solutionStates: states, solutionCenterOris: oris };
  }, [puzzle, solutionBaseGhostOri, solutionBaseStickers, solutionMoves]);

  const clearPlayTimer = useCallback(() => {
    if (playTimerRef.current !== null) {
      window.clearTimeout(playTimerRef.current);
      playTimerRef.current = null;
    }
  }, []);

  const clearSolution = useCallback(() => {
    clearPlayTimer();
    setIsPlaying(false);
    setSolutionMoves([]);
    setSolutionPhases([]);
    setSolutionBaseStickers(null);
    setCurrentStep(0);
  }, [clearPlayTimer]);

  useEffect(() => {
    return () => clearPlayTimer();
  }, [clearPlayTimer]);

  const updateStickersDirect = useCallback((next: AnySticker[], nextOri?: GhostCenterOri) => {
    stickersRef.current = next;
    setStickers(next);
    if (nextOri) {
      ghostCenterOriRef.current = nextOri;
      setGhostCenterOri(nextOri);
    }
  }, []);

  const handleSelectPuzzle = useCallback(
    (nextPuzzle: PuzzleType) => {
      if (nextPuzzle === puzzle) return;
      clearSolution();
      viewportRef.current?.clearQueue();
      setErrorMsg(null);
      setInfoMsg(null);
      setPuzzle(nextPuzzle);
      setSliceModeNxN('outer');

      const solved = createInitialStickers(nextPuzzle);
      updateStickersDirect(solved, [...ZERO_GHOST_ORI]);
      setSelectedColor(
        nextPuzzle === 'pyraminx' || nextPuzzle === 'megaminx' ? 'F' : 'R',
      );
    },
    [clearSolution, puzzle, updateStickersDirect],
  );

  const handlePaintSticker = useCallback(
    (index: number) => {
      clearSolution();
      setErrorMsg(null);
      setInfoMsg(null);
      const next = [...stickersRef.current];
      next[index] = selectedColor;
      updateStickersDirect(next);
    },
    [clearSolution, selectedColor, updateStickersDirect],
  );

  const handleManualMove = useCallback(
    (move: string) => {
      unlockMagneticAudio();
      clearSolution();
      setErrorMsg(null);
      setInfoMsg(null);
      if (puzzle === 'ghost') {
        const fromStickers = stickersRef.current;
        const fromOri = ghostCenterOriRef.current;
        const res = applyMoveGhost(
          { stickers: fromStickers as StickerColor[], centerOri: fromOri },
          move as MoveNotation,
        );
        updateStickersDirect(res.stickers, res.centerOri);
        viewportRef.current?.enqueueMove({
          move,
          fromStickers,
          fromCenterOri: fromOri,
          nextStickers: res.stickers,
          nextCenterOri: res.centerOri,
          durationMs: 210,
        });
        return;
      }
      const fromStickers = stickersRef.current;
      const next = applyAnyMove(puzzle, fromStickers, move);
      updateStickersDirect(next);
      const isBig = puzzle === '4x4' || puzzle === '5x5' || puzzle === '6x6' || puzzle === '7x7' || puzzle === 'megaminx';
      viewportRef.current?.enqueueMove({
        move,
        fromStickers,
        nextStickers: next,
        durationMs: isBig ? 180 : 200,
      });
    },
    [clearSolution, puzzle, updateStickersDirect],
  );

  const handleScramble = useCallback(() => {
    unlockMagneticAudio();
    clearSolution();
    viewportRef.current?.clearQueue();
    setErrorMsg(null);
    setInfoMsg(null);

    let scrambleMoves: string[] = [];
    const nSize = nxnSizeOf(puzzle);
    if (puzzle === '2x2') scrambleMoves = generateScramble2x2(11);
    else if (puzzle === '3x3') scrambleMoves = generateScrambleMoves(20);
    else if (puzzle === 'ghost') scrambleMoves = generateScrambleGhost(20);
    else if (puzzle === '5x5') scrambleMoves = generateScramble5x5(35);
    else if (nSize) scrambleMoves = generateScrambleNxN(nSize);
    else if (puzzle === 'megaminx') scrambleMoves = generateScrambleMegaminx(35);
    else if (puzzle === 'helicopter') scrambleMoves = generateScrambleHelicopter(22);
    else scrambleMoves = generateScramblePyraminx(11);

    const baseMs =
      scrambleMoves.length <= 12 ? 95 : scrambleMoves.length <= 22 ? 80 : 62;

    if (puzzle === 'ghost') {
      let gst = createSolvedGhost();
      const queued: {
        move: string;
        fromStickers: AnySticker[];
        fromCenterOri: GhostCenterOri;
        nextStickers: AnySticker[];
        nextCenterOri: GhostCenterOri;
        durationMs: number;
      }[] = [];
      for (const m of scrambleMoves) {
        const fromStickers = gst.stickers;
        const fromCenterOri = gst.centerOri;
        gst = applyMoveGhost(gst, m as MoveNotation);
        const isDouble = m.endsWith('2') || m.endsWith("2'");
        queued.push({
          move: m,
          fromStickers,
          fromCenterOri,
          nextStickers: gst.stickers,
          nextCenterOri: gst.centerOri,
          durationMs: isDouble ? Math.round(baseMs * 1.25) : baseMs,
        });
      }
      updateStickersDirect(gst.stickers, gst.centerOri);
      for (const item of queued) {
        viewportRef.current?.enqueueMove(item);
      }
      setInfoMsg(`Randomly scrambled Ghost Cube (${scrambleMoves.join(' ')})`);
      return;
    }

    let next = createInitialStickers(puzzle);
    const queued: {
      move: string;
      fromStickers: AnySticker[];
      nextStickers: AnySticker[];
      durationMs: number;
    }[] = [];
    for (const m of scrambleMoves) {
      const fromStickers = next;
      next = applyAnyMove(puzzle, next, m);
      const isDouble = m.endsWith('2') || m.endsWith("2'");
      queued.push({
        move: m,
        fromStickers,
        nextStickers: next,
        durationMs: isDouble ? Math.round(baseMs * 1.25) : baseMs,
      });
    }
    updateStickersDirect(next);
    for (const item of queued) {
      viewportRef.current?.enqueueMove(item);
    }
    setInfoMsg(`Randomly scrambled (${scrambleMoves.join(' ')})`);
  }, [clearSolution, puzzle, updateStickersDirect]);

  const handleReset = useCallback(() => {
    clearSolution();
    viewportRef.current?.clearQueue();
    setErrorMsg(null);
    setInfoMsg(null);
    updateStickersDirect(createInitialStickers(puzzle), [...ZERO_GHOST_ORI]);
  }, [clearSolution, puzzle, updateStickersDirect]);

  const handleClearToBlank = useCallback(() => {
    clearSolution();
    viewportRef.current?.clearQueue();
    setErrorMsg(null);

    const nSize = nxnSizeOf(puzzle);
    if (puzzle === '2x2') {
      setInfoMsg('Cleared outer stickers. Paint all 24 stickers (the DBL anchor corner stays fixed).');
      updateStickersDirect(createBlank2x2());
    } else if (puzzle === '5x5') {
      setInfoMsg('Cleared outer stickers. Paint all 150 stickers to match your physical 5x5 cube.');
      updateStickersDirect(createBlank5x5());
    } else if (nSize) {
      setInfoMsg(
        nSize === 7
          ? 'Cleared outer stickers. Paint all 294 stickers to match your physical 7x7 cube.'
          : `Cleared all ${6 * nSize * nSize} stickers. Select a color and paint your ${nSize}x${nSize} cube.`,
      );
      updateStickersDirect(createBlankNxN(nSize));
    } else if (puzzle === 'ghost') {
      setInfoMsg('Cleared outer Ghost Cube pieces. Paint all 54 asymmetric pieces.');
      updateStickersDirect(createBlankGhost().stickers, [...ZERO_GHOST_ORI]);
    } else if (puzzle === 'megaminx') {
      setInfoMsg('Cleared outer stickers. Paint all 132 stickers across the 12 Megaminx faces.');
      updateStickersDirect(createBlankMegaminx());
    } else if (puzzle === 'helicopter') {
      setInfoMsg('Cleared all 48 triangles. Select a color and paint your Helicopter Cube.');
      updateStickersDirect(createBlankHelicopter());
    } else if (puzzle === 'pyraminx') {
      setInfoMsg('Cleared all 36 triangles. Select a color and paint your Pyraminx.');
      updateStickersDirect(createBlankPyraminx());
    } else {
      setInfoMsg('Cleared outer stickers. Select a color and paint your physical 3x3 cube.');
      updateStickersDirect(createBlankStickers());
    }
  }, [clearSolution, puzzle, updateStickersDirect]);

  const handleApplyPattern = useCallback(
    (pattern: GenericPattern) => {
      clearSolution();
      viewportRef.current?.clearQueue();
      setErrorMsg(null);
      if (puzzle === 'ghost') {
        let gst = createSolvedGhost();
        for (const m of pattern.moves) {
          gst = applyMoveGhost(gst, m as MoveNotation);
        }
        updateStickersDirect(gst.stickers, gst.centerOri);
      } else {
        let next = createInitialStickers(puzzle);
        for (const m of pattern.moves) {
          next = applyAnyMove(puzzle, next, m);
        }
        updateStickersDirect(next);
      }
      setInfoMsg(`Applied pattern "${pattern.nameVi}". Click "Solve ${activeMeta.label}" to find the solution.`);
      document.getElementById('workspace-stage')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
    [activeMeta.label, clearSolution, puzzle, updateStickersDirect],
  );

  const handleSolve = useCallback(async () => {
    clearPlayTimer();
    setIsPlaying(false);
    setErrorMsg(null);
    setInfoMsg(null);

    const snapshot = [...stickersRef.current];
    const oriSnapshot = [...ghostCenterOriRef.current] as GhostCenterOri;
    const nSize = nxnSizeOf(puzzle);

    // Fast client-side pre-validation
    if (puzzle === '2x2') {
      const val = validate2x2State(snapshot as StickerColor[]);
      if (!val.valid) {
        setErrorMsg(val.error ?? 'Invalid 2x2 cube state.');
        return;
      }
      if (isSolved2x2(snapshot as StickerColor[])) {
        setInfoMsg('The 2x2 cube is already solved!');
        return;
      }
    } else if (puzzle === '3x3') {
      const val = validateCubeState(snapshot as StickerColor[]);
      if (!val.valid) {
        setErrorMsg(val.error ?? 'Invalid 3x3 cube state.');
        return;
      }
      if (isSolvedState(snapshot as StickerColor[])) {
        setInfoMsg('The 3x3 cube is already solved!');
        return;
      }
    } else if (puzzle === 'ghost') {
      const val = validateGhostState(snapshot as StickerColor[]);
      if (!val.valid) {
        setErrorMsg(val.error ?? 'Invalid Ghost Cube state.');
        return;
      }
      if (isSolvedGhost({ stickers: snapshot as StickerColor[], centerOri: oriSnapshot })) {
        setInfoMsg('The Ghost Cube is already solved and aligned cleanly!');
        return;
      }
    } else if (puzzle === '5x5') {
      const val = validate5x5State(snapshot as StickerColor[]);
      if (!val.valid) {
        setErrorMsg(val.error ?? 'Invalid 5x5 cube state.');
        return;
      }
      if (isSolved5x5(snapshot as StickerColor[])) {
        setInfoMsg('The 5x5 cube is already solved!');
        return;
      }
    } else if (nSize) {
      const val = validateNxNState(nSize, snapshot as StickerColor[]);
      if (!val.valid) {
        setErrorMsg(val.error ?? `Invalid ${nSize}x${nSize} cube state.`);
        return;
      }
      if (isSolvedNxN(nSize, snapshot as StickerColor[])) {
        setInfoMsg(`The ${nSize}x${nSize} cube is already solved!`);
        return;
      }
    } else if (puzzle === 'megaminx') {
      const val = validateMegaminxState(snapshot as MegaminxColor[]);
      if (!val.valid) {
        setErrorMsg(val.error ?? 'Invalid Megaminx state.');
        return;
      }
      if (isSolvedMegaminx(snapshot as MegaminxColor[])) {
        setInfoMsg('The Megaminx is already solved!');
        return;
      }
    } else if (puzzle === 'helicopter') {
      const val = validateHelicopterState(snapshot as HelicopterColor[]);
      if (!val.valid) {
        setErrorMsg(val.error ?? 'Invalid Helicopter Cube state.');
        return;
      }
      if (isSolvedHelicopter(snapshot as HelicopterColor[])) {
        setInfoMsg('The Helicopter Cube is already solved!');
        return;
      }
    } else {
      const val = validatePyraminxState(snapshot as PyraminxColor[]);
      if (!val.valid) {
        setErrorMsg(val.error ?? 'Invalid Pyraminx state.');
        return;
      }
      if (isSolvedPyraminx(snapshot as PyraminxColor[])) {
        setInfoMsg('The Pyraminx is already solved!');
        return;
      }
    }

    setIsSolving(true);
    try {
      const result = await solverClient.solvePuzzle(
        puzzle,
        snapshot,
        puzzle === 'ghost' ? oriSnapshot : undefined,
      );
      if (result.moves.length === 0) {
        setInfoMsg('The puzzle is already in a solved state!');
        return;
      }
      viewportRef.current?.clearQueue();
      setSolutionBaseStickers(snapshot);
      setSolutionBaseGhostOri(oriSnapshot);
      setSolutionMoves(result.moves);
      setSolutionPhases(result.phases);
      setCurrentStep(0);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to find a solution for the current state.',
      );
    } finally {
      setIsSolving(false);
    }
  }, [clearPlayTimer, puzzle]);

  const executeStepForward = useCallback(
    (stepIdx: number, continuePlayback: boolean) => {
      if (stepIdx >= solutionMoves.length || solutionStates.length === 0) {
        setIsPlaying(false);
        return;
      }
      const move = solutionMoves[stepIdx];
      const nextStep = stepIdx + 1;
      const fromStickers = solutionStates[stepIdx];
      const fromOri = puzzle === 'ghost' ? solutionCenterOris[stepIdx] : undefined;
      const nextStickers = solutionStates[nextStep];
      const nextOri = puzzle === 'ghost' ? solutionCenterOris[nextStep] : undefined;
      const isDouble = move.endsWith('2') || move.endsWith("2'");
      const isBig =
        puzzle === '4x4' ||
        puzzle === '5x5' ||
        puzzle === '6x6' ||
        puzzle === '7x7' ||
        puzzle === 'megaminx';
      const baseMs = isBig
        ? isDouble
          ? 780
          : 520
        : isDouble
          ? 1050
          : 680;
      const durationMs = Math.max(80, Math.round(baseMs / speedMultiplier));

      updateStickersDirect(nextStickers, nextOri);
      setCurrentStep(nextStep);

      viewportRef.current?.enqueueMove({
        move,
        fromStickers,
        fromCenterOri: fromOri,
        nextStickers,
        nextCenterOri: nextOri,
        durationMs,
        onComplete: () => {
          if (!continuePlayback || !isPlayingRef.current) return;
          if (nextStep >= solutionMoves.length) {
            setIsPlaying(false);
            return;
          }
          const pauseMs = Math.max(
            40,
            Math.round((isBig ? 260 : 380) / speedMultiplier),
          );
          playTimerRef.current = window.setTimeout(() => {
            if (isPlayingRef.current) {
              executeStepForward(nextStep, true);
            }
          }, pauseMs);
        },
      });
    },
    [puzzle, solutionCenterOris, solutionMoves, solutionStates, speedMultiplier, updateStickersDirect],
  );

  const handleStepForward = useCallback(() => {
    unlockMagneticAudio();
    clearPlayTimer();
    setIsPlaying(false);
    if (currentStep >= solutionMoves.length) return;
    viewportRef.current?.clearQueue();
    executeStepForward(currentStep, false);
  }, [clearPlayTimer, currentStep, executeStepForward, solutionMoves.length]);

  const handleStepBackward = useCallback(() => {
    unlockMagneticAudio();
    clearPlayTimer();
    setIsPlaying(false);
    if (currentStep <= 0 || solutionStates.length === 0) return;

    const prevStep = currentStep - 1;
    const origMove = solutionMoves[prevStep];
    const invMove = invertAnyMove(puzzle, origMove);
    const fromStickers = solutionStates[currentStep];
    const fromOri = puzzle === 'ghost' ? solutionCenterOris[currentStep] : undefined;
    const prevStickers = solutionStates[prevStep];
    const prevOri = puzzle === 'ghost' ? solutionCenterOris[prevStep] : undefined;
    const isDouble = origMove.endsWith('2') || origMove.endsWith("2'");
    const durationMs = Math.max(90, Math.round((isDouble ? 540 : 380) / speedMultiplier));

    viewportRef.current?.clearQueue();
    updateStickersDirect(prevStickers, prevOri);
    setCurrentStep(prevStep);

    viewportRef.current?.enqueueMove({
      move: invMove,
      fromStickers,
      fromCenterOri: fromOri,
      nextStickers: prevStickers,
      nextCenterOri: prevOri,
      durationMs,
    });
  }, [clearPlayTimer, currentStep, puzzle, solutionCenterOris, solutionMoves, solutionStates, speedMultiplier, updateStickersDirect]);

  const handleJumpToStep = useCallback(
    (step: number) => {
      clearPlayTimer();
      setIsPlaying(false);
      if (solutionStates.length === 0) return;
      const clamped = Math.max(0, Math.min(step, solutionMoves.length));
      viewportRef.current?.clearQueue();
      setCurrentStep(clamped);
      const targetOri = puzzle === 'ghost' ? solutionCenterOris[clamped] : undefined;
      updateStickersDirect(solutionStates[clamped], targetOri);
    },
    [clearPlayTimer, puzzle, solutionCenterOris, solutionMoves.length, solutionStates, updateStickersDirect],
  );

  const handleSelectSolutionMove = useCallback(
    (moveIdx: number) => {
      unlockMagneticAudio();
      clearPlayTimer();
      setIsPlaying(false);
      if (solutionStates.length === 0 || moveIdx < 0 || moveIdx >= solutionMoves.length) return;
      viewportRef.current?.clearQueue();
      executeStepForward(moveIdx, false);
    },
    [clearPlayTimer, executeStepForward, solutionMoves.length, solutionStates.length],
  );

  const handleTogglePlay = useCallback(() => {
    unlockMagneticAudio();
    if (solutionMoves.length === 0 || solutionStates.length === 0) return;
    if (isPlaying) {
      clearPlayTimer();
      setIsPlaying(false);
      return;
    }

    viewportRef.current?.clearQueue();
    let startFrom = currentStep;
    if (startFrom >= solutionMoves.length) {
      startFrom = 0;
      setCurrentStep(0);
      const ori0 = puzzle === 'ghost' ? solutionCenterOris[0] : undefined;
      updateStickersDirect(solutionStates[0], ori0);
    }
    setIsPlaying(true);
    isPlayingRef.current = true;
    executeStepForward(startFrom, true);
  }, [clearPlayTimer, currentStep, executeStepForward, isPlaying, puzzle, solutionCenterOris, solutionMoves.length, solutionStates, updateStickersDirect]);

  const handleCameraPreset = useCallback((preset: CameraPreset) => {
    viewportRef.current?.setCameraPreset(preset);
  }, []);

  const handleViewportStickerClick = useCallback(
    (idx: number) => {
      if ((puzzle === '3x3' || puzzle === 'ghost') && CENTER_INDICES.has(idx)) {
        setInfoMsg(
          puzzle === 'ghost'
            ? 'The 6 Ghost Cube center colors are fixed, and their rotation orientation is automatically aligned when solved.'
            : 'The 6 center stickers are fixed as the color orientation reference for the 3x3 cube.',
        );
        return;
      }
      if (puzzle === '5x5' && CENTER_5X5_INDICES.has(idx)) {
        setInfoMsg('The 6 middle center stickers are fixed as the color orientation reference for the 5x5 cube.');
        return;
      }
      if (puzzle === '7x7' && CENTER_7X7_INDICES.has(idx)) {
        setInfoMsg('The 6 middle center stickers are fixed as the color orientation reference for the 7x7 cube.');
        return;
      }
      if (puzzle === '2x2' && ANCHOR_2X2_INDICES.has(idx)) {
        setInfoMsg('The Down-Back-Left (DBL) corner is fixed as the orientation anchor for the 2x2 cube.');
        return;
      }
      if (puzzle === 'megaminx' && CENTER_MEGAMINX_INDICES.has(idx)) {
        setInfoMsg('The 12 pentagonal center stickers are fixed as the color orientation reference for the Megaminx.');
        return;
      }
      handlePaintSticker(idx);
    },
    [handlePaintSticker, puzzle],
  );

  const hasSolution = solutionMoves.length > 0;

  useEffect(() => {
    if (!hasSolution) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLElement) {
        const tag = target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) {
          return;
        }
        if (event.code === 'Space' && (tag === 'BUTTON' || tag === 'A')) {
          return;
        }
      }
      if (event.code === 'Space') {
        event.preventDefault();
        handleTogglePlay();
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        handleStepForward();
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        handleStepBackward();
      } else if (event.key === 'Home') {
        event.preventDefault();
        handleJumpToStep(0);
      } else if (event.key === 'End') {
        event.preventDefault();
        handleJumpToStep(solutionMoves.length);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleJumpToStep,
    handleStepBackward,
    handleStepForward,
    handleTogglePlay,
    hasSolution,
    solutionMoves.length,
  ]);
  const previewMove = !hasSolution
    ? null
    : currentStep === 0
      ? solutionMoves[0]
      : currentStep < solutionMoves.length
        ? solutionMoves[currentStep - 1]
        : null;
  const activeViewportMove =
    hasSolution && currentStep > 0 && currentStep <= solutionMoves.length
      ? solutionMoves[currentStep - 1]
      : previewMove;
  const isDoubleViewportMove =
    !!activeViewportMove &&
    puzzle !== 'helicopter' &&
    (activeViewportMove.endsWith('2') || activeViewportMove.endsWith("2'"));

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Top Bar Contract: 3 zones */}
      <header className="sticky top-0 z-30 bg-white/95 border-b border-slate-200">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          <a
            href="#top"
            className="text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            Rubik Solver 3D
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a
              href="#workspace-stage"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              3D Solver
            </a>
            <a
              href="#mau-hinh"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Patterns
            </a>
            <a
              href="#ky-hieu"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Notation
            </a>
            <a
              href="#huong-dan"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Guide
            </a>
            <a
              href="#downloads"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
            >
              <Download className="w-4 h-4" />
              Downloads
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href="#downloads"
              className="md:hidden inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
              aria-label="Downloads"
            >
              <Download className="w-4 h-4" />
              <span className="hidden sm:inline">Downloads</span>
            </a>
            <button
              type="button"
              onClick={handleSolve}
              disabled={isSolving}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1"
            >
              {isSolving ? 'Solving...' : 'Solve Now'}
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-6 py-8">
        {/* Intro Header + Puzzle Type Switcher */}
        <div className="flex flex-col gap-5 mb-6">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div>
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 text-balance">
                {activeMeta.titleVi}
              </h1>
              <p className="text-sm sm:text-base text-slate-600 mt-1.5 max-w-2xl">
                {activeMeta.subtitleVi}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleScramble}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-sm font-semibold text-slate-800 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <Shuffle className="w-4 h-4 text-slate-600" />
                Scramble
              </button>
              <button
                type="button"
                onClick={handleClearToBlank}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-sm font-semibold text-slate-800 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <Trash2 className="w-4 h-4 text-slate-600" />
                Clear to paint
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-sm font-semibold text-slate-800 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <RotateCcw className="w-4 h-4 text-slate-600" />
                Reset
              </button>
            </div>
          </div>

          {/* Puzzle Selector Bar */}
          <div
            role="tablist"
            aria-label="Choose puzzle type"
            className="inline-flex flex-wrap items-center gap-1.5 p-1.5 rounded-xl bg-white border border-slate-200 self-start"
          >
            {PUZZLE_LIST.map((item) => {
              const active = item.id === puzzle;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleSelectPuzzle(item.id)}
                  className={`px-4 py-2 rounded-lg text-sm font-bold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                    active
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Main 2-Zone Sandbox Stage */}
        <section
          id="workspace-stage"
          className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start scroll-mt-20"
        >
          {/* Left Zone: Interactive 3D Viewport */}
          <div className="lg:col-span-7 flex flex-col bg-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-4 py-3 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-700">
                  Drag to orbit 3D view
                </span>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => setPaintOn3D((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                    paintOn3D
                      ? 'bg-blue-50 text-blue-700 border border-blue-200'
                      : 'bg-slate-100 text-slate-600 border border-slate-200'
                  }`}
                >
                  <Paintbrush className="w-3.5 h-3.5" />
                  {paintOn3D ? '3D Paint: On' : '3D Paint: Off'}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setMagnetView((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                    magnetView
                      ? 'bg-sky-50 text-sky-700 border-sky-200'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                  title="Twist a layer open to inspect recessed magnet capsules"
                >
                  <Magnet className="w-3.5 h-3.5" />
                  Magnets
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMagnetSound((v) => {
                      const next = !v;
                      if (next) {
                        unlockMagneticAudio();
                        playMagneticSnapSound(false, false, false);
                      }
                      return next;
                    });
                  }}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                    magnetSound
                      ? 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      : 'bg-slate-100 text-slate-500 border-slate-200 hover:bg-slate-50'
                  }`}
                  aria-label={magnetSound ? 'Mute magnetic snap sound' : 'Enable magnetic snap sound'}
                  title={magnetSound ? 'Magnetic snap sound: On' : 'Magnetic snap sound: Off'}
                >
                  {magnetSound ? (
                    <Volume2 className="w-3.5 h-3.5" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setShowTurnArrows((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                    showTurnArrows
                      ? 'bg-orange-50 text-orange-700 border-orange-200'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <Navigation className="w-3.5 h-3.5" />
                  Arrows
                </button>

                <button
                  type="button"
                  onClick={() => setShowFaceLabels((v) => !v)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  {showFaceLabels ? (
                    <Eye className="w-3.5 h-3.5 text-slate-500" />
                  ) : (
                    <EyeOff className="w-3.5 h-3.5 text-slate-500" />
                  )}
                  Labels
                </button>

                <div className="flex items-center border border-slate-200 rounded-md overflow-hidden bg-white">
                  <Camera className="w-3.5 h-3.5 text-slate-400 mx-2 shrink-0" />
                  {(
                    [
                      { id: 'iso', label: 'Default' },
                      { id: 'front', label: 'Front' },
                      { id: 'back', label: 'Back' },
                    ] as { id: CameraPreset; label: string }[]
                  ).map((cam) => (
                    <button
                      key={cam.id}
                      type="button"
                      onClick={() => handleCameraPreset(cam.id)}
                      className="px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 border-l border-slate-200 transition-colors whitespace-nowrap shrink-0"
                    >
                      {cam.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Isolated WebGL Canvas Container */}
            <div className="relative flex-1 min-h-[340px] sm:min-h-[390px] lg:min-h-[420px]">
              {isDoubleViewportMove && activeViewportMove && (
                <div
                  className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-10 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-slate-900/90 text-white border border-sky-400/50 shadow-sm"
                  aria-live="polite"
                >
                  <span className="font-mono text-sm font-bold text-sky-300">
                    {activeViewportMove}
                  </span>
                  <span className="text-xs font-bold tracking-wide text-white">
                    2 times
                  </span>
                </div>
              )}
              <PuzzleViewport3D
                ref={viewportRef}
                puzzle={puzzle}
                stickers={stickers}
                ghostCenterOri={puzzle === 'ghost' ? ghostCenterOri : undefined}
                paintModeEnabled={paintOn3D && !isPlaying}
                showFaceLabels={showFaceLabels}
                showTurnArrows={showTurnArrows}
                magnetView={magnetView}
                magnetSound={magnetSound}
                previewMove={previewMove}
                onStickerClick={handleViewportStickerClick}
              />
            </div>

            {/* Solve Action & Step-by-Step Notation Dock directly under the 3D Rubik */}
            <div className="px-4 py-3.5 bg-white border-t border-slate-200 flex flex-col gap-3">
              <button
                type="button"
                onClick={handleSolve}
                disabled={isSolving}
                className="w-full h-11 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-base inline-flex items-center justify-center gap-2 shadow-xs transition-colors disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
              >
                {isSolving ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Finding optimal solution...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-5 h-5" />
                    Solve {activeMeta.label}
                  </>
                )}
              </button>

              {errorMsg && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 p-3 rounded-xl bg-red-50 border border-red-200 text-red-900 text-sm"
                >
                  <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                  <p className="leading-snug font-medium">{errorMsg}</p>
                </div>
              )}

              {infoMsg && !errorMsg && (
                <div className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-100 border border-slate-200 text-slate-800 text-sm">
                  <CheckCircle2 className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                  <p className="leading-snug">{infoMsg}</p>
                </div>
              )}

              {hasSolution && (
                <SolutionPlayer
                  puzzle={puzzle}
                  moves={solutionMoves}
                  phases={solutionPhases}
                  currentStep={currentStep}
                  isPlaying={isPlaying}
                  speedMultiplier={speedMultiplier}
                  onTogglePlay={handleTogglePlay}
                  onStepForward={handleStepForward}
                  onStepBackward={handleStepBackward}
                  onJumpToStep={handleJumpToStep}
                  onSelectMove={handleSelectSolutionMove}
                  onChangeSpeed={setSpeedMultiplier}
                />
              )}
            </div>

            {/* Bottom Manual Turn Dock */}
            <div className="px-4 py-3 bg-slate-50/70 border-t border-slate-200">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <span className="text-xs font-semibold text-slate-700">
                  Manual turns
                </span>

                {puzzle === '4x4' || puzzle === '5x5' || puzzle === '6x6' || puzzle === '7x7' ? (
                  <div className="inline-flex flex-wrap items-center rounded-md border border-slate-200 overflow-hidden bg-slate-50">
                    {(
                      puzzle === '6x6' || puzzle === '7x7'
                        ? ([
                            { id: 'outer', label: 'Outer' },
                            { id: 'wide', label: '2-wide (w)' },
                            { id: 'wide3', label: '3-wide (3w)' },
                            { id: 'inner', label: 'Inner 2' },
                            { id: 'inner3', label: 'Inner 3' },
                          ] as const)
                        : ([
                            { id: 'outer', label: 'Outer' },
                            { id: 'wide', label: '2-wide (w)' },
                            { id: 'inner', label: 'Inner (2)' },
                          ] as const)
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSliceModeNxN(m.id)}
                        className={`px-2 py-0.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                          sliceModeNxN === m.id
                            ? 'bg-slate-900 text-white'
                            : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                ) : puzzle === 'megaminx' ? (
                  <div className="inline-flex items-center rounded-md border border-slate-200 overflow-hidden bg-slate-50">
                    <button
                      type="button"
                      onClick={() => setMegaDoubleTurn(false)}
                      className={`px-2.5 py-0.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                        !megaDoubleTurn
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      72° turn
                    </button>
                    <button
                      type="button"
                      onClick={() => setMegaDoubleTurn(true)}
                      className={`px-2.5 py-0.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                        megaDoubleTurn
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      Double 144° (2)
                    </button>
                  </div>
                ) : (
                  <span className="text-xs text-slate-500">
                    {puzzle === 'pyraminx'
                      ? "Layers (U,L,R,B) & Tips (u,l,r,b) · ' counter-clockwise"
                      : puzzle === 'helicopter'
                        ? '180° turns around all 12 edge axes (U, D, F, B, R, L)'
                        : "Top row: clockwise · Bottom row: counter-clockwise (')"}
                  </span>
                )}
              </div>

              {puzzle === 'helicopter' ? (
                <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5">
                  {HELICOPTER_MOVES.map((mv) => (
                    <button
                      key={mv}
                      type="button"
                      disabled={isPlaying}
                      onClick={() => handleManualMove(mv)}
                      className="h-8 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-900 hover:text-white hover:border-slate-900 font-mono text-xs font-bold text-slate-800 transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                    >
                      {mv}
                    </button>
                  ))}
                </div>
              ) : puzzle === 'megaminx' ? (
                <div className="grid grid-cols-6 gap-1.5">
                  {MEGAMINX_FACE_ORDER.map((face) => {
                    const cw = megaDoubleTurn ? `${face}2` : face;
                    const ccw = megaDoubleTurn ? `${face}2'` : `${face}'`;
                    return (
                      <div key={face} className="grid grid-cols-2 gap-1">
                        <button
                          type="button"
                          disabled={isPlaying}
                          onClick={() => handleManualMove(cw)}
                          className="h-8 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-900 hover:text-white hover:border-slate-900 font-mono text-[11px] font-bold text-slate-800 transition-colors disabled:opacity-50"
                        >
                          {cw}
                        </button>
                        <button
                          type="button"
                          disabled={isPlaying}
                          onClick={() => handleManualMove(ccw)}
                          className="h-8 rounded-md border border-slate-200 bg-white hover:bg-slate-900 hover:text-white hover:border-slate-900 font-mono text-[11px] font-bold text-slate-700 transition-colors disabled:opacity-50"
                        >
                          {ccw}
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : puzzle === 'pyraminx' ? (
                <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
                  {[
                    ...PYRAMINX_VERTICES.map((v) => v),
                    ...PYRAMINX_VERTICES.map((v) => v.toLowerCase()),
                  ].map((base) => (
                    <div key={base} className="flex flex-col gap-1">
                      <button
                        type="button"
                        disabled={isPlaying}
                        onClick={() => handleManualMove(base)}
                        className="h-8 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-900 hover:text-white hover:border-slate-900 font-mono text-xs font-bold text-slate-800 transition-colors disabled:opacity-50"
                      >
                        {base}
                      </button>
                      <button
                        type="button"
                        disabled={isPlaying}
                        onClick={() => handleManualMove(`${base}'`)}
                        className="h-8 rounded-md border border-slate-200 bg-white hover:bg-slate-900 hover:text-white hover:border-slate-900 font-mono text-xs font-bold text-slate-700 transition-colors disabled:opacity-50"
                      >
                        {base}&apos;
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-6 gap-1.5">
                  {QUICK_TURN_FACES.map((face) => {
                    const isBigCube = puzzle === '4x4' || puzzle === '5x5' || puzzle === '6x6' || puzzle === '7x7';
                    const token = isBigCube
                      ? sliceModeNxN === 'wide'
                        ? `${face}w`
                        : sliceModeNxN === 'wide3'
                          ? `3${face}w`
                          : sliceModeNxN === 'inner'
                            ? `2${face}`
                            : sliceModeNxN === 'inner3'
                              ? `3${face}`
                              : face
                      : face;
                    return (
                      <div key={face} className="flex flex-col gap-1">
                        <button
                          type="button"
                          disabled={isPlaying}
                          onClick={() => handleManualMove(token)}
                          className="h-8 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-900 hover:text-white hover:border-slate-900 font-mono text-xs font-bold text-slate-800 transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                        >
                          {token}
                        </button>
                        <button
                          type="button"
                          disabled={isPlaying}
                          onClick={() => handleManualMove(`${token}'`)}
                          className="h-8 rounded-md border border-slate-200 bg-white hover:bg-slate-900 hover:text-white hover:border-slate-900 font-mono text-xs font-bold text-slate-700 transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                        >
                          {token}&apos;
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right Zone: Color Palette & 2D Net */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 flex flex-col gap-4">
            <PuzzleNet2D
              puzzle={puzzle}
              stickers={stickers}
              ghostCenterOri={puzzle === 'ghost' ? ghostCenterOri : undefined}
              selectedColor={selectedColor}
              disabled={isPlaying}
              onSelectColor={setSelectedColor}
              onPaintSticker={handlePaintSticker}
            />
          </div>
        </section>

        <GuideSections
          puzzle={puzzle}
          onApplyPattern={handleApplyPattern}
          onDemoMove={handleManualMove}
        />
      </main>

      <footer className="border-t border-slate-200 bg-white mt-16">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <span>Rubik Solver 3D — Supports 2x2 to 7x7 Cubes, Ghost Cube, Helicopter Cube, Pyraminx &amp; Megaminx</span>
          <div className="flex flex-wrap items-center justify-center sm:justify-end gap-x-4 gap-y-2">
            <a
              href={DOWNLOAD_LINKS.android}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-blue-600 hover:text-blue-700 hover:underline underline-offset-2 whitespace-nowrap"
            >
              Android (.apk)
            </a>
            <a
              href={DOWNLOAD_LINKS.windows}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-slate-700 hover:text-slate-900 hover:underline underline-offset-2 whitespace-nowrap"
            >
              Windows (.exe)
            </a>
            <a
              href={DOWNLOAD_LINKS.ios}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-sky-600 hover:text-sky-700 hover:underline underline-offset-2 whitespace-nowrap"
            >
              iOS (.ipa)
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
