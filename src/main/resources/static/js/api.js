/* Backend client. Every call goes to the Spring Boot API with the session cookie. Method names match the old mock layer. */
const API = (() => {
  const day = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
  const paths = { products: '/products', categories: '/categories', suppliers: '/suppliers', sales: '/sales', purchases: '/purchases', movements: '/movements', returns: '/returns' };
  const cache = new Map(); // short GET cache: pages reuse lists; any write clears it
  const req = async (method, url, body) => {
    if (method === 'GET') { const c = cache.get(url); if (c && Date.now() - c.t < 15000) return c.v } else cache.clear();
    const r = await fetch('/api' + url, { method, credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'SBO' }, body: body === undefined ? undefined : JSON.stringify(body) });
    const t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : null } catch { }
    if (r.status === 401 && sessionStorage.getItem('sbo_auth')) { sessionStorage.removeItem('sbo_auth'); location.reload(); throw new Error('Session expired. Please sign in again.') }
    if (!r.ok) throw new Error(j?.message || (r.status === 429 ? 'Too many attempts. Try again later.' : 'Request failed (' + r.status + ')'));
    if (method === 'GET') cache.set(url, { t: Date.now(), v: j });
    return j;
  };
  return {
    day,
    login: (username, password) => req('POST', '/auth/login', { username, password }),
    logout: () => req('POST', '/auth/logout'),
    list: t => req('GET', paths[t]),
    save: (t, o) => o.id ? req('PUT', paths[t] + '/' + o.id, o) : req('POST', paths[t], o),
    remove: (t, id) => req('DELETE', paths[t] + '/' + id),
    adjust: (pid, type, qty, ref) => req('POST', '/stock/adjust', { pid, type, qty, ref }),
    sale: (customer, lines, ex = {}) => req('POST', '/sales', { customer, lines, discount: ex.discount || 0, paid: ex.paid !== false }),
    purchase: (supplier, lines) => req('POST', '/purchases', { supplier, lines }),
    receive: id => req('PATCH', '/purchases/' + id + '/receive'),
    cancelOrder: id => req('PATCH', '/purchases/' + id + '/cancel'),
    markPaid: id => req('PATCH', '/sales/' + id + '/paid'),
    saleReturn: (no, pid, qty) => req('POST', '/returns', { no, pid, qty }),
    settings: () => req('GET', '/settings'),
    saveSettings: o => req('PUT', '/settings', o)
  };
})();
