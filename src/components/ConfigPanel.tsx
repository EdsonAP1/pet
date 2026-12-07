/**
 * Editor de parámetros de simulación.
 *
 * Los cambios se aplican reiniciando la ejecución (empezar una jornada nueva),
 * tal como exige el modelo: no se permite modificar la estructura del proceso
 * con la simulación en marcha.
 */
import { useMemo, useState } from 'react';
import { useSimulation } from '../hooks/useSimulation';
import { PARAM_LABELS, PARAMS_DISCLAIMER } from '../simulation/engine/defaults';
import { PARAM_LIMITS, validateParams } from '../simulation/engine/validation';
import type { ParamField } from '../simulation/engine/validation';
import type { SimulationParams } from '../types/simulation';
import { Icon } from './Icon';

const GROUPS: Array<{ title: string; fields: ParamField[] }> = [
  { title: 'Jornada y proyección', fields: ['shiftHours', 'workingDaysPerWeek', 'workingDaysPerMonth'] },
  { title: 'Tiempos de proceso', fields: ['extrusionTime', 'moldingTime', 'inspectionTime', 'transportTime'] },
  { title: 'Materiales', fields: ['initialRawMaterialGrams', 'gramsPerUnit', 'bottleWeightGrams'] },
  { title: 'Línea y calidad', fields: ['intermediateCapacity', 'defectRatePct'] },
  {
    title: 'Operarios y materia prima',
    fields: [
      'hopperCapacityGrams',
      'sackSizeGrams',
      'replenishThresholdPct',
      'replenishTripTime',
      'calibrationTime',
      'sampleInterval',
      'sampleDuration',
    ],
  },
  {
    title: 'Empaquetado y despacho',
    fields: [
      'bottlesPerBox',
      'boxesPerPallet',
      'packingTimePerBottle',
      'sealingTime',
      'storageCapacityPallets',
      'truckIntervalSeconds',
      'truckLoadTimePerPallet',
      'truckCapacityPallets',
    ],
  },
  { title: 'Fallas y mantenimiento', fields: ['failureMeanTime', 'repairTime'] },
  { title: 'Reproducibilidad', fields: ['seed'] },
];

export function ConfigPanel({ onClose }: { onClose: () => void }) {
  const { params, applyParams, restoreDefaults, snapshot } = useSimulation();
  const [draft, setDraft] = useState<SimulationParams>({ ...params });
  const [attempted, setAttempted] = useState(false);

  const issues = useMemo(() => validateParams(draft), [draft]);
  const errors = useMemo(() => issues.filter((issue) => issue.severity === 'error'), [issues]);
  const invalidFields = useMemo(
    () => new Set(errors.filter(() => attempted).map((issue) => issue.field)),
    [errors, attempted],
  );

  const update = (field: ParamField, raw: string): void => {
    const value = raw === '' ? Number.NaN : Number(raw);
    setDraft((current) => ({ ...current, [field]: value }));
  };

  const apply = (): void => {
    setAttempted(true);
    if (errors.length > 0) return;
    if (applyParams(draft)) onClose();
  };

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="Parámetros de simulación">
      <div className="drawer">
        <div className="drawer__header">
          <Icon name="settings" size={18} />
          <div>
            <div className="drawer__title">Parámetros de simulación</div>
            <div className="drawer__subtitle">
              Aplicar reinicia la jornada: la configuración no cambia en caliente
            </div>
          </div>
          <button type="button" className="btn btn--sm btn--icon" onClick={onClose} style={{ marginLeft: 'auto' }}>
            <Icon name="close" size={14} />
          </button>
        </div>

        <div className="drawer__body">
          <div className="notice" style={{ marginBottom: 14 }}>
            <span className="notice__icon">
              <Icon name="warning" size={14} />
            </span>
            <span>{PARAMS_DISCLAIMER}</span>
          </div>

          {GROUPS.map((group) => (
            <div key={group.title}>
              <h4 className="form-section-title">{group.title}</h4>
              {group.fields.map((field) => {
                const meta = PARAM_LABELS[field];
                const limits = PARAM_LIMITS[field];
                const value = draft[field];
                const hasError = invalidFields.has(field);
                return (
                  <div className="field" key={field}>
                    <div>
                      <div className="field__label">{meta.label}</div>
                      <div className="field__help">{meta.help}</div>
                    </div>
                    <div className="field__input-wrap">
                      <input
                        className={`field__input${hasError ? ' field__input--error' : ''}`}
                        type="number"
                        inputMode="decimal"
                        value={Number.isFinite(value) ? value : ''}
                        min={limits.min}
                        max={limits.max}
                        step={limits.step}
                        onChange={(event) => update(field, event.target.value)}
                      />
                      {limits.unit ? <span className="field__unit">{limits.unit}</span> : null}
                    </div>
                    {hasError && (
                      <div className="field__error">
                        {errors.find((issue) => issue.field === field)?.message}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))}

          <div className="divider" />
          <div className="notice notice--info">
            <span className="notice__icon">
              <Icon name="info" size={14} />
            </span>
            <span>
              Capacidad teórica actual: <strong>{snapshot.capacity.linePerHour.toFixed(1)} u/h</strong>. La
              unidad extrusión-soplado trabaja en ciclos de{' '}
              <strong>{(draft.extrusionTime + draft.moldingTime).toFixed(1)} s</strong>.
            </span>
          </div>
        </div>

        <div className="drawer__footer">
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => {
              setDraft({ ...params });
              setAttempted(false);
            }}
          >
            Descartar cambios
          </button>
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => {
              restoreDefaults();
              onClose();
            }}
          >
            Valores por defecto
          </button>
          <div style={{ flex: 1 }} />
          <button type="button" className="btn btn--primary" onClick={apply}>
            <Icon name="check" size={14} />
            Aplicar y reiniciar
          </button>
        </div>
      </div>
    </div>
  );
}
