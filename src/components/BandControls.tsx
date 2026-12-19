import { formatDb, formatFrequency } from '../eq/math';

interface BandControlsProps {
  selectedBandIndex: number;
  frequencyHz: number;
  gainDb: number;
  minDb: number;
  maxDb: number;
  available: boolean;
  onBeginEdit: () => void;
  onChangeGain: (gainDb: number) => void;
  onEndEdit: () => void;
}

export function BandControls({
  selectedBandIndex,
  frequencyHz,
  gainDb,
  minDb,
  maxDb,
  available,
  onBeginEdit,
  onChangeGain,
  onEndEdit,
}: BandControlsProps) {
  const range = Math.max(maxDb - minDb, 1);
  const progressPct = ((gainDb - minDb) / range) * 100;
  const zeroPct = ((0 - minDb) / range) * 100;

  return (
    <section
      aria-label="Kontrol band terpilih"
      className="relative shrink-0 rounded-xl bg-[#191B22] px-5 py-4 border border-white/[0.04]"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-6">
        {/* Selected Band & Frequency */}
        <div className="flex items-baseline justify-between sm:block sm:w-[116px] shrink-0">
          <p className="text-[10px] font-semibold tracking-[0.06em] text-[#8A8D9A]">
            BAND {selectedBandIndex + 1}
          </p>
          <p className="mt-0.5 text-lg font-bold tracking-tight text-[#F4F4F7] font-mono tabular-nums whitespace-nowrap">
            {formatFrequency(frequencyHz)}
          </p>
        </div>

        {/* Gain Horizontal Slider */}
        <div className="flex-1 min-w-0">
          <div className="relative flex items-center h-9">
            <div className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 h-1 rounded-full bg-[#3A3D48]" />
            <div
              className="pointer-events-none absolute left-0 top-1/2 -translate-y-1/2 h-1 rounded-full bg-[#FFC857]"
              style={{ width: `${progressPct}%` }}
            />
            <input
              type="range"
              min={minDb}
              max={maxDb}
              step={1}
              value={gainDb}
              disabled={!available}
              aria-label={`Gain band ${selectedBandIndex + 1} (${formatFrequency(frequencyHz)})`}
              onPointerDown={onBeginEdit}
              onPointerUp={onEndEdit}
              onPointerCancel={onEndEdit}
              onKeyDown={(e) => {
                if (
                  e.key === 'ArrowLeft' ||
                  e.key === 'ArrowRight' ||
                  e.key === 'ArrowUp' ||
                  e.key === 'ArrowDown' ||
                  e.key === 'Home' ||
                  e.key === 'End'
                ) {
                  onBeginEdit();
                }
              }}
              onKeyUp={onEndEdit}
              onChange={(e) => onChangeGain(Number(e.target.value))}
              className="eq-slider relative z-10 w-full"
            />
          </div>
          <div className="relative mt-0.5 h-3.5 text-[10px] font-mono tabular-nums text-[#8A8D9A]">
            <span className="absolute left-0">{minDb}</span>
            <span
              className="absolute -translate-x-1/2"
              style={{ left: `${zeroPct}%` }}
            >
              0
            </span>
            <span className="absolute right-0">+{maxDb}</span>
          </div>
        </div>

        {/* Gain Readout */}
        <div className="flex items-baseline justify-between sm:block sm:w-[104px] sm:text-right shrink-0">
          <p className="text-[10px] font-semibold tracking-[0.06em] text-[#8A8D9A]">
            GAIN
          </p>
          <p className="mt-0.5 text-lg font-bold tracking-tight text-[#FFC857] font-mono tabular-nums whitespace-nowrap">
            {formatDb(gainDb)}
          </p>
        </div>
      </div>

      {/* Bottom meta row matching EqualizerView */}
      <div className="mt-3 pt-2.5 border-t border-white/[0.05] grid grid-cols-2 text-[10px] font-semibold tracking-[0.05em] text-[#8A8D9A]">
        <span className="font-mono tabular-nums">
          FREQ&nbsp;&nbsp;{formatFrequency(frequencyHz)}
        </span>
        <span className="font-mono">Q&nbsp;&nbsp;DEVICE</span>
      </div>

      {!available && (
        <div className="pointer-events-none absolute inset-0 rounded-xl bg-[#111217]/40" />
      )}
    </section>
  );
}
