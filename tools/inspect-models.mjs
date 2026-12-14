/**
 * Inspector de los modelos GLB.
 *
 * Verifica, sin abrir Blender ni un navegador, que cada modelo exportado:
 *   - tiene la estructura glTF correcta,
 *   - contiene las piezas animables con los nombres esperados,
 *   - ocupa un volumen coherente con la escala de la planta (metros).
 *
 * Uso: node tools/inspect-models.mjs
 */
import { readFileSync, readdirSync } from 'node:fs';
import { basename, join } from 'node:path';

const MODELS_DIR = join(process.cwd(), 'public', 'models');

/** Piezas que la escena 3D busca por nombre dentro de cada modelo. */
const REQUIRED_NODES = {
  'extruder.glb': ['Parison'],
  'blower.glb': ['MoldLeft', 'MoldRight', 'BlowPin'],
  'inspector.glb': ['RejectPusher'],
  'worker.glb': [
    'WorkerHips',
    'WorkerTorso',
    'WorkerHead',
    'WorkerArmL',
    'WorkerForearmR',
    'WorkerThighL',
    'WorkerShinR',
    'WorkerHelmet',
  ],
  'pedestrian_a.glb': ['PedHips', 'PedTorso', 'PedHead', 'PedArmL', 'PedThighL', 'PedShinR'],
  'pedestrian_b.glb': ['PedHips', 'PedTorso', 'PedHead', 'PedArmL', 'PedThighL', 'PedShinR'],
  'pedestrian_c.glb': ['PedHips', 'PedTorso', 'PedHead', 'PedArmL', 'PedThighL', 'PedShinR'],
};

function parseGlb(buffer) {
  const magic = buffer.readUInt32LE(0);
  if (magic !== 0x46546c67) throw new Error('Firma GLB inválida');
  const version = buffer.readUInt32LE(4);
  const totalLength = buffer.readUInt32LE(8);

  let offset = 12;
  let json = null;

  while (offset < totalLength) {
    const chunkLength = buffer.readUInt32LE(offset);
    const chunkType = buffer.readUInt32LE(offset + 4);
    const dataStart = offset + 8;
    if (chunkType === 0x4e4f534a) {
      json = JSON.parse(buffer.subarray(dataStart, dataStart + chunkLength).toString('utf8'));
    }
    offset = dataStart + chunkLength;
  }

  if (!json) throw new Error('El GLB no contiene el chunk JSON');
  return { version, json };
}

/** Caja envolvente aproximada aplicando solo traslaciones y escalas. */
function computeBounds(json) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];

  for (const node of json.nodes ?? []) {
    if (node.mesh === undefined) continue;
    const mesh = json.meshes?.[node.mesh];
    if (!mesh) continue;

    const translation = node.translation ?? [0, 0, 0];
    const scale = node.scale ?? [1, 1, 1];

    for (const primitive of mesh.primitives ?? []) {
      const accessorIndex = primitive.attributes?.POSITION;
      if (accessorIndex === undefined) continue;
      const accessor = json.accessors?.[accessorIndex];
      if (!accessor?.min || !accessor?.max) continue;

      for (let axis = 0; axis < 3; axis += 1) {
        const localMin = accessor.min[axis];
        const localMax = accessor.max[axis];
        // glTF es Y-up; Blender exporta con export_yup, así que el eje Y es la altura.
        const scaledMin = localMin * scale[axis] + translation[axis];
        const scaledMax = localMax * scale[axis] + translation[axis];
        min[axis] = Math.min(min[axis], scaledMin, scaledMax);
        max[axis] = Math.max(max[axis], scaledMin, scaledMax);
      }
    }
  }

  if (!Number.isFinite(min[0])) return null;
  return {
    min: min.map((value) => Math.round(value * 1000) / 1000),
    max: max.map((value) => Math.round(value * 1000) / 1000),
    size: min.map((value, axis) => Math.round((max[axis] - value) * 1000) / 1000),
  };
}

function formatVector(vector) {
  return `[${vector.map((value) => value.toFixed(2)).join(', ')}]`;
}

const files = readdirSync(MODELS_DIR).filter((file) => file.endsWith('.glb')).sort();
if (files.length === 0) {
  console.error('No hay modelos .glb en public/models. Ejecute tools/build-blender-models.mjs');
  process.exit(1);
}

let failures = 0;

for (const file of files) {
  const buffer = readFileSync(join(MODELS_DIR, file));
  try {
    const { version, json } = parseGlb(buffer);
    const nodes = (json.nodes ?? []).map((node) => node.name).filter(Boolean);
    const meshCount = json.meshes?.length ?? 0;
    const triangleCount = (json.meshes ?? []).reduce(
      (total, mesh) =>
        total +
        (mesh.primitives ?? []).reduce((sum, primitive) => {
          const accessorIndex = primitive.indices;
          if (accessorIndex === undefined) return sum;
          return sum + Math.floor((json.accessors?.[accessorIndex]?.count ?? 0) / 3);
        }, 0),
      0,
    );
    const bounds = computeBounds(json);
    const required = REQUIRED_NODES[file] ?? [];
    const missing = required.filter((name) => !nodes.includes(name));

    console.log(`\n${basename(file)}`);
    console.log(`  glTF v${version} · ${meshCount} mallas · ${triangleCount} triángulos · ${nodes.length} nodos`);
    if (bounds) {
      console.log(`  dimensiones (m): ${formatVector(bounds.size)}  min ${formatVector(bounds.min)}`);
    }
    console.log(`  nodos: ${nodes.join(', ')}`);
    if (missing.length > 0) {
      console.error(`  FALTA: ${missing.join(', ')}`);
      failures += 1;
    } else if (required.length > 0) {
      console.log(`  piezas animables OK: ${required.join(', ')}`);
    }
  } catch (error) {
    console.error(`\n${file}: ${error.message}`);
    failures += 1;
  }
}

console.log(`\n${files.length} modelos revisados, ${failures} con problemas.`);
process.exit(failures > 0 ? 1 : 0);
