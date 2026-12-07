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
  /** Nave industrial: 56 m × 32 m con 11 m de altura libre. */
  width: 56,
  depth: 32,
  height: 11,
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
  /** Estanterías de producto terminado. */
  racks: { x: 13.5, y: 0, z: -3.5 },
  /** Muelle de carga y camión. */
  dock: { x: 21.5, y: 0, z: 0 },
  truck: { x: 25.5, y: 0, z: 0 },
  /** Almacén de materia prima y sacos. */
  rawStore: { x: -24.5, y: 0, z: -6.5 },
  /** Montacargas estacionado. */
  forklift: { x: 13.5, y: 0, z: 6.4 },
  /** Pasillo peatonal. */
  aisleZ: 8.2,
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
    position: [0.8, 8.5, 24] as [number, number, number],
    target: [-3.0, 1.4, 0] as [number, number, number],
  },
  isometrica: {
    position: [13, 9.5, 19] as [number, number, number],
    target: [-1.2, 1.2, 0] as [number, number, number],
  },
  nave: {
    position: [14, 15, 34] as [number, number, number],
    target: [-3.0, 2.0, -2.0] as [number, number, number],
  },
  superior: {
    position: [-3.4, 26, 6.0] as [number, number, number],
    target: [-3.0, 0, 4.0] as [number, number, number],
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
    position: [31, 5.4, 10] as [number, number, number],
    target: [20, 1.6, 0] as [number, number, number],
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
  columnPositions: [-28, -20, -12, -4, 4, 12, 20] as number[],
  /** Z de los pórticos: fondo, centro y frente abierto. */
  frameZ: [-15.4, -3.6, 15.4] as number[],
  roofY: 10.4,
  windowSillY: 6.2,
  windowHeight: 3.4,
} as const;
