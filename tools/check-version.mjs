/**
 * Comprueba que el servidor sirve la versión nueva de los modelos.
 */
const base = 'http://127.0.0.1:5173';

const shared = await (await fetch(`${base}/src/scene/machines/shared.tsx`)).text();
const version = /MODEL_VERSION = "([^"]+)"/.exec(shared)?.[1];
console.log('MODEL_VERSION servida:', version);

for (const model of ['packer', 'extruder', 'inspector']) {
  const res = await fetch(`${base}/models/${model}.glb?v=${version}`, {
    signal: AbortSignal.timeout(15000),
  });
  console.log(String(res.status).padEnd(4), String(res.headers.get('content-length')).padStart(8), `${model}.glb`);
}
