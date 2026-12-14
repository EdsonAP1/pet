/**
 * Suelo de la nave: hormigón pulido con juntas, señalización de seguridad,
 * pasillo peatonal y áreas delimitadas de maquinaria y almacenes.
 */
import { useMemo } from 'react';
import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';
import { FACTORY, POSITIONS } from '../layout';
import { mergedBoxes } from './geometry';
import type { BoxSpec } from './geometry';

/** Textura procedural de hormigón pulido (sin recursos externos). */
function createConcreteTexture(): CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No se pudo crear el lienzo de la textura');

  ctx.fillStyle = '#7d8382';
  ctx.fillRect(0, 0, size, size);

  // Moteado del hormigón.
  for (let index = 0; index < 9000; index += 1) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const radius = 0.6 + Math.random() * 2.4;
    const tone = Math.random() > 0.5 ? 255 : 40;
    ctx.fillStyle = `rgba(${tone},${tone},${tone},${0.03 + Math.random() * 0.05})`;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // Manchas de uso.
  for (let index = 0; index < 26; index += 1) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const radius = 18 + Math.random() * 46;
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, 'rgba(70,74,76,0.07)');
    gradient.addColorStop(1, 'rgba(70,74,76,0)');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // Juntas de retracción.
  ctx.strokeStyle = 'rgba(58,62,64,0.30)';
  ctx.lineWidth = 2.5;
  for (const offset of [0, 256]) {
    ctx.beginPath();
    ctx.moveTo(offset, 0);
    ctx.lineTo(offset, size);
    ctx.moveTo(0, offset);
    ctx.lineTo(size, offset);
    ctx.stroke();
  }

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(FACTORY.width / 4, FACTORY.depth / 4);
  texture.anisotropy = 8;
  return texture;
}

/** Rectángulo delgado pintado en el suelo. */
function band(
  x: number,
  z: number,
  width: number,
  depth: number,
  y = 0.014,
): BoxSpec {
  return { size: [width, 0.01, depth], position: [x, y, z] };
}

/** Contorno de un rectángulo con líneas de seguridad. */
function outline(
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  thickness = 0.14,
): BoxSpec[] {
  const width = maxX - minX;
  const depth = maxZ - minZ;
  return [
    band((minX + maxX) / 2, minZ, width, thickness),
    band((minX + maxX) / 2, maxZ, width, thickness),
    band(minX, (minZ + maxZ) / 2, thickness, depth),
    band(maxX, (minZ + maxZ) / 2, thickness, depth),
  ];
}

export function FactoryFloor() {
  const texture = useMemo(() => createConcreteTexture(), []);

  const yellow = useMemo(
    () =>
      mergedBoxes([
        ...outline(-17.5, 9.8, -3.6, 4.2),
        ...outline(31.5, 39.5, -5.5, 5.5),
        // Contornos de los tres almacenes decorativos.
        ...outline(-39.5, -19.5, -22.2, -11.8),
        ...outline(-0.5, 39.5, -22.2, -11.8),
        ...outline(-39.5, -20.5, 11.2, 22.2),
        // Franjas de aviso junto al muelle.
        band(31.5, 0, 0.16, 11),
        ...Array.from({ length: 9 }, (_, index) => band(34.6 + index * 0.5, 0, 0.24, 10.4, 0.016)),
      ]),
    [],
  );

  const white = useMemo(
    () =>
      mergedBoxes([
        // Bordes del pasillo peatonal, de extremo a extremo de la nave.
        band(-1, POSITIONS.aisleZ - 1.35, 78, 0.12),
        band(-1, POSITIONS.aisleZ + 1.35, 78, 0.12),
        // Paso de cebra frente a la zona de empaquetado.
        ...Array.from({ length: 6 }, (_, index) => band(8 + index * 0.7, POSITIONS.aisleZ, 0.32, 2.5, 0.016)),
      ]),
    [],
  );

  const green = useMemo(
    () => mergedBoxes([{ size: [78, 0.012, 2.5], position: [-1, 0.012, POSITIONS.aisleZ] }]),
    [],
  );

  const footprints = useMemo(
    () =>
      mergedBoxes([
        { size: [4.2, 0.008, 2.6], position: [POSITIONS.extruder.x, 0.009, 0] },
        { size: [3.6, 0.008, 2.8], position: [POSITIONS.blower.x, 0.009, 0] },
        // La cinta de conexión ahora une sopladora → inspección → empaquetado.
        { size: [10.5, 0.008, 1.9], position: [-1.2, 0.009, 0] },
        { size: [2.8, 0.008, 2.2], position: [POSITIONS.inspector.x, 0.009, 0] },
        { size: [5.0, 0.008, 2.6], position: [POSITIONS.packaging.x, 0.009, 0] },
        { size: [4.0, 0.008, 2.6], position: [POSITIONS.palletizer.x, 0.009, 0] },
        { size: [10, 0.008, 3.4], position: [POSITIONS.rawStore.x, 0.009, POSITIONS.rawStore.z + 1.4] },
      ]),
    [],
  );

  // Pavimento diferenciado de cada almacén (solo decorativo).
  const zones = useMemo(
    () =>
      mergedBoxes([
        // Materia prima (fondo izquierdo).
        { size: [20, 0.01, 10.4], position: [-29.5, 0.006, -17] },
        // Producto terminado (fondo derecho).
        { size: [40, 0.01, 10.4], position: [19.5, 0.006, -17] },
        // Embalajes y repuestos (frente izquierdo).
        { size: [19, 0.01, 11], position: [-30, 0.006, 16.7] },
      ]),
    [],
  );

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[FACTORY.width, FACTORY.depth]} />
        <meshStandardMaterial
          map={texture}
          color="#e8ecea"
          roughness={0.58}
          metalness={0.08}
          envMapIntensity={0.4}
        />
      </mesh>

      <mesh geometry={zones} receiveShadow>
        <meshStandardMaterial color="#33454f" roughness={0.82} metalness={0.04} />
      </mesh>

      <mesh geometry={footprints} receiveShadow>
        <meshStandardMaterial color="#767c7b" roughness={0.8} />
      </mesh>

      <mesh geometry={green}>
        <meshStandardMaterial color="#2f6b4f" roughness={0.75} />
      </mesh>

      <mesh geometry={white}>
        <meshStandardMaterial color="#e8ecef" roughness={0.6} />
      </mesh>

      <mesh geometry={yellow}>
        <meshStandardMaterial color="#e0a91b" roughness={0.6} />
      </mesh>
    </group>
  );
}
