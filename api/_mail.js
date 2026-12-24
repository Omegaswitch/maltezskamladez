// The one look of every e-mail the site sends (sign-in, invitations, news notices, GDPR forms) — the same design as the
// nomination portal's e-mails (pmmbohemia.eu, src/server/mail.ts): the website's frame — red top bar, the banner with the
// Grand Priory's lockup (static/img/email-header-<lang>.jpg, rendered from the site header in each language), the graphite menu band, then the
// grey footer (full name, legal name, IČO, seat, contact) and the red footer. Table layout and inline styles for Gmail and
// Outlook.
const SITE = require("../content/site.json");
const SITES = require("./_sites.js");
// the letterhead follows the language of the body: banner, names, footer lines and links (cs, en, fr, it, de)
const L = {
  cs: { home: "", privacy: "/ochrana-osobnich-udaju/", auto: "Zprávu odeslal web automaticky.", main: "Hlavní web", priv: "Ochrana osobních údajů", id: "IČO" },
  en: { home: "en/", privacy: "/en/privacy/", auto: "This message was sent automatically by the website.", main: "Main website", priv: "Privacy", id: "Reg. No." },
  fr: { home: "fr/", privacy: "/fr/confidentialite/", auto: "Ce message a été envoyé automatiquement par le site.", main: "Site principal", priv: "Confidentialité", id: "N° d’identification" },
  it: { home: "it/", privacy: "/it/privacy/", auto: "Messaggio inviato automaticamente dal sito.", main: "Sito principale", priv: "Privacy", id: "N. di registrazione" },
  de: { home: "de/", privacy: "/de/datenschutz/", auto: "Diese Nachricht wurde automatisch von der Website versandt.", main: "Hauptwebsite", priv: "Datenschutz", id: "Reg.-Nr." },
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// images need a full address
const ORIGIN = (() => { try { return new URL(process.env.BETTER_AUTH_URL).origin; } catch { return "https://www.maltezskyrad.cz"; } })();
// Every e-mail is set in EB Garamond, text, headings, buttons and codes alike (the office's rule: no second font). Mail programs that
// load fonts (Apple Mail, iPhone, Thunderbird) take it from the website; Gmail and Outlook do not load any, unless it is installed
// on that computer, and show Garamond or Georgia instead. Outlook for Windows needs its stand-in named, or it takes Times.
const FONT = "'EB Garamond',Garamond,Georgia,serif";
const face = (file, weight, style) => `@font-face{font-family:'EB Garamond';font-style:${style};font-weight:${weight};src:url(https://www.maltezskyrad.cz/fonts/eb-garamond-mail-${file}.woff2) format('woff2')}`;
const FONT_HEAD = `<!--[if mso]><style>@font-face{font-family:'EB Garamond';mso-font-alt:'Garamond'}</style><![endif]-->` +
  `<!--[if !mso]><!--><style>${face("400", 400, "normal")}${face("700", 700, "normal")}${face("400-italic", 400, "italic")}</style><!--<![endif]-->` +
  `<style>body,table,td,p,li,a,h1,h2,h3{font-family:${FONT}}</style>`;

// whose letterhead: this site's own (content/site.json), or another site sharing the accounts (api/_sites.js, e.g. "cmm")
const OWN = { origin: ORIGIN, host: new URL(SITE.baseUrl).host, names: SITE.names, contact: SITE.contact };
const brandOf = (brand) => (brand && SITES.SITES[brand] && SITES.SITES[brand].letterhead) || OWN;

const frame = (body, lang = "cs", brand) => { const lg = L[lang] ? lang : "cs", t = L[lg], B = brandOf(brand), ORIGIN = B.origin, C = B.contact, NAMES = B.names[lg] || B.names.cs; return (
  `<!doctype html><html lang="${lg}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">` +
  FONT_HEAD + `<style>h1,h2,h3{font-weight:normal;color:#111111}</style></head>` +
  `<body style="margin:0;padding:0;background:#f3f3f3">` +
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f3f3"><tr><td align="center" style="padding:16px 8px">` +
  `<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;font-family:${FONT}">` +
  `<tr><td style="background:#e31a18;color:#ffffff;font-size:14px;font-weight:bold;padding:8px 24px">${esc(NAMES.orderActivities)} · ${esc(NAMES.entity)}</td></tr>` +
  `<tr><td style="padding:0;line-height:0"><a href="${ORIGIN}/${t.home}"><img src="${ORIGIN}/img/email-header-${lg}.jpg" width="600" alt="${esc(NAMES.lockup)}" style="display:block;width:100%;max-width:600px;height:auto;border:0"></a></td></tr>` +
  `<tr><td style="background:#454545;height:10px;line-height:10px;font-size:0">&nbsp;</td></tr>` +
  `<tr><td style="padding:28px 32px 18px;color:#333333;font-size:18px;line-height:1.5">${body}</td></tr>` +
  // the website's footer: full name, then the legal name, IČO and seat a legal person states in its letters
  `<tr><td style="border-top:1px solid #c7c7c7;padding:16px 32px;font-size:15px;line-height:1.45;color:#3d3d3d">` +
  `<p style="margin:0 0 6px;font-weight:bold;color:#111111">${esc(NAMES.order)} – ${esc(NAMES.entity)}</p>` +
  `<p style="margin:0 0 6px">${esc(C.legalName)}, ${esc(t.id)} ${esc(C.ico)} · ${esc(lg === "cs" ? C.address : C.addressIntl || C.address)} · <a href="mailto:${esc(C.email)}" style="color:#c80e00">${esc(C.email)}</a> · ${C.phones.map((x) => esc(x).replace(/ /g, "&nbsp;")).join(" · ")}</p>` +
  `<p style="margin:0">${esc(t.auto)}</p></td></tr>` +
  `<tr><td style="background:#e31a18;color:#ffffff;padding:16px 32px;font-size:15px">${esc(t.main)}: <a href="${ORIGIN}/${t.home}" style="color:#ffffff">${esc(B.host)}</a> · <a href="${ORIGIN}${t.privacy}" style="color:#ffffff">${esc(t.priv)}</a></td></tr>` +
  `</table></td></tr></table></body></html>`); };

const button = (url, label) =>
  `<p style="margin:24px 0"><a href="${esc(url)}" style="display:inline-block;padding:12px 26px;background:#e31a18;color:#ffffff;font-weight:bold;text-decoration:none;border-radius:2px">${label}</a></p>`;

module.exports = { frame, button, esc, FONT, FONT_HEAD, ORIGIN };
