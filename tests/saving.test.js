// Two people at once in the news editor (api/news.js): the second one's whole saving is put before every request to GitHub that the first one makes, in turn.
// Each saving is either in the repository whole or refused with 409 (404 when the thing is gone); nothing disappears without a word. GitHub is a stub that keeps commits.
const { test } = require("node:test"), assert = require("node:assert");
process.env.DATABASE_URL = "postgres://stub"; process.env.BETTER_AUTH_SECRET = "test-secret"; process.env.GITHUB_TOKEN = "test-token";
const news = require("../api/news.js"), HOST = new URL(require("../content/site.json").baseUrl).host;
news.FEATURES.events = true;  // off on this site today, but kept in order
const PEOPLE = { a: { id: "u-a", name: "Anna", role: "owner", twoFactorEnabled: true }, b: { id: "u-b", name: "Bára", role: "owner", twoFactorEnabled: true } };
news.useAuth(async () => ({ api: { getSession: async ({ headers }) => { const user = PEOPLE[/s=(\w)/.exec(headers.get("cookie") || "")?.[1]]; return user ? { user, session: {} } : null; } } }));

const POST = "content/news/2026/11/02/koncert.html", EVENTS = "content/events.json", OLD = "/udalost/stara-2027-01-20/", OTHER = "/udalost/jina-2027-01-21/";
const doc = (body) => `---\n${JSON.stringify({ title: "Koncert", url: "/2026/11/02/koncert/", date: "2026-11-02T10:00", categories: [], author: "Anna", authorId: "u-a", excerpt: "x", image: null }, null, 1)}\n---\n${body}\n`;
const ev = (title, url, day) => ({ author: "Anna", authorId: "u-a", title, start: `${day} 10:00`, end: `${day} 11:00`, allDay: false, url, description: "" });
let head, snaps, trees, commits, n, before;
function reset() {
  head = "c0"; n = 0; before = null; commits = []; trees = new Map();
  snaps = new Map([[head, new Map([[POST, doc("<p>Původní</p>")], [EVENTS, JSON.stringify([ev("Stará", OLD, "2027-01-20"), ev("Jiná", OTHER, "2027-01-21")], null, 1) + "\n"]])]]);
}
global.fetch = async (u, o = {}) => {
  const p = decodeURIComponent(new URL(u).pathname), ref = new URL(u).searchParams.get("ref"), b = o.body && JSON.parse(o.body), json = (d, status = 200) => ({ ok: status < 300, status, json: async () => d });
  assert.ok(u.startsWith("https://api.github.com/"), u);
  if (before) await before();
  if (p.includes("/contents/")) { const t = snaps.get(ref === "main" ? head : ref).get(p.split("/contents/")[1]); return t == null ? json({}, 404) : json({ content: Buffer.from(t).toString("base64") }); }
  if (p.includes("/git/ref/")) return json({ object: { sha: head } });
  if (p.includes("/git/trees/")) return json({ tree: [...snaps.get(head)].filter(([, v]) => v != null).map(([path]) => ({ path })) });
  if (p.includes("/git/commits/")) return json({ tree: { sha: p.split("/").pop() } });
  const id = "x" + ++n;
  if (p.endsWith("/git/trees")) { const t = new Map(snaps.get(b.base_tree)); for (const f of b.tree) t.set(f.path, f.sha === null ? null : f.content); trees.set(id, t); return json({ sha: id }); }
  if (p.endsWith("/git/commits")) { snaps.set(id, trees.get(b.tree)); trees.set(id, b); return json({ sha: id }); }
  if (trees.get(b.sha).parents[0] !== head) return json({}, 422);
  head = b.sha; commits.push(trees.get(b.sha)); return json({});
};
const at = (path) => snaps.get(head).get(path), events = () => JSON.parse(at(EVENTS)), titles = () => events().map((e) => e.title);
const call = (who, body) => new Promise((done) => news({ method: body ? "POST" : "GET", url: "/api/news" + (body ? "" : "?list=1"), body, headers: { host: HOST, origin: `https://${HOST}`, cookie: `s=${who}` } },
  { setHeader() {}, end(s) { done({ status: this.statusCode, body: JSON.parse(s) }); } }));

async function everyOrder(name, one, two, check) {
  let calls = 0; reset(); before = () => { calls++; }; await one(); before = null;
  assert.ok(calls >= 6, name);
  for (let k = 0; k <= calls; k++) {
    reset(); let i = 0, other;
    before = async () => { if (i++ !== k) return; const mine = before; before = null; other = await two(); before = mine; };
    const first = await one(); before = null; other ||= await two();
    const m = `${name}, order ${k}: ${first.status} ${other.status}`;
    assert.ok([first, other].every((r) => [200, 404, 409].includes(r.status)) && [first, other].some((r) => r.status === 200), m);
    assert.strictEqual(commits.length, [first, other].filter((r) => r.status === 200).length, m);
    check(first.status === 200, other.status === 200, m, first, other);
  }
}
// what the editor sends after the list and the post were opened; old: a tab opened before the base was sent
async function opened() {
  reset();
  const listed = (await call("a")).body.posts[0], loaded = (await call("a", { action: "load", path: POST })).body, list = (await call("a", { action: "events" })).body.events;
  assert.strictEqual(listed.base, loaded.base); assert.ok(list.every((e) => /^[0-9a-f]{12}$/.test(e.base)));
  return { base: loaded.base, ev: list.find((e) => e.url === OLD), ev2: list.find((e) => e.url === OTHER) };
}
const write = (who, body, more) => () => call(who, { action: "publish", title: "Koncert", date: "2026-11-02T10:00", body: `<p>${body}</p>`, categories: [], files: [], ...more });
const event = (who, title, more) => () => call(who, { action: "event", title, start: "2027-02-02 10:00", end: "2027-02-02 11:00", ...more });

test("news: new posts of one name both stay; of two changes of one post one is refused; a post somebody has just changed is not deleted", async () => {
  const { base } = await opened();
  await everyOrder("two new posts", write("a", "První"), write("b", "Druhá"), (a, b, m) => { const all = [...snaps.get(head).values()].join(); assert.deepStrictEqual([a, b, /První/.test(all), /Druhá/.test(all), /Původní/.test(all)], [true, true, true, true, true], m); });
  await everyOrder("one post twice", write("a", "První", { path: POST, base }), write("b", "Druhá", { path: POST, base }), (a, b, m, x, y) => {
    assert.ok(a !== b, m); assert.deepStrictEqual([/První/.test(at(POST)), /Druhá/.test(at(POST))], [a, b], m); assert.strictEqual((a ? y : x).body.error, "stale", m); });
  const del = (who, more) => () => call(who, { action: "delete", path: POST, base, ...more });
  const kept = (a, b, m) => { assert.ok(a !== b, m); assert.deepStrictEqual([/První/.test(at(POST) || ""), at(POST) === null], [a, b], m); };
  await everyOrder("changed, deleted", write("a", "První", { path: POST, base }), del("b"), kept);
  await everyOrder("deleted, changed", del("a"), write("b", "První", { path: POST, base }), (a, b, m) => kept(b, a, m));
  // asked again with the new base, it goes
  reset(); await write("b", "První", { path: POST, base })(); const r = await del("a")();
  assert.deepStrictEqual([r.status, r.body.error, r.body.by], [409, "changed", "Bára"]); assert.strictEqual((await del("a", { base: r.body.base })()).status, 200); assert.strictEqual(at(POST), null);
});

test("events: they share one file, yet each keeps its own changes", async () => {
  const { ev, ev2 } = await opened(), change = (who, title, e) => event(who, title, { url: e.url, base: e.base }), del = (who, e) => () => call(who, { action: "event-delete", url: e.url, base: e.base });
  await everyOrder("two new", event("a", "Nová"), event("b", "Druhá nová"), (a, b, m) => { assert.ok(a && b, m); assert.deepStrictEqual(titles().sort(), ["Druhá nová", "Jiná", "Nová", "Stará"], m); });
  await everyOrder("new, changed", event("a", "Nová"), change("b", "Upravená", ev), (a, b, m) => { assert.ok(a && b, m); assert.deepStrictEqual(titles().sort(), ["Jiná", "Nová", "Upravená"], m); });
  await everyOrder("changed, deleted: two events", change("a", "Upravená", ev), del("b", ev2), (a, b, m) => { assert.ok(a && b, m); assert.deepStrictEqual(titles(), ["Upravená"], m); });
  await everyOrder("deleted, new", del("a", ev), event("b", "Nová"), (a, b, m) => { assert.ok(a && b, m); assert.deepStrictEqual(titles().sort(), ["Jiná", "Nová"], m); });
  await everyOrder("one event twice", change("a", "První", ev), change("b", "Druhá", ev), (a, b, m, x, y) => { assert.ok(a !== b, m); assert.deepStrictEqual(titles().sort(), [a ? "První" : "Druhá", "Jiná"].sort(), m); assert.strictEqual((a ? y : x).body.error, "stale", m); });
  await everyOrder("one event changed and deleted", change("a", "První", ev), del("b", ev), (a, b, m) => { assert.ok(a !== b, m); assert.deepStrictEqual(titles().sort(), a ? ["Jiná", "První"] : ["Jiná"], m); });
  await everyOrder("one event deleted and changed", del("a", ev), change("b", "První", ev), (a, b, m) => { assert.ok(a !== b, m); assert.deepStrictEqual(titles().sort(), b ? ["Jiná", "První"] : ["Jiná"], m); });
  assert.ok(!/"base"/.test(at(EVENTS)), "the base is only for the editor"); reset(); const saved = (await change("a", "První", ev)()).body.event;
  assert.strictEqual((await change("a", "Podruhé", saved)()).status, 200, "a second change without loading the list again");
});

test("a tab of the editor opened before this version saves and deletes as before, only never over something saved during its request", async () => {
  await opened(); const old = write("a", "První", { path: POST });
  reset(); assert.strictEqual((await old()).status, 200); assert.strictEqual((await event("a", "Upravená", { url: OLD })()).status, 200); assert.strictEqual((await call("a", { action: "event-delete", url: OLD })).status, 200); assert.strictEqual((await call("a", { action: "delete", path: POST })).status, 200);
  await everyOrder("old tab, new event", event("a", "Upravená", { url: OLD }), event("b", "Nová"), (a, b, m) => { assert.ok(a && b, m); assert.deepStrictEqual(titles().sort(), ["Jiná", "Nová", "Upravená"], m); });
  // the other one saves after this request has read the post
  for (const one of [old, () => call("a", { action: "delete", path: POST })]) for (let k = 2; k < 6; k++) {
    reset(); let i = 0; before = async () => { if (i++ !== k) return; before = null; assert.strictEqual((await write("b", "Druhá", { path: POST })()).status, 200); };
    assert.strictEqual((await one()).status, 409, String(k)); assert.match(at(POST), /Druhá/);
  }
});
