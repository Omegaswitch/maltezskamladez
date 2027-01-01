// Per-person permissions ("boxes"), shared by both sites (the same file in maltezskyrad and maltezskamladez, like api/_sites.js).
// Kept in user_perms (user_id, perms text[]); a person without a row (before scripts/migrate-perms.js has run) gets the
// boxes of their old role and news sites (fromLegacy), so nobody is locked out. Better Auth's "owner" role (adminRoles:
// /api/auth/admin/*) is kept only for people who hold every box; legacyOf() writes the closest old role and user_sites.
const SITES = require("./_sites.js");

const ALL = ["news.main", "news.cmm", "news.all", "members.basic", "members.full", "members.edit", "members.export", "members.import",
  "mail.see", "mail", "files.see", "files", "pmm", "questionnaires.see", "questionnaires", "gdpr.see", "gdpr", "candidates.see", "candidates", "activity", "office", "access.main", "access.cmm", "extra", "top"];
// a box brings the ones it cannot be without, so a row saved before a lower box existed means what it always did
const BRINGS = { "members.edit": ["members.full"], "members.full": ["members.basic"], "members.import": ["members.export"], mail: ["mail.see"], files: ["files.see"],
  questionnaires: ["questionnaires.see"], gdpr: ["gdpr.see"], candidates: ["candidates.see"], "access.main": ["office"] };
// a box that opens nothing without another one (any of the list) is not kept alone
const ONLY_WITH = { "members.export": ["members.full"], "members.import": ["members.edit"], "news.all": ["news.main", "news.cmm"] };
// top: the box of the Owner. Only it opens Možní kandidáti, candidates not invited yet, and what api/_letters.js keeps. The account role "owner" does not bring it
// (CHIEF, a Hlavní správce, is everything else): it is there only when it is in the person's own row, and only a holder can give it or see that it exists.
// extra: the part of the app behind me.extra (api/_letters.js admit). An Owner has it; only an Owner can give it to somebody else, sees that it exists,
// or manages a person who holds it. Its words stay in that part's own chunk.
const CHIEF = ALL.filter((p) => p !== "top" && p !== "extra");
// a manager with access.cmm only handles people whose boxes are all in here (Mládež news)
const CMM = ["news.cmm", "news.all", "access.cmm"];
// boxes that open the back office (/sprava/); members.full and members.edit imply members.basic
const SPRAVA = ["members.basic", "mail.see", "files.see", "pmm", "questionnaires.see", "gdpr.see", "candidates.see", "activity", "office"];
ONLY_WITH.extra = SPRAVA;  // it sits inside the back office
// the sets of the old roles, for people without a row (fromLegacy); no screen shows them
// gdpr (the forms from the website: health and personal data) and candidates (church records of new candidates) are only in owner
const PRESETS = {
  top: ALL,
  owner: CHIEF,
  admin: ["news.main", "news.all", "members.full", "members.edit", "members.import", "mail", "files", "pmm", "questionnaires", "activity"],
  editor: ["news.main"],
  members: ["members.full", "members.edit", "members.import", "mail", "files", "pmm"],
  directory: ["members.basic"],
  cmmowner: ["news.cmm", "news.all", "access.cmm"],
  cmmeditor: ["news.cmm"],
};

// known boxes only, in the order of ALL, with what they bring and without what would open nothing
function normalize(list) {
  const s = new Set(Array.isArray(list) ? list : []);
  for (const p of s) for (const x of BRINGS[p] || []) s.add(x);  // a Set also walks what is added on the way
  for (const [p, w] of Object.entries(ONLY_WITH)) if (!w.some((x) => s.has(x))) s.delete(p);
  if (!CHIEF.every((p) => s.has(p))) s.delete("top");  // Owner is everything, never a part
  if (s.has("top")) s.add("extra");
  return ALL.filter((p) => s.has(p));
}
const has = (perms, p) => Array.isArray(perms) && perms.includes(p);
const subset = (a, b) => a.every((p) => b.includes(p));
const sprava = (perms) => SPRAVA.some((p) => has(normalize(perms), p));
// whose user list a person is in: "cmm" (Mládež news only) or "main"; with no boxes (access removed) their last news site decides
const scopeOf = (perms, sites) => (perms.length ? (subset(perms, CMM) ? "cmm" : "main") : sites === "cmm" ? "cmm" : "main");

// the boxes of an old role + news sites (user_sites): the migration and the fallback until it has run
function fromLegacy(role, sites = "main") {
  const site = (s) => (s === "both" ? ["news.main", "news.cmm"] : s === "cmm" ? ["news.cmm"] : ["news.main"]);
  if (role === "owner") return [...CHIEF];
  if (role === "admin") return sites === "cmm" ? normalize(["news.cmm", "news.all"]) : normalize([...PRESETS.admin.filter((p) => p !== "news.main"), ...site(sites)]);
  if (role === "members") return normalize(PRESETS.members);
  if (role === "directory") return normalize(PRESETS.directory);
  return normalize(site(sites));  // editor (and anything unknown)
}
// the old role and news sites closest to these boxes: still written, so older code and a rollback keep working
function legacyOf(perms) {
  const p = normalize(perms);
  const sites = has(p, "news.main") && has(p, "news.cmm") ? "both" : has(p, "news.cmm") ? "cmm" : "main";
  const news = has(p, "news.main") || has(p, "news.cmm");
  const role = subset(CHIEF, p) ? "owner" : !sprava(p) ? (has(p, "news.all") ? "admin" : "editor")
    : SPRAVA.every((x) => x === "members.basic" || !has(p, x)) && !has(p, "members.full") ? "directory" : news ? "admin" : "members";
  return { role, sites };
}

// may a manager with boxes m handle a person with these boxes (and last news site)? Only people of a list they manage
// (access.main: anyone with a box outside Mládež news; access.cmm: Mládež news only) and only within their own boxes.
// Used both for the person as they are and as they would be after a change.
const mayManage = (m, perms, sites) => {
  const scope = scopeOf(perms, sites);
  return has(m, scope === "cmm" ? "access.cmm" : "access.main") && subset(perms, m) && (!has(perms, "extra") || has(m, "top"));
};
// where the invitation link lands: the back office of the main site, or that of Mládež
const landing = (perms, mainOrigin = "https://www.maltezskyrad.cz") => (sprava(perms) || has(perms, "news.main") ? mainOrigin + "/sprava/" : SITES.SITES.cmm.editor);

const TABLE = "create table if not exists user_perms (user_id text primary key, perms text[] not null default '{}', updated_at timestamptz not null default now(), updated_by text)";
let ready = null;
const tableReady = (pool) => (ready ||= Promise.all([pool.query(TABLE), pool.query(SITES.TABLE)]).catch((e) => { ready = null; throw e; }));

// the boxes of a signed-in person ({ id, role }): for the account role "owner" all of CHIEF, and top when their row has it; else their row, else their old role
const effective = (role, row, sites) => (role === "owner" ? (has(row, "top") ? [...ALL] : normalize([...CHIEF, ...(has(row, "extra") ? ["extra"] : [])])) : row ? normalize(row) : fromLegacy(role, sites));
/** What one manager may read of another person's boxes: nobody but a holder learns of top. */
const known = (perms) => perms.filter((p) => p !== "top" && p !== "extra");  // also in the activity log, which more people read
const seenBy = (mine, perms) => (has(mine, "top") ? perms : known(perms));
async function permsOf(pool, user) {
  let row;
  try { row = (await pool.query("select perms from user_perms where user_id = $1", [user.id])).rows[0]; }
  catch (e) { if (!(e && e.code === "42P01")) throw e; }  // no table yet: the old role
  return effective(user.role, row && row.perms, row || user.role === "owner" ? null : await SITES.sitesOf(pool, user.id));
}

// The most sensitive actions (full export, boxes, permanent deletion, erasing) ask for the e-mailed code again when this sign-in last gave one over
// CODE_MINUTES ago (session_info.code_at, written by api/_sessions.mjs). Without a mail key (only outside production) no code can be sent.
// The answer is 403 "code-needed"; Správa then asks and repeats the request (admin/src/api.ts). Mládež has its own api/team.js without it, limited to its own scope.
const CODE_MINUTES = 15;
async function codeFresh(pool, sessionId) {
  if (!process.env.RESEND_API_KEY && process.env.VERCEL_ENV !== "production") return true;
  try { return !!(await pool.query("select 1 from session_info where session_id = $1 and code_at > now() - $2::int * interval '1 minute'", [sessionId || "", CODE_MINUTES])).rowCount; }
  catch (e) { if (e && (e.code === "42P01" || e.code === "42703")) return false; throw e; }  // the column comes with the first code
}

module.exports = { CODE_MINUTES, codeFresh, effective, known, seenBy, CHIEF, ALL, CMM, SPRAVA, BRINGS, PRESETS, normalize, has, subset, sprava, scopeOf, mayManage, landing, fromLegacy, legacyOf, TABLE, tableReady, permsOf };
