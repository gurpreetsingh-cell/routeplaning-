
const { get, put } = require('@vercel/blob');
const { authed } = require('../lib/auth');

const PATH = 'pickup-crm/data.json';
const COLLS = ['vehicles', 'stops'];
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const MAX_OPS = 500;
const MAX_DOC = 200000;
const MAX_RETRIES = 6;

function token() {
  const t = process.env.CRM_BLOB_READ_WRITE_TOKEN;
  if (!t) throw new Error('CRM_BLOB_READ_WRITE_TOKEN not configured');
  return t;
}

function emptyState() {
  return { vehicles: {}, stops: {} };
}

function isConflict(e) {
  const name = String(e && e.name || '');
  const status = e && (e.status || e.statusCode);
  return /Precondition|AlreadyExists|Conflict/i.test(name) ||
    status === 409 || status === 412;
}

async function readState() {
  const blob = await get(PATH, {
    access: 'private',
    token: token(),
    useCache: false
  });

  if (!blob) {
    return { state: emptyState(), etag: null };
  }

  const raw = await new Response(blob.stream).text();
  const data = JSON.parse(raw);

  return {
    state: {
      vehicles: data.vehicles || {},
      stops: data.stops || {}
    },
    etag: blob.blob.etag
  };
}

function applyOps(state, ops) {
  for (const o of ops) {
    if (!o || !COLLS.includes(o.c) ||
        !ID_RE.test(String(o.id || ''))) {
      throw new Error('Invalid collection or document ID');
    }

    if (o.t === 'delete') {
      delete state[o.c][o.id];
      continue;
    }

    if (o.t !== 'set' && o.t !== 'update') {
      throw new Error('Invalid operation');
    }

    const data = o.data &&
      typeof o.data === 'object' &&
      !Array.isArray(o.data) ? o.data : {};

    const json = JSON.stringify(data);

    if (json.length > MAX_DOC) {
      throw new Error('Document too large');
    }

    if (o.t === 'set') {
      state[o.c][o.id] = data;
    } else if (state[o.c][o.id]) {
      state[o.c][o.id] = {
        ...state[o.c][o.id],
        ...data
      };
    }
  }

  return state;
}

async function saveOps(ops) {
  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    const current = await readState();
    const next = applyOps(current.state, ops);

    const options = {
      access: 'private',
      token: token(),
      contentType: 'application/json',
      allowOverwrite: !!current.etag,
      cacheControlMaxAge: 60
    };

    if (current.etag) {
      options.ifMatch = current.etag;
    }

    try {
      await put(PATH, JSON.stringify(next), options);
      return;
    } catch (e) {
      if (!isConflict(e)) throw e;
      // Another team member saved first.
      // Read the latest file and reapply these operations.
    }
  }

  const err = new Error(
    'Another user is updating CRM data. Please retry.'
  );
  err.statusCode = 409;
  throw err;
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');

  try {
    if (!authed(req)) {
      return res.status(401).json({ error: 'auth' });
    }

    if (req.method === 'GET') {
      const { state } = await readState();

      const out = { vehicles: [], stops: [] };

      for (const c of COLLS) {
        out[c] = Object.entries(state[c])
          .map(([id, data]) => ({ id, data }));
      }

      return res.status(200).json(out);
    }

    if (req.method === 'POST') {
      const body = typeof req.body === 'string'
        ? JSON.parse(req.body || '{}')
        : req.body || {};

      const ops = Array.isArray(body.ops) ? body.ops : [];

      if (ops.length > MAX_OPS) {
        return res.status(400).json({ error: 'too many ops' });
      }

      if (!ops.length) {
        return res.status(200).json({ ok: true, n: 0 });
      }

      await saveOps(ops);

      return res.status(200).json({
        ok: true,
        n: ops.length
      });
    }

    return res.status(405).json({
      error: 'method not allowed'
    });

  } catch (e) {
    console.error('CRM storage error:', e);

    return res.status(e.statusCode || 500).json({
      error: e.message || 'CRM storage failed'
    });
  }
};
