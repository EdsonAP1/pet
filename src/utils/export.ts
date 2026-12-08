/**
 * Exportación de resultados a CSV y JSON.
 *
 * El CSV usa punto y coma como separador y coma decimal, que es lo que
 * espera Excel en configuración regional española.
 */
import type { SimulationSnapshot } from '../types/snapshot';
import type { ScenarioResult } from '../simulation/scenarios/scenarios';
import { timestampForFile } from './format';

const SEP = ';';

/** Número con coma decimal y sin separador de miles (apto para CSV). */
function num(value: number, decimals = 2): string {
  if (!Number.isFinite(value)) return '';
  return value.toFixed(decimals).replace('.', ',');
}

function escapeCsv(value: string): string {
  if (value.includes(SEP) || value.includes('"') || value.includes('\n')) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function row(cells: Array<string | number>): string {
  return cells.map((cell) => escapeCsv(String(cell))).join(SEP);
}

/** Informe CSV con secciones independientes. */
export function buildCsvReport(
  snapshot: SimulationSnapshot,
  scenarios: ScenarioResult[] = [],
): string {
  const lines: string[] = [];
  const generatedAt = new Date().toLocaleString('es-BO');

  lines.push(row(['REPORTE DE SIMULACIÓN — PLASTICSIM 3D']));
  lines.push(row(['Generado', generatedAt]));
  lines.push(row(['Aviso', 'Parámetros académicos de referencia; no son mediciones de una planta real.']));
  lines.push('');

  lines.push(row(['PARÁMETROS']));
  lines.push(row(['Parámetro', 'Valor', 'Unidad']));
  const p = snapshot.params;
  lines.push(row(['Horas por jornada', num(p.shiftHours, 2), 'h']));
  lines.push(row(['Tiempo de extrusión', num(p.extrusionTime, 2), 's']));
  lines.push(row(['Moldeado y enfriamiento', num(p.moldingTime, 2), 's']));
  lines.push(row(['Tiempo de inspección', num(p.inspectionTime, 2), 's']));
  lines.push(row(['Tiempo en cinta', num(p.transportTime, 2), 's']));
  lines.push(row(['Materia prima inicial', num(p.initialRawMaterialGrams, 2), 'g']));
  lines.push(row(['Materia prima por envase', num(p.gramsPerUnit, 2), 'g']));
  lines.push(row(['Peso del envase', num(p.bottleWeightGrams, 2), 'g']));
  lines.push(row(['Capacidad intermedia', num(p.intermediateCapacity, 0), 'u']));
  lines.push(row(['Productos defectuosos', num(p.defectRatePct, 2), '%']));
  lines.push(row(['Tiempo medio entre fallas', num(p.failureMeanTime, 2), 's']));
  lines.push(row(['Tiempo de reparación', num(p.repairTime, 2), 's']));
  lines.push(row(['Semilla', num(p.seed, 0), '']));
  lines.push('');

  lines.push(row(['INDICADORES GLOBALES']));
  lines.push(row(['Indicador', 'Valor', 'Unidad']));
  lines.push(row(['Tiempo simulado', num(snapshot.clock, 0), 's']));
  lines.push(row(['Producción terminada', num(snapshot.counts.approved + snapshot.counts.rejected, 0), 'u']));
  lines.push(row(['Aprobados', num(snapshot.counts.approved, 0), 'u']));
  lines.push(row(['Rechazados', num(snapshot.counts.rejected, 0), 'u']));
  lines.push(row(['Desperdicio por falla o paro', num(snapshot.counts.scrapped, 0), 'u']));
  lines.push(row(['En proceso', num(snapshot.counts.inProcess, 0), 'u']));
  lines.push(row(['Calidad', num(snapshot.qualityPct, 2), '%']));
  lines.push(row(['Producción por minuto', num(snapshot.rates.perMinute, 3), 'u/min']));
  lines.push(row(['Producción por hora', num(snapshot.rates.perHour, 2), 'u/h']));
  lines.push(row(['Capacidad teórica de línea', num(snapshot.capacity.linePerHour, 2), 'u/h']));
  lines.push(row(['Producción por jornada (proyección)', num(snapshot.projections.dailyUnits, 1), 'u']));
  lines.push(row(['Producción semanal (proyección)', num(snapshot.projections.weeklyUnits, 1), 'u']));
  lines.push(row(['Producción mensual (proyección)', num(snapshot.projections.monthlyUnits, 1), 'u']));
  lines.push(row(['Tiempo medio de fabricación', num(snapshot.times.avgManufacturingSeconds, 2), 's']));
  lines.push(row(['Tiempo medio de espera', num(snapshot.times.avgWaitingSeconds, 2), 's']));
  lines.push(row(['Cuello de botella', snapshot.bottleneck.label, '']));
  lines.push('');

  lines.push(row(['MATERIA PRIMA', 'Gramos']));
  const m = snapshot.material;
  lines.push(row(['Inicial', num(m.initialGrams, 2)]));
  lines.push(row(['Restante', num(m.remainingGrams, 2)]));
  lines.push(row(['Consumida', num(m.consumedGrams, 2)]));
  lines.push(row(['En producto aprobado', num(m.productGrams, 2)]));
  lines.push(row(['En producto rechazado', num(m.rejectGrams, 2)]));
  lines.push(row(['Desperdicio', num(m.scrapGrams, 2)]));
  lines.push(row(['Rebaba retirada', num(m.trimGrams, 2)]));
  lines.push(row(['En proceso', num(m.inProcessGrams, 2)]));
  lines.push(row(['Balance cerrado', snapshot.conservation.balanced ? 'SÍ' : 'NO']));
  lines.push('');

  lines.push(row(['MÁQUINAS']));
  lines.push(
    row([
      'Máquina',
      'Estado',
      'Utilización %',
      'Funcionando s',
      'Esperando s',
      'Bloqueada s',
      'Averiada s',
      'Detenida s',
      'Ciclos',
      'Fallas',
    ]),
  );
  for (const machine of snapshot.machines) {
    lines.push(
      row([
        machine.id,
        machine.status,
        num(machine.utilizationPct, 2),
        num(machine.time.funcionando, 2),
        num(machine.time.esperando, 2),
        num(machine.time.bloqueada, 2),
        num(machine.time.averiada, 2),
        num(machine.time.detenida, 2),
        num(machine.cyclesCompleted, 0),
        num(machine.failures, 0),
      ]),
    );
  }
  lines.push('');

  lines.push(row(['SERIE POR MINUTO']));
  lines.push(
    row([
      'Minuto',
      'Tiempo s',
      'Terminados',
      'Aprobados',
      'Rechazados',
      'Acumulados',
      'Consumo g',
      'Ocupación cola',
    ]),
  );
  for (const point of snapshot.series) {
    lines.push(
      row([
        num(point.minute, 0),
        num(point.timeSeconds, 0),
        num(point.completed, 0),
        num(point.approved, 0),
        num(point.rejected, 0),
        num(point.cumulativeCompleted, 0),
        num(point.consumedGrams, 2),
        num(point.queueOccupancy, 0),
      ]),
    );
  }
  lines.push('');

  if (scenarios.length > 0) {
    lines.push(row(['COMPARACIÓN DE ESCENARIOS']));
    lines.push(
      row([
        'Escenario',
        'Aprobados',
        'Rechazados',
        'Desperdicio',
        'Calidad %',
        'u/h',
        'Fabricación s',
        'Espera s',
        'Util. extrusora %',
        'Util. sopladora %',
        'Util. inspección %',
        'Cuello de botella',
        'Materia consumida g',
        'Cajas',
        'Palés',
        'Envases despachados',
        'Diferencia aprobados vs realista',
        'Diferencia % vs realista',
      ]),
    );
    for (const scenario of scenarios) {
      lines.push(
        row([
          scenario.nombre,
          num(scenario.approved, 0),
          num(scenario.rejected, 0),
          num(scenario.scrapped, 0),
          num(scenario.qualityPct, 2),
          num(scenario.producedPerHour, 2),
          num(scenario.avgManufacturingSeconds, 2),
          num(scenario.avgWaitingSeconds, 2),
          num(scenario.utilizationExtrusora, 2),
          num(scenario.utilizationSopladora, 2),
          num(scenario.utilizationInspeccion, 2),
          scenario.bottleneck,
          num(scenario.consumedGrams, 2),
          num(scenario.boxesProduced, 0),
          num(scenario.palletsProduced, 0),
          num(scenario.dispatchedBottles, 0),
          num(scenario.approvedDifference, 0),
          scenario.approvedDifferencePct === null ? 'No disponible' : num(scenario.approvedDifferencePct, 2),
        ]),
      );
    }
    lines.push('');
  }

  lines.push(row(['ÚLTIMOS EVENTOS']));
  lines.push(row(['Tiempo s', 'Tipo', 'Máquina', 'Unidad', 'Mensaje']));
  for (const event of snapshot.events) {
    lines.push(
      row([
        num(event.time, 1),
        event.type,
        event.machine ?? '',
        event.unitId !== null ? `EP-${String(event.unitId).padStart(6, '0')}` : '',
        event.message,
      ]),
    );
  }

  return lines.join('\r\n');
}

/** Informe JSON estructurado. */
export function buildJsonReport(
  snapshot: SimulationSnapshot,
  scenarios: ScenarioResult[] = [],
): string {
  return JSON.stringify(
    {
      meta: {
        proyecto: 'PlasticSim 3D',
        generado: new Date().toISOString(),
        aviso:
          'Parámetros académicos de referencia. Los resultados provienen del motor de simulación por eventos discretos, no son mediciones reales.',
        version: '1.0.0',
      },
      estado: {
        relojSegundos: snapshot.clock,
        finJornadaSegundos: snapshot.shiftEnd,
        estadoSimulacion: snapshot.status,
      },
      parametros: snapshot.params,
      indicadores: {
        contadores: snapshot.counts,
        calidadPct: snapshot.qualityPct,
        tasas: snapshot.rates,
        tiempos: snapshot.times,
        capacidad: snapshot.capacity,
        proyecciones: snapshot.projections,
        colas: snapshot.queues,
        cuelloDeBotella: snapshot.bottleneck,
      },
      materiaPrima: snapshot.material,
      conservacion: snapshot.conservation,
      maquinas: snapshot.machines,
      serie: snapshot.series,
      escenarios: scenarios,
      eventos: snapshot.events,
    },
    null,
    2,
  );
}

/** Descarga un archivo de texto generado en el navegador. */
export function downloadTextFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

/** Nombre de archivo con marca temporal. */
export function exportFilename(extension: 'csv' | 'json'): string {
  return `plasticsim-${timestampForFile()}.${extension}`;
}
