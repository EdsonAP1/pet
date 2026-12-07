/**
 * Comprueba que las dependencias precompiladas por Vite (y la hoja de estilos)
 * se sirven correctamente. Un chunk roto deja la página en blanco sin que el
 * servidor dé error en los módulos de src.
 */
const urls = [
  'http://127.0.0.1:5173/node_modules/.vite/deps/react.js',
  'http://127.0.0.1:5173/node_modules/.vite/deps/react-dom_client.js',
  'http://127.0.0.1:5173/node_modules/.vite/deps/react-three-fiber.js',
  'http://127.0.0.1:5173/node_modules/.vite/deps/@react-three_drei.js',
  'http://127.0.0.1:5173/node_modules/.vite/deps/three.js',
  'http://127.0.0.1:5173/node_modules/.vite/deps/chart_js.js',
  'http://127.0.0.1:5173/src/styles/global.css',
  'http://127.0.0.1:5173/src/dashboard/chartSetup.ts',
  'http://127.0.0.1:5173/src/components/ErrorBoundary.tsx',
  'http://127.0.0.1:5173/src/scene/factory/geometry.ts',
];

let failures = 0;
for (const url of urls) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
    const body = await res.text();
    const broken =
      res.status !== 200 ||
      body.includes('Internal Server Error') ||
      body.includes('PARSE_ERROR') ||
      body.startsWith('<!doctype html>');
    console.log((broken ? 'FALLO' : 'ok   '), String(res.status).padStart(4), String(body.length).padStart(8), url);
    if (broken) {
      failures += 1;
      console.log('   >>', body.slice(0, 240).replace(/\s+/g, ' '));
    }
  } catch (error) {
    failures += 1;
    console.log('ERR  ', url, error.message);
  }
}
console.log(failures === 0 ? '\nDependencias correctas' : `\n${failures} recursos con problemas`);
