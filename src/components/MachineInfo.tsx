/**
 * Tarjeta informativa de la máquina seleccionada en la escena 3D.
 * Reemplaza el antiguo `MoldMarker` sin uso y centraliza la lectura del estado.
 */
import { useSimulation } from '../hooks/useSimulation';
import { MACHINES, STATUS_COLORS, STATUS_LABELS } from '../simulation/machines/definitions';
import { formatDecimal, formatInt, formatPct } from '../utils/format';
import { Icon } from './Icon';

export function MachineInfo() {
  const { snapshot, selectedMachine, selectMachine } = useSimulation();
  if (!selectedMachine) return null;

  const machine = snapshot.machines.find((item) => item.id === selectedMachine);
  if (!machine) return null;
  const definition = MACHINES[selectedMachine];
  const status = machine.status;

  return (
    <div className="machine-card">
      <div className="machine-card__head">
        <span
          className="status-dot"
          style={{
            background: STATUS_COLORS[status],
            color: STATUS_COLORS[status],
            marginTop: 5,
          }}
        />
        <div>
          <div className="machine-card__title">{definition.nombre}</div>
          <div className="machine-card__stage">{definition.proceso}</div>
        </div>
        <button
          type="button"
          className="machine-card__close"
          onClick={() => selectMachine(null)}
          aria-label="Cerrar"
        >
          <Icon name="close" size={12} />
        </button>
      </div>

      <p style={{ fontSize: 10.5, color: 'var(--text-faint)', margin: '0 0 8px', lineHeight: 1.45 }}>
        {definition.descripcion}
      </p>

      <div className="machine-card__row">
        <span>Estado</span>
        <span style={{ color: STATUS_COLORS[status] }}>{STATUS_LABELS[status]}</span>
      </div>
      <div className="machine-card__row">
        <span>Utilización</span>
        <span>{formatPct(machine.utilizationPct)}</span>
      </div>
      <div className="machine-card__row">
        <span>Tiempo productivo</span>
        <span>{formatDecimal(machine.time.funcionando)} s</span>
      </div>
      <div className="machine-card__row">
        <span>Tiempo bloqueada</span>
        <span>{formatDecimal(machine.time.bloqueada)} s</span>
      </div>
      <div className="machine-card__row">
        <span>Tiempo averiada</span>
        <span>{formatDecimal(machine.time.averiada)} s</span>
      </div>
      <div className="machine-card__row">
        <span>Ciclos completados</span>
        <span>{formatInt(machine.cyclesCompleted)}</span>
      </div>
      <div className="machine-card__row">
        <span>Fallas registradas</span>
        <span>{formatInt(machine.failures)}</span>
      </div>
      <div className="machine-card__row">
        <span>Unidad en curso</span>
        <span>{machine.currentUnitId !== null ? `EP-${String(machine.currentUnitId).padStart(6, '0')}` : '—'}</span>
      </div>
    </div>
  );
}
