// Sign-in through api/auth.js as the world reaches it, against a local Postgres with the main site's tables (ADMIN_TEST_DATABASE_URL; its scripts/auth-schema.sql
// and scripts/admin-schema.sql). With MAIN_SITE=<path of a maltezskyrad checkout> also both sites together, as they share accounts and database. No e-mails leave.
const { test, after } = require("node:test");
const assert = require("node:assert"), http = require("node:http"), crypto = require("node:crypto"), path = require("node:path");
const { Client } = require("pg");
process.env.NODE_ENV = "test"; process.env.RESEND_API_KEY = "re_test";
process.env.DATABASE_URL = process.env.ADMIN_TEST_DATABASE_URL || "postgres://postgres@localhost:5544/maltez_admin";
const sent = [], PW = "Spravne-heslo-1", NEW = "Nove-heslo-12345";
global.fetch = async (u, o) => { assert.strictEqual(String(u), "https://api.resend.com/emails"); sent.push(JSON.parse(o.body)); return { ok: true, status: 200, json: async () => ({ id: "x" }) }; };
let queries = 0;
const count = (C) => { const q0 = C.prototype.query; C.prototype.query = function (...a) { queries++; return q0.apply(this, a); }; };
count(Client);

// a site: its own address and (as it may be) its own secret, read by the code from the environment
const site = (root, host, secret) => ({ root, host, use() { process.env.BETTER_AUTH_URL = `https://${host}`; process.env.BETTER_AUTH_SECRET = secret; },
  async load() { if (this.auth) return this; this.use(); this.handler = require(path.join(root, "api/auth.js")); const m = await import(path.join(root, "api/_auth.mjs")); this.auth = m.auth; this.pool = m.pool; this.ctx = await m.auth.$context; return this; } });
const CMM = site(path.join(__dirname, ".."), "cmm.maltezskyrad.cz", "c".repeat(20) + "mm-secret-for-tests"), MAIN = process.env.MAIN_SITE && site(path.resolve(process.env.MAIN_SITE), "www.maltezskyrad.cz", "m".repeat(20) + "ain-secret-for-tests");
const editor = (s) => `https://${s.host}/sprava/`;
const t = (n, fn, need = true) => test(n, async (c) => {
  if (!need) return c.skip("MAIN_SITE is not set");
  const db = new Client({ connectionString: process.env.DATABASE_URL });
  try { await db.connect(); await db.query("select 1 from audit_log limit 1"); } catch { return c.skip("test database is not available"); } finally { await db.end().catch(() => {}); }
  await CMM.load(); if (need !== true) await MAIN.load();
  await fn(c);
});
after(async () => { for (const s of [CMM, MAIN]) if (s && s.pool) await s.pool.end(); });
const q = (s, a) => CMM.pool.query(s, a);

// a browser: cookies for each site; every request from its own address, so that no rate limit is met
class Browser {
  constructor(ip) { this.ip = ip; this.jars = new Map(); }
  jar(s) { if (!this.jars.has(s)) this.jars.set(s, new Map()); return this.jars.get(s); }
  async go(s, url, body, headers = {}) {
    s.use();
    const [p, qs = ""] = url.split("?"), method = body === undefined ? "GET" : "POST", jar = this.jar(s), srv = http.createServer(s.handler); await new Promise((r) => srv.listen(0, r));
    try {
      return await new Promise((done, fail) => {
        const rq = http.request({ port: srv.address().port, path: `/api/auth?__p=${p}${qs && "&" + qs}`, method, headers: { host: s.host, "x-forwarded-for": this.ip || `10.66.${crypto.randomInt(250)}.${crypto.randomInt(250)}`, "user-agent": "UA " + crypto.randomUUID(), cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; "), ...(method === "POST" ? { origin: `https://${s.host}`, "content-type": "application/json" } : {}), ...headers } }, (r) => {
          for (const x of r.headers["set-cookie"] || []) { const [, k, v] = /^([^=]+)=([^;]*)/.exec(x); if (!v || /max-age=0/i.test(x)) jar.delete(k); else jar.set(k, v); }
          let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => done({ status: r.statusCode, h: r.headers, body: (() => { try { return JSON.parse(d); } catch { return null; } })() }));
        });
        rq.on("error", fail); rq.end(body === undefined ? undefined : JSON.stringify(body));
      });
    } finally { srv.close(); srv.closeAllConnections(); }
  }
  open(url) { const u = new URL(url), s = [CMM, MAIN].find((x) => x && x.host === u.host); return this.go(s, u.pathname.replace("/api/auth/", "") + u.search); }  // a link in an e-mail
  signedIn(s) { return [...this.jar(s).keys()].some((k) => /session_token$/.test(k)); }
  // password, and the code from the e-mail when it is asked for → was it?
  async signIn(s, email, password = PW) {
    const r = await this.go(s, "sign-in/email", { email, password });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    if (!r.body.twoFactorRedirect) return false;
    sent.length = 0; assert.strictEqual((await this.go(s, "two-factor/send-otp", {})).status, 200);
    assert.deepStrictEqual(sent.map((m) => m.to), [email], "the code goes to the person signing in");
    assert.strictEqual((await this.go(s, "two-factor/verify-otp", { code: /letter-spacing:\.14em[^>]*>(\d+)</.exec(sent[0].html)[1], trustDevice: true })).status, 200);
    return true;
  }
}
async function person(name, { role = "editor", password = PW } = {}) {
  const email = name.toLowerCase().replace(/\W/g, "") + "@cmm.example.cz";
  await q('delete from "user" where email = $1', [email]);
  const u = await CMM.ctx.internalAdapter.createUser({ name, email, emailVerified: true, role });
  if (password) await CMM.ctx.internalAdapter.linkAccount({ userId: u.id, providerId: "credential", accountId: u.id, password: await CMM.ctx.password.hash(password) });
  return { id: u.id, email };
}
const gone = (...p) => q('delete from "user" where id = any($1)', [p.map((x) => x.id)]);
// asks site s for a link that lands at site to → { url, token, hours }
const askLink = async (s, email, to = s) => {
  sent.length = 0; assert.strictEqual((await new Browser().go(s, "request-password-reset", { email, redirectTo: editor(to) })).status, 200);
  const url = /href="(https:\/\/[^"]+\/api\/auth\/reset-password\/[^"]+)"/.exec(sent[0].html)[1].replace(/&amp;/g, "&"), token = /reset-password\/([\w-]+)/.exec(url)[1];
  return { url, token, hours: Math.round((await q(`select extract(epoch from "expiresAt" - now()) / 3600 as h from "verification" where identifier = $1`, ["reset-password:" + token])).rows[0].h) };
};

t("only what the editor calls is open; nobody acts as somebody else; own sign-outs are logged; made-up requests ask the database nothing", async () => {
  const boss = await person("Mládež Šéf", { role: "owner" }), other = await person("Mládež Jiný", { role: "owner" }), b = new Browser();
  await b.signIn(CMM, boss.email);
  const open = ["sign-in/email", "sign-out", "request-password-reset", "reset-password", "reset-password/:token", "change-password", "two-factor/send-otp", "two-factor/verify-otp", "my-settings", "my-sessions", "revoke-my-session", "revoke-other-sessions"];
  const all = [...new Set(Object.values(CMM.auth.api).map((e) => e.path).filter(Boolean))].map((p) => p.slice(1)), n = queries;
  assert.ok(all.includes("admin/impersonate-user") && open.every((p) => all.includes(p)));
  for (const p of all.filter((x) => !open.includes(x))) for (const d of [{ userId: other.id, role: "owner", newPassword: NEW }, undefined]) assert.strictEqual((await b.go(CMM, p.replace(/:\w+/, "x"), d)).status, 404, p);
  assert.strictEqual((await b.go(CMM, "admin%2Fimpersonate-user", { userId: other.id })).status, 404);
  assert.strictEqual((await b.go(CMM, "x%3Fy", {})).status, 400);
  const fake = { cookie: `__Secure-better-auth.session_token=${"x".repeat(32)}.${encodeURIComponent(crypto.createHash("sha256").update("x").digest("base64"))}` };
  assert.deepStrictEqual([(await b.go(CMM, "my-sessions", undefined, fake)).status, (await b.go(CMM, "sign-in/email", {}, { origin: "https://evil.example" })).status, (await b.go(CMM, "two-factor/send-otp", {}, fake)).status], [401, 403, 401]);
  assert.strictEqual(await CMM.auth.api.getSession({ headers: new Headers({ ...fake, host: CMM.host }) }), null);
  assert.strictEqual(queries, n);
  await q(`update "session" set "impersonatedBy" = $2 where "userId" = $1`, [boss.id, other.id]);
  assert.strictEqual((await b.go(CMM, "my-settings")).status, 401);
  assert.strictEqual(await CMM.auth.api.getSession({ headers: new Headers({ cookie: [...b.jar(CMM)].map(([k, v]) => `${k}=${v}`).join("; "), host: CMM.host }) }), null);
  await q(`update "session" set "impersonatedBy" = null where "userId" = $1`, [boss.id]);
  assert.strictEqual((await b.go(CMM, "revoke-other-sessions", {})).status, 200);
  assert.strictEqual((await q("select 1 from audit_log where action = 'sessions revoked' and actor like $1", [`%<${boss.email}>`])).rowCount > 0, true);
  await gone(boss, other);
});

t("forgotten password 1 hour and the code asked; invitation 3 days without a second code; the alert has no password link", async () => {
  const p = await person("Mládež Zapomněla"), i = await person("Mládež Nová", { password: null }), b = new Browser(), link = await askLink(CMM, p.email);
  assert.strictEqual(link.hours, 1); assert.match(sent[0].html, /platí 1 hodinu/);
  await b.open(link.url); assert.strictEqual((await b.go(CMM, "reset-password", { token: link.token, newPassword: NEW })).status, 200);
  assert.strictEqual(await b.signIn(CMM, p.email, NEW), true);
  const inv = await askLink(CMM, i.email); assert.strictEqual(inv.hours, 72);
  assert.strictEqual((await b.go(CMM, "reset-password", { token: inv.token, newPassword: NEW })).status, 200);
  assert.strictEqual(await b.signIn(CMM, i.email, NEW), false);
  await new Browser("10.67.1.1").signIn(CMM, p.email, NEW); await new Browser("10.67.1.2").signIn(CMM, p.email, NEW);
  assert.ok(sent.at(-1).html.includes(`https://${CMM.host}/sprava/?forgot=1#/ucet`) && !/reset-password/.test(sent.at(-1).html));
  await gone(p, i);
});

t("both sites, one account: a reset started on one and finished on the other, trusted devices, an invitation", async () => {
  for (const [from, to] of [[MAIN, CMM], [CMM, MAIN]]) {
    const p = await person("Oba Weby"), x = await person("Někdo Cizí"), b = new Browser();
    assert.deepStrictEqual([await b.signIn(from, p.email), await b.signIn(to, p.email)], [true, true], "a trusted device is trusted on its own site");
    for (const s of [from, to]) { await b.go(s, "sign-out", {}); assert.strictEqual(await b.signIn(s, p.email), false); }
    const link = await askLink(from, p.email, to); assert.strictEqual(link.hours, 1);
    const r = await b.open(link.url); assert.strictEqual(r.h.location, `${editor(to)}?token=${link.token}`);
    await b.signIn(to, x.email);  // somebody else on the site where the form is
    assert.strictEqual((await b.go(to, "reset-password", { token: link.token, newPassword: NEW })).status, 200);
    assert.ok(!b.signedIn(to)); assert.strictEqual((await q('select 1 from "session" where "userId" = $1', [p.id])).rowCount, 0, "signed out on both");
    assert.deepStrictEqual([await b.signIn(to, p.email, NEW), await b.signIn(from, p.email, NEW)], [true, true], "the code on both");
    const i = await person("Pozvaná Oba", { password: null }), c = new Browser(), inv = await askLink(from, i.email, to);
    assert.strictEqual(inv.hours, 72); assert.strictEqual((await c.open(inv.url)).h.location, `${editor(to)}?token=${inv.token}`);
    assert.strictEqual((await c.go(to, "reset-password", { token: inv.token, newPassword: NEW })).status, 200);
    assert.deepStrictEqual([await c.signIn(to, i.email, NEW), await c.signIn(from, i.email, NEW)], [false, true]);
    await gone(p, x, i);
  }
}, !!MAIN && "main");

t("a session ended by the server: the first sign-in after it works at once, on a known device and on a new one", async () => {
  const p = await person("Vypršel Večer"), known = new Browser(), other = new Browser();
  await known.signIn(CMM, p.email); await other.signIn(CMM, p.email);
  for (const how of [`delete from "session" where "userId" = $1`, `update "session" set "expiresAt" = now() - interval '1 minute' where "userId" = $1`]) {
    if (!known.signedIn(CMM)) await known.signIn(CMM, p.email);
    await q(how, [p.id]); assert.ok(known.signedIn(CMM), "the browser still holds the old cookie");
    assert.strictEqual(await known.signIn(CMM, p.email), false, "a known device needs no code"); assert.ok(known.signedIn(CMM), "the new cookie was deleted again"); assert.strictEqual((await known.go(CMM, "my-settings")).status, 200);
    await q(how, [p.id]); for (const k of [...other.jar(CMM).keys()]) if (/trust_device/.test(k)) other.jar(CMM).delete(k);
    assert.strictEqual(await other.signIn(CMM, p.email), true, "a new device still needs the code"); assert.strictEqual((await other.go(CMM, "my-settings")).status, 200);
    // a wrong password with an old cookie opens nothing
    await q(how, [p.id]); assert.strictEqual((await known.go(CMM, "sign-in/email", { email: p.email, password: "Spatne-heslo-9" })).status, 401); assert.strictEqual((await known.go(CMM, "my-settings")).status, 401);
  }
  await gone(p);
});
