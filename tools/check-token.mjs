/**
 * Diagnóstico del token de GitHub: muestra la cuenta autenticada y los
 * permisos concedidos, sin revelar el token.
 */
const token = process.env.GH_TOKEN_CHECK;
if (!token) {
  console.error('Falta GH_TOKEN_CHECK');
  process.exit(1);
}

const res = await fetch('https://api.github.com/user', {
  headers: {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'plasticsim-check',
  },
});

console.log('estado HTTP:', res.status);
if (res.status !== 200) {
  console.log('el token no es válido o ha caducado');
  process.exit(1);
}

const user = await res.json();
const scopes = res.headers.get('x-oauth-scopes');
const accepted = res.headers.get('x-accepted-oauth-scopes');

console.log('cuenta:', user.login);
console.log('scopes classic:', scopes === null ? '(ninguno)' : scopes || '(vacio)');
console.log('scopes aceptados:', accepted ?? '(no informado)');

// Permiso real de escritura sobre el repositorio destino.
const repo = await fetch('https://api.github.com/repos/EdsonAP1/pet', {
  headers: {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'plasticsim-check',
  },
});
if (repo.status === 200) {
  const data = await repo.json();
  console.log('repo encontrado:', data.full_name);
  console.log('permisos:', JSON.stringify(data.permissions ?? {}));
} else {
  console.log('repo: HTTP', repo.status);
}
