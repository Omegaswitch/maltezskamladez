// /sprava/, the back office for the news of Mládež: static/sprava comes from the main repository (maltezskyrad: npm run build:cmm -- <this folder>), never edited here.
const { test } = require("node:test"), assert = require("node:assert"), fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const ROOT = path.join(__dirname, ".."), DIR = path.join(ROOT, "static/sprava"), note = require("./sprava.json"), sha = (f) => crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex").slice(0, 16);

test("static/sprava is whole and as it was built", () => {
  const there = fs.readdirSync(DIR, { recursive: true }).filter((f) => fs.statSync(path.join(DIR, f)).isFile()).map((f) => f.split(path.sep).join("/")).sort();
  assert.deepStrictEqual(there, Object.keys(note.files).sort(), "a file is missing or was added; run npm run build:cmm in the main repository");
  for (const [f, h] of Object.entries(note.files)) assert.strictEqual(sha(path.join(DIR, f)), h, `${f} was changed here; change it in the main repository and run npm run build:cmm there`);
});

// only where the main repository lies next to this one
const main = [process.env.MAIN_REPO, "../maltezskyrad"].filter(Boolean).map((d) => path.resolve(ROOT, d)).find((d) => fs.existsSync(path.join(d, "scripts/cmm.json")));
test("static/sprava is the newest from the main repository", { skip: !main && "the main repository is not next to this one" }, async () => {
  const { stale } = await import(path.join(main, "scripts/cmm.mjs"));
  assert.deepStrictEqual(stale(), [], "changed since; run npm run build:cmm in the main repository"); assert.strictEqual(require(path.join(main, "scripts/cmm.json")).from, note.from, "built from another state; run npm run build:cmm in the main repository");
});

test("the old address of the editor leads to it, with what the links in e-mails carry", () => {
  const v = require("../vercel.json"); assert.deepStrictEqual(v.redirects.find((r) => r.source === "/pridat-aktualitu/"), { source: "/pridat-aktualitu/", destination: "/sprava/?aktuality=1", permanent: false });
  assert.ok(v.rewrites.some((r) => r.source === "/sprava/assets/(.*)" && r.destination === "/api/gone") && fs.existsSync(path.join(ROOT, "api/gone.js")));
  assert.ok(fs.readFileSync(path.join(ROOT, "build.py"), "utf8").includes('href="/sprava/" rel="nofollow" lang="cs">Přihlášení redaktorů'));
});
