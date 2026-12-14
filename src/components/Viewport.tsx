/**
 * Visor 3D con su HUD: vistas de cámara, leyenda de estados y modo exposición.
 */
import { useSimulation } from '../hooks/useSimulation';
import { STATUS_COLORS } from '../simulation/machines/definitions';
import { FactoryScene } from '../scene/factory/FactoryScene';
import { Icon } from './Icon';
import { ErrorBoundary } from './ErrorBoundary';
import { FollowPanel } from './FollowPanel';
import { MachineInfo } from './MachineInfo';
import { TourOverlay } from './TourOverlay';
import type { CameraView } from '../hooks/useSimulation';

const VIEWS: Array<{ id: CameraView; label: string; short: string }> = [
  { id: 'panoramica', label: 'Vista panorámica', short: 'Panorámica' },
  { id: 'isometrica', label: 'Vista isométrica', short: 'Isométrica' },
  { id: 'nave', label: 'Vista general de la nave', short: 'Nave' },
  { id: 'superior', label: 'Vista superior', short: 'Superior' },
  { id: 'almacenes', label: 'Vista de los almacenes', short: 'Almacenes' },
  { id: 'logistica', label: 'Vista de logística y despacho', short: 'Logística' },
  { id: 'barrio', label: 'Vista del barrio y las calles', short: 'Barrio' },
  { id: 'proceso1', label: 'Proceso 1 · Extrusión', short: 'P1' },
  { id: 'proceso2', label: 'Proceso 2 · Soplado', short: 'P2' },
  { id: 'proceso3', label: 'Proceso 3 · Calidad', short: 'P3' },
  { id: 'proceso4', label: 'Proceso 4 · Empaquetado', short: 'P4' },
  { id: 'proceso5', label: 'Proceso 5 · Despacho', short: 'P5' },
];

export function Viewport() {
  const {
    cameraView,
    setCameraView,
    tourStep,
    setTourStep,
    toggleFullscreen,
    isFullscreen,
    followedUnitId,
    followLatest,
    followUnit,
  } = useSimulation();

  return (
    <main className="viewport" aria-label="Vista 3D de la fábrica">
      <ErrorBoundary title="No se pudo iniciar la escena 3D">
        <FactoryScene />
      </ErrorBoundary>

      <div className="viewport__hud">
        <div className="hud-row">
          <div className="hud-group hud-group--views">
            {VIEWS.map((view) => (
              <button
                key={view.id}
                type="button"
                className={`hud-chip${cameraView === view.id ? ' hud-chip--active' : ''}`}
                onClick={() => setCameraView(view.id)}
                title={view.label}
              >
                {view.short}
              </button>
            ))}
          </div>

          <div className="hud-group hud-group--actions">
            <button
              type="button"
              className={`hud-chip${tourStep > 0 ? ' hud-chip--active' : ''}`}
              onClick={() => setTourStep(tourStep > 0 ? 0 : 1)}
              title="Recorrido guiado por los cinco procesos"
            >
              <Icon name="flask" size={13} />
              Modo exposición
            </button>
            <button
              type="button"
              className={`hud-chip${followedUnitId !== null ? ' hud-chip--active' : ''}`}
              onClick={() => (followedUnitId !== null ? followUnit(null) : followLatest())}
              title="Seguir una botella por toda la línea"
            >
              <Icon name="activity" size={13} />
              Seguir producto
            </button>
            <button
              type="button"
              className="hud-chip"
              onClick={toggleFullscreen}
              title={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
            >
              <Icon name="expand" size={13} />
            </button>
          </div>

          <div style={{ flex: 1 }} />

          <div className="hud-chip hud-chip--hint" style={{ pointerEvents: 'none' }}>
            <Icon name="camera" size={13} />
            Arrastre para orbitar · rueda para zoom
          </div>
        </div>

        <div className="hud-row hud-row--bottom">
          <div className="viewport__legend">
            <span className="legend-item">
              <i style={{ background: STATUS_COLORS.funcionando }} /> Funcionando
            </span>
            <span className="legend-item">
              <i style={{ background: STATUS_COLORS.esperando }} /> Esperando
            </span>
            <span className="legend-item">
              <i style={{ background: STATUS_COLORS.bloqueada }} /> Bloqueada
            </span>
            <span className="legend-item">
              <i style={{ background: STATUS_COLORS.averiada }} /> Avería
            </span>
            <span className="legend-item">
              <i style={{ background: STATUS_COLORS.detenida }} /> Detenida
            </span>
          </div>
        </div>
      </div>

      <MachineInfo />
      <FollowPanel />
      {tourStep > 0 && <TourOverlay />}
    </main>
  );
}
