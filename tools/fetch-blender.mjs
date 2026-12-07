/**
 * Descarga Blender portable (ZIP) desde download.blender.org.
 *
 * Uso:
 *   node tools/fetch-blender.mjs [version]
 *
 * Se usa fetch de Node en lugar de curl/Invoke-WebRequest porque en este
 * equipo esos clientes fallan con el proxy TLS del entorno, mientras que
 * fetch funciona.
 */
import { createWriteStream, existsSync, mkdirSync, statSync } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { dirname, join } from 'node:path';

const VERSION = process.argv[2] ?? '4.5.17';
const SERIES = VERSION.split('.').slice(0, 2).join('.');
const FILE = `blender-${VERSION}-windows-x64.zip`;
const URL = `https://download.blender.org/release/Blender${SERIES}/${FILE}`;
const DEST = join(process.cwd(), 'tools', 'downloads', FILE);

mkdirSync(dirname(DEST), { recursive: true });

if (existsSync(DEST) && statSync(DEST).size > 200 * 1024 * 1024) {
  console.log(`[skip] ya existe ${DEST}`);
  process.exit(0);
}

console.log(`[get ] ${URL}`);
const res = await fetch(URL);
if (!res.ok) {
  console.error(`[fail] HTTP ${res.status} ${res.statusText}`);
  process.exit(1);
}

const total = Number(res.headers.get('content-length') ?? 0);
console.log(`[size] ${(total / 1024 / 1024).toFixed(1)} MB`);

let received = 0;
let lastPct = -1;
const stream = Readable.fromWeb(res.body);

stream.on('data', (chunk) => {
  received += chunk.length;
  if (!total) return;
  const pct = Math.floor((received / total) * 100);
  if (pct >= lastPct + 5) {
    lastPct = pct;
    console.log(`[recv] ${pct}% (${(received / 1024 / 1024).toFixed(1)} MB)`);
  }
});

await pipeline(stream, createWriteStream(DEST));
console.log(`[ok  ] ${DEST} (${(statSync(DEST).size / 1024 / 1024).toFixed(1)} MB)`);
