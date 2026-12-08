/**
 * Operarios animados.
 *
 * El modelo trae una jerarquía de piezas con el origen en cada articulación
 * (hombro, codo, cadera, rodilla), de modo que basta rotar los nodos para
 * obtener una animación de caminar, agacharse, transportar, calibrar o
 * inspeccionar. Las tareas reales usan el estado del motor; los recorridos
 * de supervisión son una representación visual sin efecto en las estadísticas.
 */
import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { MathUtils, Group, Object3D } from 'three';
import { useSimulation } from '../../hooks/useSimulation';
import { WORKER_IDS } from '../../simulation/workers/definitions';
import type { WorkerId } from '../../simulation/workers/definitions';
import { POSITIONS } from '../layout';
import { modelUrl } from '../machines/shared';

type Vec3 = [number, number, number];
type SceneWorkerId = WorkerId | 'apoyoVisual';

/** Puestos de trabajo y rutas (coordenadas de la planta). */
const STATIONS: Record<SceneWorkerId, Vec3> = {
  operario1: [-10.5, 0, 2.0],
  operario2: [-6.5, 0, 2.2],
  operario3: [-0.5, 0, 2.0],
  apoyoVisual: [14.8, 0, -1.5],
};

/** Ruta del operario 1 entre la tolva y el almacén de sacos. */
const REPLENISH_PATH: Vec3[] = [
  [-10.5, 0, 2.0],
  [-15.5, 0, 3.4],
  [-19.0, 0, 1.6],
  [-22.0, 0, -2.6],
  [-22.4, 0, -8.0],
];

/** Hacia dónde mira cada operario cuando está en su puesto. */
const STATION_FACING: Record<SceneWorkerId, number> = {
  operario1: Math.PI * 0.85,
  operario2: Math.PI,
  operario3: Math.PI,
  apoyoVisual: Math.PI,
};

/** Cada recorrido termina frente a la máquina que se supervisa. */
const PATROL_PATHS: Record<SceneWorkerId, Vec3[]> = {
  operario1: [[-13, 0, 4.2], [-11.7, 0, 3.4], STATIONS.operario1],
  operario2: [[-8.2, 0, 4.5], [-7.3, 0, 3.4], STATIONS.operario2],
  operario3: [[-2.2, 0, 4.5], [-1.3, 0, 3.4], STATIONS.operario3],
  apoyoVisual: [[16.5, 0, 2.8], [15.5, 0, 0.4], STATIONS.apoyoVisual],
};

/** Camina hacia la máquina, supervisa y vuelve al pasillo. */
function patrolAt(id: SceneWorkerId, clock: number): { position: Vec3; heading: number; walking: boolean; supervising: boolean } {
  const duration = 90;
  const offset = { operario1: 0, operario2: 17, operario3: 30, apoyoVisual: 45 }[id];
  const cycle = (clock + offset) % duration;
  const movingOut = cycle >= 5 && cycle < 20;
  const supervising = cycle >= 20 && cycle < 65;
  const movingBack = cycle >= 65 && cycle < 80;
  const progress = movingOut ? (cycle - 5) / 15 : movingBack ? 1 - (cycle - 65) / 15 : supervising ? 1 : 0;
  const point = pathAt(PATROL_PATHS[id], progress);
  return { ...point, heading: point.heading + (movingBack ? Math.PI : 0), walking: movingOut || movingBack, supervising };
}

interface Parts {
  torso?: Object3D;
  head?: Object3D;
  armL?: Object3D;
  armR?: Object3D;
  forearmL?: Object3D;
  forearmR?: Object3D;
  thighL?: Object3D;
  thighR?: Object3D;
  shinL?: Object3D;
  shinR?: Object3D;
}

function collectParts(root: Object3D): Parts {
  return {
    torso: root.getObjectByName('WorkerTorso') ?? undefined,
    head: root.getObjectByName('WorkerHead') ?? undefined,
    armL: root.getObjectByName('WorkerArmL') ?? undefined,
    armR: root.getObjectByName('WorkerArmR') ?? undefined,
    forearmL: root.getObjectByName('WorkerForearmL') ?? undefined,
    forearmR: root.getObjectByName('WorkerForearmR') ?? undefined,
    thighL: root.getObjectByName('WorkerThighL') ?? undefined,
    thighR: root.getObjectByName('WorkerThighR') ?? undefined,
    shinL: root.getObjectByName('WorkerShinL') ?? undefined,
    shinR: root.getObjectByName('WorkerShinR') ?? undefined,
  };
}

/** Posición a lo largo de una polilínea (t de 0 a 1). */
function pathAt(points: Vec3[], t: number): { position: Vec3; heading: number } {
  const clamped = MathUtils.clamp(t, 0, 1);
  const segments = points.length - 1;
  const scaled = clamped * segments;
  const index = Math.min(segments - 1, Math.floor(scaled));
  const local = scaled - index;
  const from = points[index] ?? points[0]!;
  const to = points[index + 1] ?? points[points.length - 1]!;
  const x = from[0] + (to[0] - from[0]) * local;
  const z = from[2] + (to[2] - from[2]) * local;
  const heading = Math.atan2(to[0] - from[0], to[2] - from[2]);
  return { position: [x, 0, z], heading };
}

/** Interpola una rotación articular con amortiguación. */
function dampRotation(object: Object3D | undefined, axis: 'x' | 'y' | 'z', target: number, dt: number) {
  if (!object) return;
  object.rotation[axis] = MathUtils.damp(object.rotation[axis], target, 10, dt);
}

interface ActorProps {
  id: SceneWorkerId;
  model: Object3D;
  carton: Object3D;
}

function WorkerActor({ id, model, carton }: ActorProps) {
  const { engine } = useSimulation();
  const group = useRef<Group>(null);
  const clone = useMemo(() => model.clone(true), [model]);
  const parts = useMemo(() => collectParts(clone), [clone]);
  const previousClock = useRef(engine.getClock());
  const box = useRef<Group>(null);
  const cartonClone = useMemo(() => carton.clone(true), [carton]);
  const dispatch = useRef<{ elapsed: number; from: Vec3 } | null>(null);
  const lastDock = useRef(false);
  const lastLoaded = useRef(0);

  useFrame((_, delta) => {
    if (!group.current) return;
    const clock = engine.getClock();
    const { state, since } = id === 'apoyoVisual'
      ? { state: 'disponible' as const, since: 0 }
      : engine.getWorkerState(id);
    const reset = clock < previousClock.current;
    const elapsedClock = Math.max(0, clock - previousClock.current);
    previousClock.current = clock;
    if (reset) { dispatch.current = null; lastDock.current = false; lastLoaded.current = 0; }
    const animationDelta = elapsedClock > 0 ? delta : 0;
    const elapsed = clock - since;
    const params = engine.getParams();

    let position: Vec3 = STATIONS[id];
    let heading = STATION_FACING[id];
    let walking = false;
    let carry = false;
    let bend = 0;
    let reach = 0;
    let boxHeight = 0.94;

    switch (state) {
      case 'caminando': {
        const t = elapsed / Math.max(0.001, params.replenishTripTime * 0.5);
        const point = pathAt(REPLENISH_PATH, t);
        position = point.position;
        heading = point.heading;
        walking = true;
        break;
      }
      case 'transportando': {
        const reversed = [...REPLENISH_PATH].reverse();
        const t = elapsed / Math.max(0.001, params.replenishTripTime * 0.4);
        const point = pathAt(reversed, t);
        position = point.position;
        heading = point.heading;
        walking = true;
        carry = true;
        break;
      }
      case 'abasteciendo':
        position = STATIONS.operario1;
        heading = STATION_FACING.operario1;
        bend = 0.75;
        reach = 0.3;
        break;
      case 'calibrando':
        position = STATIONS.operario2;
        heading = STATION_FACING.operario2;
        reach = 0.95;
        break;
      case 'inspeccionando':
        position = STATIONS.operario3;
        heading = STATION_FACING.operario3;
        reach = 0.55;
        bend = 0.25;
        break;
      default: {
        const patrol = patrolAt(id, clock);
        position = patrol.position;
        heading = patrol.walking ? patrol.heading : STATION_FACING[id];
        walking = patrol.walking;
        if (patrol.supervising) {
          // Una pose tranquila frente a la máquina, sin representar una tarea del motor.
          bend = 0.08;
          reach = 0.12;
        }
        break;
      }
    }

    // El apoyo visual representa la carga cuando el motor registra un camión
    // en muelle con palés disponibles. No modifica inventarios ni estadísticas.
    if (id === 'apoyoVisual') {
      const logistics = engine.getLogisticsVisual();
      const loadStarted = logistics.truckAtDock && logistics.palletsInStorage > 0 &&
        (!lastDock.current || logistics.truckLoaded > lastLoaded.current);
      if (loadStarted && !dispatch.current) {
        dispatch.current = {
          elapsed: 0,
          from: [group.current.position.x, 0, group.current.position.z],
        };
      }
      lastDock.current = logistics.truckAtDock;
      lastLoaded.current = logistics.truckLoaded;
      const trip = dispatch.current;
      if (trip) {
        // El recorrido visual tarda cinco segundos de reproducción y se pausa
        // con la simulación, para que se distingan la recogida y la entrega.
        trip.elapsed += animationDelta;
        const progress = trip.elapsed / 5;
        const pickup: Vec3 = [15.0, 0, -2.0];
        // La puerta trasera del camión atracado está cerca de x = 21,3 m.
        const destination: Vec3 = [20.8, 0, 0.1];
        if (progress < 0.2) {
          const point = pathAt([trip.from, pickup], progress / 0.2);
          position = point.position;
          heading = point.heading;
          walking = true;
        } else if (progress < 0.4) {
          // Se detiene junto al palé, se agacha y levanta la caja.
          const lift = (progress - 0.2) / 0.2;
          position = pickup;
          heading = Math.atan2(destination[0] - pickup[0], destination[2] - pickup[2]);
          carry = true;
          bend = 0.6 * (1 - lift);
          boxHeight = 0.25 + lift * 0.69;
        } else if (progress < 0.9) {
          const point = pathAt([pickup, [17.8, 0, 0.5], destination], (progress - 0.4) / 0.5);
          position = point.position;
          heading = point.heading;
          walking = true;
          carry = true;
        } else if (progress < 1) {
          // La caja permanece en sus manos hasta llegar a la puerta trasera.
          position = destination;
          heading = Math.PI / 2;
          carry = true;
          bend = 0.25 * ((progress - 0.9) / 0.1);
          boxHeight = 0.94 - 0.25 * ((progress - 0.9) / 0.1);
        } else if (progress < 1.6) {
          const point = pathAt([destination, patrolAt(id, clock).position], (progress - 1) / 0.6);
          position = point.position;
          heading = point.heading;
          walking = true;
        } else {
          dispatch.current = null;
        }
      }
    }
    if (box.current) {
      box.current.visible = id === 'apoyoVisual' && carry;
      box.current.position.y = boxHeight;
    }

    // Avance suave de la fase de caminata.
    const phase = clock * 2.4;
    const swing = Math.sin(phase);

    // Posición y orientación.
    group.current.position.set(position[0], position[1], position[2]);
    group.current.rotation.y = MathUtils.damp(
      group.current.rotation.y,
      group.current.rotation.y + normaliseAngle(heading - group.current.rotation.y),
      8,
      animationDelta,
    );

    // Pose.
    const legSwing = walking ? swing * 0.55 : 0;
    dampRotation(parts.thighL, 'x', legSwing, animationDelta);
    dampRotation(parts.thighR, 'x', -legSwing, animationDelta);
    // Con el personaje mirando a +Z, una rotación positiva sobre X lleva la
    // extremidad hacia -Z: las rodillas deben flexionar hacia atrás (+) y los
    // brazos hacia delante (−).
    dampRotation(parts.shinL, 'x', walking ? Math.max(0, swing) * 0.75 : 0.05, animationDelta);
    dampRotation(parts.shinR, 'x', walking ? Math.max(0, -swing) * 0.75 : 0.05, animationDelta);

    const armBase = carry ? -1.15 : 0;
    const armSwing = walking && !carry ? swing * 0.45 : 0;
    dampRotation(parts.armL, 'x', armBase - armSwing - reach, animationDelta);
    dampRotation(parts.armR, 'x', armBase + armSwing - reach, animationDelta);
    dampRotation(parts.forearmL, 'x', carry ? -0.55 : -0.12 - reach * 0.45, animationDelta);
    dampRotation(parts.forearmR, 'x', carry ? -0.55 : -0.12 - reach * 0.45, animationDelta);

    dampRotation(parts.torso, 'x', -bend, animationDelta);
    dampRotation(parts.head, 'x', -bend * 0.4 - (state === 'inspeccionando' ? 0.35 : 0), animationDelta);

    // Pequeño balanceo al caminar.
    group.current.position.y = walking ? Math.abs(Math.sin(phase * 2)) * 0.025 : 0;
  });

  return (
    <group ref={group} position={STATIONS[id]} rotation={[0, STATION_FACING[id], 0]}>
      <primitive object={clone} />
      {id === 'apoyoVisual' && <group ref={box} position={[0, 0.94, 0.55]} visible={false}>
        <primitive object={cartonClone} />
      </group>}
    </group>
  );
}

/** Mantiene los ángulos en (-π, π] para no girar la vuelta completa. */
function normaliseAngle(angle: number): number {
  let result = angle;
  while (result > Math.PI) result -= Math.PI * 2;
  while (result < -Math.PI) result += Math.PI * 2;
  return result;
}

export function Workers() {
  const { scene } = useGLTF(modelUrl('worker.glb'));
  const carton = useGLTF(modelUrl('carton.glb')).scene;
  const model = useMemo(() => scene.clone(true), [scene]);

  return (
    <group>
      {([...WORKER_IDS, 'apoyoVisual'] as const).map((id) => (
        <WorkerActor key={id} id={id} model={model} carton={carton} />
      ))}
    </group>
  );
}

/** Posición del puesto del operario 2 (útil para la cámara de exposición). */
export const WORKER_STATIONS = {
  ...STATIONS,
  silo: [POSITIONS.silo.x, 0, POSITIONS.silo.z] as Vec3,
};
