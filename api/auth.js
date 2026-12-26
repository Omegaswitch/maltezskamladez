// /api/auth/* — Better Auth's sign-in, sign-out, session and user endpoints (configured in api/_auth.mjs).
// Plain Vercel functions have no catch-all routes, so vercel.json rewrites /api/auth/<path> here as ?__p=<path>.
const crypto = require("crypto");
const sameOrigin = (req) => {
  try { return !!req.headers.origin && new URL(req.headers.origin).host === req.headers.host; } catch { return false; }
};

// The only endpoints open to the world: what the back office (static/sprava, built in the main repository) calls, as on the main site, with which
// the accounts are shared (Správa there also uses admin/remove-user). Better Auth has some forty more
// (acting as another user, setting a role or a password, …); people are managed through api/team.js, which checks boxes and logs.
// Everything here that changes an account is in audit_log (api/_authlog.mjs).
// need: a cookie that must be genuinely signed, checked before the database is asked (Better Auth's own rate limit already is a query).
const S = ["session_token"], CODE = ["two_factor", "session_token"];
const OPEN = {
  "sign-in/email": { POST: null }, "sign-out": { POST: S }, "request-password-reset": { POST: null }, "reset-password": { POST: null }, "change-password": { POST: S },
  "two-factor/send-otp": { POST: CODE }, "two-factor/verify-otp": { POST: CODE },
  "my-settings": { GET: S, POST: S }, "my-sessions": { GET: S }, "revoke-my-session": { POST: S }, "revoke-other-sessions": { POST: S },
};
const RESET = /^reset-password\/[\w-]{24}$/;  // the link in the e-mail
// Better Auth's cookies are <value>.<base64 HMAC-SHA256 of it>, URL-encoded
function signed(req, names) {
  for (const [, name, raw] of (req.headers.cookie || "").matchAll(/(?:^|;\s*)(?:__Secure-)?better-auth\.(\w+)=([^;]+)/g)) {
    if (!names.includes(name)) continue;
    let v; try { v = decodeURIComponent(raw); } catch { continue; }
    const at = v.lastIndexOf("."), got = Buffer.from(v.slice(at + 1)), want = Buffer.from(crypto.createHmac("sha256", process.env.BETTER_AUTH_SECRET || "").update(v.slice(0, at)).digest("base64"));
    if (at > 0 && got.length === want.length && crypto.timingSafeEqual(got, want)) return true;
  }
  return false;
}

module.exports = async (req, res) => {
  const u = new URL(req.url, "http://local");
  const p = (u.searchParams.get("__p") ?? u.pathname.replace(/^\/api\/auth\/?/, "")).replace(/^\/+|\/+$/g, "");
  // only plain path segments: a decoded "?", "#", ".." or "//" must not change which endpoint Better Auth sees
  if (p && !/^[\w~-]+(\/[\w~-]+)*$/.test(p)) { res.statusCode = 400; return res.end(); }
  const no = (status, code) => { res.statusCode = status; res.setHeader("Content-Type", "application/json"); res.setHeader("Cache-Control", "no-store"); res.end(JSON.stringify(status === 200 ? { success: true } : { code, message: code })); };
  const def = Object.hasOwn(OPEN, p) ? OPEN[p] : RESET.test(p) ? { GET: null } : null;
  if (!def) return no(404, "NOT_FOUND");
  if (!Object.hasOwn(def, req.method)) { res.setHeader("Allow", Object.keys(def).join(", ")); return no(405, "METHOD_NOT_ALLOWED"); }
  if (req.method === "POST" && !sameOrigin(req)) return no(403, "INVALID_ORIGIN");  // only from this site's own pages, as api/team.js
  if (def[req.method] && !signed(req, def[req.method])) return p === "sign-out" ? no(200) : no(401, "UNAUTHORIZED");
  u.searchParams.delete("__p");
  req.url = "/api/auth/" + p + u.search;
  const [{ auth }, { toNodeHandler }] = await Promise.all([import("./_auth.mjs"), import("better-auth/node")]);
  return toNodeHandler(auth)(req, res);
};
module.exports.sameOrigin = sameOrigin;
