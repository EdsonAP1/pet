/**
 * Operarios animados.
 *
 * El modelo trae una jerarquía de piezas con el origen en cada articulación
 * (hombro, codo, cadera, rodilla), de modo que basta rotar los nodos para
 * obtener una animación de caminar, agacharse, transportar, calibrar o
 * inspeccionar. La pose y la posición se derivan del estado real del motor.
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

/** Puestos de trabajo y rutas (coordenadas de la planta). */
const STATIONS: Record<WorkerId, Vec3> = {
  operario1: [-10.5, 0, 2.0],
  operario2: [-6.5, 0, 2.2],
  operario3: [-0.5, 0, 2.0],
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
const STATION_FACING: Record<WorkerId, number> = {
  operario1: Math.PI * 0.85,
  operario2: Math.PI,
  operario3: Math.PI,
};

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
  id: WorkerId;
  model: Object3D;
}

function WorkerActor({ id, model }: ActorProps) {
  const { engine } = useSimulation();
  const group = useRef<Group>(null);
  const clone = useMemo(() => model.clone(true), [model]);
  const parts = useMemo(() => collectParts(clone), [clone]);
  const phase = useRef(0);

  useFrame((_, delta) => {
    if (!group.current) return;
    const clock = engine.getClock();
    const { state, since } = engine.getWorkerState(id);
    const elapsed = clock - since;
    const params = engine.getParams();

    let position: Vec3 = STATIONS[id];
    let heading = STATION_FACING[id];
    let walking = false;
    let carry = false;
    let bend = 0;
    let reach = 0;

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
      default:
        position = STATIONS[id];
        heading = STATION_FACING[id];
        break;
    }

    // Avance suave de la fase de caminata.
    if (walking) phase.current += delta * 7.5;
    const swing = Math.sin(phase.current);

    // Posición y orientación.
    group.current.position.set(position[0], position[1], position[2]);
    group.current.rotation.y = MathUtils.damp(
      group.current.rotation.y,
      normaliseAngle(heading),
      8,
      delta,
    );

    // Pose.
    const legSwing = walking ? swing * 0.55 : 0;
    dampRotation(parts.thighL, 'x', legSwing, delta);
    dampRotation(parts.thighR, 'x', -legSwing, delta);
    // Con el personaje mirando a +Z, una rotación positiva sobre X lleva la
    // extremidad hacia -Z: las rodillas deben flexionar hacia atrás (+) y los
    // brazos hacia delante (−).
    dampRotation(parts.shinL, 'x', walking ? Math.max(0, swing) * 0.75 : 0.05, delta);
    dampRotation(parts.shinR, 'x', walking ? Math.max(0, -swing) * 0.75 : 0.05, delta);

    const armBase = carry ? -1.15 : 0;
    const armSwing = walking && !carry ? swing * 0.45 : 0;
    dampRotation(parts.armL, 'x', armBase - armSwing - reach, delta);
    dampRotation(parts.armR, 'x', armBase + armSwing - reach, delta);
    dampRotation(parts.forearmL, 'x', carry ? -0.55 : -0.12 - reach * 0.45, delta);
    dampRotation(parts.forearmR, 'x', carry ? -0.55 : -0.12 - reach * 0.45, delta);

    dampRotation(parts.torso, 'x', -bend, delta);
    dampRotation(parts.head, 'x', -bend * 0.4 - (state === 'inspeccionando' ? 0.35 : 0), delta);

    // Pequeño balanceo al caminar.
    group.current.position.y = walking ? Math.abs(Math.sin(phase.current * 2)) * 0.025 : 0;
  });

  return (
    <group ref={group} position={STATIONS[id]} rotation={[0, STATION_FACING[id], 0]}>
      <primitive object={clone} />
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
  const model = useMemo(() => scene.clone(true), [scene]);

  return (
    <group>
      {WORKER_IDS.map((id) => (
        <WorkerActor key={id} id={id} model={model} />
      ))}
    </group>
  );
}

/** Posición del puesto del operario 2 (útil para la cámara de exposición). */
export const WORKER_STATIONS = {
  ...STATIONS,
  silo: [POSITIONS.silo.x, 0, POSITIONS.silo.z] as Vec3,
};
