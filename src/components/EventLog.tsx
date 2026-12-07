/**
 * Registro de eventos del motor en tiempo real.
 */
import { useSimulation } from '../hooks/useSimulation';
import { formatClock } from '../utils/format';
import type { SimulationEventType } from '../types/simulation';
import { Icon } from './Icon';

const TYPE_COLORS: Record<SimulationEventType, string> = {
  simulacion: '#8ea3ba',
  extrusion: '#f97316',
  moldeado: '#38bdf8',
  transporte: '#a855f7',
  inspeccion: '#eab308',
  aprobado: '#22c55e',
  rechazado: '#ef4444',
  falla: '#ef4444',
  reparacion: '#22d3ee',
  bloqueo: '#f59e0b',
  'sin-materia': '#f59e0b',
  'maquina-detenida': '#94a3b8',
  'maquina-reactivada': '#22c55e',
  'fin-jornada': '#38bdf8',
  desperdicio: '#b91c1c',
  reabastecimiento: '#f59e0b',
  calibracion: '#a855f7',
  muestreo: '#22d3ee',
  'espera-operario': '#94a3b8',
  empaque: '#38bdf8',
  sello: '#a855f7',
  palet: '#f59e0b',
  camion: '#e2e8f0',
  despacho: '#22c55e',
};

export function EventLog() {
  const { snapshot } = useSimulation();

  return (
    <section className="panel" aria-label="Registro de eventos">
      <div className="panel__header">
        <span className="panel__header-icon">
          <Icon name="list" size={14} />
        </span>
        <span className="panel__title">Registro de eventos</span>
        <span className="panel__badge">{snapshot.events.length}</span>
      </div>
      <div className="panel__body panel__body--flush">
        <div className="event-log">
          {snapshot.events.length === 0 && (
            <div className="empty-state">
              Sin eventos todavía. Pulse <strong>Iniciar</strong> para comenzar la jornada.
            </div>
          )}
          {snapshot.events.slice(0, 46).map((event) => (
            <div className="log-entry" key={event.id}>
              <span className="log-entry__time">{formatClock(event.time)}</span>
              <span
                className="log-entry__dot"
                style={{ background: TYPE_COLORS[event.type] ?? '#8ea3ba' }}
              />
              <span className="log-entry__text">{event.message}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
