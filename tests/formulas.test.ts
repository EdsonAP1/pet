/**
 * Pruebas de las fórmulas y de la validación de parámetros.
 */
import { describe, expect, it } from 'vitest';
import {
  blowSeconds,
  combinedCycleSeconds,
  coolingSeconds,
  formatSimClock,
  inspectionCapacityPerHour,
  lineCapacityPerHour,
  qualityPct,
  shiftCapacity,
  theoreticalCapacityPerHour,
  throughputPerHour,
  trimPerUnitGrams,
  unitCapacityPerHour,
  utilizationPct,
} from '@/simulation/engine/formulas';
import { isParamsValid, normalizeParams, validateParams } from '@/simulation/engine/validation';
import { createDefaultParams } from '@/simulation/engine/defaults';

describe('fórmulas de capacidad', () => {
  it('capacidad de una estación = 3600 / tiempo de ciclo', () => {
    expect(theoreticalCapacityPerHour(16)).toBe(225);
    expect(theoreticalCapacityPerHour(8)).toBe(450);
    expect(theoreticalCapacityPerHour(0)).toBe(0);
    expect(theoreticalCapacityPerHour(-4)).toBe(0);
  });

  it('el ciclo combinado suma extrusión y moldeado', () => {
    expect(combinedCycleSeconds({ extrusionTime: 6, moldingTime: 10 })).toBe(16);
    expect(unitCapacityPerHour({ extrusionTime: 6, moldingTime: 10 })).toBeCloseTo(225, 9);
  });

  it('la capacidad de la línea es la estación más lenta', () => {
    const params = { extrusionTime: 6, moldingTime: 10, inspectionTime: 8 };
    expect(inspectionCapacityPerHour(params)).toBe(450);
    expect(lineCapacityPerHour(params)).toBeCloseTo(225, 9);
  });

  it('la capacidad de jornada usa las horas configuradas', () => {
    expect(shiftCapacity({ extrusionTime: 6, moldingTime: 10, inspectionTime: 8, shiftHours: 8 })).toBeCloseTo(
      1800,
      6,
    );
  });
});

describe('fórmulas de calidad y utilización', () => {
  it('calidad = aprobados / terminados × 100', () => {
    expect(qualityPct(98, 2)).toBe(98);
    expect(qualityPct(0, 0)).toBe(0);
    expect(qualityPct(0, 10)).toBe(0);
  });

  it('utilización = productivo / simulado × 100 y se acota a 0-100', () => {
    expect(utilizationPct(50, 100)).toBe(50);
    expect(utilizationPct(0, 0)).toBe(0);
    expect(utilizationPct(150, 100)).toBe(100);
  });

  it('tasa de producción = terminadas / tiempo simulado', () => {
    expect(throughputPerHour(100, 3600)).toBe(100);
    expect(throughputPerHour(50, 1800)).toBe(100);
    expect(throughputPerHour(10, 0)).toBe(0);
  });
});

describe('reparto de tiempos y rebaba', () => {
  it('el enfriamiento ocupa la mayor parte del tiempo de moldeado', () => {
    expect(blowSeconds({ moldingTime: 10 })).toBeCloseTo(3, 9);
    expect(coolingSeconds({ moldingTime: 10 })).toBeCloseTo(7, 9);
    expect(blowSeconds({ moldingTime: 10 }) + coolingSeconds({ moldingTime: 10 })).toBeCloseTo(10, 9);
  });

  it('la rebaba es la diferencia entre consumo y peso del envase', () => {
    expect(trimPerUnitGrams({ gramsPerUnit: 32, bottleWeightGrams: 30 })).toBe(2);
    expect(trimPerUnitGrams({ gramsPerUnit: 30, bottleWeightGrams: 32 })).toBe(0);
  });

  it('el reloj virtual se formatea como HH:MM:SS', () => {
    expect(formatSimClock(0)).toBe('00:00:00');
    expect(formatSimClock(3661)).toBe('01:01:01');
    expect(formatSimClock(8 * 3600)).toBe('08:00:00');
  });
});

describe('validación de parámetros', () => {
  const valid = createDefaultParams();

  it('los valores por defecto son válidos', () => {
    expect(validateParams(valid)).toHaveLength(0);
    expect(isParamsValid(valid)).toBe(true);
  });

  it('rechaza tiempos de proceso nulos o negativos (evita división entre cero)', () => {
    for (const field of ['extrusionTime', 'moldingTime', 'inspectionTime'] as const) {
      const params = { ...valid, [field]: 0 };
      const issues = validateParams(params);
      expect(issues.some((issue) => issue.field === field && issue.severity === 'error')).toBe(true);
      expect(isParamsValid(params)).toBe(false);
    }
  });

  it('rechaza capacidades inválidas', () => {
    expect(isParamsValid({ ...valid, intermediateCapacity: 0 })).toBe(false);
    expect(isParamsValid({ ...valid, intermediateCapacity: 2.5 })).toBe(false);
  });

  it('rechaza jornadas negativas o jornadas mayores a 24 h', () => {
    expect(isParamsValid({ ...valid, shiftHours: -1 })).toBe(false);
    expect(isParamsValid({ ...valid, shiftHours: 25 })).toBe(false);
  });

  it('rechaza un peso de envase mayor que la materia prima por unidad', () => {
    expect(isParamsValid({ ...valid, bottleWeightGrams: 40 })).toBe(false);
  });

  it('rechaza porcentajes de defectuosos fuera de rango', () => {
    expect(isParamsValid({ ...valid, defectRatePct: -1 })).toBe(false);
    expect(isParamsValid({ ...valid, defectRatePct: 101 })).toBe(false);
  });

  it('exige reparación positiva si hay fallas activas', () => {
    expect(isParamsValid({ ...valid, failureMeanTime: 600, repairTime: 0 })).toBe(false);
    expect(isParamsValid({ ...valid, failureMeanTime: 0, repairTime: 0 })).toBe(true);
  });

  it('solo admite las velocidades previstas', () => {
    expect(isParamsValid({ ...valid, speedMultiplier: 3 })).toBe(false);
    expect(isParamsValid({ ...valid, speedMultiplier: 50 })).toBe(true);
  });

  it('normaliza valores extremos a un rango seguro', () => {
    const normalized = normalizeParams({
      ...valid,
      shiftHours: Number.NaN,
      extrusionTime: 0,
      moldingTime: -5,
      inspectionTime: Number.POSITIVE_INFINITY,
      intermediateCapacity: 0,
      defectRatePct: 500,
      seed: -3,
      speedMultiplier: 3,
    });

    expect(normalized.extrusionTime).toBeGreaterThan(0);
    expect(normalized.moldingTime).toBeGreaterThan(0);
    expect(normalized.inspectionTime).toBeGreaterThan(0);
    expect(normalized.intermediateCapacity).toBeGreaterThanOrEqual(1);
    expect(normalized.defectRatePct).toBeLessThanOrEqual(100);
    expect(normalized.seed).toBeGreaterThanOrEqual(0);
    expect(normalized.speedMultiplier).toBe(10);
    expect(Number.isFinite(normalized.shiftHours)).toBe(true);
    expect(isParamsValid(normalized)).toBe(true);
  });
});
