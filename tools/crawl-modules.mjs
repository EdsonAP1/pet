/**
 * Rastrea la cadena de módulos como lo haría el navegador.
 *
 * Empieza por el HTML y sigue cada `import` servido por Vite. Detecta enlaces
 * a chunks inexistentes, que es la causa típica de una página en blanco sin
 * errores en consola.
 */
const BASE = 'http://127.0.0.1:5173';
const seen = new Set();
const failures = [];
let fetched = 0;

function extractImports(code) {
  const specs = new Set();
  const patterns = [
    /import\s+[^'"]*?from\s*["']([^"']+)["']/g,
    /import\s*["']([^"']+)["']/g,
    /import\(\s*["']([^"']+)["']\s*\)/g,
    /new\s+URL\(\s*["']([^"']+)["']/g,
  ];
  for (const pattern of patterns) {
    let match;
    while ((match = pattern.exec(code)) !== null) specs.add(match[1]);
  }
  return [...specs];
}

async function walk(url) {
  if (seen.has(url) || fetched > 220) return;
  seen.add(url);
  fetched += 1;

  let res;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(30000) });
  } catch (error) {
    failures.push(`${url} → ${error.message}`);
    return;
  }
  if (res.status !== 200) {
    failures.push(`${url} → HTTP ${res.status}`);
    return;
  }

  const type = res.headers.get('content-type') ?? '';
  if (!type.includes('javascript') && !type.includes('typescript')) return;

  const code = await res.text();
  for (const spec of extractImports(code)) {
    if (!spec.startsWith('/') && !spec.startsWith(BASE)) continue;
    const next = spec.startsWith('http') ? spec : `${BASE}${spec}`;
    await walk(next);
  }
}

await walk(`${BASE}/src/main.tsx`);
console.log(`módulos recorridos: ${seen.size}`);
if (failures.length > 0) {
  console.log('\nENLACES ROTOS:');
  failures.slice(0, 25).forEach((failure) => console.log(' -', failure));
  process.exit(1);
}
console.log('Cadena de módulos completa y correcta');
