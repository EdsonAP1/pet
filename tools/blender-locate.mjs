/**
 * Localiza el ejecutable de Blender.
 *
 * Orden de búsqueda:
 *   1. Argumento explícito.
 *   2. Copia portable del proyecto: tools/blender/<version>/blender.exe
 *   3. Variable de entorno BLENDER_EXE.
 *   4. Instalaciones habituales de Windows.
 *   5. PATH del sistema.
 */
import { existsSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function findPortable() {
  const toolsDir = join(ROOT, 'tools', 'blender');
  if (!existsSync(toolsDir)) return null;
  for (const entry of readdirSync(toolsDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const candidate = join(toolsDir, entry.name, 'blender.exe');
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

export function findBlender(explicitPath) {
  if (explicitPath && existsSync(explicitPath)) return resolve(explicitPath);

  const portable = findPortable();
  if (portable) return portable;

  if (process.env.BLENDER_EXE && existsSync(process.env.BLENDER_EXE)) {
    return process.env.BLENDER_EXE;
  }

  const programFiles = process.env.ProgramFiles ?? 'C:\\Program Files';
  const localAppData = process.env.LOCALAPPDATA ?? '';
  for (const base of [
    join(programFiles, 'Blender Foundation'),
    join(localAppData, 'Programs', 'Blender Foundation'),
  ]) {
    if (!existsSync(base)) continue;
    for (const entry of readdirSync(base, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const candidate = join(base, entry.name, 'blender.exe');
      if (existsSync(candidate)) return candidate;
    }
  }

  const which = spawnSync('where', ['blender'], { encoding: 'utf8' });
  if (which.status === 0) {
    const first = which.stdout.split(/\r?\n/).find(Boolean);
    if (first && existsSync(first)) return first.trim();
  }

  return null;
}

/** Entorno que evita que Blender escriba su configuración en AppData. */
export function blenderEnv() {
  return {
    ...process.env,
    BLENDER_USER_CONFIG: join(ROOT, 'tools', 'blender-user', 'config'),
    BLENDER_USER_SCRIPTS: join(ROOT, 'tools', 'blender-user', 'scripts'),
    BLENDER_USER_EXTENSIONS: join(ROOT, 'tools', 'blender-user', 'extensions'),
    BLENDER_USER_DATAFILES: join(ROOT, 'tools', 'blender-user', 'datafiles'),
  };
}

/** Mensaje de ayuda común cuando no se encuentra Blender. */
export function blenderNotFoundMessage() {
  return [
    'No se encontró blender.exe.',
    'Opciones:',
    '  - Instalar Blender y añadirlo al PATH.',
    '  - Descargar la copia portable:  node tools/fetch-blender.mjs 4.5.17',
    '  - Pasar la ruta explícita:      node tools/<script>.mjs "C:\\ruta\\blender.exe"',
  ].join('\n');
}
