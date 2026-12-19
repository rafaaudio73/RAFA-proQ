import { useCallback, useEffect, useRef } from 'react';
import {
  EQ_COLORS,
  GRID_DB_LABELS,
  GRID_HZ_LABELS,
  MAX_DB,
  MIN_DB,
  SPECTRUM_BAR_COUNT,
} from '../eq/constants';
import {
  clamp,
  formatAxisFrequency,
  formatFrequency,
  frequencyToRatio,
  responseAt,
} from '../eq/math';

interface EqGraphCanvasProps {
  frequenciesHz: readonly number[];
  gainsDb: readonly number[];
  selected: number;
  enabled: boolean;
  available: boolean;
  deviceBandCount: number;
  minDb: number;
  maxDb: number;
  visualizerLevelsRef: React.MutableRefObject<Float32Array>;
  visualizerPeaksRef: React.MutableRefObject<Float32Array>;
  peakDbRef: React.MutableRefObject<number>;
  visualizerActive: boolean;
  visualizerStatus: string;
  onSelectBand: (index: number) => void;
  onBeginEdit: () => void;
  onChangeGain: (index: number, gainDb: number) => void;
  onEndEdit: () => void;
  onVisualizerClick: () => void;
}

const SPECTRUM_STOPS: Array<{ t: number; h: number; s: number; l: number }> = [
  { t: 0.0, h: 270, s: 88, l: 64 }, // Violet (Sub)
  { t: 0.14, h: 222, s: 92, l: 62 }, // Royal Blue (Bass)
  { t: 0.28, h: 192, s: 92, l: 58 }, // Cyan
  { t: 0.42, h: 165, s: 78, l: 58 }, // Teal
  { t: 0.56, h: 122, s: 72, l: 58 }, // Emerald / Green
  { t: 0.7, h: 52, s: 94, l: 60 }, // Yellow / Amber
  { t: 0.82, h: 26, s: 95, l: 60 }, // Orange
  { t: 0.92, h: 348, s: 90, l: 62 }, // Rose
  { t: 1.0, h: 304, s: 84, l: 66 }, // Magenta (Air)
];

function getSpectrumHsl(ratio: number): { h: number; s: number; l: number } {
  const t = clamp(ratio, 0, 1);
  for (let i = 0; i < SPECTRUM_STOPS.length - 1; i++) {
    const a = SPECTRUM_STOPS[i];
    const b = SPECTRUM_STOPS[i + 1];
    if (t <= b.t) {
      const local = (t - a.t) / Math.max(b.t - a.t, 0.0001);
      // Shortest-arc hue interpolation
      let dh = b.h - a.h;
      if (dh > 180) dh -= 360;
      if (dh < -180) dh += 360;
      const h = (a.h + dh * local + 360) % 360;
      const s = a.s + (b.s - a.s) * local;
      const l = a.l + (b.l - a.l) * local;
      return { h, s, l };
    }
  }
  const last = SPECTRUM_STOPS[SPECTRUM_STOPS.length - 1];
  return { h: last.h, s: last.s, l: last.l };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function EqGraphCanvas({
  frequenciesHz,
  gainsDb,
  selected,
  enabled,
  available,
  deviceBandCount,
  minDb,
  maxDb,
  visualizerLevelsRef,
  visualizerPeaksRef,
  peakDbRef,
  visualizerActive,
  visualizerStatus,
  onSelectBand,
  onBeginEdit,
  onChangeGain,
  onEndEdit,
  onVisualizerClick,
}: EqGraphCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragIndexRef = useRef<number | null>(null);
  const hoverIndexRef = useRef<number | null>(null);

  const stateRef = useRef({
    frequenciesHz,
    gainsDb,
    selected,
    enabled,
    available,
    minDb,
    maxDb,
    visualizerActive,
  });
  stateRef.current = {
    frequenciesHz,
    gainsDb,
    selected,
    enabled,
    available,
    minDb,
    maxDb,
    visualizerActive,
  };

  const renderGraph = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const width = container.clientWidth;
    const height = container.clientHeight;
    if (width <= 0 || height <= 0) return;

    const dpr = window.devicePixelRatio || 1;
    const targetW = Math.round(width * dpr);
    const targetH = Math.round(height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);

    const {
      frequenciesHz: freqs,
      gainsDb: gains,
      selected: sel,
      enabled: isEnabled,
      visualizerActive: isVisActive,
    } = stateRef.current;

    const padX = width < 460 ? 16 : 24;
    const plotLeft = padX;
    const plotRight = width - padX;
    const plotWidth = Math.max(plotRight - plotLeft, 1);
    const centerY = height * 0.5;
    const dbRange = 12;
    const halfSpanY = height * (height < 210 ? 0.37 : 0.41);

    const freqX = (frequency: number) =>
      plotLeft + frequencyToRatio(frequency) * plotWidth;
    const gainY = (db: number) => centerY - (db / dbRange) * halfSpanY;

    // Background vertical gradient matching EqualizerView
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, EQ_COLORS.graphTop);
    grad.addColorStop(1, EQ_COLORS.graphBottom);
    ctx.fillStyle = grad;
    drawRoundedRect(ctx, 0, 0, width, height, 12);
    ctx.fill();

    // Subtle hairline border for crisp panel separation
    ctx.strokeStyle = 'rgba(255,255,255,0.04)';
    ctx.lineWidth = 1;
    drawRoundedRect(ctx, 0.5, 0.5, width - 1, height - 1, 12);
    ctx.stroke();

    // Horizontal dB gridlines & labels
    ctx.font = '500 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    for (const db of GRID_DB_LABELS) {
      const y = gainY(db);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.strokeStyle = db === 0 ? EQ_COLORS.gridZero : EQ_COLORS.gridLine;
      ctx.lineWidth = db === 0 ? 1.2 : 0.7;
      ctx.stroke();

      ctx.fillStyle = EQ_COLORS.muted;
      ctx.fillText(db > 0 ? `+${db}` : `${db}`, 8, y - 3);
    }

    // Vertical frequency gridlines & labels
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    for (const frequency of GRID_HZ_LABELS) {
      const x = freqX(frequency);
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.strokeStyle = EQ_COLORS.gridVertical;
      ctx.lineWidth = 0.7;
      ctx.stroke();

      ctx.fillStyle = EQ_COLORS.muted;
      ctx.fillText(formatAxisFrequency(frequency), x, height - 22);
    }

    // Real-time 64-band colorful FFT audio output spectrum analyzer
    const levels = visualizerLevelsRef.current;
    const peaks = visualizerPeaksRef.current;
    const spectrumBaseline = height - 38;
    const maxSpectrumHeight = Math.max(height - 62, 60);
    const barSlot = plotWidth / SPECTRUM_BAR_COUNT;
    const barGap = clamp(barSlot * 0.24, 1.5, 3.5);
    const barWidth = Math.max(barSlot - barGap, 2);

    // Subtle horizontal rainbow backdrop glow curve behind bars
    if (isVisActive) {
      ctx.beginPath();
      ctx.moveTo(plotLeft, spectrumBaseline);
      for (let i = 0; i < SPECTRUM_BAR_COUNT; i++) {
        const cx = plotLeft + (i + 0.5) * barSlot;
        const level = levels[i] ?? 0;
        const barTop = spectrumBaseline - level * maxSpectrumHeight;
        ctx.lineTo(cx, barTop);
      }
      ctx.lineTo(plotRight, spectrumBaseline);
      ctx.closePath();

      const areaGrad = ctx.createLinearGradient(plotLeft, 0, plotRight, 0);
      for (const stop of SPECTRUM_STOPS) {
        areaGrad.addColorStop(
          stop.t,
          `hsla(${stop.h}, ${stop.s}%, ${stop.l}%, 0.14)`,
        );
      }
      ctx.fillStyle = areaGrad;
      ctx.fill();
    }

    // Individual colorful spectrum bars + peak-hold caps
    for (let i = 0; i < SPECTRUM_BAR_COUNT; i++) {
      const ratio = i / Math.max(SPECTRUM_BAR_COUNT - 1, 1);
      const { h, s, l } = getSpectrumHsl(ratio);
      const level = levels[i] ?? 0;
      const peak = peaks[i] ?? 0;
      const x = plotLeft + i * barSlot + barGap / 2;
      const barHeight = Math.max(level * maxSpectrumHeight, isVisActive ? 2.5 : 2);
      const yTop = spectrumBaseline - barHeight;

      const barGrad = ctx.createLinearGradient(0, yTop, 0, spectrumBaseline);
      if (isVisActive) {
        barGrad.addColorStop(0, `hsla(${h}, ${s}%, ${Math.min(l + 10, 78)}%, 0.92)`);
        barGrad.addColorStop(0.55, `hsla(${h}, ${s}%, ${l}%, 0.58)`);
        barGrad.addColorStop(1, `hsla(${h}, ${s}%, ${Math.max(l - 12, 32)}%, 0.18)`);
      } else {
        barGrad.addColorStop(0, `hsla(${h}, ${s}%, ${l}%, 0.28)`);
        barGrad.addColorStop(1, `hsla(${h}, ${s}%, ${l}%, 0.08)`);
      }
      ctx.fillStyle = barGrad;
      drawRoundedRect(ctx, x, yTop, barWidth, barHeight, Math.min(barWidth / 2, 3));
      ctx.fill();

      // Peak-hold cap indicator
      if (isVisActive && peak > 0.025) {
        const peakY = spectrumBaseline - peak * maxSpectrumHeight - 3;
        ctx.fillStyle = `hsla(${h}, ${Math.min(s + 6, 100)}%, ${Math.min(l + 20, 88)}%, 0.95)`;
        drawRoundedRect(ctx, x, peakY, barWidth, 2.2, 1.1);
        ctx.fill();
      }
    }

    // 15-band EQ gain bars (crisp thin stems overlaid cleanly)
    for (let index = 0; index < freqs.length; index++) {
      const frequency = freqs[index];
      const x = freqX(frequency);
      const gain = clamp(responseAt(frequency, freqs, gains, isEnabled), -dbRange, dbRange);
      const y = gainY(gain);
      const eqBarW = clamp(plotWidth / 190, 3.5, 6);

      if (gain > 0.2) ctx.fillStyle = 'rgba(105, 230, 210, 0.72)';
      else if (gain < -0.2) ctx.fillStyle = 'rgba(255, 200, 87, 0.72)';
      else ctx.fillStyle = 'rgba(138, 141, 154, 0.28)';

      const barTop = Math.min(centerY, y);
      const barBottom = Math.max(centerY, y);
      const barHeight = Math.max(barBottom - barTop, 2);
      drawRoundedRect(
        ctx,
        x - eqBarW / 2,
        barTop,
        eqBarW,
        barHeight,
        eqBarW / 2,
      );
      ctx.fill();
    }

    // Smooth 180-point Gaussian response curve
    const steps = 180;
    ctx.beginPath();
    for (let step = 0; step <= steps; step++) {
      const ratio = step / steps;
      const frequency = 20 * Math.exp(Math.log(1000) * ratio);
      const x = plotLeft + ratio * plotWidth;
      const gain = clamp(responseAt(frequency, freqs, gains, isEnabled), -dbRange, dbRange);
      const y = gainY(gain);
      if (step === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = isEnabled ? 'rgba(17, 18, 23, 0.55)' : 'transparent';
    ctx.lineWidth = 4.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();

    ctx.strokeStyle = isEnabled ? EQ_COLORS.cyan : EQ_COLORS.muted;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Draggable control nodes
    const hoverIndex = hoverIndexRef.current;
    for (let index = 0; index < freqs.length; index++) {
      const x = freqX(freqs[index]);
      const g = clamp(gains[index] ?? 0, MIN_DB, MAX_DB);
      const y = gainY(g);
      const isSelected = index === sel;
      const isHovered = index === hoverIndex;

      if (isSelected || isHovered) {
        ctx.beginPath();
        ctx.arc(x, y, isSelected ? 13 : 10, 0, Math.PI * 2);
        ctx.fillStyle = isSelected
          ? 'rgba(255, 200, 87, 0.22)'
          : 'rgba(105, 230, 210, 0.16)';
        ctx.fill();
      }

      ctx.beginPath();
      ctx.arc(x, y, isSelected ? 8 : 6.2, 0, Math.PI * 2);
      ctx.fillStyle = isSelected ? EQ_COLORS.accent : EQ_COLORS.cyan;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fillStyle = EQ_COLORS.panel;
      ctx.fill();
    }

    // Live peak dBFS readout in bottom-right corner
    if (isVisActive) {
      const peakDb = peakDbRef.current;
      const peakText =
        peakDb <= -60 ? 'PEAK -∞ dB' : `PEAK ${peakDb.toFixed(1)} dB`;
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = peakDb > -3 ? '#FB7185' : peakDb > -9 ? '#FFC857' : '#69E6D2';
      ctx.fillText(peakText, width - 12, height - 6);
    }

    ctx.restore();
  }, [visualizerLevelsRef, visualizerPeaksRef, peakDbRef]);

  // Redraw when EQ state changes
  useEffect(() => {
    renderGraph();
  }, [frequenciesHz, gainsDb, selected, enabled, available, visualizerActive, renderGraph]);

  // Continuously animate when live visualizer is running
  useEffect(() => {
    if (!visualizerActive) return;
    let rafId = 0;
    const loop = () => {
      renderGraph();
      rafId = window.requestAnimationFrame(loop);
    };
    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, [visualizerActive, renderGraph]);

  // ResizeObserver keeps the canvas razor-sharp across window resizes
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver(() => renderGraph());
    observer.observe(container);
    return () => observer.disconnect();
  }, [renderGraph]);

  const computeNearestBand = (clientX: number, clientY: number): number => {
    const canvas = canvasRef.current;
    if (!canvas) return 0;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const padX = rect.width < 460 ? 16 : 24;
    const plotWidth = Math.max(rect.width - padX * 2, 1);
    const centerY = rect.height * 0.5;
    const halfSpanY = rect.height * (rect.height < 210 ? 0.37 : 0.41);

    let bestIndex = 0;
    let bestDistSq = Number.POSITIVE_INFINITY;
    for (let i = 0; i < frequenciesHz.length; i++) {
      const nx = padX + frequencyToRatio(frequenciesHz[i]) * plotWidth;
      const ny = centerY - (clamp(gainsDb[i] ?? 0, -12, 12) / 12) * halfSpanY;
      const d = (nx - x) * (nx - x) + (ny - y) * (ny - y);
      if (d < bestDistSq) {
        bestDistSq = d;
        bestIndex = i;
      }
    }
    return bestIndex;
  };

  const updateGainFromClientY = (bandIndex: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const y = clientY - rect.top;
    const centerY = rect.height * 0.5;
    const halfSpanY = rect.height * (rect.height < 210 ? 0.37 : 0.41);
    const relative = clamp((centerY - y) / halfSpanY, -1, 1);
    const rawGain = relative >= 0 ? relative * maxDb : -relative * minDb;
    onChangeGain(bandIndex, clamp(Math.round(rawGain), minDb, maxDb));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!available) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const nearest = computeNearestBand(e.clientX, e.clientY);
    dragIndexRef.current = nearest;
    onSelectBand(nearest);
    onBeginEdit();
    updateGainFromClientY(nearest, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!available) return;
    if (dragIndexRef.current !== null) {
      updateGainFromClientY(dragIndexRef.current, e.clientY);
    } else {
      const nearest = computeNearestBand(e.clientX, e.clientY);
      if (hoverIndexRef.current !== nearest) {
        hoverIndexRef.current = nearest;
        renderGraph();
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragIndexRef.current !== null) {
      dragIndexRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      onEndEdit();
    }
  };

  const handlePointerLeave = () => {
    if (dragIndexRef.current === null && hoverIndexRef.current !== null) {
      hoverIndexRef.current = null;
      renderGraph();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLCanvasElement>) => {
    if (!available) return;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      onSelectBand(clamp(selected - 1, 0, frequenciesHz.length - 1));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      onSelectBand(clamp(selected + 1, 0, frequenciesHz.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      onBeginEdit();
      onChangeGain(selected, clamp((gainsDb[selected] ?? 0) + 1, minDb, maxDb));
      onEndEdit();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      onBeginEdit();
      onChangeGain(selected, clamp((gainsDb[selected] ?? 0) - 1, minDb, maxDb));
      onEndEdit();
    }
  };

  return (
    <section className="flex flex-1 flex-col min-h-0">
      <div className="flex items-center justify-between gap-2 px-1.5 sm:px-3 pb-1.5 text-[9.5px] sm:text-[10px] font-semibold tracking-[0.05em]">
        <span className="text-[#69E6D2] whitespace-nowrap truncate">
          <span className="sm:hidden">15-BAND EQ · RTA</span>
          <span className="hidden sm:inline">
            15-BAND RESPONSE&nbsp;&nbsp;·&nbsp;&nbsp;SPECTRUM RTA
          </span>
        </span>
        <span
          className={`whitespace-nowrap shrink-0 ${available ? 'text-[#8A8D9A]' : 'text-[#FFC857]'}`}
        >
          {available ? (
            <>
              <span className="sm:hidden">{deviceBandCount} BANDS</span>
              <span className="hidden sm:inline">
                DEVICE: {deviceBandCount} BANDS
              </span>
            </>
          ) : (
            'UNAVAILABLE'
          )}
        </span>
      </div>

      <div
        ref={containerRef}
        className="relative flex-1 min-h-[175px] sm:min-h-[190px] w-full overflow-hidden rounded-xl"
      >
        <canvas
          ref={canvasRef}
          tabIndex={0}
          role="application"
          aria-label={`Grafik equalizer 15-band dengan spectrum audio output realtime, band terpilih ${formatFrequency(frequenciesHz[selected] ?? 1000)}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerLeave={handlePointerLeave}
          onKeyDown={handleKeyDown}
          className={`block h-full w-full touch-none select-none focus-visible:outline-2 focus-visible:outline-[#69E6D2] focus-visible:outline-offset-[-2px] rounded-xl ${
            available ? 'cursor-crosshair' : 'cursor-default'
          }`}
        />

        {/* Visualizer status trigger sitting cleanly in bottom-left inside graph */}
        <button
          type="button"
          onClick={onVisualizerClick}
          className={`absolute bottom-1 left-2 sm:left-3 max-w-[58%] sm:max-w-[70%] truncate rounded px-1.5 py-0.5 text-[9px] sm:text-[9.5px] font-semibold tracking-[0.04em] transition-colors focus-visible:outline-2 focus-visible:outline-[#69E6D2] ${
            visualizerActive
              ? 'text-[#69E6D2] hover:bg-[#242730]/70'
              : 'text-[#8A8D9A] hover:text-[#69E6D2] hover:bg-[#242730]/70'
          }`}
          title={
            visualizerActive
              ? 'Ketuk untuk menghentikan spectrum audio'
              : 'Ketuk untuk mengaktifkan spectrum audio mikrofon'
          }
        >
          {visualizerStatus}
        </button>

        {!available && (
          <div className="absolute inset-0 flex flex-col items-center justify-center rounded-xl bg-[#111217]/75 px-4 text-center">
            <p className="text-sm font-bold tracking-[0.05em] text-[#FFC857]">
              OUTPUT-MIX TIDAK TERSEDIA
            </p>
            <p className="mt-1 text-xs text-[#D0D2DA]">
              Ketuk STATUS untuk detail perangkat
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
