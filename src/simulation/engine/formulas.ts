/**
 * Fórmulas matemáticas del modelo.
 *
 * Todas las funciones son puras y sin estado, de modo que la interfaz y el
 * motor calculen exactamente lo mismo. Los tiempos se expresan en segundos
 * de simulación y las masas en gramos.
 */
import type { SimulationParams } from '../../types/simulation';

/** Fracción del tiempo de moldeado dedicada al soplado (el resto es enfriamiento). */
export const MOLD_BLOW_FRACTION = 0.6;

/** Segundos de jornada a partir de horas configuradas. */
export function shiftEndSeconds(shiftHours: number): number {
  return Math.max(0, shiftHours) * 3600;
}

/**
 * Capacidad teórica de una estación con ciclo unitario:
 * capacidad (unidades/h) = 3600 / tiempo de ciclo (s).
 */
export function theoreticalCapacityPerHour(cycleSeconds: number): number {
  if (!Number.isFinite(cycleSeconds) || cycleSeconds <= 0) return 0;
  return 3600 / cycleSeconds;
}

/**
 * Ciclo de la unidad coordinada extrusión + moldeado.
 * Ambas etapas son secuenciales sobre el mismo molde, por lo que el ciclo
 * efectivo es la suma (no el máximo) de los tiempos.
 */
export function combinedCycleSeconds(params: Pick<SimulationParams, 'extrusionTime' | 'moldingTime'>): number {
  return params.extrusionTime + params.moldingTime;
}

/** Capacidad teórica de la unidad de extrusión-soplado (envases/h). */
export function unitCapacityPerHour(
  params: Pick<SimulationParams, 'extrusionTime' | 'moldingTime'>,
): number {
  return theoreticalCapacityPerHour(combinedCycleSeconds(params));
}

/** Capacidad teórica de la estación de inspección (envases/h). */
export function inspectionCapacityPerHour(
  params: Pick<SimulationParams, 'inspectionTime'>,
): number {
  return theoreticalCapacityPerHour(params.inspectionTime);
}

/**
 * Capacidad teórica de la línea completa. Es el mínimo de las estaciones
 * en serie (la más lenta impone el ritmo) y nunca supera la capacidad de
 * la jornada.
 */
export function lineCapacityPerHour(
  params: Pick<SimulationParams, 'extrusionTime' | 'moldingTime' | 'inspectionTime'>,
): number {
  const unit = unitCapacityPerHour(params);
  const inspection = inspectionCapacityPerHour(params);
  if (unit <= 0 || inspection <= 0) return 0;
  return Math.min(unit, inspection);
}

/** Capacidad teórica de una jornada completa (envases). */
export function shiftCapacity(
  params: Pick<SimulationParams, 'extrusionTime' | 'moldingTime' | 'inspectionTime' | 'shiftHours'>,
): number {
  return lineCapacityPerHour(params) * Math.max(0, params.shiftHours);
}

/** Utilización productiva (%) = tiempo productivo / tiempo simulado × 100. */
export function utilizationPct(productiveSeconds: number, simulatedSeconds: number): number {
  if (!Number.isFinite(simulatedSeconds) || simulatedSeconds <= 0) return 0;
  return clamp((productiveSeconds / simulatedSeconds) * 100, 0, 100);
}

/** Calidad (%) = aprobados / (aprobados + rechazados) × 100. */
export function qualityPct(approved: number, rejected: number): number {
  const finished = approved + rejected;
  if (finished <= 0) return 0;
  return (approved / finished) * 100;
}

/** Tasa de producción (unidades/h) = unidades terminadas / horas simuladas. */
export function throughputPerHour(finishedUnits: number, simulatedSeconds: number): number {
  if (!Number.isFinite(simulatedSeconds) || simulatedSeconds <= 0) return 0;
  return finishedUnits / (simulatedSeconds / 3600);
}

/** Tasa de producción (unidades/min). */
export function throughputPerMinute(finishedUnits: number, simulatedSeconds: number): number {
  if (!Number.isFinite(simulatedSeconds) || simulatedSeconds <= 0) return 0;
  return finishedUnits / (simulatedSeconds / 60);
}

/** Segundos de soplado dentro de la etapa de moldeado. */
export function blowSeconds(params: Pick<SimulationParams, 'moldingTime'>): number {
  return params.moldingTime * MOLD_BLOW_FRACTION;
}

/** Segundos de enfriamiento dentro de la etapa de moldeado. */
export function coolingSeconds(params: Pick<SimulationParams, 'moldingTime'>): number {
  return params.moldingTime * (1 - MOLD_BLOW_FRACTION);
}

/** Materia prima que se retira como rebaba en cada unidad (g). */
export function trimPerUnitGrams(
  params: Pick<SimulationParams, 'gramsPerUnit' | 'bottleWeightGrams'>,
): number {
  return Math.max(0, params.gramsPerUnit - params.bottleWeightGrams);
}

/** Utilización de materia prima: masa convertida en producto / masa consumida. */
export function materialEfficiencyPct(productGrams: number, consumedGrams: number): number {
  if (consumedGrams <= 0) return 0;
  return clamp((productGrams / consumedGrams) * 100, 0, 100);
}

/** Restringe un número a un intervalo. */
export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

/** Redondeo seguro para presentación (evita -0). */
export function roundTo(value: number, decimals = 2): number {
  if (!Number.isFinite(value)) return 0;
  const factor = 10 ** decimals;
  const rounded = Math.round(value * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Formatea segundos de simulación como reloj HH:MM:SS.
 * Se usa en la interfaz para el reloj virtual.
 */
export function formatSimClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  return [hours, minutes, seconds].map((n) => String(n).padStart(2, '0')).join(':');
}

/** Formatea una duración corta en español (p. ej. "1 h 05 min"). */
export function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  if (hours > 0) return `${hours} h ${String(minutes).padStart(2, '0')} min`;
  if (minutes > 0) return `${minutes} min ${String(seconds).padStart(2, '0')} s`;
  return `${seconds} s`;
}
