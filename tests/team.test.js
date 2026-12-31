// api/team.js on this site: only people and boxes of Mládež. Nobody with a right on the main site can be given, changed or taken anything here, and nobody
// can be made a chief administrator, whoever asks. Against a local Postgres with the main site's tables (ADMIN_TEST_DATABASE_URL). No e-mails leave.
const { test, after } = require("node:test"), assert = require("node:assert"), fs = require("node:fs"), path = require("node:path");
process.env.NODE_ENV = "test"; process.env.RESEND_API_KEY = "re_test"; process.env.BETTER_AUTH_URL = "https://cmm.maltezskyrad.cz"; process.env.BETTER_AUTH_SECRET = "s".repeat(40);
process.env.DATABASE_URL = process.env.ADMIN_TEST_DATABASE_URL || "postgres://postgres@localhost:5544/maltez_admin";
global.fetch = async () => ({ ok: true, status: 200, json: async () => ({ id: "x" }) });
const team = require("../api/team.js"), P = require("../api/_perms.js"), HOST = "cmm.maltezskyrad.cz";
let pool, me;
team._setSessionForTests(async () => ({ ...me }));
after(async () => { if (pool) { await clean(); await pool.end(); } });
const clean = () => pool.query(`with d as (delete from "user" where email like '%@team.cmm.example' returning id) delete from user_perms where user_id in (select id from d)`);
const call = (action, body, query = "&scope=cmm") => new Promise((done, fail) => {
  const res = { statusCode: 200, setHeader() {}, end(s) { done({ status: this.statusCode, ...JSON.parse(s) }); } };
  team({ method: body ? "POST" : "GET", url: `/api/team/?action=${action}${query}`, headers: { host: HOST, origin: `https://${HOST}` }, body }, res).catch(fail);
});

test("only people and boxes of Mládež; everybody else is sent to Správa", async (c) => {
  ({ pool } = await import("../api/_auth.mjs"));
  try { await pool.query("select 1 from audit_log limit 1"); } catch { await pool.end(); pool = null; return c.skip("test database is not available"); }
  await P.tableReady(pool); await clean();
  const add = async (id, perms, { role = P.legacyOf(perms).role, sites = P.legacyOf(perms).sites, banned = false } = {}) => {
    await pool.query(`insert into "user" (id, name, email, role, banned) values ($1, $2, $3, $4, $5)`, ["cmmt-" + id, id, `${id}@team.cmm.example`, role, banned]);
    await pool.query("insert into user_perms (user_id, perms) values ($1, $2)", ["cmmt-" + id, banned ? [] : perms]); await pool.query("insert into user_sites (user_id, sites) values ($1, $2) on conflict (user_id) do update set sites = excluded.sites", ["cmmt-" + id, sites]);
  };
  await add("boss", P.ALL); await add("sef", P.CMM); await add("autor", ["news.cmm"]); await add("oba", ["news.main", "news.cmm"]); await add("clenove", ["members.basic"]); await add("ctenar", ["news.cmm", "mail.see"]); await add("export", ["news.cmm", "office"]); await add("zitra", ["news.cmm", "something.new"]); await add("byvaly", ["members.full", "mail"], { banned: true }); await add("byvalycmm", ["news.cmm"], { banned: true });
  const state = async () => (await pool.query(`select u.id, u.role, u.banned, p.perms, s.sites from "user" u left join user_perms p on p.user_id = u.id left join user_sites s on s.user_id = u.id where u.id <> 'cmmt-autor' order by u.id`)).rows, before = await state();
  // even the chief administrator, with or without the scope in the address
  for (const who of [["boss", P.ALL], ["sef", P.CMM]]) for (const query of ["&scope=cmm", "", "&scope=main"]) {
    me = { id: "cmmt-" + who[0], name: who[0], email: `${who[0]}@team.cmm.example`, role: who[0] === "boss" ? "owner" : "editor", perms: who[1] };
    assert.deepStrictEqual((await call("users", null, query)).users.map((u) => u.name).filter((x) => ["boss", "sef", "autor", "oba", "clenove", "ctenar", "export", "zitra", "byvaly", "byvalycmm"].includes(x)).sort(), ["autor", "byvalycmm", "sef"]);
    // ctenar, export: a box for looking on the main site; zitra: a box this site does not know yet. A save here would lose them
    for (const id of ["boss", "oba", "clenove", "ctenar", "export", "zitra", "byvaly"]) for (const [action, body] of [["set", { perms: ["news.cmm"] }], ["set", { perms: P.ALL }], ["remove", {}], ["resend", {}]]) {
      const r = await call(action, { userId: "cmmt-" + id, ...body }, query); assert.deepStrictEqual([r.status, r.error], [403, "elsewhere"], `${who[0]} ${action} ${id} ${query}`);
    }
    for (const perms of [P.ALL, ["news.cmm", "news.main"], ["access.main"], ["members.basic"], ["news.cmm", "files.see"]]) {
      const r = await call("set", { userId: "cmmt-autor", perms }, query); assert.deepStrictEqual([r.status, r.error], [403, "elsewhere"], perms.join());
      const i = await call("invite", { name: "Nový", email: "novy@team.cmm.example", perms }, query); assert.deepStrictEqual([i.status, i.error], [403, "elsewhere"]);
    }
    const i = await call("invite", { name: "X", email: "clenove@team.cmm.example", perms: ["news.cmm"] }, query); assert.deepStrictEqual([i.status, i.error], [409, "elsewhere"]);
  }
  assert.deepStrictEqual(await state(), before);
  // what the panel is for goes on working
  me = { id: "cmmt-sef", name: "sef", email: "sef@team.cmm.example", role: "editor", perms: P.CMM };
  assert.deepStrictEqual((await call("set", { userId: "cmmt-autor", perms: ["news.cmm", "news.all"] })).user.perms, ["news.cmm", "news.all"]);
  assert.strictEqual((await call("remove", { userId: "cmmt-autor" })).user.removed, true); assert.strictEqual((await call("set", { userId: "cmmt-autor", perms: ["news.cmm"] })).user.removed, false);
  const n = await call("invite", { name: "Nový Autor", email: "novy@team.cmm.example", perms: ["news.cmm"] }); assert.deepStrictEqual([n.status, n.user.scope, n.mailed], [200, "cmm", true]);
  assert.strictEqual((await call("invite", { name: "Nový Autor", email: "novy@team.cmm.example", perms: ["news.cmm"] })).error, "exists");
  me = { ...me, perms: ["access.main", "news.main"] }; assert.strictEqual((await call("users")).status, 403, "a manager of the main site alone has nothing to do here");
});

test("the back office says where to go, in five languages", () => {
  const dir = path.join(__dirname, "../static/sprava/assets"), said = fs.readdirSync(dir).filter((f) => f.endsWith(".js")).flatMap((f) => [...fs.readFileSync(path.join(dir, f), "utf8").matchAll(/"access\.elsewhere":\s*["`]([^"`]+)/g)].map((m) => m[1]));
  assert.strictEqual(said.length, 5); assert.ok(said.every((x) => x.includes("www.maltezskyrad.cz"))); assert.ok(said.some((x) => /ve Správě: Nastavení, Přístupy/.test(x)));
});
