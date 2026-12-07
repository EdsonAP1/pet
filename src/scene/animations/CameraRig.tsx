/**
 * Movimiento de cámara entre vistas predefinidas.
 *
 * La animación solo se activa al cambiar de vista: si el usuario orbita con
 * el ratón, el movimiento automático se cancela para no pelear con él.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { Vector3 } from 'three';
import { useSimulation } from '../../hooks/useSimulation';
import { CAMERA_VIEWS } from '../layout';

interface OrbitLike {
  target: Vector3;
  update: () => void;
  addEventListener?: (type: 'start', listener: () => void) => void;
  removeEventListener?: (type: 'start', listener: () => void) => void;
}

const DAMPING = 3.6;
const TOLERANCE = 0.12;

export function CameraRig() {
  const { cameraView, followedUnitId } = useSimulation();
  const controls = useThree((state) => state.controls) as unknown as OrbitLike | null;

  const animating = useRef(true);
  const previousView = useRef(cameraView);
  const target = useRef(new Vector3(...CAMERA_VIEWS.isometrica.target));
  const destination = useRef(new Vector3());
  const desiredTarget = useRef(new Vector3());

  useEffect(() => {
    if (previousView.current !== cameraView) {
      previousView.current = cameraView;
      animating.current = true;
    }
  }, [cameraView]);

  useEffect(() => {
    if (!controls?.addEventListener) return;
    const cancel = (): void => {
      animating.current = false;
    };
    controls.addEventListener('start', cancel);
    return () => controls.removeEventListener?.('start', cancel);
  }, [controls]);

  useFrame(({ camera }, delta) => {
    if (followedUnitId !== null) return;
    if (!animating.current) return;

    const view = CAMERA_VIEWS[cameraView];
    destination.current.set(...view.position);
    desiredTarget.current.set(...view.target);

    const factor = 1 - Math.exp(-DAMPING * delta);
    camera.position.lerp(destination.current, factor);
    target.current.lerp(desiredTarget.current, factor);

    if (controls) {
      controls.target.copy(target.current);
      controls.update();
    }

    if (camera.position.distanceTo(destination.current) < TOLERANCE) {
      animating.current = false;
    }
  });

  return null;
}
