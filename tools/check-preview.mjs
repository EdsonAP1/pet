/**
 * Comprueba la versión de producción servida por `vite preview`.
 */
const BASE = 'http://localhost:4173';

const indexRes = await fetch(`${BASE}/`, { signal: AbortSignal.timeout(15000) });
const html = await indexRes.text();
console.log(indexRes.status, 'index.html', html.length, 'bytes');

const scripts = [...html.matchAll(/src="([^"]+\.js)"/g)].map((match) => match[1]);
const styles = [...html.matchAll(/href="([^"]+\.css)"/g)].map((match) => match[1]);

for (const asset of [...scripts, ...styles]) {
  const url = `${BASE}/${asset.replace(/^\.?\//, '')}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
  console.log(String(res.status).padEnd(4), String(res.headers.get('content-length') ?? '0').padStart(8), asset);
}

for (const model of ['worker.glb', 'packer.glb', 'truck.glb']) {
  const res = await fetch(`${BASE}/models/${model}`, { signal: AbortSignal.timeout(20000) });
  console.log(String(res.status).padEnd(4), String(res.headers.get('content-length') ?? '0').padStart(8), `models/${model}`);
}
