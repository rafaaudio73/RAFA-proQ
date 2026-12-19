import { useCallback, useEffect, useRef, useState } from 'react';
import {
  MAX_DB,
  MAX_HISTORY,
  MIN_DB,
  PRESET_GAINS,
  REFERENCE_FREQUENCIES,
  STANDARD_FREQUENCIES,
  STORAGE_KEYS,
  type PresetName,
  type Slot,
} from './constants';
import { arraysEqual, clamp, interpolateValues } from './math';

function loadInitialGains(): number[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.gains);
    if (!raw) return STANDARD_FREQUENCIES.map(() => 0);
    const saved = raw
      .split(',')
      .map((item) => Number.parseInt(item, 10))
      .filter((n) => !Number.isNaN(n));

    if (saved.length === STANDARD_FREQUENCIES.length) {
      return STANDARD_FREQUENCIES.map((_, index) =>
        clamp(saved[index] ?? 0, MIN_DB, MAX_DB),
      );
    }

    const legacy =
      saved.length >= 5
        ? saved.slice(0, 5).map((v) => clamp(v, MIN_DB, MAX_DB))
        : REFERENCE_FREQUENCIES.map(() => 0);

    return STANDARD_FREQUENCIES.map((freq) =>
      interpolateValues(freq, REFERENCE_FREQUENCIES, legacy),
    );
  } catch {
    return STANDARD_FREQUENCIES.map(() => 0);
  }
}

function loadInitialEnabled(): boolean {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.enabled);
    if (raw === null) return true;
    return raw === 'true';
  } catch {
    return true;
  }
}

function saveGains(gains: number[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEYS.gains, gains.join(','));
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

function saveEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(STORAGE_KEYS.enabled, String(enabled));
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

function supportsWebAudio(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(
    window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext,
  );
}

function buildStatus(available: boolean, enabled: boolean, bandCount: number): string {
  if (!available) {
    return 'Output-mix tidak didukung browser ini: Web Audio API tidak tersedia.';
  }
  if (enabled) {
    return `Equalizer Web Audio aktif • 15-band interface • perangkat menyediakan ${bandCount} band.`;
  }
  return 'Equalizer output-mix tersedia, tetapi sedang di-bypass.';
}

export interface EqEngineState {
  frequenciesHz: readonly number[];
  gainsDb: number[];
  deviceBandCount: number;
  minDb: number;
  maxDb: number;
  enabled: boolean;
  available: boolean;
  status: string;
  activeSlot: Slot;
  canUndo: boolean;
  canRedo: boolean;
  beginEdit: () => void;
  setGain: (index: number, gainDb: number) => void;
  endEdit: () => void;
  setEnabled: (value: boolean) => void;
  toggleSlot: () => void;
  undo: () => void;
  redo: () => void;
  applyPreset: (name: PresetName) => void;
}

export function useEqEngine(): EqEngineState {
  const [available] = useState<boolean>(() => supportsWebAudio());
  const deviceBandCount = available ? STANDARD_FREQUENCIES.length : 0;

  const [gainsDb, setGainsDb] = useState<number[]>(() => loadInitialGains());
  const [enabled, setEnabledState] = useState<boolean>(() =>
    available ? loadInitialEnabled() : false,
  );
  const [activeSlot, setActiveSlot] = useState<Slot>('A');
  const [status, setStatus] = useState<string>(() =>
    buildStatus(available, available ? loadInitialEnabled() : false, deviceBandCount),
  );
  const [historyMeta, setHistoryMeta] = useState<{ index: number; length: number }>(() => ({
    index: 0,
    length: 1,
  }));

  const gainsRef = useRef<number[]>(gainsDb);
  gainsRef.current = gainsDb;

  const historyRef = useRef<number[][]>([gainsDb.slice()]);
  const historyIndexRef = useRef<number>(0);
  const editStartRef = useRef<number[] | null>(null);
  const aSnapshotRef = useRef<number[] | null>(null);
  const bSnapshotRef = useRef<number[] | null>(null);
  const activeSlotRef = useRef<Slot>(activeSlot);
  activeSlotRef.current = activeSlot;

  const remember = useCallback((snapshot: number[]) => {
    const history = historyRef.current;
    const currentIndex = historyIndexRef.current;
    if (
      currentIndex >= 0 &&
      history[currentIndex] &&
      arraysEqual(history[currentIndex], snapshot)
    ) {
      return;
    }
    while (history.length - 1 > historyIndexRef.current) {
      history.pop();
    }
    history.push(snapshot.slice());
    if (history.length > MAX_HISTORY) {
      history.shift();
    }
    historyIndexRef.current = history.length - 1;
    setHistoryMeta({ index: historyIndexRef.current, length: history.length });
  }, []);

  const beginEdit = useCallback(() => {
    if (!available) return;
    editStartRef.current = gainsRef.current.slice();
  }, [available]);

  const setGain = useCallback(
    (index: number, gainDb: number) => {
      if (!available || index < 0 || index >= STANDARD_FREQUENCIES.length) return;
      const bounded = clamp(Math.trunc(gainDb), MIN_DB, MAX_DB);
      setGainsDb((prev) => {
        if (prev[index] === bounded) return prev;
        const next = prev.slice();
        next[index] = bounded;
        gainsRef.current = next;
        return next;
      });
    },
    [available],
  );

  const endEdit = useCallback(() => {
    const before = editStartRef.current;
    editStartRef.current = null;
    if (before && !arraysEqual(before, gainsRef.current)) {
      remember(before);
      remember(gainsRef.current);
      saveGains(gainsRef.current);
    }
  }, [remember]);

  const setEnabled = useCallback(
    (value: boolean) => {
      if (!available) return;
      setEnabledState(value);
      saveEnabled(value);
      setStatus(
        value
          ? 'Equalizer Web Audio aktif.'
          : 'Equalizer di-bypass.',
      );
    },
    [available],
  );

  const toggleSlot = useCallback(() => {
    if (!available) return;
    const current = gainsRef.current.slice();
    if (activeSlotRef.current === 'A') {
      aSnapshotRef.current = current;
      const next = (bSnapshotRef.current ?? current).slice();
      gainsRef.current = next;
      setGainsDb(next);
      activeSlotRef.current = 'B';
      setActiveSlot('B');
      saveGains(next);
    } else {
      bSnapshotRef.current = current;
      const next = (aSnapshotRef.current ?? current).slice();
      gainsRef.current = next;
      setGainsDb(next);
      activeSlotRef.current = 'A';
      setActiveSlot('A');
      saveGains(next);
    }
  }, [available]);

  const moveHistory = useCallback(
    (direction: -1 | 1) => {
      if (!available) return;
      const nextIndex = historyIndexRef.current + direction;
      if (nextIndex < 0 || nextIndex >= historyRef.current.length) return;
      historyIndexRef.current = nextIndex;
      const snapshot = historyRef.current[nextIndex].slice();
      gainsRef.current = snapshot;
      setGainsDb(snapshot);
      saveGains(snapshot);
      setHistoryMeta({ index: nextIndex, length: historyRef.current.length });
    },
    [available],
  );

  const undo = useCallback(() => moveHistory(-1), [moveHistory]);
  const redo = useCallback(() => moveHistory(1), [moveHistory]);

  const applyPreset = useCallback(
    (name: PresetName) => {
      if (!available) return;
      const before = gainsRef.current.slice();
      const reference = PRESET_GAINS[name] ?? PRESET_GAINS.Flat;
      const next = reference.map((v) => clamp(v, MIN_DB, MAX_DB));
      if (!arraysEqual(before, next)) {
        gainsRef.current = next;
        setGainsDb(next);
        remember(before);
        remember(next);
        saveGains(next);
      }
    },
    [available, remember],
  );

  useEffect(() => {
    setStatus(buildStatus(available, enabled, deviceBandCount));
  }, [available, enabled, deviceBandCount]);

  return {
    frequenciesHz: STANDARD_FREQUENCIES,
    gainsDb,
    deviceBandCount,
    minDb: MIN_DB,
    maxDb: MAX_DB,
    enabled,
    available,
    status,
    activeSlot,
    canUndo: historyMeta.index > 0,
    canRedo: historyMeta.index < historyMeta.length - 1,
    beginEdit,
    setGain,
    endEdit,
    setEnabled,
    toggleSlot,
    undo,
    redo,
    applyPreset,
  };
}
