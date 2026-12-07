/**
 * Escena 3D de la fábrica.
 *
 * El Canvas es solo presentación: todos los estados que muestra provienen del
 * motor de simulación. Los componentes leen el motor en cada fotograma para
 * animar sin provocar re-renderes de React.
 */
import { OrbitControls } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { Suspense } from 'react';
import { useSimulation } from '../../hooks/useSimulation';
import { ProductionUnits } from '../conveyors/ProductionUnits';
import { BuildingShell, HighBayLights, IndustrialWindows, SteelFrame } from '../factory/Building';
import { FactoryFloor } from '../factory/Floor';
import { CAMERA_VIEWS, STRUCTURE } from '../layout';
import {
  AuxiliaryEquipment,
  BlowerStation,
  ConnectionBelts,
  DockZone,
  ExtruderStation,
  InspectorStation,
  RawMaterialStore,
  SiloStation,
  StorageArea,
} from '../machines/Machines';
import { CameraRig } from '../animations/CameraRig';
import { FollowCamera } from '../animations/FollowCamera';
import { Workers } from '../workers/Workers';
import { ForkliftActor, PackagingStation, TruckActor } from '../logistics/Logistics';

function SceneContents() {
  const columns = [];
  for (const x of STRUCTURE.columnPositions) {
    columns.push([x, -15.4] as [number, number]);
    columns.push([x, 15.4] as [number, number]);
  }

  return (
    <>
      {/* Iluminación de nave industrial: luz diurna por las ventanas más
          luminarias de alta bahía. */}
      <hemisphereLight args={['#eef4ff', '#6b7075', 0.95]} />
      <ambientLight intensity={0.38} />

      <directionalLight
        position={[18, 22, 16]}
        intensity={1.9}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-near={1}
        shadow-camera-far={90}
        shadow-camera-left={-34}
        shadow-camera-right={34}
        shadow-camera-top={26}
        shadow-camera-bottom={-26}
        shadow-bias={-0.0005}
      />
      <directionalLight position={[-24, 16, -14]} intensity={0.6} color="#dbeafe" />

      <pointLight position={[-11, 7.4, 0]} intensity={180} distance={30} decay={2} color="#fff6e8" />
      <pointLight position={[1, 7.4, 0]} intensity={170} distance={30} decay={2} color="#fff6e8" />
      <pointLight position={[15, 7.4, -1]} intensity={150} distance={30} decay={2} color="#fff6e8" />

      <BuildingShell />
      <SteelFrame positions={columns} />
      <IndustrialWindows />
      <HighBayLights />

      <FactoryFloor />

      <RawMaterialStore />
      <SiloStation />
      <ExtruderStation />
      <BlowerStation />
      <ConnectionBelts />
      <InspectorStation />
      <StorageArea />
      <PackagingStation />
      <AuxiliaryEquipment />
      <ForkliftActor />
      <TruckActor />
      <DockZone />

      <ProductionUnits />
      <Workers />
    </>
  );
}

export function FactoryScene() {
  const { selectMachine } = useSimulation();

  return (
    <Canvas
      shadows
      dpr={[1, 1.75]}
      camera={{ position: CAMERA_VIEWS.isometrica.position, fov: 42, near: 0.1, far: 320 }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      onPointerMissed={() => selectMachine(null)}
    >
      <color attach="background" args={['#0b1219']} />
      <fog attach="fog" args={['#0b1219', 62, 150]} />

      <Suspense fallback={null}>
        <SceneContents />
      </Suspense>

      <OrbitControls
        makeDefault
        enableDamping
        dampingFactor={0.08}
        minDistance={3}
        maxDistance={90}
        maxPolarAngle={Math.PI / 2.08}
        target={CAMERA_VIEWS.isometrica.target}
      />
      <CameraRig />
      <FollowCamera />
    </Canvas>
  );
}
