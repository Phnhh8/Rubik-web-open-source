import { memo, useEffect, useMemo, useRef } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  SkipBack,
  SkipForward,
  CheckCircle2,
} from 'lucide-react';
import { describeMoveVi, MoveNotation } from '../cube/cubeModel';
import { describe2x2MoveVi, Move2x2 } from '../cube/cube2x2';
import { describe5x5MoveVi, Move5x5 } from '../cube/cube5x5';
import { describeNxNMoveVi } from '../cube/cubeNxN';
import { describeGhostMoveVi } from '../cube/ghostCube';
import { describeHelicopterMoveVi, HelicopterMove } from '../cube/helicopterCube';
import { describeMegaminxMoveVi, MoveMegaminx } from '../cube/megaminx';
import { describePyraminxMoveVi, MovePyraminx } from '../cube/pyraminx';
import { PuzzleType } from '../cube/puzzleTypes';
import { SolutionPhase } from '../cube/solutionTypes';

interface SolutionPlayerProps {
  puzzle: PuzzleType;
  moves: string[];
  phases?: SolutionPhase[];
  currentStep: number;
  isPlaying: boolean;
  speedMultiplier: number;
  onTogglePlay: () => void;
  onStepForward: () => void;
  onStepBackward: () => void;
  onJumpToStep: (step: number) => void;
  onSelectMove: (moveIdx: number) => void;
  onChangeSpeed: (speed: number) => void;
}

function getMoveDescription(puzzle: PuzzleType, move: string): string {
  switch (puzzle) {
    case '2x2':
      return describe2x2MoveVi(move as Move2x2);
    case '3x3':
      return describeMoveVi(move as MoveNotation);
    case '4x4':
    case '6x6':
    case '7x7':
      return describeNxNMoveVi(move);
    case '5x5':
      return describe5x5MoveVi(move as Move5x5);
    case 'ghost':
      return describeGhostMoveVi(move as MoveNotation);
    case 'pyraminx':
      return describePyraminxMoveVi(move as MovePyraminx);
    case 'megaminx':
      return describeMegaminxMoveVi(move as MoveMegaminx);
    case 'helicopter':
      return describeHelicopterMoveVi(move as HelicopterMove);
  }
}

interface MoveStepButtonProps {
  idx: number;
  move: string;
  title: string;
  isCurrent: boolean;
  isCompleted: boolean;
  setActiveRef?: (el: HTMLButtonElement | null) => void;
  onJump: (step: number) => void;
}

const MoveStepButton = memo(function MoveStepButton({
  idx,
  move,
  title,
  isCurrent,
  isCompleted,
  setActiveRef,
  onJump,
}: MoveStepButtonProps) {
  return (
    <button
      ref={isCurrent ? setActiveRef : undefined}
      type="button"
      onClick={() => onJump(idx)}
      title={title}
      className={`min-w-[38px] h-8 px-2 rounded-md font-mono text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
        isCurrent
          ? 'bg-blue-600 text-white shadow-xs'
          : isCompleted
            ? 'bg-slate-100 text-slate-400 hover:bg-slate-200 hover:text-slate-700'
            : 'bg-white border border-slate-200 text-slate-800 hover:border-slate-400'
      }`}
    >
      {move}
    </button>
  );
});

export const SolutionPlayer = memo(function SolutionPlayer({
  puzzle,
  moves,
  phases = [],
  currentStep,
  isPlaying,
  speedMultiplier,
  onTogglePlay,
  onStepForward,
  onStepBackward,
  onJumpToStep,
  onSelectMove,
  onChangeSpeed,
}: SolutionPlayerProps) {
  const total = moves.length;
  const isFinished = total > 0 && currentStep >= total;
  const displayIdx = currentStep > 0 ? currentStep - 1 : 0;
  const activeMove = total > 0 && !isFinished ? moves[displayIdx] : null;
  const nextMoveHint = currentStep > 0 && currentStep < total ? moves[currentStep] : null;
  const progressRatio = total > 0 ? Math.min(1, currentStep / total) : 1;
  const progressPct = Math.round(progressRatio * 100);

  const listContainerRef = useRef<HTMLDivElement | null>(null);
  const activeBtnRef = useRef<HTMLButtonElement | null>(null);
  const setActiveBtnRef = (el: HTMLButtonElement | null) => {
    activeBtnRef.current = el;
  };

  useEffect(() => {
    const container = listContainerRef.current;
    const btn = activeBtnRef.current;
    if (!container || !btn || currentStep <= 0 || currentStep > total) return;

    const containerRect = container.getBoundingClientRect();
    const btnRect = btn.getBoundingClientRect();
    if (btnRect.top < containerRect.top) {
      container.scrollTo({
        top: Math.max(0, container.scrollTop - (containerRect.top - btnRect.top) - 4),
        behavior: 'smooth',
      });
    } else if (btnRect.bottom > containerRect.bottom) {
      container.scrollTo({
        top: container.scrollTop + (btnRect.bottom - containerRect.bottom) + 4,
        behavior: 'smooth',
      });
    }
  }, [currentStep, total]);

  const descriptions = useMemo(
    () => moves.map((m) => getMoveDescription(puzzle, m)),
    [puzzle, moves],
  );

  const activePhaseIdx = useMemo(() => {
    if (phases.length === 0) return -1;
    if (isFinished) return phases.length - 1;
    return phases.findIndex((p) => displayIdx >= p.start && displayIdx < p.start + p.count);
  }, [displayIdx, isFinished, phases]);

  const activePhase = activePhaseIdx >= 0 ? phases[activePhaseIdx] : null;

  const isCounterClockwise = activeMove ? activeMove.endsWith("'") : false;
  const isDoubleMove = activeMove
    ? puzzle === 'helicopter' || activeMove.endsWith('2') || activeMove.endsWith("2'")
    : false;

  return (
    <div className="flex flex-col gap-3 pt-3 border-t border-slate-200">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-bold text-slate-900">
            Step-by-step solution
          </h3>
          <span className="text-xs text-slate-500 tabular-nums">
            · {total} {total === 1 ? 'move' : 'moves'}
          </span>
        </div>
        <span className="text-xs font-semibold font-mono text-blue-700 tabular-nums">
          {currentStep}/{total} ({progressPct}%)
        </span>
      </div>

      <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
        <div
          className="w-full h-full bg-blue-600 origin-left transition-transform duration-150"
          style={{ transform: `scaleX(${progressRatio})` }}
        />
      </div>

      {phases.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Solution phases">
          {phases.map((phase, i) => {
            const isActivePhase = !isFinished && i === activePhaseIdx;
            const isCompletedPhase = isFinished || currentStep >= phase.start + phase.count;
            return (
              <button
                key={`${phase.name}-${phase.start}`}
                type="button"
                onClick={() => onJumpToStep(phase.start)}
                title={`Jump to ${phase.name} (step ${phase.start + 1}, ${phase.count} moves)`}
                className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  isActivePhase
                    ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                    : isCompletedPhase
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {i + 1}. {phase.name}{' '}
                <span className={`font-mono ${isActivePhase ? 'text-slate-300' : 'opacity-70'}`}>
                  ({phase.count})
                </span>
              </button>
            );
          })}
        </div>
      )}

      {isFinished ? (
        <div className="flex items-center gap-3 p-3 rounded-xl bg-emerald-50 border border-emerald-200">
          <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
          <div>
            <p className="text-sm font-bold text-emerald-900">
              Complete! The puzzle is solved.
            </p>
            <p className="text-xs text-emerald-700 mt-0.5">
              Press &ldquo;Replay&rdquo; or click any phase or move below to inspect any step.
            </p>
          </div>
        </div>
      ) : activeMove ? (
        <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-900 text-white">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`min-w-12 h-11 px-2.5 rounded-lg flex items-center justify-center gap-1 font-mono text-lg font-bold shrink-0 ${
                isDoubleMove ? 'bg-sky-600' : 'bg-orange-500'
              }`}
            >
              {isCounterClockwise ? (
                <RotateCcw className="w-4 h-4 shrink-0" strokeWidth={2.5} />
              ) : (
                <RotateCw className="w-4 h-4 shrink-0" strokeWidth={2.5} />
              )}
              <span>{activeMove}</span>
            </div>
            <div className="min-w-0">
              <div className="text-xs text-slate-300 tabular-nums flex flex-wrap items-center gap-x-1.5">
                <span>
                  {currentStep === 0
                    ? `Next up: Step 1 / ${total}`
                    : `Step ${currentStep} / ${total}${nextMoveHint ? ` · Next: ${nextMoveHint}` : ''}`}
                </span>
                {activePhase && (
                  <span className="text-slate-400">
                    · {activePhase.name}
                  </span>
                )}
              </div>
              <div className="text-sm font-semibold text-white mt-0.5 leading-snug">
                {descriptions[displayIdx]}
              </div>
            </div>
          </div>
          {isDoubleMove && (
            <span className="px-2.5 py-1 rounded-md bg-sky-500/20 border border-sky-400/30 text-sky-300 font-mono text-xs font-bold shrink-0">
              {puzzle === 'helicopter' ? '180°' : '2 times'}
            </span>
          )}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onJumpToStep(0)}
            disabled={currentStep === 0}
            aria-label="Restart"
            title="Restart (Home)"
            className="w-10 h-10 rounded-lg border border-slate-200 bg-white text-slate-700 flex items-center justify-center hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <SkipBack className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onStepBackward}
            disabled={currentStep === 0}
            aria-label="Previous step"
            title="Previous step (Left Arrow)"
            className="w-10 h-10 rounded-lg border border-slate-200 bg-white text-slate-700 flex items-center justify-center hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            title="Autoplay / Pause (Space)"
            className="h-10 px-4 rounded-lg bg-blue-600 text-white text-sm font-semibold flex items-center gap-2 hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1"
          >
            {isPlaying ? (
              <>
                <Pause className="w-4 h-4" />
                Pause
              </>
            ) : (
              <>
                <Play className="w-4 h-4" />
                {isFinished ? 'Replay' : 'Autoplay'}
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onStepForward}
            disabled={isFinished}
            aria-label="Next step"
            title="Next step (Right Arrow)"
            className="w-10 h-10 rounded-lg border border-slate-200 bg-white text-slate-700 flex items-center justify-center hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <ChevronRight className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => onJumpToStep(total)}
            disabled={isFinished}
            aria-label="Jump to end"
            title="Jump to end (End)"
            className="w-10 h-10 rounded-lg border border-slate-200 bg-white text-slate-700 flex items-center justify-center hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <SkipForward className="w-4 h-4" />
          </button>
        </div>

        <label className="flex items-center gap-2.5 text-xs font-medium text-slate-600">
          <span className="whitespace-nowrap">Speed:</span>
          <input
            type="range"
            min={0.5}
            max={3.0}
            step={0.25}
            value={speedMultiplier}
            onChange={(e) => onChangeSpeed(parseFloat(e.target.value))}
            className="w-24 accent-blue-600 cursor-pointer"
          />
          <span className="font-mono font-semibold text-slate-900 tabular-nums w-9 text-right">
            {speedMultiplier.toFixed(2).replace(/\.00$/, '.0')}x
          </span>
        </label>
      </div>

      <div
        ref={listContainerRef}
        className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto pr-1"
      >
        {moves.map((move, idx) => (
          <MoveStepButton
            key={`${idx}-${move}`}
            idx={idx}
            move={move}
            title={`Execute step ${idx + 1} (${move}): ${descriptions[idx]}`}
            isCurrent={currentStep > 0 && idx === currentStep - 1}
            isCompleted={currentStep > 0 && idx < currentStep - 1}
            setActiveRef={setActiveBtnRef}
            onJump={onSelectMove}
          />
        ))}
      </div>

      <div className="text-[11px] text-slate-400">
        Shortcuts: Space to play/pause · Left/Right arrows to step · Home/End to jump
      </div>
    </div>
  );
});
