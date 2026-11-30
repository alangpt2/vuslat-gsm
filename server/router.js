export const routes = [];

/**
 * route('GET', '/api/products/:id', handler, { auth: 'user' | 'admin' | 'none' })
 * handler(ctx) => JSON'a çevrilecek değer. ctx = { req, res, params, query, body, user }
 */
export function route(method, pattern, handler, { auth = 'user' } = {}) {
  const keys = [];
  const re = new RegExp(
    '^' + pattern.replace(/:(\w+)/g, (_, k) => (keys.push(k), '([^/]+)')) + '/?$'
  );
  routes.push({ method, re, keys, handler, auth });
}

export function match(method, pathname) {
  let pathMatched = false;
  for (const r of routes) {
    const m = r.re.exec(pathname);
    if (!m) continue;
    pathMatched = true;
    if (r.method !== method) continue;
    const params = {};
    r.keys.forEach((k, i) => (params[k] = decodeURIComponent(m[i + 1])));
    return { route: r, params };
  }
  return pathMatched ? { methodNotAllowed: true } : null;
}
