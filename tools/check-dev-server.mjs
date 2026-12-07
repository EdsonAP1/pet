/**
 * Comprobación rápida del servidor de desarrollo: descarga los módulos que
 * pide el navegador y detecta errores de transformación o de resolución.
 */
const urls = [
  'http://127.0.0.1:5173/',
  'http://127.0.0.1:5173/src/main.tsx',
  'http://127.0.0.1:5173/src/App.tsx',
  'http://127.0.0.1:5173/src/simulation/engine/SimulationEngine.ts',
  'http://127.0.0.1:5173/src/components/StatsPanel.tsx',
  'http://127.0.0.1:5173/src/scene/factory/FactoryScene.tsx',
  'http://127.0.0.1:5173/src/scene/logistics/Logistics.tsx',
  'http://127.0.0.1:5173/src/components/FollowPanel.tsx',
  'http://127.0.0.1:5173/src/scene/animations/FollowCamera.tsx',
  'http://127.0.0.1:5173/src/scene/workers/Workers.tsx',
  'http://127.0.0.1:5173/models/packer.glb',
  'http://127.0.0.1:5173/models/worker.glb',
];

let failures = 0;
for (const url of urls) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
    const body = await res.text();
    const broken =
      res.status !== 200 ||
      body.includes('Internal Server Error') ||
      body.includes('PARSE_ERROR') ||
      body.includes('Failed to resolve');
    console.log(
      (broken ? 'FALLO' : 'ok   '),
      String(res.status),
      String(body.length).padStart(7),
      url,
    );
    if (broken) {
      failures += 1;
      console.log(body.slice(0, 600));
    }
  } catch (error) {
    failures += 1;
    console.log('ERR  ', url, error.message);
  }
}

console.log(failures === 0 ? '\nTodo correcto' : `\n${failures} módulos con problemas`);
process.exit(failures === 0 ? 0 : 1);
