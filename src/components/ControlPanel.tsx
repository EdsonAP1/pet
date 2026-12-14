/**
 * Panel de control izquierdo: ejecución, velocidad, máquinas y exportación.
 */
import { useSimulation } from '../hooks/useSimulation';
import { usePanelCollapse } from '../hooks/usePanelCollapse';
import { MACHINES, MACHINE_ORDER, STATUS_COLORS, STATUS_LABELS } from '../simulation/machines/definitions';
import { ALLOWED_SPEEDS } from '../simulation/engine/validation';
import { buildCsvReport, buildJsonReport, downloadTextFile, exportFilename } from '../utils/export';
import { formatPct } from '../utils/format';
import { Icon } from './Icon';

export function ControlPanel({ onOpenConfig }: { onOpenConfig: () => void }) {
  const {
    snapshot,
    speed,
    setSpeed,
    start,
    pause,
    resume,
    reset,
    step,
    runFullShift,
    stopMachine,
    resumeMachine,
    selectMachine,
    selectedMachine,
    scenarioResults,
    activeScenario,
    scenarioDefinitions,
    openSummary,
  } = useSimulation();

  const { collapsed, toggle: toggleCollapse } = usePanelCollapse();
  const status = snapshot.status;
  const running = status === 'ejecutando';
  const paused = status === 'pausada';
  const finished = status === 'finalizada';

  const exportCsv = (): void => {
    downloadTextFile(exportFilename('csv'), buildCsvReport(snapshot, scenarioResults), 'text/csv');
  };
  const exportJson = (): void => {
    downloadTextFile(
      exportFilename('json'),
      buildJsonReport(snapshot, scenarioResults),
      'application/json',
    );
  };

  return (
    <aside
      className={`panel${collapsed ? ' panel--collapsed' : ''}`}
      aria-label="Controles de simulación"
    >
      <div className="panel__header">
        <span className="panel__header-icon">
          <Icon name="cpu" size={14} />
        </span>
        <span className="panel__title">Control</span>
        <span className="panel__badge">{status}</span>
        <button
          type="button"
          className="panel__collapse"
          onClick={toggleCollapse}
          aria-expanded={!collapsed}
          aria-label={collapsed ? 'Mostrar controles' : 'Ocultar controles'}
        >
          <Icon name="chevronDown" size={15} />
        </button>
      </div>

      <div className="panel__body">
        <div className="control-section">
          <h3 className="control-section__title">Ejecución</h3>
          <p className="scenario-help" style={{ marginBottom: 8 }}>Modo: <strong>{scenarioDefinitions.find((scenario) => scenario.id === activeScenario)?.nombre.split('·')[1]?.trim() ?? 'Personalizado'}</strong></p>
          <div className="btn-grid">
            <button
              type="button"
              className="btn btn--primary"
              onClick={start}
              disabled={running || paused}
              title="Iniciar una nueva simulación"
            >
              <Icon name="play" size={14} />
              Iniciar
            </button>
            <button
              type="button"
              className="btn"
              onClick={pause}
              disabled={!running}
              title="Detener el reloj virtual"
            >
              <Icon name="pause" size={14} />
              Pausar
            </button>
            <button
              type="button"
              className="btn"
              onClick={resume}
              disabled={!paused}
              title="Reanudar la simulación"
            >
              <Icon name="play" size={14} />
              Continuar
            </button>
            <button type="button" className="btn" onClick={reset} title="Reiniciar el estado">
              <Icon name="reset" size={14} />
              Reiniciar
            </button>
          </div>

          <div className="stack" style={{ marginTop: 6 }}>
            <button
              type="button"
              className="btn btn--block"
              onClick={step}
              disabled={finished}
              title="Procesar un único evento de la cola"
            >
              <Icon name="step" size={14} />
              Avanzar un evento
            </button>
            <button
              type="button"
              className="btn btn--accent btn--block"
              onClick={runFullShift}
              title="Calcular la jornada completa al instante"
            >
              <Icon name="fastForward" size={14} />
              Simular jornada completa
            </button>
            {finished && (
              <button
                type="button"
                className="btn btn--block"
                onClick={openSummary}
                title="Volver a abrir el resumen de la jornada"
              >
                <Icon name="gauge" size={14} />
                Ver resumen de jornada
              </button>
            )}
          </div>
        </div>

        <div className="control-section">
          <h3 className="control-section__title">Velocidad del reloj</h3>
          <div className="btn-grid btn-grid--3">
            {ALLOWED_SPEEDS.map((value) => (
              <button
                key={value}
                type="button"
                className={`speed-btn${speed === value ? ' speed-btn--active' : ''}`}
                style={{ height: 28, border: '1px solid var(--line)' }}
                onClick={() => setSpeed(value)}
                title={`Acelerar el reloj ×${value}. No altera los resultados.`}
              >
                ×{value}
              </button>
            ))}
          </div>
          <p className="muted" style={{ fontSize: 10, margin: '6px 0 0' }}>
            La velocidad solo acelera el reloj virtual: la producción por jornada no cambia.
          </p>
        </div>

        <div className="control-section">
          <h3 className="control-section__title">Máquinas</h3>
          <div className="machine-list">
            {MACHINE_ORDER.map((id) => {
              const machine = snapshot.machines.find((item) => item.id === id);
              const statusValue = machine?.status ?? 'detenida';
              const isStopped = statusValue === 'detenida';
              return (
                <div
                  key={id}
                  className={`machine-row${selectedMachine === id ? ' machine-row--selected' : ''}`}
                >
                  <span
                    className="status-dot"
                    style={{ background: STATUS_COLORS[statusValue], color: STATUS_COLORS[statusValue] }}
                  />
                  <div
                    className="machine-row__main"
                    role="button"
                    tabIndex={0}
                    onClick={() => selectMachine(selectedMachine === id ? null : id)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') selectMachine(id);
                    }}
                  >
                    <div className="machine-row__name">{MACHINES[id].nombre}</div>
                    <div className="machine-row__meta">
                      {STATUS_LABELS[statusValue]} · {machine?.cyclesCompleted ?? 0} ciclos
                    </div>
                  </div>
                  <span className="machine-row__util">{formatPct(machine?.utilizationPct ?? 0)}</span>
                  <button
                    type="button"
                    className="btn btn--sm btn--icon"
                    title={isStopped ? 'Reactivar máquina' : 'Detener máquina'}
                    onClick={() => (isStopped ? resumeMachine(id) : stopMachine(id))}
                    style={isStopped ? { color: 'var(--green)' } : { color: 'var(--red)' }}
                  >
                    <Icon name="power" size={13} />
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        <div className="control-section">
          <h3 className="control-section__title">Exportar resultados</h3>
          <div className="btn-grid">
            <button type="button" className="btn" onClick={exportCsv}>
              <Icon name="download" size={14} />
              CSV
            </button>
            <button type="button" className="btn" onClick={exportJson}>
              <Icon name="download" size={14} />
              JSON
            </button>
          </div>
        </div>

        <div className="control-section">
          <button type="button" className="btn btn--block" onClick={onOpenConfig}>
            <Icon name="settings" size={14} />
            Editar parámetros
          </button>
        </div>
      </div>
    </aside>
  );
}
