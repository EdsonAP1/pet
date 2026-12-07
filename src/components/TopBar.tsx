/**
 * Barra superior: identidad del proyecto, estado de la simulación, reloj
 * virtual y accesos a configuración, escenarios y pantalla completa.
 */
import { useSimulation } from '../hooks/useSimulation';
import { Icon } from './Icon';
import { formatClock, formatShiftTime } from '../utils/format';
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
  const { snapshot, toggleFullscreen, isFullscreen } = useSimulation();
  const meta = STATUS_META[snapshot.status];
  const shiftProgress = snapshot.shiftEnd > 0 ? Math.min(1, snapshot.clock / snapshot.shiftEnd) : 0;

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

      <div className="clock-block" style={{ minWidth: 92 }}>
        <div className="clock-block__value" style={{ color: 'var(--text-dim)', fontSize: 14 }}>
          {formatClock(Math.max(0, snapshot.shiftEnd - snapshot.clock))}
        </div>
        <div className="clock-block__label">Restante</div>
      </div>

      <div className="topbar__spacer" />

      <div className="row" style={{ gap: 8 }}>
        <button type="button" className="btn btn--sm" onClick={onOpenScenarios}>
          <Icon name="layers" size={14} />
          Escenarios
        </button>
        <button type="button" className="btn btn--sm" onClick={onOpenConfig}>
          <Icon name="settings" size={14} />
          Parámetros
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
        style={{
          position: 'absolute',
          left: 0,
          bottom: 0,
          height: 2,
          width: `${shiftProgress * 100}%`,
          background: 'linear-gradient(90deg, #22d3ee, #f59e0b)',
          transition: 'width 0.3s linear',
        }}
      />
    </header>
  );
}
