const { put, del } = require('@vercel/blob');
const { authed } = require('../lib/auth');

const MAX = 4.4 * 1024 * 1024; // Vercel function body limit is 4.5 MB
const OK_TYPES = /^(image\/(jpeg|png|webp|gif)|application\/pdf)$/i;

async function readRaw(req) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > MAX) throw Object.assign(new Error('File 4 MB se badi hai'), { code: 413 });
    chunks.push(c);
  }
  return Buffer.concat(chunks);
}

module.exports = async (req, res) => {
  try {
    if (!authed(req)) return res.status(401).json({ error: 'auth' });

    if (req.method === 'POST') {
      const ct = String(req.headers['x-ctype'] || '');
      if (!OK_TYPES.test(ct)) return res.status(400).json({ error: 'Sirf image ya PDF allowed hai' });
      const name = decodeURIComponent(String(req.headers['x-filename'] || 'pod')).replace(/[^\w.\- ]+/g, '_').slice(0, 80) || 'pod';
      const buf = await readRaw(req);
      const blob = await put('pod/' + name, buf, {
        access: 'public',
        addRandomSuffix: true, // unguessable URL
        contentType: ct,
      });
      return res.status(200).json({ id: blob.pathname, url: blob.url, contentType: ct });
    }

    if (req.method === 'DELETE') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
      if (!/^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\//i.test(body.url || '')) {
        return res.status(400).json({ error: 'bad url' });
      }
      await del(body.url);
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: 'method not allowed' });
  } catch (e) {
    console.error(e);
    return res.status(e.code === 413 ? 413 : 500).json({ error: e.message });
  }
};
