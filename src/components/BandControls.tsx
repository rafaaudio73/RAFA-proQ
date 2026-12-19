import { useRef } from 'react';
import { clamp, formatDb, formatFrequency } from '../eq/math';

interface BandControlsProps {
  frequenciesHz: readonly number[];
  gainsDb: readonly number[];
  selectedBandIndex: number;
  minDb: number;
  maxDb: number;
  available: boolean;
  onSelectBand: (index: number) => void;
  onBeginEdit: () => void;
  onChangeGain: (index: number, gainDb: number) => void;
  onEndEdit: () => void;
}

function formatShortFreq(hz: number): string {
  if (hz >= 1000) {
    const khz = hz / 1000;
    return Number.isInteger(khz) ? `${khz}k` : `${khz.toFixed(1)}k`;
  }
  return String(hz);
}

export function BandControls({
  frequenciesHz,
  gainsDb,
  selectedBandIndex,
  minDb,
  maxDb,
  available,
  onSelectBand,
  onBeginEdit,
  onChangeGain,
  onEndEdit,
}: BandControlsProps) {
  const activeDragRef = useRef<number | null>(null);
  const trackRefs = useRef<Array<HTMLDivElement | null>>([]);

  const selectedFreq = frequenciesHz[selectedBandIndex] ?? 1000;
  const selectedGain = gainsDb[selectedBandIndex] ?? 0;
  const range = Math.max(maxDb - minDb, 1);
  const zeroRatio = (maxDb - 0) / range; // 0 = top (+12), 0.5 = center (0), 1 = bottom (-12)

  const gainFromClientY = (index: number, clientY: number): number => {
    const el = trackRefs.current[index];
    if (!el) return gainsDb[index] ?? 0;
    const rect = el.getBoundingClientRect();
    const y = clamp(clientY - rect.top, 0, rect.height);
    const ratio = 1 - y / Math.max(rect.height, 1); // 1 = top (+12), 0 = bottom (-12)
    return clamp(Math.round(minDb + ratio * range), minDb, maxDb);
  };

  const handlePointerDown = (
    index: number,
    e: React.PointerEvent<HTMLDivElement>,
  ) => {
    if (!available) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    activeDragRef.current = index;
    onSelectBand(index);
    onBeginEdit();
    onChangeGain(index, gainFromClientY(index, e.clientY));
  };

  const handlePointerMove = (
    index: number,
    e: React.PointerEvent<HTMLDivElement>,
  ) => {
    if (!available || activeDragRef.current !== index) return;
    onChangeGain(index, gainFromClientY(index, e.clientY));
  };

  const handlePointerUp = (
    index: number,
    e: React.PointerEvent<HTMLDivElement>,
  ) => {
    if (activeDragRef.current === index) {
      activeDragRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      onEndEdit();
    }
  };

  const handleDoubleClick = (index: number) => {
    if (!available) return;
    onSelectBand(index);
    onBeginEdit();
    onChangeGain(index, 0);
    onEndEdit();
  };

  const handleKeyDown = (
    index: number,
    e: React.KeyboardEvent<HTMLDivElement>,
  ) => {
    if (!available) return;
    const current = gainsDb[index] ?? 0;
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      onBeginEdit();
      onChangeGain(index, clamp(current + 1, minDb, maxDb));
      onEndEdit();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      onBeginEdit();
      onChangeGain(index, clamp(current - 1, minDb, maxDb));
      onEndEdit();
    } else if (e.key === 'Home') {
      e.preventDefault();
      onBeginEdit();
      onChangeGain(index, maxDb);
      onEndEdit();
    } else if (e.key === 'End') {
      e.preventDefault();
      onBeginEdit();
      onChangeGain(index, minDb);
      onEndEdit();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const prev = clamp(index - 1, 0, frequenciesHz.length - 1);
      onSelectBand(prev);
      trackRefs.current[prev]?.focus();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      const next = clamp(index + 1, 0, frequenciesHz.length - 1);
      onSelectBand(next);
      trackRefs.current[next]?.focus();
    }
  };

  return (
    <section
      aria-label="Kontrol 15 band equalizer vertikal"
      className="relative shrink-0 rounded-xl bg-[#191B22] px-2 sm:px-4 pt-2.5 pb-2 border border-white/[0.04]"
    >
      {/* Compact Selected-Band Header */}
      <div className="flex items-center justify-between gap-2 pb-2 mb-1.5 border-b border-white/[0.05]">
        <div className="flex items-center gap-1.5 sm:gap-2 text-[9.5px] sm:text-[10px] font-semibold tracking-[0.05em] whitespace-nowrap min-w-0 truncate">
          <span className="text-[#8A8D9A]">BAND {selectedBandIndex + 1}</span>
          <span className="text-[#5B6070]" aria-hidden="true">
            ·
          </span>
          <span className="text-[#F4F4F7] font-mono tabular-nums">
            {formatFrequency(selectedFreq)}
          </span>
          <span className="hidden sm:inline text-[#5B6070]" aria-hidden="true">
            ·
          </span>
          <span className="hidden sm:inline text-[#8A8D9A] font-mono">
            Q DEVICE
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 text-[9.5px] sm:text-[10px] font-semibold tracking-[0.05em] whitespace-nowrap shrink-0">
          <span className="hidden md:inline text-[#8A8D9A]">
            KLIK GANDA = 0 dB
          </span>
          <span className="hidden md:inline text-[#5B6070]" aria-hidden="true">
            ·
          </span>
          <span className="text-[#8A8D9A]">GAIN</span>
          <span className="font-mono text-xs font-bold tabular-nums text-[#FFC857] min-w-[44px] sm:min-w-[48px] text-right">
            {formatDb(selectedGain)}
          </span>
        </div>
      </div>

      {/* 15 Vertical Faders Fitting All Frequencies in One Screen */}
      <div className="flex items-stretch gap-1 sm:gap-2">
        {/* Left dB Scale Labels */}
        <div
          aria-hidden="true"
          className="hidden sm:flex flex-col justify-between pt-[21px] pb-[21px] text-right text-[9px] font-mono tabular-nums text-[#8A8D9A] shrink-0 w-7"
        >
          <span>+{maxDb}</span>
          <span>0</span>
          <span>{minDb}</span>
        </div>

        {/* Fader Columns */}
        <div className="relative flex-1 grid grid-cols-[repeat(15,minmax(0,1fr))] gap-[1px] sm:gap-1 min-w-0">
          {/* Shared subtle horizontal reference lines across all 15 sliders */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-[26px] bottom-[26px]"
          >
            <div className="absolute inset-x-0 top-0 h-px bg-[#30333D]/70" />
            <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-px bg-[#646976]/80" />
            <div className="absolute inset-x-0 bottom-0 h-px bg-[#30333D]/70" />
          </div>

          {frequenciesHz.map((freq, index) => {
            const gain = clamp(gainsDb[index] ?? 0, minDb, maxDb);
            const isSelected = index === selectedBandIndex;
            const valueRatio = (maxDb - gain) / range; // 0 = top, 1 = bottom
            const thumbTopPct = valueRatio * 100;
            const fillTopPct = Math.min(valueRatio, zeroRatio) * 100;
            const fillHeightPct = Math.abs(valueRatio - zeroRatio) * 100;

            const gainColor =
              isSelected || gain < 0
                ? 'text-[#FFC857]'
                : gain > 0
                  ? 'text-[#69E6D2]'
                  : 'text-[#8A8D9A]';

            const fillColor =
              gain > 0
                ? 'bg-[#69E6D2]'
                : gain < 0
                  ? 'bg-[#FFC857]'
                  : 'bg-transparent';

            const thumbColor = isSelected
              ? 'bg-[#FFC857] ring-2 ring-[#FFC857]/35'
              : gain > 0
                ? 'bg-[#69E6D2]'
                : gain < 0
                  ? 'bg-[#FFC857]'
                  : 'bg-[#D0D2DA]';

            return (
              <div
                key={freq}
                className={`relative flex flex-col items-center rounded-md py-1 transition-colors min-w-0 ${
                  isSelected ? 'bg-[#242730]/80' : 'hover:bg-[#242730]/40'
                }`}
              >
                {/* Gain Readout Top */}
                <span
                  className={`text-[7.5px] sm:text-[9.5px] font-mono font-semibold tabular-nums tracking-tighter leading-none h-3.5 flex items-center justify-center ${gainColor}`}
                >
                  {gain > 0 ? `+${gain}` : gain}
                </span>

                {/* Vertical Track Hit Target */}
                <div
                  ref={(el) => {
                    trackRefs.current[index] = el;
                  }}
                  role="slider"
                  tabIndex={available ? 0 : -1}
                  aria-label={`Band ${index + 1} ${formatFrequency(freq)}`}
                  aria-orientation="vertical"
                  aria-valuemin={minDb}
                  aria-valuemax={maxDb}
                  aria-valuenow={gain}
                  aria-valuetext={formatDb(gain)}
                  aria-disabled={!available}
                  onPointerDown={(e) => handlePointerDown(index, e)}
                  onPointerMove={(e) => handlePointerMove(index, e)}
                  onPointerUp={(e) => handlePointerUp(index, e)}
                  onPointerCancel={(e) => handlePointerUp(index, e)}
                  onDoubleClick={() => handleDoubleClick(index)}
                  onFocus={() => onSelectBand(index)}
                  onKeyDown={(e) => handleKeyDown(index, e)}
                  className={`relative my-2 h-[96px] sm:h-[118px] lg:h-[126px] w-full flex items-center justify-center touch-none select-none rounded focus-visible:outline-2 focus-visible:outline-[#69E6D2] focus-visible:outline-offset-[-2px] ${
                    available ? 'cursor-ns-resize' : 'cursor-not-allowed opacity-50'
                  }`}
                >
                  {/* Vertical Rail */}
                  <div className="relative h-full w-[3px] sm:w-[4px] rounded-full bg-[#3A3D48]">
                    {/* Bipolar Gain Fill From 0 dB Center */}
                    <div
                      className={`absolute left-0 right-0 rounded-full ${fillColor}`}
                      style={{
                        top: `${fillTopPct}%`,
                        height: `${fillHeightPct}%`,
                      }}
                    />

                    {/* Vertical Fader Thumb */}
                    <div
                      className={`absolute left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-[3px] h-[8px] w-[11px] sm:h-[9px] sm:w-[16px] lg:w-[18px] shadow-sm transition-transform duration-75 ${thumbColor} ${
                        isSelected ? 'scale-110' : ''
                      }`}
                      style={{ top: `${thumbTopPct}%` }}
                    />
                  </div>
                </div>

                {/* Frequency Label Bottom */}
                <button
                  type="button"
                  onClick={() => onSelectBand(index)}
                  title={formatFrequency(freq)}
                  className={`text-[7px] sm:text-[9px] lg:text-[9.5px] font-mono tabular-nums tracking-tighter leading-none h-3.5 w-full text-center transition-colors ${
                    isSelected
                      ? 'font-bold text-[#F4F4F7]'
                      : 'text-[#8A8D9A] hover:text-[#D0D2DA]'
                  }`}
                >
                  {formatShortFreq(freq)}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {!available && (
        <div className="pointer-events-none absolute inset-0 rounded-xl bg-[#111217]/40" />
      )}
    </section>
  );
}
