/**
 * Escenarios preconfigurados de comparación.
 *
 * Los tres escenarios se ejecutan con la MISMA semilla y la MISMA duración
 * de jornada, de modo que la comparación es reproducible. Una sola semilla no describe toda
 * la variabilidad posible de las fallas y los defectos.
 */
import { SimulationEngine } from '../engine/SimulationEngine';
import { createDefaultParams } from '../engine/defaults';
import type { SimulationParams } from '../../types/simulation';

export type ScenarioId = 'A' | 'B' | 'C';

export interface ScenarioDefinition {
  id: ScenarioId;
  nombre: string;
  descripcion: string;
  params: SimulationParams;
}

/** Semilla común a todos los escenarios para que sean comparables. */
const COMMON_SEED = 42_424;

export const SCENARIOS: ScenarioDefinition[] = [
  {
    id: 'A',
    nombre: 'A · Realista',
    descripcion:
      'Condiciones de referencia para una jornada normal de producción.',
    params: createDefaultParams({
      seed: COMMON_SEED,
      failureMeanTime: 0,
      speedMultiplier: 10,
    }),
  },
  {
    id: 'B',
    nombre: 'B · Optimista',
    descripcion:
      'Menores tiempos de ciclo y menos rechazos, como supuesto de mejora alcanzable.',
    params: createDefaultParams({
      seed: COMMON_SEED,
      extrusionTime: 4.5,
      moldingTime: 7.5,
      inspectionTime: 5,
      transportTime: 2,
      intermediateCapacity: 8,
      defectRatePct: 1,
      failureMeanTime: 0,
      speedMultiplier: 10,
    }),
  },
  {
    id: 'C',
    nombre: 'C · Pesimista',
    descripcion:
      'Más defectos y averías, con una reparación más prolongada.',
    params: createDefaultParams({
      seed: COMMON_SEED,
      extrusionTime: 6,
      moldingTime: 10,
      inspectionTime: 8,
      transportTime: 3,
      intermediateCapacity: 6,
      defectRatePct: 5,
      failureMeanTime: 1200,
      repairTime: 300,
      speedMultiplier: 10,
    }),
  },
];

export interface ScenarioResult {
  id: ScenarioId;
  nombre: string;
  approved: number;
  rejected: number;
  scrapped: number;
  qualityPct: number;
  avgManufacturingSeconds: number;
  avgWaitingSeconds: number;
  utilizationExtrusora: number;
  utilizationSopladora: number;
  utilizationInspeccion: number;
  bottleneck: string;
  producedPerHour: number;
  simulatedSeconds: number;
  consumedGrams: number;
  boxesProduced: number;
  palletsProduced: number;
  dispatchedBottles: number;
  params: SimulationParams;
  /** Diferencia de aprobados frente al escenario realista. */
  approvedDifference: number;
  approvedDifferencePct: number | null;
  /** Escala visual relativa al mayor número de aprobados de la comparación. */
  approvedBarPct: number;
}

/**
 * Ejecuta un escenario completo de forma síncrona.
 * Al ser un motor puramente determinista, tarda milisegundos aunque la
 * jornada sea de 8 horas.
 */
export function runScenario(scenario: ScenarioDefinition): ScenarioResult {
  const engine = new SimulationEngine(scenario.params);
  engine.start();
  engine.runFullShift();
  const snapshot = engine.getSnapshot();

  const utilization = (id: 'extrusora' | 'sopladora' | 'inspeccion'): number =>
    snapshot.machines.find((machine) => machine.id === id)?.utilizationPct ?? 0;

  return {
    id: scenario.id,
    nombre: scenario.nombre,
    approved: snapshot.counts.approved,
    rejected: snapshot.counts.rejected,
    scrapped: snapshot.counts.scrapped,
    qualityPct: snapshot.qualityPct,
    avgManufacturingSeconds: snapshot.times.avgManufacturingSeconds,
    avgWaitingSeconds: snapshot.times.avgWaitingSeconds,
    utilizationExtrusora: utilization('extrusora'),
    utilizationSopladora: utilization('sopladora'),
    utilizationInspeccion: utilization('inspeccion'),
    bottleneck: snapshot.bottleneck.label,
    producedPerHour: snapshot.rates.perHour,
    simulatedSeconds: snapshot.clock,
    consumedGrams: snapshot.material.consumedGrams,
    boxesProduced: snapshot.logistics.boxesProduced,
    palletsProduced: snapshot.logistics.palletsProduced,
    dispatchedBottles: snapshot.logistics.dispatchedBottles,
    params: { ...scenario.params },
    approvedDifference: 0,
    approvedDifferencePct: null,
    approvedBarPct: 0,
  };
}

/** Compara los resultados con el modo realista, sin cálculos en los componentes. */
export function compareScenarios(scenarios: ScenarioDefinition[]): ScenarioResult[] {
  const results = scenarios.map(runScenario);
  const baseline = results.find((result) => result.id === 'A')?.approved ?? 0;
  const maxApproved = Math.max(0, ...results.map((result) => result.approved));
  return results.map((result) => ({
    ...result,
    approvedDifference: result.approved - baseline,
    approvedDifferencePct: baseline > 0 ? (result.approved - baseline) / baseline * 100 : null,
    approvedBarPct: maxApproved > 0 ? result.approved / maxApproved * 100 : 0,
  }));
}
