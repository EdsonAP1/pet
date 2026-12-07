/**
 * Resumen final de jornada.
 *
 * Aparece automáticamente al terminar la simulación y resume los resultados
 * obtenidos, distinguiéndolos de las proyecciones. Se puede cerrar y volver
 * a abrir desde el botón del panel de control.
 */
import { useSimulation } from '../hooks/useSimulation';
import { MACHINES, MACHINE_ORDER } from '../simulation/machines/definitions';
import { buildCsvReport, buildJsonReport, downloadTextFile, exportFilename } from '../utils/export';
import { formatDecimal, formatGrams, formatInt, formatPct } from '../utils/format';
import { Icon } from './Icon';

export function ShiftSummary() {
  const { snapshot, scenarioResults, summaryOpen, closeSummary } = useSimulation();

  if (!summaryOpen || snapshot.status !== 'finalizada') return null;

  const { counts, material, times, capacity, projections, bottleneck } = snapshot;
  const finished = counts.approved + counts.rejected;

  return (
    <div className="overlay overlay--center" role="dialog" aria-modal="true" aria-label="Resumen de jornada">
      <div className="summary-card">
        <div className="summary-card__head">
          <span className="summary-card__icon">
            <Icon name="gauge" size={20} />
          </span>
          <div>
            <div className="summary-card__title">Resumen de la jornada</div>
            <div className="summary-card__subtitle">
              {snapshot.params.shiftHours} h simuladas · {formatInt(finished)} envases terminados
            </div>
          </div>
          <button
            type="button"
            className="machine-card__close"
            aria-label="Cerrar"
            onClick={closeSummary}
            style={{ marginLeft: 'auto' }}
          >
            <Icon name="close" size={13} />
          </button>
        </div>

        <div className="summary-grid">
          <div>
            <span className="kpi__label">Aprobados</span>
            <div className="kpi__value kpi--good">{formatInt(counts.approved)}</div>
          </div>
          <div>
            <span className="kpi__label">Rechazados</span>
            <div className="kpi__value kpi--warn">{formatInt(counts.rejected)}</div>
          </div>
          <div>
            <span className="kpi__label">Calidad</span>
            <div className="kpi__value">{formatPct(snapshot.qualityPct)}</div>
          </div>
          <div>
            <span className="kpi__label">Desperdicio</span>
            <div className="kpi__value">{formatInt(counts.scrapped)}</div>
          </div>
          <div>
            <span className="kpi__label">Tasa real</span>
            <div className="kpi__value">{formatDecimal(snapshot.rates.perHour)}<span className="kpi__unit">u/h</span></div>
          </div>
          <div>
            <span className="kpi__label">Capacidad teórica</span>
            <div className="kpi__value">{formatDecimal(capacity.linePerHour)}<span className="kpi__unit">u/h</span></div>
          </div>
        </div>

        <div className="summary-rows">
          <div className="machine-card__row">
            <span>Materia prima consumida</span>
            <span>{formatGrams(material.consumedGrams)}</span>
          </div>
          <div className="machine-card__row">
            <span>Materia prima restante</span>
            <span>{formatGrams(material.remainingGrams)}</span>
          </div>
          <div className="machine-card__row">
            <span>Rebaba retirada</span>
            <span>{formatGrams(material.trimGrams)}</span>
          </div>
          <div className="machine-card__row">
            <span>Tiempo medio de fabricación</span>
            <span>{formatDecimal(times.avgManufacturingSeconds)} s</span>
          </div>
          <div className="machine-card__row">
            <span>Espera media</span>
            <span>{formatDecimal(times.avgWaitingSeconds)} s</span>
          </div>
          <div className="machine-card__row">
            <span>Proyección diaria (tasa actual)</span>
            <span>{formatInt(projections.dailyUnits)} u</span>
          </div>
          <div className="machine-card__row">
            <span>Cuello de botella</span>
            <span style={{ fontFamily: 'var(--font-ui)' }}>{bottleneck.label}</span>
          </div>
        </div>

        <div className="summary-table">
          {MACHINE_ORDER.map((id) => {
            const machine = snapshot.machines.find((item) => item.id === id);
            return (
              <div key={id} className="summary-table__row">
                <span>{MACHINES[id].nombre}</span>
                <span>{formatPct(machine?.utilizationPct ?? 0)}</span>
                <span>{formatInt(machine?.cyclesCompleted ?? 0)} ciclos</span>
                <span>{formatInt(machine?.failures ?? 0)} fallas</span>
              </div>
            );
          })}
        </div>

        <div className="summary-card__actions">
          <button
            type="button"
            className="btn btn--sm"
            onClick={() =>
              downloadTextFile(exportFilename('csv'), buildCsvReport(snapshot, scenarioResults), 'text/csv')
            }
          >
            <Icon name="download" size={13} />
            Exportar CSV
          </button>
          <button
            type="button"
            className="btn btn--sm"
            onClick={() =>
              downloadTextFile(exportFilename('json'), buildJsonReport(snapshot, scenarioResults), 'application/json')
            }
          >
            <Icon name="download" size={13} />
            Exportar JSON
          </button>
          <div style={{ flex: 1 }} />
          <button type="button" className="btn btn--sm btn--primary" onClick={closeSummary}>
            <Icon name="check" size={13} />
            Volver a la planta
          </button>
        </div>
      </div>
    </div>
  );
}
