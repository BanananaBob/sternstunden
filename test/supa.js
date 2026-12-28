// Stellt den Supabase-Zugang für Tests nach: gleiche Adressen, aber eine lokale Postgres-Datenbank
// mit den echten SQL-Skripten. Verbindung über die üblichen PG*-Variablen, Datenbank in STERN_DB.
const { spawnSync } = require('child_process'), crypto = require('crypto');
const DB = process.env.STERN_DB || 't', lit = (s) => `$q$${s}$q$`;
const sql = (q) => { const r = spawnSync('psql', ['-qAtX', '-v', 'ON_ERROR_STOP=1', DB], { input: q, encoding: 'utf8' }); if (r.status) throw new Error(r.stderr); return r.stdout.trim(); };
const TYPES = { p_req: 'jsonb', p_family: 'uuid', p_old: 'uuid', p_manual: 'boolean' };
const state = { offline: false, calls: [] };
async function route(r) {
  if (state.offline) return r.abort();
  const q = r.request(), u = new URL(q.url()), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  if (q.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: cors });
  const out = (status, body) => r.fulfill({ status, headers: cors, contentType: 'application/json', body: JSON.stringify(body) });
  const body = JSON.parse(q.postData() || '{}'); state.calls.push(u.pathname);
  const user = (id) => ({ access_token: id, refresh_token: 'r' + id, expires_in: 3600, user: { id } });
  if (u.pathname === '/auth/v1/signup') { const id = crypto.randomUUID(); sql(`insert into auth.users(id) values ('${id}')`); return out(200, user(id)); }
  if (u.pathname === '/auth/v1/token') { const id = body.refresh_token.slice(1); return state.lost === id ? out(400, { code: 400, error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' }) : out(200, user(id)); }
  const fn = u.pathname.split('/').pop(), uid = (q.headers().authorization || '').replace('Bearer ', '');
  if (state.lost === uid) return out(401, { message: 'JWT expired' });
  try {
    const args = Object.entries(body).map(([k, v]) => `${k} => ${v === null ? 'null' : lit(typeof v === 'object' ? JSON.stringify(v) : v)}${TYPES[k] ? '::' + TYPES[k] : ''}`).join(',');
    const t = sql(`begin; set local role authenticated; select set_config('test.uid','${uid}',true) where false; set local test.uid='${uid}'; select to_jsonb(public.${fn}(${args})); commit;`);
    return out(200, t ? JSON.parse(t) : null);
  } catch (e) { return out(400, { code: 'P0001', message: e.message }); }
}
module.exports = { route, state, sql, HOST: 'https://dcmwyzsamofvgqgrpvvq.supabase.co/**' };
