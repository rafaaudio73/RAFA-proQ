export const STANDARD_FREQUENCIES = [
  25, 40, 63, 100, 160, 250, 400, 630, 1000,
  1600, 2500, 4000, 6300, 10000, 16000,
] as const;

export const REFERENCE_FREQUENCIES = [60, 250, 1000, 4000, 12000] as const;

export const GRID_DB_LABELS = [12, 6, 0, -6, -12] as const;
export const GRID_HZ_LABELS = [20, 100, 1000, 10000, 20000] as const;

export const MIN_DB = -12;
export const MAX_DB = 12;

export const EQ_COLORS = {
  background: '#111217',
  panel: '#191B22',
  graphTop: '#20232D',
  graphBottom: '#15171D',
  gridZero: '#646976',
  gridLine: '#30333D',
  gridVertical: '#2A2D35',
  buttonActive: '#242730',
  buttonInactive: '#1B1D24',
  track: '#3A3D48',
  muted: '#8A8D9A',
  text: '#F4F4F7',
  textSecondary: '#D0D2DA',
  cyan: '#69E6D2',
  accent: '#FFC857',
  barFlat: 'rgba(91, 96, 112, 0.53)',
  barBoost: 'rgba(105, 230, 210, 0.8)',
  barCut: 'rgba(255, 200, 87, 0.8)',
  visualizerBar: 'rgba(105, 230, 210, 0.5)',
} as const;

export type PresetName = 'Flat' | 'Bass' | 'BASS HORREG' | 'Vocal' | 'Bright';

export const PRESET_NAMES: PresetName[] = [
  'Flat',
  'Bass',
  'Vocal',
  'Bright',
  'BASS HORREG',
];

export const PRESET_GAINS: Record<PresetName, number[]> = {
  Flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  Bass: [7, 7, 6, 5, 4, 3, 2, 1, 0, 0, 0, -1, -1, -2, -2],
  'BASS HORREG': [12, 12, 11, 9, 6, 1, -2, -2, -1, 0, 2, 3, 4, 5, 5],
  Vocal: [-3, -2, -2, -1, 0, 2, 4, 5, 4, 3, 2, 1, 0, -1, -2],
  Bright: [-3, -3, -2, -2, -1, 0, 1, 2, 3, 4, 5, 5, 4, 3, 2],
};

export type Slot = 'A' | 'B';

export type DialogType = 'help' | 'status' | 'permission' | null;

export const STORAGE_KEYS = {
  gains: 'tone_eq_gains',
  enabled: 'tone_eq_enabled',
} as const;

export const MAX_HISTORY = 30;

export const SPECTRUM_BAR_COUNT = 64;

export type SpectrumSourceMode = 'none' | 'mic' | 'output' | 'file' | 'tone';

export const VISUALIZER_STATUS_TEXT = {
  waiting: 'VISUALIZER MENUNGGU SUMBER AUDIO',
  activeMic: 'LIVE AUDIO SPECTRUM • MIKROFON',
  activeOutput: 'LIVE AUDIO SPECTRUM • OUTPUT TAB/SISTEM',
  activeTone: 'LIVE AUDIO OUTPUT • UJI AUDIO',
  denied: 'IZIN AUDIO DIBUTUHKAN UNTUK VISUALIZER',
  outputDenied: 'AKSES AUDIO OUTPUT DIBATALKAN',
  unsupported: 'VISUALIZER TIDAK DIDUKUNG PERANGKAT',
} as const;
