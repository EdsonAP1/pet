/**
 * Pruebas del motor de simulación.
 *
 * Cubren las invariantes exigidas: trazabilidad de los tres procesos,
 * unicidad de productos, capacidad de colas, coherencia de contadores,
 * pausa, reinicio, fallas, determinismo y conservación de materia prima.
 */
import { describe, expect, it } from 'vitest';
import { SimulationEngine } from '@/simulation/engine/SimulationEngine';
import { createDefaultParams } from '@/simulation/engine/defaults';
import type { SimulationParams } from '@/types/simulation';

/** Configuración base rápida: jornada corta y tiempos pequeños. */
function baseParams(overrides: Partial<SimulationParams> = {}): SimulationParams {
  return createDefaultParams({
    shiftHours: 1,
    extrusionTime: 6,
    moldingTime: 10,
    inspectionTime: 8,
    transportTime: 2,
    initialRawMaterialGrams: 500_000,
    gramsPerUnit: 32,
    bottleWeightGrams: 30,
    intermediateCapacity: 6,
    defectRatePct: 2,
    failureMeanTime: 0,
    repairTime: 60,
    seed: 777,
    // Los operarios se prueban aparte; aquí se aísla el proceso mecánico.
    calibrationTime: 0,
    sampleInterval: 0,
    ...overrides,
  });
}

function runFor(params: SimulationParams, seconds: number): SimulationEngine {
  const engine = new SimulationEngine(params);
  engine.start();
  engine.advanceTo(seconds);
  return engine;
}

/** Resumen comparable para pruebas de determinismo. */
function summary(engine: SimulationEngine): unknown {
  const snapshot = engine.getSnapshot();
  return {
    clock: snapshot.clock,
    counts: snapshot.counts,
    material: snapshot.material,
    machines: snapshot.machines.map((machine) => ({
      id: machine.id,
      status: machine.status,
      cycles: machine.cyclesCompleted,
      failures: machine.failures,
      time: machine.time,
    })),
    series: snapshot.series,
  };
}

describe('trazabilidad del producto', () => {
  it('ninguna unidad terminada omite alguno de los tres procesos', () => {
    const engine = runFor(baseParams(), 1200);
    const finished = engine.getAllUnits().filter((unit) => unit.finishedAt !== null);

    expect(finished.length).toBeGreaterThan(10);

    for (const unit of finished) {
      // stage 3 solo se alcanza tras extrusión, moldeado/enfriamiento e inspección.
      expect(unit.stage).toBe(3);
      expect(unit.finishedAt ?? 0).toBeGreaterThanOrEqual(unit.createdAt + 6 + 10 + 8);
      expect(unit.defectRoll).not.toBeNull();
    }
  });

  it('no existen productos duplicados', () => {
    const engine = runFor(baseParams(), 1200);
    const units = engine.getAllUnits();
    const ids = new Set(units.map((unit) => unit.id));

    expect(ids.size).toBe(units.length);
    expect(units.every((unit) => unit.code === `EP-${String(unit.id).padStart(6, '0')}`)).toBe(true);
  });

  it('aprobados + rechazados coincide con la producción terminada', () => {
    const engine = runFor(baseParams({ defectRatePct: 15 }), 1800);
    const snapshot = engine.getSnapshot();
    const finished = engine.getAllUnits().filter((unit) => unit.finishedAt !== null);

    expect(snapshot.counts.approved + snapshot.counts.rejected).toBe(finished.length);
    expect(snapshot.counts.approved).toBe(finished.filter((unit) => unit.quality === 'aprobado').length);
    expect(snapshot.counts.rejected).toBe(finished.filter((unit) => unit.quality === 'rechazado').length);
    // Con la cadena de empaquetado, lo aprobado se reparte entre lo ya empaquetado
    // y lo que sigue en cola o dentro de una caja abierta.
    expect(
      snapshot.counts.stored + snapshot.logistics.pendingPacking + snapshot.logistics.openBoxBottles,
    ).toBe(snapshot.counts.approved);
  });

  it('el porcentaje de calidad se calcula sobre unidades terminadas', () => {
    const engine = runFor(baseParams({ defectRatePct: 10 }), 1800);
    const snapshot = engine.getSnapshot();
    const expected =
      (snapshot.counts.approved / (snapshot.counts.approved + snapshot.counts.rejected)) * 100;

    expect(snapshot.qualityPct).toBeCloseTo(expected, 9);
    expect(snapshot.qualityPct).toBeLessThan(100);
    expect(snapshot.qualityPct).toBeGreaterThan(70);
  });
});

describe('capacidad de colas y bloqueo', () => {
  it('la ocupación del almacenamiento intermedio nunca excede su capacidad', () => {
    const engine = new SimulationEngine(
      baseParams({ intermediateCapacity: 2, inspectionTime: 25, transportTime: 3 }),
    );
    engine.start();

    let guard = 0;
    while (engine.getClock() < 900 && guard < 50_000) {
      guard += 1;
      const advanced = engine.stepEvent();
      const snapshot = engine.getSnapshot();
      expect(snapshot.queues.occupancy).toBeLessThanOrEqual(snapshot.queues.intermediateCapacity);
      expect(snapshot.queues.intermediateLength).toBeLessThanOrEqual(snapshot.queues.intermediateCapacity);
      if (!advanced) break;
    }

    expect(guard).toBeGreaterThan(10);
  });

  it('una inspección lenta provoca bloqueo y reduce la producción', () => {
    const rapida = runFor(baseParams({ inspectionTime: 8, intermediateCapacity: 10 }), 1800);
    const lenta = runFor(baseParams({ inspectionTime: 30, intermediateCapacity: 2 }), 1800);

    expect(rapida.getSnapshot().counts.approved).toBeGreaterThan(lenta.getSnapshot().counts.approved);
    expect(
      lenta
        .getSnapshot()
        .machines.some((machine) => machine.time.bloqueada > 0),
    ).toBe(true);
  });
});

describe('materia prima', () => {
  it('la línea se detiene cuando no hay materia prima suficiente', () => {
    const params = baseParams({ initialRawMaterialGrams: 1000, gramsPerUnit: 32 });
    const engine = runFor(params, 3600);
    const snapshot = engine.getSnapshot();

    expect(snapshot.counts.created).toBe(31); // 31 × 32 g = 992 g
    expect(snapshot.material.remainingGrams).toBeCloseTo(8, 6);
    expect(snapshot.counts.approved + snapshot.counts.rejected).toBeLessThanOrEqual(31);
  });

  it('se conserva la materia prima: inicial = restante + producto + rechazo + desperdicio + rebaba + proceso', () => {
    const engine = runFor(baseParams({ defectRatePct: 12, failureMeanTime: 120, repairTime: 45 }), 2400);
    const snapshot = engine.getSnapshot();

    expect(snapshot.conservation.balanced).toBe(true);
    expect(Math.abs(snapshot.conservation.deltaGrams)).toBeLessThan(0.01);

    const total =
      snapshot.material.remainingGrams +
      snapshot.material.productGrams +
      snapshot.material.rejectGrams +
      snapshot.material.scrapGrams +
      snapshot.material.trimGrams +
      snapshot.material.inProcessGrams;
    expect(total).toBeCloseTo(snapshot.material.initialGrams, 4);
  });
});

describe('controles de simulación', () => {
  it('la pausa detiene el reloj virtual', () => {
    const engine = new SimulationEngine(baseParams());
    engine.start();
    engine.advanceTo(120);
    expect(engine.getClock()).toBe(120);

    engine.pause();
    engine.advanceTo(600);
    expect(engine.getClock()).toBe(120);

    engine.resume();
    engine.advanceTo(600);
    expect(engine.getClock()).toBe(600);
  });

  it('avanzar un evento mueve el reloj exactamente al siguiente evento', () => {
    const engine = new SimulationEngine(baseParams());
    engine.start();
    const before = engine.getClock();
    expect(engine.stepEvent()).toBe(true);
    expect(engine.getClock()).toBe(before); // el primer evento ocurre en t = 0
    expect(engine.stepEvent()).toBe(true);
    expect(engine.getClock()).toBe(6); // fin de la extrusión
  });

  it('reiniciar restablece el estado por completo', () => {
    const engine = runFor(baseParams(), 900);
    expect(engine.getAllUnits().length).toBeGreaterThan(0);

    engine.reset();
    expect(engine.getClock()).toBe(0);
    expect(engine.getStatus()).toBe('lista');
    expect(engine.getAllUnits()).toHaveLength(0);

    const snapshot = engine.getSnapshot();
    expect(snapshot.counts.created).toBe(0);
    expect(snapshot.counts.approved).toBe(0);
    expect(snapshot.material.consumedGrams).toBe(0);
  });

  it('detener una máquina interrumpe el ciclo y reactivarla lo reanuda', () => {
    const engine = new SimulationEngine(baseParams());
    engine.start();
    engine.advanceTo(3); // unidad en extrusión

    engine.stopMachine('sopladora');
    const stopped = engine.getSnapshot();
    expect(stopped.machines.find((machine) => machine.id === 'sopladora')?.status).toBe('detenida');
    expect(stopped.counts.scrapped).toBeGreaterThanOrEqual(1);

    engine.advanceTo(600);
    const stoppedProd = engine.getSnapshot().counts.created;
    expect(stoppedProd).toBe(1);

    engine.resumeMachine('sopladora');
    engine.advanceTo(900);
    expect(engine.getSnapshot().counts.created).toBeGreaterThan(stoppedProd);
  });

  it('una jornada completa se ejecuta sin avanzar de uno en uno', () => {
    const engine = new SimulationEngine(baseParams({ shiftHours: 8 }));
    engine.start();
    engine.runFullShift();

    expect(engine.getStatus()).toBe('finalizada');
    expect(engine.getClock()).toBe(8 * 3600);
    expect(engine.getSnapshot().counts.approved).toBeGreaterThan(1000);
  });
});

describe('fallas de maquinaria', () => {
  it('las fallas reducen la producción y generan desperdicio', () => {
    const sinFallas = runFor(baseParams({ failureMeanTime: 0 }), 3600);
    const conFallas = runFor(baseParams({ failureMeanTime: 60, repairTime: 120 }), 3600);

    const base = sinFallas.getSnapshot();
    const fallas = conFallas.getSnapshot();
    const totalFallas = fallas.machines.reduce((sum, machine) => sum + machine.failures, 0);

    expect(totalFallas).toBeGreaterThan(0);
    expect(fallas.counts.scrapped).toBeGreaterThan(0);
    expect(fallas.counts.approved).toBeLessThan(base.counts.approved);
    expect(fallas.machines.some((machine) => machine.time.averiada > 0)).toBe(true);
  });

  it('una máquina averiada sin reparación detiene la producción por completo', () => {
    const engine = runFor(baseParams({ failureMeanTime: 1, repairTime: 100_000 }), 1800);
    const snapshot = engine.getSnapshot();

    expect(snapshot.counts.approved).toBe(0);
    expect(snapshot.machines.some((machine) => machine.status === 'averiada')).toBe(true);
  });
});

describe('determinismo', () => {
  it('misma configuración y semilla producen el mismo resultado', () => {
    const params = baseParams({ defectRatePct: 25, failureMeanTime: 200, repairTime: 60 });
    const first = runFor(params, 2400);
    const second = runFor(params, 2400);

    expect(summary(second)).toEqual(summary(first));
  });

  it('semillas distintas producen decisiones de calidad distintas', () => {
    const a = runFor(baseParams({ defectRatePct: 30, seed: 1 }), 1800);
    const b = runFor(baseParams({ defectRatePct: 30, seed: 999_983 }), 1800);

    expect(a.getSnapshot().counts.rejected).not.toBe(b.getSnapshot().counts.rejected);
  });

  it('la velocidad de simulación no altera los resultados', () => {
    const lento = runFor(baseParams({ speedMultiplier: 1 }), 1800);
    const rapido = runFor(baseParams({ speedMultiplier: 100 }), 1800);

    expect(summary(lento)).toEqual(summary(rapido));
  });

  it('el tamaño del paso de avance no altera los resultados', () => {
    const params = baseParams({ defectRatePct: 8 });

    const unSoloSalto = new SimulationEngine(params);
    unSoloSalto.start();
    unSoloSalto.advanceTo(1200);

    const pasosPequenos = new SimulationEngine(params);
    pasosPequenos.start();
    for (let second = 0; second < 1200; second += 1) {
      pasosPequenos.advanceBy(1);
    }

    const pasosGrandes = new SimulationEngine(params);
    pasosGrandes.start();
    for (let second = 0; second < 1200; second += 137) {
      pasosGrandes.advanceTo(Math.min(second + 137, 1200));
    }

    expect(summary(pasosPequenos)).toEqual(summary(unSoloSalto));
    expect(summary(pasosGrandes)).toEqual(summary(unSoloSalto));
  });
});

describe('estadísticas derivadas', () => {
  it('la utilización nunca excede el 100 % ni es negativa', () => {
    const engine = runFor(baseParams({ failureMeanTime: 300, repairTime: 90 }), 2000);
    for (const machine of engine.getSnapshot().machines) {
      expect(machine.utilizationPct).toBeGreaterThanOrEqual(0);
      expect(machine.utilizationPct).toBeLessThanOrEqual(100);
      expect(machine.downtimePct).toBeGreaterThanOrEqual(0);
      expect(machine.downtimePct).toBeLessThanOrEqual(100);
    }
  });

  it('sin fallas ni defectos la producción se acerca a la capacidad teórica', () => {
    const params = baseParams({
      shiftHours: 8,
      transportTime: 0,
      defectRatePct: 0,
      failureMeanTime: 0,
      intermediateCapacity: 12,
      // Tolva grande: se aísla la capacidad teórica del reabastecimiento manual.
      hopperCapacityGrams: 200_000,
    });
    const engine = new SimulationEngine(params);
    engine.start();
    engine.runFullShift();
    const snapshot = engine.getSnapshot();

    // Un envase cada 16 s a partir del segundo 24: 1 + floor((28800 - 24) / 16)
    expect(snapshot.counts.approved).toBe(1799);
    expect(snapshot.rates.perHour).toBeCloseTo(224.875, 3);
    expect(snapshot.capacity.combinedUnitPerHour).toBeCloseTo(225, 6);
  });

  it('las proyecciones usan los días laborables configurados', () => {
    const engine = runFor(baseParams({ workingDaysPerWeek: 6, workingDaysPerMonth: 24 }), 1200);
    const snapshot = engine.getSnapshot();

    expect(snapshot.projections.weeklyUnits).toBeCloseTo(
      snapshot.projections.dailyUnits * 6,
      6,
    );
    expect(snapshot.projections.monthlyUnits).toBeCloseTo(
      snapshot.projections.dailyUnits * 24,
      6,
    );
  });

  it('el cuello de botella es la estación más lenta', () => {
    const engine = runFor(baseParams({ extrusionTime: 6, moldingTime: 10, inspectionTime: 8 }), 600);
    expect(engine.getSnapshot().bottleneck.machine).toBe('extrusora');

    const lenta = runFor(baseParams({ extrusionTime: 2, moldingTime: 3, inspectionTime: 20 }), 600);
    expect(lenta.getSnapshot().bottleneck.machine).toBe('inspeccion');
  });
});
