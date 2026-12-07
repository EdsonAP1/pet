/**
 * Tipos de las "instantáneas" (snapshots) que el motor entrega a la interfaz.
 *
 * El motor es la única fuente de verdad: la escena 3D y el dashboard leen
 * estos objetos, y nunca calculan estadísticas por su cuenta.
 */
import type {
  MachineId,
  MachineStatus,
  MaterialBalance,
  ProductionCounts,
  ProductionUnit,
  SimulationEvent,
  SimulationParams,
  SimulationStatus,
} from './simulation';
import type { WorkerId, WorkerState } from '../simulation/workers/definitions';

/** Tiempo de un operario repartido por estado. */
export interface WorkerTimeBreakdown {
  disponible: number;
  caminando: number;
  transportando: number;
  abasteciendo: number;
  calibrando: number;
  inspeccionando: number;
  esperando: number;
}

export interface WorkerSnapshot {
  id: WorkerId;
  state: WorkerState;
  statusSince: number;
  time: WorkerTimeBreakdown;
  /** Tiempo en actividad productiva / tiempo simulado × 100. */
  utilizationPct: number;
  /** Tareas completadas (sacos descargados, calibraciones, muestras). */
  tasksCompleted: number;
  /** Unidades manipuladas (sacos abastecidos). */
  handled: number;
  /** Tiempo total de trabajo efectivo (s). */
  effectiveSeconds: number;
}

/** Acumuladores de tiempo por estado de máquina. */
export interface MachineTimeBreakdown {
  funcionando: number;
  esperando: number;
  bloqueada: number;
  averiada: number;
  detenida: number;
}

export interface MachineSnapshot {
  id: MachineId;
  status: MachineStatus;
  /** Unidad que está procesando, si la hay. */
  currentUnitId: number | null;
  /** Cambios completados. */
  cyclesCompleted: number;
  /** Número de fallas ocurridas. */
  failures: number;
  /** Tiempo acumulado por estado (incluye el intervalo abierto). */
  time: MachineTimeBreakdown;
  /** Tiempo productivo / tiempo simulado × 100. */
  utilizationPct: number;
  /** Tiempo no productivo / tiempo simulado × 100. */
  downtimePct: number;
  /** Estado actual desde qué instante. */
  statusSince: number;
}

export interface QueueSnapshot {
  /** Unidades esperando inspección. */
  intermediateLength: number;
  intermediateCapacity: number;
  /** Unidades viajando por la cinta. */
  inTransport: number;
  /** Ocupación total del almacenamiento intermedio. */
  occupancy: number;
}

export interface RatesSnapshot {
  /** Unidades terminadas por minuto de simulación. */
  perMinute: number;
  /** Unidades terminadas por hora de simulación. */
  perHour: number;
  /** Envases aprobados por hora. */
  approvedPerHour: number;
  /** Tasa instantánea teórica de la línea (unidades/hora). */
  linePerHour: number;
}

export interface TimeStatsSnapshot {
  /** Tiempo simulado (s). */
  simulatedSeconds: number;
  /** Tiempo restante de jornada (s). */
  remainingShiftSeconds: number;
  /** Tiempo medio desde la creación hasta la clasificación (s). */
  avgManufacturingSeconds: number;
  /** Tiempo medio de espera no productiva (s). */
  avgWaitingSeconds: number;
  /** Tiempo medio de ciclo real de la unidad combinada (s). */
  avgUnitCycleSeconds: number;
}

export interface CapacitySnapshot {
  /** Capacidad teórica de la unidad extrusión+moldes (envases/h). */
  combinedUnitPerHour: number;
  /** Capacidad teórica de la estación de inspección (envases/h). */
  inspectionPerHour: number;
  /** Capacidad teórica de la línea (mínimo de las anteriores). */
  linePerHour: number;
  /** Capacidad de la jornada configurada (envases/jornada). */
  shiftCapacity: number;
}

export interface BottleneckInfo {
  machine: MachineId;
  label: string;
  reason: string;
  /** Utilización de la estación cuello de botella (%). */
  utilizationPct: number;
  /** Capacidad teórica de la estación (unidades/h). */
  capacityPerHour: number;
}

export interface ProjectionSnapshot {
  /** Producción por jornada (tasa actual × jornada). */
  dailyUnits: number;
  /** Proyección semanal según días laborables. */
  weeklyUnits: number;
  /** Proyección mensual según días laborables. */
  monthlyUnits: number;
}

export interface SeriesPoint {
  minute: number;
  /** Segundos simulados al inicio del minuto. */
  timeSeconds: number;
  completed: number;
  approved: number;
  rejected: number;
  consumedGrams: number;
  cumulativeCompleted: number;
  cumulativeApproved: number;
  cumulativeRejected: number;
  cumulativeConsumedGrams: number;
  queueOccupancy: number;
}

export interface ConservationCheck {
  balanced: boolean;
  /** initial - (remaining + producto + rechazo + desperdicio + rebaba + en proceso) */
  deltaGrams: number;
}

/** Indicadores de eficiencia de la línea y del factor humano. */
export interface EfficiencySnapshot {
  /** Producción real / capacidad teórica × 100. */
  lineEfficiencyPct: number;
  /** Botellas proyectadas a la jornada según la tasa actual. */
  bottlesPerShift: number;
  /** Operario con mayor utilización (posible cuello humano). */
  humanBottleneckId: WorkerId | null;
  humanBottleneckUtilization: number;
}
/** Estado de la cadena de empaquetado, paletizado y despacho. */
export interface LogisticsSnapshot {
  /** Botellas dentro de cajas selladas. */
  packedBottles: number;
  /** Cajas completas y selladas. */
  boxesProduced: number;
  /** Botellas de la caja abierta en este momento. */
  openBoxBottles: number;
  /** Botellas por caja configuradas. */
  bottlesPerBox: number;
  /** Palés completos formados. */
  palletsProduced: number;
  /** Palés esperando en el almacén. */
  palletsInStorage: number;
  storageCapacity: number;
  /** Botellas embarcadas en camiones que ya salieron. */
  dispatchedBottles: number;
  /** Palés embarcados en camiones que ya salieron. */
  dispatchedPallets: number;
  trucksSent: number;
  /** Botellas esperando ser empaquetadas. */
  pendingPacking: number;
  /** La cadena está bloqueada por falta de hueco en el almacén. */
  packagingBlocked: boolean;
  truckAtDock: boolean;
  truckLoadedPallets: number;
  truckCapacity: number;
}

export interface SimulationSnapshot {
  clock: number;
  shiftEnd: number;
  status: SimulationStatus;
  params: SimulationParams;
  machines: MachineSnapshot[];
  workers: WorkerSnapshot[];
  activeUnits: ProductionUnit[];
  recentUnits: ProductionUnit[];
  counts: ProductionCounts;
  material: MaterialBalance;
  rates: RatesSnapshot;
  times: TimeStatsSnapshot;
  capacity: CapacitySnapshot;
  projections: ProjectionSnapshot;
  queues: QueueSnapshot;
  logistics: LogisticsSnapshot;
  efficiency: EfficiencySnapshot;
  series: SeriesPoint[];
  events: SimulationEvent[];
  bottleneck: BottleneckInfo;
  conservation: ConservationCheck;
  /** Calidad calculada sobre unidades terminadas (%). */
  qualityPct: number;
}
