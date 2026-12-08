/** Modos de producción y comparación de jornadas reproducibles. */
import { useSimulation } from '../hooks/useSimulation';
import { PARAM_LIMITS, validateParams } from '../simulation/engine/validation';
import type { SimulationParams } from '../types/simulation';
import { formatDecimal, formatGrams, formatInt, formatPct } from '../utils/format';
import { Icon } from './Icon';

const FIELDS: Array<{ field: keyof SimulationParams; label: string }> = [
  { field: 'extrusionTime', label: 'Extrusión' },
  { field: 'moldingTime', label: 'Moldeado y enfriamiento' },
  { field: 'inspectionTime', label: 'Inspección' },
  { field: 'defectRatePct', label: 'Defectuosos' },
  { field: 'failureMeanTime', label: 'Tiempo medio entre fallas' },
  { field: 'repairTime', label: 'Reparación' },
];

export function ScenarioPanel({ onClose }: { onClose: () => void }) {
  const { loadScenario, runAllScenarios, scenarioResults, scenarioDefinitions, activeScenario, updateScenario, copyCurrentToScenario, updateScenarioCommon, runningScenario } = useSimulation();
  const busy = runningScenario !== null;
  const invalid = scenarioDefinitions.some((scenario) => validateParams(scenario.params).some((issue) => issue.severity === 'error'));
  const common = scenarioDefinitions[0]?.params;

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="Escenarios de producción">
      <div className="drawer drawer--scenarios">
        <div className="drawer__header">
          <Icon name="layers" size={18} />
          <div><div className="drawer__title">Modos de producción</div><div className="drawer__subtitle">Configura, carga y compara una jornada</div></div>
          <button type="button" className="btn btn--sm btn--icon" aria-label="Cerrar escenarios" onClick={onClose} style={{ marginLeft: 'auto' }}><Icon name="close" size={14} /></button>
        </div>
        <div className="drawer__body">
          <p className="scenario-intro">Selecciona un modo para verlo en la fábrica o compara los tres. Cargar un modo reinicia la jornada actual; después pulsa Iniciar.</p>
          {common && <div className="scenario-common">
            <label>Jornada común (h)<input aria-label="Jornada común en horas" type="number" min="0.5" max="24" step="0.5" value={Number.isFinite(common.shiftHours) ? common.shiftHours : ''} onChange={(event) => updateScenarioCommon('shiftHours', event.target.value === '' ? NaN : Number(event.target.value))} /></label>
            <label>Semilla común<input aria-label="Semilla común" type="number" min="0" step="1" value={Number.isFinite(common.seed) ? common.seed : ''} onChange={(event) => updateScenarioCommon('seed', event.target.value === '' ? NaN : Number(event.target.value))} /></label>
          </div>}
          {scenarioDefinitions.map((scenario) => {
            const errors = validateParams(scenario.params).filter((issue) => issue.severity === 'error');
            const loaded = activeScenario === scenario.id;
            return <section className={`scenario-card${loaded ? ' scenario-card--active' : ''}`} key={scenario.id}>
              <div className="scenario-card__head"><span className="scenario-card__tag">{scenario.id}</span><span className="scenario-card__name">{scenario.nombre.split('·')[1]?.trim() ?? scenario.nombre}</span>{loaded && <span className="scenario-loaded">Modo actual</span>}</div>
              <p className="scenario-card__desc">{scenario.descripcion}</p>
              <details className="scenario-details"><summary>Editar condiciones</summary><div className="scenario-fields">
                {FIELDS.map(({ field, label }) => {
                  const limits = PARAM_LIMITS[field];
                  const issue = errors.find((error) => error.field === field);
                  return <label className="scenario-field" key={field}>
                    <span>{label} ({limits.unit || 'valor'})</span>
                    <input type="number" aria-label={`${label} · ${scenario.nombre}`} min={limits.min} max={limits.max} step={limits.step} value={Number.isFinite(scenario.params[field]) ? scenario.params[field] : ''} onChange={(event) => updateScenario(scenario.id, field, event.target.value === '' ? NaN : Number(event.target.value))} />
                    {issue && <span className="scenario-error">{issue.message}</span>}
                  </label>;
                })}
              </div><p className="scenario-help">Un tiempo medio entre fallas de 0 desactiva las averías. Para usar otros valores, configura la fábrica en Parámetros y cópialos a este modo.</p><button type="button" className="btn btn--sm" onClick={() => copyCurrentToScenario(scenario.id)}>Copiar parámetros actuales</button></details>
              {errors.length > 0 && <div className="scenario-error" role="alert">{errors[0]?.message}</div>}
              <button type="button" className="btn btn--sm" onClick={() => loadScenario(scenario.id)} disabled={errors.length > 0 || busy}>
                <Icon name="check" size={13} />{loaded ? 'Volver a cargar' : 'Cargar modo'}
              </button>
            </section>;
          })}
          <button type="button" className="btn btn--primary btn--block" onClick={runAllScenarios} disabled={busy || invalid}>
            {busy ? <span className="spinner" /> : <Icon name="fastForward" size={14} />} Comparar los tres modos
          </button>
          {invalid && <p className="scenario-error">Corrige los parámetros antes de comparar.</p>}
          {scenarioResults.length > 0 && <section className="scenario-results" aria-label="Resultados de la comparación">
            <h3>Envases aprobados por jornada</h3>
            <p className="scenario-help">La barra más larga indica la mayor cantidad aprobada en esta comparación.</p>
            {scenarioResults.map((result) => <div className="scenario-bar-row" key={result.id}>
              <div className="scenario-bar-heading"><strong>{result.nombre}</strong><span>{formatInt(result.approved)} u</span></div>
              <div className="scenario-bar-track"><div className={`scenario-bar-fill scenario-bar-fill--${result.id}`} style={{ width: `${result.approvedBarPct}%` }} /></div>
              <div className="scenario-help">{result.id === 'A' ? 'Referencia' : result.approvedDifferencePct === null ? `Diferencia: ${formatInt(result.approvedDifference)} u; porcentaje no disponible` : `${result.approvedDifference > 0 ? '+' : ''}${formatInt(result.approvedDifference)} u · ${result.approvedDifferencePct > 0 ? '+' : ''}${formatPct(result.approvedDifferencePct)} frente al realista`}</div>
            </div>)}
            <div className="scenario-table-wrap"><table className="compare-table">
              <thead><tr><th>Indicador</th>{scenarioResults.map((result) => <th key={result.id}>{result.nombre.split('·')[1]?.trim()}</th>)}</tr></thead>
              <tbody>
                <tr><td>Aprobados</td>{scenarioResults.map((r) => <td key={r.id}>{formatInt(r.approved)}</td>)}</tr>
                <tr><td>Rechazados</td>{scenarioResults.map((r) => <td key={r.id}>{formatInt(r.rejected)}</td>)}</tr>
                <tr><td>Desperdicio</td>{scenarioResults.map((r) => <td key={r.id}>{formatInt(r.scrapped)}</td>)}</tr>
                <tr><td>Calidad</td>{scenarioResults.map((r) => <td key={r.id}>{formatPct(r.qualityPct)}</td>)}</tr>
                <tr><td>Terminados por hora</td>{scenarioResults.map((r) => <td key={r.id}>{formatDecimal(r.producedPerHour)}</td>)}</tr>
                <tr><td>Espera media</td>{scenarioResults.map((r) => <td key={r.id}>{formatDecimal(r.avgWaitingSeconds)} s</td>)}</tr>
                <tr><td>Material consumido</td>{scenarioResults.map((r) => <td key={r.id}>{formatGrams(r.consumedGrams)}</td>)}</tr>
                <tr><td>Cajas selladas</td>{scenarioResults.map((r) => <td key={r.id}>{formatInt(r.boxesProduced)}</td>)}</tr>
                <tr><td>Palés completos</td>{scenarioResults.map((r) => <td key={r.id}>{formatInt(r.palletsProduced)}</td>)}</tr>
                <tr><td>Envases despachados</td>{scenarioResults.map((r) => <td key={r.id}>{formatInt(r.dispatchedBottles)}</td>)}</tr>
                <tr><td>Utilización extrusora</td>{scenarioResults.map((r) => <td key={r.id}>{formatPct(r.utilizationExtrusora)}</td>)}</tr>
                <tr><td>Utilización sopladora</td>{scenarioResults.map((r) => <td key={r.id}>{formatPct(r.utilizationSopladora)}</td>)}</tr>
                <tr><td>Utilización inspección</td>{scenarioResults.map((r) => <td key={r.id}>{formatPct(r.utilizationInspeccion)}</td>)}</tr>
                <tr><td>Cuello de botella</td>{scenarioResults.map((r) => <td key={r.id}>{r.bottleneck}</td>)}</tr>
              </tbody>
            </table></div>
            <div className="notice notice--info" style={{ marginTop: 14 }}><span className="notice__icon"><Icon name="info" size={14} /></span><span>Jornadas de {formatDecimal((scenarioResults[0]?.params.shiftHours ?? 0))} h con semilla {formatInt(scenarioResults[0]?.params.seed ?? 0)}. Una sola simulación por modo es reproducible, pero no representa toda la variabilidad posible. Los valores iniciales son supuestos académicos.</span></div>
          </section>}
        </div>
        <div className="drawer__footer"><span className="scenario-help">Los cambios de condiciones se guardan durante esta sesión.</span><div style={{ flex: 1 }} /><button type="button" className="btn" onClick={onClose}>Cerrar</button></div>
      </div>
    </div>
  );
}
