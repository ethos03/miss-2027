const express = require("express");
const { Pool } = require("pg");
const app = express();
app.use(express.json({ limit: "20kb" }));
const url = process.env.DATABASE_URL;
const pool = new Pool({ connectionString: url, ssl: url && url.includes(".render.com") ? { rejectUnauthorized: false } : false });
pool.query("CREATE TABLE IF NOT EXISTS votes (id text PRIMARY KEY, name text NOT NULL, scores jsonb NOT NULL, updated timestamptz DEFAULT now())").catch(e => console.error(e));
app.get("/api/votes", async (_req, res) => {
  try {
    const { rows } = await pool.query("SELECT id, name, scores FROM votes");
    const out = {}; rows.forEach(r => out[r.id] = { name: r.name, scores: r.scores });
    res.set("Cache-Control", "no-store").json(out);
  } catch (e) { res.status(500).json({ error: "db" }); }
});
app.put("/api/votes", async (req, res) => {
  const name = String((req.body || {}).name || "").trim().slice(0, 24);
  const raw = (req.body || {}).scores || {};
  if (!name) return res.status(400).json({ error: "name" });
  const scores = {};
  for (const [k, v] of Object.entries(raw)) if (/^m([0-9]|[12][0-9]|30)$/.test(k) && Number.isInteger(v) && v >= 0 && v <= 31) scores[k] = v;
  try {
    await pool.query("INSERT INTO votes (id,name,scores,updated) VALUES ($1,$2,$3,now()) ON CONFLICT (id) DO UPDATE SET name=$2, scores=$3, updated=now()", [name.toLowerCase(), name, scores]);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: "db" }); }
});
app.use(express.static("public"));
app.listen(process.env.PORT || 3000);
