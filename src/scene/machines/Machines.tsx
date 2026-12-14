/**
 * Máquinas de la planta 3D.
 *
 * Cada máquina carga su modelo GLB generado con Blender y anima sus piezas
 * móviles leyendo el estado real del motor de simulación en cada fotograma.
 * Ningún componente inventa estados ni tiempos: todo proviene del motor.
 */
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { MathUtils, type Group, type Mesh } from 'three';
import { useSimulation } from '../../hooks/useSimulation';
import { MACHINES } from '../../simulation/machines/definitions';
import type { MachineId } from '../../types/simulation';
import { POSITIONS } from '../layout';
import {
  MachineLabel,
  SelectableGroup,
  StatusBeacon,
  useMachineModel,
} from './shared';

/** Altura de la etiqueta flotante sobre cada máquina. */
const LABEL_HEIGHT = 3.5;

function useMachineStatus(id: MachineId) {
  const { snapshot } = useSimulation();
  return snapshot.machines.find((machine) => machine.id === id)?.status ?? 'detenida';
}

function useSelection(id: MachineId) {
  const { selectedMachine, selectMachine } = useSimulation();
  return { selected: selectedMachine === id, selectMachine };
}

// ---------------------------------------------------------------------------
// Proceso 1: silo y extrusora
// ---------------------------------------------------------------------------

export function SiloStation() {
  const model = useMachineModel('silo.glb');
  return <primitive object={model} position={[POSITIONS.silo.x, 0, POSITIONS.silo.z]} />;
}

export function ExtruderStation() {
  const { engine } = useSimulation();
  const status = useMachineStatus('extrusora');
  const { selected, selectMachine } = useSelection('extrusora');
  const model = useMachineModel('extruder.glb');
  const parison = useMemo(() => model.getObjectByName('Parison'), [model]);
  const screw = useMemo(() => model.getObjectByName('Screw'), [model]);
  const parisonBaseY = useRef(0.36);
  const parisonHeight = 0.6;
  const screwClock = useRef(engine.getClock());

  useFrame((_, delta) => {
    const params = engine.getParams();
    const unitId = engine.getCurrentUnitFor('extrusora');
    const unit = unitId !== null ? engine.getUnit(unitId) : undefined;
    const extruding = unit?.state === 'extrusion';

    // El tornillo gira solo cuando la extrusora está trabajando.
    const elapsed = Math.max(0, engine.getClock() - screwClock.current);
    screwClock.current = engine.getClock();
    if (screw && engine.getMachineStatus('extrusora') === 'funcionando') {
      screw.rotation.x += elapsed * 0.7;
    }

    if (!parison) return;
    const progress = extruding
      ? MathUtils.clamp((engine.getClock() - unit.stateSince) / params.extrusionTime, 0, 1)
      : 0;
    const scale = extruding ? Math.max(0.08, progress) : 0.001;
    parison.scale.y = MathUtils.damp(parison.scale.y, scale, 14, delta);
    // El parisón cuelga de la boquilla: crece hacia abajo.
    parison.position.y = parisonBaseY.current + parisonHeight / 2 - (parisonHeight * parison.scale.y) / 2;
  });

  return (
    <SelectableGroup
      machineId="extrusora"
      selected={selected}
      onSelect={selectMachine}
      position={[POSITIONS.extruder.x, 0, POSITIONS.extruder.z]}
      ringRadius={2.2}
    >
      <primitive object={model} />
      <StatusBeacon status={status} position={[1.5, 2.5, 0.4]} />
      <MachineLabel
        name={MACHINES.extrusora.nombre}
        stage="Proceso 1 · Extrusión"
        status={status}
        position={[0, LABEL_HEIGHT, 0]}
      />
    </SelectableGroup>
  );
}

// ---------------------------------------------------------------------------
// Proceso 2: sopladora
// ---------------------------------------------------------------------------

export function BlowerStation() {
  const { engine } = useSimulation();
  const status = useMachineStatus('sopladora');
  const { selected, selectMachine } = useSelection('sopladora');
  const model = useMachineModel('blower.glb');

  const moldLeft = useMemo(() => model.getObjectByName('MoldLeft'), [model]);
  const moldRight = useMemo(() => model.getObjectByName('MoldRight'), [model]);
  const blowPin = useMemo(() => model.getObjectByName('BlowPin'), [model]);

  const baseLeft = useRef(-0.06);
  const baseRight = useRef(0.06);
  const basePinY = useRef(2.15);
  const openAmount = useRef(0);
  const pinDrop = useRef(0);

  useFrame((_, delta) => {
    // El molde se cierra mientras la unidad está en moldeado o enfriamiento,
    // es decir, exactamente cuando la sopladora está funcionando.
    const closed = engine.getMachineStatus('sopladora') === 'funcionando';
    const targetOpen = closed ? 0 : 0.22;
    openAmount.current = MathUtils.damp(openAmount.current, targetOpen, 5, delta);

    if (moldLeft) moldLeft.position.x = baseLeft.current - openAmount.current;
    if (moldRight) moldRight.position.x = baseRight.current + openAmount.current;

    pinDrop.current = MathUtils.damp(pinDrop.current, closed ? 0.3 : 0, 6, delta);
    if (blowPin) blowPin.position.y = basePinY.current - pinDrop.current;
  });

  return (
    <SelectableGroup
      machineId="sopladora"
      selected={selected}
      onSelect={selectMachine}
      position={[POSITIONS.blower.x, 0, POSITIONS.blower.z]}
      ringRadius={1.9}
    >
      <primitive object={model} />
      <StatusBeacon status={status} position={[1.05, 2.9, 0.4]} />
      <MachineLabel
        name={MACHINES.sopladora.nombre}
        stage="Proceso 2 · Soplado"
        status={status}
        position={[0, LABEL_HEIGHT - 0.4, 0]}
      />
    </SelectableGroup>
  );
}

// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// Cintas de conexión: encadenan visualmente toda la línea de producción
// ---------------------------------------------------------------------------

interface BeltSpec {
  /** Centro X de la cinta. */
  x: number;
  /** Longitud total (m). El modelo base mide 4 m; se escala en X. */
  length: number;
  z?: number;
}

/**
 * Cinta transportadora reutilizada como conector entre estaciones.
 * El modelo base mide 4 m; se escala en X para cubrir cada tramo, de modo
 * que no queden huecos entre máquinas y la línea se lea continua.
 */
export function ConnectionBelts() {
  const model = useMachineModel('conveyor.glb');
  const belts = useMemo(() => {
    const specs: BeltSpec[] = [
      // Sopladora (x=-6.5) → inspección (x=-0.5): hueco de 6 m.
      { x: -3.5, length: 6.4 },
      // Inspección (x=-0.5) → empaquetado (x=4.0): hueco de 4.5 m.
      { x: 1.9, length: 4.8 },
      // Empaquetado (x=4.0) → paletizado (x=6.6): hueco de 2.6 m.
      { x: 5.4, length: 2.8 },
    ];
    return specs.map((spec) => ({
      object: model.clone(true),
      x: spec.x,
      scaleX: spec.length / 4,
      z: spec.z ?? 0,
    }));
  }, [model]);

  return (
    <group>
      {belts.map((belt, index) => (
        <primitive
          key={`belt-${index}`}
          object={belt.object}
          position={[belt.x, 0, belt.z]}
          scale={[belt.scaleX, 1, 1]}
        />
      ))}
    </group>
  );
}

export function InspectorStation() {
  const { engine, snapshot } = useSimulation();
  const status = useMachineStatus('inspeccion');
  const { selected, selectMachine } = useSelection('inspeccion');
  const model = useMachineModel('inspector.glb');
  const pusher = useMemo(() => model.getObjectByName('RejectPusher'), [model]);
  const scan = useMemo(() => model.getObjectByName('InspectorScan'), [model]);

  const scanRing = useRef<Mesh>(null);
  const pusherBase = useMemo(() => pusher?.position.clone(), [pusher]);
  const lastClock = useRef(engine.getClock());

  useFrame((_, delta) => {
    const clock = engine.getClock();
    const animationDelta = clock > lastClock.current ? delta : 0;
    lastClock.current = clock;
    const unitId = engine.getCurrentUnitFor('inspeccion');
    const unit = unitId === null ? undefined : engine.getUnit(unitId);
    const inspecting = unit?.state === 'inspeccion';
    const progress = inspecting ? MathUtils.clamp((clock - unit.stateSince) / engine.getParams().inspectionTime, 0, 1) : 0;
    // El escaneo se desplaza por el envase durante la inspección real.
    const sweep = 1 - Math.abs(2 * ((progress * 2) % 1) - 1);
    if (scan) {
      const target = inspecting ? 1.24 + sweep * 0.25 : 1.75;
      scan.position.y = MathUtils.damp(scan.position.y, target, 9, animationDelta);
    }
    if (scanRing.current) {
      scanRing.current.visible = inspecting;
      scanRing.current.position.y = 1.04 + sweep * 0.31;
    }
    if (pusher && pusherBase) {
      const latestReject = [...snapshot.recentUnits].reverse().find((item) => item.state === 'rechazado');
      const elapsed = latestReject ? clock - latestReject.stateSince : Infinity;
      const push = elapsed >= 0 && elapsed < 2 ? Math.sin(Math.PI * elapsed / 2) : 0;
      pusher.position.x = pusherBase.x - 0.45;
      pusher.position.z = pusherBase.z - 0.9 + push * 0.55;
    }
  });

  return (
    <SelectableGroup
      machineId="inspeccion"
      selected={selected}
      onSelect={selectMachine}
      position={[POSITIONS.inspector.x, 0, POSITIONS.inspector.z]}
      ringRadius={1.6}
    >
      <primitive object={model} />
      <mesh ref={scanRing} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.13, 0.17, 32]} />
        <meshBasicMaterial color="#35d9f4" transparent opacity={0.7} depthWrite={false} />
      </mesh>
      <StatusBeacon status={status} position={[0, 2.35, -0.45]} />
      <MachineLabel
        name={MACHINES.inspeccion.nombre}
        stage="Proceso 3 · Calidad"
        status={status}
        position={[0, LABEL_HEIGHT - 0.6, 0]}
      />
    </SelectableGroup>
  );
}

/** Estantería de producto terminado: crece con la producción aprobada. */
export function StorageArea() {
  const baseModel = useMachineModel('pallet.glb');
  const { engine } = useSimulation();
  const groupRef = useRef<Group>(null);

  // Los clones se crean una sola vez: el componente se re-renderiza con cada
  // snapshot y clonar la escena en el render sería muy costoso.
  const pallets = useMemo(
    () => Array.from({ length: 6 }, () => baseModel.clone(true)),
    [baseModel],
  );

  useFrame(() => {
    if (!groupRef.current) return;
    // Los palés que se ven son los que el motor tiene realmente en el almacén.
    const { palletsInStorage } = engine.getLogisticsVisual();
    const visible = Math.min(6, palletsInStorage);
    groupRef.current.children.forEach((child, index) => {
      child.visible = index < visible;
    });
  });

  return (
    <group position={[POSITIONS.racks.x, 0, POSITIONS.racks.z]}>
      <group ref={groupRef}>
        {pallets.map((pallet, index) => {
          // Dos columnas de tres palets: evita solapamientos.
          const column = Math.floor(index / 3);
          const row = index % 3;
          return (
            <group key={index} position={[column * 1.35, 0, row * 1.4 - 1.4]}>
              <primitive object={pallet} />
            </group>
          );
        })}
      </group>
      <mesh position={[0.65, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[4.8, 5.4]} />
        <meshStandardMaterial color="#1b2833" roughness={0.9} />
      </mesh>
    </group>
  );
}

/** Armarios eléctricos y barreras de seguridad (decoración industrial). */
export function AuxiliaryEquipment() {
  const panelModel = useMachineModel('panel.glb');
  const railModel = useMachineModel('guardrail.glb');

  const panels = useMemo(
    () => [
      { key: 'p1', object: panelModel.clone(true), position: [-12.2, 0, -5.1] as [number, number, number] },
      { key: 'p2', object: panelModel.clone(true), position: [2.4, 0, -5.1] as [number, number, number] },
    ],
    [panelModel],
  );

  const rails = useMemo(
    () =>
      [-12.5, -10.5, -8.5, 3.4, 5.4, 7.4].map((x) => ({
        key: `r${x}`,
        object: railModel.clone(true),
        position: [x, 0, -2.6] as [number, number, number],
      })),
    [railModel],
  );

  return (
    <group>
      {panels.map((panel) => (
        <primitive key={panel.key} object={panel.object} position={panel.position} rotation={[0, Math.PI / 2, 0]} />
      ))}
      {rails.map((rail) => (
        <primitive key={rail.key} object={rail.object} position={rail.position} />
      ))}
    </group>
  );
}

/**
 * Almacén de materia prima: estantería industrial y pilas de sacos de HDPE.
 */
export function RawMaterialStore() {
  const rack = useMachineModel('rack.glb');
  const sack = useMachineModel('sack.glb');
  const pallet = useMachineModel('pallet.glb');

  const rackInstances = useMemo(
    () => [
      { object: rack.clone(true), position: [-25.6, 0, -6.2] as [number, number, number], rotation: Math.PI / 2 },
      { object: rack.clone(true), position: [-25.6, 0, 4.2] as [number, number, number], rotation: Math.PI / 2 },
    ],
    [rack],
  );

  // Pilas de sacos: rejilla de 3 × 2 × 3.
  const sacks = useMemo(() => {
    const list: Array<[number, number, number]> = [];
    for (let row = 0; row < 3; row += 1) {
      for (let column = 0; column < 4; column += 1) {
        for (let level = 0; level < 2; level += 1) {
          list.push([-21.2 + column * 0.72, level * 0.46, -9.4 + row * 0.46]);
        }
      }
    }
    return list;
  }, []);

  const sackInstances = useMemo(
    () =>
      sacks.map(([x, y, z], index) => ({
        object: sack.clone(true),
        position: [x, 0.42 + y, z] as [number, number, number],
        rotation: [0, (index % 3) * 0.12, 0] as [number, number, number],
      })),
    [sacks, sack],
  );

  const palletInstances = useMemo(
    () => [-9.4, -7.0].map((z) => ({ object: pallet.clone(true), z })),
    [pallet],
  );

  return (
    <group>
      {palletInstances.map((item, index) => (
        <primitive key={`pallet-${index}`} object={item.object} position={[-21.2, 0, item.z]} />
      ))}
      {sackInstances.map((item, index) => (
        <primitive
          key={`sack-${index}`}
          object={item.object}
          position={item.position}
          rotation={item.rotation}
        />
      ))}
      {rackInstances.map((item, index) => (
        <primitive
          key={`rack-${index}`}
          object={item.object}
          position={item.position}
          rotation={[0, item.rotation, 0]}
        />
      ))}
    </group>
  );
}

/** Muelle de carga: camión, niveladora y palets en espera. */
export function DockZone() {
  const rampX = POSITIONS.dock.x - 0.9;
  const bollardX = POSITIONS.dock.x - 1.4;
  return (
    <group>
      {/* Niveladora y topes del muelle. */}
      <mesh position={[rampX, 0.06, 0]} receiveShadow>
        <boxGeometry args={[1.4, 0.12, 7.6]} />
        <meshStandardMaterial color="#3a4653" roughness={0.7} metalness={0.4} />
      </mesh>
      {[-3.2, 3.2].map((z) => (
        <mesh key={z} position={[bollardX, 0.45, z]} castShadow>
          <boxGeometry args={[0.3, 0.9, 0.4]} />
          <meshStandardMaterial color="#e0a91b" roughness={0.6} />
        </mesh>
      ))}


    </group>
  );
}
