/**
 * Distribución espacial de la planta (metros).
 *
 * La línea avanza en +X en una SOLA fila continua (z = 0), de modo que las
 * máquinas quedan encadenadas y las botellas pueden verse recorrer todo el
 * proceso: silo → extrusora → sopladora → cinta → inspección → empaquetado →
 * paletizado → almacén → muelle de despacho.
 *
 * Todas las máquinas apoyan su base en y = 0.
 */

export const FACTORY = {
  /** Nave industrial ampliada: 84 m × 48 m con 12,5 m de altura libre. */
  width: 84,
  depth: 48,
  height: 12.5,
  floorY: 0,
} as const;

export const POSITIONS = {
  silo: { x: -15.5, y: 0, z: 0 },
  extruder: { x: -10.5, y: 0, z: 0 },
  blower: { x: -6.5, y: 0, z: 0 },
  inspector: { x: -0.5, y: 0, z: 0 },
  /** Zona de empaquetado (proceso 4). */
  packaging: { x: 4.0, y: 0, z: 0 },
  /** Paletizado (el palé se forma a la salida de la empaquetadora). */
  palletizer: { x: 6.6, y: 0, z: 0 },
  /** Estanterías de producto terminado (zona de amortiguamiento). */
  racks: { x: 13.5, y: 0, z: -3.5 },
  /** Muelle de carga y camión, junto al muro derecho ampliado. */
  dock: { x: 35.5, y: 0, z: 0 },
  truck: { x: 39.5, y: 0, z: 0 },
  /** Almacén de materia prima y sacos. */
  rawStore: { x: -24.5, y: 0, z: -6.5 },
  /** Montacargas estacionado. */
  forklift: { x: 13.5, y: 0, z: 6.4 },
  /** Pasillo peatonal. */
  aisleZ: 8.2,
} as const;

/** Zonas de almacenamiento decorativas de la nave ampliada. */
export const STORAGE_ZONES = {
  /** Almacén de materia prima: IBC, sacos, bidones y estanterías. */
  raw: { x: -29.5, y: 0, z: -17 },
  /** Almacén de producto terminado: estanterías de gran altura y palés. */
  finished: { x: 19.5, y: 0, z: -17 },
  /** Almacén de embalajes, repuestos y consumibles. */
  supplies: { x: -30, y: 0, z: 16.7 },
} as const;

/**
 * La línea de producción como una secuencia de "nodos" con sus cotas X.
 * Sirve para posicionar las cintas de conexión y los puntos de paso de las
 * botellas.
 */
export const LINE_X = {
  /** Salida del molde (donde se expulsa la botella). */
  blowerExit: -6.5,
  /** Entrada de la cinta principal (justo a la salida del molde). */
  beltStart: -6.5,
  /** Centro de la estación de inspección. */
  inspect: -0.5,
  /** Fin de la cinta de inspección (salida de la estación). */
  inspectExit: 0.5,
  /** Entrada de la empaquetadora. */
  packIn: 3.0,
  /** Salida de la empaquetadora (donde se deposita la caja). */
  packOut: 5.2,
  /** Zona de paletizado. */
  palletizer: 6.6,
  /** Estanterías / almacén. */
  racks: 13.5,
} as const;

/** Cotas verticales compartidas por todas las cintas y estaciones. */
export const LINE = {
  beltStartX: -6.5,
  beltEndX: -0.5,
  beltY: 1.0,
  moldY: 1.12,
  inspectX: -0.5,
  /** Destino de las botellas aprobadas (entrada del empaquetado). */
  packInX: 3.0,
  packY: 1.0,
} as const;

/** Vistas de cámara predefinidas (posición y objetivo). */
export const CAMERA_VIEWS = {
  panoramica: {
    position: [10, 36, 86] as [number, number, number],
    target: [0, 2, 8] as [number, number, number],
  },
  isometrica: {
    position: [11, 20, 50] as [number, number, number],
    target: [-3.5, 2, -4] as [number, number, number],
  },
  nave: {
    position: [18, 30, 62] as [number, number, number],
    target: [-2, 2, -4] as [number, number, number],
  },
  superior: {
    position: [-2, 45, 10] as [number, number, number],
    target: [-2, 0, 1] as [number, number, number],
  },
  almacenes: {
    position: [34, 7.5, 3] as [number, number, number],
    target: [15, 3.4, -17] as [number, number, number],
  },
  logistica: {
    position: [38, 10, 14] as [number, number, number],
    target: [27, 2, -8] as [number, number, number],
  },
  barrio: {
    position: [-42, 8.5, 37.5] as [number, number, number],
    target: [18, 3.5, 36.5] as [number, number, number],
  },
  proceso1: {
    position: [-5.2, 4.4, 7.6] as [number, number, number],
    target: [-10.8, 1.7, -0.6] as [number, number, number],
  },
  proceso2: {
    position: [-1.6, 3.8, 6.6] as [number, number, number],
    target: [-5.3, 1.5, 0] as [number, number, number],
  },
  proceso3: {
    position: [3.4, 3.6, 7.2] as [number, number, number],
    target: [-0.5, 1.2, 0] as [number, number, number],
  },
  proceso4: {
    position: [1.2, 3.4, 6.4] as [number, number, number],
    target: [4.4, 1.2, 0] as [number, number, number],
  },
  proceso5: {
    position: [45, 7.5, 14] as [number, number, number],
    target: [33, 1.5, -2] as [number, number, number],
  },
} as const;

export type CameraViewId = keyof typeof CAMERA_VIEWS;

/** Color representativo de cada etapa del proceso. */
export const PROCESS_COLORS = {
  uno: '#38bdf8',
  dos: '#22d3ee',
  tres: '#f59e0b',
} as const;

/** Elementos estructurales de la nave. */
export const STRUCTURE = {
  /** Separación entre pórticos. */
  columnSpacing: 8,
  columnPositions: [-40, -32, -24, -16, -8, 0, 8, 16, 24, 32, 40] as number[],
  /** Z de las correas longitudinales de cubierta. */
  frameZ: [-23.4, -8, 7.5, 23.4] as number[],
  roofY: 11.9,
  windowSillY: 7.2,
  windowHeight: 3.6,
} as const;
