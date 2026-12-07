/**
 * PRUEBA DETERMINISTA DE REFERENCIA
 *
 * Configuración exigida por la especificación:
 *  - extrusión 6 s, moldeado y enfriamiento 10 s, inspección 8 s
 *  - transporte instantáneo, materia prima suficiente
 *  - sin fallas y sin defectos
 *  - unidad coordinada de extrusión + moldeado con ciclo de 16 s
 *
 * Resultados esperados:
 *  - primer envase termina en t = 24 s
 *  - segundo en t = 40 s
 *  - tercero en t = 56 s
 *  - en 60 s finalizan exactamente 3 envases
 *
 * Justificación: el ciclo combinado dura 16 s y es exclusivo (extrusión y
 * moldeado comparten el molde). Cada envase consume además 8 s de inspección,
 * por lo que el primero termina en 16 + 8 = 24 s y después se encadenan uno
 * cada 16 s.
 */
import { describe, expect, it } from 'vitest';
import { SimulationEngine } from '@/simulation/engine/SimulationEngine';
import { createDefaultParams } from '@/simulation/engine/defaults';

const REFERENCE_PARAMS = createDefaultParams({
  shiftHours: 1,
  extrusionTime: 6,
  moldingTime: 10,
  inspectionTime: 8,
  transportTime: 0,
  initialRawMaterialGrams: 1_000_000,
  gramsPerUnit: 32,
  bottleWeightGrams: 30,
  intermediateCapacity: 12,
  defectRatePct: 0,
  failureMeanTime: 0,
  repairTime: 0,
  seed: 2024,
  // El escenario de referencia aísla los tiempos de proceso: sin calibración
  // (actividad humana) y sin muestreo, para poder comparar 24/40/56 s.
  calibrationTime: 0,
  sampleInterval: 0,
});

function runReference(seconds: number): SimulationEngine {
  const engine = new SimulationEngine(REFERENCE_PARAMS);
  engine.start();
  engine.advanceTo(seconds);
  return engine;
}

describe('prueba determinista de referencia', () => {
  it('el primer envase termina en el segundo 24', () => {
    const engine = runReference(30);
    const finished = engine
      .getAllUnits()
      .filter((unit) => unit.finishedAt !== null)
      .sort((a, b) => a.id - b.id);

    expect(finished).toHaveLength(1);
    expect(finished[0]?.finishedAt).toBe(24);
  });

  it('encadena los envases en 24, 40 y 56 segundos', () => {
    const engine = runReference(60);
    const finished = engine
      .getAllUnits()
      .filter((unit) => unit.finishedAt !== null)
      .sort((a, b) => (a.finishedAt ?? 0) - (b.finishedAt ?? 0));

    expect(finished.map((unit) => unit.finishedAt)).toEqual([24, 40, 56]);
  });

  it('en 60 segundos finalizan exactamente tres envases', () => {
    const engine = runReference(60);
    const snapshot = engine.getSnapshot();

    expect(snapshot.counts.approved).toBe(3);
    expect(snapshot.counts.rejected).toBe(0);
    expect(snapshot.counts.scrapped).toBe(0);
    expect(snapshot.counts.created).toBe(4); // el cuarto está en proceso
    expect(snapshot.counts.inProcess).toBe(1);
  });

  it('la capacidad teórica de la unidad combinada es 225 envases/h', () => {
    const engine = runReference(60);
    const snapshot = engine.getSnapshot();
    expect(snapshot.capacity.combinedUnitPerHour).toBeCloseTo(225, 6);
  });
});
