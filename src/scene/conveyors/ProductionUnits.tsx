/**
 * Envases en movimiento.
 *
 * Se dibujan con un InstancedMesh (una sola llamada de dibujo) y su posición
 * se calcula en cada fotograma a partir del estado real de cada unidad en el
 * motor. La escala es ligeramente mayor que la real para que el envase sea
 * legible en pantalla durante la exposición.
 */
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { InstancedMesh, LatheGeometry, Object3D, Vector2 } from 'three';
import { useSimulation } from '../../hooks/useSimulation';
import { unitPlacement } from '../units/position';

/** Número máximo de envases simultáneos en escena. */
const MAX_UNITS = 24;

/** Perfil del envase de HDPE, de la base al cuello. */
const BOTTLE_PROFILE: Array<[number, number]> = [
  [0.0, 0.0],
  [0.052, 0.0],
  [0.057, 0.016],
  [0.057, 0.095],
  [0.059, 0.112],
  [0.057, 0.142],
  [0.049, 0.172],
  [0.036, 0.195],
  [0.026, 0.207],
  [0.021, 0.216],
  [0.021, 0.236],
  [0.024, 0.243],
  [0.024, 0.25],
  [0.017, 0.252],
  [0.0, 0.252],
];

export function ProductionUnits() {
  const { engine, snapshot } = useSimulation();
  const meshRef = useRef<InstancedMesh>(null);
  const dummy = useMemo(() => new Object3D(), []);

  const geometry = useMemo(() => {
    const points = BOTTLE_PROFILE.map(([radius, height]) => new Vector2(radius, height));
    return new LatheGeometry(points, 20);
  }, []);

  useFrame(() => {
    const mesh = meshRef.current;
    if (!mesh) return;

    const clock = engine.getClock();
    const params = engine.getParams();
    const units = [...engine.getRenderUnits(), ...snapshot.recentUnits.filter((unit) => unit.state === 'rechazado' && clock - unit.stateSince < 2)];

    let index = 0;
    for (const unit of units) {
      if (index >= MAX_UNITS) break;

      const placement = unitPlacement(unit, clock, params);
      if (!placement.visible) continue;

      dummy.position.set(...placement.position);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(placement.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
      index += 1;
    }

    mesh.count = index;
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, undefined, MAX_UNITS]}
      castShadow
      receiveShadow
      frustumCulled={false}
    >
      <meshStandardMaterial
        color="#e6ece8"
        roughness={0.22}
        metalness={0.02}
        transparent
        opacity={0.92}
      />
    </instancedMesh>
  );
}
