/**
 * Elementos compartidos por las máquinas 3D: carga del modelo GLB, baliza de
 * estado, etiqueta y anillo de selección.
 */
import { Html, useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import type { ReactNode } from 'react';
import { Color, Mesh, MeshStandardMaterial, type Object3D } from 'three';
import { STATUS_COLORS, STATUS_LABELS } from '../../simulation/machines/definitions';
import type { MachineId, MachineStatus } from '../../types/simulation';

/** Versión de los modelos: al cambiarla se fuerza la recarga en el navegador. */
export const MODEL_VERSION = "2026-12-06c";

/** Ruta pública de un modelo generado con Blender. */
export function modelUrl(file: string): string {
  return `${import.meta.env.BASE_URL}models/${file}?v=${MODEL_VERSION}`;
}

/**
 * Carga y clona un modelo GLB para poder animar sus piezas sin compartir
 * transformaciones con otras instancias.
 */
export function useMachineModel(file: string): Object3D {
  const { scene } = useGLTF(modelUrl(file));

  return useMemo(() => {
    const clone = scene.clone(true);
    clone.traverse((child) => {
      if ((child as Mesh).isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    return clone;
  }, [scene]);
}

interface StatusBeaconProps {
  status: MachineStatus;
  position: [number, number, number];
}

/** Baliza luminosa que comunica el estado de la máquina. */
export function StatusBeacon({ status, position }: StatusBeaconProps) {
  const materialRef = useRef<MeshStandardMaterial>(null);
  const ringRef = useRef<Mesh>(null);
  const color = useMemo(() => new Color(STATUS_COLORS[status]), [status]);

  useFrame((_, delta) => {
    if (materialRef.current) {
      materialRef.current.color.lerp(color, Math.min(1, delta * 6));
      materialRef.current.emissive.lerp(color, Math.min(1, delta * 6));
      const pulse =
        status === 'funcionando'
          ? 1.6 + Math.sin(performance.now() / 260) * 0.8
          : status === 'averiada'
            ? 2.4
            : 0.35;
      materialRef.current.emissiveIntensity = pulse;
    }
    if (ringRef.current) {
      const scale = status === 'funcionando' ? 1 + Math.sin(performance.now() / 420) * 0.12 : 1;
      ringRef.current.scale.setScalar(scale);
    }
  });

  const visibleRing = status === 'funcionando' || status === 'averiada' || status === 'bloqueada';

  return (
    <group position={position}>
      <mesh>
        <sphereGeometry args={[0.12, 16, 16]} />
        <meshStandardMaterial ref={materialRef} color={STATUS_COLORS[status]} emissive={STATUS_COLORS[status]} emissiveIntensity={1.2} toneMapped={false} />
      </mesh>
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} visible={visibleRing}>
        <torusGeometry args={[0.22, 0.02, 8, 24]} />
        <meshStandardMaterial color={STATUS_COLORS[status]} emissive={STATUS_COLORS[status]} emissiveIntensity={1.4} toneMapped={false} />
      </mesh>
      <pointLight color={STATUS_COLORS[status]} intensity={status === 'averiada' ? 3 : 1.2} distance={2.4} />
    </group>
  );
}

interface MachineLabelProps {
  name: string;
  stage: string;
  status: MachineStatus;
  position: [number, number, number];
}

/** Etiqueta flotante con el nombre, la etapa y el estado de la máquina. */
export function MachineLabel({ name, stage, status, position }: MachineLabelProps) {
  return (
    <Html
      position={position}
      center
      distanceFactor={11.5}
      zIndexRange={[20, 0]}
      occlude={false}
      style={{ pointerEvents: 'none' }}
    >
      <div className={`scene-label scene-label--${status}`}>
        <span className="scene-label__stage">{stage}</span>
        <span className="scene-label__name">{name}</span>
        <span className="scene-label__status">
          <i style={{ background: STATUS_COLORS[status] }} />
          {STATUS_LABELS[status]}
        </span>
      </div>
    </Html>
  );
}

interface SelectableGroupProps {
  machineId: MachineId;
  selected: boolean;
  onSelect: (id: MachineId) => void;
  children: ReactNode;
  position?: [number, number, number];
  rotation?: [number, number, number];
  /** Radio del anillo de selección en el suelo. */
  ringRadius?: number;
}

/** Envuelve una máquina para permitir seleccionarla con un clic. */
export function SelectableGroup({
  machineId,
  selected,
  onSelect,
  children,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  ringRadius = 1.8,
}: SelectableGroupProps) {
  return (
    <group
      position={position}
      rotation={rotation}
      onClick={(event) => {
        event.stopPropagation();
        onSelect(machineId);
      }}
      onPointerOver={(event) => {
        event.stopPropagation();
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        document.body.style.cursor = 'default';
      }}
    >
      {children}
      {selected && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
          <ringGeometry args={[ringRadius * 0.92, ringRadius, 48]} />
          <meshBasicMaterial color="#38bdf8" transparent opacity={0.55} />
        </mesh>
      )}
    </group>
  );
}

/** Precarga un modelo para evitar saltos al cambiar de vista. */
export function preloadModel(file: string): void {
  useGLTF.preload(modelUrl(file));
}
