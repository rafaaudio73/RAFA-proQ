import { useState } from 'react';
import { BandControls } from './components/BandControls';
import { EqDialogs } from './components/EqDialogs';
import { EqGraphCanvas } from './components/EqGraphCanvas';
import type { DialogType } from './eq/constants';
import { useAudioVisualizer } from './eq/useAudioVisualizer';
import { useEqEngine } from './eq/useEqEngine';

export function App() {
  const engine = useEqEngine();
  const [selectedBand, setSelectedBand] = useState(0);
  const [openDialog, setOpenDialog] = useState<DialogType>(null);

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
    void visualizer.start();
  };

  const handleDenyPermission = () => {
    setOpenDialog(null);
    visualizer.markPermissionDenied();
  };

  const currentFreq = engine.frequenciesHz[selectedBand] ?? 1000;
  const currentGain = engine.gainsDb[selectedBand] ?? 0;

  return (
    <div className="flex h-dvh w-full flex-col bg-[#111217] text-[#F4F4F7] px-4 sm:px-5 pt-3 pb-3 select-none overflow-hidden">
      {/* Header matching EqualizerView.drawHeader */}
      <header className="flex shrink-0 items-start justify-between gap-4 pb-3">
        <div className="min-w-0 pt-0.5">
          <h1 className="flex items-baseline gap-1.5 text-lg font-bold tracking-[0.04em] leading-none whitespace-nowrap">
            <span className="text-[#69E6D2]">TONE</span>
            <span className="text-[#FFC857]">EQ</span>
          </h1>
          <p className="mt-1.5 text-[10px] font-semibold tracking-[0.06em] text-[#8A8D9A] whitespace-nowrap">
            15-BAND GRAPH&nbsp;&nbsp;/&nbsp;&nbsp;DEVICE OUTPUT
          </p>
        </div>

        <div className="flex items-start gap-2 shrink-0">
          {/* Primary action row: Undo, Redo, A/B, PRESET, Help */}
          <nav
            aria-label="Aksi equalizer"
            className="flex flex-wrap items-center justify-end gap-1.5"
          >
            <button
              type="button"
              onClick={engine.undo}
              disabled={!engine.available || !engine.canUndo}
              aria-label="Undo"
              title="Undo"
              className="h-8 w-9 rounded-[7px] bg-[#242730] text-sm font-bold text-[#8A8D9A] transition-colors hover:text-[#F4F4F7] disabled:bg-[#1B1D24] disabled:text-[#8A8D9A]/45 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#69E6D2]"
            >
              ↶
            </button>
            <button
              type="button"
              onClick={engine.redo}
              disabled={!engine.available || !engine.canRedo}
              aria-label="Redo"
              title="Redo"
              className="h-8 w-9 rounded-[7px] bg-[#242730] text-sm font-bold text-[#8A8D9A] transition-colors hover:text-[#F4F4F7] disabled:bg-[#1B1D24] disabled:text-[#8A8D9A]/45 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#69E6D2]"
            >
              ↷
            </button>
            <button
              type="button"
              onClick={engine.toggleSlot}
              disabled={!engine.available}
              title="Tukar slot perbandingan A/B"
              className="h-8 rounded-[7px] bg-[#242730] px-3 text-[10.5px] font-bold tracking-[0.04em] text-[#69E6D2] font-mono transition-colors hover:bg-[#30333D] disabled:bg-[#1B1D24] disabled:text-[#8A8D9A]/50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#69E6D2]"
            >
              A/B {engine.activeSlot}
            </button>
            <button
              type="button"
              onClick={() => setOpenDialog('presets')}
              disabled={!engine.available}
              className="h-8 rounded-[7px] bg-[#242730] px-3.5 text-[10.5px] font-bold tracking-[0.04em] text-[#FFC857] transition-colors hover:bg-[#30333D] disabled:bg-[#1B1D24] disabled:text-[#8A8D9A]/50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#69E6D2]"
            >
              PRESET
            </button>
            <button
              type="button"
              onClick={() => setOpenDialog('help')}
              aria-label="Tentang Tone EQ"
              title="Tentang Tone EQ"
              className="h-8 w-9 rounded-[7px] bg-[#242730] text-xs font-bold text-[#8A8D9A] transition-colors hover:text-[#F4F4F7] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#69E6D2]"
            >
              ?
            </button>
          </nav>

          {/* Stacked ON/BYPASS + STATUS button on far right matching Android layout */}
          <div className="flex flex-col gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => engine.setEnabled(!engine.enabled)}
              disabled={!engine.available}
              className={`h-8 w-[76px] rounded-[7px] bg-[#242730] text-[10.5px] font-bold tracking-[0.04em] transition-colors hover:bg-[#30333D] disabled:bg-[#1B1D24] disabled:text-[#8A8D9A]/50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#69E6D2] ${
                engine.enabled ? 'text-[#69E6D2]' : 'text-[#8A8D9A]'
              }`}
            >
              {engine.enabled ? 'ON' : 'BYPASS'}
            </button>
            <button
              type="button"
              onClick={() => setOpenDialog('status')}
              className="h-5 w-[76px] rounded-[6px] bg-[#242730] text-[9px] font-bold tracking-[0.05em] text-[#8A8D9A] transition-colors hover:bg-[#30333D] hover:text-[#F4F4F7] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#69E6D2]"
            >
              STATUS
            </button>
          </div>
        </div>
      </header>

      {/* Main 15-Band Graph */}
      <main className="flex flex-1 flex-col gap-4 min-h-0">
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
          visualizerActive={visualizer.active}
          visualizerStatus={visualizer.statusText}
          onSelectBand={setSelectedBand}
          onBeginEdit={engine.beginEdit}
          onChangeGain={engine.setGain}
          onEndEdit={engine.endEdit}
          onVisualizerClick={handleVisualizerClick}
        />

        {/* Bottom Selected-Band Controls */}
        <BandControls
          selectedBandIndex={selectedBand}
          frequencyHz={currentFreq}
          gainDb={currentGain}
          minDb={engine.minDb}
          maxDb={engine.maxDb}
          available={engine.available}
          onBeginEdit={engine.beginEdit}
          onChangeGain={(gain) => engine.setGain(selectedBand, gain)}
          onEndEdit={engine.endEdit}
        />
      </main>

      {/* Footer matching EqualizerView.drawFooter */}
      <footer className="flex shrink-0 items-center justify-between gap-4 pt-3 px-0.5 text-[10px] font-semibold tracking-[0.05em]">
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
          PRESET&nbsp;&nbsp;·&nbsp;&nbsp;A/B&nbsp;&nbsp;·&nbsp;&nbsp;UNDO/REDO
        </span>
      </footer>

      <EqDialogs
        openDialog={openDialog}
        engineStatus={engine.status}
        visualizerStatus={visualizer.statusText}
        onClose={() => setOpenDialog(null)}
        onApplyPreset={engine.applyPreset}
        onAcceptPermission={handleAcceptPermission}
        onDenyPermission={handleDenyPermission}
      />
    </div>
  );
}

export default App;
