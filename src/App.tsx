/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play, Star } from 'lucide-react';

type ColorKey = 'red' | 'green' | 'blue' | 'yellow' | 'orange' | 'violet' | 'black';

interface CircleColor {
  key: ColorKey;
  name: string;
  bgClass: string;
  textClass: string;
}

interface CircleSlot {
  color: CircleColor;
  cleared: boolean;
  isStar: boolean;
}

type GameState = 'PLAYING' | 'PAUSED' | 'ROUND_WON' | 'GAME_OVER';

const ROUND_TIME_SECONDS = 20;
const MAX_MISTAKES = 3;
const MAX_EXTRA_LIVES = 3;

const PALETTE: Record<ColorKey, CircleColor> = {
  red: { key: 'red', name: 'Red', bgClass: 'bg-red-500', textClass: 'text-red-500' },
  green: { key: 'green', name: 'Green', bgClass: 'bg-green-500', textClass: 'text-green-500' },
  blue: { key: 'blue', name: 'Blue', bgClass: 'bg-blue-500', textClass: 'text-blue-500' },
  yellow: { key: 'yellow', name: 'Yellow', bgClass: 'bg-yellow-400', textClass: 'text-yellow-500' },
  orange: { key: 'orange', name: 'Orange', bgClass: 'bg-orange-500', textClass: 'text-orange-500' },
  violet: { key: 'violet', name: 'Violet', bgClass: 'bg-violet-500', textClass: 'text-violet-500' },
  black: { key: 'black', name: 'Black', bgClass: 'bg-black', textClass: 'text-black' },
};

const ROUND_COLOR_ORDER: ColorKey[] = [
  'red',
  'green',
  'blue',
  'yellow',
  'orange',
  'violet',
  'black',
];

const INITIAL_COLOR_KEYS: ColorKey[] = [
  'red', 'blue', 'yellow', 'violet',
  'green', 'orange', 'black', 'red',
  'violet', 'yellow', 'blue', 'green',
  'black', 'red', 'orange', 'violet',
];

const ALL_COLORS: CircleColor[] = Object.values(PALETTE);

function getTargetColorForRound(round: number): CircleColor {
  const key = ROUND_COLOR_ORDER[(round - 1) % ROUND_COLOR_ORDER.length];
  return PALETTE[key];
}

function createInitialBoard(targetColor: CircleColor, allowStar: boolean): CircleSlot[] {
  if (targetColor.key === 'red') {
    return INITIAL_COLOR_KEYS.map((key) => ({
      color: PALETTE[key],
      cleared: false,
      isStar: false,
    }));
  }

  return createMixedBoard(
    INITIAL_COLOR_KEYS.map((key) => ({ color: PALETTE[key], cleared: false, isStar: false })),
    targetColor,
    allowStar
  );
}

function assignStarSlot(slots: CircleSlot[], activeIndices: number[], targetColor: CircleColor): CircleSlot[] {
  if (activeIndices.length <= 1) return slots;
  const nonTargetIndices = activeIndices.filter((idx) => slots[idx].color.key !== targetColor.key);
  const pool = nonTargetIndices.length > 0 ? nonTargetIndices : activeIndices;
  const starIdx = pool[Math.floor(Math.random() * pool.length)];
  slots[starIdx] = { ...slots[starIdx], isStar: true };
  return slots;
}

function createMixedBoard(
  previous: CircleSlot[],
  targetColor: CircleColor,
  allowStar: boolean
): CircleSlot[] {
  const activeIndices: number[] = [];
  for (let i = 0; i < previous.length; i += 1) {
    if (!previous[i].cleared) {
      activeIndices.push(i);
    }
  }

  if (activeIndices.length === 0) {
    return previous;
  }

  // Ensure enough target-color circles appear so the player can clear all 16 within 20s.
  const desiredTargetCount =
    activeIndices.length === 1
      ? 1
      : Math.min(activeIndices.length, Math.max(2, Math.ceil(activeIndices.length * 0.32)));

  const otherColors = ALL_COLORS.filter((c) => c.key !== targetColor.key);
  const pool: CircleColor[] = [];
  for (let i = 0; i < desiredTargetCount; i += 1) {
    pool.push(targetColor);
  }
  while (pool.length < activeIndices.length) {
    pool.push(otherColors[pool.length % otherColors.length]);
  }

  // Shuffle pool
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  const next = previous.map((slot) => ({ ...slot, isStar: false }));
  const assignedColors = new Array<CircleColor>(16);

  for (let attempt = 0; attempt < 30; attempt += 1) {
    const remaining = [...pool];
    let valid = true;

    for (const idx of activeIndices) {
      const row = Math.floor(idx / 4);
      const col = idx % 4;
      const forbidden = new Set<ColorKey>();

      if (activeIndices.length > 1) {
        forbidden.add(previous[idx].color.key);
      }
      if (col > 0 && !previous[idx - 1].cleared && assignedColors[idx - 1]) {
        forbidden.add(assignedColors[idx - 1].key);
      }
      if (row > 0 && !previous[idx - 4].cleared && assignedColors[idx - 4]) {
        forbidden.add(assignedColors[idx - 4].key);
      }

      const candidateIndices: number[] = [];
      for (let p = 0; p < remaining.length; p += 1) {
        if (!forbidden.has(remaining[p].key)) {
          candidateIndices.push(p);
        }
      }

      if (candidateIndices.length === 0) {
        valid = false;
        break;
      }

      const pick = candidateIndices[Math.floor(Math.random() * candidateIndices.length)];
      assignedColors[idx] = remaining[pick];
      remaining.splice(pick, 1);
    }

    if (valid) {
      for (const idx of activeIndices) {
        next[idx] = { color: assignedColors[idx], cleared: false, isStar: false };
      }
      return allowStar ? assignStarSlot(next, activeIndices, targetColor) : next;
    }
  }

  // Deterministic fallback if constrained shuffle hits a tight edge case
  for (let k = 0; k < activeIndices.length; k += 1) {
    const idx = activeIndices[k];
    if (k < desiredTargetCount) {
      next[idx] = { color: targetColor, cleared: false, isStar: false };
    } else {
      const fallbackOptions = otherColors.filter((c) => c.key !== previous[idx].color.key);
      next[idx] = {
        color: fallbackOptions[Math.floor(Math.random() * fallbackOptions.length)],
        cleared: false,
        isStar: false,
      };
    }
  }
  return allowStar ? assignStarSlot(next, activeIndices, targetColor) : next;
}

let sharedAudioContext: AudioContext | null = null;

function getSharedAudioContext(): AudioContext | null {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedAudioContext || sharedAudioContext.state === 'closed') {
      sharedAudioContext = new AudioCtx();
    }
    if (sharedAudioContext.state === 'suspended') {
      void sharedAudioContext.resume();
    }
    return sharedAudioContext;
  } catch {
    return null;
  }
}

function playTone(frequency: number, durationMs: number, type: OscillatorType, volume = 0.08) {
  try {
    const ctx = getSharedAudioContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, ctx.currentTime);
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationMs / 1000);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + durationMs / 1000);
  } catch {
    // Ignore audio context restrictions
  }
}

function createStarSchedule(): Set<number> {
  const early = 2 + Math.floor(Math.random() * 4); // ticks 2..5
  const mid = 7 + Math.floor(Math.random() * 5); // ticks 7..11
  const late = 13 + Math.floor(Math.random() * 4); // ticks 13..16
  return new Set([early, mid, late]);
}

export default function App() {
  const [round, setRound] = useState<number>(1);
  const [gameState, setGameState] = useState<GameState>('PLAYING');
  const [timeLeft, setTimeLeft] = useState<number>(ROUND_TIME_SECONDS);
  const [mistakes, setMistakes] = useState<number>(0);
  const [extraLives, setExtraLives] = useState<number>(0);
  const [bonusFlash, setBonusFlash] = useState<boolean>(false);
  const [lossReason, setLossReason] = useState<'mistakes' | 'timeout' | null>(null);
  const [shakeBoard, setShakeBoard] = useState<boolean>(false);

  const targetColor = getTargetColorForRound(round);
  const maxMistakes = MAX_MISTAKES + extraLives;
  const [circles, setCircles] = useState<CircleSlot[]>(() =>
    createInitialBoard(targetColor, false)
  );
  const shakeTimerRef = useRef<number | null>(null);
  const bonusTimerRef = useRef<number | null>(null);
  const colorTickRef = useRef<number>(0);
  const starsSpawnedRef = useRef<number>(0);
  const starScheduleRef = useRef<Set<number>>(createStarSchedule());

  const startRound = useCallback((nextRound: number) => {
    const nextTarget = getTargetColorForRound(nextRound);

    colorTickRef.current = 0;
    starsSpawnedRef.current = 0;
    starScheduleRef.current = createStarSchedule();

    setRound(nextRound);
    setExtraLives(0);
    setCircles(createInitialBoard(nextTarget, false));
    setTimeLeft(ROUND_TIME_SECONDS);
    setMistakes(0);
    setBonusFlash(false);
    setLossReason(null);
    setGameState('PLAYING');
  }, []);

  // Color cycling: starts after 1 second, then changes every 1 second while playing
  useEffect(() => {
    if (gameState !== 'PLAYING') return;

    const runColorTick = () => {
      colorTickRef.current += 1;
      const shouldSpawnStar =
        starsSpawnedRef.current < MAX_EXTRA_LIVES &&
        starScheduleRef.current.has(colorTickRef.current);
      if (shouldSpawnStar) {
        starsSpawnedRef.current += 1;
      }
      setCircles((prev) => createMixedBoard(prev, targetColor, shouldSpawnStar));
    };

    let intervalId: number | null = null;
    const startTimerId = window.setTimeout(() => {
      runColorTick();
      intervalId = window.setInterval(runColorTick, 1000);
    }, 1000);

    return () => {
      window.clearTimeout(startTimerId);
      if (intervalId !== null) {
        window.clearInterval(intervalId);
      }
    };
  }, [gameState, round, targetColor]);

  // 20-second countdown timer
  useEffect(() => {
    if (gameState !== 'PLAYING') return;

    const timerId = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          setLossReason('timeout');
          setGameState('GAME_OVER');
          playTone(180, 260, 'sawtooth');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timerId);
  }, [gameState, round]);

  // Unlock/resume Web Audio on first user interaction so warning tones play reliably
  useEffect(() => {
    const unlockAudio = () => {
      getSharedAudioContext();
    };
    window.addEventListener('pointerdown', unlockAudio, { passive: true });
    window.addEventListener('keydown', unlockAudio, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
  }, []);

  // Warning sound: starts when timer reaches 7 seconds and continues until 0
  const isWarningWindow = gameState === 'PLAYING' && timeLeft <= 7 && timeLeft > 0;
  useEffect(() => {
    if (!isWarningWindow) return;

    let pulseStep = 0;
    const playWarningPulse = () => {
      const freq = pulseStep % 2 === 0 ? 920 : 740;
      playTone(freq, 130, 'triangle', 0.1);
      pulseStep += 1;
    };

    playWarningPulse();
    const warningIntervalId = window.setInterval(playWarningPulse, 500);

    return () => {
      window.clearInterval(warningIntervalId);
    };
  }, [isWarningWindow]);

  useEffect(() => {
    return () => {
      if (shakeTimerRef.current !== null) {
        window.clearTimeout(shakeTimerRef.current);
      }
      if (bonusTimerRef.current !== null) {
        window.clearTimeout(bonusTimerRef.current);
      }
    };
  }, []);

  const handleCircleClick = (index: number) => {
    if (gameState !== 'PLAYING') return;
    const clicked = circles[index];
    if (!clicked || clicked.cleared) return;

    if (clicked.isStar) {
      setCircles((prev) =>
        prev.map((slot, i) => (i === index ? { ...slot, isStar: false } : slot))
      );

      if (extraLives < MAX_EXTRA_LIVES) {
        setExtraLives((prev) => Math.min(MAX_EXTRA_LIVES, prev + 1));
        playTone(1046, 110, 'sine', 0.09);
        window.setTimeout(() => playTone(1318, 140, 'sine', 0.09), 70);
        setBonusFlash(true);
        if (bonusTimerRef.current !== null) {
          window.clearTimeout(bonusTimerRef.current);
        }
        bonusTimerRef.current = window.setTimeout(() => {
          setBonusFlash(false);
        }, 1200);
      }
      return;
    }

    if (clicked.color.key === targetColor.key) {
      playTone(620, 90, 'sine');
      const updated = circles.map((slot, i) =>
        i === index ? { ...slot, cleared: true } : slot
      );
      setCircles(updated);

      const remaining = updated.filter((slot) => !slot.cleared).length;
      if (remaining === 0) {
        setGameState('ROUND_WON');
        playTone(880, 200, 'triangle');
      }
    } else {
      const nextMistakes = mistakes + 1;
      setMistakes(nextMistakes);
      playTone(210, 140, 'square');

      setShakeBoard(true);
      if (shakeTimerRef.current !== null) {
        window.clearTimeout(shakeTimerRef.current);
      }
      shakeTimerRef.current = window.setTimeout(() => {
        setShakeBoard(false);
      }, 220);

      if (nextMistakes >= maxMistakes) {
        setLossReason('mistakes');
        setGameState('GAME_OVER');
      }
    }
  };

  const clearedCount = circles.filter((c) => c.cleared).length;

  return (
    <main
      className="flex items-center justify-center w-screen h-screen bg-black"
      aria-label="PopMee color game"
    >
      <div
        className={`relative w-[264px] h-[416px] bg-white rounded-[32px] px-5 pb-4 flex flex-col transition-transform duration-150 ${
          shakeBoard ? 'translate-x-1' : 'translate-x-0'
        }`}
        aria-label="PopMee game board"
      >
        <header className="h-44 flex flex-col items-center justify-start pt-5">
          <div className="w-full px-1 flex items-center justify-between text-xs font-medium text-neutral-600 tabular-nums">
            <button
              type="button"
              disabled={gameState === 'ROUND_WON' || gameState === 'GAME_OVER'}
              onClick={() =>
                setGameState((prev) => (prev === 'PLAYING' ? 'PAUSED' : 'PLAYING'))
              }
              aria-label={gameState === 'PAUSED' ? 'Resume game' : 'Pause game'}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-neutral-100 text-neutral-800 hover:bg-neutral-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 disabled:pointer-events-none focus-visible:outline-2 focus-visible:outline-neutral-900"
            >
              {gameState === 'PAUSED' ? (
                <>
                  <Play className="w-3 h-3" aria-hidden="true" />
                  <span>Resume</span>
                </>
              ) : (
                <>
                  <Pause className="w-3 h-3" aria-hidden="true" />
                  <span>Pause</span>
                </>
              )}
            </button>
            <span className="whitespace-nowrap shrink-0">
              Mistakes {mistakes}/{maxMistakes}
            </span>
          </div>
          <h1
            className={`mt-2.5 text-4xl font-extrabold tracking-wide select-none transition-colors duration-300 ${targetColor.textClass}`}
          >
            POPMEE
          </h1>
          <div
            aria-label="Time remaining"
            className={`mt-1 text-2xl font-bold tabular-nums leading-tight ${
              timeLeft <= 7 && gameState === 'PLAYING' ? 'text-red-600' : 'text-neutral-900'
            }`}
          >
            {timeLeft}s
          </div>
          <p className="mt-1 text-xs text-neutral-500 tabular-nums">
            {bonusFlash ? (
              <span className="font-semibold text-emerald-600">+1 Extra Life</span>
            ) : (
              <span>
                Tap {targetColor.name.toLowerCase()} ({16 - clearedCount} left)
              </span>
            )}
          </p>
        </header>

        <div
          className="flex-1 grid grid-cols-4 grid-rows-4 place-items-center"
          aria-label="4 by 4 grid of colored circles"
        >
          {circles.map((slot, index) => (
            <button
              key={index}
              type="button"
              disabled={slot.cleared || gameState !== 'PLAYING'}
              onClick={() => handleCircleClick(index)}
              aria-label={
                slot.cleared
                  ? 'Cleared circle'
                  : slot.isStar
                    ? `${slot.color.name} star extra life`
                    : `${slot.color.name} circle`
              }
              className={`w-11 h-11 flex items-center justify-center transition-all duration-500 ease-in-out motion-reduce:duration-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900 ${
                slot.isStar ? 'rounded-none bg-transparent' : `rounded-full ${slot.color.bgClass}`
              } ${
                slot.cleared
                  ? 'opacity-0 scale-50 pointer-events-none'
                  : 'opacity-100 scale-100 cursor-pointer hover:scale-95 active:scale-90'
              }`}
            >
              {slot.isStar && (
                <Star
                  className={`w-11 h-11 fill-current ${slot.color.textClass} transition-transform duration-300 scale-105`}
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
              )}
            </button>
          ))}
        </div>

        {gameState !== 'PLAYING' && (
          <div
            className="absolute inset-0 rounded-[32px] bg-white/95 px-6 flex flex-col items-center justify-center text-center"
            role="dialog"
            aria-modal="true"
            aria-label={
              gameState === 'PAUSED'
                ? 'Game paused'
                : gameState === 'ROUND_WON'
                  ? 'Round cleared'
                  : 'Game over'
            }
          >
            {gameState === 'PAUSED' ? (
              <>
                <h2 className="text-2xl font-bold text-neutral-900">
                  Paused
                </h2>
                <p className="mt-2 text-xs text-neutral-600 tabular-nums">
                  {timeLeft}s remaining · {16 - clearedCount} circles left
                </p>
                <div className="mt-6 flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setGameState('PLAYING')}
                    className="px-4 py-2.5 rounded-lg bg-neutral-900 text-white text-xs font-semibold hover:bg-neutral-800 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900"
                  >
                    Resume
                  </button>
                  <button
                    type="button"
                    onClick={() => startRound(1)}
                    className="px-4 py-2.5 rounded-lg bg-neutral-100 text-neutral-800 text-xs font-semibold hover:bg-neutral-200 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900"
                  >
                    Restart
                  </button>
                </div>
              </>
            ) : gameState === 'ROUND_WON' ? (
              <>
                <h2 className="text-2xl font-bold text-neutral-900">
                  You Win!
                </h2>
                <p className="mt-2 text-xs text-neutral-600 tabular-nums">
                  Cleared all 16 circles in {ROUND_TIME_SECONDS - timeLeft}s · {mistakes} mistake{mistakes === 1 ? '' : 's'}
                </p>
                <button
                  type="button"
                  onClick={() => startRound(round + 1)}
                  className="mt-6 px-5 py-2.5 rounded-lg bg-neutral-900 text-white text-xs font-semibold hover:bg-neutral-800 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900"
                >
                  Next Round
                </button>
              </>
            ) : (
              <>
                <h2 className="text-2xl font-bold text-neutral-900">
                  Game Over
                </h2>
                <p className="mt-2 text-xs text-neutral-600 tabular-nums">
                  {lossReason === 'timeout'
                    ? `Time ran out · ${clearedCount}/16 cleared`
                    : `${maxMistakes} wrong color clicks · ${clearedCount}/16 cleared`}
                </p>
                <button
                  type="button"
                  onClick={() => startRound(1)}
                  className="mt-6 px-5 py-2.5 rounded-lg bg-neutral-900 text-white text-xs font-semibold hover:bg-neutral-800 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900"
                >
                  Play Again
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
