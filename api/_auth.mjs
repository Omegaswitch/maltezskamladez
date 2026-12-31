// Better Auth for /sprava/: e-mail + password sign-in, sessions and roles (editor/admin) kept in Postgres.
// Files starting with "_" are not routes on Vercel; api/auth/[...all].js serves this at /api/auth/*.
// Env: DATABASE_URL (Postgres, e.g. Neon), BETTER_AUTH_SECRET (long random string), BETTER_AUTH_URL (site origin),
//      RESEND_API_KEY and MAIL_FROM for the e-mails below.
// Nobody can sign themselves up: an admin adds a co-worker's e-mail, the co-worker gets a link and sets a password.
// With RESEND_API_KEY set, signing in on a new device or browser also asks for a code sent by e-mail; that browser
// is then trusted for 30 days. Without it there are no codes (they could not be delivered) and links go to the log.
import { betterAuth } from "better-auth";
import { admin, twoFactor } from "better-auth/plugins";
import { APIError, createAuthMiddleware, getSessionFromCtx, isAPIError } from "better-auth/api";
import { deleteSessionCookie } from "better-auth/cookies";
import { createHmac, randomBytes } from "node:crypto";
import { createAccessControl } from "better-auth/plugins/access";
import { adminAc, defaultStatements } from "better-auth/plugins/admin/access";
import pg from "pg";
import mailLook from "./_mail.js";
import { authHooks } from "./_authlog.mjs";
import { sessionsPlugin } from "./_sessions.mjs";
import SITES from "./_sites.js";
import P from "./_perms.js";
const { frame, button, esc } = mailLook;

// Roles: what a person may do is their boxes (api/_perms.js, user_perms); the role is kept for Better Auth and as the old fallback.
// "owner" (only for people who hold every box) may also delete an account (/api/auth/admin/remove-user, the one admin endpoint open in api/auth.js); everyone else is managed through api/team.js.
const ac = createAccessControl(defaultStatements);
// "members" may only use the member database at /sprava/ (no news); "directory" (Členové) only sees the map and member list there, read-only.
const roles = { owner: ac.newRole(adminAc.statements), admin: ac.newRole({ user: [], session: [] }), editor: ac.newRole({ user: [], session: [] }), members: ac.newRole({ user: [], session: [] }), directory: ac.newRole({ user: [], session: [] }) };

const DAYS = 24 * 3600, MAIL = !!process.env.RESEND_API_KEY;
// two-step sign-in is always on in production: without RESEND_API_KEY sign-ins then fail (no code arrives) rather than
// quietly going without it. Only a local / preview run without a mail key skips it.
const TWO_FA = MAIL || process.env.VERCEL_ENV === "production";
// the site's address as people see it (BETTER_AUTH_URL), e.g. orderofmalta.cz until maltezskyrad.cz takes over
// running as the site of Česká maltézská mládež (cmm.…): its own letterhead comes from its content/site.json
const SITE = (() => { try { return new URL(process.env.BETTER_AUTH_URL).host.replace(/^www\./, ""); } catch { return "maltezskyrad.cz"; } })();
const HERE_CMM = SITE.startsWith("cmm.");
async function mail(to, subject, body, lang, brand) {
  const html = frame(body, lang, brand);  // brand: another site's letterhead (api/_sites.js), e.g. "cmm" for Mládež  // the letterhead in the language of the text
  if (!MAIL) return console.log(`auth mail not sent (no RESEND_API_KEY): ${subject} → ${to}`);
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST", headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: process.env.MAIL_FROM || `${HERE_CMM || brand === "cmm" ? "Česká maltézská mládež" : "Maltézský řád"} <web@${SITE.split(".").slice(-2).join(".")}>`  /* the verified main domain, also from cmm. */, to, subject, html }),
  });
  if (!r.ok) console.log(`auth mail: resend ${r.status}`);
}

// e-mail texts in the language chosen when the person was added (user.lang)
const T = {
  cs: { perm: { "news.main": "psaní aktualit na webu Českého velkopřevorství", "news.cmm": "psaní aktualit na webu České maltézské mládeže", "news.all": "úpravy aktualit ostatních autorů", "members.basic": "nahlížení do mapy a seznamu členů se základními kontakty", "members.full": "nahlížení do členské databáze", "members.edit": "správu členské databáze", "members.import": "import a export členské databáze", mail: "rozesílání e-mailů", files: "sdílení souborů", pmm: "archiv vyznamenání PMM", activity: "přehled aktivity uživatelů", "access.main": "správu uživatelů", "access.cmm": "správu uživatelů webu České maltézské mládeže",
    "members.export": "stahování a tisk seznamů členů", "mail.see": "čtení odeslaných e-mailů, odpovědí a schůzek", "files.see": "nahlížení do souborů ke stažení", "questionnaires.see": "nahlížení do dotazníků a odpovědí členů", "gdpr.see": "čtení formulářů GDPR z webu", "candidates.see": "nahlížení do přihlášek kandidátů", "office": "kontakty kanceláře, znění e-mailů a stav systému" }, and: " a ", hello: (n) => `Dobrý den, ${n},`,
    of: "Českého velkopřevorství", ofCmm: "České maltézské mládeže", inviteSubject: (o) => `Pozvánka: přístup na web ${o}`, added: (w, s, o) => `byl(a) jste přidán(a) mezi ty, kdo mají přístup na web ${o} (${s}): ${w}.`,
    create: (e) => `Vytvořte si heslo; potom se přihlásíte tímto e-mailem (${e}) a svým heslem.`, createBtn: "Vytvořit heslo a přihlásit se",
    valid: "Odkaz platí 3 dny. Nejde-li tlačítko otevřít, zkopírujte do prohlížeče tuto adresu:", validReset: "Odkaz platí 1 hodinu. Nejde-li tlačítko otevřít, zkopírujte do prohlížeče tuto adresu:", resetSubject: (s) => `Nastavení hesla – ${s}`,
    reset: (s) => `nové heslo pro přihlášení na ${s} si nastavíte zde:`, resetBtn: "Nastavit heslo", ignore: "Pokud jste o to nežádali, e-mail prosím ignorujte.",
    codeSubject: "Kód pro přihlášení", code: (s) => `Kód pro přihlášení na ${s}:`, codeNote: "Platí 10 minut. Pokud se právě nepřihlašujete, kód nikomu nesdělujte a dejte vědět správci webu.",
    alertSubject: "Přihlášení z nového místa", alertIntro: (s) => `na váš účet na webu ${s} se právě někdo přihlásil z adresy, ze které jste se dosud nepřihlašoval(a):`, when: "Kdy", where: "Přibližné místo", mapNote: "Místo je určené podle IP adresy, proto jen přibližně (často jen město poskytovatele připojení).", mapLink: "Otevřít mapu", ip: "IP adresa", device: "Zařízení", ifYou: "Pokud jste to byl(a) vy, nemusíte nic dělat.", alertBtn: "Nebyl(a) jsem to – zabezpečit účet", alertNote: "Otevře se stránka, kde si vyžádáte odkaz k nastavení nového hesla. Jste-li právě přihlášen(a), otevře se Můj účet, kde heslo změníte a cizí zařízení odhlásíte. Nové heslo z odkazu odhlásí účet na všech zařízeních." },
  en: { perm: { "news.main": "writing news posts on the website of the Grand Priory", "news.cmm": "writing news posts on the website of the Czech Maltese Youth", "news.all": "editing other authors’ news posts", "members.basic": "viewing the map and the list of members with their basic contact details", "members.full": "viewing the member database", "members.edit": "managing the member database", "members.import": "importing and exporting the member database", mail: "sending e-mails", files: "sharing files", pmm: "the PMM awards archive", activity: "the users’ activity log", "access.main": "managing users", "access.cmm": "managing the users of the Czech Maltese Youth website",
    "members.export": "downloading and printing lists of members", "mail.see": "reading the e-mails sent, replies and meetings", "files.see": "viewing the shared files", "questionnaires.see": "viewing the questionnaires and the members’ answers", "gdpr.see": "reading the GDPR forms from the website", "candidates.see": "viewing the candidates’ applications", "office": "the office contacts, the wording of e-mails and the system status" }, and: " and ", hello: (n) => `Dear ${n},`,
    of: "the Grand Priory of Bohemia", ofCmm: "the Czech Maltese Youth", inviteSubject: (o) => `Invitation: access to the website of ${o}`, added: (w, s, o) => `you have been given access to the website of ${o} (${s}) for ${w}.`,
    create: (e) => `Please create your password; you will then sign in with this e-mail address (${e}) and your password.`, createBtn: "Create password and sign in",
    valid: "The link is valid for 3 days. If the button does not work, copy this address into your browser:", validReset: "The link is valid for 1 hour. If the button does not work, copy this address into your browser:", resetSubject: (s) => `Set your password – ${s}`,
    reset: (s) => `you can set a new password for ${s} here:`, resetBtn: "Set password", ignore: "If you did not ask for this, please ignore this e-mail.",
    codeSubject: "Sign-in code", code: (s) => `Your sign-in code for ${s}:`, codeNote: "Valid for 10 minutes. If you are not signing in right now, do not share the code and let the site administrator know.",
    alertSubject: "Sign-in from a new place", alertIntro: (s) => `someone has just signed in to your account on ${s} from an address you have not used before:`, when: "When", where: "Approximate place", mapNote: "The place is worked out from the IP address, so it is only approximate (often just the internet provider’s city).", mapLink: "Open the map", ip: "IP address", device: "Device", ifYou: "If this was you, there is nothing to do.", alertBtn: "This wasn’t me – secure my account", alertNote: "A page opens where you can request a link to set a new password. If you are signed in at the moment, My account opens instead: change the password there and sign out the unknown device. A new password set from the link signs your account out on every device." },
  de: { perm: { "news.main": "das Verfassen von Nachrichten auf der Website des Großpriorats", "news.cmm": "das Verfassen von Nachrichten auf der Website der Tschechischen Malteserjugend", "news.all": "das Bearbeiten der Nachrichten anderer Autoren", "members.basic": "die Einsicht in die Karte und die Mitgliederliste mit den grundlegenden Kontaktdaten", "members.full": "die Einsicht in die Mitgliederdatenbank", "members.edit": "die Verwaltung der Mitgliederdatenbank", "members.import": "den Import und Export der Mitgliederdatenbank", mail: "den E-Mail-Versand", files: "das Teilen von Dateien", pmm: "das PMM-Auszeichnungsarchiv", activity: "das Aktivitätsprotokoll der Benutzer", "access.main": "die Benutzerverwaltung", "access.cmm": "die Benutzerverwaltung der Website der Tschechischen Malteserjugend",
    "members.export": "das Herunterladen und Drucken von Mitgliederlisten", "mail.see": "die Einsicht in gesendete E-Mails, Antworten und Treffen", "files.see": "die Einsicht in die geteilten Dateien", "questionnaires.see": "die Einsicht in die Fragebögen und die Antworten der Mitglieder", "gdpr.see": "die Einsicht in die DSGVO-Formulare der Website", "candidates.see": "die Einsicht in die Bewerbungen der Kandidaten", "office": "die Kontaktdaten der Kanzlei, die E-Mail-Texte und den Systemstatus" }, and: " und ", hello: (n) => `Guten Tag, ${n},`,
    of: "des Großpriorats von Böhmen", ofCmm: "der Tschechischen Malteserjugend", inviteSubject: (o) => `Einladung: Zugang zur Website ${o}`, added: (w, s, o) => `Sie haben Zugang zur Website ${o} (${s}) erhalten: ${w}.`,
    create: (e) => `Bitte legen Sie Ihr Passwort fest; danach melden Sie sich mit dieser E-Mail-Adresse (${e}) und Ihrem Passwort an.`, createBtn: "Passwort festlegen und anmelden",
    valid: "Der Link ist 3 Tage gültig. Falls die Schaltfläche nicht funktioniert, kopieren Sie diese Adresse in Ihren Browser:", validReset: "Der Link ist 1 Stunde gültig. Falls die Schaltfläche nicht funktioniert, kopieren Sie diese Adresse in Ihren Browser:", resetSubject: (s) => `Passwort festlegen – ${s}`,
    reset: (s) => `ein neues Passwort für ${s} legen Sie hier fest:`, resetBtn: "Passwort festlegen", ignore: "Falls Sie dies nicht angefordert haben, ignorieren Sie bitte diese E-Mail.",
    codeSubject: "Anmeldecode", code: (s) => `Ihr Anmeldecode für ${s}:`, codeNote: "Gültig 10 Minuten. Wenn Sie sich gerade nicht anmelden, geben Sie den Code nicht weiter und informieren Sie den Administrator.",
    alertSubject: "Anmeldung von einem neuen Ort", alertIntro: (s) => `soeben hat sich jemand von einer bisher nicht verwendeten Adresse bei Ihrem Konto auf ${s} angemeldet:`, when: "Wann", where: "Ungefährer Ort", mapNote: "Der Ort wird aus der IP-Adresse ermittelt und ist daher nur ungefähr (oft nur die Stadt des Internetanbieters).", mapLink: "Karte öffnen", ip: "IP-Adresse", device: "Gerät", ifYou: "Wenn Sie das waren, ist nichts zu tun.", alertBtn: "Das war ich nicht – Konto sichern", alertNote: "Es öffnet sich eine Seite, auf der Sie einen Link für ein neues Passwort anfordern können. Sind Sie gerade angemeldet, öffnet sich Ihr Konto: Dort ändern Sie das Passwort und melden das fremde Gerät ab. Ein über den Link gesetztes Passwort meldet Ihr Konto auf allen Geräten ab." },
  fr: { perm: { "news.main": "la rédaction des actualités sur le site du Grand Prieuré", "news.cmm": "la rédaction des actualités sur le site de la Jeunesse maltaise tchèque", "news.all": "la modification des actualités d’autres auteurs", "members.basic": "la consultation de la carte et de la liste des membres avec leurs coordonnées de base", "members.full": "la consultation de la base des membres", "members.edit": "la gestion de la base des membres", "members.import": "l’import et l’export de la base des membres", mail: "l’envoi d’e-mails", files: "le partage de fichiers", pmm: "les archives des distinctions PMM", activity: "le journal d’activité des utilisateurs", "access.main": "la gestion des utilisateurs", "access.cmm": "la gestion des utilisateurs du site de la Jeunesse maltaise tchèque",
    "members.export": "le téléchargement et l’impression des listes de membres", "mail.see": "la consultation des e-mails envoyés, des réponses et des réunions", "files.see": "la consultation des fichiers partagés", "questionnaires.see": "la consultation des questionnaires et des réponses des membres", "gdpr.see": "la consultation des formulaires RGPD du site", "candidates.see": "la consultation des dossiers des candidats", "office": "les coordonnées de la chancellerie, le texte des e-mails et l’état du système" }, and: " et ", hello: (n) => `Bonjour ${n},`,
    of: "du Grand Prieuré de Bohême", ofCmm: "de la Jeunesse maltaise tchèque", inviteSubject: (o) => `Invitation : accès au site ${o}`, added: (w, s, o) => `un accès au site ${o} (${s}) vous a été accordé pour ${w}.`,
    create: (e) => `Veuillez créer votre mot de passe ; vous vous connecterez ensuite avec cette adresse (${e}) et votre mot de passe.`, createBtn: "Créer le mot de passe et se connecter",
    valid: "Le lien est valable 3 jours. Si le bouton ne fonctionne pas, copiez cette adresse dans votre navigateur :", validReset: "Le lien est valable 1 heure. Si le bouton ne fonctionne pas, copiez cette adresse dans votre navigateur :", resetSubject: (s) => `Définir le mot de passe – ${s}`,
    reset: (s) => `vous pouvez définir un nouveau mot de passe pour ${s} ici :`, resetBtn: "Définir le mot de passe", ignore: "Si vous n’êtes pas à l’origine de cette demande, ignorez cet e-mail.",
    codeSubject: "Code de connexion", code: (s) => `Votre code de connexion pour ${s} :`, codeNote: "Valable 10 minutes. Si vous n’êtes pas en train de vous connecter, ne communiquez ce code à personne et prévenez l’administrateur.",
    alertSubject: "Connexion depuis un nouveau lieu", alertIntro: (s) => `quelqu’un vient de se connecter à votre compte sur ${s} depuis une adresse que vous n’aviez pas encore utilisée :`, when: "Quand", where: "Lieu approximatif", mapNote: "Le lieu est déduit de l’adresse IP, il n’est donc qu’approximatif (souvent la ville du fournisseur d’accès).", mapLink: "Ouvrir la carte", ip: "Adresse IP", device: "Appareil", ifYou: "Si c’était vous, il n’y a rien à faire.", alertBtn: "Ce n’était pas moi – sécuriser mon compte", alertNote: "Une page s’ouvre où vous pouvez demander un lien pour définir un nouveau mot de passe. Si vous êtes connecté(e) en ce moment, votre compte s’ouvre : changez-y le mot de passe et déconnectez l’appareil inconnu. Un mot de passe défini par le lien déconnecte votre compte sur tous les appareils." },
  it: { perm: { "news.main": "la redazione delle notizie sul sito del Gran Priorato", "news.cmm": "la redazione delle notizie sul sito della Gioventù maltese ceca", "news.all": "la modifica delle notizie di altri autori", "members.basic": "la consultazione della mappa e dell’elenco dei membri con i recapiti di base", "members.full": "la consultazione dell’archivio dei membri", "members.edit": "la gestione dell’archivio dei membri", "members.import": "l’importazione e l’esportazione dell’archivio dei membri", mail: "l’invio di e-mail", files: "la condivisione di file", pmm: "l’archivio delle onorificenze PMM", activity: "il registro delle attività degli utenti", "access.main": "la gestione degli utenti", "access.cmm": "la gestione degli utenti del sito della Gioventù maltese ceca",
    "members.export": "lo scaricamento e la stampa degli elenchi dei membri", "mail.see": "la consultazione delle e-mail inviate, delle risposte e delle riunioni", "files.see": "la consultazione dei file condivisi", "questionnaires.see": "la consultazione dei questionari e delle risposte dei membri", "gdpr.see": "la consultazione dei moduli GDPR del sito", "candidates.see": "la consultazione delle domande dei candidati", "office": "i contatti della cancelleria, i testi delle e-mail e lo stato del sistema" }, and: " e ", hello: (n) => `Gentile ${n},`,
    of: "del Gran Priorato di Boemia", ofCmm: "della Gioventù maltese ceca", inviteSubject: (o) => `Invito: accesso al sito ${o}`, added: (w, s, o) => `Le è stato concesso l’accesso al sito ${o} (${s}) per ${w}.`,
    create: (e) => `Crei la Sua password; poi accederà con questo indirizzo e-mail (${e}) e la Sua password.`, createBtn: "Crea la password e accedi",
    valid: "Il link è valido 3 giorni. Se il pulsante non funziona, copi questo indirizzo nel browser:", validReset: "Il link è valido 1 ora. Se il pulsante non funziona, copi questo indirizzo nel browser:", resetSubject: (s) => `Impostazione della password – ${s}`,
    reset: (s) => `può impostare una nuova password per ${s} qui:`, resetBtn: "Imposta la password", ignore: "Se non ha richiesto questa operazione, ignori questa e-mail.",
    codeSubject: "Codice di accesso", code: (s) => `Il Suo codice di accesso per ${s}:`, codeNote: "Valido 10 minuti. Se non sta accedendo in questo momento, non comunichi il codice a nessuno e avvisi l’amministratore.",
    alertSubject: "Accesso da un nuovo luogo", alertIntro: (s) => `qualcuno ha appena effettuato l’accesso al Suo account su ${s} da un indirizzo che finora non aveva usato:`, when: "Quando", where: "Luogo approssimativo", mapNote: "Il luogo è ricavato dall’indirizzo IP, quindi è solo approssimativo (spesso la città del fornitore di connessione).", mapLink: "Apri la mappa", ip: "Indirizzo IP", device: "Dispositivo", ifYou: "Se è stato Lei, non deve fare nulla.", alertBtn: "Non sono stato io – proteggi il mio account", alertNote: "Si apre una pagina in cui può richiedere un link per impostare una nuova password. Se in questo momento ha già effettuato l’accesso, si apre il Suo account: lì cambia la password e disconnette il dispositivo sconosciuto. Una password impostata dal link disconnette l’account su tutti i dispositivi." },
};

// only the origin counts: a path left in BETTER_AUTH_URL (e.g. …/pridat-aktualitu/) would move every endpoint and answer 404
const ORIGIN = (() => { try { return new URL(process.env.BETTER_AUTH_URL).origin; } catch { return undefined; } })();

// a new password needs 10+ characters, lower and upper case, a digit and a symbol (the forms check the same live)
const STRONG = (p) => p.length >= 10 && /[a-z]/.test(p) && /[A-Z]/.test(p) && /[0-9]/.test(p) && /[^A-Za-z0-9\s]/.test(p);
const NEW_PW = { "/reset-password": "newPassword", "/change-password": "newPassword", "/admin/create-user": "password", "/admin/set-user-password": "newPassword" };
const strength = createAuthMiddleware(async (ctx) => {
  const p = ctx.body?.[NEW_PW[ctx.path]];
  if (typeof p === "string" && p && !STRONG(p)) throw new APIError("BAD_REQUEST", { code: "PASSWORD_TOO_WEAK", message: "PASSWORD_TOO_WEAK" });
});

export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 10000 });
pool.on("error", () => {});  // a connection Neon closed while idle must not crash the function
const { plugin, put } = authHooks(pool);  // sign-in events into audit_log

// a sign-in from a new IP address: tell the person, with a "that wasn't me" button (api/_sessions.mjs)
const LOC = { cs: "cs-CZ", en: "en-GB", de: "de-DE", fr: "fr-FR", it: "it-IT" };
async function alert(user, a) {
  const t = T[user.lang] || T.cs, row = (k, v) => v ? `<tr><td style="padding:2px 16px 2px 0;color:#5f5f5f">${k}</td><td>${esc(v)}</td></tr>` : "";
  const when = a.when.toLocaleString(LOC[user.lang] || "cs-CZ", { timeZone: "Europe/Prague", dateStyle: "long", timeStyle: "short" });
  await put(`${user.name} <${user.email}>`, "new ip alert", `${a.ip} ${a.place}`);
  return mail(user.email, `${t.alertSubject} – ${SITE}`, `<p>${t.hello(esc(user.name))}</p><p>${t.alertIntro(esc(SITE))}</p>
    <table style="border-collapse:collapse;margin:0 0 16px">${row(t.when, when)}${row(t.where, a.place)}${row(t.ip, a.ip)}${row(t.device, a.device)}</table>
    ${a.geo ? `<p style="margin:0 0 4px"><a href="${a.geo.osm}"><img src="${a.geo.img}" width="560" height="260" alt="${esc(a.place || t.where)}" style="display:block;width:100%;max-width:560px;height:auto;border:1px solid #c7c7c7"></a></p>
    <p style="color:#5f5f5f;font-size:15px;margin:0 0 16px">${t.mapNote} <a href="${a.geo.osm}" style="color:#e31818">${t.mapLink}</a> · © OpenStreetMap, © CARTO</p>` : ""}
    <p>${t.ifYou}</p>${button(a.link, t.alertBtn)}<p style="color:#5f5f5f;font-size:15px">${t.alertNote}</p>`, user.lang);
}

// Setting a password from an e-mailed link.
// - The first password (an invitation) already proves the mailbox: that browser is trusted like after a code, so the sign-in right after it
//   asks for no second e-mail. Same record and cookie as Better Auth's "trust device".
// - A forgotten password proves only the mailbox, so the code is asked at the next sign-in, on every device: the trusted ones are forgotten,
//   and so are the person's other password links.
// - Whoever else was signed in in this browser is signed out here, already when the link is opened: with their session the apps would open
//   their account instead of the password form, and a code would be sent to them (Better Auth prefers a session to a half-finished sign-in).
const hasPassword = async (id) => !!(await pool.query(`select 1 from "account" where "userId" = $1 and "providerId" = 'credential' and "password" is not null`, [id])).rowCount;
const newPw = new Map();  // reset token → { id, first }, between the before and after hook of one request
const afterReset = {
  id: "after-reset",
  hooks: {
    before: [{ matcher: (c) => c.path === "/reset-password", handler: createAuthMiddleware(async (ctx) => {
      try { const v = await ctx.context.internalAdapter.findVerificationValue(`reset-password:${ctx.body?.token}`); if (newPw.size > 500) newPw.clear();  /* left by requests that never reached "after" */ if (v) newPw.set(ctx.body.token, { id: v.value, first: !(await hasPassword(v.value)) }); } catch { /* never break auth */ }
    }) }],
    after: [{ matcher: (c) => c.path === "/reset-password/:token", handler: createAuthMiddleware(async (ctx) => {
      if (/[?&]token=/.test(ctx.context.responseHeaders?.get("location") || "")) deleteSessionCookie(ctx);  // only a link that still works
    }) }, { matcher: (c) => c.path === "/reset-password", handler: createAuthMiddleware(async (ctx) => {
      const { id, first } = newPw.get(ctx.body?.token) || {}; newPw.delete(ctx.body?.token);
      if (isAPIError(ctx.context.returned)) return;
      deleteSessionCookie(ctx);
      if (!id) return;
      await pool.query(`delete from "verification" where value = $1 and (identifier like 'trust-device-%' or identifier like 'reset-password:%')`, [id]).catch((e) => console.log("after reset:", e.code || e.name));
      if (first && TWO_FA) try {
        const trust = `trust-device-${randomBytes(24).toString("base64url")}`, maxAge = 30 * DAYS;
        const token = createHmac("sha256", ctx.context.secret).update(`${id}!${trust}`).digest("base64url");  // = Better Auth's HMAC-SHA256, base64url without padding
        await ctx.context.internalAdapter.createVerificationValue({ value: id, identifier: trust, expiresAt: new Date(Date.now() + maxAge * 1000) });
        const c = ctx.context.createAuthCookie("trust_device", { maxAge });
        await ctx.setSignedCookie(c.name, `${token}!${trust}`, ctx.context.secret, c.attributes);
      } catch { /* the code is then asked as before */ }
    }) }],
  },
};

// Nobody acts as somebody else: Better Auth's "impersonate" is closed in api/auth.js, no such session is ever made (databaseHooks below), and one
// that existed all the same opens nothing. (get-session is what api/_admin.js, team.js and news.js ask.)
const noImpersonation = {
  id: "no-impersonation",
  hooks: {
    before: [{ matcher: (c) => /^\/(my-|revoke-|change-password|admin\/)/.test(c.path || "") && !!(c.headers || c.request?.headers), handler: createAuthMiddleware(async (ctx) => {
      if ((await getSessionFromCtx(ctx).catch(() => null))?.session.impersonatedBy) throw new APIError("UNAUTHORIZED");
    }) }],
    after: [{ matcher: (c) => c.path === "/get-session", handler: createAuthMiddleware(async (ctx) => {
      if (ctx.context.returned?.session?.impersonatedBy) return ctx.json(null);
    }) }],
  },
};

export const auth = betterAuth({
  baseURL: ORIGIN, basePath: "/api/auth",
  database: pool,
  advanced: { database: { validateSchema: false } },  // else every new server instance asks the database about its tables, even for a made-up cookie
  emailAndPassword: {
    enabled: true, disableSignUp: true, minPasswordLength: 10, revokeSessionsOnPasswordReset: true,
    resetPasswordTokenExpiresIn: 3600,  // a forgotten password; an invitation is made longer below
    sendResetPassword: async ({ user, url, token }) => {
      if (!MAIL && process.env.VERCEL_ENV !== "production") console.log(`password link for ${user.email}: ${url}`);  // local runs only, never in production logs
      // no password yet: the person was just added, so this is the invitation; otherwise a forgotten password
      const invited = !(await hasPassword(user.id));
      if (invited) await pool.query(`update "verification" set "expiresAt" = now() + interval '3 days' where identifier = $1`, [`reset-password:${token}`]);
      const t = T[user.lang] || T.cs, sites = await SITES.sitesOf(pool, user.id), perms = await P.permsOf(pool, user);  // api/_sites.js, api/_perms.js
      // what the boxes give access to (without those another one brings, api/_perms.js BRINGS), e.g. "psaní aktualit a správu uživatelů"
      const list = P.known(perms).filter((p) => !perms.some((x) => (P.BRINGS[x] || []).includes(p))).map((p) => t.perm[p]);
      const what = list.length > 1 ? list.slice(0, -1).join(", ") + t.and + list[list.length - 1] : list[0] || "";
      const note = `<p style="color:#5f5f5f;font-size:15px">${invited ? t.valid : t.validReset}<br>${esc(url)}</p>`;
      // Česká maltézská mládež: its own name, address and letterhead (also when the main site sends the invitation)
      const mladez = P.scopeOf(perms, sites) === "cmm", cmm = HERE_CMM || mladez, brand = !HERE_CMM && mladez ? "cmm" : undefined;
      const host = cmm && !HERE_CMM ? SITES.SITES.cmm.letterhead.host : SITE, of = cmm ? t.ofCmm : t.of;
      if (invited) await mail(user.email, t.inviteSubject(of),
        `<p>${t.hello(esc(user.name))}</p><p>${t.added(what, esc(host), of)}</p><p>${t.create(esc(user.email))}</p>${button(url, t.createBtn)}${note}`, user.lang, brand);
      else await mail(user.email, t.resetSubject(host),
        `<p>${t.hello(esc(user.name))}</p><p>${t.reset(esc(host))}</p>${button(url, t.resetBtn)}${note}<p style="color:#5f5f5f;font-size:15px">${t.ignore}</p>`, user.lang, brand);
    },
  },
  // language of the invitation and of later e-mails, chosen by whoever adds the person
  user: { additionalFields: { lang: { type: "string", required: false, defaultValue: "cs" } } },
  session: { expiresIn: 30 * DAYS, updateAge: DAYS },  // stays signed in; renewed while used
  // counted in Postgres, not in memory: each Vercel instance has its own memory, so a memory limit hardly slows guessing
  rateLimit: { enabled: true, window: 60, max: 10, storage: "database" },
  // names are set by an admin; letting people rename themselves would let them pose as a co-worker
  disabledPaths: ["/update-user"],
  hooks: { before: strength },
  // the site answers on orderofmalta.cz until maltezskyrad.cz takes over, with and without www: accept all four
  trustedOrigins: ["orderofmalta.cz", "maltezskyrad.cz"].flatMap((d) => [`https://${d}`, `https://www.${d}`, `https://cmm.${d}`]).concat("https://cvp.maltezskyrad.cz"),  // cmm.: Česká maltézská mládež (same accounts, api/_sites.js)
  // everyone added gets e-mail codes on new devices (existing people: see scripts/auth-schema.sql)
  databaseHooks: {
    ...(TWO_FA ? { user: { create: { before: async (user) => ({ data: { ...user, twoFactorEnabled: true } }) } } } : {}),
    session: { create: { before: async (s) => (s.impersonatedBy ? false : undefined) } },
  },
  plugins: [
    admin({ ac, roles, defaultRole: "editor", adminRoles: ["owner"] }),
    ...(TWO_FA ? [twoFactor({
      trustDeviceMaxAge: 30 * DAYS,
      otpOptions: {
        period: 10,  // minutes
        sendOTP: async ({ user, otp }) => { await put(`${user.name} <${user.email}>`, "2fa sent"); const t = T[user.lang] || T.cs; return mail(user.email, `${t.codeSubject}: ${otp}`,
          `<p>${t.code(esc(SITE))}</p><p style="font-size:30px;font-weight:bold;letter-spacing:.14em;color:#e31a18">${otp}</p><p>${t.codeNote}</p>`, user.lang); },
      },
    })] : []),
    afterReset, noImpersonation,
    sessionsPlugin({ pool, alert }),
    plugin,  // last: sees the result of the other plugins
  ],
});
