// Ranking for 雪華一閃. Each score is one empty blob whose pathname carries the record,
// so saving never overwrites another player's score and reading needs only a listing.
const { put, list } = require('@vercel/blob');

const PREFIX = 'v1/';
const enc = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const dec = p => { try { return JSON.parse(Buffer.from(p.slice(PREFIX.length).replace(/\.txt$/, ''), 'base64url').toString()); } catch { return null; } };
const cleanName = n => String(n || '').replace(/[\u0000-\u001f\u007f<>&"'`\\]/g, '').trim().slice(0, 10);
const order = (a, b) => b.b - a.b || b.k - a.k || b.t - a.t || a.at - b.at;

async function all() {
  const out = []; let cursor;
  for (let i = 0; i < 10; i++) {
    const r = await list({ prefix: PREFIX, limit: 1000, cursor });
    for (const x of r.blobs) { const s = dec(x.pathname); if (s) out.push(s); }
    if (!r.hasMore) break; cursor = r.cursor;
  }
  return out.sort(order);
}

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  try {
    if (req.method === 'GET') {
      const rows = await all();
      res.setHeader('Cache-Control', 's-maxage=10, stale-while-revalidate=30');
      return res.status(200).json({ total: rows.length, top: rows.slice(0, 20).map(({ n, b, k, t, lv }) => ({ n, b, k, t, lv })) });
    }
    if (req.method === 'POST') {
      let body = req.body;
      if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
      body = body || {};
      const n = cleanName(body.n), b = Math.floor(+body.b), k = Math.floor(+body.k), t = Math.floor(+body.t), lv = Math.floor(+body.lv);
      // reject impossible records: bosses only appear after 3 min and then every ~40 s
      const ok = n && [b, k, t, lv].every(Number.isFinite) && b >= 0 && b <= 60 && k >= 0 && k <= 200000 && t >= 5 && t <= 14400 &&
        lv >= 1 && lv <= 500 && k <= t * 25 + 50 && (b === 0 || t >= 150 + (b - 1) * 35);
      if (!ok) return res.status(400).json({ error: 'この記録は保存できませんでした' });
      const rec = { n, b, k, t, lv, at: Date.now(), r: Math.random().toString(36).slice(2, 8) };
      await put(PREFIX + enc(rec) + '.txt', '1', { access: 'private', addRandomSuffix: false, contentType: 'text/plain' });
      const rows = await all();
      const rank = rows.findIndex(x => x.at === rec.at && x.r === rec.r) + 1;
      return res.status(200).json({ rank, total: rows.length, top: rows.slice(0, 20).map(({ n, b, k, t, lv }) => ({ n, b, k, t, lv })) });
    }
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'GET か POST で送ってください' });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'ランキングに接続できませんでした' });
  }
};
