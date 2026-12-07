/**
 * Comparación de escenarios preconfigurados.
 *
 * Los tres se ejecutan con la misma semilla y la misma jornada, de modo que
 * las diferencias son atribuibles solo a los parámetros del proceso.
 */
import { useState } from 'react';
import { useSimulation } from '../hooks/useSimulation';
import { SCENARIOS } from '../simulation/scenarios/scenarios';
import { formatDecimal, formatInt, formatPct } from '../utils/format';
import { Icon } from './Icon';

export function ScenarioPanel({ onClose }: { onClose: () => void }) {
  const { loadScenario, runAllScenarios, scenarioResults, runningScenario } = useSimulation();
  const [executed, setExecuted] = useState(scenarioResults.length > 0);
  const busy = runningScenario !== null;

  const execute = (): void => {
    setExecuted(true);
    runAllScenarios();
  };

  const best = scenarioResults.reduce(
    (max, item) => (item.approved > max ? item.approved : max),
    0,
  );

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="Escenarios de producción">
      <div className="drawer">
        <div className="drawer__header">
          <Icon name="layers" size={18} />
          <div>
            <div className="drawer__title">Escenarios de producción</div>
            <div className="drawer__subtitle">Comparación bajo condiciones equivalentes y semilla reproducible</div>
          </div>
          <button type="button" className="btn btn--sm btn--icon" onClick={onClose} style={{ marginLeft: 'auto' }}>
            <Icon name="close" size={14} />
          </button>
        </div>

        <div className="drawer__body">
          {SCENARIOS.map((scenario) => (
            <div className="scenario-card" key={scenario.id}>
              <div className="scenario-card__head">
                <span className="scenario-card__tag">{scenario.id}</span>
                <span className="scenario-card__name">{scenario.nombre.split('·')[1]?.trim() ?? scenario.nombre}</span>
              </div>
              <p className="scenario-card__desc">{scenario.descripcion}</p>
              <button type="button" className="btn btn--sm" onClick={() => loadScenario(scenario.id)}>
                <Icon name="check" size={13} />
                Cargar y reiniciar
              </button>
            </div>
          ))}

          <button type="button" className="btn btn--primary btn--block" onClick={execute} disabled={busy}>
            {busy ? <span className="spinner" /> : <Icon name="fastForward" size={14} />}
            Ejecutar comparación de los tres escenarios
          </button>

          {executed && scenarioResults.length > 0 && (
            <>
              <table className="compare-table">
                <thead>
                  <tr>
                    <th>Escenario</th>
                    <th>Aprobados</th>
                    <th>Calidad</th>
                    <th>u/h</th>
                    <th>Espera</th>
                    <th>Utilización</th>
                  </tr>
                </thead>
                <tbody>
                  {scenarioResults.map((result) => (
                    <tr key={result.id}>
                      <td>{result.id}</td>
                      <td className={result.approved === best ? 'compare-highlight' : ''}>
                        {formatInt(result.approved)}
                      </td>
                      <td>{formatPct(result.qualityPct)}</td>
                      <td>{formatDecimal(result.producedPerHour)}</td>
                      <td>{formatDecimal(result.avgWaitingSeconds)} s</td>
                      <td>{formatPct(result.utilizationExtrusora)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div style={{ marginTop: 12 }}>
                {scenarioResults.map((result) => (
                  <div className="machine-card__row" key={result.id}>
                    <span>
                      {result.id} · cuello de botella
                    </span>
                    <span style={{ fontFamily: 'var(--font-ui)' }}>{result.bottleneck}</span>
                  </div>
                ))}
              </div>

              <div className="notice notice--info" style={{ marginTop: 12 }}>
                <span className="notice__icon">
                  <Icon name="info" size={14} />
                </span>
                <span>
                  Todos los escenarios simulan {formatDecimal(scenarioResults[0]?.simulatedSeconds ?? 0)} s de
                  jornada con la semilla 42424. La diferencia entre A y B cuantifica la mejora del proceso;
                  la de C, el coste de las averías.
                </span>
              </div>
            </>
          )}
        </div>

        <div className="drawer__footer">
          <div style={{ flex: 1 }} />
          <button type="button" className="btn" onClick={onClose}>
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
