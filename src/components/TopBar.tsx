/**
 * Barra superior: identidad del proyecto, estado de la simulación, reloj
 * virtual, control rápido de marcha y velocidad, y accesos a configuración,
 * escenarios y pantalla completa.
 */
import { useSimulation } from '../hooks/useSimulation';
import { Icon } from './Icon';
import { formatClock, formatShiftTime } from '../utils/format';
import { ALLOWED_SPEEDS } from '../simulation/engine/validation';
import type { SimulationStatus } from '../types/simulation';

const STATUS_META: Record<SimulationStatus, { label: string; color: string }> = {
  lista: { label: 'Lista', color: '#8ea3ba' },
  ejecutando: { label: 'En ejecución', color: '#22c55e' },
  pausada: { label: 'En pausa', color: '#f59e0b' },
  finalizada: { label: 'Jornada finalizada', color: '#38bdf8' },
};

interface TopBarProps {
  onOpenConfig: () => void;
  onOpenScenarios: () => void;
}

export function TopBar({ onOpenConfig, onOpenScenarios }: TopBarProps) {
  const { snapshot, speed, setSpeed, start, pause, resume, toggleFullscreen, isFullscreen } =
    useSimulation();
  const meta = STATUS_META[snapshot.status];
  const shiftProgress = snapshot.shiftEnd > 0 ? Math.min(1, snapshot.clock / snapshot.shiftEnd) : 0;
  const running = snapshot.status === 'ejecutando';
  const paused = snapshot.status === 'pausada';

  const quickAction = running ? pause : paused ? resume : start;
  const quickLabel = running ? 'Pausar' : paused ? 'Continuar' : 'Iniciar';
  const quickTitle = running
    ? 'Pausar el reloj virtual'
    : paused
      ? 'Reanudar la simulación'
      : 'Iniciar una nueva simulación';

  return (
    <header className="topbar">
      <div className="brand">
        <div className="brand__mark">
          <Icon name="factory" size={19} />
        </div>
        <div>
          <div className="brand__title">PlasticSim 3D</div>
          <div className="brand__subtitle">Línea de extrusión-soplado</div>
        </div>
      </div>

      <div className="status-chip" style={{ color: meta.color }}>
        <span className="status-chip__dot" style={{ background: meta.color }} />
        <span style={{ color: 'var(--text)' }}>{meta.label}</span>
      </div>

      <div className="clock-block">
        <div className="clock-block__value">{formatClock(snapshot.clock)}</div>
        <div className="clock-block__label">
          Jornada {snapshot.params.shiftHours} h · {formatShiftTime(snapshot.clock)} local
        </div>
      </div>

      <div className="clock-block clock-block--remaining">
        <div className="clock-block__value clock-block__value--remaining">
          {formatClock(Math.max(0, snapshot.shiftEnd - snapshot.clock))}
        </div>
        <div className="clock-block__label">Restante</div>
      </div>

      <div className="topbar__spacer" />

      <div className="topbar__controls">
        <button
          type="button"
          className={`btn btn--sm topbar__run${running ? '' : ' btn--primary'}`}
          onClick={quickAction}
          title={quickTitle}
          aria-label={quickTitle}
        >
          <Icon name={running ? 'pause' : 'play'} size={13} />
          <span className="btn__label">{quickLabel}</span>
        </button>

        <label className="topbar__speed" title="Velocidad del reloj virtual">
          <span className="topbar__speed-label">Velocidad</span>
          <select
            className="speed-select"
            aria-label="Velocidad del reloj"
            value={speed}
            onChange={(event) => setSpeed(Number(event.target.value))}
          >
            {ALLOWED_SPEEDS.map((value) => (
              <option key={value} value={value}>
                ×{value}
              </option>
            ))}
          </select>
        </label>

        <span className="topbar__divider" aria-hidden="true" />

        <button type="button" className="btn btn--sm" onClick={onOpenScenarios} title="Escenarios de producción">
          <Icon name="layers" size={14} />
          <span className="btn__label">Escenarios</span>
        </button>
        <button type="button" className="btn btn--sm" onClick={onOpenConfig} title="Editar parámetros">
          <Icon name="settings" size={14} />
          <span className="btn__label">Parámetros</span>
        </button>
        <button
          type="button"
          className="btn btn--sm btn--icon"
          onClick={toggleFullscreen}
          title={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
        >
          <Icon name="expand" size={14} />
        </button>
      </div>

      <div
        className="topbar__progress"
        style={{ width: `${shiftProgress * 100}%` }}
        aria-hidden="true"
      />
    </header>
  );
}
