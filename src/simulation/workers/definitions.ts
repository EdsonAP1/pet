/**
 * Catálogo de los tres operarios de la planta.
 *
 * Cada trabajador tiene un puesto fijo y una tarea concreta dentro del
 * proceso. El motor solo modela su actividad (estados y duraciones); la
 * representación 3D recorre las rutas asociadas a cada tarea.
 */
export const WORKER_IDS = ['operario1', 'operario2', 'operario3'] as const;

export type WorkerId = (typeof WORKER_IDS)[number];

/** Estados de actividad de un operario. */
export const WORKER_STATES = [
  'disponible',
  'caminando',
  'transportando',
  'abasteciendo',
  'calibrando',
  'inspeccionando',
  'esperando',
] as const;

export type WorkerState = (typeof WORKER_STATES)[number];

export interface WorkerDefinition {
  id: WorkerId;
  nombre: string;
  rol: string;
  puesto: string;
  descripcion: string;
  /** Color de identificación en la escena 3D. */
  color: string;
}

export const WORKERS: Record<WorkerId, WorkerDefinition> = {
  operario1: {
    id: 'operario1',
    nombre: 'Operario 1',
    rol: 'Abastecimiento de materia prima',
    puesto: 'Almacén → tolva de extrusión',
    descripcion:
      'Recoge sacos de granulado del almacén, los transporta hasta la tolva y descarga el material. Sin su trabajo la extrusora se queda sin materia prima.',
    color: '#f59e0b',
  },
  operario2: {
    id: 'operario2',
    nombre: 'Operario 2',
    rol: 'Calibración y supervisión de soplado',
    puesto: 'Panel de la sopladora',
    descripcion:
      'Verifica los parámetros del molde, realiza la calibración de arranque y recalibra la máquina después de cada avería.',
    color: '#22d3ee',
  },
  operario3: {
    id: 'operario3',
    nombre: 'Operario 3',
    rol: 'Control de calidad',
    puesto: 'Estación de inspección',
    descripcion:
      'Supervisa los sensores, retira muestras periódicas y verifica manualmente el resultado de la inspección.',
    color: '#22c55e',
  },
};

export const WORKER_STATE_LABELS: Record<WorkerState, string> = {
  disponible: 'Disponible',
  caminando: 'Caminando',
  transportando: 'Transportando',
  abasteciendo: 'Abasteciendo',
  calibrando: 'Calibrando',
  inspeccionando: 'Inspeccionando',
  esperando: 'Esperando',
};

export const WORKER_STATE_COLORS: Record<WorkerState, string> = {
  disponible: '#22c55e',
  caminando: '#38bdf8',
  transportando: '#f59e0b',
  abasteciendo: '#f97316',
  calibrando: '#a855f7',
  inspeccionando: '#22d3ee',
  esperando: '#94a3b8',
};
