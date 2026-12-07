const { makeToken, checkPassword } = require('../lib/auth');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    if (!checkPassword(body.password)) {
      await new Promise((r) => setTimeout(r, 800)); // slow down brute force
      return res.status(401).json({ error: 'Galat password' });
    }
    return res.status(200).json({ token: makeToken() });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
};
