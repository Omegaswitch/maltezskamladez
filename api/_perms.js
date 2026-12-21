// Per-person permissions ("boxes"), shared by both sites (the same file in maltezskyrad and maltezskamladez, like api/_sites.js).
// Kept in user_perms (user_id, perms text[]); a person without a row (before scripts/migrate-perms.js has run) gets the
// boxes of their old role and news sites (fromLegacy), so nobody is locked out. Better Auth's "owner" role (adminRoles:
// /api/auth/admin/*) is kept only for people who hold every box; legacyOf() writes the closest old role and user_sites.
const SITES = require("./_sites.js");

const ALL = ["news.main", "news.cmm", "news.all", "members.basic", "members.full", "members.edit", "members.import", "mail", "files", "pmm", "questionnaires", "gdpr", "candidates", "activity", "access.main", "access.cmm"];
// a manager with access.cmm only handles people whose boxes are all in here (Mládež news)
const CMM = ["news.cmm", "news.all", "access.cmm"];
// boxes that open the back office (/sprava/); members.full and members.edit imply members.basic
const SPRAVA = ["members.basic", "mail", "files", "pmm", "questionnaires", "gdpr", "candidates", "activity", "access.main"];
// gdpr (the forms from the website: health and personal data) and candidates (church records of new candidates) are only in owner
const PRESETS = {
  owner: ALL,
  admin: ["news.main", "news.all", "members.full", "members.edit", "members.import", "mail", "files", "pmm", "questionnaires", "activity"],
  editor: ["news.main"],
  members: ["members.full", "members.edit", "members.import", "mail", "files", "pmm"],
  directory: ["members.basic"],
  cmmowner: ["news.cmm", "news.all", "access.cmm"],
  cmmeditor: ["news.cmm"],
};

// known boxes only, in the order of ALL, with the implications: edit → full → basic
function normalize(list) {
  const s = new Set(Array.isArray(list) ? list : []);
  if (s.has("members.edit")) s.add("members.full");
  if (s.has("members.full")) s.add("members.basic");
  return ALL.filter((p) => s.has(p));
}
const has = (perms, p) => Array.isArray(perms) && perms.includes(p);
const subset = (a, b) => a.every((p) => b.includes(p));
const same = (a, b) => a.length === b.length && subset(a, b);
// the preset whose boxes are exactly these, else null ("Vlastní")
const presetOf = (perms) => { const p = normalize(perms); return Object.keys(PRESETS).find((k) => same(normalize(PRESETS[k]), p)) || null; };
const sprava = (perms) => SPRAVA.some((p) => has(normalize(perms), p));
// whose user list a person is in: "cmm" (Mládež news only) or "main"; with no boxes (access removed) their last news site decides
const scopeOf = (perms, sites) => (perms.length ? (subset(perms, CMM) ? "cmm" : "main") : sites === "cmm" ? "cmm" : "main");

// the boxes of an old role + news sites (user_sites): the migration and the fallback until it has run
function fromLegacy(role, sites = "main") {
  const site = (s) => (s === "both" ? ["news.main", "news.cmm"] : s === "cmm" ? ["news.cmm"] : ["news.main"]);
  if (role === "owner") return [...ALL];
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
  const role = same(p, ALL) ? "owner" : !sprava(p) ? (has(p, "news.all") ? "admin" : "editor")
    : SPRAVA.every((x) => x === "members.basic" || !has(p, x)) && !has(p, "members.full") ? "directory" : news ? "admin" : "members";
  return { role, sites };
}

// may a manager with boxes m handle a person with these boxes (and last news site)? Only people of a list they manage
// (access.main: anyone with a box outside Mládež news; access.cmm: Mládež news only) and only within their own boxes.
// Used both for the person as they are and as they would be after a change.
const mayManage = (m, perms, sites) => {
  const scope = scopeOf(perms, sites);
  return has(m, scope === "cmm" ? "access.cmm" : "access.main") && subset(perms, m);
};
// where the invitation link lands: the back office, the main site's news editor, or the Mládež editor
const landing = (perms, mainOrigin = "https://www.maltezskyrad.cz") => (sprava(perms) ? mainOrigin + "/sprava/" : has(perms, "news.main") ? mainOrigin + "/pridat-aktualitu/" : SITES.SITES.cmm.editor);

const TABLE = "create table if not exists user_perms (user_id text primary key, perms text[] not null default '{}', updated_at timestamptz not null default now(), updated_by text)";
let ready = null;
const tableReady = (pool) => (ready ||= Promise.all([pool.query(TABLE), pool.query(SITES.TABLE)]).catch((e) => { ready = null; throw e; }));

// the boxes of a signed-in person ({ id, role }): every box for the owner, else their row, else their old role
async function permsOf(pool, user) {
  if (user.role === "owner") return [...ALL];
  let row;
  try { row = (await pool.query("select perms from user_perms where user_id = $1", [user.id])).rows[0]; }
  catch (e) { if (!(e && e.code === "42P01")) throw e; }  // no table yet: the old role
  return row ? normalize(row.perms) : fromLegacy(user.role, await SITES.sitesOf(pool, user.id));
}

module.exports = { ALL, CMM, SPRAVA, PRESETS, normalize, has, subset, same, presetOf, sprava, scopeOf, mayManage, landing, fromLegacy, legacyOf, TABLE, tableReady, permsOf };
