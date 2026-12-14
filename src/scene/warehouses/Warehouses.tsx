/**
 * Almacenes decorativos de la nave ampliada.
 *
 * Son solo vista: no intervienen en el motor de simulación ni en sus
 * estadísticas. Cada zona usa modelos GLB generados con Blender
 * (`high_bay_rack`, `wrapped_pallet`, `ibc_tank`, `barrel`, `shelving`) y
 * modelos existentes (`rack`, `pallet`, `sack`) para diferenciarse.
 */
import { Html } from '@react-three/drei';
import { useMemo } from 'react';
import { STORAGE_ZONES } from '../layout';
import { useMachineModel } from '../machines/shared';

type Vec3 = [number, number, number];

interface InstanceTransform {
  position: Vec3;
  rotation?: number;
  scale?: number;
}

interface ModelInstancesProps {
  file: string;
  transforms: readonly InstanceTransform[];
}

/** Reutiliza una sola carga GLB y clona la malla para cada instancia. */
function ModelInstances({ file, transforms }: ModelInstancesProps) {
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
          scale={transform.scale ?? 1}
        />
      ))}
    </>
  );
}

interface WarehouseLabelProps {
  position: Vec3;
  stage: string;
  name: string;
  detail: string;
  color: string;
}

function WarehouseLabel({ position, stage, name, detail, color }: WarehouseLabelProps) {
  return (
    <Html
      position={position}
      center
      distanceFactor={17}
      zIndexRange={[20, 0]}
      style={{ pointerEvents: 'none' }}
    >
      <div className="scene-label scene-label--zone" style={{ borderColor: `${color}99` }}>
        <span className="scene-label__stage">{stage}</span>
        <span className="scene-label__name">{name}</span>
        <span className="scene-label__status">
          <i style={{ background: color }} />
          {detail}
        </span>
      </div>
    </Html>
  );
}

// ---------------------------------------------------------------------------
// Almacén de materia prima: estanterías, IBC, bidones y sacos de HDPE
// ---------------------------------------------------------------------------

const RAW_RACKS: readonly InstanceTransform[] = [
  { position: [-35.0, 0, -20.8] },
  { position: [-26.2, 0, -20.8] },
];

const RAW_IBC: readonly InstanceTransform[] = [-38.2, -36.7, -35.2, -33.7].flatMap((x) =>
  [-17.9, -16.4].map((z) => ({ position: [x, 0, z] as Vec3 })),
);

const RAW_BARRELS: readonly InstanceTransform[] = [
  ...[-30.4, -29.6, -28.8, -28.0, -25.4, -24.6, -23.8].flatMap((x) =>
    [-16.5, -15.6].map((z) => ({ position: [x, 0, z] as Vec3 })),
  ),
];

const RAW_SACKS: readonly InstanceTransform[] = (() => {
  const list: InstanceTransform[] = [];
  for (let column = 0; column < 5; column += 1) {
    for (let row = 0; row < 3; row += 1) {
      for (let level = 0; level < 2; level += 1) {
        const x = -25.7 + column * 0.7;
        const z = -14.6 + row * 0.42;
        const y = level * 0.42;
        list.push({ position: [x, y, z], rotation: ((column + row) % 2) * Math.PI });
      }
    }
  }
  return list;
})();

function RawMaterialWarehouse() {
  return (
    <group position={[STORAGE_ZONES.raw.x, 0, STORAGE_ZONES.raw.z]}>
      <group position={[-STORAGE_ZONES.raw.x, 0, -STORAGE_ZONES.raw.z]}>
        <ModelInstances file="rack.glb" transforms={RAW_RACKS} />
        <ModelInstances file="ibc_tank.glb" transforms={RAW_IBC} />
        <ModelInstances file="barrel.glb" transforms={RAW_BARRELS} />
        <ModelInstances file="sack.glb" transforms={RAW_SACKS} />
      </group>
      <WarehouseLabel
        position={[0, 5.8, 0]}
        stage="Almacén"
        name="Materia prima"
        detail="IBC · sacos de HDPE · bidones"
        color="#38bdf8"
      />
    </group>
  );
}

// ---------------------------------------------------------------------------
// Almacén de producto terminado: estanterías de gran altura y palés filmados
// ---------------------------------------------------------------------------

const FINISHED_RACKS: readonly InstanceTransform[] = [4.9, 15.0, 25.1].flatMap((x) =>
  [-19.7, -14.4].map((z) => ({ position: [x, 0, z] as Vec3 })),
);

const FINISHED_PALLETS: readonly InstanceTransform[] = [
  ...[32.2, 33.8, 35.4, 37.0, 38.5].flatMap((x, column) =>
    [-20.6, -19.2, -17.8].map((z, row) => ({
      position: [x, 0, z] as Vec3,
      rotation: ((column + row) % 2) * (Math.PI / 2),
    })),
  ),
];

function FinishedGoodsWarehouse() {
  return (
    <group position={[STORAGE_ZONES.finished.x, 0, STORAGE_ZONES.finished.z]}>
      <group position={[-STORAGE_ZONES.finished.x, 0, -STORAGE_ZONES.finished.z]}>
        <ModelInstances file="high_bay_rack.glb" transforms={FINISHED_RACKS} />
        <ModelInstances file="wrapped_pallet.glb" transforms={FINISHED_PALLETS} />
      </group>
      <WarehouseLabel
        position={[0, 9.2, -1.5]}
        stage="Almacén"
        name="Producto terminado"
        detail="Estanterías de gran altura · palés filmados"
        color="#22c55e"
      />
    </group>
  );
}

// ---------------------------------------------------------------------------
// Almacén de embalajes y repuestos: estanterías ligeras, bidones y palés
// ---------------------------------------------------------------------------

const SUPPLIES_SHELVES: readonly InstanceTransform[] = [
  { position: [-36.0, 0, 21.2] },
  { position: [-29.7, 0, 21.2] },
  { position: [-23.4, 0, 21.2] },
  { position: [-35.6, 0, 16.8] },
  { position: [-28.8, 0, 16.8] },
];

const SUPPLIES_BARRELS: readonly InstanceTransform[] = [-22.0, -21.2].flatMap((x) =>
  [13.4, 14.3, 15.2].map((z) => ({ position: [x, 0, z] as Vec3 })),
);

const SUPPLIES_PALLETS: readonly InstanceTransform[] = [
  { position: [-25.6, 0, 19.1] },
  { position: [-24.0, 0, 19.1] },
];

function SuppliesWarehouse() {
  return (
    <group position={[STORAGE_ZONES.supplies.x, 0, STORAGE_ZONES.supplies.z]}>
      <group position={[-STORAGE_ZONES.supplies.x, 0, -STORAGE_ZONES.supplies.z]}>
        <ModelInstances file="shelving.glb" transforms={SUPPLIES_SHELVES} />
        <ModelInstances file="barrel.glb" transforms={SUPPLIES_BARRELS} />
        <ModelInstances file="pallet.glb" transforms={SUPPLIES_PALLETS} />
      </group>
      <WarehouseLabel
        position={[0, 4.2, 0]}
        stage="Almacén"
        name="Embalajes y repuestos"
        detail="Estanterías · cajas · consumibles"
        color="#f59e0b"
      />
    </group>
  );
}

export function Warehouses() {
  return (
    <group>
      <RawMaterialWarehouse />
      <FinishedGoodsWarehouse />
      <SuppliesWarehouse />
    </group>
  );
}
