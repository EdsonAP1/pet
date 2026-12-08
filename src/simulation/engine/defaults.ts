/**
 * Parámetros por defecto del simulador.
 *
 * IMPORTANTE: estos valores son hipotéticos y académicos. No provienen de
 * mediciones de una planta real y no deben interpretarse como datos
 * industriales verificados.
 */
import type { SimulationParams } from '../../types/simulation';

/** Valores de referencia usados en la demostración universitaria. */
export const DEFAULT_PARAMS: Readonly<SimulationParams> = Object.freeze({
  shiftHours: 8,
  extrusionTime: 6,
  moldingTime: 10,
  inspectionTime: 8,
  transportTime: 3,
  initialRawMaterialGrams: 200_000,
  gramsPerUnit: 32,
  bottleWeightGrams: 30,
  intermediateCapacity: 6,
  defectRatePct: 2,
  failureMeanTime: 0,
  repairTime: 300,
  speedMultiplier: 10,
  seed: 12345,
  workingDaysPerWeek: 5,
  workingDaysPerMonth: 22,
  hopperCapacityGrams: 30_000,
  sackSizeGrams: 20_000,
  replenishThresholdPct: 35,
  replenishTripTime: 45,
  calibrationTime: 8,
  sampleInterval: 900,
  sampleDuration: 20,
  bottlesPerBox: 12,
  boxesPerPallet: 24,
  packingTimePerBottle: 0.9,
  sealingTime: 6,
  storageCapacityPallets: 24,
  truckIntervalSeconds: 1200,
  truckLoadTimePerPallet: 12,
  truckCapacityPallets: 18,
});

/** Copia mutable de los valores por defecto. */
export function createDefaultParams(overrides: Partial<SimulationParams> = {}): SimulationParams {
  return { ...DEFAULT_PARAMS, ...overrides };
}

/** Etiquetas legibles de cada parámetro para la interfaz. */
export const PARAM_LABELS: Record<keyof SimulationParams, { label: string; help: string }> = {
  shiftHours: {
    label: 'Horas por jornada',
    help: 'Duración de la jornada simulada. Una jornada completa se puede ejecutar al instante.',
  },
  extrusionTime: {
    label: 'Tiempo de extrusión',
    help: 'Segundos que el extrusor tarda en formar el parisón de cada envase.',
  },
  moldingTime: {
    label: 'Moldeado y enfriamiento',
    help: 'Tiempo total de soplado y enfriamiento; el modelo asigna 30 % y 70 % como aproximación didáctica.',
  },
  inspectionTime: {
    label: 'Tiempo de inspección',
    help: 'Segundos que la estación de calidad dedica a cada envase.',
  },
  transportTime: {
    label: 'Tiempo en cinta',
    help: 'Segundos de recorrido entre el molde y la estación de inspección.',
  },
  initialRawMaterialGrams: {
    label: 'Materia prima inicial',
    help: 'Masa de HDPE disponible en el silo al iniciar la jornada.',
  },
  gramsPerUnit: {
    label: 'Materia prima por envase',
    help: 'Masa que consume el extrusor por cada unidad producida.',
  },
  bottleWeightGrams: {
    label: 'Peso del envase',
    help: 'Masa del envase terminado. La diferencia con el consumo es rebaba.',
  },
  intermediateCapacity: {
    label: 'Capacidad intermedia',
    help: 'Unidades que caben entre el molde y la inspección antes de bloquear la línea.',
  },
  defectRatePct: {
    label: 'Productos defectuosos',
    help: 'Probabilidad de que una unidad sea rechazada por control de calidad.',
  },
  failureMeanTime: {
    label: 'Tiempo medio entre fallas',
    help: 'Tiempo medio de funcionamiento antes de una avería. 0 desactiva las fallas.',
  },
  repairTime: {
    label: 'Tiempo de reparación',
    help: 'Segundos que la máquina permanece detenida tras una avería.',
  },
  speedMultiplier: {
    label: 'Velocidad de simulación',
    help: 'Acelera el reloj virtual. No modifica la productividad ni los resultados.',
  },
  seed: {
    label: 'Semilla aleatoria',
    help: 'Con la misma semilla y parámetros se obtienen siempre los mismos resultados.',
  },
  workingDaysPerWeek: {
    label: 'Días laborables / semana',
    help: 'Solo se usa para proyectar la producción semanal.',
  },
  workingDaysPerMonth: {
    label: 'Días laborables / mes',
    help: 'Solo se usa para proyectar la producción mensual.',
  },
  hopperCapacityGrams: {
    label: 'Capacidad de la tolva',
    help: 'Materia prima que cabe sobre la extrusora. Si se vacía, la línea se detiene hasta que llegue un saco.',
  },
  sackSizeGrams: {
    label: 'Tamaño del saco',
    help: 'Masa de cada saco que transporta el operario 1 desde el almacén.',
  },
  replenishThresholdPct: {
    label: 'Umbral de reabastecimiento',
    help: 'Nivel de tolva que dispara el aviso al operario 1.',
  },
  replenishTripTime: {
    label: 'Viaje de reabastecimiento',
    help: 'Tiempo completo del operario 1: ir al almacén, cargar el saco, volver y descargarlo.',
  },
  calibrationTime: {
    label: 'Tiempo de calibración',
    help: 'Calibración del molde al arrancar y después de cada avería. 0 desactiva la calibración.',
  },
  sampleInterval: {
    label: 'Intervalo de muestreo',
    help: 'Cada cuánto el operario 3 retira una muestra para inspección manual. 0 desactiva el muestreo.',
  },
  sampleDuration: {
    label: 'Duración de la muestra',
    help: 'Tiempo que el operario 3 dedica a cada inspección manual.',
  },
  bottlesPerBox: {
    label: 'Botellas por caja',
    help: 'Unidades que entran en cada caja de cartón antes de sellarla.',
  },
  boxesPerPallet: {
    label: 'Cajas por palé',
    help: 'Cajas necesarias para completar un palé.',
  },
  packingTimePerBottle: {
    label: 'Empaque por botella',
    help: 'Tiempo del cabezal de empaquetado para colocar cada botella en la caja.',
  },
  sealingTime: {
    label: 'Sellado y etiquetado',
    help: 'Tiempo de cerrar, sellar y etiquetar cada caja.',
  },
  storageCapacityPallets: {
    label: 'Capacidad del almacén',
    help: 'Palés que caben en el almacén de producto terminado. Si se llena, la línea se bloquea.',
  },
  truckIntervalSeconds: {
    label: 'Intervalo entre camiones',
    help: 'Cada cuánto llega un camión al muelle de carga.',
  },
  truckLoadTimePerPallet: {
    label: 'Carga por palé',
    help: 'Tiempo de colocar cada palé dentro del camión.',
  },
  truckCapacityPallets: {
    label: 'Capacidad del camión',
    help: 'Palés que puede llevarse cada camión.',
  },
};

/** Aviso que debe mostrarse en la interfaz junto a los parámetros. */
export const PARAMS_DISCLAIMER =
  'Los parámetros son valores académicos de referencia, no mediciones de una fábrica real.';

/** Órdenes de producción pendientes de despacho (referencia académica). */
export const PENDING_ORDERS = 12;
