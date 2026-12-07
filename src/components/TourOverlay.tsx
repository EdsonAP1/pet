/**
 * Modo exposición cinematográfico de cinco capítulos.
 *
 * Recorre la cadena completa con la cámara enfocada en cada proceso. Mientras
 * está activo, la aplicación oculta los paneles laterales e inferiores para
 * que la fábrica ocupe la mayor parte de la pantalla.
 */
import { useEffect } from 'react';
import { useSimulation } from '../hooks/useSimulation';
import { formatDecimal } from '../utils/format';
import { Icon } from './Icon';
import type { CameraView } from '../hooks/useSimulation';

interface TourStep {
  step: number;
  view: CameraView;
  eyebrow: string;
  title: string;
  body: string;
  hint?: string;
}

const TOUR_STEPS: TourStep[] = [
  {
    step: 1,
    view: 'proceso1',
    eyebrow: 'Capítulo 1 de 5',
    title: 'Materia prima y extrusión',
    body:
      'El operario 1 repone la tolva con sacos de granulado. El barril se calienta con resistencias y el tornillo funde y comprime el plástico hasta formar el parisón: un tubo caliente que todavía no es un envase.',
    hint: 'Sin materia prima la línea se detiene de verdad: la tolva es finita.',
  },
  {
    step: 2,
    view: 'proceso2',
    eyebrow: 'Capítulo 2 de 5',
    title: 'Moldeado por soplado',
    body:
      'El operario 2 calibra el molde y vigila el panel. El molde se cierra sobre el parisón, la aguja inyecta aire comprimido y el plástico se expande contra la cavidad. Después enfría y se expulsa el envase.',
    hint: 'Extrusión y soplado comparten molde: el ciclo es la suma de ambos tiempos.',
  },
  {
    step: 3,
    view: 'proceso3',
    eyebrow: 'Capítulo 3 de 5',
    title: 'Control de calidad',
    body:
      'Los sensores y la cámara verifican cada envase. El operario 3 retira muestras periódicas para inspección manual. Los aprobados siguen a empaquetado; los defectuosos caen en la caja naranja de rechazos.',
    hint: 'Los rechazados nunca llegan al empaquetado: está verificado en las pruebas.',
  },
  {
    step: 4,
    view: 'proceso4',
    eyebrow: 'Capítulo 4 de 5',
    title: 'Empaquetado automático',
    body:
      'El cabezal coloca las botellas una a una en la caja. Al completar el lote, la barra de sellado baja, se etiqueta la caja y el palé suma una caja más. Al completar el palé, entra el montacargas.',
    hint: 'Una caja abierta cuenta como inventario en proceso, no como producto terminado.',
  },
  {
    step: 5,
    view: 'proceso5',
    eyebrow: 'Capítulo 5 de 5',
    title: 'Almacenamiento y despacho',
    body:
      'El montacargas lleva cada palé a las estanterías. Cada cierto tiempo entra un camión, se carga palé a palé y sale de la planta. Solo entonces las botellas pasan a estado despachado.',
    hint: 'Cada botella conserva caja, palé y camión: su recorrido completo es auditable.',
  },
];

export function TourOverlay() {
  const { tourStep, setTourStep, setCameraView, snapshot, followUnit } = useSimulation();
  const current = TOUR_STEPS[tourStep - 1];

  useEffect(() => {
    if (current) setCameraView(current.view);
    // Al entrar en modo exposición se deja de seguir una botella concreta.
    if (current) followUnit(null);
  }, [current, setCameraView, followUnit]);

  if (!current) return null;

  const isLast = tourStep >= TOUR_STEPS.length;

  return (
    <div className="tour-card">
      <div className="tour-card__step">
        <Icon name="flask" size={13} />
        {current.eyebrow}
      </div>
      <h3 className="tour-card__title">{current.title}</h3>
      <p className="tour-card__body">{current.body}</p>

      {current.hint && (
        <div className="tour-card__body" style={{ fontSize: 10.5, marginTop: 6, color: 'var(--cyan)' }}>
          {current.hint}
        </div>
      )}

      {tourStep === 1 && (
        <div className="tour-card__body" style={{ fontSize: 10.5, marginTop: 6 }}>
          Tolva: {formatDecimal(snapshot.material.hopperGrams)} g · Almacén:{' '}
          {formatDecimal(snapshot.material.warehouseGrams)} g
        </div>
      )}
      {tourStep === 2 && (
        <div className="tour-card__body" style={{ fontSize: 10.5, marginTop: 6 }}>
          Ciclo de la unidad: {formatDecimal(snapshot.params.extrusionTime)} s +{' '}
          {formatDecimal(snapshot.params.moldingTime)} s ={' '}
          {formatDecimal(snapshot.params.extrusionTime + snapshot.params.moldingTime)} s
        </div>
      )}
      {tourStep === 4 && (
        <div className="tour-card__body" style={{ fontSize: 10.5, marginTop: 6 }}>
          {formatDecimal(snapshot.logistics.boxesProduced)} cajas ·{' '}
          {formatDecimal(snapshot.logistics.palletsProduced)} palés
        </div>
      )}
      {tourStep === 5 && (
        <div className="tour-card__body" style={{ fontSize: 10.5, marginTop: 6 }}>
          Almacén: {snapshot.logistics.palletsInStorage}/{snapshot.logistics.storageCapacity} palés ·
          Despachadas: {snapshot.logistics.dispatchedBottles} botellas
        </div>
      )}

      <div className="tour-card__actions">
        <button
          type="button"
          className="btn btn--sm"
          onClick={() => setTourStep(Math.max(1, tourStep - 1))}
          disabled={tourStep <= 1}
        >
          <Icon name="chevronLeft" size={13} />
          Anterior
        </button>
        {isLast ? (
          <button type="button" className="btn btn--sm btn--primary" onClick={() => setTourStep(0)}>
            <Icon name="check" size={13} />
            Finalizar recorrido
          </button>
        ) : (
          <button
            type="button"
            className="btn btn--sm btn--primary"
            onClick={() => setTourStep(tourStep + 1)}
          >
            Siguiente
            <Icon name="chevronRight" size={13} />
          </button>
        )}
        <button type="button" className="btn btn--sm btn--ghost" onClick={() => setTourStep(0)}>
          Salir
        </button>
      </div>
    </div>
  );
}
