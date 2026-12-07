/**
 * Pruebas de los tres operarios y de la gestión de materia prima.
 *
 * Verifican que el trabajo humano tiene consecuencias reales en la línea:
 * la tolva se vacía, el operario 1 la repone, sin sacos la producción se
 * detiene y la calibración retrasa el arranque.
 */
import { describe, expect, it } from 'vitest';
import { SimulationEngine } from '@/simulation/engine/SimulationEngine';
import { createDefaultParams } from '@/simulation/engine/defaults';
import { WORKER_IDS } from '@/simulation/workers/definitions';
import type { SimulationParams } from '@/types/simulation';

function params(overrides: Partial<SimulationParams> = {}): SimulationParams {
  return createDefaultParams({
    shiftHours: 1,
    extrusionTime: 6,
    moldingTime: 10,
    inspectionTime: 8,
    transportTime: 2,
    gramsPerUnit: 32,
    bottleWeightGrams: 30,
    intermediateCapacity: 8,
    defectRatePct: 0,
    failureMeanTime: 0,
    repairTime: 60,
    seed: 909,
    calibrationTime: 0,
    sampleInterval: 0,
    ...overrides,
  });
}

function runFor(config: SimulationParams, seconds: number): SimulationEngine {
  const engine = new SimulationEngine(config);
  engine.start();
  engine.advanceTo(seconds);
  return engine;
}

describe('calibración del molde', () => {
  it('sin calibración la producción arranca de inmediato', () => {
    const engine = runFor(params({ calibrationTime: 0 }), 2000);
    const workers = engine.getSnapshot().workers;
    expect(workers.find((worker) => worker.id === 'operario2')?.tasksCompleted).toBe(0);
    expect(engine.getAllUnits().length).toBeGreaterThan(0);
  });

  it('la calibración retrasa la primera unidad exactamente su duración', () => {
    const base = runFor(params({ calibrationTime: 0 }), 120);
    const calibrado = runFor(params({ calibrationTime: 30 }), 120);

    const firstBase = base
      .getAllUnits()
      .filter((unit) => unit.finishedAt !== null)
      .sort((a, b) => (a.finishedAt ?? 0) - (b.finishedAt ?? 0))[0];
    const firstCalibrado = calibrado
      .getAllUnits()
      .filter((unit) => unit.finishedAt !== null)
      .sort((a, b) => (a.finishedAt ?? 0) - (b.finishedAt ?? 0))[0];

    expect(firstBase?.finishedAt).toBe(26); // 6 + 10 + 2 de cinta + 8 de inspección
    expect(firstCalibrado?.finishedAt).toBe(56); // 30 s de calibración + 26 s de proceso

    const worker2 = calibrado.getSnapshot().workers.find((worker) => worker.id === 'operario2');
    expect(worker2?.tasksCompleted).toBe(1);
    expect(worker2?.time.calibrando).toBeGreaterThanOrEqual(30);
  });

  it('mientras calibra, la unidad de extrusión no produce', () => {
    const engine = new SimulationEngine(params({ calibrationTime: 60 }));
    engine.start();
    engine.advanceTo(50);

    const snapshot = engine.getSnapshot();
    expect(snapshot.counts.created).toBe(0);
    expect(snapshot.machines.find((machine) => machine.id === 'extrusora')?.status).toBe('esperando');
  });
});

describe('reabastecimiento de materia prima', () => {
  it('el operario 1 repone la tolva cuando baja el nivel', () => {
    const engine = runFor(
      params({
        hopperCapacityGrams: 3000,
        sackSizeGrams: 2000,
        replenishThresholdPct: 40,
        replenishTripTime: 40,
        initialRawMaterialGrams: 200_000,
      }),
      2600,
    );

    const snapshot = engine.getSnapshot();
    const worker1 = snapshot.workers.find((worker) => worker.id === 'operario1');

    expect(worker1?.tasksCompleted).toBeGreaterThan(0);
    expect(worker1?.handled).toBeGreaterThan(0);
    expect(worker1?.time.caminando).toBeGreaterThan(0);
    expect(snapshot.material.hopperGrams).toBeGreaterThan(0);
    expect(snapshot.material.warehouseGrams).toBeLessThan(200_000 - 3000);
    expect(snapshot.counts.created).toBeGreaterThan(93); // más que una sola carga de tolva
  });

  it('sin sacos en el almacén la producción se detiene de verdad', () => {
    const engine = runFor(
      params({
        hopperCapacityGrams: 3000,
        sackSizeGrams: 2000,
        initialRawMaterialGrams: 3000, // solo cabe en la tolva: almacén vacío
      }),
      3000,
    );

    const snapshot = engine.getSnapshot();
    expect(snapshot.counts.created).toBe(93); // 3000 g / 32 g
    expect(snapshot.material.warehouseGrams).toBe(0);
    expect(snapshot.material.hopperGrams).toBeLessThan(32);
    expect(snapshot.workers.find((worker) => worker.id === 'operario1')?.tasksCompleted).toBe(0);
  });

  it('la materia prima se conserva con tolva y almacén', () => {
    const engine = runFor(
      params({
        hopperCapacityGrams: 5000,
        sackSizeGrams: 3000,
        initialRawMaterialGrams: 120_000,
        replenishTripTime: 30,
      }),
      2000,
    );
    const snapshot = engine.getSnapshot();

    expect(snapshot.conservation.balanced).toBe(true);
    expect(
      snapshot.material.hopperGrams + snapshot.material.warehouseGrams,
    ).toBeCloseTo(snapshot.material.remainingGrams, 3);
  });

  it('el operario 1 no actúa si la tolva está llena', () => {
    const engine = runFor(
      params({
        hopperCapacityGrams: 30_000,
        initialRawMaterialGrams: 200_000,
        replenishTripTime: 30,
      }),
      600,
    );
    const worker1 = engine.getSnapshot().workers.find((worker) => worker.id === 'operario1');
    expect(worker1?.tasksCompleted).toBe(0);
    expect(worker1?.time.disponible).toBeGreaterThan(0);
  });
});

describe('muestreo de calidad', () => {
  it('el operario 3 retira muestras periódicas', () => {
    const engine = runFor(
      params({ sampleInterval: 300, sampleDuration: 20, shiftHours: 1 }),
      1000,
    );
    const worker3 = engine.getSnapshot().workers.find((worker) => worker.id === 'operario3');

    expect(worker3?.tasksCompleted).toBeGreaterThanOrEqual(2);
    expect(worker3?.time.inspeccionando).toBeGreaterThan(0);
  });

  it('sin muestreo el operario 3 permanece disponible', () => {
    const engine = runFor(params({ sampleInterval: 0 }), 1000);
    const worker3 = engine.getSnapshot().workers.find((worker) => worker.id === 'operario3');
    expect(worker3?.tasksCompleted).toBe(0);
    expect(worker3?.state).toBe('disponible');
  });
});

describe('estadísticas de los operarios', () => {
  it('los tiempos de cada operario suman el tiempo simulado', () => {
    const engine = runFor(
      params({
        calibrationTime: 12,
        sampleInterval: 300,
        sampleDuration: 20,
        hopperCapacityGrams: 4000,
        sackSizeGrams: 2500,
        replenishTripTime: 35,
      }),
      2400,
    );
    const snapshot = engine.getSnapshot();

    expect(snapshot.workers).toHaveLength(3);
    for (const worker of snapshot.workers) {
      const total = Object.values(worker.time).reduce((sum, value) => sum + value, 0);
      expect(total).toBeCloseTo(snapshot.clock, 4);
      expect(worker.utilizationPct).toBeGreaterThanOrEqual(0);
      expect(worker.utilizationPct).toBeLessThanOrEqual(100);
    }
  });

  it('los tres operarios existen y tienen puesto asignado', () => {
    const engine = runFor(params(), 120);
    const workers = engine.getSnapshot().workers;
    expect(workers.map((worker) => worker.id)).toEqual([...WORKER_IDS]);
  });

  it('la simulación con operarios sigue siendo reproducible', () => {
    const config = params({
      calibrationTime: 10,
      sampleInterval: 250,
      sampleDuration: 15,
      hopperCapacityGrams: 4000,
      sackSizeGrams: 2500,
      defectRatePct: 8,
    });
    const first = runFor(config, 1800).getSnapshot();
    const second = runFor(config, 1800).getSnapshot();

    expect(second.counts).toEqual(first.counts);
    expect(second.material).toEqual(first.material);
    expect(second.workers.map((worker) => worker.tasksCompleted)).toEqual(
      first.workers.map((worker) => worker.tasksCompleted),
    );
  });
});
