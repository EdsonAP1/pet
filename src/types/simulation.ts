/**
 * Tipos del dominio de simulación.
 *
 * Este módulo no depende de React ni de Three.js: el motor matemático debe
 * poder ejecutarse en Node (pruebas, escenarios) sin navegador.
 */

/** Estados por los que atraviesa una unidad de producción. */
export const UNIT_STATES = [
  'pendiente',
  'extrusion',
  'moldeado',
  'enfriamiento',
  'transporte',
  'inspeccion',
  'aprobado',
  'rechazado',
  'almacenado',
  'empaquetado',
  'despachado',
  'desperdicio',
] as const;

export type UnitState = (typeof UNIT_STATES)[number];

/** Identificadores de las estaciones productivas. */
export const MACHINE_IDS = ['extrusora', 'sopladora', 'inspeccion'] as const;

export type MachineId = (typeof MACHINE_IDS)[number];

/**
 * Estado operativo de una máquina.
 * - funcionando: procesando una unidad
 * - esperando: disponible pero sin trabajo
 * - bloqueada: tiene trabajo potencial pero no puede entregarlo (buffer lleno)
 * - averiada: en reparación
 * - detenida: parada manual del operador
 */
export type MachineStatus =
  | 'detenida'
  | 'esperando'
  | 'funcionando'
  | 'bloqueada'
  | 'averiada';

export type SimulationStatus = 'lista' | 'ejecutando' | 'pausada' | 'finalizada';

export type QualityResult = 'pendiente' | 'aprobado' | 'rechazado' | 'desperdicio';

/**
 * Parámetros de la simulación. Todos los tiempos están en segundos
 * virtuales de simulación y todas las masas en gramos.
 */
export interface SimulationParams {
  /** Duración de la jornada laboral. */
  shiftHours: number;
  /** Duración de la etapa de extrusión del parisón. */
  extrusionTime: number;
  /** Duración total de moldeado + enfriamiento. */
  moldingTime: number;
  /** Duración de la inspección de calidad. */
  inspectionTime: number;
  /** Tiempo de traslado por la cinta transportadora. */
  transportTime: number;
  /** Materia prima disponible al inicio de la jornada (g). */
  initialRawMaterialGrams: number;
  /** Materia prima consumida por cada unidad (g). */
  gramsPerUnit: number;
  /** Masa del envase terminado (g). */
  bottleWeightGrams: number;
  /** Capacidad del almacenamiento intermedio tras el moldeado. */
  intermediateCapacity: number;
  /** Porcentaje de unidades defectuosas (0-100). */
  defectRatePct: number;
  /** Tiempo medio entre fallas (s). 0 desactiva las fallas. */
  failureMeanTime: number;
  /** Duración de la reparación tras una falla (s). */
  repairTime: number;
  /** Velocidad de avance del reloj (no altera los resultados). */
  speedMultiplier: number;
  /** Semilla del generador pseudoaleatorio. */
  seed: number;
  /** Días laborables por semana usados en proyecciones. */
  workingDaysPerWeek: number;
  /** Días laborables por mes usados en proyecciones. */
  workingDaysPerMonth: number;

  // --- Materia prima y operarios -------------------------------------------
  /** Capacidad de la tolva de la extrusora (g). */
  hopperCapacityGrams: number;
  /** Masa de cada saco que transporta el operario 1 (g). */
  sackSizeGrams: number;
  /** Nivel de tolva (en %) por debajo del cual se pide reabastecimiento. */
  replenishThresholdPct: number;
  /** Duración del viaje completo de reabastecimiento (s). */
  replenishTripTime: number;
  /** Tiempo de calibración de la sopladora al arrancar o tras una avería (s). */
  calibrationTime: number;
  /** Intervalo entre muestras manuales de calidad (s). 0 desactiva el muestreo. */
  sampleInterval: number;
  /** Duración de cada inspección manual de muestra (s). */
  sampleDuration: number;

  // --- Empaquetado, paletizado y despacho ----------------------------------
  /** Botellas que caben en una caja. */
  bottlesPerBox: number;
  /** Cajas que forman un palé. */
  boxesPerPallet: number;
  /** Tiempo del cabezal de empaquetado por botella (s). */
  packingTimePerBottle: number;
  /** Tiempo de sellado y etiquetado de cada caja (s). */
  sealingTime: number;
  /** Palés que caben en el almacén de producto terminado. */
  storageCapacityPallets: number;
  /** Intervalo entre llegadas de camión (s). */
  truckIntervalSeconds: number;
  /** Tiempo de carga de cada palé en el camión (s). */
  truckLoadTimePerPallet: number;
  /** Palés que admite un camión. */
  truckCapacityPallets: number;
}

/** Unidad de producción individual. */
export interface ProductionUnit {
  id: number;
  /** Código legible: EP-000123 */
  code: string;
  state: UnitState;
  quality: QualityResult;
  /** Instante de creación en el reloj virtual. */
  createdAt: number;
  /** Instante de la última transición de estado. */
  stateSince: number;
  /** Instante de clasificación (aprobado/rechazado). */
  finishedAt: number | null;
  /** Segundos de espera acumulados (no productivos). */
  waitingSeconds: number;
  /**
   * Procesos completados: 0 = recién creada, 1 = extrusión, 2 = moldeado y
   * enfriamiento, 3 = inspección. Una unidad terminada debe tener 3.
   */
  stage: number;
  /** Número aleatorio usado en la decisión de calidad (trazabilidad). */
  defectRoll: number | null;
  /** Índice de minuto en el que se completó la unidad. */
  completedMinute: number | null;
  /** Caja en la que se empaquetó (trazabilidad). */
  boxId: number | null;
  /** Palé en el que viajó (trazabilidad). */
  palletId: number | null;
  /** Camión con el que salió de la planta (trazabilidad). */
  truckId: number | null;
}

/** Contadores acumulados de la línea. */
export interface ProductionCounts {
  /** Unidades creadas por la extrusora. */
  created: number;
  /** Unidades aprobadas por inspección. */
  approved: number;
  /** Unidades rechazadas por inspección. */
  rejected: number;
  /** Unidades almacenadas (aprobadas y guardadas). */
  stored: number;
  /** Unidades perdidas por falla o paro (desperdicio). */
  scrapped: number;
  /** Unidades actualmente en proceso (no terminales). */
  inProcess: number;
}

/** Balance de materia prima (gramos). */
export interface MaterialBalance {
  initialGrams: number;
  /** Materia prima en la tolva de la extrusora. */
  hopperGrams: number;
  /** Materia prima en sacos dentro del almacén. */
  warehouseGrams: number;
  /** Total disponible = tolva + almacén. */
  remainingGrams: number;
  consumedGrams: number;
  /** Masa contenida en envases aprobados. */
  productGrams: number;
  /** Masa contenida en envases rechazados. */
  rejectGrams: number;
  /** Material perdido por fallas o paros. */
  scrapGrams: number;
  /** Rebaba retirada en el acabado. */
  trimGrams: number;
  /** Masa retenida por unidades aún en proceso. */
  inProcessGrams: number;
}

export type SimulationEventType =
  | 'simulacion'
  | 'extrusion'
  | 'moldeado'
  | 'transporte'
  | 'inspeccion'
  | 'aprobado'
  | 'rechazado'
  | 'falla'
  | 'reparacion'
  | 'bloqueo'
  | 'sin-materia'
  | 'maquina-detenida'
  | 'maquina-reactivada'
  | 'fin-jornada'
  | 'desperdicio'
  | 'reabastecimiento'
  | 'calibracion'
  | 'muestreo'
  | 'espera-operario'
  | 'empaque'
  | 'sello'
  | 'palet'
  | 'camion'
  | 'despacho';

export interface SimulationEvent {
  id: number;
  time: number;
  type: SimulationEventType;
  machine: MachineId | null;
  unitId: number | null;
  message: string;
}
