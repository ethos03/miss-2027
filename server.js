const express = require("express");
const { Pool } = require("pg");
const app = express();
app.use(express.json({ limit: "20kb" }));
const url = process.env.DATABASE_URL;
const pool = new Pool({ connectionString: url, ssl: url && url.includes(".render.com") ? { rejectUnauthorized: false } : false });
// Les votes existants sont conservés : on ajoute seulement une colonne.
const ready = pool.query("CREATE TABLE IF NOT EXISTS votes (id text PRIMARY KEY, name text NOT NULL, scores jsonb NOT NULL, updated timestamptz DEFAULT now())")
  .then(() => pool.query("ALTER TABLE votes ADD COLUMN IF NOT EXISTS hidden boolean NOT NULL DEFAULT false"))
  .then(() => pool.query("ALTER TABLE votes ADD COLUMN IF NOT EXISTS ip text"))
  .then(() => pool.query("CREATE TABLE IF NOT EXISTS banned (ip text PRIMARY KEY, name text NOT NULL, created timestamptz DEFAULT now())"))
  .then(() => pool.query("CREATE TABLE IF NOT EXISTS eliminated (id text PRIMARY KEY)"))
  .catch(e => console.error(e));
app.use("/api", (_req, _res, next) => ready.then(() => next()));
// Adresse IP du visiteur : Render passe par Cloudflare, qui la met dans cf-connecting-ip.
const ipOf = req => String(req.get("cf-connecting-ip") || (req.get("x-forwarded-for") || "").split(",")[0] || req.socket.remoteAddress || "").trim();
// Une IP bloquée ne peut plus ni voir les votes ni voter.
app.use("/api/votes", async (req, res, next) => {
  try {
    const r = await pool.query("SELECT 1 FROM banned WHERE ip = $1", [ipOf(req)]);
    if (r.rowCount) return res.status(403).json({ error: "banned" });
    next();
  } catch (e) { res.status(500).json({ error: "db" }); }
});
const clean = raw => Object.fromEntries(Object.entries(raw || {}).filter(([k, v]) => /^m([0-9]|[12][0-9]|30)$/.test(k) && Number.isInteger(v) && v >= 0 && v <= 31));
app.get("/api/votes", async (_req, res) => {
  try {
    const { rows } = await pool.query("SELECT id, name, scores FROM votes WHERE NOT hidden");
    const out = {}; rows.forEach(r => out[r.id] = { name: r.name, scores: r.scores });
    res.set("Cache-Control", "no-store").json(out);
  } catch (e) { res.status(500).json({ error: "db" }); }
});
app.put("/api/votes", async (req, res) => {
  const name = String((req.body || {}).name || "").trim().slice(0, 24);
  const raw = (req.body || {}).scores || {};
  if (!name) return res.status(400).json({ error: "name" });
  const scores = clean(raw);
  // Une note n'est effacée que si la page le demande explicitement (valeur null).
  const removed = Object.keys(raw).filter(k => raw[k] === null);
  try {
    const r = await pool.query("INSERT INTO votes (id,name,scores,updated,ip) VALUES ($1,$2,$3::jsonb,now(),$5) ON CONFLICT (id) DO UPDATE SET name=$2, scores=(votes.scores || $3::jsonb) - $4::text[], updated=now(), ip=$5 WHERE votes.hidden = false", [name.toLowerCase(), name, scores, removed, ipOf(req)]);
    if (!r.rowCount) return res.status(403).json({ error: "hidden" });
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: "db" }); }
});
// Administration : le mot de passe vient de la variable ADMIN_PASSWORD (jamais dans le code).
const crypto = require("crypto");
const hash = v => crypto.createHash("sha256").update(String(v)).digest();
function admin(req, res, next) {
  const pw = process.env.ADMIN_PASSWORD;
  if (!pw) return res.status(503).json({ error: "off" });
  if (!crypto.timingSafeEqual(hash(req.get("x-admin-password") || ""), hash(encodeURIComponent(pw)))) return setTimeout(() => res.status(401).json({ error: "pw" }), 1000);
  next();
}
app.get("/api/admin/profiles", admin, async (_req, res) => {
  try {
    const { rows } = await pool.query("SELECT id, name, scores, hidden, updated, ip FROM votes ORDER BY name");
    res.set("Cache-Control", "no-store").json(rows);
  } catch (e) { res.status(500).json({ error: "db" }); }
});
// Restauration d'une sauvegarde : les notes déjà en base restent prioritaires.
app.post("/api/admin/import", admin, async (req, res) => {
  const b = req.body || {};
  const name = String(b.name || "").trim().slice(0, 24);
  if (!name) return res.status(400).json({ error: "name" });
  try {
    await pool.query("INSERT INTO votes (id,name,scores,hidden) VALUES ($1,$2,$3::jsonb,$4) ON CONFLICT (id) DO UPDATE SET scores = $3::jsonb || votes.scores", [name.toLowerCase(), name, clean(b.scores), b.hidden === true]);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: "db" }); }
});
app.get("/api/admin/bans", admin, async (_req, res) => {
  try { res.set("Cache-Control", "no-store").json((await pool.query("SELECT ip, name FROM banned ORDER BY created DESC")).rows); }
  catch (e) { res.status(500).json({ error: "db" }); }
});
app.post("/api/admin/banip", admin, async (req, res) => {
  const id = String((req.body || {}).id || "");
  try {
    const { rows } = await pool.query("SELECT name, ip FROM votes WHERE id = $1", [id]);
    if (!rows[0] || !rows[0].ip) return res.status(409).json({ error: "noip" });
    if (rows[0].ip === ipOf(req)) return res.status(422).json({ error: "self" });
    await pool.query("INSERT INTO banned (ip,name) VALUES ($1,$2) ON CONFLICT (ip) DO NOTHING", [rows[0].ip, rows[0].name]);
    await pool.query("UPDATE votes SET hidden = true WHERE id = $1", [id]);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: "db" }); }
});
app.post("/api/admin/unbanip", admin, async (req, res) => {
  try { await pool.query("DELETE FROM banned WHERE ip = $1", [String((req.body || {}).id || "")]); res.json({ ok: true }); }
  catch (e) { res.status(500).json({ error: "db" }); }
});
// Miss éliminées : masquées pour tout le monde, leurs notes restent en base.
app.post("/api/admin/elim", admin, async (req, res) => {
  const { id, out } = req.body || {};
  if (!/^m([0-9]|[12][0-9]|30)$/.test(id)) return res.status(400).json({ error: "id" });
  try {
    await pool.query(out === true ? "INSERT INTO eliminated (id) VALUES ($1) ON CONFLICT DO NOTHING" : "DELETE FROM eliminated WHERE id = $1", [id]);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: "db" }); }
});
const SQL = {
  hide: "UPDATE votes SET hidden = true WHERE id = $1",
  restore: "UPDATE votes SET hidden = false WHERE id = $1",
  destroy: "DELETE FROM votes WHERE id = $1 AND hidden = true"
};
app.post("/api/admin/:action", admin, async (req, res) => {
  const sql = Object.hasOwn(SQL, req.params.action) && SQL[req.params.action];
  if (!sql) return res.status(404).json({ error: "action" });
  try { await pool.query(sql, [String((req.body || {}).id || "")]); res.json({ ok: true }); }
  catch (e) { res.status(500).json({ error: "db" }); }
});
app.get("/api/out", async (_req, res) => {
  try { res.set("Cache-Control", "no-store").json((await pool.query("SELECT id FROM eliminated")).rows.map(r => r.id)); }
  catch (e) { res.status(500).json({ error: "db" }); }
});
app.use(express.static("public"));
app.listen(process.env.PORT || 3000);
