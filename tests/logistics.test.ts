/**
 * Pruebas de la cadena de empaquetado, paletizado, almacenamiento y despacho.
 *
 * Comprueban que las cajas y los palés se forman con el tamaño exacto, que no
 * se despacha producto inexistente, que la trazabilidad individual sobrevive
 * hasta el camión y que el almacén lleno bloquea la línea.
 */
import { describe, expect, it } from 'vitest';
import { SimulationEngine } from '@/simulation/engine/SimulationEngine';
import { createDefaultParams } from '@/simulation/engine/defaults';
import type { SimulationParams } from '@/types/simulation';

function params(overrides: Partial<SimulationParams> = {}): SimulationParams {
  return createDefaultParams({
    shiftHours: 1,
    extrusionTime: 6,
    moldingTime: 10,
    inspectionTime: 8,
    transportTime: 1,
    gramsPerUnit: 32,
    bottleWeightGrams: 30,
    intermediateCapacity: 10,
    defectRatePct: 0,
    failureMeanTime: 0,
    seed: 5150,
    calibrationTime: 0,
    sampleInterval: 0,
    hopperCapacityGrams: 200_000,
    bottlesPerBox: 6,
    boxesPerPallet: 5,
    packingTimePerBottle: 0.2,
    sealingTime: 1,
    storageCapacityPallets: 30,
    truckIntervalSeconds: 900,
    truckLoadTimePerPallet: 2,
    truckCapacityPallets: 20,
    ...overrides,
  });
}

function runFor(config: SimulationParams, seconds: number): SimulationEngine {
  const engine = new SimulationEngine(config);
  engine.start();
  engine.advanceTo(seconds);
  return engine;
}

describe('empaquetado', () => {
  it('cada caja sellada contiene exactamente las botellas configuradas', () => {
    const engine = runFor(params(), 1800);
    const logistics = engine.getSnapshot().logistics;

    expect(logistics.boxesProduced).toBeGreaterThan(5);
    expect(logistics.packedBottles).toBe(logistics.boxesProduced * logistics.bottlesPerBox);
    expect(logistics.openBoxBottles).toBeLessThan(logistics.bottlesPerBox);
  });

  it('solo se empaquetan botellas aprobadas', () => {
    const engine = runFor(params({ defectRatePct: 20 }), 1800);
    const snapshot = engine.getSnapshot();

    const packed = snapshot.counts.stored;
    expect(packed).toBeLessThanOrEqual(snapshot.counts.approved);
    expect(snapshot.counts.approved + snapshot.counts.rejected).toBeGreaterThan(packed);
  });

  it('los rechazados nunca entran en una caja', () => {
    const engine = runFor(params({ defectRatePct: 25 }), 1800);
    const rejected = engine.getAllUnits().filter((unit) => unit.quality === 'rechazado');

    expect(rejected.length).toBeGreaterThan(3);
    for (const unit of rejected) {
      expect(unit.boxId).toBeNull();
      expect(unit.state).toBe('rechazado');
    }
  });
});

describe('paletizado', () => {
  it('los palés se completan con el número exacto de cajas', () => {
    const engine = runFor(params({ boxesPerPallet: 4 }), 2400);
    const logistics = engine.getSnapshot().logistics;

    expect(logistics.palletsProduced).toBeGreaterThan(0);
    const boxesInPallets = logistics.palletsProduced * 4;
    expect(logistics.boxesProduced).toBeGreaterThanOrEqual(boxesInPallets);
    expect(logistics.boxesProduced - boxesInPallets).toBeLessThan(4);
  });

  it('el almacén lleno bloquea la línea y acumula producto pendiente', () => {
    const engine = runFor(
      params({
        storageCapacityPallets: 1,
        boxesPerPallet: 2,
        truckIntervalSeconds: 86_400,
      }),
      2400,
    );
    const snapshot = engine.getSnapshot();

    expect(snapshot.logistics.palletsInStorage).toBe(1);
    expect(snapshot.logistics.packagingBlocked).toBe(true);
    expect(snapshot.logistics.pendingPacking).toBeGreaterThan(0);
  });
});

describe('despacho', () => {
  it('el camión carga palés y salen de la planta', () => {
    const engine = runFor(params({ truckIntervalSeconds: 600 }), 3600);
    const logistics = engine.getSnapshot().logistics;

    expect(logistics.trucksSent).toBeGreaterThan(0);
    expect(logistics.dispatchedPallets).toBeGreaterThan(0);
    expect(logistics.dispatchedBottles).toBeGreaterThan(0);
  });

  it('no se despacha producto inexistente', () => {
    const engine = runFor(params({ truckIntervalSeconds: 300 }), 3600);
    const snapshot = engine.getSnapshot();

    expect(snapshot.logistics.dispatchedBottles).toBeLessThanOrEqual(snapshot.counts.stored);
    expect(snapshot.logistics.dispatchedPallets).toBeLessThanOrEqual(
      snapshot.logistics.palletsProduced,
    );
  });

  it('cada botella despachada conserva su trazabilidad completa', () => {
    const engine = runFor(params({ truckIntervalSeconds: 300 }), 3600);
    const dispatched = engine
      .getAllUnits()
      .filter((unit) => unit.state === 'despachado');

    expect(dispatched.length).toBeGreaterThan(0);
    for (const unit of dispatched) {
      expect(unit.boxId).not.toBeNull();
      expect(unit.palletId).not.toBeNull();
      expect(unit.truckId).not.toBeNull();
      expect(unit.finishedAt).not.toBeNull();
    }
  });

  it('la materia prima se conserva con la cadena completa', () => {
    const engine = runFor(params({ defectRatePct: 10 }), 2400);
    const snapshot = engine.getSnapshot();
    expect(snapshot.conservation.balanced).toBe(true);
  });
});
