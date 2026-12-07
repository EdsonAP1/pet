/**
 * Renderiza imágenes de comprobación de la planta con Blender.
 *
 * Usa la MISMA distribución que la aplicación (src/scene/layout.ts) para
 * verificar escala, apoyos y solapamientos sin abrir el navegador.
 *
 * Uso:
 *   node tools/render-preview.mjs [ruta-a-blender.exe]
 */
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { blenderEnv, blenderNotFoundMessage, findBlender, ROOT } from './blender-locate.mjs';

const blender = findBlender(process.argv[2]);
if (!blender) {
  console.error(blenderNotFoundMessage());
  process.exit(1);
}

console.log(`[blender] ${blender}`);
const result = spawnSync(
  blender,
  [
    '--background',
    '--factory-startup',
    '--python',
    join(ROOT, 'blender', 'scripts', 'render_preview.py'),
    '--',
    '--models',
    join(ROOT, 'public', 'models'),
    '--out',
    join(ROOT, 'docs'),
    '--samples',
    '32',
  ],
  { stdio: 'inherit', cwd: ROOT, env: blenderEnv() },
);

if (result.error) {
  console.error('[error]', result.error.message);
  process.exit(1);
}
process.exit(result.status ?? 1);
