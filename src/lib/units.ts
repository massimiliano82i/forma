import type { Unit } from '../types';

/** One nanometer, expressed in millimeters. */
export const NM_IN_MM = 1e-6;

export const UNITS: Unit[] = ['nm', 'µm', 'mm', 'cm', 'm'];

const TO_MM: Record<Unit, number> = {
  nm: 1e-6,
  µm: 1e-3,
  mm: 1,
  cm: 10,
  m: 1000,
};

/** Decimal places needed so that 1 nm is visible in each unit. */
const DIGITS: Record<Unit, number> = {
  nm: 3,
  µm: 6,
  mm: 6,
  cm: 7,
  m: 9,
};

export function mmToUnit(mm: number, unit: Unit): number {
  return mm / TO_MM[unit];
}

export function unitToMm(value: number, unit: Unit): number {
  return value * TO_MM[unit];
}

export function mmToMeters(mm: number): number {
  return mm / 1000;
}

/** Round to the nearest nanometer. Coordinates stay in float64 millimeters. */
export function roundToNanometer(value: number): number {
  return Math.round(value / NM_IN_MM) * NM_IN_MM;
}

export function formatNumber(value: number, digits: number): string {
  return new Intl.NumberFormat('it-IT', {
    maximumFractionDigits: digits,
    minimumFractionDigits: 0,
  }).format(value);
}

export function formatMeasure(mm: number, unit: Unit): string {
  return formatNumber(mmToUnit(mm, unit), DIGITS[unit]);
}

export function formatPlain(value: number, digits = 2): string {
  return formatNumber(value, digits);
}

/** Accepts Italian (1.234,5) and plain decimals (1.5 or 1,5), including a leading sign. */
export function parseNumber(text: string): number | null {
  const cleaned = text.trim().replace(/\s/g, '');
  if (!cleaned || cleaned === '-' || cleaned === '+' || cleaned === ',' || cleaned === '.') return null;
  const sign = cleaned.startsWith('-') ? -1 : 1;
  const body = cleaned.replace(/^[+-]/, '');
  let normalized = body;
  const hasComma = body.includes(',');
  const hasDot = body.includes('.');
  if (hasComma && hasDot) {
    const lastComma = body.lastIndexOf(',');
    const lastDot = body.lastIndexOf('.');
    normalized = lastComma > lastDot
      ? body.replace(/\./g, '').replace(',', '.')
      : body.replace(/,/g, '');
  } else if (hasComma) {
    normalized = body.replace(/\./g, '').replace(',', '.');
  } else if (hasDot && /^\d{1,3}(\.\d{3})+$/.test(body)) {
    normalized = body.replace(/\./g, '');
  }
  const value = Number(normalized);
  return Number.isFinite(value) ? sign * value : null;
}

export function parseMeasure(text: string, unit: Unit): number | null {
  const value = parseNumber(text);
  if (value == null) return null;
  return unitToMm(value, unit);
}

const SNAP_STEPS_MM = [1e-6, 1e-5, 1e-4, 1e-3, 0.01, 0.1, 1, 5, 10, 50, 100, 500, 1000];

function nearly(a: number, b: number): boolean {
  return Math.abs(a - b) <= Math.max(1e-12, Math.abs(b) * 1e-6);
}

export function snapLabel(mm: number): string {
  if (mm >= 1000 && nearly(mm % 1000, 0)) return `${formatNumber(mm / 1000, 3)} m`;
  if (mm >= 10 && nearly(mm % 10, 0)) return `${formatNumber(mm / 10, 3)} cm`;
  if (mm >= 1) return `${formatNumber(mm, 3)} mm`;
  if (mm >= 0.001) return `${formatNumber(mm * 1000, 3)} µm`;
  return `${formatNumber(mm * 1e6, 3)} nm`;
}

export function nextSnap(mm: number): number {
  const index = SNAP_STEPS_MM.findIndex((step) => nearly(step, mm));
  const current = index >= 0 ? index : SNAP_STEPS_MM.findIndex((step) => step > mm);
  const next = current < 0 ? 0 : (current + 1) % SNAP_STEPS_MM.length;
  return SNAP_STEPS_MM[next] ?? 1;
}
