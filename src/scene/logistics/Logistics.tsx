/**
 * Cadena logística 3D: empaquetadora, palé de cajas, montacargas y camión.
 *
 * Toda la animación se deriva del estado del motor (cabezal que baja cuando
 * empaqueta, barra que sella, caja que viaja al palé, cajas que se apilan,
 * montacargas que retira el palé y camión que entra cuando hay uno en muelle).
 */
import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { Group, MathUtils } from 'three';
import { useSimulation } from '../../hooks/useSimulation';
import { POSITIONS } from '../layout';
import { modelUrl } from '../machines/shared';

/** Cajas por capa en el palé (2 × 2) y capas máximas. */
const COLS = 2;
const ROWS = 2;
const LAYERS = 3;
const MAX_CARTONS = COLS * ROWS * LAYERS;

/** Posiciones del montacargas y del camión. */
const FORKLIFT_IDLE: [number, number, number] = [13.5, 0, 6.4];
const FORKLIFT_PICK: [number, number, number] = [6.9, 0, 0.6];
const FORKLIFT_DROP: [number, number, number] = [13.5, 0, -3.6];
const TRUCK_DOCK = 25.5;
const TRUCK_PARK = 44;

/** Alturas de trabajo de las piezas animables del modelo. */
const HEAD_REST = 1.8;
const HEAD_WORK = 1.36;
const SEAL_REST = 1.5;
const SEAL_WORK = 1.28;

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Palé de madera construido en código, con proporciones industriales. */
function WoodenPallet() {
  return (
    <group>
      {[-0.35, 0, 0.35].map((x) => (
        <mesh key={`block-${x}`} position={[0, 0.05, x]} castShadow receiveShadow>
          <boxGeometry args={[1.2, 0.1, 0.14]} />
          <meshStandardMaterial color="#7a5a33" roughness={0.9} />
        </mesh>
      ))}
      {[-0.45, -0.15, 0.15, 0.45].map((x) => (
        <mesh key={`slat-${x}`} position={[x, 0.14, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.16, 0.05, 1.05]} />
          <meshStandardMaterial color="#8a6a3f" roughness={0.85} />
        </mesh>
      ))}
      {[-0.45, 0, 0.45].map((z) => (
        <mesh key={`deck-${z}`} position={[0, 0.18, z]} castShadow receiveShadow>
          <boxGeometry args={[1.2, 0.03, 0.3]} />
          <meshStandardMaterial color="#96754a" roughness={0.85} />
        </mesh>
      ))}
    </group>
  );
}

/** Empaquetadora: cabezal, sellado, cinta de salida y palé con cajas. */
export function PackagingStation() {
  const { engine } = useSimulation();
  const { scene } = useGLTF(modelUrl('packer.glb'));
  const model = useMemo(() => scene.clone(true), [scene]);
  const carton = useGLTF(modelUrl('carton.glb')).scene;

  const head = useMemo(() => model.getObjectByName('PackHead'), [model]);
  const seal = useMemo(() => model.getObjectByName('SealBar'), [model]);
  const cartons = useMemo(
    () => Array.from({ length: MAX_CARTONS }, () => carton.clone(true)),
    [carton],
  );
  const flyingModel = useMemo(() => carton.clone(true), [carton]);

  const cartonGroup = useRef<Group>(null);
  const flyingCarton = useRef<Group>(null);

  const pickPhase = useRef<'up' | 'down' | 'hold'>('up');
  const pickTime = useRef(0);
  const lastPacked = useRef(0);
  const lastBoxes = useRef(0);
  const flyTime = useRef(1);

  useFrame((_, delta) => {
    const visual = engine.getPackagingVisual();

    // Ciclo del cabezal: baja, sujeta y sube con cada botella.
    const currentPacked = visual.openBoxBottles + visual.boxesInPallet * visual.bottlesPerBox;
    if (currentPacked !== lastPacked.current) {
      lastPacked.current = currentPacked;
      pickPhase.current = 'down';
      pickTime.current = 0;
    }

    if (head) {
      pickTime.current += delta;
      let target = HEAD_REST;
      if (visual.packing) {
        if (pickPhase.current === 'down') {
          target = HEAD_WORK;
          if (pickTime.current > 0.32) {
            pickPhase.current = 'hold';
            pickTime.current = 0;
          }
        } else if (pickPhase.current === 'hold') {
          target = HEAD_WORK;
          if (pickTime.current > 0.26) {
            pickPhase.current = 'up';
            pickTime.current = 0;
          }
        }
      }
      const speed = visual.packing && pickPhase.current === 'down' ? 16 : 7;
      head.position.y = MathUtils.damp(head.position.y, target, speed, delta);
    }

    if (seal) {
      const target = visual.sealing ? SEAL_WORK : SEAL_REST;
      seal.position.y = MathUtils.damp(seal.position.y, target, 9, delta);
    }

    // Caja recién sellada: recorre la cinta de salida y sube al palé.
    if (visual.boxesProduced > lastBoxes.current) {
      lastBoxes.current = visual.boxesProduced;
      flyTime.current = 0;
    }
    flyTime.current = Math.min(1, flyTime.current + delta * 1.5);
    if (flyingCarton.current) {
      const t = flyTime.current;
      const onBelt = Math.min(t / 0.45, 1);
      const toPallet = Math.max(0, (t - 0.45) / 0.55);
      const slot = visual.boxesInPallet % MAX_CARTONS;
      flyingCarton.current.position.x = lerp(1.7, 2.9, onBelt) + toPallet * 0.2;
      flyingCarton.current.position.y = lerp(1.06, 0.22 + slot * 0.42, toPallet);
      flyingCarton.current.visible = t < 1;
    }

    if (cartonGroup.current) {
      const visible = Math.min(visual.boxesInPallet, MAX_CARTONS);
      cartonGroup.current.children.forEach((child, index) => {
        child.visible = index < visible;
      });
    }
  });

  return (
    <group position={[POSITIONS.packaging.x, 0, 0]}>
      <primitive object={model} />

      {/* Palé de salida con las cajas apiladas ordenadamente. */}
      <group position={[2.9, 0, 0]}>
        <WoodenPallet />
        <group ref={cartonGroup} position={[0, 0.2, 0]}>
          {cartons.map((object, index) => {
            const layer = Math.floor(index / (COLS * ROWS));
            const cell = index % (COLS * ROWS);
            const col = cell % COLS;
            const row = Math.floor(cell / COLS);
            return (
              <group
                key={index}
                position={[
                  (col - (COLS - 1) / 2) * 0.62,
                  layer * 0.42,
                  (row - (ROWS - 1) / 2) * 0.44,
                ]}
              >
                <primitive object={object} />
              </group>
            );
          })}
        </group>
      </group>

      {/* Caja en tránsito desde la máquina hasta el palé. */}
      <group ref={flyingCarton} visible={false}>
        <primitive object={flyingModel} />
      </group>
    </group>
  );
}

/** Montacargas que retira el palé completo y lo lleva a las estanterías. */
export function ForkliftActor() {
  const { engine } = useSimulation();
  const { scene } = useGLTF(modelUrl('forklift.glb'));
  const model = useMemo(() => scene.clone(true), [scene]);
  const forks = useMemo(() => model.getObjectByName('ForkliftForks'), [model]);
  const group = useRef<Group>(null);
  const lastPallets = useRef(0);
  const trip = useRef<{ phase: number; time: number } | null>(null);

  useFrame((_, delta) => {
    if (!group.current) return;
    const visual = engine.getLogisticsVisual();

    if (visual.palletsProduced > lastPallets.current) {
      lastPallets.current = visual.palletsProduced;
      trip.current = { phase: 0, time: 0 };
    }

    let target: [number, number, number] = FORKLIFT_IDLE;
    let forkLift = 0;
    let heading = -Math.PI / 2;

    const state = trip.current;
    if (state) {
      state.time += delta;
      if (state.phase === 0) {
        const t = Math.min(1, state.time / 2.5);
        target = [
          lerp(FORKLIFT_IDLE[0], FORKLIFT_PICK[0], t),
          0,
          lerp(FORKLIFT_IDLE[2], FORKLIFT_PICK[2], t),
        ];
        heading = Math.atan2(FORKLIFT_PICK[0] - FORKLIFT_IDLE[0], FORKLIFT_PICK[2] - FORKLIFT_IDLE[2]);
        if (t >= 1) {
          state.phase = 1;
          state.time = 0;
        }
      } else if (state.phase === 1) {
        const t = Math.min(1, state.time / 3);
        target = [
          lerp(FORKLIFT_PICK[0], FORKLIFT_DROP[0], t),
          0,
          lerp(FORKLIFT_PICK[2], FORKLIFT_DROP[2], t),
        ];
        heading = Math.atan2(FORKLIFT_DROP[0] - FORKLIFT_PICK[0], FORKLIFT_DROP[2] - FORKLIFT_PICK[2]);
        forkLift = t < 0.2 ? t / 0.2 : 1;
        if (t >= 1) {
          state.phase = 2;
          state.time = 0;
        }
      } else {
        const t = Math.min(1, state.time / 2.5);
        target = [
          lerp(FORKLIFT_DROP[0], FORKLIFT_IDLE[0], t),
          0,
          lerp(FORKLIFT_DROP[2], FORKLIFT_IDLE[2], t),
        ];
        heading = Math.atan2(FORKLIFT_IDLE[0] - FORKLIFT_DROP[0], FORKLIFT_IDLE[2] - FORKLIFT_DROP[2]);
        forkLift = 1 - Math.min(1, t * 2);
        if (t >= 1) trip.current = null;
      }
    }

    group.current.position.x = MathUtils.damp(group.current.position.x, target[0], 6, delta);
    group.current.position.z = MathUtils.damp(group.current.position.z, target[2], 6, delta);
    group.current.rotation.y = MathUtils.damp(group.current.rotation.y, heading, 5, delta);
    if (forks) forks.position.y = MathUtils.damp(forks.position.y, 0.12 + forkLift * 0.55, 5, delta);
  });

  return (
    <group ref={group} position={FORKLIFT_IDLE} rotation={[0, -Math.PI / 2, 0]}>
      <primitive object={model} />
    </group>
  );
}

/** Camión que entra al muelle, se carga y sale. */
export function TruckActor() {
  const { engine } = useSimulation();
  const { scene } = useGLTF(modelUrl('truck.glb'));
  const model = useMemo(() => scene.clone(true), [scene]);
  const group = useRef<Group>(null);

  useFrame((_, delta) => {
    if (!group.current) return;
    const visual = engine.getLogisticsVisual();
    const target = visual.truckAtDock ? TRUCK_DOCK : TRUCK_PARK;
    group.current.position.x = MathUtils.damp(group.current.position.x, target, 1.6, delta);
  });

  return (
    <group ref={group} position={[TRUCK_PARK, 0, 0]}>
      <primitive object={model} />
    </group>
  );
}
