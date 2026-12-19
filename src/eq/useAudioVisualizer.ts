import { useCallback, useEffect, useRef, useState } from 'react';
import { STANDARD_FREQUENCIES, VISUALIZER_STATUS_TEXT } from './constants';
import { clamp } from './math';

export interface VisualizerController {
  levelsRef: React.MutableRefObject<Float32Array>;
  active: boolean;
  statusText: string;
  start: () => Promise<void>;
  stop: () => void;
  markPermissionDenied: () => void;
}

export function useAudioVisualizer(
  gainsDb: readonly number[],
  enabled: boolean,
): VisualizerController {
  const levelsRef = useRef<Float32Array>(
    new Float32Array(STANDARD_FREQUENCIES.length),
  );
  const [active, setActive] = useState(false);
  const [statusText, setStatusText] = useState<string>(
    VISUALIZER_STATUS_TEXT.waiting,
  );

  const audioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const filtersRef = useRef<BiquadFilterNode[]>([]);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const activeRef = useRef(false);

  const stop = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (sourceRef.current) {
      try {
        sourceRef.current.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      sourceRef.current = null;
    }
    filtersRef.current.forEach((filter) => {
      try {
        filter.disconnect();
      } catch {
        // Ignore disconnect errors
      }
    });
    filtersRef.current = [];
    if (analyserRef.current) {
      try {
        analyserRef.current.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      analyserRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    levelsRef.current = new Float32Array(STANDARD_FREQUENCIES.length);
    activeRef.current = false;
    setActive(false);
  }, []);

  const markPermissionDenied = useCallback(() => {
    stop();
    setStatusText(VISUALIZER_STATUS_TEXT.denied);
  }, [stop]);

  const start = useCallback(async () => {
    if (activeRef.current) return;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;

    if (!AudioCtx || !navigator.mediaDevices?.getUserMedia) {
      setStatusText(VISUALIZER_STATUS_TEXT.unsupported);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
      streamRef.current = stream;

      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      audioCtxRef.current = ctx;

      const source = ctx.createMediaStreamSource(stream);
      sourceRef.current = source;

      const filters: BiquadFilterNode[] = STANDARD_FREQUENCIES.map(
        (freq, index) => {
          const filter = ctx.createBiquadFilter();
          filter.type = 'peaking';
          filter.frequency.value = freq;
          filter.Q.value = 2.2;
          filter.gain.value = enabled ? (gainsDb[index] ?? 0) : 0;
          return filter;
        },
      );
      filtersRef.current = filters;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0.72;
      analyserRef.current = analyser;

      // Connect source -> 15 peaking EQ filters -> analyser (never to destination to prevent feedback)
      let current: AudioNode = source;
      for (const filter of filters) {
        current.connect(filter);
        current = filter;
      }
      current.connect(analyser);

      const bins = new Uint8Array(analyser.frequencyBinCount);
      const sampleRate = ctx.sampleRate;
      const fftSize = analyser.fftSize;

      const tick = () => {
        if (!analyserRef.current) return;
        analyserRef.current.getByteFrequencyData(bins);
        const nextLevels = levelsRef.current;
        for (let i = 0; i < STANDARD_FREQUENCIES.length; i++) {
          const freq = STANDARD_FREQUENCIES[i];
          const bin = clamp(
            Math.floor((freq * fftSize) / sampleRate),
            1,
            Math.max(1, bins.length - 1),
          );
          // Average narrow neighborhood for low-frequency stability
          const prev = bins[Math.max(0, bin - 1)] ?? 0;
          const mid = bins[bin] ?? 0;
          const next = bins[Math.min(bins.length - 1, bin + 1)] ?? 0;
          const magnitude = (prev * 0.25 + mid * 0.5 + next * 0.25) / 255;
          nextLevels[i] = clamp(magnitude, 0, 1);
        }
        rafRef.current = window.requestAnimationFrame(tick);
      };

      activeRef.current = true;
      setActive(true);
      setStatusText(VISUALIZER_STATUS_TEXT.active);
      rafRef.current = window.requestAnimationFrame(tick);
    } catch (error) {
      stop();
      const name = error instanceof DOMException ? error.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setStatusText(VISUALIZER_STATUS_TEXT.denied);
      } else {
        setStatusText(VISUALIZER_STATUS_TEXT.unsupported);
      }
    }
  }, [enabled, gainsDb, stop]);

  // Synchronize live 15-band Web Audio filter gains whenever EQ state changes
  useEffect(() => {
    const ctx = audioCtxRef.current;
    const filters = filtersRef.current;
    if (!ctx || filters.length === 0) return;
    const now = ctx.currentTime;
    filters.forEach((filter, index) => {
      const target = enabled ? (gainsDb[index] ?? 0) : 0;
      filter.gain.setTargetAtTime(target, now, 0.015);
    });
  }, [gainsDb, enabled]);

  // Clean up audio graph and microphone tracks on unmount
  useEffect(() => {
    return () => {
      stop();
    };
  }, [stop]);

  return {
    levelsRef,
    active,
    statusText,
    start,
    stop,
    markPermissionDenied,
  };
}
