/**
 * Genera los modelos 3D con Blender en modo desatendido.
 *
 * Uso:
 *   node tools/build-blender-models.mjs [ruta-a-blender.exe]
 *
 * La búsqueda de blender.exe (portable, variable de entorno, instalación
 * habitual o PATH) está en tools/blender-locate.mjs.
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
    join(ROOT, 'blender', 'scripts', 'build_models.py'),
    '--',
    '--out',
    join(ROOT, 'public', 'models'),
    '--blend',
    join(ROOT, 'blender', 'models'),
  ],
  { stdio: 'inherit', cwd: ROOT, env: blenderEnv() },
);

if (result.error) {
  console.error('[error]', result.error.message);
  process.exit(1);
}
process.exit(result.status ?? 1);
