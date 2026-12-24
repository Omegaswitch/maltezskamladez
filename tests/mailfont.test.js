// The office's rule: every e-mail is in EB Garamond, with no second font. A new mail that names another font, or changes
// the shared letterhead's font, fails here.
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path");
const FILE = (f) => /^eb-garamond-mail-(400|700|400-italic)\.woff2$/.test(f);  // they live on the main site
const API = path.join(__dirname, "..", "api"), M = require("../api/_mail.js");

test("the letterhead names EB Garamond first, everywhere", () => {
  const html = M.frame(`<h2>Nadpis</h2><p>Text</p>${M.button("https://example.cz/", "Otevřít")}`, "cs");
  const fonts = [...html.matchAll(/font-family:([^;}"]*)/g)].map((m) => m[1]);
  assert.ok(fonts.length > 4);
  for (const f of fonts) assert.match(f, /^'EB Garamond'/);
  assert.ok(html.includes("mso-font-alt"), "Outlook for Windows has its stand-in named");
  for (const [, file] of html.matchAll(/maltezskyrad\.cz\/fonts\/([\w-]+\.woff2)/g)) assert.ok(FILE(file), file);
});
test("no e-mail code names another font", () => {
  for (const f of fs.readdirSync(API).filter((x) => /\.m?js$/.test(x))) {
    const bad = fs.readFileSync(path.join(API, f), "utf8").match(/\b(Arial|Helvetica|Segoe UI|Verdana|Calibri|Tahoma|sans-serif)\b/);
    assert.ok(!bad, `${f} names ${bad && bad[0]}`);
  }
});
