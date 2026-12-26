// Publishing from /sprava/ (static/sprava, built in the main repository) without GitHub: staff sign in (Better Auth, api/_auth.mjs), upload files one by
// one (each request stays under Vercel's 4.5 MB body limit) and publish. An article is committed to the main branch
// as content/news/YYYY/MM/DD/slug.html, its files to static/media/YYYY/MM/; Vercel then rebuilds the site.
//
// Who may do what: an editor changes their own posts (and edits imported ones), an admin or owner any post and
// deletes imported ones. Admins and owners must have
// two-step sign-in switched on; until then every action here is refused ("2fa"). Every change is refused unless it
// comes from this site's own pages (Origin). Who did what is kept twice: in the post's front matter ("audit") and
// in the commit ("Audit-…" trailers). The list of all posts, drafts included, is served only to a signed-in person
// (GET ?list=1); no static file names a draft or a scheduled post.
// Env: DATABASE_URL, BETTER_AUTH_SECRET, BETTER_AUTH_URL (api/_auth.mjs)
//      GITHUB_TOKEN fine-grained token, this repository only, Contents: read and write (docs/publishing.md)
//      GITHUB_REPO  owner/name (default below), GITHUB_BRANCH (default main)
//      optional: RESEND_API_KEY, NEWS_NOTIFY (who is emailed about each change), MAIL_FROM
const crypto = require("crypto");
const { frame } = require("./_mail.js");
const SITE = require("../content/site.json");

const DEFAULT_REPO = "Omegaswitch/maltezskamladez";
const HERE = "cmm";  // this site in api/_sites.js (accounts are shared with the main site, www.maltezskyrad.cz)
const SITES = require("./_sites.js");
const P = require("./_perms.js");
const DEFAULT_CATEGORY = SITE.defaultCategory;
const FEATURES = {"events": false, "pin": true};  // events: the calendar of events; pin: a notice pinned to the home page

const MAX_FILE = 3 * 1024 * 1024; // after the browser has shrunk photos; base64 in JSON keeps the request under 4.5 MB
const MAX_TEXT = 200000;
const TYPES = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const MAGIC = [[[0x25, 0x50, 0x44, 0x46], "application/pdf"], [[0xff, 0xd8, 0xff], "image/jpeg"],
  [[0x89, 0x50, 0x4e, 0x47], "image/png"], [[0x52, 0x49, 0x46, 0x46], "image/webp"]];
const HIDDEN_CATEGORIES = [];
const CATEGORIES = Object.keys(SITE.newsCategories).filter((c) => !HIDDEN_CATEGORIES.includes(c));

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const env = (k, d = "") => process.env[k] || d;

// ---------------------------------------------------------------- sign-in and roles

let loadAuth = async () => (await import("./_auth.mjs"));  // tests put a stand-in here (module.exports.useAuth)
const configured = () => !!(env("DATABASE_URL") && env("BETTER_AUTH_SECRET"));

// The signed-in person, or null: { id, name, role: "editor" | "admin", owner, twoFactor, needs2fa, perms }
// What they may do is their boxes (api/_perms.js, shared with the main site): news.cmm writes here, news.all changes anyone's
// posts ("admin"); without news.cmm they are sent to the main site's back office. Anyone who can change
// other people's posts or manage users (news.all, access.*) works here only with two-step sign-in on.
async function session(req) {
  const m = await loadAuth(), auth = m.auth || m;
  const s = await auth.api.getSession({ headers: new Headers(Object.entries(req.headers).map(([k, v]) => [k, String(v)])) });
  if (!s || !s.user || s.user.banned) return null;
  const twoFactor = !!s.user.twoFactorEnabled, owner = s.user.role === "owner";
  // tests without a database: the old role on this site
  const perms = m.pool ? await P.permsOf(m.pool, s.user) : s.user.perms ? P.normalize(s.user.perms) : P.fromLegacy(s.user.role, HERE);
  const may = P.has(perms, "news." + HERE), admin = P.has(perms, "news.all"), strong = admin || P.has(perms, "access.main") || P.has(perms, "access.cmm");
  const elsewhere = may ? null : SITES.SITES.main.editor;
  return { id: s.user.id, name: s.user.name, email: s.user.email, lang: s.user.lang || "cs", role: admin ? "admin" : "editor", storedRole: s.user.role || "editor", owner, twoFactor, needs2fa: strong && !twoFactor, elsewhere, perms };
}

// An editor may change what they wrote (or what nobody signed: imported posts); an admin may change anything.
// An imported post carries the old site's id ("wp_id", which never changes): anyone on the staff may edit it, only an
// admin or owner deletes it, and editing never gives it an owner. Posts written here carry the author's account id, and
// that alone decides; a name counts only for older posts that have no id, until someone edits them.
const isImport = (meta) => meta.wp_id != null;
const mayChange = (user, meta) => user.role === "admin" || isImport(meta) ||
  (meta.authorId ? meta.authorId === user.id : !meta.author || meta.author === user.name || meta.editedBy === user.name);

// Who did what, for the post's front matter (the last 50 steps) and for the commit message.
const auditEntry = (user, action) => ({ at: localNow(), by: user.name, id: user.id, role: user.storedRole, action });
const trailers = (user, action) => `\n\nAudit-Action: ${action}\nAudit-User: ${oneLine(user.name, 100)} (${user.id})\nAudit-Role: ${user.storedRole}`;

// ---------------------------------------------------------------- content

const ALLOWED = new Set(["p", "br", "h2", "h3", "strong", "em", "u", "s", "a", "ul", "ol", "li", "blockquote", "img"]);
const RENAME = { b: "strong", i: "em", h1: "h2", h4: "h3", strike: "s", del: "s" };
const VOID = new Set(["br", "img"]);

// attribute values and labels arrive escaped; decoded before the checks and esc(), or every save doubles them
const unesc = (s) => s.replace(/&(amp|quot|lt|gt|#39);/g, (_, e) => ({ amp: "&", quot: '"', lt: "<", gt: ">", "#39": "'" })[e]);
function safeHref(v) {
  v = v.trim();
  return /^(https?:\/\/|mailto:|\/(?!\/))/i.test(v) ? v : null;
}

// Rebuilds every tag from an allowlist; anything else becomes text or disappears. The editor sends semantic
// HTML (headings, bold, lists, links, quotes, photos uploaded to /media/), so nothing legitimate is lost.
// <script>…</script> and the like go with their content. A loop, not one regex: a regex with many unclosed "<script"
// would rescan the rest of the text for each of them (an e-mail of 200 KB could hang the function); unclosed, the rest goes.
const BLOCK = /<(script|style|iframe|object|svg|math)\b/gi;
function dropBlocks(html) {
  let out = "", from = 0, m;
  const low = html.toLowerCase();
  BLOCK.lastIndex = 0;
  while ((m = BLOCK.exec(html))) {
    out += html.slice(from, m.index);
    const end = low.indexOf(`</${m[1].toLowerCase()}`, BLOCK.lastIndex);
    if (end < 0) return out;
    const close = html.indexOf(">", end);
    if (close < 0) return out;
    from = BLOCK.lastIndex = close + 1;
  }
  return out + html.slice(from);
}

function sanitise(html) {
  html = dropBlocks(String(html).replace(/<!--[\s\S]*?-->/g, "")).replace(/&nbsp;| /g, " ");
  let out = "";
  const open = [];
  for (const part of html.split(/(<\/?[a-zA-Z][^<>]*>)/)) {
    const m = part.match(/^<(\/?)([a-zA-Z][a-zA-Z0-9]*)([^<>]*)>$/);
    if (!m) { out += part.replace(/</g, "&lt;").replace(/>/g, "&gt;"); continue; }
    const closing = !!m[1];
    const name = RENAME[m[2].toLowerCase()] || m[2].toLowerCase();
    if (!ALLOWED.has(name)) continue;
    if (closing) {
      const i = open.lastIndexOf(name);
      if (i < 0) continue;
      while (open.length > i) out += `</${open.pop()}>`;
      continue;
    }
    const attr = (k) => { const a = m[3].match(new RegExp(`\\s${k}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i")); return a ? unesc(a[2] ?? a[3] ?? a[4]) : null; };
    let tag = name;
    if (name === "a") {
      const href = safeHref(attr("href") || "");
      if (!href) continue;
      tag += ` href="${esc(href)}"`;
    } else if (name === "img") {
      const src = attr("src") || "";
      if (!MEDIA_URL.test(src)) continue;  // only photos uploaded through the form
      tag += ` src="${esc(src)}" alt="${esc(attr("alt") || "")}"`;
    }
    out += `<${tag}>`;
    if (!VOID.has(name)) open.push(name);
  }
  while (open.length) out += `</${open.pop()}>`;
  return out.replace(/<(p|h2|h3|li|blockquote|strong|em|u|s)>\s*<\/\1>/g, "").replace(/<p><br><\/p>/g, "").trim();
}

const plain = (html) => html.replace(/<\/?(p|h2|h3|li|ul|ol|blockquote|br)\b[^>]*>/g, " ").replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const excerptOf = (text) => (text.length <= 180 ? text : text.slice(0, text.lastIndexOf(" ", 180)) + "…");
const oneLine = (s, max) => String(s || "").replace(/\s+/g, " ").trim().slice(0, max);

function slugify(s) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 70).replace(/-$/, "") || "aktualita";
}

function sniff(buf) {
  for (const [sig, type] of MAGIC) if (sig.every((b, i) => buf[i] === b)) return type === "image/webp" && buf.toString("ascii", 8, 12) !== "WEBP" ? null : type;
  return null;
}

// ---------------------------------------------------------------- GitHub

async function gh(path, opts = {}) {
  const r = await fetch(`https://api.github.com/repos/${env("GITHUB_REPO", DEFAULT_REPO)}${path}`, {
    ...opts,
    headers: { Authorization: `Bearer ${env("GITHUB_TOKEN")}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "order-of-malta-news", ...(opts.body ? { "Content-Type": "application/json" } : {}) },
  });
  if (r.status === 404 && opts.allow404) return null;
  if (!r.ok) throw Object.assign(new Error(`GitHub ${r.status} ${path}`), { status: r.status });
  return r.json();
}

const contentsPath = (path, ref = env("GITHUB_BRANCH", "main")) => `/contents/${path.split("/").map(encodeURIComponent).join("/")}?ref=${ref}`;

async function readFile(path, ref) {  // ref: the file as it was in that commit
  const r = await gh(contentsPath(path, ref), { allow404: true });
  return r ? Buffer.from(r.content || "", "base64").toString("utf8") : null;
}

// Read, change, commit, so that nobody else's saving is lost. make(read, head) gets a reader of the files as they are in the newest commit and returns
// { files, message, action, … } or an answer [status, data] (nothing is committed). The commit goes on top of exactly that commit; when somebody else
// has saved in between, GitHub refuses it (422) and make is asked again with their files. files: [{path, content} | {path, sha} | {path, delete}].
async function edit(user, make) {
  const branch = env("GITHUB_BRANCH", "main");
  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, 200 * attempt + Math.random() * 200));
    const head = (await gh(`/git/ref/heads/${branch}`)).object.sha, out = await make((path) => readFile(path, head), head);
    if (Array.isArray(out)) return out;
    const { tree: base } = await gh(`/git/commits/${head}`);
    const tree = await gh("/git/trees", { method: "POST", body: JSON.stringify({ base_tree: base.sha,
      tree: out.files.map((f) => ({ path: f.path, mode: "100644", type: "blob", ...(f.delete ? { sha: null } : f.sha ? { sha: f.sha } : { content: f.content }) })) }) });
    const c = await gh("/git/commits", { method: "POST", body: JSON.stringify({ message: out.message + trailers(user, out.action), tree: tree.sha, parents: [head],
      author: { name: user.name, email: `aktuality@${new URL(SITE.baseUrl).host.replace(/^www\./, "")}` } }) });
    try { await gh(`/git/refs/heads/${branch}`, { method: "PATCH", body: JSON.stringify({ sha: c.sha }) }); return out; }
    catch (e) { if (e.status !== 422) throw e; }
  }
  return [409, { error: "stale" }];
}
const hash = (s) => crypto.createHash("sha256").update(s).digest("hex").slice(0, 12);
// Is it still what the person saw? base comes with the list or the opened post. A tab opened before it was sent has none: then what the first reading
// of this request found counts, so it can save as before, yet never over something saved during the request.
const unchanged = (base) => (now) => (base ??= now) === now;

async function notify(subject, html) {
  if (!env("RESEND_API_KEY") || !env("NEWS_NOTIFY")) return;
  await fetch("https://api.resend.com/emails", {
    method: "POST", headers: { Authorization: `Bearer ${env("RESEND_API_KEY")}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env("MAIL_FROM", `Aktuality <aktuality@${new URL(SITE.baseUrl).host.replace(/^www\./, "")}>`), to: env("NEWS_NOTIFY").split(/[,;\s]+/).filter(Boolean), subject, html: frame(html) }),
  }).catch(() => {});  // a failed notice never blocks publishing
}

// ---------------------------------------------------------------- files

// the small picture of a main photo, for the list of posts (tools/make_thumbs.py made those of the older ones)
const thumbOf = (url) => url.replace(/^\/media\//, "/media/nahled/") + ".jpg";

async function upload(body) {
  const type = TYPES[body.type] ? body.type : null;
  const buf = Buffer.from(String(body.data || ""), "base64");
  if (!type || !buf.length) return [400, { error: "type" }];
  if (buf.length > MAX_FILE) return [413, { error: "size" }];
  if (sniff(buf) !== type) return [400, { error: "type" }];  // the content must match the declared type
  const now = new Date(), y = now.getFullYear(), m = String(now.getMonth() + 1).padStart(2, "0");
  const stem = slugify(String(body.name || "").replace(/\.[^.]*$/, "")).slice(0, 50);
  const path = `static/media/${y}/${m}/${stem}-${crypto.randomBytes(4).toString("hex")}.${TYPES[type]}`;  // never the uploader's own name alone
  const blob = await gh("/git/blobs", { method: "POST", body: JSON.stringify({ content: buf.toString("base64"), encoding: "base64" }) });
  let small = {};
  const tb = Buffer.from(String(body.thumb || ""), "base64");
  if (tb.length && tb.length <= 40000 && sniff(tb) === "image/jpeg" && type !== "application/pdf") {
    const t = await gh("/git/blobs", { method: "POST", body: JSON.stringify({ content: tb.toString("base64"), encoding: "base64" }) });
    small = { thumb: t.sha, thumbToken: uploadToken(t.sha, "static" + thumbOf(path.replace(/^static/, "")), "image/jpeg") };
  }
  return [200, { sha: blob.sha, path, url: path.replace(/^static/, ""), size: buf.length, type, ...small, token: uploadToken(blob.sha, path, type) }];
}

// Proof that "upload" made this blob for this path and type: publish accepts a new file only with it, so a staff
// member cannot commit an arbitrary blob, or any other path, through "publish".
const uploadToken = (sha, path, type) => crypto.createHmac("sha256", env("BETTER_AUTH_SECRET")).update(`${sha}|${path}|${type}`).digest("hex");
function validToken(f) {
  const a = Buffer.from(uploadToken(f.sha, f.path, f.type), "hex"), b = Buffer.from(String(f.token || ""), "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// ---------------------------------------------------------------- news

const NEWS_PATH = /^content\/news\/\d{4}\/\d{2}\/\d{2}\/[a-z0-9-]+\.html$/;
const MEDIA_URL = /^\/media\/(?!.*(?:\.\.|%2e|%2f|%5c))[A-Za-z0-9\/._%-]+$/i;  // no "..": a photo address must not lead out of /media/
const FILE_P = /\n?<p class="file"><a href="([^"]+)">([^<]*)<\/a> \(([A-Z0-9]+)\)<\/p>/g;
// older imported posts may hold captions, dividers or tables the editor cannot reproduce; their text is kept as it is
const editable = (html) => !/<(figure|figcaption|table|hr|h4|h5|div|iframe|video)\b/i.test(html);

async function readNews(path, read = readFile) {
  const text = await read(path);
  if (text == null) return null;
  const parts = text.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);  // the first two delimiters only: a later line ending in --- belongs to the body
  if (!parts) throw new Error("no front matter in " + path);
  const [, meta, body] = parts;
  const attachments = [];
  const content = (body || "").replace(FILE_P, (_, url, label, ext) => { attachments.push({ url: unesc(url), label: unesc(label), ext }); return ""; }).trim();
  return { meta: JSON.parse(meta), body: content, attachments, base: hash(text) };
}

// Every post in the repository, drafts and scheduled ones included, for the staff page's list (never a static file).
async function listNews() {
  const tree = await gh(`/git/trees/${env("GITHUB_BRANCH", "main")}?recursive=1`);
  const paths = (tree.tree || []).map((f) => f.path).filter((p) => NEWS_PATH.test(p));
  const posts = [], there = new Set((tree.tree || []).map((f) => f.path));
  // the small picture, when there is one and the website shows the post (what a draft or a withheld photo needs is not deployed: build.py)
  const small = (m) => { try { const t = m.image && !m.draft && !m.photos && String(m.date).slice(0, 10) <= localNow().slice(0, 10) && thumbOf(m.image); return t && there.has("static" + decodeURIComponent(t)) ? t : null; } catch { return null; } };
  for (let i = 0; i < paths.length; i += 8) {  // a few at a time
    await Promise.all(paths.slice(i, i + 8).map(async (path) => {
      const n = await readNews(path).catch(() => null);
      if (n) posts.push({ path, url: n.meta.url, title: n.meta.title, date: String(n.meta.date || "").slice(0, 16), author: n.meta.author || null,
        editedBy: n.meta.editedBy || null, authorId: n.meta.authorId || null, editedById: n.meta.editedById || null, thumb: small(n.meta), imported: isImport(n.meta), draft: !!n.meta.draft, pinned: !!n.meta.pinned, base: n.base });
    }));
  }
  return [200, { posts: posts.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)) }];
}

async function load(body, user) {
  if (!NEWS_PATH.test(body.path || "")) return [400, { error: "path" }];
  const n = await readNews(body.path);
  if (!n) return [404, { error: "gone" }];
  const m = n.meta;
  return [200, { path: body.path, title: m.title, date: String(m.date || "").slice(0, 16), categories: m.categories || [], excerpt: m.excerpt || "",
    image: m.image || null, url: m.url, author: m.author || null, draft: !!m.draft, pinned: !!m.pinned, body: n.body, attachments: n.attachments,
    editable: editable(n.body), mayChange: mayChange(user, m), base: n.base }];
}

// what is to be deleted was changed since the person saw it: the editor says by whom and asks again, with the new base
const changed = (base, m) => [409, { error: "changed", base, by: m.editedBy || m.author || "" }];
async function remove(body, user) {
  if (!NEWS_PATH.test(body.path || "")) return [400, { error: "path" }];
  const same = unchanged(body.base), r = await edit(user, async (read) => {
    const n = await readNews(body.path, read);
    if (!n) return [404, { error: "gone" }];
    // an imported post: editing is open to editors, deleting only to admins and owners
    if (!mayChange(user, n.meta) || (isImport(n.meta) && user.role !== "admin")) return [403, { error: "forbidden" }];
    if (!same(n.base)) return changed(n.base, n.meta);
    return { n, files: [{ path: body.path, delete: true }], message: `Smazána aktualita: ${n.meta.title} (${user.name})`, action: "delete" };
  });
  if (Array.isArray(r)) return r;
  const { n } = r;
  await notify(`Smazaná aktualita: ${n.meta.title}`, `<p>${esc(user.name)} smazal(a) aktualitu <b>${esc(n.meta.title)}</b> (${esc(n.meta.url)}).</p>`);
  return [200, { url: n.meta.url }];
}

// a new post, or (with body.path) changes to an existing one, which keeps its address
async function publish(body, user) {
  const same = unchanged(body.base), r = await edit(user, (read, head) => post(body, user, read, head, same));
  if (Array.isArray(r)) return r;
  const { meta, url, path, editing, title, date } = r;
  if (!meta.draft) await notify(`${editing ? "Upravená" : "Nová"} aktualita: ${title}`,
    `<p>${esc(user.name)} ${editing ? "upravil(a)" : "zveřejnil(a)"} aktualitu <b>${esc(title)}</b>.</p><p><a href="${SITE.baseUrl}${url}">${SITE.baseUrl}${url}</a> (na webu asi za minutu${date > localNow() ? ", po uvedeném datu" : ""})</p>`);
  return [200, { url, path, draft: !!meta.draft, scheduled: date.slice(0, 10) > localNow().slice(0, 10), base: hash(r.files[0].content) }];
}
async function post(body, user, read, head, same) {
  const editing = body.path != null;
  if (editing && !NEWS_PATH.test(body.path)) return [400, { error: "path" }];
  const old = editing ? await readNews(body.path, read) : null;
  if (editing && !old) return [404, { error: "gone" }];
  if (editing && !mayChange(user, old.meta)) return [403, { error: "forbidden" }];
  if (editing && !same(old.base)) return [409, { error: "stale" }];
  const keep = editing && (!editable(old.body) || body.body === old.body);  // a text nobody touched is not cleaned again
  const title = oneLine(body.title, 200);
  const html = keep ? old.body : sanitise(String(body.body || "").slice(0, MAX_TEXT));
  const date = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(body.date || "") ? body.date : null;
  const cats = (Array.isArray(body.categories) ? body.categories : []).filter((c) => c in SITE.newsCategories);
  const files = (Array.isArray(body.files) ? body.files : []).slice(0, 30);
  if (!title || !date || (!plain(html) && !/<img /.test(html) && !keep)) return [400, { error: "missing" }];  // an old post may be nothing but a file to download
  // new uploads come with the blob made by "upload"; files already on the site only by their address
  const bad = (f) => !["image", "attachment", "inline"].includes(f.role) || (f.sha
    ? !/^[0-9a-f]{40}$/.test(f.sha) || !/^static\/media\/\d{4}\/\d{2}\/[a-z0-9-]+\.(pdf|jpg|png|webp)$/.test(f.path || "")
      || !TYPES[f.type] || f.path.split(".").pop() !== TYPES[f.type] || !validToken(f)  // the extension must match the sniffed type
    : !MEDIA_URL.test(f.url || ""));
  if (files.some(bad)) return [400, { error: "files" }];
  // a new upload never replaces a file already in the repository, except the same, unchanged file of the post being edited
  const had = old ? [old.meta.image, ...old.attachments.map((a) => a.url)] : [];
  for (const f of files.filter((f) => f.sha)) {
    const url = f.path.replace(/^static/, ""), there = await gh(contentsPath(f.path, head), { allow404: true });
    if (there && !(there.sha === f.sha && (had.includes(url) || old.body.includes(url)))) return [409, { error: "exists" }];
  }

  const media = files.map((f) => ({ ...f, url: f.sha ? f.path.replace(/^static/, "") : f.url }));
  const image = media.find((f) => f.role === "image");
  const attachments = media.filter((f) => f.role === "attachment").map((f) =>
    `<p class="file"><a href="${esc(f.url)}">${esc(oneLine(f.label || "Stáhnout", 120) || "Stáhnout")}</a> (${(f.ext || f.url.split(".").pop()).toUpperCase().replace(/[^A-Z0-9]/g, "")})</p>`).join("\n");
  const added = media.filter((f) => f.sha && (f.role !== "inline" || html.includes(f.url)));
  if (image && image.sha && image.thumb && validToken({ sha: image.thumb, path: "static" + thumbOf(image.url), type: "image/jpeg", token: image.thumbToken })) added.push({ path: "static" + thumbOf(image.url), sha: image.thumb });

  // saved without a change: the file stays letter for letter as it is, nothing is committed and nobody is notified
  const day = old && String(old.meta.date || ""), files0 = (l) => JSON.stringify(l.map((f) => [f.url, f.label]));
  if (editing && keep && title === oneLine(old.meta.title, 200) && day.slice(0, 16) === date && !!body.draft === !!old.meta.draft && (image ? image.url : null) === (old.meta.image || null)
    && oneLine(body.excerpt, 300) === oneLine(old.meta.excerpt, 300) && JSON.stringify(cats) === JSON.stringify(old.meta.categories || []) && !added.length
    && files0(media.filter((f) => f.role === "attachment").map((f) => ({ url: f.url, label: oneLine(f.label, 120) }))) === files0(old.attachments)
    && !(FEATURES.pin && user.role === "admin" && body.pinned != null && !!body.pinned !== !!old.meta.pinned))
    return [200, { url: old.meta.url, path: body.path, draft: !!old.meta.draft, scheduled: date.slice(0, 10) > localNow().slice(0, 10), base: old.base }];

  let path, url;
  if (editing) {
    path = body.path; url = old.meta.url;
  } else {
    const [d] = date.split("T"), [Y, M, D] = d.split("-");
    let slug = slugify(title), n = 1;
    while ((await read(`content/news/${Y}/${M}/${D}/${slug}${n > 1 ? `-${n}` : ""}.html`)) != null) n++;
    if (n > 1) slug += `-${n}`;
    path = `content/news/${Y}/${M}/${D}/${slug}.html`; url = `/${Y}/${M}/${D}/${slug}/`;
  }
  const excerpt = oneLine(body.excerpt, 300) || excerptOf(plain(html));
  const meta = { ...(old ? old.meta : {}), title, url, date: day && day.slice(0, 16) === date ? day : date, categories: cats.length ? cats : [DEFAULT_CATEGORY],
    image: image ? image.url : null, excerpt, imported: false };
  if (!(old && isImport(old.meta))) meta.author = (old && old.meta.author) || user.name;  // an import stays unsigned: no author, no owner
  // a new post, or an older one (not an import) without an account id, is claimed by whoever saves it (an admin does not take over a named author's post)
  if (!meta.authorId && !(old && isImport(old.meta)) && (!editing || user.role !== "admin" || !old.meta.author)) meta.authorId = user.id;
  // a draft is kept in the repository but not built; a future date is built once it has come (scheduled)
  if (body.draft) meta.draft = true; else delete meta.draft;
  // pinning a notice to the home page is the admins' call; an editor's save keeps whatever an admin set
  if (FEATURES.pin && user.role === "admin" && body.pinned != null) { if (body.pinned) meta.pinned = true; else delete meta.pinned; }
  if (editing) { meta.editedBy = user.name; meta.editedById = user.id; delete meta.status; }  // edited by staff: no longer an unreviewed import
  const action = meta.draft ? "draft" : editing ? "edit" : "publish";
  meta.audit = [...(Array.isArray(meta.audit) ? meta.audit : []), auditEntry(user, action)].slice(-50);
  const text = keep ? html : html.replace(/<\/(p|h2|h3|ul|ol|blockquote)>/g, "</$1>\n").trim();
  const doc = `---\n${JSON.stringify(meta, null, 1)}\n---\n${text}${attachments ? "\n" + attachments : ""}\n`;

  const what = meta.draft ? "Koncept aktuality" : date > localNow() ? "Naplánována aktualita" : editing ? "Upravena aktualita" : "Aktualita";
  return { meta, url, path, editing, title, date, action, files: [{ path, content: doc }, ...added.map((f) => ({ path: f.path, sha: f.sha }))], message: `${what}: ${title} (${user.name})` };
}

// Prague time as "YYYY-MM-DDTHH:MM", the same form the editor sends (it fills in the device's local time)
function localNow() {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Prague", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(new Date()).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

// ---------------------------------------------------------------- events (content/events.json)

const EVENTS_PATH = "content/events.json";
const WHEN = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/;

async function readEvents(read = readFile) {
  const text = await read(EVENTS_PATH);
  const list = text ? JSON.parse(text) : [];
  return Array.isArray(list) ? list : [];
}

const eventBase = (e) => hash(JSON.stringify(e)), eventOut = (e) => ({ ...e, description: e.description || "", base: eventBase(e) });  // base: only for the editor, never in the file
const eventSlug = (title, start) => `${slugify(title).slice(0, 60)}-${start.slice(0, 10)}`;

async function listEvents() {
  return [200, { events: (await readEvents()).map(eventOut) }];
}

async function saveEvent(body, user) {
  const title = oneLine(body.title, 200);
  const start = WHEN.test(body.start || "") ? body.start : null;
  const end = WHEN.test(body.end || "") ? body.end : start;
  const place = oneLine(body.place, 120);
  const description = sanitise(String(body.description || "").slice(0, 20000));
  if (!title || !start || end < start) return [400, { error: "missing" }];
  const same = unchanged(body.base), r = await edit(user, async (read) => {
    const list = await readEvents(read);
    const i = body.url ? list.findIndex((e) => e.url === body.url) : -1;
    if (body.url && i < 0) return [404, { error: "gone" }];
    if (i >= 0 && !mayChange(user, list[i])) return [403, { error: "forbidden" }];
    if (i >= 0 && !same(eventBase(list[i]))) return [409, { error: "stale" }];
    let url = i >= 0 ? list[i].url : `/udalost/${eventSlug(title, start)}/`;
    for (let n = 2; i < 0 && list.some((e) => e.url === url); n++) url = `/udalost/${eventSlug(title, start)}-${n}/`;
    const event = { ...(i >= 0 ? list[i] : { author: user.name, authorId: user.id }), title, start, end, allDay: !!body.allDay, url, description, ...(place ? { place } : {}) };
    if (!place) delete event.place;
    if (i >= 0) { event.editedBy = user.name; list[i] = event; } else list.push(event);
    list.sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
    return { i, url, event, files: [{ path: EVENTS_PATH, content: JSON.stringify(list, null, 1) + "\n" }], message: `${i >= 0 ? "Upravena událost" : "Událost"}: ${title} (${user.name})`, action: i >= 0 ? "event-edit" : "event" };
  });
  if (Array.isArray(r)) return r;
  const { i, url, event } = r;
  await notify(`${i >= 0 ? "Upravená" : "Nová"} událost: ${title}`, `<p>${esc(user.name)} ${i >= 0 ? "upravil(a)" : "přidal(a)"} událost <b>${esc(title)}</b> (${esc(start)}).</p>`);
  return [200, { url, event: eventOut(event) }];
}

async function removeEvent(body, user) {
  const same = unchanged(body.base), r = await edit(user, async (read) => {
    const list = await readEvents(read);
    const i = list.findIndex((e) => e.url === body.url);
    if (i < 0) return [404, { error: "gone" }];
    if (!mayChange(user, list[i])) return [403, { error: "forbidden" }];
    if (!same(eventBase(list[i]))) return changed(eventBase(list[i]), list[i]);
    const [gone] = list.splice(i, 1);
    return { gone, files: [{ path: EVENTS_PATH, content: JSON.stringify(list, null, 1) + "\n" }], message: `Smazána událost: ${gone.title} (${user.name})`, action: "event-delete" };
  });
  if (Array.isArray(r)) return r;
  const { gone } = r;
  await notify(`Smazaná událost: ${gone.title}`, `<p>${esc(user.name)} smazal(a) událost <b>${esc(gone.title)}</b> (${esc(gone.start)}).</p>`);
  return [200, { url: gone.url }];
}

// ---------------------------------------------------------------- handler

const MAX_JSON = 5 * 1024 * 1024;  // Vercel itself refuses a request over 4.5 MB
async function readJson(req) {  // null: too large
  if (req.body && typeof req.body === "object") return req.body;  // Vercel parses JSON bodies
  const chunks = [];
  let size = 0;
  for await (const c of req) { size += c.length; if (size <= MAX_JSON) chunks.push(c); }  // the rest is read but not kept, so the answer still gets through
  if (size > MAX_JSON) return null;
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"); } catch { return {}; }
}

const sameOrigin = (req) => {
  try { return !!req.headers.origin && new URL(req.headers.origin).host === req.headers.host; } catch { return false; }
};

module.exports = async (req, res) => {
  const send = (status, data) => { res.statusCode = status; res.setHeader("Content-Type", "application/json; charset=utf-8"); res.setHeader("Cache-Control", "no-store"); res.end(JSON.stringify(data)); };
  // what the back office needs to know here (its App.tsx whoAmI, news/store.ts); auth, list and manageUsersAt: for pages of the old editor still open
  const info = (user) => ({ auth: "better-auth", mail: !!env("RESEND_API_KEY"), list: "/api/news?list=1", manageUsersAt: SITES.SITES.main.editor + "#/pristupy",
    elsewhere: (user && user.elsewhere) || null, site: HERE, perms: (user && user.perms) || [], user: user ? user.name : null, id: user ? user.id : null, email: user ? user.email : null, lang: user ? user.lang : null, storedRole: user ? user.storedRole : null, role: user ? user.role : null, owner: !!(user && user.owner), twoFactor: !!(user && user.twoFactor), needs2fa: !!(user && user.needs2fa),
    categories: CATEGORIES.map((c) => [c, SITE.newsCategories[c]]), allCategories: SITE.newsCategories, defaultCategory: DEFAULT_CATEGORY,
    features: { events: !!FEATURES.events, pin: !!FEATURES.pin && !!user && user.role === "admin" && !user.needs2fa } });
  if (req.method !== "GET" && req.method !== "POST") { res.setHeader("Allow", "GET, POST"); return send(405, { error: "method" }); }
  // Every change must come from this site's own pages: a browser always sends Origin with such a POST, and the
  // session cookie is SameSite=Strict. A request with a foreign Origin, or with none, is refused.
  if (req.method === "POST" && !sameOrigin(req)) return send(403, { error: "origin" });
  const wantsList = req.method === "GET" && /[?&]list=1(?:&|$)/.test(req.url || "");
  if (!configured() || ((req.method === "POST" || wantsList) && !env("GITHUB_TOKEN"))) return req.method === "GET" && !wantsList ? send(200, { ...info(null), configured: false }) : send(503, { error: "config" });
  try {
    const user = await session(req);
    if (req.method === "GET" && !wantsList) return send(200, info(user));
    if (!user) return send(401, { error: "session" });
    if (user.elsewhere) return send(403, { error: "forbidden" });  // set to publish only on the main site
    if (user.needs2fa) return send(403, { error: "2fa" });  // news.all and user managers work only with two-step sign-in on
    if (wantsList) { const [status, data] = await listNews(); return send(status, { ...info(user), ...data }); }  // drafts and scheduled posts are listed only here, behind the session
    const body = await readJson(req);
    if (!body) return send(413, { error: "size" });
    if (body.action === "upload") return send(...(await upload(body)));
    if (body.action === "publish") return send(...(await publish(body, user)));
    if (body.action === "load") return send(...(await load(body, user)));
    if (body.action === "delete") return send(...(await remove(body, user)));
    if (FEATURES.events) {
      if (body.action === "events") return send(...(await listEvents()));
      if (body.action === "event") return send(...(await saveEvent(body, user)));
      if (body.action === "event-delete") return send(...(await removeEvent(body, user)));
    }
    return send(400, { error: "action" });
  } catch (e) {
    console.error("news: error", e && (e.code || e.status || e.name));  // never the message: it may quote the content
    return send(502, { error: "server" });
  }
};

module.exports.sanitise = sanitise; module.exports._load = load; module.exports._publish = publish;  // the last two: tests/e2e/unchanged.js of the main repository

module.exports.slugify = slugify;
module.exports.useAuth = (loader) => { loadAuth = loader; };
module.exports.FEATURES = FEATURES;  // tests/saving.test.js checks the events too, which this site has switched off
