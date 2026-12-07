/**
 * Metadatos de las estaciones productivas y catálogos visuales.
 */
import type { MachineId, MachineStatus, UnitState } from '../../types/simulation';

export interface MachineDefinition {
  id: MachineId;
  nombre: string;
  proceso: string;
  descripcion: string;
  /** Etapa del proceso industrial (1-3). */
  etapa: number;
}

export const MACHINE_ORDER: readonly MachineId[] = ['extrusora', 'sopladora', 'inspeccion'];

export const MACHINES: Record<MachineId, MachineDefinition> = {
  extrusora: {
    id: 'extrusora',
    nombre: 'Extrusora',
    proceso: 'Alimentación y extrusión',
    descripcion:
      'Recibe los gránulos de HDPE, los funde en el barril y forma el parisón caliente que alimenta al molde.',
    etapa: 1,
  },
  sopladora: {
    id: 'sopladora',
    nombre: 'Sopladora',
    proceso: 'Moldeado y enfriamiento',
    descripcion:
      'Cierra el molde sobre el parisón, inyecta aire comprimido, conforma el envase y lo enfría antes de expulsarlo.',
    etapa: 2,
  },
  inspeccion: {
    id: 'inspeccion',
    nombre: 'Estación de inspección',
    proceso: 'Acabado, calidad y almacenamiento',
    descripcion:
      'Retira rebabas, mide el envase con sensores de calidad y lo desvía a almacén o a la caja de rechazos.',
    etapa: 3,
  },
};

export const STATUS_LABELS: Record<MachineStatus, string> = {
  funcionando: 'Funcionando',
  esperando: 'Esperando',
  bloqueada: 'Bloqueada',
  averiada: 'Avería',
  detenida: 'Detenida',
};

/**
 * Paleta de estado exigida: verde (funcionando), amarillo (esperando /
 * bloqueada), rojo (avería) y gris (detenida).
 */
export const STATUS_COLORS: Record<MachineStatus, string> = {
  funcionando: '#22c55e',
  esperando: '#f59e0b',
  bloqueada: '#eab308',
  averiada: '#ef4444',
  detenida: '#94a3b8',
};

export const UNIT_STATE_LABELS: Record<UnitState, string> = {
  pendiente: 'Pendiente',
  extrusion: 'Extrusión',
  moldeado: 'Moldeado',
  enfriamiento: 'Enfriamiento',
  transporte: 'En transporte',
  inspeccion: 'En inspección',
  aprobado: 'Aprobado',
  rechazado: 'Rechazado',
  almacenado: 'Almacenado',
  empaquetado: 'Empaquetado',
  despachado: 'Despachado',
  desperdicio: 'Desperdicio',
};

export const UNIT_STATE_COLORS: Record<UnitState, string> = {
  pendiente: '#94a3b8',
  extrusion: '#f97316',
  moldeado: '#38bdf8',
  enfriamiento: '#0ea5e9',
  transporte: '#a855f7',
  inspeccion: '#eab308',
  aprobado: '#22c55e',
  rechazado: '#ef4444',
  almacenado: '#16a34a',
  empaquetado: '#0ea5e9',
  despachado: '#14b8a6',
  desperdicio: '#7f1d1d',
};

/** Estados que ya no admiten más transiciones. */
export const TERMINAL_UNIT_STATES: ReadonlySet<UnitState> = new Set<UnitState>([
  'almacenado',
  'rechazado',
  'desperdicio',
]);

export function isTerminalUnitState(state: UnitState): boolean {
  return TERMINAL_UNIT_STATES.has(state);
}
