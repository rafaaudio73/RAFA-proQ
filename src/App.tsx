import { useRef, useState } from 'react';
import { BandControls } from './components/BandControls';
import { EqDialogs } from './components/EqDialogs';
import { EqGraphCanvas } from './components/EqGraphCanvas';
import {
  PRESET_GAINS,
  PRESET_NAMES,
  type DialogType,
  type PresetName,
} from './eq/constants';
import { arraysEqual } from './eq/math';
import { useAudioVisualizer } from './eq/useAudioVisualizer';
import { useEqEngine } from './eq/useEqEngine';

export function App() {
  const engine = useEqEngine();
  const [selectedBand, setSelectedBand] = useState(0);
  const [openDialog, setOpenDialog] = useState<DialogType>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const visualizer = useAudioVisualizer(engine.gainsDb, engine.enabled);

  const handleVisualizerClick = () => {
    if (visualizer.active) {
      visualizer.stop();
    } else {
      setOpenDialog('permission');
    }
  };

  const handleAcceptPermission = () => {
    setOpenDialog(null);
    void visualizer.startMic();
  };

  const handleDenyPermission = () => {
    setOpenDialog(null);
    visualizer.markPermissionDenied();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void visualizer.startAudioFile(file);
    }
    e.target.value = '';
  };

  const activePreset: PresetName | null =
    PRESET_NAMES.find((name) =>
      arraysEqual(engine.gainsDb, PRESET_GAINS[name]),
    ) ?? null;

  return (
    <div className="flex min-h-dvh lg:h-dvh w-full flex-col bg-[#111217] text-[#F4F4F7] px-2.5 sm:px-4 md:px-5 pt-2.5 sm:pt-3 pb-2.5 sm:pb-3 select-none overflow-x-hidden lg:overflow-hidden">
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*"
        onChange={handleFileChange}
        className="hidden"
        aria-hidden="true"
      />

      {/* Responsive Header: balanced across mobile, tablet, and desktop */}
      <header className="flex shrink-0 flex-col gap-2 pb-2 md:flex-row md:items-center md:justify-between md:gap-4">
        <div className="flex items-center justify-between gap-3 min-w-0">
          <div className="min-w-0">
            <h1 className="flex items-baseline gap-1.5 text-base sm:text-lg font-bold tracking-[0.04em] leading-none whitespace-nowrap">
              <span className="text-[#69E6D2]">RAFA</span>
              <span className="text-[#FFC857]">DSP AUDIO</span>
            </h1>
            <p className="mt-1 hidden sm:block text-[10px] font-semibold tracking-[0.06em] text-[#8A8D9A] whitespace-nowrap truncate">
              15-BAND GRAPH&nbsp;&nbsp;/&nbsp;&nbsp;DEVICE OUTPUT
            </p>
          </div>

          {/* Mobile-only power/status controls aligned beside brand */}
          <div className="flex md:hidden items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setOpenDialog('status')}
              className="h-8 rounded-[7px] bg-[#242730] px-2.5 text-[10px] font-bold tracking-[0.04em] text-[#8A8D9A] transition-colors hover:bg-[#30333D] hover:text-[#F4F4F7] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#69E6D2]"
            >
              STATUS
            </button>
            <button
              type="button"
              onClick={() => engine.setEnabled(!engine.enabled)}
              disabled={!engine.available}
              className={`h-8 min-w-[66px] rounded-[7px] bg-[#242730] px-2.5 text-[10.5px] font-bold tracking-[0.04em] transition-colors hover:bg-[#30333D] disabled:bg-[#1B1D24] disabled:text-[#8A8D9A]/50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#69E6D2] ${
                engine.enabled ? 'text-[#69E6D2]' : 'text-[#8A8D9A]'
              }`}
            >
              {engine.enabled ? 'ON' : 'BYPASS'}
            </button>
          </div>
        </div>

        {/* Utility Controls: clean 4-col grid on mobile, single inline row on tablet/desktop */}
        <div className="flex items-center gap-2 min-w-0">
          <nav
            aria-label="Aksi equalizer"
            className="grid grid-cols-4 gap-1.5 w-full md:flex md:w-auto md:items-center md:gap-1.5"
          >
            <button
              type="button"
              onClick={engine.undo}
              disabled={!engine.available || !engine.canUndo}
              aria-label="Undo"
              title="Undo"
              className="h-9 md:h-8 md:w-9 rounded-[7px] bg-[#242730] text-sm font-bold text-[#8A8D9A] transition-colors hover:text-[#F4F4F7] disabled:bg-[#1B1D24] disabled:text-[#8A8D9A]/45 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#69E6D2]"
            >
              ↶
            </button>
            <button
              type="button"
              onClick={engine.redo}
              disabled={!engine.available || !engine.canRedo}
              aria-label="Redo"
              title="Redo"
              className="h-9 md:h-8 md:w-9 rounded-[7px] bg-[#242730] text-sm font-bold text-[#8A8D9A] transition-colors hover:text-[#F4F4F7] disabled:bg-[#1B1D24] disabled:text-[#8A8D9A]/45 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#69E6D2]"
            >
              ↷
            </button>
            <button
              type="button"
              onClick={engine.toggleSlot}
              disabled={!engine.available}
              title="Tukar slot perbandingan A/B"
              className="h-9 md:h-8 rounded-[7px] bg-[#242730] px-2 md:px-3 text-[10.5px] font-bold tracking-[0.04em] text-[#69E6D2] font-mono transition-colors hover:bg-[#30333D] disabled:bg-[#1B1D24] disabled:text-[#8A8D9A]/50 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#69E6D2]"
            >
              A/B {engine.activeSlot}
            </button>
            <button
              type="button"
              onClick={() => setOpenDialog('help')}
              aria-label="Tentang RAFA DSP AUDIO"
              title="Tentang RAFA DSP AUDIO"
              className="h-9 md:h-8 md:w-9 rounded-[7px] bg-[#242730] text-xs font-bold text-[#8A8D9A] transition-colors hover:text-[#F4F4F7] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#69E6D2]"
            >
              ?
            </button>
          </nav>

          {/* Desktop/Tablet ON/BYPASS + STATUS aligned neatly in one row */}
          <div className="hidden md:flex items-center gap-1.5 shrink-0 pl-1.5 border-l border-white/[0.08]">
            <button
              type="button"
              onClick={() => setOpenDialog('status')}
              className="h-8 rounded-[7px] bg-[#242730] px-2.5 text-[10px] font-bold tracking-[0.04em] text-[#8A8D9A] transition-colors hover:bg-[#30333D] hover:text-[#F4F4F7] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#69E6D2]"
            >
              STATUS
            </button>
            <button
              type="button"
              onClick={() => engine.setEnabled(!engine.enabled)}
              disabled={!engine.available}
              className={`h-8 w-[74px] rounded-[7px] bg-[#242730] text-[10.5px] font-bold tracking-[0.04em] transition-colors hover:bg-[#30333D] disabled:bg-[#1B1D24] disabled:text-[#8A8D9A]/50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#69E6D2] ${
                engine.enabled ? 'text-[#69E6D2]' : 'text-[#8A8D9A]'
              }`}
            >
              {engine.enabled ? 'ON' : 'BYPASS'}
            </button>
          </div>
        </div>
      </header>

      {/* Main 15-Band Graph + Spectrum & Direct Preset Bar + 15 Vertical Faders */}
      <main className="flex flex-1 flex-col gap-2.5 min-h-0">
        <EqGraphCanvas
          frequenciesHz={engine.frequenciesHz}
          gainsDb={engine.gainsDb}
          selected={selectedBand}
          enabled={engine.enabled}
          available={engine.available}
          deviceBandCount={engine.deviceBandCount}
          minDb={engine.minDb}
          maxDb={engine.maxDb}
          visualizerLevelsRef={visualizer.levelsRef}
          visualizerPeaksRef={visualizer.peaksRef}
          peakDbRef={visualizer.peakDbRef}
          visualizerActive={visualizer.active}
          visualizerStatus={visualizer.statusText}
          onSelectBand={setSelectedBand}
          onBeginEdit={engine.beginEdit}
          onChangeGain={engine.setGain}
          onEndEdit={engine.endEdit}
          onVisualizerClick={handleVisualizerClick}
        />

        {/* Combined Spectrum Source + Direct Preset Bar (no popup menu needed) */}
        <section
          aria-label="Sumber spectrum audio output dan preset equalizer"
          className="flex shrink-0 flex-col gap-2 rounded-xl bg-[#191B22] px-2.5 sm:px-3.5 py-2 border border-white/[0.04]"
        >
          {/* Row 1: Spectrum Audio Sources + Playback Controls */}
          <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="grid grid-cols-4 gap-1.5 sm:flex sm:items-center sm:gap-1.5 min-w-0">
              <span className="hidden lg:inline mr-1 text-[10px] font-semibold tracking-[0.06em] text-[#8A8D9A] whitespace-nowrap shrink-0 w-[64px]">
                SPECTRUM
              </span>
              <button
                type="button"
                onClick={() =>
                  visualizer.sourceMode === 'tone'
                    ? visualizer.stop()
                    : void visualizer.startTestAudio()
                }
                className={`h-8 sm:h-7 rounded-[6px] px-1.5 sm:px-2.5 text-[9.5px] sm:text-[10px] font-bold tracking-[0.03em] transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#69E6D2] ${
                  visualizer.sourceMode === 'tone'
                    ? 'bg-[#69E6D2]/18 text-[#69E6D2] ring-1 ring-[#69E6D2]/50'
                    : 'bg-[#242730] text-[#D0D2DA] hover:bg-[#30333D] hover:text-[#F4F4F7]'
                }`}
              >
                <span className="sm:hidden">UJI</span>
                <span className="hidden sm:inline">UJI AUDIO</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  visualizer.sourceMode === 'output'
                    ? visualizer.stop()
                    : void visualizer.startSystemOutput()
                }
                className={`h-8 sm:h-7 rounded-[6px] px-1.5 sm:px-2.5 text-[9.5px] sm:text-[10px] font-bold tracking-[0.03em] transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#69E6D2] ${
                  visualizer.sourceMode === 'output'
                    ? 'bg-[#69E6D2]/18 text-[#69E6D2] ring-1 ring-[#69E6D2]/50'
                    : 'bg-[#242730] text-[#D0D2DA] hover:bg-[#30333D] hover:text-[#F4F4F7]'
                }`}
              >
                <span className="sm:hidden">TAB</span>
                <span className="hidden sm:inline">OUTPUT TAB</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className={`h-8 sm:h-7 rounded-[6px] px-1.5 sm:px-2.5 text-[9.5px] sm:text-[10px] font-bold tracking-[0.03em] transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#69E6D2] ${
                  visualizer.sourceMode === 'file'
                    ? 'bg-[#FFC857]/18 text-[#FFC857] ring-1 ring-[#FFC857]/50'
                    : 'bg-[#242730] text-[#D0D2DA] hover:bg-[#30333D] hover:text-[#F4F4F7]'
                }`}
              >
                <span className="sm:hidden">FILE</span>
                <span className="hidden sm:inline">FILE AUDIO</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  visualizer.sourceMode === 'mic'
                    ? visualizer.stop()
                    : setOpenDialog('permission')
                }
                className={`h-8 sm:h-7 rounded-[6px] px-1.5 sm:px-2.5 text-[9.5px] sm:text-[10px] font-bold tracking-[0.03em] transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#69E6D2] ${
                  visualizer.sourceMode === 'mic'
                    ? 'bg-[#69E6D2]/18 text-[#69E6D2] ring-1 ring-[#69E6D2]/50'
                    : 'bg-[#242730] text-[#D0D2DA] hover:bg-[#30333D] hover:text-[#F4F4F7]'
                }`}
              >
                <span className="sm:hidden">MIC</span>
                <span className="hidden sm:inline">MIKROFON</span>
              </button>
            </div>

            {visualizer.active && (
              <div className="flex items-center justify-between sm:justify-end gap-1.5 min-w-0 shrink-0">
                {visualizer.sourceMode === 'file' && visualizer.fileName && (
                  <span className="truncate max-w-[160px] md:max-w-[200px] text-[10px] font-mono text-[#8A8D9A] mr-1">
                    {visualizer.fileName}
                  </span>
                )}
                <div className="flex items-center gap-1.5 shrink-0 ml-auto sm:ml-0">
                  {visualizer.sourceMode === 'file' && (
                    <button
                      type="button"
                      onClick={() => void visualizer.toggleFilePause()}
                      className="h-7 rounded-[6px] bg-[#242730] px-2.5 text-[10px] font-bold tracking-[0.04em] text-[#FFC857] transition-colors hover:bg-[#30333D] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#69E6D2]"
                    >
                      {visualizer.isPaused ? 'PUTAR' : 'JEDA'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={visualizer.stop}
                    className="h-7 rounded-[6px] bg-[#242730] px-2.5 text-[10px] font-bold tracking-[0.04em] text-[#FB7185] transition-colors hover:bg-[#30333D] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#69E6D2]"
                  >
                    STOP
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Row 2: Direct One-Tap Preset Buttons */}
          <div className="pt-2 border-t border-white/[0.05]">
            <div className="grid grid-cols-3 gap-1.5 sm:flex sm:items-center sm:gap-1.5 min-w-0">
              <span className="hidden lg:inline mr-1 text-[10px] font-semibold tracking-[0.06em] text-[#8A8D9A] whitespace-nowrap shrink-0 w-[64px]">
                PRESET
              </span>
              {PRESET_NAMES.map((preset) => {
                const isSelected = activePreset === preset;
                const isHorreg = preset === 'BASS HORREG';
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => engine.applyPreset(preset)}
                    disabled={!engine.available}
                    aria-pressed={isSelected}
                    className={`h-8 sm:h-7 rounded-[6px] px-2 sm:px-3 text-[9.5px] sm:text-[10px] font-bold tracking-[0.04em] transition-colors whitespace-nowrap disabled:bg-[#1B1D24] disabled:text-[#8A8D9A]/50 focus-visible:outline-2 focus-visible:outline-[#FFC857] ${
                      isHorreg ? 'col-span-2 sm:col-span-1' : ''
                    } ${
                      isSelected
                        ? isHorreg
                          ? 'bg-[#FFC857]/20 text-[#FFC857] ring-1 ring-[#FFC857]/60'
                          : 'bg-[#69E6D2]/18 text-[#69E6D2] ring-1 ring-[#69E6D2]/50'
                        : isHorreg
                          ? 'bg-[#242730] text-[#FFC857] hover:bg-[#30333D]'
                          : 'bg-[#242730] text-[#D0D2DA] hover:bg-[#30333D] hover:text-[#F4F4F7]'
                    }`}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Bottom 15-Band Vertical Frequency Sliders */}
        <BandControls
          frequenciesHz={engine.frequenciesHz}
          gainsDb={engine.gainsDb}
          selectedBandIndex={selectedBand}
          minDb={engine.minDb}
          maxDb={engine.maxDb}
          available={engine.available}
          onSelectBand={setSelectedBand}
          onBeginEdit={engine.beginEdit}
          onChangeGain={engine.setGain}
          onEndEdit={engine.endEdit}
        />
      </main>

      {/* Responsive Footer */}
      <footer className="flex shrink-0 items-center justify-between gap-3 pt-2 px-0.5 text-[9.5px] sm:text-[10px] font-semibold tracking-[0.05em]">
        <span
          className={`truncate ${engine.available ? 'text-[#69E6D2]' : 'text-[#FFC857]'}`}
        >
          {engine.available
            ? engine.enabled
              ? `GLOBAL OUTPUT EQ  •  ${engine.frequenciesHz.length} BANDS`
              : 'BYPASS  •  GLOBAL OUTPUT'
            : 'EQUALIZER GLOBAL BERGANTUNG PADA FIRMWARE'}
        </span>
        <span className="hidden sm:inline shrink-0 text-[#8A8D9A] whitespace-nowrap">
          A/B&nbsp;&nbsp;·&nbsp;&nbsp;UNDO/REDO
        </span>
      </footer>

      <EqDialogs
        openDialog={openDialog}
        engineStatus={engine.status}
        visualizerStatus={visualizer.statusText}
        onClose={() => setOpenDialog(null)}
        onAcceptPermission={handleAcceptPermission}
        onDenyPermission={handleDenyPermission}
      />
    </div>
  );
}

export default App;
