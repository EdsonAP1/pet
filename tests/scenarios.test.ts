/**
 * Pruebas de los escenarios de comparación y de la exportación.
 */
import { describe, expect, it } from 'vitest';
import { SCENARIOS, compareScenarios, runScenario } from '@/simulation/scenarios/scenarios';
import { buildCsvReport, buildJsonReport } from '@/utils/export';
import { SimulationEngine } from '@/simulation/engine/SimulationEngine';

function scenarioResult(id: 'A' | 'B' | 'C') {
  const scenario = SCENARIOS.find((item) => item.id === id);
  if (!scenario) throw new Error(`Escenario ${id} no encontrado`);
  return runScenario(scenario);
}

function snapshotDe(id: 'A' | 'B' | 'C') {
  const scenario = SCENARIOS.find((item) => item.id === id);
  if (!scenario) throw new Error(`Escenario ${id} no encontrado`);
  const engine = new SimulationEngine(scenario.params);
  engine.start();
  engine.runFullShift();
  return engine.getSnapshot();
}

describe('escenarios', () => {
  it('existen los tres escenarios exigidos', () => {
    expect(SCENARIOS.map((scenario) => scenario.id)).toEqual(['A', 'B', 'C']);
  });

  it('un escenario es reproducible con la misma semilla', () => {
    const first = scenarioResult('A');
    const second = scenarioResult('A');

    expect(second.approved).toBe(first.approved);
    expect(second.rejected).toBe(first.rejected);
    expect(second.qualityPct).toBeCloseTo(first.qualityPct, 9);
  });

  it('el escenario optimizado produce más que el normal', () => {
    const normal = scenarioResult('A');
    const optimizado = scenarioResult('B');

    expect(optimizado.approved).toBeGreaterThan(normal.approved);
    expect(optimizado.producedPerHour).toBeGreaterThan(normal.producedPerHour);
  });

  it('el escenario con fallas produce menos y genera desperdicio', () => {
    const normal = scenarioResult('A');
    const fallas = scenarioResult('C');

    expect(fallas.approved).toBeLessThan(normal.approved);
    expect(fallas.scrapped).toBeGreaterThan(0);
    expect(fallas.avgWaitingSeconds).toBeGreaterThan(0);
  });

  it('calcula la comparación frente al realista y conserva los parámetros usados', () => {
    const results = compareScenarios(SCENARIOS);
    const base = results.find((result) => result.id === 'A');
    const optimista = results.find((result) => result.id === 'B');
    expect(base).toBeDefined();
    expect(optimista).toBeDefined();
    expect(base!.approvedDifference).toBe(0);
    expect(optimista!.approvedDifference).toBe(optimista!.approved - base!.approved);
    expect(optimista!.approvedDifferencePct).toBeCloseTo((optimista!.approved - base!.approved) / base!.approved * 100);
    expect(optimista!.approvedBarPct).toBe(100);
    expect(optimista!.params.seed).toBe(base!.params.seed);
    expect(optimista!.boxesProduced).toBeGreaterThan(0);
  });

  it('no divide por cero cuando el modo realista no produce', () => {
    const scenarios = SCENARIOS.map((scenario) => ({ ...scenario, params: { ...scenario.params, initialRawMaterialGrams: 0 } }));
    const results = compareScenarios(scenarios);
    expect(results.every((result) => result.approved === 0 && result.approvedDifferencePct === null && result.approvedBarPct === 0)).toBe(true);
  });

  it('todos los escenarios simulan la misma jornada', () => {
    const results = SCENARIOS.map((scenario) => runScenario(scenario));
    const durations = new Set(results.map((result) => result.simulatedSeconds));
    expect(durations.size).toBe(1);
    expect([...durations][0]).toBe(8 * 3600);
  });
});

describe('exportación', () => {
  it('el CSV contiene todas las secciones y usa punto y coma', () => {
    const snapshot = snapshotDe('A');
    const csv = buildCsvReport(snapshot, [scenarioResult('A')]);

    expect(csv).toContain('REPORTE DE SIMULACIÓN');
    expect(csv).toContain('PARÁMETROS');
    expect(csv).toContain('INDICADORES GLOBALES');
    expect(csv).toContain('MATERIA PRIMA');
    expect(csv).toContain('MÁQUINAS');
    expect(csv).toContain('SERIE POR MINUTO');
    expect(csv).toContain('COMPARACIÓN DE ESCENARIOS');
    expect(csv.split('\r\n').length).toBeGreaterThan(50);
    expect(csv).toContain('Balance cerrado;SÍ');
  });

  it('el JSON es válido y contiene los bloques esperados', () => {
    const snapshot = snapshotDe('B');
    const json = buildJsonReport(snapshot, [scenarioResult('B')]);
    const parsed = JSON.parse(json) as Record<string, unknown>;

    expect(parsed.meta).toBeDefined();
    expect(parsed.parametros).toBeDefined();
    expect(parsed.indicadores).toBeDefined();
    expect(parsed.materiaPrima).toBeDefined();
    expect(parsed.maquinas).toBeDefined();
    expect(parsed.serie).toBeDefined();
    expect(parsed.escenarios).toBeDefined();

    const indicadores = parsed.indicadores as { cuelloDeBotella: { machine: string } };
    expect(['extrusora', 'sopladora', 'inspeccion']).toContain(indicadores.cuelloDeBotella.machine);
  });

  it('la conservación de materia prima se cumple en una jornada completa', () => {
    const snapshot = snapshotDe('C');
    expect(snapshot.conservation.balanced).toBe(true);
    expect(snapshot.counts.approved + snapshot.counts.rejected).toBeGreaterThan(0);
  });
});

describe('eficiencia de línea', () => {
  it('compara la tasa real con la capacidad teórica y detecta el cuello humano', () => {
    const snapshot = snapshotDe('A');
    const expected = Math.min(
      100,
      (snapshot.rates.perHour / snapshot.capacity.linePerHour) * 100,
    );

    expect(snapshot.efficiency.lineEfficiencyPct).toBeCloseTo(expected, 6);
    expect(snapshot.efficiency.lineEfficiencyPct).toBeGreaterThan(0);
    expect(snapshot.efficiency.lineEfficiencyPct).toBeLessThanOrEqual(100);
    expect(snapshot.efficiency.bottlesPerShift).toBeCloseTo(
      snapshot.rates.perHour * snapshot.params.shiftHours,
      6,
    );
    expect(snapshot.efficiency.humanBottleneckId).not.toBeNull();
    expect(snapshot.efficiency.humanBottleneckUtilization).toBeGreaterThanOrEqual(0);
  });
});
