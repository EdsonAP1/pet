/**
 * Posición 3D de una unidad de producción en función de su estado.
 *
 * Se usa en dos lugares para que no puedan desincronizarse:
 *  - el renderizado de envases (`ProductionUnits`);
 *  - la cámara del modo «Seguir producto».
 *
 * La línea es continua: cada estado coloca la botella en el punto exacto del
 * recorrido y las transiciones se interpolan sin saltos.
 */
import { blowSeconds } from '../../simulation/engine/formulas';
import { STORAGE_TRANSFER_SECONDS } from '../../simulation/engine/SimulationEngine';
import type { ProductionUnit, SimulationParams } from '../../types/simulation';
import { LINE, LINE_X, POSITIONS } from '../layout';

/** Escala visual del envase (el modelo real mide 0,25 m). */
export const BOTTLE_SCALE = 1.5;

export interface UnitPlacement {
  position: [number, number, number];
  scale: number;
  /** False cuando el envase ya está dentro de una caja o fuera de la planta. */
  visible: boolean;
  /** Etapa legible para la interfaz. */
  phase: string;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function unitPlacement(
  unit: ProductionUnit,
  clock: number,
  params: SimulationParams,
  scale = BOTTLE_SCALE,
): UnitPlacement {
  switch (unit.state) {
    // El parisón se forma dentro del molde cerrado.
    case 'moldeado': {
      const progress = clamp01((clock - unit.stateSince) / blowSeconds(params));
      return {
        position: [POSITIONS.blower.x, LINE.moldY, 0],
        scale: scale * (0.25 + 0.75 * progress),
        visible: true,
        phase: 'Soplado en el molde',
      };
    }
    case 'enfriamiento':
      return {
        position: [POSITIONS.blower.x, LINE.moldY, 0],
        scale,
        visible: true,
        phase: 'Enfriando en el molde',
      };
    // Transporte: la botella recorre la cinta desde el molde hasta la
    // estación de inspección.
    case 'transporte': {
      const duration = Math.max(params.transportTime, 0.001);
      const progress = clamp01((clock - unit.stateSince) / duration);
      return {
        position: [
          lerp(LINE_X.beltStart, LINE_X.inspect, progress),
          LINE.beltY,
          0,
        ],
        scale,
        visible: true,
        phase: 'Sobre la cinta',
      };
    }
    case 'inspeccion':
      return {
        position: [LINE_X.inspect, LINE.beltY, 0],
        scale,
        visible: true,
        phase: 'En inspección',
      };
    // Aprobado: viaja desde la inspección hasta la empaquetadora.
    case 'aprobado': {
      if (unit.boxId !== null) {
        return { position: [POSITIONS.packaging.x, 1.15, 0], scale, visible: false, phase: 'En la caja' };
      }
      const progress = clamp01((clock - unit.stateSince) / STORAGE_TRANSFER_SECONDS);
      return {
        position: [
          lerp(LINE_X.inspect, LINE_X.packIn, progress),
          LINE.packY,
          0,
        ],
        scale,
        visible: true,
        phase: 'Hacia el empaquetado',
      };
    }
    // Dentro de la caja abierta de la empaquetadora.
    case 'empaquetado':
      return {
        position: [POSITIONS.packaging.x, 1.15, 0],
        scale,
        visible: false,
        phase: 'En la caja',
      };
    case 'almacenado':
      return {
        position: [POSITIONS.racks.x, 1.1, POSITIONS.racks.z],
        scale,
        visible: false,
        phase: 'En el almacén',
      };
    case 'despachado':
      return {
        position: [POSITIONS.truck.x, 1.4, 0],
        scale,
        visible: false,
        phase: 'Despachado',
      };
    case 'rechazado': {
      // Representación visual de la expulsión hacia el recipiente de rechazo.
      const progress = clamp01((clock - unit.stateSince) / 2);
      return {
        position: [lerp(LINE_X.inspect, LINE_X.inspect + 1.1, progress), lerp(LINE.beltY, 0.52, progress), lerp(0, 0.95, progress)],
        scale,
        visible: clock >= unit.stateSince && progress < 1,
        phase: 'Rechazado',
      };
    }
    case 'desperdicio':
      return {
        position: [POSITIONS.blower.x, 0.4, 0],
        scale,
        visible: false,
        phase: 'Descartado',
      };
    default:
      return {
        position: [POSITIONS.extruder.x, 1.1, 0],
        scale,
        visible: false,
        phase: 'En extrusión',
      };
  }
}
