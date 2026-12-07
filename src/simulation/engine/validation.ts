/**
 * Validación y normalización de parámetros.
 *
 * El motor nunca debe recibir valores que produzcan divisiones entre cero,
 * ciclos de duración nula (bucles infinitos de eventos) o capacidades
 * negativas. La interfaz muestra los errores y el motor, como última línea
 * de defensa, normaliza los valores antes de simular.
 */
import type { SimulationParams } from '../../types/simulation';
import { clamp } from './formulas';

export type ParamField = keyof SimulationParams;

export interface ValidationIssue {
  field: ParamField;
  message: string;
  severity: 'error' | 'warning';
}

/** Límites operativos usados por la interfaz (sliders e inputs). */
export const PARAM_LIMITS: Record<ParamField, { min: number; max: number; step: number; unit: string }> = {
  shiftHours: { min: 0.5, max: 24, step: 0.5, unit: 'h' },
  extrusionTime: { min: 0.5, max: 120, step: 0.5, unit: 's' },
  moldingTime: { min: 1, max: 180, step: 0.5, unit: 's' },
  inspectionTime: { min: 0.5, max: 120, step: 0.5, unit: 's' },
  transportTime: { min: 0, max: 60, step: 0.5, unit: 's' },
  initialRawMaterialGrams: { min: 0, max: 5_000_000, step: 1000, unit: 'g' },
  gramsPerUnit: { min: 1, max: 500, step: 0.5, unit: 'g' },
  bottleWeightGrams: { min: 0.5, max: 500, step: 0.5, unit: 'g' },
  intermediateCapacity: { min: 1, max: 100, step: 1, unit: 'u' },
  defectRatePct: { min: 0, max: 100, step: 0.1, unit: '%' },
  failureMeanTime: { min: 0, max: 100_000, step: 60, unit: 's' },
  repairTime: { min: 0, max: 10_000, step: 10, unit: 's' },
  speedMultiplier: { min: 1, max: 100, step: 1, unit: 'x' },
  seed: { min: 0, max: 2_147_483_647, step: 1, unit: '' },
  workingDaysPerWeek: { min: 1, max: 7, step: 1, unit: 'd' },
  workingDaysPerMonth: { min: 1, max: 31, step: 1, unit: 'd' },
  hopperCapacityGrams: { min: 1000, max: 2_000_000, step: 1000, unit: 'g' },
  sackSizeGrams: { min: 1000, max: 500_000, step: 1000, unit: 'g' },
  replenishThresholdPct: { min: 0, max: 100, step: 5, unit: '%' },
  replenishTripTime: { min: 5, max: 3600, step: 5, unit: 's' },
  calibrationTime: { min: 0, max: 3600, step: 1, unit: 's' },
  sampleInterval: { min: 0, max: 86_400, step: 60, unit: 's' },
  sampleDuration: { min: 0, max: 3600, step: 5, unit: 's' },
  bottlesPerBox: { min: 1, max: 48, step: 1, unit: 'u' },
  boxesPerPallet: { min: 1, max: 120, step: 1, unit: 'u' },
  packingTimePerBottle: { min: 0.1, max: 60, step: 0.1, unit: 's' },
  sealingTime: { min: 0, max: 600, step: 1, unit: 's' },
  storageCapacityPallets: { min: 1, max: 200, step: 1, unit: 'u' },
  truckIntervalSeconds: { min: 60, max: 86_400, step: 60, unit: 's' },
  truckLoadTimePerPallet: { min: 1, max: 600, step: 1, unit: 's' },
  truckCapacityPallets: { min: 1, max: 60, step: 1, unit: 'u' },
};

/** Velocidades de simulación permitidas. */
export const ALLOWED_SPEEDS = [1, 5, 10, 50, 100] as const;

export type SimulationSpeed = (typeof ALLOWED_SPEEDS)[number];

/**
 * Valida los parámetros y devuelve la lista de problemas.
 * Un array vacío significa que la configuración es apta para simular.
 */
export function validateParams(params: SimulationParams): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  const error = (field: ParamField, message: string): void => {
    issues.push({ field, message, severity: 'error' });
  };
  const warning = (field: ParamField, message: string): void => {
    issues.push({ field, message, severity: 'warning' });
  };

  const finite = (field: ParamField): boolean => {
    const value = params[field];
    const ok = typeof value === 'number' && Number.isFinite(value);
    if (!ok) error(field, 'Debe ser un número válido.');
    return ok;
  };

  if (finite('shiftHours')) {
    if (params.shiftHours <= 0) error('shiftHours', 'La jornada debe ser mayor que 0 horas.');
    else if (params.shiftHours > 24) error('shiftHours', 'La jornada no puede superar 24 horas.');
  }

  for (const field of ['extrusionTime', 'moldingTime', 'inspectionTime'] as const) {
    if (!finite(field)) continue;
    if (params[field] <= 0) {
      error(field, 'El tiempo de proceso debe ser mayor que 0 para evitar divisiones entre cero.');
    } else if (params[field] > 600) {
      error(field, 'El tiempo de proceso no puede superar 600 segundos.');
    }
  }

  if (finite('transportTime') && params.transportTime < 0) {
    error('transportTime', 'El tiempo de transporte no puede ser negativo.');
  }

  if (finite('initialRawMaterialGrams') && params.initialRawMaterialGrams < 0) {
    error('initialRawMaterialGrams', 'La materia prima inicial no puede ser negativa.');
  }

  if (finite('gramsPerUnit') && params.gramsPerUnit <= 0) {
    error('gramsPerUnit', 'El consumo por envase debe ser mayor que 0.');
  }

  if (finite('bottleWeightGrams')) {
    if (params.bottleWeightGrams <= 0) {
      error('bottleWeightGrams', 'El peso del envase debe ser mayor que 0.');
    } else if (params.bottleWeightGrams > params.gramsPerUnit) {
      error(
        'bottleWeightGrams',
        'El peso del envase no puede exceder la materia prima consumida por unidad.',
      );
    }
  }

  if (finite('intermediateCapacity')) {
    if (params.intermediateCapacity < 1) {
      error('intermediateCapacity', 'La capacidad intermedia debe ser al menos 1 unidad.');
    } else if (!Number.isInteger(params.intermediateCapacity)) {
      error('intermediateCapacity', 'La capacidad intermedia debe ser un número entero.');
    }
  }

  if (finite('defectRatePct') && (params.defectRatePct < 0 || params.defectRatePct > 100)) {
    error('defectRatePct', 'El porcentaje de defectuosos debe estar entre 0 y 100.');
  }

  if (finite('failureMeanTime') && params.failureMeanTime < 0) {
    error('failureMeanTime', 'El tiempo medio entre fallas no puede ser negativo.');
  }

  if (finite('repairTime')) {
    if (params.repairTime < 0) {
      error('repairTime', 'El tiempo de reparación no puede ser negativo.');
    } else if (params.failureMeanTime > 0 && params.repairTime <= 0) {
      error('repairTime', 'Con fallas activas, el tiempo de reparación debe ser mayor que 0.');
    }
  }

  if (finite('speedMultiplier') && !ALLOWED_SPEEDS.includes(params.speedMultiplier as SimulationSpeed)) {
    error('speedMultiplier', `La velocidad debe ser una de: ${ALLOWED_SPEEDS.join(', ')}.`);
  }

  if (finite('seed')) {
    if (params.seed < 0 || !Number.isInteger(params.seed)) {
      error('seed', 'La semilla debe ser un entero no negativo.');
    }
  }

  if (finite('workingDaysPerWeek') && (params.workingDaysPerWeek < 1 || params.workingDaysPerWeek > 7)) {
    error('workingDaysPerWeek', 'Los días laborables por semana deben estar entre 1 y 7.');
  }

  if (finite('workingDaysPerMonth') && (params.workingDaysPerMonth < 1 || params.workingDaysPerMonth > 31)) {
    error('workingDaysPerMonth', 'Los días laborables por mes deben estar entre 1 y 31.');
  }

  // --- Materia prima y operarios -------------------------------------------
  if (finite('hopperCapacityGrams') && params.hopperCapacityGrams <= 0) {
    error('hopperCapacityGrams', 'La capacidad de la tolva debe ser mayor que 0.');
  }

  if (finite('sackSizeGrams') && params.sackSizeGrams <= 0) {
    error('sackSizeGrams', 'El tamaño del saco debe ser mayor que 0.');
  }

  if (finite('replenishThresholdPct') && (params.replenishThresholdPct < 0 || params.replenishThresholdPct > 100)) {
    error('replenishThresholdPct', 'El umbral de reabastecimiento debe estar entre 0 y 100 %.');
  }

  if (finite('replenishTripTime') && params.replenishTripTime <= 0) {
    error('replenishTripTime', 'El viaje de reabastecimiento debe durar más de 0 s.');
  }

  if (finite('calibrationTime') && params.calibrationTime < 0) {
    error('calibrationTime', 'El tiempo de calibración no puede ser negativo.');
  }

  if (finite('sampleInterval')) {
    if (params.sampleInterval < 0) {
      error('sampleInterval', 'El intervalo de muestreo no puede ser negativo.');
    } else if (params.sampleInterval > 0 && params.sampleDuration <= 0) {
      error('sampleDuration', 'Con muestreo activo, la duración de la muestra debe ser mayor que 0.');
    } else if (params.sampleInterval > 0 && params.sampleDuration >= params.sampleInterval) {
      error('sampleDuration', 'La muestra debe ser más corta que el intervalo entre muestras.');
    }
  }

  // --- Empaquetado y despacho ----------------------------------------------
  for (const field of ['bottlesPerBox', 'boxesPerPallet', 'storageCapacityPallets', 'truckCapacityPallets'] as const) {
    if (!finite(field)) continue;
    if (params[field] < 1) error(field, 'Debe ser al menos 1 unidad.');
    else if (!Number.isInteger(params[field])) error(field, 'Debe ser un número entero.');
  }

  if (finite('packingTimePerBottle') && params.packingTimePerBottle <= 0) {
    error('packingTimePerBottle', 'El tiempo de empaque por botella debe ser mayor que 0.');
  }

  if (finite('sealingTime') && params.sealingTime < 0) {
    error('sealingTime', 'El tiempo de sellado no puede ser negativo.');
  }

  if (finite('truckIntervalSeconds') && params.truckIntervalSeconds <= 0) {
    error('truckIntervalSeconds', 'El intervalo entre camiones debe ser mayor que 0.');
  }

  if (finite('truckLoadTimePerPallet') && params.truckLoadTimePerPallet <= 0) {
    error('truckLoadTimePerPallet', 'El tiempo de carga por palé debe ser mayor que 0.');
  }

  if (params.truckCapacityPallets > params.storageCapacityPallets) {
    warning(
      'truckCapacityPallets',
      'El camión admite más palés que el almacén: parte de la capacidad nunca se usará.',
    );
  }

  // Advertencias de coherencia física (no bloquean la simulación).
  if (params.gramsPerUnit > 0 && params.bottleWeightGrams > 0 && params.bottleWeightGrams < params.gramsPerUnit * 0.3) {
    warning(
      'bottleWeightGrams',
      'El envase usa menos del 30 % del material alimentado: se generará mucha rebaba.',
    );
  }

  if (params.extrusionTime > 0 && params.moldingTime > 0 && params.extrusionTime > params.moldingTime * 4) {
    warning('extrusionTime', 'La extrusión domina el ciclo; la unidad quedará limitada por el extrusor.');
  }

  return issues;
}

/** True si no hay errores bloqueantes. */
export function isParamsValid(params: SimulationParams): boolean {
  return !validateParams(params).some((issue) => issue.severity === 'error');
}

/**
 * Normaliza los parámetros a un rango seguro.
 *
 * Se aplica siempre antes de crear un motor, de modo que ninguna entrada
 * inválida (teclado, URL, escenario corrupto) pueda colgar la simulación.
 */
export function normalizeParams(params: SimulationParams): SimulationParams {
  const numeric = (field: ParamField, fallback: number): number => {
    const value = params[field];
    return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  };

  const gramsPerUnit = Math.max(0.5, numeric('gramsPerUnit', 32));
  const bottleWeight = clamp(numeric('bottleWeightGrams', 30), 0.1, gramsPerUnit);

  return {
    shiftHours: clamp(numeric('shiftHours', 8), 0.1, 24),
    extrusionTime: clamp(numeric('extrusionTime', 6), 0.1, 3600),
    moldingTime: clamp(numeric('moldingTime', 10), 0.1, 3600),
    inspectionTime: clamp(numeric('inspectionTime', 8), 0.1, 3600),
    transportTime: clamp(numeric('transportTime', 3), 0, 3600),
    initialRawMaterialGrams: Math.max(0, numeric('initialRawMaterialGrams', 200_000)),
    gramsPerUnit,
    bottleWeightGrams: bottleWeight,
    intermediateCapacity: Math.max(1, Math.round(numeric('intermediateCapacity', 6))),
    defectRatePct: clamp(numeric('defectRatePct', 2), 0, 100),
    failureMeanTime: Math.max(0, numeric('failureMeanTime', 0)),
    repairTime: Math.max(0, numeric('repairTime', 300)),
    speedMultiplier: ALLOWED_SPEEDS.includes(numeric('speedMultiplier', 10) as SimulationSpeed)
      ? numeric('speedMultiplier', 10)
      : 10,
    seed: Math.max(0, Math.floor(numeric('seed', 12345))),
    workingDaysPerWeek: clamp(Math.round(numeric('workingDaysPerWeek', 5)), 1, 7),
    workingDaysPerMonth: clamp(Math.round(numeric('workingDaysPerMonth', 22)), 1, 31),
    hopperCapacityGrams: clamp(numeric('hopperCapacityGrams', 30_000), 1000, 2_000_000),
    sackSizeGrams: clamp(numeric('sackSizeGrams', 20_000), 1000, 500_000),
    replenishThresholdPct: clamp(numeric('replenishThresholdPct', 35), 0, 95),
    replenishTripTime: clamp(numeric('replenishTripTime', 45), 5, 3600),
    calibrationTime: clamp(numeric('calibrationTime', 8), 0, 3600),
    sampleInterval: Math.max(0, numeric('sampleInterval', 900)),
    sampleDuration: clamp(numeric('sampleDuration', 20), 0, 3600),
    bottlesPerBox: clamp(Math.round(numeric('bottlesPerBox', 12)), 1, 48),
    boxesPerPallet: clamp(Math.round(numeric('boxesPerPallet', 24)), 1, 120),
    packingTimePerBottle: clamp(numeric('packingTimePerBottle', 0.9), 0.1, 60),
    sealingTime: clamp(numeric('sealingTime', 6), 0, 600),
    storageCapacityPallets: clamp(Math.round(numeric('storageCapacityPallets', 24)), 1, 200),
    truckIntervalSeconds: clamp(numeric('truckIntervalSeconds', 1200), 60, 86_400),
    truckLoadTimePerPallet: clamp(numeric('truckLoadTimePerPallet', 12), 1, 600),
    truckCapacityPallets: clamp(Math.round(numeric('truckCapacityPallets', 18)), 1, 60),
  };
}
