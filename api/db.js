const { sql, ready } = require('../lib/db');
const { authed } = require('../lib/auth');

const COLLS = ['vehicles', 'stops'];
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

module.exports = async (req, res) => {
  try {
    if (!authed(req)) return res.status(401).json({ error: 'auth' });
    await ready();

    // ---- read everything (frontend polls this) ----
    if (req.method === 'GET') {
      const rows = await sql`select coll, id, data from docs where coll = any(${COLLS}) order by updated_at`;
      const out = { vehicles: [], stops: [] };
      for (const r of rows) out[r.coll].push({ id: r.id, data: r.data });
      return res.status(200).json(out);
    }

    // ---- write: {ops:[{t:'set'|'update'|'delete', c, id, data}]} ----
    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
      const ops = Array.isArray(body.ops) ? body.ops : [];
      if (!ops.length) return res.status(200).json({ ok: true, n: 0 });
      if (ops.length > 500) return res.status(400).json({ error: 'too many ops' });

      const q = [];
      for (const o of ops) {
        if (!COLLS.includes(o.c) || !ID_RE.test(String(o.id))) {
          return res.status(400).json({ error: 'bad collection/id' });
        }
        if (o.t === 'delete') {
          q.push(sql`delete from docs where coll = ${o.c} and id = ${o.id}`);
        } else if (o.t === 'set' || o.t === 'update') {
          const json = JSON.stringify(o.data && typeof o.data === 'object' ? o.data : {});
          if (json.length > 200000) return res.status(400).json({ error: 'doc too large' });
          if (o.t === 'set') {
            q.push(sql`insert into docs (coll, id, data) values (${o.c}, ${o.id}, ${json}::jsonb)
                       on conflict (coll, id) do update set data = excluded.data, updated_at = now()`);
          } else {
            q.push(sql`update docs set data = data || ${json}::jsonb, updated_at = now()
                       where coll = ${o.c} and id = ${o.id}`);
          }
        } else {
          return res.status(400).json({ error: 'bad op' });
        }
      }
      await sql.transaction(q);
      return res.status(200).json({ ok: true, n: q.length });
    }

    return res.status(405).json({ error: 'method not allowed' });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: e.message });
  }
};
