// @vitest-environment jsdom
/**
 * Carga real de los 17 modelos con el mismo GLTFLoader que usa
 * @react-three/drei (three-stdlib). Es el único camino que jsdom no cubría:
 * en el navegador los GLB se descargan y se parsean.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { GLTFLoader } from 'three-stdlib';
import { Object3D } from 'three';

const MODELS_DIR = join(process.cwd(), 'public', 'models');
const files = readdirSync(MODELS_DIR).filter((file) => file.endsWith('.glb'));

function loadModel(file: string): Promise<Object3D> {
  const buffer = readFileSync(join(MODELS_DIR, file));
  // Copia limpia: los buffers de Node pueden ser vistas sobre un pool mayor.
  const arrayBuffer = Uint8Array.from(buffer).buffer;
  const loader = new GLTFLoader();
  return new Promise((resolve, reject) => {
    loader.parse(
      arrayBuffer,
      '',
      (gltf) => resolve(gltf.scene),
      (error) => reject(error),
    );
  });
}

describe('carga de los modelos GLB con el loader de Drei', () => {
  it('los 17 modelos se parsean y clonan sin errores', async () => {
    expect(files.length).toBeGreaterThanOrEqual(17);

    for (const file of files) {
      let scene: Object3D;
      try {
        scene = await loadModel(file);
      } catch (error) {
        console.log('[glb-error]', file, (error as Error).message);
        throw new Error(`No se pudo cargar ${file}: ${(error as Error).message}`);
      }

      const clone = scene.clone(true);
      expect(clone.children.length).toBeGreaterThan(0);
      expect(clone.name.length).toBeGreaterThanOrEqual(0);
    }
  }, 30000);
});
