import { useCallback, useEffect, useRef } from 'react';
import {
  EQ_COLORS,
  GRID_DB_LABELS,
  GRID_HZ_LABELS,
  MAX_DB,
  MIN_DB,
  STANDARD_FREQUENCIES,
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
  visualizerActive: boolean;
  visualizerStatus: string;
  onSelectBand: (index: number) => void;
  onBeginEdit: () => void;
  onChangeGain: (index: number, gainDb: number) => void;
  onEndEdit: () => void;
  onVisualizerClick: () => void;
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
    } = stateRef.current;

    const padX = 24;
    const plotLeft = padX;
    const plotRight = width - padX;
    const plotWidth = Math.max(plotRight - plotLeft, 1);
    const centerY = height * 0.5;
    const dbRange = 12;
    const halfSpanY = height * 0.41;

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

    // Live audio spectrum visualizer bars
    const levels = visualizerLevelsRef.current;
    const visualizerBaseline = height - 38;
    const maxVisualizerHeight = Math.min(height * 0.2, 54);
    ctx.fillStyle = EQ_COLORS.visualizerBar;
    const visBarWidth = clamp(width / 150, 5, 10);
    for (let i = 0; i < STANDARD_FREQUENCIES.length; i++) {
      const x = freqX(STANDARD_FREQUENCIES[i]);
      const level = levels[i] ?? 0;
      const barHeight = Math.max(level * maxVisualizerHeight, 2);
      drawRoundedRect(
        ctx,
        x - visBarWidth / 2,
        visualizerBaseline - barHeight,
        visBarWidth,
        barHeight,
        visBarWidth / 2,
      );
      ctx.fill();
    }

    // 15-band response vertical bars
    for (let index = 0; index < freqs.length; index++) {
      const frequency = freqs[index];
      const x = freqX(frequency);
      const gain = clamp(responseAt(frequency, freqs, gains, isEnabled), -dbRange, dbRange);
      const y = gainY(gain);
      const previous = index > 0 ? freqs[index - 1] : frequency;
      const next = index < freqs.length - 1 ? freqs[index + 1] : frequency;
      let spacing: number;
      if (index === 0) spacing = Math.log(next / frequency);
      else if (index === freqs.length - 1) spacing = Math.log(frequency / previous);
      else spacing = (Math.log(frequency / previous) + Math.log(next / frequency)) / 2;

      const barWidth = clamp(
        (spacing / Math.log(1000)) * plotWidth * 0.42,
        4,
        11,
      );
      if (gain > 0.2) ctx.fillStyle = EQ_COLORS.barBoost;
      else if (gain < -0.2) ctx.fillStyle = EQ_COLORS.barCut;
      else ctx.fillStyle = EQ_COLORS.barFlat;

      const barTop = Math.min(centerY, y);
      const barBottom = Math.max(centerY, y);
      const barHeight = Math.max(barBottom - barTop, 2);
      drawRoundedRect(
        ctx,
        x - barWidth / 2,
        barTop,
        barWidth,
        barHeight,
        barWidth / 2,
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
    ctx.strokeStyle = isEnabled ? EQ_COLORS.cyan : EQ_COLORS.muted;
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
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
          ? 'rgba(255, 200, 87, 0.16)'
          : 'rgba(105, 230, 210, 0.14)';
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

    ctx.restore();
  }, [visualizerLevelsRef]);

  // Redraw when EQ state changes
  useEffect(() => {
    renderGraph();
  }, [frequenciesHz, gainsDb, selected, enabled, available, renderGraph]);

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
    const padX = 24;
    const plotWidth = Math.max(rect.width - padX * 2, 1);
    const centerY = rect.height * 0.5;
    const halfSpanY = rect.height * 0.41;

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
    const halfSpanY = rect.height * 0.41;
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
      <div className="flex items-center justify-between px-3 pb-1.5 text-[10px] font-semibold tracking-[0.06em]">
        <span className="text-[#69E6D2]">15-BAND RESPONSE</span>
        <span className={available ? 'text-[#8A8D9A]' : 'text-[#FFC857]'}>
          {available ? `DEVICE: ${deviceBandCount} BANDS` : 'DEVICE: UNAVAILABLE'}
        </span>
      </div>

      <div
        ref={containerRef}
        className="relative flex-1 min-h-[200px] w-full overflow-hidden rounded-xl"
      >
        <canvas
          ref={canvasRef}
          tabIndex={0}
          role="application"
          aria-label={`Grafik equalizer 15-band, band terpilih ${formatFrequency(frequenciesHz[selected] ?? 1000)}`}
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

        {/* Visualizer permission/status trigger sitting cleanly in bottom-left inside graph */}
        <button
          type="button"
          onClick={onVisualizerClick}
          className={`absolute bottom-1.5 left-3 rounded px-1.5 py-0.5 text-[9.5px] font-semibold tracking-[0.04em] transition-colors focus-visible:outline-2 focus-visible:outline-[#69E6D2] ${
            visualizerActive
              ? 'text-[#69E6D2] hover:bg-[#242730]/70'
              : 'text-[#8A8D9A] hover:text-[#69E6D2] hover:bg-[#242730]/70'
          }`}
          title={
            visualizerActive
              ? 'Ketuk untuk menghentikan visualizer mikrofon'
              : 'Ketuk untuk mengaktifkan visualizer mikrofon'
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
