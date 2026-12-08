/**
 * Motor de simulación por eventos discretos de la línea de extrusión-soplado.
 *
 * Principios de diseño:
 * 1. Es la ÚNICA fuente de verdad. La escena 3D y el dashboard solo leen.
 * 2. No conoce React ni Three.js: puede ejecutarse en Node para pruebas.
 * 3. El estado solo cambia al procesar eventos. El reloj virtual puede
 *    avanzar en saltos grandes o pequeños y el resultado es idéntico
 *    (independencia del tamaño de paso y de los FPS).
 * 4. La velocidad de reproducción no interviene en el motor: solo decide
 *    cuánto reloj virtual consume cada fotograma.
 */
import type {
  MachineId,
  MaterialBalance,
  ProductionCounts,
  ProductionUnit,
  SimulationEvent,
  SimulationEventType,
  SimulationParams,
  SimulationStatus,
  UnitState,
} from '../../types/simulation';
import { WORKER_IDS } from '../workers/definitions';
import type { WorkerId, WorkerState } from '../workers/definitions';
import type {
  BottleneckInfo,
  CapacitySnapshot,
  ConservationCheck,
  MachineSnapshot,
  MachineTimeBreakdown,
  ProjectionSnapshot,
  QueueSnapshot,
  RatesSnapshot,
  SeriesPoint,
  SimulationSnapshot,
  TimeStatsSnapshot,
  EfficiencySnapshot,
  LogisticsSnapshot,
  WorkerSnapshot,
  WorkerTimeBreakdown,
} from '../../types/snapshot';
import { EventQueue } from './eventQueue';
import { Rng } from './rng';
import { FifoQueue } from '../queues/fifoQueue';
import { MACHINE_ORDER, MACHINES } from '../machines/definitions';
import {
  blowSeconds,
  coolingSeconds,
  formatDuration,
  lineCapacityPerHour,
  shiftCapacity,
  shiftEndSeconds,
  theoreticalCapacityPerHour,
  throughputPerHour,
  trimPerUnitGrams,
  unitCapacityPerHour,
  inspectionCapacityPerHour,
  utilizationPct,
  qualityPct,
  roundTo,
  clamp,
} from './formulas';
import { normalizeParams } from './validation';

/** Segundos de traslado del envase aprobado hasta la empaquetadora. */
export const STORAGE_TRANSFER_SECONDS = 2;

/** Máximo de eventos conservados en el registro. */
const MAX_EVENT_LOG = 300;

/** Mínimo espaciado entre mensajes repetidos de bloqueo/falta de material. */
const THROTTLE_SECONDS = 20;

type EngineEventKind =
  | 'inicio-extrusion'
  | 'fin-extrusion'
  | 'fin-soplado'
  | 'fin-enfriamiento'
  | 'fin-transporte'
  | 'fin-inspeccion'
  | 'llegada-empaque'
  | 'fin-empaque'
  | 'fin-sellado'
  | 'camion-llega'
  | 'fin-carga-palet'
  | 'camion-sale'
  | 'falla'
  | 'fin-reparacion'
  | 'fin-recoleccion'
  | 'fin-descarga'
  | 'fin-abastecimiento'
  | 'fin-calibracion'
  | 'inicio-muestra'
  | 'fin-muestra';

interface EngineEvent {
  kind: EngineEventKind;
  machine: MachineId | null;
  unitId: number | null;
  worker?: WorkerId;
}

interface WorkerRuntimeInternal {
  id: WorkerId;
  state: WorkerState;
  statusSince: number;
  acc: Record<WorkerState, number>;
  tasksCompleted: number;
  handled: number;
}

const WORKER_STATE_ZERO: Record<WorkerState, number> = {
  disponible: 0,
  caminando: 0,
  transportando: 0,
  abasteciendo: 0,
  calibrando: 0,
  inspeccionando: 0,
  esperando: 0,
};

interface MachineRuntime {
  id: MachineId;
  status: 'detenida' | 'esperando' | 'funcionando' | 'bloqueada' | 'averiada';
  statusSince: number;
  currentUnitId: number | null;
  cyclesCompleted: number;
  failures: number;
  acc: MachineTimeBreakdown;
}

interface MinuteSeries {
  completed: number[];
  approved: number[];
  rejected: number[];
  consumed: number[];
  queueMax: number[];
}

const EPSILON = 1e-6;

export class SimulationEngine {
  private params: SimulationParams;
  private readonly eventQueue = new EventQueue<EngineEvent>();
  private clockSeconds = 0;
  private status: SimulationStatus = 'lista';

  private units = new Map<number, ProductionUnit>();
  private activeIds = new Set<number>();
  private recentIds: number[] = [];
  private nextUnitId = 1;

  private machines: Record<MachineId, MachineRuntime>;
  private currentCycleUnitId: number | null = null;
  private inspectingUnitId: number | null = null;
  private inspectionQueue: FifoQueue<number>;
  private inTransport = new Set<number>();

  private counts: ProductionCounts = {
    created: 0,
    approved: 0,
    rejected: 0,
    stored: 0,
    scrapped: 0,
    inProcess: 0,
  };

  private material = {
    consumed: 0,
    product: 0,
    reject: 0,
    scrap: 0,
    trim: 0,
  };

  /** Materia prima en la tolva y en el almacén de sacos (g). */
  private hopperGrams = 0;
  private warehouseGrams = 0;

  private workers: Record<WorkerId, WorkerRuntimeInternal>;
  /** La sopladora necesita calibración antes del primer ciclo y tras una avería. */
  private calibrationDone = false;

  // --- Cadena de empaquetado y despacho ------------------------------------
  private packagingQueue: number[] = [];
  private packingBusy = false;
  private openBox: { id: number; bottles: number[] } | null = null;
  private pendingBoxes = 0;
  private pendingBottleIds: number[] = [];
  private palletRecords: Array<{ id: number; bottleIds: number[] }> = [];
  private pendingPallet: { id: number; bottleIds: number[] } | null = null;
  private palletWaiting = false;
  private truck: { id: number; loaded: number } | null = null;
  private boxSeq = 0;
  private palletSeq = 0;
  private truckSeq = 0;
  private boxesProduced = 0;
  private palletsProduced = 0;
  private dispatchedBottles = 0;
  private dispatchedPallets = 0;
  private trucksSent = 0;
  private packagingBlocked = false;
  private sealing = false;

  private defectRng: Rng;
  private failureRng: Rng;

  private series: MinuteSeries = {
    completed: [],
    approved: [],
    rejected: [],
    consumed: [],
    queueMax: [],
  };

  private events: SimulationEvent[] = [];
  private eventCounter = 0;
  private throttle = new Map<string, number>();

  private unitTimes = {
    manufacturingSum: 0,
    waitingSum: 0,
    finished: 0,
  };

  constructor(params: SimulationParams) {
    this.params = normalizeParams(params);
    this.inspectionQueue = new FifoQueue<number>(this.params.intermediateCapacity);
    this.defectRng = Rng.derive(this.params.seed, 1);
    this.failureRng = Rng.derive(this.params.seed, 2);
    this.machines = this.buildMachines();
    this.workers = this.buildWorkers();
    this.loadRawMaterial();
    this.logEvent(0, 'simulacion', null, null, 'Simulador preparado. Pulse Iniciar para comenzar.');
  }

  // ---------------------------------------------------------------------------
  // API pública
  // ---------------------------------------------------------------------------

  getParams(): Readonly<SimulationParams> {
    return this.params;
  }

  getClock(): number {
    return this.clockSeconds;
  }

  getStatus(): SimulationStatus {
    return this.status;
  }

  getShiftEnd(): number {
    return shiftEndSeconds(this.params.shiftHours);
  }

  /** Reinicia el motor, opcionalmente con nuevos parámetros. */
  reset(params?: SimulationParams): void {
    if (params) this.params = normalizeParams(params);
    this.eventQueue.clear();
    this.clockSeconds = 0;
    this.status = 'lista';
    this.units.clear();
    this.activeIds.clear();
    this.recentIds = [];
    this.nextUnitId = 1;
    this.inspectionQueue = new FifoQueue<number>(this.params.intermediateCapacity);
    this.inTransport.clear();
    this.currentCycleUnitId = null;
    this.inspectingUnitId = null;
    this.machines = this.buildMachines();
    this.workers = this.buildWorkers();
    this.loadRawMaterial();
    this.calibrationDone = this.params.calibrationTime <= 0;
    this.packagingQueue = [];
    this.packingBusy = false;
    this.openBox = null;
    this.pendingBoxes = 0;
    this.pendingBottleIds = [];
    this.palletRecords = [];
    this.pendingPallet = null;
    this.palletWaiting = false;
    this.truck = null;
    this.boxSeq = 0;
    this.palletSeq = 0;
    this.truckSeq = 0;
    this.boxesProduced = 0;
    this.palletsProduced = 0;
    this.dispatchedBottles = 0;
    this.dispatchedPallets = 0;
    this.trucksSent = 0;
    this.packagingBlocked = false;
    this.counts = { created: 0, approved: 0, rejected: 0, stored: 0, scrapped: 0, inProcess: 0 };
    this.material = { consumed: 0, product: 0, reject: 0, scrap: 0, trim: 0 };
    this.defectRng = Rng.derive(this.params.seed, 1);
    this.failureRng = Rng.derive(this.params.seed, 2);
    this.series = { completed: [], approved: [], rejected: [], consumed: [], queueMax: [] };
    this.events = [];
    this.eventCounter = 0;
    this.throttle.clear();
    this.unitTimes = { manufacturingSum: 0, waitingSum: 0, finished: 0 };
  }

  /** Inicia una nueva ejecución desde cero. */
  start(): void {
    this.reset();
    this.status = 'ejecutando';
    for (const id of MACHINE_ORDER) {
      const machine = this.machines[id];
      machine.status = 'esperando';
      machine.statusSince = 0;
    }
    this.logEvent(0, 'simulacion', null, null, 'Jornada iniciada.');
    this.scheduleInitialFailures();
    if (this.params.calibrationTime > 0) this.startCalibration(0);
    this.scheduleNextSample(0);
    this.schedule(this.params.truckIntervalSeconds, 'camion-llega', null, null);
    this.tryStartCycle(0);
  }

  pause(): void {
    if (this.status !== 'ejecutando') return;
    this.status = 'pausada';
    this.logEvent(this.clockSeconds, 'simulacion', null, null, 'Simulación pausada.');
  }

  resume(): void {
    if (this.status !== 'pausada') return;
    this.status = 'ejecutando';
    this.logEvent(this.clockSeconds, 'simulacion', null, null, 'Simulación reanudada.');
  }

  /**
   * Avanza el reloj virtual hasta `targetSeconds`, procesando todos los
   * eventos intermedios. Es idempotente respecto al tamaño del salto.
   */
  advanceTo(targetSeconds: number): number {
    if (this.status !== 'ejecutando') return this.clockSeconds;

    const limit = this.getShiftEnd();
    const goal = Math.min(Math.max(targetSeconds, this.clockSeconds), limit);

    for (;;) {
      const next = this.eventQueue.peek();
      if (!next || next.time > goal) break;
      this.eventQueue.pop();
      this.clockSeconds = Math.max(this.clockSeconds, next.time);
      this.handle(next.data);
      if (this.status !== 'ejecutando') break;
    }

    if (this.status === 'ejecutando' && this.clockSeconds < goal) {
      this.clockSeconds = goal;
    }

    if (this.status === 'ejecutando' && this.clockSeconds >= limit - EPSILON) {
      this.finishShift();
    }

    return this.clockSeconds;
  }

  /** Avanza `deltaSeconds` de reloj virtual. */
  advanceBy(deltaSeconds: number): number {
    if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) return this.clockSeconds;
    return this.advanceTo(this.clockSeconds + deltaSeconds);
  }

  /** Procesa exactamente un evento. Devuelve false si no quedan eventos. */
  stepEvent(): boolean {
    if (this.status !== 'ejecutando') return false;
    const next = this.eventQueue.pop();
    if (!next) return false;

    const limit = this.getShiftEnd();
    if (next.time >= limit) {
      this.clockSeconds = limit;
      this.finishShift();
      return false;
    }

    this.clockSeconds = Math.max(this.clockSeconds, next.time);
    this.handle(next.data);
    return true;
  }

  /** Ejecuta la jornada completa de forma inmediata. */
  runFullShift(): number {
    if (this.status === 'lista') this.start();
    if (this.status === 'pausada') this.resume();
    if (this.status === 'finalizada') return this.getShiftEnd();
    this.advanceTo(this.getShiftEnd());
    return this.clockSeconds;
  }

  /** Detiene manualmente una máquina y descarta la unidad en curso. */
  stopMachine(id: MachineId): void {
    const machine = this.machines[id];
    if (!machine || machine.status === 'detenida') return;
    const t = this.clockSeconds;
    this.setMachineStatus(id, 'detenida', t);

    if (id === 'inspeccion') {
      this.abortInspectingUnit(t);
    } else if (this.currentCycleUnitId !== null) {
      const unit = this.units.get(this.currentCycleUnitId);
      if (unit) this.abortUnit(unit, t, 'paro manual');
      this.currentCycleUnitId = null;
      const other: MachineId = id === 'extrusora' ? 'sopladora' : 'extrusora';
      if (this.machines[other].status !== 'detenida') {
        this.setMachineStatus(other, 'esperando', t);
        this.machines[other].currentUnitId = null;
      }
    }

    this.logEvent(t, 'maquina-detenida', id, null, `${MACHINES[id].nombre} detenida por el operador.`);
  }

  /** Reactiva una máquina detenida. */
  resumeMachine(id: MachineId): void {
    const machine = this.machines[id];
    if (!machine || machine.status !== 'detenida') return;
    const t = this.clockSeconds;
    this.setMachineStatus(id, 'esperando', t);
    this.logEvent(t, 'maquina-reactivada', id, null, `${MACHINES[id].nombre} reactivada.`);
    if (id === 'inspeccion') this.tryStartInspection(t);
    else this.tryStartCycle(t);
  }

  getUnit(id: number): ProductionUnit | undefined {
    return this.units.get(id);
  }

  /**
   * Accesores ligeros para la animación por fotograma.
   * Evitan construir un snapshot completo 60 veces por segundo.
   */
  getMachineStatus(id: MachineId): MachineRuntime['status'] {
    return this.machines[id].status;
  }

  getRenderUnits(): ProductionUnit[] {
    const units: ProductionUnit[] = [];
    for (const id of this.activeIds) {
      const unit = this.units.get(id);
      if (unit) units.push(unit);
    }
    return units.sort((a, b) => a.id - b.id);
  }

  getCurrentUnitFor(id: MachineId): number | null {
    return this.machines[id].currentUnitId;
  }

  /** Contadores ligeros para las animaciones (sin construir un snapshot). */
  getApprovedCount(): number {
    return this.counts.approved;
  }

  /** Identificador de la última unidad creada (0 si aún no hay ninguna). */
  getLastUnitId(): number {
    return this.nextUnitId - 1;
  }

  /** Estado actual de un operario y desde cuándo, para animar por fotograma. */
  getWorkerState(id: WorkerId): { state: WorkerState; since: number } {
    const worker = this.workers[id];
    return { state: worker.state, since: worker.statusSince };
  }

  /** Estado visual de la empaquetadora (cabezal, barra y caja abierta). */
  getPackagingVisual(): {
    packing: boolean;
    sealing: boolean;
    boxesInPallet: number;
    openBoxBottles: number;
    bottlesPerBox: number;
    boxesProduced: number;
  } {
    return {
      packing: this.packingBusy,
      sealing: this.sealing,
      boxesInPallet: this.pendingBoxes,
      openBoxBottles: this.openBox?.bottles.length ?? 0,
      bottlesPerBox: this.params.bottlesPerBox,
      boxesProduced: this.boxesProduced,
    };
  }

  /** Contadores ligeros para animar montacargas y camión. */
  getLogisticsVisual(): {
    palletsProduced: number;
    palletsInStorage: number;
    truckAtDock: boolean;
    truckLoaded: number;
  } {
    return {
      palletsProduced: this.palletsProduced,
      palletsInStorage: this.palletRecords.length,
      truckAtDock: this.truck !== null,
      truckLoaded: this.truck?.loaded ?? 0,
    };
  }

  getRejectedCount(): number {
    return this.counts.rejected;
  }

  /** Todas las unidades creadas (uso interno de pruebas y depuración). */
  getAllUnits(): ProductionUnit[] {
    return [...this.units.values()];
  }

  getEvents(): readonly SimulationEvent[] {
    return this.events;
  }

  /** Instantánea completa para la interfaz. */
  getSnapshot(): SimulationSnapshot {
    const clock = this.clockSeconds;
    const simSeconds = clock;
    const shiftEnd = this.getShiftEnd();

    const machines = MACHINE_ORDER.map((id) => this.machineSnapshot(id, clock));
    const workers = WORKER_IDS.map((id) => this.workerSnapshot(id, clock));
    const activeUnits = [...this.activeIds]
      .map((id) => this.units.get(id))
      .filter((unit): unit is ProductionUnit => unit !== undefined)
      .sort((a, b) => a.id - b.id);

    const recentUnits = this.recentIds
      .map((id) => this.units.get(id))
      .filter((unit): unit is ProductionUnit => unit !== undefined);

    const finished = this.counts.approved + this.counts.rejected;
    const material = this.materialSnapshot();
    const capacity = this.capacitySnapshot();
    const ratePerHour = throughputPerHour(finished, simSeconds);

    const counts: ProductionCounts = {
      ...this.counts,
      inProcess: activeUnits.filter(
        (unit) =>
          unit.state !== 'aprobado' &&
          unit.state !== 'rechazado' &&
          unit.state !== 'almacenado' &&
          unit.state !== 'desperdicio',
      ).length,
    };

    const rates: RatesSnapshot = {
      perMinute: simSeconds > 0 ? finished / (simSeconds / 60) : 0,
      perHour: ratePerHour,
      approvedPerHour: simSeconds > 0 ? this.counts.approved / (simSeconds / 3600) : 0,
      linePerHour: capacity.linePerHour,
    };

    const times: TimeStatsSnapshot = {
      simulatedSeconds: simSeconds,
      remainingShiftSeconds: Math.max(0, shiftEnd - clock),
      avgManufacturingSeconds:
        this.unitTimes.finished > 0 ? this.unitTimes.manufacturingSum / this.unitTimes.finished : 0,
      avgWaitingSeconds:
        this.unitTimes.finished > 0 ? this.unitTimes.waitingSum / this.unitTimes.finished : 0,
      avgUnitCycleSeconds: finished > 0 ? simSeconds / finished : 0,
    };

    const projections: ProjectionSnapshot = {
      dailyUnits: rates.perHour * this.params.shiftHours,
      weeklyUnits: rates.perHour * this.params.shiftHours * this.params.workingDaysPerWeek,
      monthlyUnits: rates.perHour * this.params.shiftHours * this.params.workingDaysPerMonth,
    };

    const queues: QueueSnapshot = {
      intermediateLength: this.inspectionQueue.length,
      intermediateCapacity: this.params.intermediateCapacity,
      inTransport: this.inTransport.size,
      occupancy: this.inspectionQueue.length + this.inTransport.size,
    };

    const logistics: LogisticsSnapshot = {
      packedBottles: this.counts.stored,
      boxesProduced: this.boxesProduced,
      openBoxBottles: this.openBox?.bottles.length ?? 0,
      bottlesPerBox: this.params.bottlesPerBox,
      palletsProduced: this.palletsProduced,
      palletsInStorage: this.palletRecords.length,
      storageCapacity: this.params.storageCapacityPallets,
      dispatchedBottles: this.dispatchedBottles,
      dispatchedPallets: this.dispatchedPallets,
      trucksSent: this.trucksSent,
      pendingPacking: this.packagingQueue.length,
      packagingBlocked: this.packagingBlocked,
      truckAtDock: this.truck !== null,
      truckLoadedPallets: this.truck?.loaded ?? 0,
      truckCapacity: this.params.truckCapacityPallets,
    };
    let humanBottleneck: WorkerSnapshot | null = null;
    for (const worker of workers) {
      if (!humanBottleneck || worker.utilizationPct > humanBottleneck.utilizationPct) {
        humanBottleneck = worker;
      }
    }
    const efficiency: EfficiencySnapshot = {
      lineEfficiencyPct:
        capacity.linePerHour > 0
          ? Math.min(100, (rates.perHour / capacity.linePerHour) * 100)
          : 0,
      bottlesPerShift: rates.perHour * this.params.shiftHours,
      humanBottleneckId: humanBottleneck ? humanBottleneck.id : null,
      humanBottleneckUtilization: humanBottleneck ? humanBottleneck.utilizationPct : 0,
    };

    const conservation = this.checkConservation(material);

    return {
      clock,
      shiftEnd,
      status: this.status,
      params: this.params,
      machines,
      workers,
      activeUnits,
      recentUnits,
      counts,
      material,
      rates,
      times,
      capacity,
      projections,
      queues,
      logistics,
      efficiency,
      series: this.buildSeries(),
      events: this.events.slice(-80).reverse(),
      bottleneck: this.computeBottleneck(machines, capacity),
      conservation,
      qualityPct: qualityPct(this.counts.approved, this.counts.rejected),
    };
  }

  /**
   * Comprueba la conservación de materia prima:
   * inicial = restante + producto + rechazo + desperdicio + rebaba + en proceso
   */
  checkConservation(material?: MaterialBalance): ConservationCheck {
    const balance = material ?? this.materialSnapshot();
    const total =
      balance.remainingGrams +
      balance.productGrams +
      balance.rejectGrams +
      balance.scrapGrams +
      balance.trimGrams +
      balance.inProcessGrams;
    const delta = balance.initialGrams - total;
    return { balanced: Math.abs(delta) < 0.01, deltaGrams: roundTo(delta, 6) };
  }

  // ---------------------------------------------------------------------------
  // Manejadores de eventos
  // ---------------------------------------------------------------------------

  private handle(event: EngineEvent): void {
    switch (event.kind) {
      case 'inicio-extrusion':
        this.handleStartExtrusion(event);
        break;
      case 'fin-extrusion':
        this.handleEndExtrusion(event);
        break;
      case 'fin-soplado':
        this.handleEndBlow(event);
        break;
      case 'fin-enfriamiento':
        this.handleEndCooling(event);
        break;
      case 'fin-transporte':
        this.handleEndTransport(event);
        break;
      case 'fin-inspeccion':
        this.handleEndInspection(event);
        break;
      case 'llegada-empaque':
        this.handlePackagingArrival(event);
        break;
      case 'fin-empaque':
        this.handlePackEnd(event);
        break;
      case 'fin-sellado':
        this.handleSeal();
        break;
      case 'camion-llega':
        this.handleTruckArrive();
        break;
      case 'fin-carga-palet':
        this.handlePalletLoad();
        break;
      case 'camion-sale':
        this.handleTruckDepart();
        break;
      case 'falla':
        this.handleFailure(event.machine as MachineId);
        break;
      case 'fin-reparacion':
        this.handleRepair(event.machine as MachineId);
        break;
      case 'fin-recoleccion':
        this.handlePickup();
        break;
      case 'fin-descarga':
        this.handleReturn();
        break;
      case 'fin-abastecimiento':
        this.handlePour();
        break;
      case 'fin-calibracion':
        this.handleCalibrationEnd();
        break;
      case 'inicio-muestra':
        this.handleSampleStart();
        break;
      case 'fin-muestra':
        this.handleSampleEnd();
        break;
      default:
        break;
    }
  }

  private handleStartExtrusion(event: EngineEvent): void {
    const unit = event.unitId !== null ? this.units.get(event.unitId) : undefined;
    if (!unit || unit.state !== 'pendiente') return;

    const t = this.clockSeconds;
    const extruder = this.machines.extrusora;

    if (extruder.status === 'averiada' || extruder.status === 'detenida') {
      this.abortUnit(unit, t, 'máquina no disponible');
      this.currentCycleUnitId = null;
      return;
    }

    unit.state = 'extrusion';
    unit.stateSince = t;
    extruder.currentUnitId = unit.id;
    this.setMachineStatus('extrusora', 'funcionando', t);
    this.setMachineStatus('sopladora', 'esperando', t);
    this.schedule(t + this.params.extrusionTime, 'fin-extrusion', 'extrusora', unit.id);
    this.logEvent(t, 'extrusion', 'extrusora', unit.id, `${unit.code}: parisón en extrusión.`);
  }

  private handleEndExtrusion(event: EngineEvent): void {
    const unit = event.unitId !== null ? this.units.get(event.unitId) : undefined;
    if (!unit || unit.state !== 'extrusion' || this.currentCycleUnitId !== unit.id) return;

    const t = this.clockSeconds;
    unit.state = 'moldeado';
    unit.stateSince = t;
    unit.stage = 1;

    const extruder = this.machines.extrusora;
    extruder.currentUnitId = null;
    this.setMachineStatus('extrusora', 'esperando', t);

    const blower = this.machines.sopladora;
    blower.currentUnitId = unit.id;
    this.setMachineStatus('sopladora', 'funcionando', t);

    this.schedule(t + blowSeconds(this.params), 'fin-soplado', 'sopladora', unit.id);
    this.logEvent(t, 'moldeado', 'sopladora', unit.id, `${unit.code}: molde cerrado, soplado en curso.`);
  }

  private handleEndBlow(event: EngineEvent): void {
    const unit = event.unitId !== null ? this.units.get(event.unitId) : undefined;
    if (!unit || unit.state !== 'moldeado') return;

    const t = this.clockSeconds;
    unit.state = 'enfriamiento';
    unit.stateSince = t;
    this.schedule(t + coolingSeconds(this.params), 'fin-enfriamiento', 'sopladora', unit.id);
  }

  private handleEndCooling(event: EngineEvent): void {
    const unit = event.unitId !== null ? this.units.get(event.unitId) : undefined;
    if (!unit || unit.state !== 'enfriamiento') return;

    const t = this.clockSeconds;
    unit.state = 'transporte';
    unit.stateSince = t;
    unit.stage = 2;

    // La rebaba se retira al abrir el molde: sale del balance de la unidad.
    this.material.trim += trimPerUnitGrams(this.params);

    const blower = this.machines.sopladora;
    blower.currentUnitId = null;
    blower.cyclesCompleted += 1;
    this.setMachineStatus('sopladora', 'esperando', t);
    if (this.machines.extrusora.status === 'funcionando') {
      this.setMachineStatus('extrusora', 'esperando', t);
    }

    this.currentCycleUnitId = null;
    this.inTransport.add(unit.id);
    this.recordQueueOccupancy(t);

    this.schedule(t + this.params.transportTime, 'fin-transporte', 'sopladora', unit.id);
    this.logEvent(t, 'transporte', 'sopladora', unit.id, `${unit.code}: envase sobre la cinta.`);

    this.tryStartCycle(t);
  }

  private handleEndTransport(event: EngineEvent): void {
    const unit = event.unitId !== null ? this.units.get(event.unitId) : undefined;
    if (!unit || unit.state !== 'transporte') return;

    const t = this.clockSeconds;
    this.inTransport.delete(unit.id);

    if (!this.inspectionQueue.push(unit.id)) {
      // Defensivo: el bloqueo aguas arriba debería impedirlo.
      this.inTransport.add(unit.id);
      this.logEvent(t, 'bloqueo', 'inspeccion', unit.id, 'Almacenamiento intermedio lleno.');
      this.schedule(t + 0.5, 'fin-transporte', 'inspeccion', unit.id);
      return;
    }

    this.recordQueueOccupancy(t);
    this.tryStartInspection(t);
  }

  private handleEndInspection(event: EngineEvent): void {
    const unit = event.unitId !== null ? this.units.get(event.unitId) : undefined;
    if (!unit || unit.state !== 'inspeccion') return;

    const t = this.clockSeconds;
    const roll = this.defectRng.next();
    const threshold = this.params.defectRatePct / 100;
    const isDefect = roll < threshold;

    unit.defectRoll = roll;
    unit.finishedAt = t;
    unit.stateSince = t;
    unit.completedMinute = Math.floor(t / 60);
    unit.stage = 3;

    if (isDefect) {
      unit.state = 'rechazado';
      unit.quality = 'rechazado';
      this.counts.rejected += 1;
      this.material.reject += this.params.bottleWeightGrams;
      this.logEvent(t, 'rechazado', 'inspeccion', unit.id, `${unit.code}: rechazado por control de calidad.`);
      this.finishUnit(unit, t);
      this.activeIds.delete(unit.id);
    } else {
      unit.state = 'aprobado';
      unit.quality = 'aprobado';
      this.counts.approved += 1;
      this.material.product += this.params.bottleWeightGrams;
      this.schedule(t + STORAGE_TRANSFER_SECONDS, 'llegada-empaque', null, unit.id);
      this.logEvent(t, 'aprobado', 'inspeccion', unit.id, `${unit.code}: aprobado, va a empaquetado.`);
      this.finishUnit(unit, t);
    }

    this.recordCompletion(t, !isDefect);

    this.inspectingUnitId = null;
    this.machines.inspeccion.currentUnitId = null;
    this.setMachineStatus('inspeccion', 'esperando', t);

    this.tryStartInspection(t);
    this.tryStartCycle(t);
  }

  // ---------------------------------------------------------------------------
  // Empaquetado, paletizado y despacho
  // ---------------------------------------------------------------------------

  private handlePackagingArrival(event: EngineEvent): void {
    const unit = event.unitId !== null ? this.units.get(event.unitId) : undefined;
    if (!unit || unit.state !== 'aprobado') return;
    this.packagingQueue.push(unit.id);
    this.tryStartPacking(this.clockSeconds);
  }

  private tryStartPacking(t: number): void {
    // La misma estación no puede llenar otra botella mientras sella la caja.
    if (this.packingBusy || this.sealing) return;
    if (this.palletWaiting) {
      this.packagingBlocked = true;
      return;
    }
    if (this.packagingQueue.length === 0) {
      this.packagingBlocked = false;
      return;
    }
    this.packagingBlocked = false;

    let unit: ProductionUnit | undefined;
    while (this.packagingQueue.length > 0 && !unit) {
      const unitId = this.packagingQueue.shift();
      if (unitId === undefined) break;
      const candidate = this.units.get(unitId);
      if (candidate && candidate.state === 'aprobado') unit = candidate;
    }
    if (!unit) return;

    if (!this.openBox) {
      this.boxSeq += 1;
      this.openBox = { id: this.boxSeq, bottles: [] };
      this.logEvent(t, 'empaque', null, null, 'Caja ' + this.boxSeq + ' abierta: comienza el empaquetado.');
    }

    this.packingBusy = true;
    this.openBox.bottles.push(unit.id);
    unit.boxId = this.openBox.id;
    this.schedule(t + this.params.packingTimePerBottle, 'fin-empaque', null, unit.id);
  }

  private handlePackEnd(event: EngineEvent): void {
    const t = this.clockSeconds;
    this.packingBusy = false;
    if (event.unitId !== null) {
      const unit = this.units.get(event.unitId);
      if (unit) unit.stateSince = t;
    }

    if (this.openBox && this.openBox.bottles.length >= this.params.bottlesPerBox) {
      this.sealing = true;
      this.schedule(t + this.params.sealingTime, 'fin-sellado', null, null);
      this.logEvent(t, 'sello', null, null, 'Caja completa: sellado y etiquetado.');
      return;
    }
    this.tryStartPacking(t);
  }

  private handleSeal(): void {
    this.sealing = false;
    const t = this.clockSeconds;
    const box = this.openBox;
    if (!box) return;
    this.openBox = null;

    const count = box.bottles.length;
    this.counts.stored += count;
    this.boxesProduced += 1;
    for (const id of box.bottles) {
      const unit = this.units.get(id);
      if (!unit) continue;
      unit.state = 'empaquetado';
      unit.stateSince = t;
      this.activeIds.delete(id);
      this.pendingBottleIds.push(id);
    }
    this.pendingBoxes += 1;
    this.logEvent(t, 'empaque', null, null, 'Caja sellada con ' + count + ' botellas.');

    if (this.pendingBoxes >= this.params.boxesPerPallet) {
      this.palletSeq += 1;
      const palletId = this.palletSeq;
      for (const id of this.pendingBottleIds) {
        const unit = this.units.get(id);
        if (unit) unit.palletId = palletId;
      }
      this.pendingPallet = { id: palletId, bottleIds: this.pendingBottleIds };
      this.pendingBottleIds = [];
      this.pendingBoxes = 0;
      this.palletsProduced += 1;
      this.logEvent(t, 'palet', null, null, 'Palé ' + palletId + ' completo.');
      this.tryStorePallet(t);
    }

    this.tryStartPacking(t);
  }

  private tryStorePallet(t: number): void {
    if (!this.pendingPallet) {
      this.palletWaiting = false;
      return;
    }
    if (this.palletRecords.length >= this.params.storageCapacityPallets) {
      this.palletWaiting = true;
      this.packagingBlocked = true;
      this.logThrottled(t, 'bloqueo', 'Almacén de producto terminado lleno: la línea se bloquea.');
      return;
    }
    const pallet = this.pendingPallet;
    this.palletRecords.push(pallet);
    this.pendingPallet = null;
    this.palletWaiting = false;
    this.packagingBlocked = false;
    for (const id of pallet.bottleIds) {
      const unit = this.units.get(id);
      if (unit) {
        unit.state = 'almacenado';
        unit.stateSince = t;
      }
    }
    this.logEvent(
      t,
      'palet',
      null,
      null,
      'Palé ' + pallet.id + ' almacenado (' + this.palletRecords.length + '/' + this.params.storageCapacityPallets + ').',
    );
  }

  private handleTruckArrive(): void {
    const t = this.clockSeconds;
    if (this.truck === null) {
      this.truckSeq += 1;
      this.truck = { id: this.truckSeq, loaded: 0 };
      this.logEvent(t, 'camion', null, null, 'Camión ' + this.truck.id + ' en el muelle de carga.');
    }
    this.schedule(t + this.params.truckIntervalSeconds, 'camion-llega', null, null);
    this.tryLoadPallet(t);
  }

  private tryLoadPallet(t: number): void {
    if (!this.truck) return;
    if (this.truck.loaded >= this.params.truckCapacityPallets || this.palletRecords.length === 0) {
      this.schedule(t + 1, 'camion-sale', null, null);
      return;
    }
    this.schedule(t + this.params.truckLoadTimePerPallet, 'fin-carga-palet', null, null);
  }

  private handlePalletLoad(): void {
    const t = this.clockSeconds;
    const truck = this.truck;
    if (!truck) return;
    const pallet = this.palletRecords.shift();
    if (!pallet) {
      this.schedule(t + 1, 'camion-sale', null, null);
      return;
    }
    truck.loaded += 1;
    this.dispatchedPallets += 1;
    this.dispatchedBottles += pallet.bottleIds.length;
    for (const id of pallet.bottleIds) {
      const unit = this.units.get(id);
      if (unit) {
        unit.state = 'despachado';
        unit.truckId = truck.id;
        unit.stateSince = t;
      }
    }
    this.logEvent(t, 'despacho', null, null, 'Palé ' + pallet.id + ' cargado en el camión ' + truck.id + '.');
    this.tryLoadPallet(t);
  }

  private handleTruckDepart(): void {
    const t = this.clockSeconds;
    const truck = this.truck;
    if (!truck) return;
    this.trucksSent += 1;
    this.truck = null;
    this.logEvent(
      t,
      'camion',
      null,
      null,
      truck.loaded > 0
        ? 'Camión ' + truck.id + ' sale con ' + truck.loaded + ' palés.'
        : 'Camión ' + truck.id + ' sale vacío.',
    );
    this.tryStorePallet(t);
    this.tryStartPacking(t);
  }

  private handleFailure(machine: MachineId): void {
    const t = this.clockSeconds;
    const runtime = this.machines[machine];
    if (!runtime) return;
    // Una máquina detenida por el operador no falla: se reprograma.
    if (runtime.status === 'detenida' || runtime.status === 'averiada') {
      this.scheduleNextFailure(machine, t);
      return;
    }

    runtime.failures += 1;
    this.setMachineStatus(machine, 'averiada', t);
    this.logEvent(
      t,
      'falla',
      machine,
      null,
      `Falla en ${MACHINES[machine].nombre}. Reparación: ${formatDuration(this.params.repairTime)}.`,
    );

    if (machine === 'inspeccion') {
      this.abortInspectingUnit(t);
    } else if (this.currentCycleUnitId !== null) {
      const unit = this.units.get(this.currentCycleUnitId);
      if (unit) this.abortUnit(unit, t, 'falla de máquina');
      this.currentCycleUnitId = null;
      const other: MachineId = machine === 'extrusora' ? 'sopladora' : 'extrusora';
      if (this.machines[other].status !== 'detenida' && this.machines[other].status !== 'averiada') {
        this.setMachineStatus(other, 'esperando', t);
        this.machines[other].currentUnitId = null;
      }
    }

    this.schedule(t + this.params.repairTime, 'fin-reparacion', machine, null);
  }

  private handleRepair(machine: MachineId): void {
    const runtime = this.machines[machine];
    if (!runtime || runtime.status !== 'averiada') return;

    const t = this.clockSeconds;
    this.setMachineStatus(machine, 'esperando', t);
    this.logEvent(t, 'reparacion', machine, null, `${MACHINES[machine].nombre} reparada.`);
    this.scheduleNextFailure(machine, t);

    if (machine === 'inspeccion') {
      this.tryStartInspection(t);
    } else if (this.params.calibrationTime > 0) {
      // Tras una avería el molde debe recalibrarse antes de volver a producir.
      const worker = this.workers.operario2;
      if (worker.state === 'disponible') this.startCalibration(t);
      else this.tryStartCycle(t);
    } else {
      this.tryStartCycle(t);
    }
  }

  // ---------------------------------------------------------------------------
  // Lógica de proceso
  // ---------------------------------------------------------------------------

  /** Intenta arrancar un ciclo completo de extrusión + moldeado. */
  private tryStartCycle(t: number): void {
    if (this.currentCycleUnitId !== null) return;

    const extruder = this.machines.extrusora;
    const blower = this.machines.sopladora;
    if (extruder.status === 'detenida' || blower.status === 'detenida') return;
    if (extruder.status === 'averiada' || blower.status === 'averiada') return;

    // Sin calibración no se puede producir: la máquina espera al operario 2.
    if (!this.calibrationDone) {
      this.setMachineStatus('extrusora', 'esperando', t);
      this.setMachineStatus('sopladora', 'esperando', t);
      return;
    }

    if (this.hopperGrams + EPSILON < this.params.gramsPerUnit) {
      this.setMachineStatus('extrusora', 'bloqueada', t);
      this.logThrottled(t, 'sin-materia', 'Tolva vacía: la línea espera que el operario 1 reponga.');
      this.requestReplenishment(t);
      return;
    }

    if (this.occupancy() >= this.params.intermediateCapacity) {
      this.setMachineStatus('extrusora', 'bloqueada', t);
      this.setMachineStatus('sopladora', 'bloqueada', t);
      this.logThrottled(t, 'bloqueo', 'Almacenamiento intermedio lleno: línea bloqueada.');
      return;
    }

    const unit = this.createUnit(t);
    this.material.consumed += this.params.gramsPerUnit;
    this.hopperGrams = Math.max(0, this.hopperGrams - this.params.gramsPerUnit);
    this.currentCycleUnitId = unit.id;
    this.recordConsumption(t, this.params.gramsPerUnit);
    this.schedule(t, 'inicio-extrusion', 'extrusora', unit.id);
  }

  private tryStartInspection(t: number): void {
    const station = this.machines.inspeccion;
    if (station.status === 'averiada' || station.status === 'detenida') return;
    if (this.inspectingUnitId !== null) return;

    const nextId = this.inspectionQueue.shift();
    if (nextId === undefined) {
      if (station.status !== 'funcionando') this.setMachineStatus('inspeccion', 'esperando', t);
      return;
    }

    const unit = this.units.get(nextId);
    if (!unit || unit.state !== 'transporte') {
      // Entrada obsoleta: se descarta y se reintenta.
      this.tryStartInspection(t);
      return;
    }

    unit.state = 'inspeccion';
    unit.stateSince = t;
    this.inspectingUnitId = unit.id;
    station.currentUnitId = unit.id;
    this.setMachineStatus('inspeccion', 'funcionando', t);
    this.recordQueueOccupancy(t);

    this.schedule(t + this.params.inspectionTime, 'fin-inspeccion', 'inspeccion', unit.id);
    this.logEvent(t, 'inspeccion', 'inspeccion', unit.id, `${unit.code}: en control de calidad.`);

    // Se libera un hueco del almacenamiento intermedio.
    this.tryStartCycle(t);
  }

  private createUnit(t: number): ProductionUnit {
    const id = this.nextUnitId;
    this.nextUnitId += 1;
    const unit: ProductionUnit = {
      id,
      code: `EP-${String(id).padStart(6, '0')}`,
      state: 'pendiente',
      quality: 'pendiente',
      createdAt: t,
      stateSince: t,
      finishedAt: null,
      waitingSeconds: 0,
      stage: 0,
      defectRoll: null,
      completedMinute: null,
      boxId: null,
      palletId: null,
      truckId: null,
    };
    this.units.set(id, unit);
    this.activeIds.add(id);
    this.counts.created += 1;
    return unit;
  }

  /** Descarta una unidad en proceso y contabiliza su material como desperdicio. */
  private abortUnit(unit: ProductionUnit, t: number, reason: string): void {
    if (unit.state === 'rechazado' || unit.state === 'almacenado' || unit.state === 'desperdicio') {
      return;
    }
    const held = this.materialHeldBy(unit.state);
    unit.state = 'desperdicio';
    unit.quality = 'desperdicio';
    unit.stateSince = t;
    this.material.scrap += held;
    this.counts.scrapped += 1;
    this.activeIds.delete(unit.id);
    this.inTransport.delete(unit.id);
    this.logEvent(t, 'desperdicio', null, unit.id, `${unit.code} descartado (${reason}).`);
  }

  private abortInspectingUnit(t: number): void {
    if (this.inspectingUnitId === null) return;
    const unit = this.units.get(this.inspectingUnitId);
    if (unit) this.abortUnit(unit, t, 'falla en inspección');
    this.inspectingUnitId = null;
    this.machines.inspeccion.currentUnitId = null;
  }

  /** Masa que retiene una unidad según su estado (g). */
  private materialHeldBy(state: UnitState): number {
    switch (state) {
      case 'pendiente':
      case 'extrusion':
      case 'moldeado':
      case 'enfriamiento':
        return this.params.gramsPerUnit;
      case 'transporte':
      case 'inspeccion':
        return this.params.bottleWeightGrams;
      default:
        return 0;
    }
  }

  private finishUnit(unit: ProductionUnit, t: number): void {
    const total = t - unit.createdAt;
    const processing =
      this.params.extrusionTime + this.params.moldingTime + this.params.inspectionTime;
    unit.waitingSeconds = Math.max(0, total - processing);
    this.unitTimes.manufacturingSum += total;
    this.unitTimes.waitingSum += unit.waitingSeconds;
    this.unitTimes.finished += 1;
    this.recentIds.push(unit.id);
    if (this.recentIds.length > 30) this.recentIds.shift();
  }

  // ---------------------------------------------------------------------------
  // Utilidades internas
  // ---------------------------------------------------------------------------

  private buildWorkers(): Record<WorkerId, WorkerRuntimeInternal> {
    const make = (id: WorkerId): WorkerRuntimeInternal => ({
      id,
      state: 'disponible',
      statusSince: 0,
      acc: { ...WORKER_STATE_ZERO },
      tasksCompleted: 0,
      handled: 0,
    });
    return {
      operario1: make('operario1'),
      operario2: make('operario2'),
      operario3: make('operario3'),
    };
  }

  /** Reparte la materia prima inicial entre tolva y almacén de sacos. */
  private loadRawMaterial(): void {
    const total = this.params.initialRawMaterialGrams;
    this.hopperGrams = Math.min(this.params.hopperCapacityGrams, total);
    this.warehouseGrams = Math.max(0, total - this.hopperGrams);
  }

  private setWorkerState(id: WorkerId, state: WorkerState, t: number): void {
    const worker = this.workers[id];
    if (!worker || worker.state === state) return;
    worker.acc[worker.state] += Math.max(0, t - worker.statusSince);
    worker.state = state;
    worker.statusSince = t;
  }

  /** El operario 2 calibra el molde: sin esto la unidad no puede arrancar. */
  private startCalibration(t: number): void {
    const worker = this.workers.operario2;
    if (!worker || worker.state !== 'disponible') return;
    this.calibrationDone = false;
    this.setWorkerState('operario2', 'calibrando', t);
    this.schedule(t + this.params.calibrationTime, 'fin-calibracion', null, null, 'operario2');
    this.logEvent(
      t,
      'calibracion',
      'sopladora',
      null,
      'El operario 2 calibra el molde antes de arrancar la producción.',
    );
  }

  private scheduleNextSample(from: number): void {
    if (this.params.sampleInterval <= 0 || this.params.sampleDuration <= 0) return;
    this.schedule(from + this.params.sampleInterval, 'inicio-muestra', null, null, 'operario3');
  }

  /** Pide al operario 1 que reponga la tolva con un saco del almacén. */
  private requestReplenishment(t: number): void {
    const worker = this.workers.operario1;
    if (!worker || worker.state !== 'disponible') return;
    if (this.warehouseGrams <= 0) {
      this.logThrottled(t, 'sin-materia', 'Sin sacos en el almacén: la tolva no puede reponerse.');
      return;
    }
    this.setWorkerState('operario1', 'caminando', t);
    const trip = this.params.replenishTripTime;
    this.schedule(t + trip * 0.5, 'fin-recoleccion', null, null, 'operario1');
    this.logEvent(
      t,
      'reabastecimiento',
      null,
      null,
      'El operario 1 va al almacén a por un saco de granulado.',
    );
  }

  // ---------------------------------------------------------------------------
  // Operarios
  // ---------------------------------------------------------------------------

  /** El operario 1 llega al almacén y carga el saco. */
  private handlePickup(): void {
    const t = this.clockSeconds;
    this.setWorkerState('operario1', 'transportando', t);
    this.schedule(t + this.params.replenishTripTime * 0.4, 'fin-descarga', null, null, 'operario1');
  }

  /** Vuelve a la tolva con el saco a cuestas. */
  private handleReturn(): void {
    const t = this.clockSeconds;
    this.setWorkerState('operario1', 'abasteciendo', t);
    this.schedule(t + Math.max(2, this.params.replenishTripTime * 0.1), 'fin-abastecimiento', null, null, 'operario1');
  }

  /** Vierte el saco en la tolva. */
  private handlePour(): void {
    const t = this.clockSeconds;
    const space = Math.max(0, this.params.hopperCapacityGrams - this.hopperGrams);
    const load = Math.min(this.params.sackSizeGrams, this.warehouseGrams, space);
    this.hopperGrams += load;
    this.warehouseGrams -= load;

    const worker = this.workers.operario1;
    worker.tasksCompleted += 1;
    worker.handled += 1;
    this.setWorkerState('operario1', 'disponible', t);

    this.logEvent(
      t,
      'reabastecimiento',
      null,
      null,
      `Tolva repuesta: ${Math.round(load)} g (${Math.round(this.hopperGrams)} g en tolva).`,
    );

    // Si el nivel sigue bajo y quedan sacos, se encadena otro viaje.
    const threshold = (this.params.replenishThresholdPct / 100) * this.params.hopperCapacityGrams;
    if (this.hopperGrams < threshold && this.warehouseGrams > 0) {
      this.requestReplenishment(t);
    }

    this.tryStartCycle(t);
  }

  private handleCalibrationEnd(): void {
    const t = this.clockSeconds;
    this.calibrationDone = true;
    this.workers.operario2.tasksCompleted += 1;
    this.setWorkerState('operario2', 'disponible', t);
    this.logEvent(t, 'calibracion', 'sopladora', null, 'Calibración terminada: la unidad puede producir.');
    this.tryStartCycle(t);
  }

  private handleSampleStart(): void {
    const t = this.clockSeconds;
    const worker = this.workers.operario3;
    if (worker.state === 'disponible') {
      this.setWorkerState('operario3', 'inspeccionando', t);
      this.schedule(t + this.params.sampleDuration, 'fin-muestra', null, null, 'operario3');
      this.logEvent(t, 'muestreo', 'inspeccion', null, 'El operario 3 retira una muestra para inspección manual.');
    } else {
      this.logEvent(t, 'espera-operario', 'inspeccion', null, 'Muestra omitida: el operario 3 está ocupado.');
    }
    this.scheduleNextSample(t);
  }

  private handleSampleEnd(): void {
    const t = this.clockSeconds;
    this.workers.operario3.tasksCompleted += 1;
    this.setWorkerState('operario3', 'disponible', t);
  }

  private buildMachines(): Record<MachineId, MachineRuntime> {    const make = (id: MachineId): MachineRuntime => ({
      id,
      status: 'detenida',
      statusSince: 0,
      currentUnitId: null,
      cyclesCompleted: 0,
      failures: 0,
      acc: { funcionando: 0, esperando: 0, bloqueada: 0, averiada: 0, detenida: 0 },
    });
    return {
      extrusora: make('extrusora'),
      sopladora: make('sopladora'),
      inspeccion: make('inspeccion'),
    };
  }

  private schedule(
    time: number,
    kind: EngineEventKind,
    machine: MachineId | null,
    unitId: number | null,
    worker?: WorkerId,
  ): void {
    this.eventQueue.push(time, { kind, machine, unitId, worker });
  }

  private scheduleInitialFailures(): void {
    for (const id of MACHINE_ORDER) this.scheduleNextFailure(id, 0);
  }

  private scheduleNextFailure(machine: MachineId, from: number): void {
    if (this.params.failureMeanTime <= 0) return;
    const delta = this.failureRng.exponential(this.params.failureMeanTime);
    if (!Number.isFinite(delta)) return;
    this.schedule(from + delta, 'falla', machine, null);
  }

  private setMachineStatus(machine: MachineId, status: MachineRuntime['status'], t: number): void {
    const runtime = this.machines[machine];
    if (!runtime || runtime.status === status) return;
    const elapsed = Math.max(0, t - runtime.statusSince);
    runtime.acc[runtime.status] += elapsed;
    runtime.status = status;
    runtime.statusSince = t;
  }

  private remainingMaterial(): number {
    return this.hopperGrams + this.warehouseGrams;
  }

  private occupancy(): number {
    return this.inspectionQueue.length + this.inTransport.size;
  }

  private finishShift(): void {
    if (this.status === 'finalizada') return;
    this.clockSeconds = this.getShiftEnd();
    this.status = 'finalizada';
    for (const id of MACHINE_ORDER) this.setMachineStatus(id, 'detenida', this.clockSeconds);
    this.logEvent(this.clockSeconds, 'fin-jornada', null, null, 'Jornada finalizada.');
  }

  private machineSnapshot(id: MachineId, clock: number): MachineSnapshot {
    const runtime = this.machines[id];
    const partial = Math.max(0, clock - runtime.statusSince);
    const time: MachineTimeBreakdown = {
      funcionando: runtime.acc.funcionando + (runtime.status === 'funcionando' ? partial : 0),
      esperando: runtime.acc.esperando + (runtime.status === 'esperando' ? partial : 0),
      bloqueada: runtime.acc.bloqueada + (runtime.status === 'bloqueada' ? partial : 0),
      averiada: runtime.acc.averiada + (runtime.status === 'averiada' ? partial : 0),
      detenida: runtime.acc.detenida + (runtime.status === 'detenida' ? partial : 0),
    };

    return {
      id,
      status: runtime.status,
      currentUnitId: runtime.currentUnitId,
      cyclesCompleted: runtime.cyclesCompleted,
      failures: runtime.failures,
      time,
      utilizationPct: utilizationPct(time.funcionando, clock),
      downtimePct: utilizationPct(time.averiada + time.detenida, clock),
      statusSince: runtime.statusSince,
    };
  }

  private workerSnapshot(id: WorkerId, clock: number): WorkerSnapshot {
    const worker = this.workers[id];
    const partial = Math.max(0, clock - worker.statusSince);
    const time: WorkerTimeBreakdown = {
      disponible: worker.acc.disponible + (worker.state === 'disponible' ? partial : 0),
      caminando: worker.acc.caminando + (worker.state === 'caminando' ? partial : 0),
      transportando: worker.acc.transportando + (worker.state === 'transportando' ? partial : 0),
      abasteciendo: worker.acc.abasteciendo + (worker.state === 'abasteciendo' ? partial : 0),
      calibrando: worker.acc.calibrando + (worker.state === 'calibrando' ? partial : 0),
      inspeccionando: worker.acc.inspeccionando + (worker.state === 'inspeccionando' ? partial : 0),
      esperando: worker.acc.esperando + (worker.state === 'esperando' ? partial : 0),
    };

    const effective =
      time.caminando +
      time.transportando +
      time.abasteciendo +
      time.calibrando +
      time.inspeccionando;

    return {
      id,
      state: worker.state,
      statusSince: worker.statusSince,
      time,
      utilizationPct: utilizationPct(effective, clock),
      tasksCompleted: worker.tasksCompleted,
      handled: worker.handled,
      effectiveSeconds: effective,
    };
  }

  private materialSnapshot(): MaterialBalance {    let inProcessGrams = 0;
    for (const id of this.activeIds) {
      const unit = this.units.get(id);
      if (!unit) continue;
      inProcessGrams += this.materialHeldBy(unit.state);
    }

    return {
      initialGrams: this.params.initialRawMaterialGrams,
      hopperGrams: roundTo(this.hopperGrams, 3),
      warehouseGrams: roundTo(this.warehouseGrams, 3),
      remainingGrams: roundTo(Math.max(0, this.remainingMaterial()), 3),
      consumedGrams: this.material.consumed,
      productGrams: this.material.product,
      rejectGrams: this.material.reject,
      scrapGrams: this.material.scrap,
      trimGrams: this.material.trim,
      inProcessGrams,
    };
  }

  private capacitySnapshot(): CapacitySnapshot {
    const line = lineCapacityPerHour(this.params);
    return {
      combinedUnitPerHour: unitCapacityPerHour(this.params),
      inspectionPerHour: inspectionCapacityPerHour(this.params),
      linePerHour: line,
      shiftCapacity: shiftCapacity(this.params),
    };
  }

  private computeBottleneck(machines: MachineSnapshot[], capacity: CapacitySnapshot): BottleneckInfo {
    const unitIsSlower = capacity.combinedUnitPerHour <= capacity.inspectionPerHour;
    const machineId: MachineId = unitIsSlower ? 'extrusora' : 'inspeccion';
    const target = machines.find((m) => m.id === machineId);
    const cap = unitIsSlower ? capacity.combinedUnitPerHour : capacity.inspectionPerHour;
    const cycle = unitIsSlower
      ? this.params.extrusionTime + this.params.moldingTime
      : this.params.inspectionTime;

    const name = unitIsSlower ? 'Unidad de extrusión-soplado' : MACHINES.inspeccion.nombre;
    const utilization = target?.utilizationPct ?? 0;
    let reason = `Ciclo de ${roundTo(cycle, 1)} s: limita la línea a ${roundTo(cap, 1)} envases/h.`;
    if (utilization < 15) {
      reason += ' Opera por debajo del 15 %: el cuello real es la falta de trabajo (materia prima o bloqueo).';
    }

    return {
      machine: machineId,
      label: name,
      reason,
      utilizationPct: utilization,
      capacityPerHour: cap,
    };
  }

  private recordCompletion(t: number, approved: boolean): void {
    const minute = Math.floor(t / 60);
    this.ensureMinute(minute);
    this.series.completed[minute] = (this.series.completed[minute] ?? 0) + 1;
    if (approved) {
      this.series.approved[minute] = (this.series.approved[minute] ?? 0) + 1;
    } else {
      this.series.rejected[minute] = (this.series.rejected[minute] ?? 0) + 1;
    }
  }

  private recordConsumption(t: number, grams: number): void {
    const minute = Math.floor(t / 60);
    this.ensureMinute(minute);
    this.series.consumed[minute] = (this.series.consumed[minute] ?? 0) + grams;
  }

  private recordQueueOccupancy(t: number): void {
    const minute = Math.floor(t / 60);
    this.ensureMinute(minute);
    const current = this.occupancy();
    this.series.queueMax[minute] = Math.max(this.series.queueMax[minute] ?? 0, current);
  }

  private ensureMinute(minute: number): void {
    const target = minute + 1;
    const grow = (arr: number[]): void => {
      while (arr.length < target) arr.push(0);
    };
    grow(this.series.completed);
    grow(this.series.approved);
    grow(this.series.rejected);
    grow(this.series.consumed);
    grow(this.series.queueMax);
  }

  private buildSeries(): SeriesPoint[] {
    const lastMinute = Math.max(Math.floor(this.clockSeconds / 60), 0);
    this.ensureMinute(lastMinute);

    const points: SeriesPoint[] = [];
    let cumulativeCompleted = 0;
    let cumulativeApproved = 0;
    let cumulativeRejected = 0;
    let cumulativeConsumed = 0;

    for (let minute = 0; minute <= lastMinute; minute += 1) {
      const completed = this.series.completed[minute] ?? 0;
      const approved = this.series.approved[minute] ?? 0;
      const rejected = this.series.rejected[minute] ?? 0;
      const consumed = this.series.consumed[minute] ?? 0;

      cumulativeCompleted += completed;
      cumulativeApproved += approved;
      cumulativeRejected += rejected;
      cumulativeConsumed += consumed;

      points.push({
        minute,
        timeSeconds: minute * 60,
        completed,
        approved,
        rejected,
        consumedGrams: consumed,
        cumulativeCompleted,
        cumulativeApproved,
        cumulativeRejected,
        cumulativeConsumedGrams: cumulativeConsumed,
        queueOccupancy: this.series.queueMax[minute] ?? 0,
      });
    }

    return points;
  }

  private logEvent(
    time: number,
    type: SimulationEventType,
    machine: MachineId | null,
    unitId: number | null,
    message: string,
  ): void {
    this.events.push({
      id: this.eventCounter++,
      time,
      type,
      machine,
      unitId,
      message,
    });
    if (this.events.length > MAX_EVENT_LOG) this.events.splice(0, this.events.length - MAX_EVENT_LOG);
  }

  private logThrottled(t: number, key: string, message: string): void {
    const last = this.throttle.get(key);
    if (last !== undefined && t - last < THROTTLE_SECONDS) return;
    this.throttle.set(key, t);
    this.logEvent(t, key === 'sin-materia' ? 'sin-materia' : 'bloqueo', null, null, message);
  }

  /** Utilidad de depuración: número de eventos pendientes. */
  get pendingEvents(): number {
    return this.eventQueue.size;
  }

  /** Utilidad de depuración: capacidad teórica actual. */
  get theoreticalLineCapacity(): number {
    return theoreticalCapacityPerHour(this.params.extrusionTime + this.params.moldingTime);
  }

  /** Ajusta la utilización al rango 0-100 para presentación. */
  static clampPct(value: number): number {
    return clamp(value, 0, 100);
  }
}
