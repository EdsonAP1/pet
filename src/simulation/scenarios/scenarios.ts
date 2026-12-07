/**
 * Escenarios preconfigurados de comparación.
 *
 * Los tres escenarios se ejecutan con la MISMA semilla y la MISMA duración
 * de jornada, de modo que las diferencias observadas provienen únicamente de
 * los parámetros del proceso y no del azar.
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
    nombre: 'A · Producción normal',
    descripcion:
      'Parámetros de referencia: extrusión 6 s, moldeado 10 s, inspección 8 s, 2 % de defectuosos y sin fallas.',
    params: createDefaultParams({
      seed: COMMON_SEED,
      failureMeanTime: 0,
      speedMultiplier: 10,
    }),
  },
  {
    id: 'B',
    nombre: 'B · Producción optimizada',
    descripcion:
      'Ciclos reducidos en la unidad de extrusión-soplado e inspección más ágil: mide la ganancia real de una mejora de proceso.',
    params: createDefaultParams({
      seed: COMMON_SEED,
      extrusionTime: 4.5,
      moldingTime: 7.5,
      inspectionTime: 5,
      transportTime: 2,
      intermediateCapacity: 8,
      defectRatePct: 2,
      failureMeanTime: 0,
      speedMultiplier: 10,
    }),
  },
  {
    id: 'C',
    nombre: 'C · Fallas industriales',
    descripcion:
      'Una avería cada 20 minutos con 5 minutos de reparación: cuantifica la pérdida de productividad y el desperdicio.',
    params: createDefaultParams({
      seed: COMMON_SEED,
      extrusionTime: 6,
      moldingTime: 10,
      inspectionTime: 8,
      transportTime: 3,
      intermediateCapacity: 6,
      defectRatePct: 2,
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
  };
}
