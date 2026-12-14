/**
 * Nave industrial: cerramiento, pórticos, ventanas y luminarias.
 *
 * Se modela como un corte arquitectónico: el frente queda abierto para que
 * la cámara pueda observar el interior, mientras el fondo y los laterales
 * cierran el espacio. Toda la estructura se genera fusionada por material
 * para mantener el número de llamadas de dibujado bajo.
 */
import { useGLTF } from '@react-three/drei';
import { useMemo } from 'react';
import { DoubleSide } from 'three';
import { FACTORY, STRUCTURE } from '../layout';
import { mergedBoxes, trussSpecs } from './geometry';
import type { BoxSpec } from './geometry';
import { modelUrl } from '../machines/shared';

const HALF_W = FACTORY.width / 2;
const HALF_D = FACTORY.depth / 2;
const WALL_H = FACTORY.height;
const SKIRT_H = 1.5;
const WALL_T = 0.35;

const COLUMN_X = STRUCTURE.columnPositions;

/** Muro macizo con zócalo oscuro: dos prismas fusionados. */
function wallGeometry(
  length: number,
  axis: 'x' | 'z',
  position: [number, number, number],
  segments: Array<{ from: number; to: number }>,
): { wall: BoxSpec[]; skirt: BoxSpec[] } {
  const wall: BoxSpec[] = [];
  const skirt: BoxSpec[] = [];

  for (const segment of segments) {
    const span = segment.to - segment.from;
    const center = (segment.from + segment.to) / 2;
    if (span <= 0) continue;

    if (axis === 'x') {
      wall.push({ size: [span, WALL_H, WALL_T], position: [center, WALL_H / 2, position[2]] });
      skirt.push({ size: [span, SKIRT_H, WALL_T + 0.04], position: [center, SKIRT_H / 2, position[2]] });
    } else {
      wall.push({ size: [WALL_T, WALL_H, span], position: [position[0], WALL_H / 2, center] });
      skirt.push({ size: [WALL_T + 0.04, SKIRT_H, span], position: [position[0], SKIRT_H / 2, center] });
    }
  }

  void length;
  return { wall, skirt };
}

export function BuildingShell() {
  const geometry = useMemo(() => {
    const wallSpecs: BoxSpec[] = [];
    const skirtSpecs: BoxSpec[] = [];

    // Muro de fondo y lateral izquierdo, completos.
    const back = wallGeometry(FACTORY.width, 'x', [0, 0, -HALF_D + WALL_T / 2], [
      { from: -HALF_W, to: HALF_W },
    ]);
    const left = wallGeometry(FACTORY.depth, 'z', [-HALF_W + WALL_T / 2, 0, 0], [
      { from: -HALF_D, to: HALF_D },
    ]);

    // Muro derecho con hueco de muelle de 8 m.
    const right = wallGeometry(FACTORY.depth, 'z', [HALF_W - WALL_T / 2, 0, 0], [
      { from: -HALF_D, to: -4 },
      { from: 4, to: HALF_D },
    ]);

    // Dintel sobre el hueco del muelle.
    const lintel: BoxSpec[] = [
      { size: [WALL_T, WALL_H - 6.2, 8], position: [HALF_W - WALL_T / 2, 6.2 + (WALL_H - 6.2) / 2, 0] },
    ];

    // Parapeto bajo en el frente abierto.
    const curb: BoxSpec[] = [
      { size: [FACTORY.width, 1.1, WALL_T], position: [0, 0.55, HALF_D - WALL_T / 2] },
    ];

    wallSpecs.push(...back.wall, ...left.wall, ...right.wall, ...lintel, ...curb);
    skirtSpecs.push(...back.skirt, ...left.skirt, ...right.skirt);
    skirtSpecs.push({ size: [FACTORY.width, 1.1, WALL_T + 0.04], position: [0, 0.55, HALF_D - WALL_T / 2] });

    return {
      wall: mergedBoxes(wallSpecs),
      skirt: mergedBoxes(skirtSpecs),
    };
  }, []);

  return (
    <group>
      <mesh geometry={geometry.wall} receiveShadow castShadow>
        <meshStandardMaterial color="#d3d7da" roughness={0.92} metalness={0.02} side={DoubleSide} />
      </mesh>
      <mesh geometry={geometry.skirt} receiveShadow>
        <meshStandardMaterial color="#2f4257" roughness={0.75} metalness={0.15} />
      </mesh>
    </group>
  );
}

interface ColumnProps {
  positions: Array<[number, number]>;
}

/** Pórticos: columnas metálicas y cerchas de cubierta. */
export function SteelFrame({ positions }: ColumnProps) {
  const geometry = useMemo(() => {
    const columns: BoxSpec[] = [];
    for (const [x, z] of positions) {
      columns.push({ size: [0.42, STRUCTURE.roofY, 0.42], position: [x, STRUCTURE.roofY / 2, z] });
      columns.push({ size: [0.9, 0.25, 0.9], position: [x, 0.12, z] });
      columns.push({ size: [0.62, 0.12, 0.62], position: [x, STRUCTURE.roofY - 0.35, z] });
    }
    return mergedBoxes(columns);
  }, [positions]);

  const trusses = useMemo(() => {
    const specs: BoxSpec[] = [];
    for (const x of COLUMN_X) {
      specs.push(...trussSpecs(x, FACTORY.depth - 1.2, STRUCTURE.roofY - 0.1, 12));
    }
    return mergedBoxes(specs);
  }, []);

  // Correas longitudinales que unen las cerchas.
  const purlins = useMemo(() => {
    const specs: BoxSpec[] = [];
    for (const z of STRUCTURE.frameZ) {
      specs.push({ size: [FACTORY.width - 2, 0.14, 0.14], position: [0, STRUCTURE.roofY + 0.8, z] });
    }
    return mergedBoxes(specs);
  }, []);

  return (
    <group>
      <mesh geometry={geometry} castShadow receiveShadow>
        <meshStandardMaterial color="#5d6b7a" roughness={0.55} metalness={0.75} />
      </mesh>
      <mesh geometry={trusses} castShadow>
        <meshStandardMaterial color="#6f7d8c" roughness={0.5} metalness={0.8} />
      </mesh>
      <mesh geometry={purlins} castShadow>
        <meshStandardMaterial color="#5d6b7a" roughness={0.6} metalness={0.7} />
      </mesh>
    </group>
  );
}

/** Ventanas industriales: paños luminosos con marco metálico. */
export function IndustrialWindows() {
  const { panes, frames } = useMemo(() => {
    const paneSpecs: BoxSpec[] = [];
    const frameSpecs: BoxSpec[] = [];
    const sill = STRUCTURE.windowSillY;
    const height = STRUCTURE.windowHeight;

    const addPane = (spec: BoxSpec, frame: BoxSpec[]) => {
      paneSpecs.push(spec);
      frame.push(...frame);
    };

    // Ventanas del muro de fondo.
    for (let x = -HALF_W + 4; x < HALF_W - 2; x += 4.2) {
      addPane({ size: [3.4, height, 0.08], position: [x, sill + height / 2, -HALF_D + 0.2] }, [
        { size: [3.7, height + 0.3, 0.16], position: [x, sill + height / 2, -HALF_D + 0.12] },
      ]);
    }

    // Ventanas del muro izquierdo, giradas.
    for (let z = -HALF_D + 5; z < HALF_D - 4; z += 4.2) {
      addPane({ size: [0.08, height, 3.4], position: [-HALF_W + 0.2, sill + height / 2, z] }, [
        { size: [0.16, height + 0.3, 3.7], position: [-HALF_W + 0.12, sill + height / 2, z] },
      ]);
    }

    return { panes: mergedBoxes(paneSpecs), frames: mergedBoxes(frameSpecs) };
  }, []);

  return (
    <group>
      <mesh geometry={frames}>
        <meshStandardMaterial color="#3d4954" roughness={0.6} metalness={0.5} />
      </mesh>
      <mesh geometry={panes}>
        <meshStandardMaterial
          color="#cfe6f7"
          emissive="#dbeafe"
          emissiveIntensity={0.85}
          roughness={0.15}
          metalness={0.1}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}

/** Luminarias de alta bahía repartidas por la nave. */
export function HighBayLights() {
  const { scene } = useGLTF(modelUrl('lamp.glb'));
  const lamp = useMemo(() => scene.clone(true), [scene]);

  const positions = useMemo(() => {
    const result: Array<[number, number, number]> = [];
    for (const x of [-36, -28, -20, -12, -4, 4, 12, 20, 28, 36]) {
      for (const z of [-17, -5, 7, 19]) {
        result.push([x, 8.8, z]);
      }
    }
    return result;
  }, []);

  return (
    <group>
      {positions.map((position) => (
        <primitive key={position.join('-')} object={lamp.clone(true)} position={position} />
      ))}
    </group>
  );
}
