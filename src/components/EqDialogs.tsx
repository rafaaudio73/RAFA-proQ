import { useEffect } from 'react';
import { PRESET_NAMES, type DialogType, type PresetName } from '../eq/constants';

interface EqDialogsProps {
  openDialog: DialogType;
  engineStatus: string;
  visualizerStatus: string;
  onClose: () => void;
  onApplyPreset: (preset: PresetName) => void;
  onAcceptPermission: () => void;
  onDenyPermission: () => void;
}

export function EqDialogs({
  openDialog,
  engineStatus,
  visualizerStatus,
  onClose,
  onApplyPreset,
  onAcceptPermission,
  onDenyPermission,
}: EqDialogsProps) {
  useEffect(() => {
    if (!openDialog) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (openDialog === 'permission') {
          onDenyPermission();
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [openDialog, onClose, onDenyPermission]);

  if (!openDialog) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#111217]/75 px-4 backdrop-blur-[2px]"
      onClick={() => {
        if (openDialog === 'permission') {
          onDenyPermission();
        } else {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-md max-h-[85dvh] overflow-y-auto rounded-xl border border-[#30333D] bg-[#191B22] p-4 sm:p-5 text-[#F4F4F7] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {openDialog === 'presets' && (
          <>
            <h2 className="text-base font-bold text-[#F4F4F7]">Preset</h2>
            <div className="mt-3 flex flex-col divide-y divide-[#2A2D35]">
              {PRESET_NAMES.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    onApplyPreset(preset);
                    onClose();
                  }}
                  className="flex min-h-[44px] items-center justify-between px-2.5 py-2.5 text-left text-sm font-medium text-[#F4F4F7] transition-colors hover:bg-[#242730] rounded-md focus-visible:outline-2 focus-visible:outline-[#69E6D2]"
                >
                  <span>{preset}</span>
                  <span className="text-[11px] font-mono text-[#8A8D9A]">15-band</span>
                </button>
              ))}
            </div>
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[38px] rounded-lg bg-[#242730] px-4 py-2 text-xs font-semibold text-[#8A8D9A] transition-colors hover:text-[#F4F4F7]"
              >
                Batal
              </button>
            </div>
          </>
        )}

        {openDialog === 'help' && (
          <>
            <h2 className="text-base font-bold text-[#F4F4F7]">Tentang RAFA DSP AUDIO</h2>
            <p className="mt-3 text-sm leading-relaxed text-[#D0D2DA]">
              Equalizer 15-band berbasis Web Audio dengan spectrum warna-warni
              64-band realtime. Sentuh titik pada grafik lalu geser vertikal
              untuk mengubah gain. Pilih sumber spectrum: Uji Audio (sinyal
              demo), File Audio (memutar file lokal melewati EQ), Output
              Tab/Sistem, atau Mikrofon. Audio mikrofon/tab tidak direkam atau
              disimpan.
            </p>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[38px] rounded-lg bg-[#242730] px-4 py-2 text-xs font-semibold text-[#69E6D2] transition-colors hover:bg-[#30333D]"
              >
                Mengerti
              </button>
            </div>
          </>
        )}

        {openDialog === 'status' && (
          <>
            <h2 className="text-base font-bold text-[#F4F4F7]">Status audio</h2>
            <p className="mt-3 text-sm leading-relaxed text-[#D0D2DA]">
              {engineStatus}
            </p>
            <p className="mt-2 pt-2 border-t border-[#2A2D35] text-xs font-mono text-[#8A8D9A]">
              Visualizer: {visualizerStatus}
            </p>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[38px] rounded-lg bg-[#242730] px-4 py-2 text-xs font-semibold text-[#69E6D2] transition-colors hover:bg-[#30333D]"
              >
                Tutup
              </button>
            </div>
          </>
        )}

        {openDialog === 'permission' && (
          <>
            <h2 className="text-base font-bold text-[#F4F4F7]">Visualizer audio</h2>
            <p className="mt-3 text-sm leading-relaxed text-[#D0D2DA]">
              Izin audio diperlukan untuk menampilkan spektrum audio yang sedang
              terdeteksi oleh perangkat. Audio tidak direkam atau disimpan.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onDenyPermission}
                className="min-h-[38px] rounded-lg bg-[#1B1D24] px-4 py-2 text-xs font-semibold text-[#8A8D9A] transition-colors hover:bg-[#242730] hover:text-[#F4F4F7]"
              >
                Nanti
              </button>
              <button
                type="button"
                onClick={onAcceptPermission}
                className="min-h-[38px] rounded-lg bg-[#242730] px-4 py-2 text-xs font-semibold text-[#69E6D2] transition-colors hover:bg-[#30333D]"
              >
                Lanjutkan
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
