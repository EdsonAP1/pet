/**
 * Utilidades de formato numérico para la interfaz (español, Bolivia).
 */

const numberFormat = new Intl.NumberFormat('es-BO', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const decimalFormat = new Intl.NumberFormat('es-BO', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

const twoDecimalFormat = new Intl.NumberFormat('es-BO', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Entero con separador de miles. */
export function formatInt(value: number): string {
  if (!Number.isFinite(value)) return '—';
  return numberFormat.format(Math.round(value));
}

/** Un decimal. */
export function formatDecimal(value: number): string {
  if (!Number.isFinite(value)) return '—';
  return decimalFormat.format(value);
}

/** Dos decimales. */
export function formatPrecise(value: number): string {
  if (!Number.isFinite(value)) return '—';
  return twoDecimalFormat.format(value);
}

/** Porcentaje con un decimal. */
export function formatPct(value: number): string {
  if (!Number.isFinite(value)) return '—';
  return `${decimalFormat.format(value)} %`;
}

/** Gramos, convirtiendo a kilogramos cuando conviene. */
export function formatGrams(grams: number): string {
  if (!Number.isFinite(grams)) return '—';
  if (Math.abs(grams) >= 1000) return `${twoDecimalFormat.format(grams / 1000)} kg`;
  return `${numberFormat.format(Math.round(grams))} g`;
}

/** Segundos como reloj HH:MM:SS. */
export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  return [hours, minutes, seconds].map((n) => String(n).padStart(2, '0')).join(':');
}

/** Duración legible en español. */
export function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  if (hours > 0) return `${hours} h ${String(minutes).padStart(2, '0')} min`;
  if (minutes > 0) return `${minutes} min ${String(seconds).padStart(2, '0')} s`;
  return `${seconds} s`;
}

/** Hora de la jornada simulada a partir de los segundos transcurridos. */
export function formatShiftTime(seconds: number, startHour = 6): string {
  const total = startHour * 3600 + Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600) % 24;
  const minutes = Math.floor((total % 3600) / 60);
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

/** Fecha y hora local para nombres de archivo. */
export function timestampForFile(date = new Date()): string {
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}
