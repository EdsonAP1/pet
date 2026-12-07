/**
 * Utilidades de geometría para la nave industrial.
 *
 * La estructura (columnas, celosías, marcos) se genera con muchos prismas;
 * fusionarlos en una sola malla evita cientos de llamadas de dibujado.
 *
 * IMPORTANTE: `mergeGeometries` de three lee `geometries[0].index` sin
 * comprobar la lista, así que una entrada vacía lanza
 * «Cannot read properties of undefined (reading 'index')» y tumba la escena.
 * Aquí se devuelve una geometría vacía en ese caso.
 */
import { BoxGeometry, BufferGeometry, CylinderGeometry, Euler, Matrix4 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export interface BoxSpec {
  size: [number, number, number];
  position: [number, number, number];
  rotation?: [number, number, number];
}

export interface CylinderSpec {
  radius: number;
  height: number;
  position: [number, number, number];
  rotation?: [number, number, number];
  segments?: number;
}

function applyTransform(
  geometry: BufferGeometry,
  position: [number, number, number],
  rotation?: [number, number, number],
): void {
  if (rotation) {
    const matrix = new Matrix4().makeRotationFromEuler(new Euler(...rotation));
    geometry.applyMatrix4(matrix);
  }
  geometry.translate(position[0], position[1], position[2]);
}

function merge(parts: BufferGeometry[], label: string): BufferGeometry {
  if (parts.length === 0) {
    console.warn(`[geometría] "${label}" sin piezas: se omite esa malla.`);
    return new BufferGeometry();
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach((part) => part.dispose());
  if (!merged) {
    console.warn(`[geometría] "${label}" no se pudo fusionar: se omite esa malla.`);
    return new BufferGeometry();
  }
  merged.computeBoundingSphere();
  return merged;
}

/** Fusiona una lista de cajas en una única geometría. */
export function mergedBoxes(specs: BoxSpec[], label = 'cajas'): BufferGeometry {
  const parts = specs.map((spec) => {
    const geometry = new BoxGeometry(...spec.size);
    applyTransform(geometry, spec.position, spec.rotation);
    return geometry;
  });
  return merge(parts, label);
}

/** Fusiona cilindros (columnas redondas, tuberías cortas, etc.). */
export function mergedCylinders(specs: CylinderSpec[], label = 'cilindros'): BufferGeometry {
  const parts = specs.map((spec) => {
    const geometry = new CylinderGeometry(spec.radius, spec.radius, spec.height, spec.segments ?? 12);
    applyTransform(geometry, spec.position, spec.rotation);
    return geometry;
  });
  return merge(parts, label);
}

/** Genera una celosía (cercha) plana que cubre el ancho de la nave. */
export function trussSpecs(
  x: number,
  spanZ: number,
  y: number,
  bays = 8,
): BoxSpec[] {
  const specs: BoxSpec[] = [];
  const half = spanZ / 2;
  const height = 0.9;

  // Cordones superior e inferior.
  specs.push({ size: [0.22, 0.26, spanZ], position: [x, y + height, 0] });
  specs.push({ size: [0.18, 0.2, spanZ], position: [x, y, 0] });

  // Montantes y diagonales.
  for (let index = 0; index <= bays; index += 1) {
    const z = -half + (spanZ / bays) * index;
    specs.push({ size: [0.12, height, 0.12], position: [x, y + height / 2, z] });

    if (index < bays) {
      const zNext = -half + (spanZ / bays) * (index + 1);
      const dz = zNext - z;
      const length = Math.hypot(dz, height);
      const angle = Math.atan2(dz, height) * (index % 2 === 0 ? 1 : -1);
      specs.push({
        size: [0.09, length, 0.09],
        position: [x, y + height / 2, (z + zNext) / 2],
        rotation: [angle, 0, 0],
      });
    }
  }

  return specs;
}
