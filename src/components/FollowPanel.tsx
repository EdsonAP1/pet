/**
 * Panel del modo «Seguir producto».
 *
 * Muestra el identificador de la unidad, su etapa actual dentro de una línea
 * de tiempo y la trazabilidad hasta el camión. Todos los datos provienen del
 * snapshot del motor.
 */
import { useSimulation } from '../hooks/useSimulation';
import { UNIT_STATE_LABELS } from '../simulation/machines/definitions';
import { formatClock } from '../utils/format';
import { Icon } from './Icon';
import type { ProductionUnit, UnitState } from '../types/simulation';

/** Secuencia principal del recorrido de una botella. */
export const PRODUCT_TIMELINE: Array<{ state: UnitState; label: string }> = [
  { state: 'pendiente', label: 'Orden' },
  { state: 'extrusion', label: 'Extrusión' },
  { state: 'moldeado', label: 'Soplado' },
  { state: 'enfriamiento', label: 'Enfriado' },
  { state: 'transporte', label: 'Cinta' },
  { state: 'inspeccion', label: 'Calidad' },
  { state: 'aprobado', label: 'Aprobado' },
  { state: 'empaquetado', label: 'Caja' },
  { state: 'almacenado', label: 'Almacén' },
  { state: 'despachado', label: 'Camión' },
];

function timelineIndex(state: UnitState): number {
  const index = PRODUCT_TIMELINE.findIndex((step) => step.state === state);
  return index < 0 ? -1 : index;
}

function UnitTrace({ unit }: { unit: ProductionUnit }) {
  const rows: Array<[string, string]> = [
    ['Código', unit.code],
    ['Caja', unit.boxId !== null ? `CJ-${String(unit.boxId).padStart(4, '0')}` : '—'],
    ['Palé', unit.palletId !== null ? `PL-${String(unit.palletId).padStart(4, '0')}` : '—'],
    ['Camión', unit.truckId !== null ? `CM-${String(unit.truckId).padStart(3, '0')}` : '—'],
    ['Creada', formatClock(unit.createdAt)],
    [
      'Terminada',
      unit.finishedAt !== null ? formatClock(unit.finishedAt) : '—',
    ],
  ];
  return (
    <div>
      {rows.map(([label, value]) => (
        <div className="machine-card__row" key={label}>
          <span>{label}</span>
          <span>{value}</span>
        </div>
      ))}
    </div>
  );
}

export function FollowPanel() {
  const { snapshot, followedUnitId, followUnit, followLatest, engine } = useSimulation();
  if (followedUnitId === null) return null;

  const unit =
    snapshot.activeUnits.find((item) => item.id === followedUnitId) ??
    snapshot.recentUnits.find((item) => item.id === followedUnitId) ??
    engine.getUnit(followedUnitId) ??
    null;

  const index = unit ? timelineIndex(unit.state) : -1;
  const rejected = unit?.state === 'rechazado' || unit?.state === 'desperdicio';

  return (
    <div className="follow-panel">
      <div className="follow-panel__head">
        <span className="follow-panel__badge">
          <Icon name="activity" size={12} />
          Seguimiento
        </span>
        <strong className="follow-panel__code">
          {unit ? unit.code : `EP-${String(followedUnitId).padStart(6, '0')}`}
        </strong>
        <span className="follow-panel__state">
          {unit ? UNIT_STATE_LABELS[unit.state] : 'Sin datos'}
        </span>
        <button
          type="button"
          className="machine-card__close"
          onClick={() => followUnit(null)}
          aria-label="Dejar de seguir"
        >
          <Icon name="close" size={12} />
        </button>
      </div>

      <div className={`timeline${rejected ? ' timeline--rejected' : ''}`}>
        {PRODUCT_TIMELINE.map((step, stepIndex) => (
          <span
            key={step.state}
            className={`timeline__step${
              stepIndex < index ? ' timeline__step--done' : ''
            }${stepIndex === index ? ' timeline__step--current' : ''}`}
          >
            {step.label}
          </span>
        ))}
        {rejected && <span className="timeline__step timeline__step--rejected">Rechazado</span>}
      </div>

      {unit ? (
        <UnitTrace unit={unit} />
      ) : (
        <div className="muted" style={{ fontSize: 11 }}>
          La unidad ya no está en el registro reciente.
        </div>
      )}

      <div className="follow-panel__actions">
        <button type="button" className="btn btn--sm" onClick={followLatest}>
          <Icon name="step" size={12} />
          Seguir la última
        </button>
        <button type="button" className="btn btn--sm btn--ghost" onClick={() => followUnit(null)}>
          Dejar de seguir
        </button>
      </div>
    </div>
  );
}
