export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export function interpolateValues(
  frequency: number,
  points: readonly number[],
  values: readonly number[],
): number {
  if (points.length === 0 || values.length === 0) return 0;
  if (frequency <= points[0]) return values[0];
  for (let index = 0; index < points.length - 1; index++) {
    if (frequency <= points[index + 1]) {
      const ratio =
        Math.log(frequency / points[index]) /
        Math.log(points[index + 1] / points[index]);
      const interpolated =
        values[index] + (values[index + 1] - values[index]) * ratio;
      return Math.trunc(interpolated);
    }
  }
  return values[values.length - 1];
}

export function responseAt(
  frequency: number,
  frequenciesHz: readonly number[],
  gainsDb: readonly number[],
  enabled: boolean,
): number {
  if (!enabled) return 0;
  let total = 0;
  for (let index = 0; index < frequenciesHz.length; index++) {
    const center = frequenciesHz[index];
    let spacing: number;
    if (frequenciesHz.length === 1) {
      spacing = 0.8;
    } else if (index === 0) {
      spacing = Math.log(frequenciesHz[1] / center);
    } else if (index === frequenciesHz.length - 1) {
      spacing = Math.log(center / frequenciesHz[index - 1]);
    } else {
      spacing =
        (Math.log(center / frequenciesHz[index - 1]) +
          Math.log(frequenciesHz[index + 1] / center)) /
        2.0;
    }
    const width = Math.max(spacing * 0.58, 0.18);
    const distance = Math.log(frequency / center) / width;
    total += (gainsDb[index] ?? 0) * Math.exp(-0.5 * distance * distance);
  }
  return total;
}

export function frequencyToRatio(frequency: number): number {
  return Math.log(clamp(frequency, 20, 20000) / 20) / Math.log(1000);
}

export function formatFrequency(value: number): string {
  if (value >= 1000) {
    const khz = value / 1000;
    return khz >= 10 ? `${Math.trunc(khz)} kHz` : `${khz.toFixed(1)} kHz`;
  }
  return `${value} Hz`;
}

export function formatAxisFrequency(value: number): string {
  if (value === 1000) return '1k';
  if (value === 10000) return '10k';
  return String(value);
}

export function formatDb(value: number): string {
  return value > 0 ? `+${value} dB` : `${value} dB`;
}

export function arraysEqual(a: readonly number[], b: readonly number[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}
