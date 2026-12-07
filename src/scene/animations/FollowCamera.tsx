/**
 * Cámara del modo «Seguir producto».
 *
 * Desplaza a la vez el objetivo y la cámara para que el envase seguido quede
 * centrado sin perder el radio de órbita: el usuario puede seguir girando
 * alrededor del producto mientras avanza por la línea.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { Vector3 } from 'three';
import { useSimulation } from '../../hooks/useSimulation';
import { unitPlacement } from '../units/position';

interface OrbitLike {
  target: Vector3;
  update: () => void;
}

export function FollowCamera() {
  const { engine, followedUnitId } = useSimulation();
  const { camera } = useThree();
  const controls = useThree((state) => state.controls) as unknown as OrbitLike | null;
  const framed = useRef<number | null>(null);
  const target = useRef(new Vector3());

  useEffect(() => {
    framed.current = null;
  }, [followedUnitId]);

  useFrame((_, delta) => {
    if (followedUnitId === null || !controls) return;
    const unit = engine.getUnit(followedUnitId);
    if (!unit) return;

    const placement = unitPlacement(unit, engine.getClock(), engine.getParams());
    target.current.set(
      placement.position[0],
      placement.position[1] + 0.35,
      placement.position[2],
    );

    // Primer fotograma del seguimiento: encuadre cercano.
    if (framed.current !== followedUnitId) {
      framed.current = followedUnitId;
      camera.position.set(
        target.current.x + 2.4,
        target.current.y + 1.9,
        target.current.z + 3.1,
      );
      controls.target.copy(target.current);
      controls.update();
      return;
    }

    const smoothing = 1 - Math.exp(-5 * delta);
    const shift = target.current.clone().sub(controls.target).multiplyScalar(smoothing);
    camera.position.add(shift);
    controls.target.add(shift);
    controls.update();
  });

  return null;
}
