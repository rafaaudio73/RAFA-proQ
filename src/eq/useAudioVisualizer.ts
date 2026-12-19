import { useCallback, useEffect, useRef, useState } from 'react';
import {
  SPECTRUM_BAR_COUNT,
  STANDARD_FREQUENCIES,
  VISUALIZER_STATUS_TEXT,
  type SpectrumSourceMode,
} from './constants';
import { clamp } from './math';

export interface VisualizerController {
  levelsRef: React.MutableRefObject<Float32Array>;
  peaksRef: React.MutableRefObject<Float32Array>;
  peakDbRef: React.MutableRefObject<number>;
  active: boolean;
  sourceMode: SpectrumSourceMode;
  statusText: string;
  fileName: string | null;
  isPaused: boolean;
  startMic: () => Promise<void>;
  startSystemOutput: () => Promise<void>;
  startTestAudio: () => Promise<void>;
  startAudioFile: (file: File) => Promise<void>;
  toggleFilePause: () => Promise<void>;
  stop: () => void;
  markPermissionDenied: () => void;
}

function getAudioContextClass(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext ||
    null
  );
}

/**
 * Create a warm, musical harmonic + filtered pink noise audio graph
 * so users can hear the 15-band EQ and see a rich full-spectrum output live.
 */
function buildTestAudioNodes(ctx: AudioContext): {
  outputNode: GainNode;
  cleanup: () => void;
} {
  const master = ctx.createGain();
  master.gain.value = 0.14;

  // Pink noise buffer (3 seconds looped) for smooth full-spectrum energy
  const noiseLength = ctx.sampleRate * 3;
  const noiseBuffer = ctx.createBuffer(1, noiseLength, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
  for (let i = 0; i < noiseLength; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.96900 * b2 + white * 0.153852;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.016898;
    data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
    b6 = white * 0.115926;
  }

  const noiseSource = ctx.createBufferSource();
  noiseSource.buffer = noiseBuffer;
  noiseSource.loop = true;

  const noiseGain = ctx.createGain();
  noiseGain.gain.value = 0.55;
  noiseSource.connect(noiseGain);
  noiseGain.connect(master);

  // Subtle pulsed low/mid/high harmonic chord for rhythmic movement
  const chordFreqs = [65.41, 130.81, 196.0, 261.63, 392.0, 523.25, 783.99];
  const oscillators: OscillatorNode[] = [];
  const oscGains: GainNode[] = [];

  chordFreqs.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    osc.type = idx < 2 ? 'sawtooth' : 'triangle';
    osc.frequency.value = freq;

    const oscFilter = ctx.createBiquadFilter();
    oscFilter.type = 'lowpass';
    oscFilter.frequency.value = 1800 + idx * 900;

    const oscGain = ctx.createGain();
    oscGain.gain.value = idx < 2 ? 0.09 : 0.045;

    // Gentle rhythmic modulation so bars dance naturally in real time
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.35 + idx * 0.22;
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = idx < 2 ? 0.07 : 0.032;

    lfo.connect(lfoDepth);
    lfoDepth.connect(oscGain.gain);

    osc.connect(oscFilter);
    oscFilter.connect(oscGain);
    oscGain.connect(master);

    osc.start();
    lfo.start();
    oscillators.push(osc, lfo);
    oscGains.push(oscGain);
  });

  // Gentle kick-like sub pulse for low-end energy
  const subOsc = ctx.createOscillator();
  subOsc.type = 'sine';
  subOsc.frequency.value = 55;
  const subGain = ctx.createGain();
  subGain.gain.value = 0;
  subOsc.connect(subGain);
  subGain.connect(master);
  subOsc.start();

  const pulseInterval = window.setInterval(() => {
    if (ctx.state !== 'running') return;
    const t = ctx.currentTime;
    subOsc.frequency.cancelScheduledValues(t);
    subOsc.frequency.setValueAtTime(110, t);
    subOsc.frequency.exponentialRampToValueAtTime(42, t + 0.16);
    subGain.gain.cancelScheduledValues(t);
    subGain.gain.setValueAtTime(0.001, t);
    subGain.gain.linearRampToValueAtTime(0.45, t + 0.015);
    subGain.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
  }, 540);

  noiseSource.start();

  return {
    outputNode: master,
    cleanup: () => {
      window.clearInterval(pulseInterval);
      try {
        noiseSource.stop();
        noiseSource.disconnect();
      } catch {
        // Ignore already-stopped nodes
      }
      oscillators.forEach((osc) => {
        try {
          osc.stop();
          osc.disconnect();
        } catch {
          // Ignore already-stopped nodes
        }
      });
      oscGains.forEach((g) => {
        try {
          g.disconnect();
        } catch {
          // Ignore disconnect errors
        }
      });
      try {
        subOsc.stop();
        subOsc.disconnect();
        subGain.disconnect();
        noiseGain.disconnect();
        master.disconnect();
      } catch {
        // Ignore disconnect errors
      }
    },
  };
}

/**
 * Precompute logarithmic frequency bin ranges for SPECTRUM_BAR_COUNT bars (20 Hz -> 20 kHz).
 */
function buildLogBandRanges(sampleRate: number, fftSize: number) {
  const maxBin = Math.floor(fftSize / 2) - 1;
  const nyquist = sampleRate / 2;
  const minFreq = 20;
  const maxFreq = Math.min(20000, nyquist);
  const logSpan = Math.log(maxFreq / minFreq);

  const ranges: Array<{ startBin: number; endBin: number }> = [];
  for (let i = 0; i < SPECTRUM_BAR_COUNT; i++) {
    const fLow = minFreq * Math.exp((i / SPECTRUM_BAR_COUNT) * logSpan);
    const fHigh = minFreq * Math.exp(((i + 1) / SPECTRUM_BAR_COUNT) * logSpan);
    const startBin = clamp(Math.floor((fLow * fftSize) / sampleRate), 1, maxBin);
    const endBin = clamp(Math.ceil((fHigh * fftSize) / sampleRate), startBin, maxBin);
    ranges.push({ startBin, endBin });
  }
  return ranges;
}

export function useAudioVisualizer(
  gainsDb: readonly number[],
  enabled: boolean,
): VisualizerController {
  const levelsRef = useRef<Float32Array>(new Float32Array(SPECTRUM_BAR_COUNT));
  const peaksRef = useRef<Float32Array>(new Float32Array(SPECTRUM_BAR_COUNT));
  const peakDbRef = useRef<number>(-96);

  const [active, setActive] = useState(false);
  const [sourceMode, setSourceMode] = useState<SpectrumSourceMode>('none');
  const [statusText, setStatusText] = useState<string>(
    VISUALIZER_STATUS_TEXT.waiting,
  );
  const [fileName, setFileName] = useState<string | null>(null);
  const [isPaused, setIsPaused] = useState(false);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const sourceNodeRef = useRef<AudioNode | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const customCleanupRef = useRef<(() => void) | null>(null);
  const filtersRef = useRef<BiquadFilterNode[]>([]);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const gainsRef = useRef<readonly number[]>(gainsDb);
  const enabledRef = useRef<boolean>(enabled);

  gainsRef.current = gainsDb;
  enabledRef.current = enabled;

  const stop = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (customCleanupRef.current) {
      customCleanupRef.current();
      customCleanupRef.current = null;
    }
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current.src = '';
      audioElRef.current = null;
    }
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      sourceNodeRef.current = null;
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

    levelsRef.current.fill(0);
    peaksRef.current.fill(0);
    peakDbRef.current = -96;
    setActive(false);
    setSourceMode('none');
    setFileName(null);
    setIsPaused(false);
    setStatusText(VISUALIZER_STATUS_TEXT.waiting);
  }, []);

  const connectPipelineAndStartLoop = useCallback(
    (
      ctx: AudioContext,
      source: AudioNode,
      routeToSpeakers: boolean,
      mode: SpectrumSourceMode,
      label: string,
    ) => {
      sourceNodeRef.current = source;

      const filters: BiquadFilterNode[] = STANDARD_FREQUENCIES.map(
        (freq, index) => {
          const filter = ctx.createBiquadFilter();
          filter.type = 'peaking';
          filter.frequency.value = freq;
          filter.Q.value = 2.2;
          filter.gain.value = enabledRef.current
            ? (gainsRef.current[index] ?? 0)
            : 0;
          return filter;
        },
      );
      filtersRef.current = filters;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0.72;
      analyser.minDecibels = -85;
      analyser.maxDecibels = -10;
      analyserRef.current = analyser;

      // source -> 15 peaking EQ filters -> analyser (-> speakers only for file/test audio)
      let current: AudioNode = source;
      for (const filter of filters) {
        current.connect(filter);
        current = filter;
      }
      current.connect(analyser);
      if (routeToSpeakers) {
        analyser.connect(ctx.destination);
      }

      const bins = new Uint8Array(analyser.frequencyBinCount);
      const timeDomain = new Float32Array(analyser.fftSize);
      const bandRanges = buildLogBandRanges(ctx.sampleRate, analyser.fftSize);

      const tick = () => {
        if (!analyserRef.current) return;
        analyserRef.current.getByteFrequencyData(bins);
        analyserRef.current.getFloatTimeDomainData(timeDomain);

        let maxAbs = 0;
        for (let i = 0; i < timeDomain.length; i++) {
          const a = Math.abs(timeDomain[i]);
          if (a > maxAbs) maxAbs = a;
        }
        const instantDb = maxAbs > 0.0001 ? 20 * Math.log10(maxAbs) : -96;
        peakDbRef.current =
          instantDb > peakDbRef.current
            ? instantDb
            : peakDbRef.current - 0.35;

        const levels = levelsRef.current;
        const peaks = peaksRef.current;
        for (let i = 0; i < SPECTRUM_BAR_COUNT; i++) {
          const { startBin, endBin } = bandRanges[i];
          let sum = 0;
          let maxVal = 0;
          const count = endBin - startBin + 1;
          for (let b = startBin; b <= endBin; b++) {
            const v = bins[b] ?? 0;
            sum += v;
            if (v > maxVal) maxVal = v;
          }
          // Blend max & average for crisp peaks and smooth body
          const avg = sum / count;
          const blended = (maxVal * 0.6 + avg * 0.4) / 255;
          // Gentle high-frequency tilt so treble stays visually lively
          const tilt = 1 + (i / SPECTRUM_BAR_COUNT) * 0.28;
          const target = clamp(blended * tilt, 0, 1);

          // Fast attack, smooth release
          const prev = levels[i];
          levels[i] =
            target > prev
              ? prev + (target - prev) * 0.55
              : prev + (target - prev) * 0.16;

          // Peak-hold cap with slow decay
          if (levels[i] >= peaks[i]) {
            peaks[i] = levels[i];
          } else {
            peaks[i] = Math.max(0, peaks[i] - 0.0075);
          }
        }

        rafRef.current = window.requestAnimationFrame(tick);
      };

      setActive(true);
      setSourceMode(mode);
      setStatusText(label);
      rafRef.current = window.requestAnimationFrame(tick);
    },
    [],
  );

  const markPermissionDenied = useCallback(() => {
    stop();
    setStatusText(VISUALIZER_STATUS_TEXT.denied);
  }, [stop]);

  const startMic = useCallback(async () => {
    stop();
    const AudioCtx = getAudioContextClass();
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
      if (ctx.state === 'suspended') await ctx.resume();
      audioCtxRef.current = ctx;

      const source = ctx.createMediaStreamSource(stream);
      connectPipelineAndStartLoop(
        ctx,
        source,
        false,
        'mic',
        VISUALIZER_STATUS_TEXT.activeMic,
      );
    } catch (error) {
      stop();
      const name = error instanceof DOMException ? error.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setStatusText(VISUALIZER_STATUS_TEXT.denied);
      } else {
        setStatusText(VISUALIZER_STATUS_TEXT.unsupported);
      }
    }
  }, [connectPipelineAndStartLoop, stop]);

  const startSystemOutput = useCallback(async () => {
    stop();
    const AudioCtx = getAudioContextClass();
    if (!AudioCtx || !navigator.mediaDevices?.getDisplayMedia) {
      setStatusText(VISUALIZER_STATUS_TEXT.unsupported);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
        video: true,
      });

      const audioTracks = stream.getAudioTracks();
      if (audioTracks.length === 0) {
        stream.getTracks().forEach((t) => t.stop());
        setStatusText(VISUALIZER_STATUS_TEXT.outputDenied);
        return;
      }

      // Stop video track immediately since we only need audio output spectrum
      stream.getVideoTracks().forEach((t) => t.stop());
      const audioOnlyStream = new MediaStream(audioTracks);
      streamRef.current = audioOnlyStream;

      audioTracks[0].addEventListener('ended', () => {
        stop();
      });

      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') await ctx.resume();
      audioCtxRef.current = ctx;

      const source = ctx.createMediaStreamSource(audioOnlyStream);
      connectPipelineAndStartLoop(
        ctx,
        source,
        false,
        'output',
        VISUALIZER_STATUS_TEXT.activeOutput,
      );
    } catch (error) {
      stop();
      const name = error instanceof DOMException ? error.name : '';
      if (name === 'NotAllowedError' || name === 'AbortError') {
        setStatusText(VISUALIZER_STATUS_TEXT.outputDenied);
      } else {
        setStatusText(VISUALIZER_STATUS_TEXT.unsupported);
      }
    }
  }, [connectPipelineAndStartLoop, stop]);

  const startTestAudio = useCallback(async () => {
    stop();
    const AudioCtx = getAudioContextClass();
    if (!AudioCtx) {
      setStatusText(VISUALIZER_STATUS_TEXT.unsupported);
      return;
    }

    try {
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') await ctx.resume();
      audioCtxRef.current = ctx;

      const { outputNode, cleanup } = buildTestAudioNodes(ctx);
      customCleanupRef.current = cleanup;

      connectPipelineAndStartLoop(
        ctx,
        outputNode,
        true,
        'tone',
        VISUALIZER_STATUS_TEXT.activeTone,
      );
    } catch {
      stop();
      setStatusText(VISUALIZER_STATUS_TEXT.unsupported);
    }
  }, [connectPipelineAndStartLoop, stop]);

  const startAudioFile = useCallback(
    async (file: File) => {
      stop();
      const AudioCtx = getAudioContextClass();
      if (!AudioCtx) {
        setStatusText(VISUALIZER_STATUS_TEXT.unsupported);
        return;
      }

      try {
        const ctx = new AudioCtx();
        if (ctx.state === 'suspended') await ctx.resume();
        audioCtxRef.current = ctx;

        const url = URL.createObjectURL(file);
        objectUrlRef.current = url;

        const audio = new Audio(url);
        audio.crossOrigin = 'anonymous';
        audio.loop = true;
        audioElRef.current = audio;

        const source = ctx.createMediaElementSource(audio);
        setFileName(file.name);
        setIsPaused(false);

        const shortName =
          file.name.length > 28 ? `${file.name.slice(0, 25)}…` : file.name;

        connectPipelineAndStartLoop(
          ctx,
          source,
          true,
          'file',
          `LIVE AUDIO OUTPUT • ${shortName.toUpperCase()}`,
        );

        await audio.play();
      } catch {
        stop();
        setStatusText(VISUALIZER_STATUS_TEXT.unsupported);
      }
    },
    [connectPipelineAndStartLoop, stop],
  );

  const toggleFilePause = useCallback(async () => {
    const audio = audioElRef.current;
    const ctx = audioCtxRef.current;
    if (!audio || !ctx) return;
    if (audio.paused) {
      if (ctx.state === 'suspended') await ctx.resume();
      await audio.play();
      setIsPaused(false);
    } else {
      audio.pause();
      setIsPaused(true);
    }
  }, []);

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

  // Clean up audio graph on unmount
  useEffect(() => {
    return () => {
      stop();
    };
  }, [stop]);

  return {
    levelsRef,
    peaksRef,
    peakDbRef,
    active,
    sourceMode,
    statusText,
    fileName,
    isPaused,
    startMic,
    startSystemOutput,
    startTestAudio,
    startAudioFile,
    toggleFilePause,
    stop,
    markPermissionDenied,
  };
}
