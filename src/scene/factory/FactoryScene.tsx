/**
 * Escena 3D de la fábrica.
 *
 * El Canvas es solo presentación: todos los estados que muestra provienen del
 * motor de simulación. Los componentes leen el motor en cada fotograma para
 * animar sin provocar re-renderes de React.
 */
import { Environment, Lightformer, OrbitControls } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { Suspense } from 'react';
import { useSimulation } from '../../hooks/useSimulation';
import { ProductionUnits } from '../conveyors/ProductionUnits';
import { BuildingShell, HighBayLights, IndustrialWindows, SteelFrame } from '../factory/Building';
import { FactoryFloor } from '../factory/Floor';
import { CAMERA_VIEWS, FACTORY, STRUCTURE } from '../layout';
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
import { Warehouses } from '../warehouses/Warehouses';
import { City } from '../city/City';

function SceneContents() {
  const columns = [];
  const backColumnZ = -FACTORY.depth / 2 + 0.6;
  for (const x of STRUCTURE.columnPositions) {
    // Solo la fila del fondo: las columnas del frente abierto quedaban entre
    // la cámara y la línea, tapando la producción.
    columns.push([x, backColumnZ] as [number, number]);
  }

  return (
    <>
      {/* Entorno procedural de estudio: aporta reflejos suaves a los metales,
          el suelo pulido y los envases de HDPE sin descargar recursos externos. */}
      <Environment resolution={128} frames={1}>
        <Lightformer
          form="rect"
          intensity={0.95}
          color="#eef5ff"
          position={[0, 10, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[26, 16, 1]}
        />
        <Lightformer
          form="rect"
          intensity={0.7}
          color="#cfe6ff"
          position={[0, 5, -14]}
          scale={[30, 7, 1]}
        />
        <Lightformer
          form="rect"
          intensity={0.55}
          color="#ffe7c4"
          position={[-14, 6, 8]}
          rotation={[0, Math.PI / 2, 0]}
          scale={[16, 8, 1]}
        />
        <Lightformer
          form="rect"
          intensity={0.5}
          color="#bae6fd"
          position={[14, 5, 8]}
          rotation={[0, -Math.PI / 2, 0]}
          scale={[16, 7, 1]}
        />
      </Environment>

      {/* Iluminación de nave industrial: luz diurna por las ventanas más
          luminarias de alta bahía. */}
      <hemisphereLight args={['#eef4ff', '#59606a', 0.62]} />
      <ambientLight intensity={0.22} />

      <directionalLight
        position={[16, 28, 18]}
        intensity={1.8}
        color="#fff7ea"
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-near={1}
        shadow-camera-far={120}
        shadow-camera-left={-48}
        shadow-camera-right={48}
        shadow-camera-top={34}
        shadow-camera-bottom={-34}
        shadow-bias={-0.0004}
        shadow-normalBias={0.025}
      />
      <directionalLight position={[-30, 18, -18]} intensity={0.45} color="#dbeafe" />
      {/* Luz de contorno frontal para separar máquinas y envases del fondo. */}
      <directionalLight position={[-18, 11, 28]} intensity={0.45} color="#93c5fd" />

      <pointLight position={[-14, 8.4, 0]} intensity={200} distance={36} decay={2} color="#fff6e8" />
      <pointLight position={[1, 8.4, 0]} intensity={190} distance={36} decay={2} color="#fff6e8" />
      <pointLight position={[16, 8.4, -1]} intensity={170} distance={36} decay={2} color="#fff6e8" />
      <pointLight position={[32, 8.4, 0]} intensity={170} distance={36} decay={2} color="#fff6e8" />

      <BuildingShell />
      <SteelFrame positions={columns} />
      <IndustrialWindows />
      <HighBayLights />

      <FactoryFloor />
      <City />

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
      <Warehouses />

      <ProductionUnits />
      <Workers />
    </>
  );
}

export function FactoryScene() {
  const { selectMachine } = useSimulation();

  return (
    <Canvas
      shadows="percentage"
      dpr={[1, 1.75]}
      camera={{ position: CAMERA_VIEWS.isometrica.position, fov: 42, near: 0.1, far: 320 }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => {
        gl.toneMappingExposure = 1.0;
      }}
      onPointerMissed={() => selectMachine(null)}
    >
      <color attach="background" args={['#09121b']} />
      <fog attach="fog" args={['#09121b', 85, 190]} />

      <Suspense fallback={null}>
        <SceneContents />
      </Suspense>

      <OrbitControls
        makeDefault
        enableDamping
        dampingFactor={0.08}
        minDistance={3}
        maxDistance={120}
        maxPolarAngle={Math.PI / 2.08}
        target={CAMERA_VIEWS.isometrica.target}
      />
      <CameraRig />
      <FollowCamera />
    </Canvas>
  );
}
