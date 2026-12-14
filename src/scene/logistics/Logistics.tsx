/**
 * Cadena logística 3D: empaquetadora, palé de cajas, montacargas y camión.
 *
 * Toda la animación se deriva del estado del motor (cabezal que baja cuando
 * empaqueta, barra que sella, caja que viaja al palé, cajas que se apilan,
 * montacargas que retira el palé y camión que entra cuando hay uno en muelle).
 */
import { Html, useGLTF } from '@react-three/drei';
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
const TRUCK_DOCK = POSITIONS.truck.x;
const TRUCK_PARK = POSITIONS.truck.x + 7.5;

/** Alturas de trabajo de las piezas animables del modelo. */
const HEAD_REST = 1.8;
const HEAD_WORK = 1.36;
const SEAL_REST = 1.5;
const SEAL_WORK = 1.28;

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Avanza las animaciones visuales solo cuando avanza el reloj simulado. */
function useVisualDelta(engine: ReturnType<typeof useSimulation>['engine']) {
  const previous = useRef(engine.getClock());
  return (delta: number) => {
    const clock = engine.getClock();
    const elapsed = clock - previous.current;
    previous.current = clock;
    return elapsed > 0 ? Math.min(delta, elapsed) : 0;
  };
}

/** Caja abierta y representación del contenido durante el llenado. */
function OpenCarton() {
  const { engine } = useSimulation();
  const bottles = useRef<Group>(null);
  useFrame(() => {
    if (!bottles.current) return;
    const visual = engine.getPackagingVisual();
    const completed = Math.max(0, visual.openBoxBottles - (visual.packing ? 1 : 0));
    const count = visual.bottlesPerBox <= 12 ? completed : Math.ceil(completed / visual.bottlesPerBox * 12);
    bottles.current.children.forEach((child, index) => { child.visible = index < count; });
  });
  return (
    <group position={[0.15, 1.04, 0]}>
      <group ref={bottles}>
        {Array.from({ length: 12 }, (_, index) => (
          <group key={index} position={[(index % 4 - 1.5) * 0.14, 0.05, (Math.floor(index / 4) - 1) * 0.12]} visible={false}>
            <mesh position={[0, 0.105, 0]} castShadow><cylinderGeometry args={[0.045, 0.05, 0.21, 12]} /><meshStandardMaterial color="#e8f1ee" roughness={0.35} /></mesh>
            <mesh position={[0, 0.225, 0]}><cylinderGeometry args={[0.022, 0.04, 0.035, 12]} /><meshStandardMaterial color="#e8f1ee" /></mesh>
          </group>
        ))}
      </group>
    </group>
  );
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
  const bottleInHead = useRef<Group>(null);
  const packingStart = useRef(0);
  const wasPacking = useRef(false);
  const flyingSlot = useRef(0);
  const statusText = useRef<HTMLSpanElement>(null);

  const pickPhase = useRef<'up' | 'down' | 'hold'>('up');
  const pickTime = useRef(0);
  const lastPacked = useRef(0);
  const lastBoxes = useRef(0);
  const flyTime = useRef(1);
  const visualDelta = useVisualDelta(engine);

  useFrame((_, frameDelta) => {
    const delta = visualDelta(frameDelta);
    const visual = engine.getPackagingVisual();

    if (visual.boxesProduced < lastBoxes.current) {
      lastBoxes.current = visual.boxesProduced;
      lastPacked.current = 0;
      flyTime.current = 1;
    }

    if (visual.packing && !wasPacking.current) packingStart.current = engine.getClock();
    wasPacking.current = visual.packing;
    if (bottleInHead.current) {
      const progress = MathUtils.clamp((engine.getClock() - packingStart.current) / Math.max(0.1, engine.getParams().packingTimePerBottle), 0, 1);
      bottleInHead.current.visible = visual.packing;
      bottleInHead.current.position.x = lerp(-0.8, 0.15, MathUtils.smoothstep(progress, 0, 1));
      bottleInHead.current.position.y = 1.07 + Math.sin(progress * Math.PI) * 0.32;
    }
    if (statusText.current) {
      const action = visual.sealing ? 'Sellando caja' : visual.packing ? 'Colocando envase' : 'En espera';
      statusText.current.textContent = `${action} · ${visual.openBoxBottles}/${visual.bottlesPerBox} envases`;
    }

    // Ciclo del cabezal: baja, sujeta y sube con cada botella.
    const currentPacked = visual.openBoxBottles + visual.boxesInPallet * visual.bottlesPerBox;
    if (currentPacked !== lastPacked.current) {
      if (visual.packing) packingStart.current = engine.getClock();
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
      flyingSlot.current = Math.max(0, visual.boxesInPallet - 1) % MAX_CARTONS;
    }
    flyTime.current = Math.min(1, flyTime.current + delta * 1.5);
    if (flyingCarton.current) {
      const t = flyTime.current;
      const onBelt = Math.min(t / 0.45, 1);
      const toPallet = Math.max(0, (t - 0.45) / 0.55);
      const slot = flyingSlot.current;
      const col = slot % COLS;
      const row = Math.floor((slot % (COLS * ROWS)) / COLS);
      const targetX = 2.9 + (col - (COLS - 1) / 2) * 0.62;
      const targetZ = (row - (ROWS - 1) / 2) * 0.44;
      flyingCarton.current.position.x = lerp(0.3, 2.1, onBelt) + (targetX - 2.1) * toPallet;
      flyingCarton.current.position.z = targetZ * toPallet;
      flyingCarton.current.position.y = lerp(1.06, 0.2 + Math.floor(slot / (COLS * ROWS)) * 0.42, toPallet) + Math.sin(toPallet * Math.PI) * 0.3;
      flyingCarton.current.visible = t < 1;
    }

    if (cartonGroup.current) {
      const visible = Math.min(visual.boxesInPallet, MAX_CARTONS);
      cartonGroup.current.children.forEach((child, index) => {
        child.visible = index < visible && !(flyTime.current < 1 && index === flyingSlot.current && visible <= MAX_CARTONS);
      });
    }
  });

  return (
    <group position={[POSITIONS.packaging.x, 0, 0]}>
      <primitive object={model} />
      <OpenCarton />
      <group ref={bottleInHead} visible={false}>
        <mesh position={[0, 0.18, 0]} castShadow><cylinderGeometry args={[0.07, 0.08, 0.36, 16]} /><meshStandardMaterial color="#e6ece8" roughness={0.3} /></mesh>
        <mesh position={[0, 0.38, 0]} castShadow><cylinderGeometry args={[0.03, 0.06, 0.06, 16]} /><meshStandardMaterial color="#e6ece8" roughness={0.3} /></mesh>
      </group>
      <Html position={[0, 3.5, 0]} center distanceFactor={10} zIndexRange={[20, 0]}><div className="scene-label"><span className="scene-label__stage">Proceso 4 · Empaque</span><span className="scene-label__name">Llenado y sellado</span><span ref={statusText} className="scene-label__status">En espera</span></div></Html>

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
  const load = useRef<Group>(null);
  const visualDelta = useVisualDelta(engine);

  useFrame((_, frameDelta) => {
    const delta = visualDelta(frameDelta);
    if (!group.current) return;
    const visual = engine.getLogisticsVisual();

    if (visual.palletsProduced < lastPallets.current) {
      lastPallets.current = visual.palletsProduced;
      trip.current = null;
    }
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
        heading = Math.atan2(-(FORKLIFT_PICK[2] - FORKLIFT_IDLE[2]), FORKLIFT_PICK[0] - FORKLIFT_IDLE[0]);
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
        heading = Math.atan2(-(FORKLIFT_DROP[2] - FORKLIFT_PICK[2]), FORKLIFT_DROP[0] - FORKLIFT_PICK[0]);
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
        heading = Math.atan2(-(FORKLIFT_IDLE[2] - FORKLIFT_DROP[2]), FORKLIFT_IDLE[0] - FORKLIFT_DROP[0]);
        forkLift = 1 - Math.min(1, t * 2);
        if (t >= 1) trip.current = null;
      }
    }

    group.current.position.x = MathUtils.damp(group.current.position.x, target[0], 6, delta);
    group.current.position.z = MathUtils.damp(group.current.position.z, target[2], 6, delta);
    group.current.rotation.y = MathUtils.damp(group.current.rotation.y, heading, 5, delta);
    if (forks) forks.position.y = MathUtils.damp(forks.position.y, 0.12 + forkLift * 0.55, 5, delta);
    if (load.current) {
      load.current.visible = state?.phase === 1;
      load.current.position.y = 0.13 + forkLift * 0.55;
    }
  });

  return (
    <group ref={group} position={FORKLIFT_IDLE} rotation={[0, -Math.PI / 2, 0]}>
      <primitive object={model} />
      <group ref={load} position={[1.65, 0.13, 0]} visible={false}>
        <WoodenPallet />
        {[0, 1].flatMap((layer) => [-0.3, 0.3].map((x) => <mesh key={`${layer}-${x}`} position={[x, 0.4 + layer * 0.4, 0]} castShadow><boxGeometry args={[0.58, 0.39, 0.82]} /><meshStandardMaterial color="#b78953" /></mesh>))}
      </group>
    </group>
  );
}

/** Camión de despacho: representa la llegada, carga registrada y salida. */
export function TruckActor() {
  const { engine } = useSimulation();
  const { scene } = useGLTF(modelUrl('truck.glb'));
  const model = useMemo(() => scene.clone(true), [scene]);
  const group = useRef<Group>(null);
  const label = useRef<HTMLSpanElement>(null);
  const visualDelta = useVisualDelta(engine);
  const animation = useRef({ phase: 'espera' as 'espera' | 'llegada' | 'muelle' | 'salida', time: 0, atDock: false, depart: false, loaded: 0, clock: 0 });

  useFrame((_, frameDelta) => {
    const delta = visualDelta(frameDelta);
    if (!group.current) return;
    const visual = engine.getLogisticsVisual();
    const state = animation.current;
    const clock = engine.getClock();
    if (clock < state.clock) {
      state.phase = 'espera';
      state.time = 0;
      state.atDock = false;
      state.depart = false;
      state.loaded = 0;
      group.current.position.x = TRUCK_PARK;
    }
    state.clock = clock;
    if (visual.truckAtDock && !state.atDock) {
      state.phase = 'llegada';
      state.time = 0;
      state.depart = false;
      state.loaded = 0;
    }
    if (visual.truckAtDock) state.loaded = visual.truckLoaded;
    if (!visual.truckAtDock && state.atDock) state.depart = true;
    state.atDock = visual.truckAtDock;
    state.time += delta;

    if (state.phase === 'llegada') {
      const t = Math.min(1, state.time / 0.5);
      group.current.position.x = lerp(TRUCK_PARK, TRUCK_DOCK, MathUtils.smoothstep(t, 0, 1));
      if (t >= 1) { state.phase = 'muelle'; state.time = 0; }
    } else if (state.phase === 'muelle' && state.depart && state.time >= (state.loaded > 0 ? 6 : 1)) {
      state.phase = 'salida';
      state.time = 0;
    } else if (state.phase === 'salida') {
      const t = Math.min(1, state.time / 3);
      group.current.position.x = lerp(TRUCK_DOCK, TRUCK_PARK, MathUtils.smoothstep(t, 0, 1));
      if (t >= 1) { state.phase = 'espera'; state.time = 0; }
    }
    if (label.current) {
      const status = state.phase === 'llegada' ? 'Llegando' : state.phase === 'muelle' ? 'En el muelle' : state.phase === 'salida' ? 'En salida' : 'En espera';
      label.current.textContent = `${status} · ${state.loaded} palés cargados`;
    }
  });

  return (
    <group ref={group} position={[TRUCK_PARK, 0, 0]}>
      <primitive object={model} />
      <Html position={[0, 4.2, 0]} center distanceFactor={18} zIndexRange={[20, 0]}>
        <div className="scene-label"><span className="scene-label__stage">Despacho</span><span className="scene-label__name">Camión de paquetes</span><span ref={label} className="scene-label__status">En espera · 0 palés cargados</span></div>
      </Html>
    </group>
  );
}
