/**
 * Panel derecho de indicadores: producción, calidad, materia prima, tiempos
 * y utilización de cada máquina. Todos los valores proceden del motor.
 */
import { useSimulation } from '../hooks/useSimulation';
import { usePanelCollapse } from '../hooks/usePanelCollapse';
import { MACHINES, MACHINE_ORDER, STATUS_COLORS, STATUS_LABELS } from '../simulation/machines/definitions';
import {
  WORKERS,
  WORKER_STATE_COLORS,
  WORKER_STATE_LABELS,
} from '../simulation/workers/definitions';
import { formatDecimal, formatGrams, formatInt, formatPct } from '../utils/format';
import { Icon } from './Icon';

function Kpi({
  label,
  value,
  unit,
  tone = 'default',
}: {
  label: string;
  value: string;
  unit?: string;
  tone?: 'default' | 'accent' | 'good' | 'warn';
}) {
  const toneClass =
    tone === 'accent'
      ? ' kpi--accent'
      : tone === 'good'
        ? ' kpi--good'
        : tone === 'warn'
          ? ' kpi--warn'
          : '';
  return (
    <div className={`kpi${toneClass}`}>
      <div className="kpi__label">{label}</div>
      <div className="kpi__value">
        {value}
        {unit ? <span className="kpi__unit">{unit}</span> : null}
      </div>
    </div>
  );
}

export function StatsPanel() {
  const { snapshot } = useSimulation();
  const { collapsed, toggle: toggleCollapse } = usePanelCollapse();
  const { counts, material, rates, times, capacity, projections, bottleneck } = snapshot;
  const finished = counts.approved + counts.rejected;
  const materialUsedPct =
    material.initialGrams > 0 ? (material.consumedGrams / material.initialGrams) * 100 : 0;

  return (
    <aside
      className={`panel${collapsed ? ' panel--collapsed' : ''}`}
      aria-label="Indicadores de producción"
    >
      <div className="panel__header">
        <span className="panel__header-icon">
          <Icon name="gauge" size={14} />
        </span>
        <span className="panel__title">Producción</span>
        <span className="panel__badge">{formatInt(finished)} u</span>
        <button
          type="button"
          className="panel__collapse"
          onClick={toggleCollapse}
          aria-expanded={!collapsed}
          aria-label={collapsed ? 'Mostrar indicadores' : 'Ocultar indicadores'}
        >
          <Icon name="chevronDown" size={15} />
        </button>
      </div>

      <div className="panel__body">
        <div className="kpi-grid">
          <Kpi label="Terminados" value={formatInt(finished)} unit="u" tone="accent" />
          <Kpi label="Calidad" value={formatDecimal(snapshot.qualityPct)} unit="%" tone="good" />
          <Kpi label="Aprobados" value={formatInt(counts.approved)} unit="u" />
          <Kpi label="Rechazados" value={formatInt(counts.rejected)} unit="u" tone="warn" />
          <Kpi label="En proceso" value={formatInt(counts.inProcess)} unit="u" />
          <Kpi label="Desperdicio" value={formatInt(counts.scrapped)} unit="u" tone="warn" />
          <Kpi label="Tasa real" value={formatDecimal(rates.perHour)} unit="u/h" />
          <Kpi label="Capacidad teórica" value={formatDecimal(capacity.linePerHour)} unit="u/h" />
        </div>

        <div className="divider" />

        <div className="kpi-grid">
          <Kpi
            label="Materia prima restante"
            value={formatGrams(material.remainingGrams)}
            tone="accent"
          />
          <Kpi label="Consumida" value={formatGrams(material.consumedGrams)} />
          <Kpi label="Rebaba" value={formatGrams(material.trimGrams)} />
          <Kpi label="En producto" value={formatGrams(material.productGrams)} tone="good" />
        </div>

        <div className="meter" style={{ marginTop: 10 }}>
          <div
            className="meter__fill"
            style={{
              width: `${Math.min(100, materialUsedPct)}%`,
              background: 'linear-gradient(90deg, #22d3ee, #38bdf8)',
            }}
          />
        </div>
        <div className="row row--between" style={{ marginTop: 4, fontSize: 10 }}>
          <span className="muted">Consumo de materia prima</span>
          <span className="mono">{formatPct(materialUsedPct)}</span>
        </div>
        <div className="machine-card__row" style={{ marginTop: 4 }}>
          <span>En tolva</span>
          <span>{formatGrams(material.hopperGrams)}</span>
        </div>
        <div className="machine-card__row">
          <span>En almacén</span>
          <span>{formatGrams(material.warehouseGrams)}</span>
        </div>

        <div className="divider" />

        <h3 className="control-section__title">Operarios</h3>
        <div className="stack" style={{ gap: 10 }}>
          {snapshot.workers.map((worker) => {
            const definition = WORKERS[worker.id];
            return (
              <div key={worker.id}>
                <div className="row row--between" style={{ marginBottom: 3 }}>
                  <span className="row" style={{ gap: 6, fontSize: 11.5 }}>
                    <i
                      className="status-dot"
                      style={{ background: definition.color, color: definition.color }}
                    />
                    {definition.nombre}
                  </span>
                  <span className="mono" style={{ fontSize: 11 }}>
                    {formatPct(worker.utilizationPct)}
                  </span>
                </div>
                <div className="meter" style={{ marginTop: 0 }}>
                  <div
                    className="meter__fill"
                    style={{
                      width: `${worker.utilizationPct}%`,
                      background: `linear-gradient(90deg, ${definition.color}, #22c55e)`,
                    }}
                  />
                </div>
                <div className="muted" style={{ fontSize: 9.5, marginTop: 2 }}>
                  <span style={{ color: WORKER_STATE_COLORS[worker.state] }}>
                    {WORKER_STATE_LABELS[worker.state]}
                  </span>
                  {' · '}
                  {definition.rol}
                  {worker.tasksCompleted > 0 ? ` · ${formatInt(worker.tasksCompleted)} tareas` : ''}
                </div>
              </div>
            );
          })}
        </div>

        <div className="divider" />

        <div className="row row--between" style={{ marginBottom: 6 }}>
          <span className="control-section__title" style={{ margin: 0 }}>
            Tiempos y proyección
          </span>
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
          <span>Cadencia media</span>
          <span>{formatDecimal(times.avgUnitCycleSeconds)} s/u</span>
        </div>
        <div className="machine-card__row">
          <span>Proyección por jornada</span>
          <span>{formatDecimal(projections.dailyUnits)} u</span>
        </div>
        <div className="machine-card__row">
          <span>Proyección semanal</span>
          <span>{formatDecimal(projections.weeklyUnits)} u</span>
        </div>
        <div className="machine-card__row">
          <span>Proyección mensual</span>
          <span>{formatDecimal(projections.monthlyUnits)} u</span>
        </div>

        <div className="divider" />

        <h3 className="control-section__title">Empaquetado y despacho</h3>
        <div className="kpi-grid">
          <Kpi label="Empaquetadas" value={formatInt(snapshot.logistics.packedBottles)} unit="u" tone="accent" />
          <Kpi label="Cajas" value={formatInt(snapshot.logistics.boxesProduced)} unit="u" />
          <Kpi label="Palés" value={formatInt(snapshot.logistics.palletsProduced)} unit="u" />
          <Kpi label="Despachadas" value={formatInt(snapshot.logistics.dispatchedBottles)} unit="u" tone="good" />
          <Kpi label="Camiones" value={formatInt(snapshot.logistics.trucksSent)} unit="u" />
          <Kpi
            label="Almacén"
            value={`${formatInt(snapshot.logistics.palletsInStorage)}/${formatInt(snapshot.logistics.storageCapacity)}`}
            unit="palés"
          />
        </div>
        <div className="machine-card__row" style={{ marginTop: 6 }}>
          <span>Pendiente de empaque</span>
          <span>{formatInt(snapshot.logistics.pendingPacking)} u</span>
        </div>
        <div className="machine-card__row">
          <span>Camión en muelle</span>
          <span>
            {snapshot.logistics.truckAtDock
              ? `${formatInt(snapshot.logistics.truckLoadedPallets)}/${formatInt(snapshot.logistics.truckCapacity)} palés`
              : '—'}
          </span>
        </div>
        <div className="divider" />

        <h3 className="control-section__title">Eficiencia</h3>
        <div className="kpi-grid">
          <Kpi
            label="Eficiencia de línea"
            value={formatDecimal(snapshot.efficiency.lineEfficiencyPct)}
            unit="%"
            tone="accent"
          />
          <Kpi
            label="Botellas / jornada"
            value={formatInt(snapshot.efficiency.bottlesPerShift)}
            unit="u"
          />
        </div>
        <div className="machine-card__row" style={{ marginTop: 6 }}>
          <span>Cuello humano</span>
          <span style={{ fontFamily: 'var(--font-ui)' }}>
            {snapshot.efficiency.humanBottleneckId
              ? `${WORKERS[snapshot.efficiency.humanBottleneckId].nombre} · ${formatDecimal(
                  snapshot.efficiency.humanBottleneckUtilization,
                )} %`
              : '—'}
          </span>
        </div>

        <div className="divider" />

        <h3 className="control-section__title">Cuello de botella</h3>
        <div
          style={{
            padding: '9px 10px',
            borderRadius: 8,
            border: '1px solid rgba(245, 158, 11, 0.32)',
            background: 'rgba(69, 44, 6, 0.28)',
          }}
        >
          <div className="row" style={{ gap: 6 }}>
            <Icon name="warning" size={13} />
            <strong style={{ fontSize: 11.5 }}>{bottleneck.label}</strong>
          </div>
          <div style={{ fontSize: 10.5, color: '#fcd34d', marginTop: 3, lineHeight: 1.4 }}>
            {bottleneck.reason}
          </div>
        </div>

        <div className="divider" />

        <h3 className="control-section__title">Utilización de maquinaria</h3>
        <div className="stack" style={{ gap: 10 }}>
          {MACHINE_ORDER.map((id) => {
            const machine = snapshot.machines.find((item) => item.id === id);
            const utilization = machine?.utilizationPct ?? 0;
            const statusValue = machine?.status ?? 'detenida';
            return (
              <div key={id}>
                <div className="row row--between" style={{ marginBottom: 3 }}>
                  <span className="row" style={{ gap: 6, fontSize: 11.5 }}>
                    <i
                      className="status-dot"
                      style={{ background: STATUS_COLORS[statusValue], color: STATUS_COLORS[statusValue] }}
                    />
                    {MACHINES[id].nombre}
                  </span>
                  <span className="mono" style={{ fontSize: 11 }}>
                    {formatPct(utilization)}
                  </span>
                </div>
                <div className="meter" style={{ marginTop: 0 }}>
                  <div
                    className="meter__fill"
                    style={{
                      width: `${utilization}%`,
                      background:
                        statusValue === 'averiada'
                          ? 'linear-gradient(90deg, #ef4444, #f87171)'
                          : 'linear-gradient(90deg, #22d3ee, #22c55e)',
                    }}
                  />
                </div>
                <div className="muted" style={{ fontSize: 9.5, marginTop: 2 }}>
                  {STATUS_LABELS[statusValue]} · {formatInt(machine?.time.funcionando ?? 0)} s productivos ·{' '}
                  {machine?.failures ?? 0} fallas
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
