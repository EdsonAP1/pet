/**
 * Entorno urbano exterior: calles, aceras, edificios, farolas, árboles y
 * peatones caminando. Es solo decoración visual: no modifica el motor de
 * simulación ni sus estadísticas.
 */
import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { MathUtils, type Group, type Object3D } from 'three';
import { useSimulation } from '../../hooks/useSimulation';
import { mergedBoxes } from '../factory/geometry';
import type { BoxSpec } from '../factory/geometry';
import { modelUrl, useMachineModel } from '../machines/shared';

type Vec3 = [number, number, number];

/** Cota superior de la acera donde caminan los peatones. */
const SIDEWALK_TOP = 0.06;

interface InstanceTransform {
  position: Vec3;
  rotation?: number;
}

function ModelInstance({
  file,
  position,
  rotation = 0,
}: {
  file: string;
  position: Vec3;
  rotation?: number;
}) {
  const model = useMachineModel(file);
  return <primitive object={model} position={position} rotation={[0, rotation, 0]} />;
}

function ModelInstances({
  file,
  transforms,
}: {
  file: string;
  transforms: readonly InstanceTransform[];
}) {
  const base = useMachineModel(file);
  const instances = useMemo(
    () => transforms.map((transform) => ({ object: base.clone(true), transform })),
    [base, transforms],
  );

  return (
    <>
      {instances.map(({ object, transform }, index) => (
        <primitive
          key={index}
          object={object}
          position={transform.position}
          rotation={[0, transform.rotation ?? 0, 0]}
        />
      ))}
    </>
  );
}

// ---------------------------------------------------------------------------
// Edificios, farolas y árboles
// ---------------------------------------------------------------------------

const BUILDINGS: ReadonlyArray<{ file: string; position: Vec3; rotation?: number }> = [
  // Manzana al otro lado de la calle frontal (izquierda).
  { file: 'city_building_a.glb', position: [-46, 0, 51.2] },
  { file: 'city_building_b.glb', position: [-32.4, 0, 50.8] },
  { file: 'city_building_c.glb', position: [-18.4, 0, 51.2] },
  // Edificio exento a la derecha de la plaza.
  { file: 'city_building_b.glb', position: [31.0, 0, 50.8] },
  // Manzana al otro lado de la calle lateral derecha (girada 90°).
  { file: 'city_building_a.glb', position: [63.5, 0, -40], rotation: Math.PI / 2 },
  { file: 'city_building_b.glb', position: [63.5, 0, -25], rotation: Math.PI / 2 },
  { file: 'city_building_c.glb', position: [63.5, 0, -10], rotation: Math.PI / 2 },
  { file: 'city_building_a.glb', position: [63.5, 0, 4], rotation: Math.PI / 2 },
  { file: 'city_building_b.glb', position: [63.5, 0, 19], rotation: Math.PI / 2 },
  { file: 'city_building_c.glb', position: [63.5, 0, 52], rotation: Math.PI / 2 },
];

const LAMPS: readonly InstanceTransform[] = [
  // Acera frente a la fábrica, borde de la calzada (brazo hacia +Z).
  ...[-54, -38, -22, -6, 10, 26, 40].map((x) => ({
    position: [x, SIDEWALK_TOP, 32.1] as Vec3,
    rotation: -Math.PI / 2,
  })),
  // Acera lejana de la calle frontal (brazo hacia -Z).
  ...[-50, -32, -14, 28, 40].map((x) => ({
    position: [x, SIDEWALK_TOP, 42.9] as Vec3,
    rotation: Math.PI / 2,
  })),
  // Acera junto al muro derecho, borde de la calzada (brazo hacia +X).
  ...[-40, -24, 10, 22, 46, 60].map((z) => ({
    position: [44.4, SIDEWALK_TOP, z] as Vec3,
    rotation: 0,
  })),
  // Acera lejana de la calle derecha (brazo hacia -X).
  ...[-44, -28, -12, 4, 20, 48, 62].map((z) => ({
    position: [54.6, SIDEWALK_TOP, z] as Vec3,
    rotation: Math.PI,
  })),
];

const TREES: readonly InstanceTransform[] = [
  // Acera ancha frente a la fábrica.
  ...[-56, -42, -28, -14, 2, 18, 34].map((x) => ({
    position: [x, SIDEWALK_TOP, 26.8] as Vec3,
  })),
  // Plaza central entre la fábrica y la manzana de enfrente.
  { position: [-6, SIDEWALK_TOP, 50] },
  { position: [4, SIDEWALK_TOP, 55.5] },
  { position: [14, SIDEWALK_TOP, 48.5] },
  { position: [20, SIDEWALK_TOP, 55.5] },
  { position: [-1, SIDEWALK_TOP, 59.5] },
  // Acera lejana de la calle frontal.
  ...[-52, -36, -20, -4, 36].map((x) => ({
    position: [x, SIDEWALK_TOP, 44.4] as Vec3,
  })),
  // Acera lejana de la calle derecha.
  ...[-36, -20, -4, 12, 28, 48, 62].map((z) => ({
    position: [56.2, SIDEWALK_TOP, z] as Vec3,
  })),
];

// ---------------------------------------------------------------------------
// Peatones
// ---------------------------------------------------------------------------

interface PedestrianDefinition {
  model: 'a' | 'b' | 'c';
  path: Vec3[];
  speed: number;
  offset: number;
}

const PEDESTRIANS: readonly PedestrianDefinition[] = [
  // Acera frente a la fábrica: ida y vuelta en ambos sentidos.
  { model: 'a', path: [[-48, 0, 29.4], [38, 0, 29.4]], speed: 1.35, offset: 0 },
  { model: 'c', path: [[38, 0, 29.4], [-48, 0, 29.4]], speed: 1.2, offset: 18 },
  // Acera lejana de la calle frontal.
  { model: 'b', path: [[-46, 0, 43.4], [8, 0, 43.4]], speed: 1.15, offset: 6 },
  // Acera lejana de la calle derecha.
  { model: 'b', path: [[55.2, 0, -38], [55.2, 0, 28]], speed: 1.3, offset: 14 },
  // Acera junto al muro derecho, junto al acceso al muelle.
  { model: 'c', path: [[43.4, 0, 8], [43.4, 0, 30]], speed: 1.1, offset: 3 },
];

interface PedestrianParts {
  armL?: Object3D;
  armR?: Object3D;
  forearmL?: Object3D;
  forearmR?: Object3D;
  thighL?: Object3D;
  thighR?: Object3D;
  shinL?: Object3D;
  shinR?: Object3D;
}

function collectPedestrianParts(root: Object3D): PedestrianParts {
  return {
    armL: root.getObjectByName('PedArmL') ?? undefined,
    armR: root.getObjectByName('PedArmR') ?? undefined,
    forearmL: root.getObjectByName('PedForearmL') ?? undefined,
    forearmR: root.getObjectByName('PedForearmR') ?? undefined,
    thighL: root.getObjectByName('PedThighL') ?? undefined,
    thighR: root.getObjectByName('PedThighR') ?? undefined,
    shinL: root.getObjectByName('PedShinL') ?? undefined,
    shinR: root.getObjectByName('PedShinR') ?? undefined,
  };
}

function dampRotation(
  object: Object3D | undefined,
  axis: 'x',
  target: number,
  dt: number,
): void {
  if (!object || dt <= 0) return;
  object.rotation[axis] = MathUtils.damp(object.rotation[axis], target, 10, dt);
}

function pathLength(points: Vec3[]): number {
  let total = 0;
  for (let index = 0; index < points.length - 1; index += 1) {
    const from = points[index]!;
    const to = points[index + 1]!;
    total += Math.hypot(to[0] - from[0], to[2] - from[2]);
  }
  return total;
}

/** Punto y rumbo a una distancia dada a lo largo de una polilínea. */
function pointAlong(points: Vec3[], distance: number): { x: number; z: number; heading: number } {
  let remaining = Math.max(0, distance);
  for (let index = 0; index < points.length - 1; index += 1) {
    const from = points[index]!;
    const to = points[index + 1]!;
    const dx = to[0] - from[0];
    const dz = to[2] - from[2];
    const length = Math.hypot(dx, dz);
    if (remaining <= length || index === points.length - 2) {
      const t = length > 0 ? Math.min(1, remaining / length) : 0;
      return {
        x: from[0] + dx * t,
        z: from[2] + dz * t,
        heading: Math.atan2(dx, dz),
      };
    }
    remaining -= length;
  }
  const last = points[points.length - 1]!;
  return { x: last[0], z: last[2], heading: 0 };
}

function normaliseAngle(angle: number): number {
  let result = angle;
  while (result > Math.PI) result -= Math.PI * 2;
  while (result < -Math.PI) result += Math.PI * 2;
  return result;
}

function PedestrianActor({
  definition,
  model,
}: {
  definition: PedestrianDefinition;
  model: Object3D;
}) {
  const { engine } = useSimulation();
  const group = useRef<Group>(null);
  const clone = useMemo(() => model.clone(true), [model]);
  const parts = useMemo(() => collectPedestrianParts(clone), [clone]);
  const total = useMemo(() => pathLength(definition.path), [definition.path]);
  const distance = useRef(definition.offset % Math.max(1, total * 2));
  const previousClock = useRef(engine.getClock());

  useFrame((_, frameDelta) => {
    if (!group.current) return;
    const clock = engine.getClock();
    const elapsed = clock - previousClock.current;
    previousClock.current = clock;
    // Los peatones se congelan cuando la simulación está en pausa.
    const dt = elapsed > 0 ? Math.min(frameDelta, elapsed) : 0;
    if (dt > 0) distance.current += definition.speed * dt;

    const cycleLength = Math.max(1, total * 2);
    const cycle = distance.current % cycleLength;
    const forward = cycle <= total;
    const along = forward ? cycle : cycleLength - cycle;
    const point = pointAlong(definition.path, along);
    const heading = point.heading + (forward ? 0 : Math.PI);

    const bob = Math.abs(Math.sin(cycle * 2.4)) * 0.025;
    group.current.position.set(point.x, SIDEWALK_TOP + bob, point.z);
    group.current.rotation.y +=
      normaliseAngle(heading - group.current.rotation.y) * Math.min(1, dt * 7);

    const walkPhase = cycle * 2.4;
    const swing = Math.sin(walkPhase);
    dampRotation(parts.thighL, 'x', swing * 0.52, dt);
    dampRotation(parts.thighR, 'x', -swing * 0.52, dt);
    dampRotation(parts.shinL, 'x', Math.max(0, swing) * 0.7, dt);
    dampRotation(parts.shinR, 'x', Math.max(0, -swing) * 0.7, dt);
    dampRotation(parts.armL, 'x', -swing * 0.42, dt);
    dampRotation(parts.armR, 'x', swing * 0.42, dt);
    dampRotation(parts.forearmL, 'x', -0.16 - Math.max(0, -swing) * 0.2, dt);
    dampRotation(parts.forearmR, 'x', -0.16 - Math.max(0, swing) * 0.2, dt);
  });

  return (
    <group ref={group} position={[definition.path[0]![0], SIDEWALK_TOP, definition.path[0]![2]]}>
      <primitive object={clone} />
    </group>
  );
}

// ---------------------------------------------------------------------------
// Calzadas, aceras y señalización
// ---------------------------------------------------------------------------

function buildRoads(): BoxSpec[] {
  return [
    // Calle frontal oeste (x -64..45) y este del cruce (x 54..72).
    { size: [109, 0.04, 9], position: [-9.5, -0.06, 37.5] },
    { size: [18, 0.04, 9], position: [63, -0.06, 37.5] },
    // Calle lateral derecha (x 45..54), de extremo a extremo.
    { size: [9, 0.04, 124], position: [49.5, -0.06, 10] },
  ];
}

function buildSidewalks(): BoxSpec[] {
  return [
    // Acera ancha frente a la fábrica.
    { size: [106, 0.16, 9], position: [-11, -0.02, 28.5] },
    // Aceras lejanas de la calle frontal.
    { size: [109, 0.16, 3], position: [-9.5, -0.02, 43.5] },
    { size: [15, 0.16, 3], position: [64.5, -0.02, 43.5] },
    // Acera lateral junto al muro derecho, cortada por el acceso al muelle.
    { size: [3, 0.16, 47], position: [43.5, -0.02, -28.5] },
    { size: [3, 0.16, 67], position: [43.5, -0.02, 38.5] },
    // Acera lejana de la calle derecha.
    { size: [3, 0.16, 124], position: [55.5, -0.02, 10] },
    // Acera lateral izquierda de la fábrica.
    { size: [3, 0.16, 49], position: [-43.5, -0.02, -0.5] },
  ];
}

function buildCurbs(): BoxSpec[] {
  return [
    { size: [109, 0.18, 0.18], position: [-9.5, -0.01, 32.95] },
    { size: [109, 0.18, 0.18], position: [-9.5, -0.01, 42.05] },
    { size: [15, 0.18, 0.18], position: [64.5, -0.01, 42.05] },
    { size: [0.18, 0.18, 47], position: [44.95, -0.01, -28.5] },
    { size: [0.18, 0.18, 67], position: [44.95, -0.01, 38.5] },
    { size: [0.18, 0.18, 124], position: [54.05, -0.01, 10] },
    { size: [0.18, 0.18, 49], position: [-42.05, -0.01, -0.5] },
  ];
}

function buildRoadMarkings(): BoxSpec[] {
  const specs: BoxSpec[] = [];
  const y = -0.033;

  // Línea discontinua central de la calle frontal (fuera del cruce).
  for (let x = -60; x <= 34; x += 5) {
    specs.push({ size: [2.4, 0.01, 0.18], position: [x, y, 37.5] });
  }
  for (let x = 63; x <= 70; x += 5) {
    specs.push({ size: [2.4, 0.01, 0.18], position: [x, y, 37.5] });
  }
  // Línea discontinua central de la calle derecha (fuera del cruce).
  for (let z = -49; z <= 26; z += 5) {
    specs.push({ size: [0.18, 0.01, 2.4], position: [49.5, y, z] });
  }
  for (let z = 48; z <= 68; z += 5) {
    specs.push({ size: [0.18, 0.01, 2.4], position: [49.5, y, z] });
  }

  // Pasos de cebra en los cuatro lados del cruce.
  for (let index = 0; index < 8; index += 1) {
    const z = 33.7 + index * 1.06;
    specs.push({ size: [2.8, 0.01, 0.55], position: [40.0, y, z] });
    specs.push({ size: [2.8, 0.01, 0.55], position: [58.4, y, z] });

    const x = 45.6 + index * 1.06;
    specs.push({ size: [0.55, 0.01, 2.8], position: [x, y, 30.3] });
    specs.push({ size: [0.55, 0.01, 2.8], position: [x, y, 44.6] });
  }

  return specs;
}

export function City() {
  const roads = useMemo(() => mergedBoxes(buildRoads(), 'calzadas'), []);
  const sidewalks = useMemo(() => mergedBoxes(buildSidewalks(), 'aceras'), []);
  const curbs = useMemo(() => mergedBoxes(buildCurbs(), 'bordillos'), []);
  const markings = useMemo(() => mergedBoxes(buildRoadMarkings(), 'señalización'), []);

  const pedestrianModels = {
    a: useGLTF(modelUrl('pedestrian_a.glb')).scene,
    b: useGLTF(modelUrl('pedestrian_b.glb')).scene,
    c: useGLTF(modelUrl('pedestrian_c.glb')).scene,
  };

  return (
    <group>
      {/* Terreno exterior base bajo calles, aceras y edificios. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[5, -0.085, 10]} receiveShadow>
        <planeGeometry args={[230, 220]} />
        <meshStandardMaterial color="#20272d" roughness={0.95} metalness={0.02} />
      </mesh>

      <mesh geometry={roads} receiveShadow>
        <meshStandardMaterial color="#2b3036" roughness={0.92} metalness={0.03} />
      </mesh>

      <mesh geometry={sidewalks} receiveShadow castShadow>
        <meshStandardMaterial color="#8c9294" roughness={0.86} metalness={0.02} />
      </mesh>

      <mesh geometry={curbs} receiveShadow>
        <meshStandardMaterial color="#aab0b3" roughness={0.8} metalness={0.02} />
      </mesh>

      <mesh geometry={markings} receiveShadow>
        <meshStandardMaterial color="#d3d8dc" roughness={0.72} metalness={0.02} />
      </mesh>

      {/* Rampa de acceso al muelle entre la acera y la calzada. */}
      <mesh position={[43.5, -0.04, 0]} receiveShadow>
        <boxGeometry args={[3, 0.06, 10]} />
        <meshStandardMaterial color="#777d80" roughness={0.86} metalness={0.03} />
      </mesh>

      {BUILDINGS.map((building, index) => (
        <ModelInstance
          key={`${building.file}-${index}`}
          file={building.file}
          position={building.position}
          rotation={building.rotation}
        />
      ))}
      <ModelInstances file="street_lamp.glb" transforms={LAMPS} />
      <ModelInstances file="tree.glb" transforms={TREES} />

      {PEDESTRIANS.map((definition, index) => (
        <PedestrianActor
          key={index}
          definition={definition}
          model={pedestrianModels[definition.model]}
        />
      ))}
    </group>
  );
}
