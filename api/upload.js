
const { put, del } = require('@vercel/blob');
const { authed } = require('../lib/auth');

const MAX = 4.4 * 1024 * 1024; // 4.4 MB
const OK_TYPES = /^(image\/(jpeg|png|webp|gif)|application\/pdf)$/i;

function blobToken() {
  const token = process.env.POD_BLOB_READ_WRITE_TOKEN;

  if (!token) {
    throw new Error('POD_BLOB_READ_WRITE_TOKEN not configured');
  }

  return token;
}

async function readRaw(req) {
  const chunks = [];
  let size = 0;

  for await (const chunk of req) {
    size += chunk.length;

    if (size > MAX) {
      throw Object.assign(
        new Error('File 4 MB se badi hai'),
        { code: 413 }
      );
    }

    chunks.push(chunk);
  }

  return Buffer.concat(chunks);
}

module.exports = async (req, res) => {
  try {
    // Authentication
    if (!authed(req)) {
      return res.status(401).json({ error: 'auth' });
    }

    // Upload POD
    if (req.method === 'POST') {
      const ct = String(req.headers['x-ctype'] || '');

      if (!OK_TYPES.test(ct)) {
        return res.status(400).json({
          error: 'Sirf image ya PDF allowed hai'
        });
      }

      const name = decodeURIComponent(
        String(req.headers['x-filename'] || 'pod')
      )
        .replace(/[^\w.\- ]+/g, '_')
        .slice(0, 80) || 'pod';

      const buf = await readRaw(req);

      if (!buf.length) {
        return res.status(400).json({
          error: 'Empty file'
        });
      }

      const blob = await put('pod/' + name, buf, {
        access: 'public',
        addRandomSuffix: true,
        contentType: ct,
        token: blobToken()
      });

      return res.status(200).json({
        id: blob.pathname,
        url: blob.url,
        contentType: ct
      });
    }

    // Delete POD
    if (req.method === 'DELETE') {
      const body = typeof req.body === 'string'
        ? JSON.parse(req.body || '{}')
        : req.body || {};

      const url = String(body.url || '');

      if (
        !/^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\//i.test(url)
      ) {
        return res.status(400).json({
          error: 'Invalid POD URL'
        });
      }

      await del(url, {
        token: blobToken()
      });

      return res.status(200).json({
        ok: true
      });
    }

    return res.status(405).json({
      error: 'method not allowed'
    });

  } catch (e) {
    console.error('POD upload error:', e);

    return res.status(e.code === 413 ? 413 : 500).json({
      error: e.message || 'POD upload failed'
    });
  }
};
