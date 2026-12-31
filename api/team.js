// /api/team: user management for holders of access.cmm (the Users panel of the Mládež news editor). This site's own copy: it knows only people and
// boxes of Mládež (api/_perms.js CMM). Anybody with a right on the main site is changed there, in Správa → Přístupy, where the e-mailed code is asked
// for first; here the answer is 403 "elsewhere". It needs only api/_auth.mjs and _perms.js (with _sites.js).
//   GET  ?action=users                              the people of Mládež, removed ones too
//   POST ?action=invite  { name, email, lang, perms } a new account with these boxes and an invitation e-mail
//   POST ?action=set     { userId, perms }           new boxes (also gives a removed person access again)
//   POST ?action=resend  { userId }                  the invitation / password link again
//   POST ?action=remove  { userId }                  ban (reversible) and no boxes; their sessions end
// (scope=cmm in the address, sent by the editor, is no longer needed.) Rules (api/_perms.js mayManage): a manager handles only people of their lists whose boxes are all their own, and gives only
// boxes they hold. The last holder of access.main / access.cmm and the last Hlavní správce (owner) cannot lose it. Better Auth's
// own /api/auth/admin/* stays for the owner only (adminRoles); every change here is written to audit_log with who did it.
const P = require("./_perms.js");

const LANGS = ["cs", "en", "de", "fr", "it"];
const EMAIL = /^[^\s@<>"',;()]+@[^\s@<>"',;()]+\.[^\s@<>"',;()]+$/;  // as api/_admin.js
const MANAGE = ["access.main", "access.cmm"];

let loadAuth = () => import("./_auth.mjs");
let testSession = null;
const _setSessionForTests = (fn) => { if (process.env.NODE_ENV !== "test") throw new Error("only with NODE_ENV=test"); testSession = fn; };

async function session(req, pool) {
  let user = null;
  if (testSession) user = await testSession(req);
  else if (/session_token=/.test(req.headers.cookie || "")) {
    const { auth } = await loadAuth();
    const s = await auth.api.getSession({ headers: new Headers(Object.entries(req.headers).map(([k, v]) => [k, String(v)])) });
    if (s && !s.user.banned) user = { id: s.user.id, name: s.user.name, email: s.user.email, role: s.user.role || "editor" };
  }
  if (user && !user.perms) user.perms = await P.permsOf(pool, user);
  return user;
}

const json = (res, status, data) => { res.statusCode = status; res.setHeader("Content-Type", "application/json; charset=utf-8"); res.setHeader("Cache-Control", "no-store"); res.end(JSON.stringify(data)); };
const MAX_JSON = 64 * 1024;
async function readJson(req) {
  if (req.body && typeof req.body === "object") return req.body;
  const chunks = [];
  let size = 0;
  for await (const c of req) { size += c.length; if (size <= MAX_JSON) chunks.push(c); }  // the rest is read but not kept, so the answer still gets through
  if (size > MAX_JSON) throw Object.assign(new Error("size"), { code: "size" });
  try { const b = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"); return b && typeof b === "object" ? b : {}; } catch { return {}; }
}
const cleanPerms = (v) => (Array.isArray(v) && v.length <= P.ALL.length * 2 && v.every((x) => P.ALL.includes(x)) ? P.normalize(v) : null);

// every account with its boxes as they are (a row, or the old role until scripts/migrate-perms.js; a removed person has none)
async function everyone(pool) {
  const { rows } = await pool.query(`select u.id, u.name, u.email, coalesce(u.role, 'editor') as role, coalesce(u.banned, false) as banned, coalesce(u.lang, 'cs') as lang,
      coalesce(s.sites, 'main') as sites, p.perms,
      not exists (select 1 from "account" a where a."userId" = u.id and a."providerId" = 'credential' and a.password is not null) as pending
    from "user" u left join user_sites s on s.user_id = u.id left join user_perms p on p.user_id = u.id order by lower(u.name)`);
  return rows.map((u) => ({ ...u, perms: u.banned ? [] : P.effective(u.role, u.perms, u.sites), unknown: !!u.perms && !u.perms.every((p) => P.ALL.includes(p)) }));  // unknown: a box newer than this site
}

// refuses a change that would leave nobody with access.main / access.cmm, or no Hlavní správce
function lastHolder(all, target, next) {
  const others = all.filter((u) => u.id !== target.id && !u.banned);
  for (const p of MANAGE) if (P.has(target.perms, p) && !P.has(next, p) && !others.some((u) => P.has(u.perms, p))) return p;
  if (target.role === "owner" && !P.subset(P.CHIEF, next) && !others.some((u) => u.role === "owner")) return "owner";
  return null;
}

async function save(pool, ctx, actor, target, perms) {
  const { role, sites } = P.legacyOf(perms);
  await pool.query(`insert into user_perms (user_id, perms, updated_by) values ($1, $2, $3)
    on conflict (user_id) do update set perms = excluded.perms, updated_at = now(), updated_by = excluded.updated_by`, [target.id, perms, actor]);
  if (perms.length) await pool.query("insert into user_sites (user_id, sites) values ($1, $2) on conflict (user_id) do update set sites = excluded.sites", [target.id, sites]);
  await ctx.internalAdapter.updateUser(target.id, perms.length ? { role, banned: false, banReason: null, banExpires: null } : { role, banned: true, banReason: "access removed" });
}

const actorOf = (user) => String(user.email || user.name || user.id).slice(0, 200);
const audit = (pool, user, action, detail) => pool.query("insert into audit_log (actor, action, detail) values ($1, $2, $3)", [actorOf(user), action, String(detail).slice(0, 500)]).catch(() => {});
const out = (me, u) => ({ id: u.id, name: u.name, email: u.email, lang: u.lang, perms: u.perms, pending: u.pending, removed: u.banned,
  scope: P.scopeOf(u.perms, u.sites), self: u.id === me.id, editable: P.mayManage(me.perms, u.perms, u.sites) });
// the main site's address for links in invitations sent from it (a preview or another host keeps its own)
const mainOrigin = (req) => (/^cmm\./.test(String(req.headers.host || "")) ? undefined : `https://${req.headers.host}`);

module.exports = async (req, res) => {
  try {
    const action = (() => { try { return new URL(req.url || "/", "http://x").searchParams.get("action") || ""; } catch { return ""; } })();
    if (!["users", "invite", "set", "resend", "remove"].includes(action)) return json(res, 400, { error: "action" });
    if (req.method !== (action === "users" ? "GET" : "POST")) { res.setHeader("Allow", action === "users" ? "GET" : "POST"); return json(res, 405, { error: "method" }); }
    if (req.method === "POST") {
      let bad = !req.headers.origin;
      try { bad = bad || new URL(req.headers.origin).host !== req.headers.host; } catch { bad = true; }
      if (bad) return json(res, 403, { error: "origin" });  // only from this site's own pages
    }
    if (!process.env.DATABASE_URL && !testSession) return json(res, 503, { error: "config" });
    if (!testSession && !/session_token=/.test(req.headers.cookie || "")) return json(res, 401, { error: "signin" });  // signed out: the database is not woken
    const { auth, pool } = await loadAuth();
    const me = await session(req, pool);  // a made-up cookie fails its signature here, before any query
    if (!me) return json(res, 401, { error: "signin" });
    await P.tableReady(pool);
    if (!P.has(me.perms, "access.cmm")) return json(res, 403, { error: "forbidden" });
    const all = await everyone(pool);
    const inScope = (u) => P.scopeOf(u.perms, u.sites) === "cmm" && u.role !== "owner" && !u.unknown;  // saving here must not lose a box this site does not know

    if (action === "users") return json(res, 200, { me: { id: me.id, perms: me.perms }, users: all.filter(inScope).map((u) => out(me, u)) });

    const body = await readJson(req), ctx = await auth.$context;
    if (action === "invite") {
      const name = String(body.name || "").replace(/\s+/g, " ").trim(), email = String(body.email || "").trim().toLowerCase(), perms = cleanPerms(body.perms);
      const lang = LANGS.includes(body.lang) ? body.lang : "cs";
      if (!name || name.length > 100 || email.length > 254 || !EMAIL.test(email) || !perms || !perms.length) return json(res, 400, { error: "invalid" });
      const { sites } = P.legacyOf(perms);
      if (P.scopeOf(perms, sites) !== "cmm") return json(res, 403, { error: "elsewhere" });
      if (!P.mayManage(me.perms, perms, sites)) return json(res, 403, { error: "forbidden" });
      const there = all.find((u) => u.email.toLowerCase() === email);
      if (there) return json(res, 409, { error: inScope(there) ? "exists" : "elsewhere" });
      const u = await ctx.internalAdapter.createUser({ name, email, emailVerified: false, role: P.legacyOf(perms).role, lang }, { method: "admin" });
      await save(pool, ctx, actorOf(me), { id: u.id }, perms);
      await audit(pool, me, "user invited", `${name} <${email}>, perms ${perms.join(" ")}, lang ${lang}`);
      let mailed = true;
      try { await auth.api.requestPasswordReset({ body: { email, redirectTo: P.landing(perms, mainOrigin(req)) } }); } catch { mailed = false; }
      return json(res, 200, { user: out(me, { ...u, lang, perms, sites, pending: true, banned: false }), mailed });
    }

    const target = all.find((u) => u.id === body.userId);
    if (typeof body.userId !== "string" || !target) return json(res, 404, { error: "gone" });
    if (!inScope(target)) return json(res, 403, { error: "elsewhere" });
    if (!P.mayManage(me.perms, target.perms, target.sites)) return json(res, 403, { error: "forbidden" });

    if (action === "resend") {
      if (target.banned) return json(res, 409, { error: "removed" });
      await auth.api.requestPasswordReset({ body: { email: target.email, redirectTo: P.landing(target.perms, mainOrigin(req)) } });
      await audit(pool, me, "invitation resent", `${target.name} <${target.email}>`);
      return json(res, 200, { ok: true });
    }
    const next = action === "remove" ? [] : cleanPerms(body.perms);
    if (!next) return json(res, 400, { error: "invalid" });
    if (action === "remove" && target.id === me.id) return json(res, 403, { error: "self" });
    if (action === "set" && !next.length) return json(res, 400, { error: "invalid" });  // no boxes at all is "remove"
    // the person as they would be: still on a list of this manager and within their boxes
    if (next.length && P.scopeOf(next, target.sites) !== "cmm") return json(res, 403, { error: "elsewhere" });
    if (next.length && !P.mayManage(me.perms, next, target.sites)) return json(res, 403, { error: "forbidden" });
    // saved from a page loaded before somebody else changed this person: nothing is put back silently
    if (action === "set" && Array.isArray(body.was) && [...body.was].sort().join() !== [...target.perms].sort().join()) return json(res, 409, { error: "changed" });
    const last = lastHolder(all, target, next);
    if (last) return json(res, 409, { error: "last", perm: last });
    await save(pool, ctx, actorOf(me), target, next);
    if (action === "remove") {
      await ctx.internalAdapter.deleteUserSessions(target.id);
      await audit(pool, me, "access removed", `${target.name} <${target.email}>, had ${target.perms.join(" ")}`);
    } else await audit(pool, me, "perms changed", `${target.name} <${target.email}>: ${target.perms.join(" ") || "–"} → ${next.join(" ")}${target.banned ? " (access restored)" : ""}`);
    return json(res, 200, { user: out(me, { ...target, perms: next, banned: !next.length, sites: next.length ? P.legacyOf(next).sites : target.sites }) });
  } catch (e) {
    if (e && e.code === "size") return json(res, 413, { error: "size" });
    console.error("team: error", e && (e.code || e.name));
    if (!res.writableEnded) json(res, 502, { error: "server" });
  }
};
module.exports._setSessionForTests = _setSessionForTests;
