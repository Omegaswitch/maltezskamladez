#!/usr/bin/env python3
"""Static site generator for the website of Česká maltézská mládež (Czech Maltese Youth). Python 3.10+, standard library only.

    python3 build.py                 preview build into dist/ (noindex, content-status labels shown)
    python3 build.py --production    production build (indexable, no status labels)
    python3 build.py serve [port]    preview build, then serve dist/ with _headers and _redirects applied
"""
import html
import json
import os
import re
import shutil
import struct
import sys
import urllib.request
from urllib.parse import unquote
import xml.etree.ElementTree as ET
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CONTENT, STATIC, DIST = ROOT / "content", ROOT / "static", ROOT / "dist"
PRODUCTION = "--production" in sys.argv
SITE = json.loads((CONTENT / "site.json").read_text(encoding="utf-8"))
I18N = json.loads((CONTENT / "i18n.json").read_text(encoding="utf-8"))
ASSET_VERSION = datetime.now().strftime("%Y%m%d%H%M")
esc = lambda s: html.escape(str(s or ""), quote=True)


# ---------------------------------------------------------------- content


def _fix(v):
    return re.sub("Fra[´‘]", "Fra’", v) if isinstance(v, str) else v  # legacy texts use the acute accent or a left quote


def read_doc(path):
    text = path.read_text(encoding="utf-8")
    _, meta, body = text.split("---\n", 2)
    return {k: _fix(v) for k, v in json.loads(meta).items()}, _fix(body.strip())


def load_pages():
    pages = {}
    for f in sorted((CONTENT / "pages").rglob("index.html")):
        meta, body = read_doc(f)
        pages[meta["url"]] = {**meta, "body": body}
    return pages


def media_refs(text):
    """Media files a text points to (src, href, srcset, front-matter image), as /media/... paths without percent-encoding."""
    return {unquote(m) for m in re.findall(r"/media/[^\s\"',<>)]+", text or "")}


def withhold_photos(body):
    """Body without photographs, for a post flagged "photos": "consent-pending" (docs/asset-manifest.md). The text stays."""
    body = re.sub(r"<figure\b.*?</figure>", lambda m: "" if "<img" in m.group(0) else m.group(0), body, flags=re.S)
    body = re.sub(r"<a\b[^>]*>\s*<img\b[^>]*>\s*</a>", "", body)
    body = re.sub(r"<img\b[^>]*>", "", body)
    return re.sub(r"<p>\s*</p>\s*", "", body)


def load_news():
    news = []
    for f in (CONTENT / "news").rglob("*.html"):
        meta, body = read_doc(f)
        every = media_refs(body) | media_refs(meta.get("image"))
        if meta.get("photos") == "consent-pending":  # no <img> from the body, no main or link-preview image, until consent is confirmed
            meta["image"], body = None, withhold_photos(body)
        news.append({**meta, "body": body, "src": f.relative_to(ROOT).as_posix(), "_media": every, "_shown": media_refs(body) | media_refs(meta.get("image"))})
    return sorted(news, key=lambda n: n["date"], reverse=True)


PAGES, NEWS = load_pages(), load_news()

# ---------------------------------------------------------------- published content (shared by the Order of Malta sites)
# Staff publish through /pridat-aktualitu/ (api/news.js). A post marked draft, or dated in the future, is kept in
# the repository but not built until it is due; a post an admin pinned is shown as a notice on the home page and
# the news listing; events live in content/events.json; a post with two or more photos is also in the gallery.
ALL_NEWS = NEWS  # drafts and scheduled posts must reach no static file: the staff page lists them from the API (api/news.js)
try:
    from zoneinfo import ZoneInfo
    BUILD_TIME = datetime.now(ZoneInfo("Europe/Prague")).strftime("%Y-%m-%dT%H:%M")  # Vercel builds in UTC
except Exception:
    BUILD_TIME = datetime.now().strftime("%Y-%m-%dT%H:%M")
NEWS = [n for n in ALL_NEWS if not n.get("draft") and str(n.get("date", ""))[:10] <= BUILD_TIME[:10]]  # a scheduled post goes out on its day
PINNED = [n for n in NEWS if n.get("pinned")]


def withheld_media():
    """Media files that must not be deployed: those a post no longer shows (photographs of a post flagged "photos":
    "consent-pending") and everything a draft, scheduled or withdrawn post points to, unless a published page or post
    still shows the file. They stay in the repository (static/media/), not in dist/."""
    published = {id(n) for n in NEWS}
    hidden = set()
    for n in ALL_NEWS:
        hidden |= n["_media"] if id(n) not in published else n["_media"] - n["_shown"]
    shown = set().union(*(n["_shown"] for n in NEWS))
    for f in list((CONTENT / "pages").rglob("*.html")) + list((CONTENT / "translations").glob("*.json")) + [CONTENT / "site.json", CONTENT / "i18n.json", CONTENT / "events.json"]:
        if f.exists():
            shown |= media_refs(f.read_text(encoding="utf-8"))
    return {m for m in hidden - shown if (STATIC / m.lstrip("/")).is_file()}
EVENTS_FILE = CONTENT / "events.json"
EVENTS = sorted(json.loads(EVENTS_FILE.read_text(encoding="utf-8")), key=lambda e: e["start"]) if EVENTS_FILE.exists() else []
if "MONTHS_SHORT" not in globals():
    MONTHS_SHORT = ["led", "úno", "bře", "dub", "kvě", "čvn", "čvc", "srp", "zář", "říj", "lis", "pro"]


def pinned_html():
    """The notices an admin pinned, for the home page and the news listing."""
    return "".join(
        f'<aside class="pinned" aria-label="Důležité oznámení"><div class="wrap"><p><b>{esc(n["title"])}</b>'
        f'{" " + esc(n["excerpt"]) if n.get("excerpt") else ""} <a href="{n["url"]}">Více</a></p></div></aside>' for n in PINNED)


def photos_of(n):
    found = ([n["image"]] if n.get("image") else []) + re.findall(r'<img[^>]+src="(/media/[^"]+)"', n.get("body", ""))
    return list(dict.fromkeys(found))


def gallery_posts():
    return [n for n in NEWS if len(photos_of(n)) >= 2]


def gallery_html(items):
    if not items:
        return '<p class="empty">Zatím tu nejsou žádné fotografie. Fotogalerii tvoří aktuality se dvěma a více fotografiemi.</p>'
    cards = "".join(
        f'<li><a href="{n["url"]}">{img(photos_of(n)[0], "", sizes="(max-width: 640px) 100vw, 33vw")}<b>{esc(n["title"])}</b>'
        f'<span>{short_date(n["date"])} · {len(photos_of(n))} fotografií</span></a></li>' for n in items)
    return f'<ol class="photo-posts">{cards}</ol>'


def event_slug(e):
    return e["url"].strip("/").split("/")[-1] if e.get("url") else re.sub(r"[^a-z0-9]+", "-", e["title"].lower()).strip("-")


def event_when(e):
    a, b = datetime.fromisoformat(e["start"]), datetime.fromisoformat(e["end"])
    if a.date() == b.date():
        return short_date(e["start"]) + ("" if e.get("allDay") else f", {a.hour}:{a.minute:02d}")
    if a.year == b.year:
        return f"{a.day}. {a.month}. – {b.day}. {b.month}. {b.year}"
    return f"{short_date(e['start'])} – {short_date(e['end'])}"


def events_list(items, time=None, compact=False):
    rows = []
    for e in items:
        d = datetime.fromisoformat(e["start"])
        desc = "" if compact else plain(e.get("description", ""), 400)
        when = event_when(e) + (f", {time}" if time else "") + (f" · {e['place']}" if e.get("place") else "")
        rows.append(f'<li id="{event_slug(e)}"><time datetime="{e["start"][:10]}"><b>{d.day}</b>{MONTHS_SHORT[d.month - 1]} {d.year}</time>'
                    f'<div><b>{esc(e["title"])}</b><span>{esc(when)}{" · " + esc(desc) if desc else ""}</span></div></li>')
    return f'<ol class="events">{"".join(rows)}</ol>'


def upcoming(limit=4, today=None):
    today = today or datetime.now().strftime("%Y-%m-%d")
    return [e for e in EVENTS if e["end"][:10] >= today][:limit]
LANGS = SITE["languages"]
HAS_CAL = bool(SITE.get("addcal", {}).get("calendarUid"))  # no AddCal calendar id: no widget, no calendar page, no menu entry
# translations: content/translations/<lang>.json maps a Czech URL to {url, title, description, body}
def _tr(l):
    f = CONTENT / "translations" / f"{l}.json"
    return json.loads(f.read_text(encoding="utf-8")) if f.exists() else {}


TR = {l: _tr(l) for l in LANGS[1:]}
for _l, _entries in TR.items():
    for _src, _e in _entries.items():
        _e["source"] = _src
        _e["body"] = _fix(_e.get("body", ""))
# url -> {lang: url} for the language switch and hreflang
ALT = {}
for _l, _entries in TR.items():
    for _src, _e in _entries.items():
        ALT.setdefault(_src, {"cs": _src})[_l] = _e["url"]
for _src in list(ALT):
    for _u in ALT[_src].values():
        ALT[_u] = ALT[_src]


# the news is written in Czech; every language has its own listing page (translated frame, Czech items), so the
# menu never drops a reader into the Czech site, and the language switch on a Czech article leads back to it
NEWS_URLS = {"cs": "/aktuality/", "en": "/en/news/", "fr": "/fr/actualites/", "it": "/it/notizie/", "de": "/de/nachrichten/"}
for _u in NEWS_URLS.values():
    ALT[_u] = NEWS_URLS


CAL_URLS = {"cs": "/kalendar/", "en": "/en/calendar/", "fr": "/fr/calendrier/", "it": "/it/calendario/", "de": "/de/kalender/"}
if HAS_CAL:
    for _u in CAL_URLS.values():
        ALT[_u] = CAL_URLS


def is_news(url):
    return url.startswith("/aktuality/") or bool(re.match(r"^/\d{4}/", url))




def page_title(url):
    p = PAGES.get(url)
    return p["title"] if p else url




def localized_nav(lang):
    """The Czech menu tree with each node replaced by its translation; untranslated pages drop out."""
    if lang == "cs":
        return SITE["nav"]
    tr = TR[lang]
    def walk(nodes):
        out = []
        for n in nodes:
            e = tr.get(n["url"])
            if n["url"] == "/aktuality/":
                out.append({"url": NEWS_URLS[lang], "title": I18N[lang]["newsCzech"]})
            elif n["url"] == "/kalendar/":
                out.append({"url": CAL_URLS[lang], "title": I18N[lang]["calendarTitle"]})
            elif e:
                out.append({"url": e["url"], "title": e.get("navTitle") or e["title"], "children": walk(n.get("children", []))})
        return out
    return walk(SITE["nav"])


# navigation index per language: url -> {node, parent, top}
def _index(index, nodes, parent=None, top=None):
    for n in nodes:
        n.setdefault("title", page_title(n["url"]))
        index[n["url"]] = {"node": n, "parent": parent, "top": top or n["url"]}
        _index(index, n.get("children", []), n["url"], top or n["url"])


def _existing(nodes):
    """Menu entries whose page exists (the news listing and the calendar are generated, not files)."""
    return [{**n, "children": _existing(n.get("children", []))} for n in nodes if n["url"] in PAGES or n["url"] in ("/aktuality/", "/kalendar/")]


SITE["nav"] = _existing(SITE["nav"])
if HAS_CAL and not any(n["url"] == "/kalendar/" for n in SITE["nav"]):
    SITE["nav"].insert(max(len(SITE["nav"]) - 2, 0), {"title": "Kalendář", "url": "/kalendar/"})
NAVS = {l: localized_nav(l) for l in LANGS}
NAV_INDEX = {l: {} for l in LANGS}
for _l in LANGS:
    _index(NAV_INDEX[_l], NAVS[_l])
_index(NAV_INDEX["cs"], SITE.get("hiddenNav", []))  # sections with a side menu but no place in the main menu (GDPR)


def breadcrumbs(url, lang="cs"):
    trail, idx = [], NAV_INDEX[lang]
    while url in idx:
        trail.insert(0, (idx[url]["node"]["title"], url))
        url = idx[url]["parent"]
    return trail


# ---------------------------------------------------------------- helpers


def image_size(rel_url):
    """Width/height of a local JPEG, PNG or WebP (for layout-stable <img>)."""
    f = STATIC / rel_url.lstrip("/").replace("%20", " ")
    if not f.exists():
        from urllib.parse import unquote
        f = STATIC / unquote(rel_url.lstrip("/"))
    try:
        b = f.read_bytes()[:65536]
    except OSError:
        return None
    if b[:8] == b"\x89PNG\r\n\x1a\n":
        return struct.unpack(">II", b[16:24])
    if b[:4] == b"RIFF" and b[8:12] == b"WEBP":
        c = b[12:16]
        if c == b"VP8 ":
            w, h = struct.unpack("<HH", b[26:30])
            return w & 0x3FFF, h & 0x3FFF
        if c == b"VP8L":
            v = int.from_bytes(b[21:25], "little")
            return (v & 0x3FFF) + 1, ((v >> 14) & 0x3FFF) + 1
        if c == b"VP8X":
            return int.from_bytes(b[24:27], "little") + 1, int.from_bytes(b[27:30], "little") + 1
    if b[:2] == b"\xff\xd8":
        i = 2
        while i < len(b) - 9:
            if b[i] != 0xFF:
                i += 1
                continue
            marker, length = b[i + 1], struct.unpack(">H", b[i + 2:i + 4])[0]
            if marker in (0xC0, 0xC1, 0xC2):
                h, w = struct.unpack(">HH", b[i + 5:i + 9])
                return w, h
            i += 2 + length
    return None


def img(src, alt, cls="", sizes=None, eager=False, srcset=None):
    wh = image_size(src)
    dims = f' width="{wh[0]}" height="{wh[1]}"' if wh else ""
    load = 'fetchpriority="high"' if eager else 'loading="lazy"'
    responsive = f' srcset="{esc(srcset)}" sizes="{esc(sizes)}"' if srcset and sizes else ""
    return f'<img class="ph-img {cls}" src="{esc(src)}"{responsive} alt="{esc(alt)}"{dims} {load} decoding="async">'


def enhance_body(body):
    """Layout-stable lazy images and scrollable tables in imported content."""
    def fix_img(m):
        tag = m.group(0)
        src = re.search(r'src="([^"]+)"', tag)
        if not src:
            return tag
        wh = image_size(html.unescape(src.group(1))) if src.group(1).startswith("/") else None
        extra = f' width="{wh[0]}" height="{wh[1]}"' if wh else ""
        if ' alt="' not in tag:
            extra += ' alt=""'
        return tag[:-1] + f'{extra} loading="lazy" decoding="async" class="ph-img">'
    body = re.sub(r"<img [^>]+>", fix_img, body)
    # two or more photos in a row (the editor puts each on its own line) become a grid; each opens its full file
    photo = r'(?:<figure><img [^>]+></figure>|<p><img [^>]+></p>|<img [^>]+>)'
    body = re.sub(rf"(?:{photo}\s*){{2,}}", lambda m: '<div class="photo-run">' + re.sub(
        r'<img src="([^"]+)"[^>]*>', lambda i: f'<a href="{i.group(1)}" aria-label="Zobrazit celou fotografii">{i.group(0)}</a>', m.group(0)) + "</div>", body)
    body = re.sub(r"<table>", '<div class="table-wrap" tabindex="0"><table>', body)
    return body.replace("</table>", "</table></div>")


def plain(html_text, n=180):
    t = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", html_text))).strip()
    return t if len(t) <= n else t[: t.rfind(" ", 0, n)] + "…"


def fmt_date(iso, lang="cs"):
    d = datetime.fromisoformat(iso[:10])
    m = I18N[lang]["months"][d.month - 1]
    if lang == "cs":
        return f"{d.day}. {m} {d.year}"
    if lang == "en":
        return f"{d.day} {m} {d.year}"
    if lang == "de":
        return f"{d.day}. {m} {d.year}"
    return f"{d.day} {m} {d.year}"


def short_date(iso):
    d = datetime.fromisoformat(iso[:10])
    return f"{d.day}. {d.month}. {d.year}"


# ---------------------------------------------------------------- Grand Magistry feed


def gm_feed(lang, limit=3):
    """Latest Grand Magistry headlines at build time. Text only; links must stay on orderofmalta.int."""
    url = SITE["gm"].get(lang, SITE["gm"]["en"]).get("feed")
    if not url or "--offline" in sys.argv:
        return []
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "site build (+" + SITE["baseUrl"] + ")"})
        with urllib.request.urlopen(req, timeout=8) as r:
            data = r.read(2_000_000)
        items = []
        for it in ET.fromstring(data).iter("item"):
            link, title, date = it.findtext("link", ""), it.findtext("title", ""), it.findtext("pubDate", "")
            if link.startswith("https://www.orderofmalta.int/") and title:
                d = datetime.strptime(date[:16], "%a, %d %b %Y").date().isoformat() if date else ""
                items.append({"title": title.strip(), "link": link.strip(), "date": d})
            if len(items) >= limit:
                break
        return items
    except Exception as e:
        print(f"  (Grand Magistry feed unavailable: {e})")
        return []


# ---------------------------------------------------------------- layout

FONTS_PRELOAD = ["asap-latin-400-normal", "eb-garamond-latin-500-normal"]  # first-screen body and heading; latin-ext loads on demand by unicode-range


def home_url(lang):
    return "/" if lang == "cs" else f"/{lang}/"


def lang_switch(lang, url):
    out = []
    for l in LANGS:
        href = ALT.get(url, {}).get(l) or (url if l == lang else NEWS_URLS[l] if is_news(url) else home_url(l))
        cur = ' aria-current="true"' if l == lang else ""
        out.append(f'<a href="{href}" lang="{l}" hreflang="{l}"{cur} title="{esc(I18N[l]["langName"])}">{l.upper()}</a>')
    return "".join(out)


def nav_html(lang, current_url):
    top = NAV_INDEX[lang].get(current_url, {}).get("top")
    if is_news(current_url) or current_url == NEWS_URLS[lang]:
        top = NEWS_URLS[lang]
    home = home_url(lang)
    lis = [f'<li><a href="{home}"{" aria-current=\"page\"" if current_url == home else ""}>{esc(I18N[lang]["home"])}</a></li>']
    for n in NAVS[lang]:
        cur = ' aria-current="page"' if n["url"] == current_url else (' class="is-active"' if n["url"] == top else "")
        kids = n.get("children", [])
        sub = ""
        if kids:
            sub_items = "".join(f'<li><a href="{c["url"]}">{esc(c["title"])}</a></li>' for c in kids)
            sub = (f'<button class="sub-toggle" type="button" aria-expanded="false" aria-label="{esc(n["title"])}: {esc(I18N[lang]["morePages"])}">'
                   f'<span aria-hidden="true"></span></button><ul class="sub">{sub_items}</ul>')
        lis.append(f'<li class="{"has-sub" if kids else ""}"><a href="{n["url"]}"{cur}>{esc(n["title"])}</a>{sub}</li>')
    return f'<ul class="nav-list">{"".join(lis)}</ul>'


def lockup(lang):
    """The personalised banner lockup (shield, Order name, country) in the page language.
    The shield is sized by CSS (--shield); --h and --t carry each SVG's height and its accents above the shield top."""
    vb = [float(v) for v in re.search(r'viewBox="([^"]+)"', (STATIC / "img" / "lockup" / f"{lang}.svg").read_text()).group(1).split()]
    return (f'<img class="lockup" src="/img/lockup/{lang}.svg" alt="{esc(SITE["names"][lang]["lockup"])}" width="{vb[2]:.0f}" height="{vb[3]:.0f}"'
            f' style="--h:{vb[3] / 126:.4f};--t:{vb[1] / 126:.4f}">')


def layout(*, lang, url, title, body, description="", image=None, status=None, alternates=None, main_class=""):
    t, names = I18N[lang], SITE["names"][lang]
    full_title = f"{title} | {names['site']}" if title != names["site"] else title
    canonical = SITE["baseUrl"] + url
    # one 1200×630 card per language (tools/make_og.py), served from the domain Vercel serves now (its .vercel.app
    # address until the domain moves, then that domain), so shared links show it before launch.
    og_image = (f"https://{os.environ['VERCEL_PROJECT_PRODUCTION_URL']}" if os.environ.get("VERCEL_PROJECT_PRODUCTION_URL") else SITE["baseUrl"]) + f"/img/og-{lang}.jpg"
    robots = "" if PRODUCTION else '<meta name="robots" content="noindex, nofollow">'
    alternates = alternates or ({**ALT[url], "x-default": ALT[url]["cs"]} if url in ALT else None)
    alt_links = "".join(f'<link rel="alternate" hreflang="{l}" href="{SITE["baseUrl"]}{u}">' for l, u in (alternates or {}).items())
    preload = "".join(f'<link rel="preload" href="/fonts/{f}.woff2" as="font" type="font/woff2" crossorigin>' for f in FONTS_PRELOAD) + '<link rel="preload" href="/img/banner/banner-photo.webp" as="image" fetchpriority="high">' 
    ld = ""
    if url == home_url(lang):  # who we are, for search engines (data only, not executed)
        c = SITE["contact"]
        ld = '<script type="application/ld+json">' + json.dumps({
            "@context": "https://schema.org", "@type": "Organization",
            "name": names["entity"], "legalName": c["legalName"], "url": canonical, "email": c["email"], "telephone": c["phones"][0],
            "identifier": {"@type": "PropertyValue", "propertyID": "IČO", "value": c["ico"]},
            "address": {"@type": "PostalAddress", "streetAddress": c["street"], "postalCode": c["postalCode"], "addressLocality": c["locality"], "addressCountry": "CZ"},
            "sameAs": [s["url"] for s in SITE["social"]],
            "parentOrganization": {"@type": "Organization", "name": names["order"], "url": SITE["gm"][lang]["home"]},
        }, ensure_ascii=False).replace("</", "<\\/") + "</script>"
    status_bar = ""
    if status and not PRODUCTION:
        status_bar = f'<p class="content-status content-status--{esc(status)}"><span>{esc(t["status"].get(status, status))}</span></p>'
    social = "".join(f'<a href="{esc(s["url"])}" rel="noopener">{esc(s["label"])}</a>' for s in SITE["social"])
    footer_nav = "".join(f'<li><a href="{n["url"]}">{esc(n["title"])}</a></li>' for n in NAVS[lang])
    c = SITE["contact"]
    address = c["address"] if lang == "cs" else c["addressIntl"]
    return f"""<!doctype html>
<html lang="{lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(full_title)}</title>
<meta name="description" content="{esc(plain(description or body, 160))}">
{robots}
<link rel="canonical" href="{canonical}">
{alt_links}
<meta property="og:type" content="website">
<meta property="og:site_name" content="{esc(names['site'])}">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(description or plain(body, 160))}">
<meta property="og:url" content="{canonical}">
<meta property="og:image" content="{og_image}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="{esc(names['lockup'])}">
<meta property="og:locale" content="{ {'cs': 'cs_CZ', 'en': 'en_GB', 'fr': 'fr_FR', 'it': 'it_IT', 'de': 'de_DE'}[lang] }">
<meta name="twitter:card" content="summary_large_image">
{ld}
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" type="image/png" sizes="32x32" href="/img/favicon/favicon-32x32.png">
<link rel="icon" type="image/png" sizes="16x16" href="/img/favicon/favicon-16x16.png">
<link rel="apple-touch-icon" href="/img/favicon/apple-touch-icon-180x180.png">
<link rel="alternate" type="application/rss+xml" title="{esc(names['site'])}" href="/feed.xml">
{preload}
<link rel="stylesheet" href="/css/site.css?v={ASSET_VERSION}">
<script src="/js/head.js?v={ASSET_VERSION}"></script>
<script src="/js/site.js?v={ASSET_VERSION}" defer></script>
</head>
<body>
<a class="skip" href="#main">{esc(t['skip'])}</a>
<header class="site-header">
 <div class="topbar"><div class="wrap">
  <a class="topbar-home" href="{home_url(lang)}">{esc(names['orderActivities'])} · {esc(names['entity'])}</a>
  <span class="topbar-social">{social}</span>
  <nav class="lang" aria-label="{esc(t['langLabel'])}">{lang_switch(lang, url)}</nav>
 </div></div>
 <div class="banner"><div class="wrap">
  <a class="banner-home" href="{home_url(lang)}">{lockup(lang)}</a>
  <p class="fullname">{esc(names['order'])}<span>{esc(names['entity'])}</span></p>
 </div></div>
 <nav class="mainnav" aria-label="{esc(t['menu'])}"><div class="wrap">
  <button class="menu-toggle" type="button" aria-expanded="false" aria-controls="menu">{esc(t['menu'])}</button>
  <div id="menu" class="menu">{nav_html(lang, url)}</div>
 </div></nav>
</header>
<main id="main" class="{main_class}" tabindex="-1"{f' data-status="{esc(status)}"' if status else ''}>
{pinned_html() if url in ("/", "/aktuality/") else ""}
{status_bar}
{body}
</main>
<footer class="site-footer">
 <div class="f-nav"><div class="wrap"><ul>{footer_nav}</ul></div></div>
 <div class="f-id"><div class="wrap">
  <p class="f-name">{esc(names['order'])} – {esc(names['entity'])}</p>
  <p>{esc(c['legalName'])}, {esc(t['ico'])} {c['ico']} · {esc(address)} · <a href="mailto:{c['email']}">{c['email']}</a> · {' · '.join(c['phones'])}</p>
 </div></div>
 <div class="f-red"><div class="wrap">
  <p>{esc(names['orderShort'])}: <a href="{SITE['gm'].get(lang, SITE['gm']['en'])['home']}">www.orderofmalta.int</a></p>
  <p>{esc(SITE['parent']['name'][lang])}: <a href="{SITE['parent']['url']}">{SITE['parent']['url'].split('//')[1].strip('/')}</a></p>
  <p><a href="{localized('/ochrana-osobnich-udaju/', lang)}">{esc(t['privacy'])}</a> · <a href="{SITE['gdpr']['consent']}"{' hreflang="cs"' if lang != 'cs' else ''}>{esc(t['gdpr'])}</a> · <a href="{NEWS_EDITOR_URL}" rel="nofollow" lang="cs">Přihlášení redaktorů</a></p>
 </div></div>
</footer>
</body>
</html>
"""


# ---------------------------------------------------------------- shared blocks


def calendar_widget(lang, view="month"):
    a = SITE["addcal"]
    t = I18N[lang]
    if not HAS_CAL:
        return ""
    return f"""<div class="cal-widget" data-state="loading">
 <div class="skeleton cal-skeleton" aria-hidden="true">{''.join('<span></span>' for _ in range(7))}</div>
 <addcal-calendar class="addcal-host" data-calendar-uid="{esc(a['calendarUid'])}" data-lang="{lang}" data-initial-view="{view}" data-first-day="1" data-timezone="Europe/Prague" data-theme="light" data-accent-color="#e31a18" data-time-format="24"></addcal-calendar>
 <p class="cal-loading" role="status">{esc(t['calendarLoading'])}</p>
 <p class="cal-fallback">{esc(t['calendarFallback'])} <a href="{esc(a['publicUrl'])}">{esc(a['publicUrl'].replace('https://', ''))}</a></p>
</div>"""


def contact_card(lang):
    c, t = SITE["contact"], I18N[lang]
    addr = c["address"] if lang == "cs" else c["addressIntl"]
    phones = "<br>".join(f'<a href="tel:{p.replace(" ", "")}">{p}</a>' for p in c["phones"])
    return f"""<dl class="contact-card">
 <div><dt>{esc(t['address'])}</dt><dd>{esc(addr)}<br><a href="{esc(c['mapUrl'])}">{esc(t['map'])}</a></dd></div>
 <div><dt>{esc(t['phone'])}</dt><dd>{phones}</dd></div>
 <div><dt>{esc(t['email'])}</dt><dd><a href="mailto:{c['email']}">{c['email']}</a></dd></div>
 <div><dt>{esc(t['ico'])}</dt><dd>{esc(c['legalName'])}, {esc(c['ico'])}</dd></div>
 <div><dt>{esc(t['bank'])}</dt><dd>{esc(c['bank']['account'])}<br>IBAN {esc(c['bank']['iban'])}<br>BIC {esc(c['bank']['bic'])}</dd></div>
 <div><dt>Facebook</dt><dd><a href="{esc(SITE['social'][0]['url'])}" rel="noopener">{esc(SITE['social'][0]['url'].replace('https://www.', '').strip('/'))}</a></dd></div>
</dl>"""


def home_feature(lang):
    """First screen, right: the latest news as a vertical carousel (site.js). Typographic on purpose, as on the
    Grand Priory's site: the opening carries no photographs. Other languages get a pointer to the Czech news."""
    t = I18N[lang]
    if lang != "cs" or not NEWS:
        return ""
    def summary(n):
        txt = n.get("excerpt") or re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", n["body"])).strip()
        return txt if len(txt) <= 190 else txt[:190].rsplit(" ", 1)[0] + "…"
    def cat(n):
        c = (n.get("categories") or [""])[0]
        return SITE["newsCategories"].get(c, "")
    items = NEWS[:5]
    slides = "".join(
        f'<li class="hf-slide" id="hf-{i}" aria-roledescription="snímek" aria-label="{i + 1} / {len(items)}">'
        f'<p class="hf-meta"><time datetime="{n["date"][:10]}">{short_date(n["date"])}</time>{f"<span>{esc(cat(n))}</span>" if cat(n) else ""}</p>'
        f'<h3><a href="{n["url"]}">{esc(n["title"])}</a></h3><p class="hf-sum">{esc(summary(n))}</p></li>' for i, n in enumerate(items))
    dots = "".join(f'<li><button type="button" aria-controls="hf-{i}" aria-label="{esc(n["title"])}"{" aria-current=\"true\"" if i == 0 else ""}><span></span></button></li>'
                   for i, n in enumerate(items))
    tabs = f'<div class="hf-tabs" role="tablist"><button type="button" role="tab" id="hf-tab-news" aria-controls="hf-news" aria-selected="true">{esc(t["news"])}</button></div>'
    return f"""<section class="home-feature" aria-labelledby="hf-tab-news">{tabs}
  <div class="hf-panel" id="hf-news" role="tabpanel" aria-labelledby="hf-tab-news" aria-roledescription="karusel">
   <div class="hf-viewport"><ol class="hf-track">{slides}</ol></div>
   <div class="hf-nav"><button type="button" class="hf-step" data-step="-1" aria-label="Předchozí"><span aria-hidden="true">↑</span></button><ol class="hf-dots">{dots}</ol><button type="button" class="hf-step" data-step="1" aria-label="Další"><span aria-hidden="true">↓</span></button></div>
   <p class="hf-all"><a class="link-strong" href="/aktuality/">{esc(t["allNews"])}</a></p>
  </div>
 </section>"""


def news_item(n, lang="cs", compact=False):
    excerpt = "" if compact or not n.get("excerpt") else f'<p class="n-excerpt">{esc(n["excerpt"])}</p>'
    return (f'<li class="n-item"><time datetime="{n["date"][:10]}">{short_date(n["date"])}</time>'
            f'<div><a href="{n["url"]}">{esc(n["title"])}</a>{excerpt}</div></li>')


# ---------------------------------------------------------------- pages


def localized(url, lang):
    """Link target for a Czech URL in another language (falls back to the Czech page)."""
    return url if url.startswith("http") else ALT.get(url, {}).get(lang, url)


def render_home(lang="cs"):
    t, names, c = I18N[lang], SITE["names"][lang], SITE["contact"]
    links_html = "".join(f'<a href="{localized(u, lang)}">{esc(label)}</a>' for label, u in zip(t["homeLinks"], ("/kdo-jsme/", "/nase-aktivity/", "/kontakt/")) if u in PAGES)
    feed = gm_feed(lang)
    feed_html = ""
    if feed:
        feed_html = '<ul class="gm-feed">' + "".join(
            f'<li><time datetime="{f["date"]}">{short_date(f["date"]) if f["date"] else ""}</time><a href="{esc(f["link"])}"{" lang=" + chr(34) + "en" + chr(34) if lang == "cs" else ""}>{esc(f["title"])}</a></li>' for f in feed) + "</ul>"
    works_html = "".join(f'<li><a href="{localized(u, lang)}"><b>{esc(a)}</b><span>{esc(b)}</span></a></li>' for a, b, u in t["works"] if u in (PAGES if lang == "cs" else TR[lang]))
    fb = SITE["social"][0]
    works_band = f"""<section class="band" aria-labelledby="works-title"><div class="wrap split">
 <div class="split-head"><h2 id="works-title" class="display-m">{esc(t['service'])}</h2><p>{esc(t['serviceText'])}</p></div>
 <ul class="works">{works_html}</ul>
</div></section>""" if works_html else ""
    if lang == "cs":
        news_band = f"""<section class="band band-grey" aria-labelledby="news-title"><div class="wrap split">
 <div class="split-head"><h2 id="news-title" class="display-m">{esc(t['news'])}</h2><p><a class="link-strong" href="/aktuality/">{esc(t['allNews'])}</a></p></div>
 <ol class="news-list">{"".join(news_item(n, compact=True) for n in NEWS[:5])}</ol>
</div></section>""" if NEWS else ""
    else:
        news_band = f"""<section class="band band-grey" aria-labelledby="news-title"><div class="wrap">
 <div class="split-head"><h2 id="news-title" class="display-m">{esc(t['news'])}</h2><p>{esc(t['newsInCzech'])} <a class="link-strong" href="{NEWS_URLS[lang]}">{esc(t['newsCzech'])}</a></p></div>
</div></section>"""
    cal_band = f"""<section class="band band-grey" id="kalendar" aria-labelledby="cal-title"><div class="wrap">
 <div class="section-head"><h2 id="cal-title" class="display-m">{esc(t['calendarTitle'])}</h2><p>{esc(t['calendarLead'])}</p></div>
 {calendar_widget(lang, 'schedule')}
 <p><a class="link-strong" href="{CAL_URLS[lang]}">{esc(t['fullCalendar'])}</a></p>
</div></section>""" if HAS_CAL else ""
    body = f"""
<section class="home-open" aria-labelledby="home-title"><div class="wrap home-intro">
 <div class="home-title"><h1 id="home-title" class="display">{esc(names['entity'])}</h1></div>
 <div class="home-intro-main">
  <p class="lead">{esc(t['homeLead'])}</p>
  <p>{esc(t['homeText'])}</p>
  <blockquote class="home-motto"><p lang="la">Tuitio fidei et obsequium pauperum</p><footer>{esc(t['mottoGloss'])} – {esc(t['mottoLabel'])}</footer></blockquote>
  <p class="text-links">{links_html}</p>
 </div>
 {home_feature(lang)}
 <dl class="facts home-facts">
  <div><dt>{esc(t['seat'])}</dt><dd>{esc(c['address'] if lang == 'cs' else c['addressIntl'])}</dd></div>
  <div><dt>{esc(t['email'])}</dt><dd><a href="mailto:{esc(c['email'])}">{esc(c['email'])}</a></dd></div>
  <div><dt>{esc(fb['label'])}</dt><dd><a href="{esc(fb['url'])}" rel="noopener">{esc(t['facebookLink'])}</a></dd></div>
 </dl>
</div></section>

{works_band}

{cal_band}

{news_band}

<section class="band" aria-labelledby="order-title"><div class="wrap{' split' if feed_html else ''}">
 <div class="split-head"><h2 id="order-title" class="display-m">{esc(t['oneOrder'])}</h2><p>{esc(t['oneOrderText'])}</p><p><a class="link-strong" href="{SITE['gm'][lang]['home']}">{esc(t['gmLink'])}</a></p></div>
 <div>{('<h3 class="display-s">' + esc(t['gmNews']) + '</h3>' + feed_html) if feed_html else ''}</div>
</div></section>
"""
    alts = {l: home_url(l) for l in LANGS}
    alts["x-default"] = "/"
    return layout(lang=lang, url=home_url(lang), title=names["site"], body=body, alternates=alts, status="new" if lang == "cs" else "translation",
                  description=t.get("homeDescription") or f"{names['entity']} – {names['order']}.")


def page_for(url, lang):
    """The page record behind a URL in a language (a translation entry or a Czech page)."""
    if lang == "cs":
        return PAGES.get(url, {})
    return next((e for e in TR[lang].values() if e["url"] == url), {})


def section_children_html(url, lang="cs"):
    kids = NAV_INDEX[lang].get(url, {}).get("node", {}).get("children", [])
    if not kids:
        return ""
    items = []
    for k in kids:
        p = page_for(k["url"], lang)
        desc = p.get("description") or plain(p.get("body", ""), 150)
        items.append(f'<li><a href="{k["url"]}"><b>{esc(k["title"])}</b>{f"<span>{esc(desc)}</span>" if desc else ""}</a></li>')
    return f'<ul class="index-list">{"".join(items)}</ul>'


def side_nav(url, lang="cs"):
    info = NAV_INDEX[lang].get(url)
    if not info:
        return ""
    top = NAV_INDEX[lang][info["top"]]["node"]
    def walk(nodes, depth=0):
        out = []
        for n in nodes:
            cur = ' aria-current="page"' if n["url"] == url else ""
            sub = ""
            if n.get("children") and (n["url"] == url or url in _descendants(n)):
                sub = walk(n["children"], depth + 1)
            out.append(f'<li><a href="{n["url"]}"{cur}>{esc(n["title"])}</a>{sub}</li>')
        return f'<ul>{"".join(out)}</ul>'
    if not top.get("children") or info["top"] == url:  # a section's own page already lists its children
        return ""
    return (f'<nav class="side-nav" aria-label="{esc(I18N[lang]["inSection"])}"><p class="label">'
            f'<a href="{top["url"]}">{esc(top["title"])}</a></p>{walk(top["children"])}</nav>')


def _descendants(node):
    out = set()
    for c in node.get("children", []):
        out.add(c["url"])
        out |= _descendants(c)
    return out


def crumbs_html(url, extra=None, lang="cs"):
    trail = [(I18N[lang]["home"], home_url(lang))] + breadcrumbs(url, lang) + (extra or [])
    if len(trail) < 2:
        return ""
    items = []
    for i, (t, u) in enumerate(trail):
        last = i == len(trail) - 1
        items.append(f'<li>{"<span aria-current=" + chr(34) + "page" + chr(34) + ">" + esc(t) + "</span>" if last else f"<a href={chr(34)}{u}{chr(34)}>{esc(t)}</a>"}</li>')
    return f'<nav class="crumbs" aria-label="{esc(I18N[lang]["breadcrumb"])}"><ol>{"".join(items)}</ol></nav>'


def render_page(p, lang="cs"):
    url, src, t = p["url"], p.get("source", p["url"]), I18N[lang]
    cs = PAGES.get(src, {})
    is_section = cs.get("section") or bool(NAV_INDEX[lang].get(url, {}).get("node", {}).get("children"))
    lead_img = p.get("image", cs.get("image"))
    figure = ""
    if lead_img:
        figure = f'<figure class="page-figure">{img(lead_img, p.get("imageAlt") or p["title"], eager=True)}</figure>'
    body = enhance_body(p["body"])
    children = section_children_html(url, lang) if is_section else ""
    special = contact_card(lang) if src == "/kontakt/" else ""
    side = side_nav(url, lang)
    html_body = f"""
<div class="wrap">{crumbs_html(url, lang=lang)}</div>
<article class="wrap page{' page--with-side' if side else ''}">
 <header class="page-head">
  <h1 class="display">{esc(p['title'])}</h1>
 </header>
 <div class="page-main">
  {figure}
  <div class="prose">{body}</div>
  {special}
  {children}
 </div>
 {f'<div class="page-side">{side}</div>' if side else ''}
</article>"""
    return layout(lang=lang, url=url, title=p["title"], body=html_body, description=p.get("description", ""),
                  image=lead_img, status=p.get("status", "translation" if lang != "cs" else None))


GENERIC_IMAGES = set()  # featured images that are placeholders, not photographs of the event


def render_article(n, prev_n, next_n):
    cats = SITE["newsCategories"]
    cat_links = " · ".join(f'<a href="/aktuality/{c}/">{esc(cats.get(c, c))}</a>' for c in n.get("categories", []) if c in cats)
    figure = ""
    if n.get("image") and n["image"] not in GENERIC_IMAGES:
        figure = f'<figure class="page-figure">{img(n["image"], n["title"], eager=True)}</figure>'
    pager = ""
    if prev_n or next_n:
        pager = '<nav class="pager" aria-label="Další články">' + \
            (f'<a class="pager-prev" href="{next_n["url"]}"><span>Novější</span>{esc(next_n["title"])}</a>' if next_n else "<span></span>") + \
            (f'<a class="pager-next" href="{prev_n["url"]}"><span>Starší</span>{esc(prev_n["title"])}</a>' if prev_n else "") + "</nav>"
    body = f"""
<div class="wrap">{crumbs_html('/aktuality/', [(n['title'], n['url'])])}</div>
<article class="wrap page page--article">
 <header class="page-head">
  <h1 class="display">{esc(n['title'])}</h1>
  <p class="byline"><time datetime="{n['date'][:10]}">{fmt_date(n['date'])}</time>{(' · ' + cat_links) if cat_links else ''}</p>
 </header>
 <div class="page-main">
  {figure}
  <div class="prose">{enhance_body(n['body'])}</div>
  <p><a class="link-strong" href="/aktuality/">{esc(I18N['cs']['backToNews'])}</a></p>
  {pager}
 </div>
</article>"""
    return layout(lang="cs", url=n["url"], title=n["title"], body=body, description=n.get("excerpt", ""),
                  image=n.get("image") if n.get("image") not in GENERIC_IMAGES else None, status=n.get("status"))


def render_news_index(items, active="", year=None, url="/aktuality/", lang="cs"):
    if lang != "cs":  # the translated frame around the Czech headlines; categories and years stay on the Czech listing
        t = I18N[lang]
        groups = "".join(news_item(n) for n in items)
        body = f"""
<div class="wrap">{crumbs_html(NEWS_URLS[lang], None, lang)}</div>
<div class="wrap page page--news">
 <header class="page-head"><h1 class="display">{esc(t['news'])}</h1>
  <p class="lead-s">{esc(t['newsInCzech'])} <a href="https://www.orderofmalta.int/news/">orderofmalta.int</a></p></header>
 <ol class="news-list news-list--full" lang="cs">{groups}</ol>
 <p><a class="link-strong" href="/aktuality/" hreflang="cs">{esc(t['newsCzech'])} →</a></p>
</div>"""
        return layout(lang=lang, url=NEWS_URLS[lang], title=t["news"], body=body, description=t["newsInCzech"])
    cats = SITE["newsCategories"]
    counts = {c: sum(1 for n in NEWS if c in n.get("categories", [])) for c in cats}
    tabs = [f'<a href="/aktuality/"{" aria-current=" + chr(34) + "page" + chr(34) if not active and not year else ""}>{esc(I18N["cs"]["allCategories"])}</a>']
    for c, label in cats.items():
        if counts[c]:
            cur = ' aria-current="page"' if active == c else ""
            tabs.append(f'<a href="/aktuality/{c}/"{cur}>{esc(label)} <span class="count">{counts[c]}</span></a>')
    years = sorted({n["date"][:4] for n in NEWS}, reverse=True)
    year_links = "".join(f'<a href="/aktuality/{y}/"{" aria-current=" + chr(34) + "page" + chr(34) if year == y else ""}>{y}</a>' for y in years)
    groups, cur_year = [], None
    for n in items:
        y = n["date"][:4]
        if y != cur_year:
            if cur_year:
                groups.append("</ol></section>")
            groups.append(f'<section class="year-group"><h2 class="year">{y}</h2><ol class="news-list news-list--full">')
            cur_year = y
        groups.append(news_item(n))
    if cur_year:
        groups.append("</ol></section>")
    title = "Aktuality" + (f": {cats[active]}" if active else "") + (f" {year}" if year else "")
    body = f"""
<div class="wrap">{crumbs_html('/aktuality/', [(title, url)] if url != '/aktuality/' else None)}</div>
<div class="wrap page page--news">
 <header class="page-head"><h1 class="display">{esc(title)}</h1>
  <p class="lead-s">Zprávy z výletů, táborů, koncertů a dalších akcí České maltézské mládeže. Zprávy Maltézského řádu z celého světa najdete na <a href="https://www.orderofmalta.int/news/">orderofmalta.int</a>.</p></header>
 <nav class="tabs" aria-label="{esc(I18N['cs']['category'])}">{''.join(tabs)}</nav>
 <nav class="years" aria-label="{esc(I18N['cs']['year'])}">{year_links}</nav>
 {''.join(groups) or '<p class="empty">V této rubrice zatím nejsou žádné zprávy.</p>'}
</div>"""
    return layout(lang="cs", url=url, title=title, body=body,
                  description="Aktuality České maltézské mládeže: zprávy z výletů, táborů, koncertů a dalších akcí.")


def render_calendar_page(lang="cs"):
    t = I18N[lang]
    url = CAL_URLS[lang]
    body = f"""
<div class="wrap">{crumbs_html(url, lang=lang)}</div>
<div class="wrap page page--calendar">
 <header class="page-head"><h1 class="display">{esc(t['calendarTitle'])}</h1><p class="lead-s">{esc(t['calendarLead'])}</p></header>
 {calendar_widget(lang, 'month')}
 <p class="subscribe"><a class="btn" href="{esc(SITE['addcal']['publicUrl'])}">{esc(t['subscribe'])}</a><span class="small">{esc(t['subscribeNote'])}</span></p>
</div>"""
    return layout(lang=lang, url=url, title=t["calendarTitle"], body=body, status="new" if lang == "cs" else "translation", description=t["calendarLead"])


def render_simple(url, title, inner, lang="cs", status=None, description=""):
    body = f'<div class="wrap page page--simple"><header class="page-head"><h1 class="display">{esc(title)}</h1></header><div class="prose">{inner}</div></div>'
    return layout(lang=lang, url=url, title=title, body=body, status=status, description=description)


NEWS_EDITOR_URL = "/pridat-aktualitu/"


def render_news_editor():
    """Staff page for publishing news and events (api/news.js); not linked, not indexed, behind a password."""
    body = f"""
<div class="wrap page page--simple ne" id="news-app">
 <header class="page-head"><h1 class="display" data-i18n="page.title">Přidat aktualitu</h1>
  <div class="ne-lang" id="ne-lang" role="group" aria-label="Jazyk" data-i18n-aria="lang.label"></div>
  <p class="lead-s" data-i18n-html="page.lead">Aktualita se po zveřejnění objeví na webu v sekci <a href="/aktuality/">Aktuality</a> asi za minutu.</p></header>
 <noscript><p class="ne-msg ne-msg--error">Formulář potřebuje zapnutý JavaScript.</p></noscript>
 <form id="ne-login" class="ne-card" hidden>
  <h2 class="display-s" data-i18n="login.title">Přihlášení</h2>
  <label class="ne-field"><span data-i18n="login.name">Jméno</span><input name="name" autocomplete="username" required></label>
  <label class="ne-field"><span data-i18n="login.password">Heslo</span><input name="password" type="password" autocomplete="current-password" required></label>
  <p class="ne-msg" id="ne-login-msg" role="alert" hidden></p>
  <p><button class="btn" type="submit" data-i18n="login.submit">Přihlásit se</button></p>
  <p id="ne-forgot-link" hidden><button type="button" class="link-btn" id="ne-forgot-open" data-i18n="login.forgot">Nemám heslo nebo jsem ho zapomněl(a)</button></p>
 </form>
 <form id="ne-code" class="ne-card" hidden>
  <h2 class="display-s" data-i18n="code.title">Kód z e-mailu</h2>
  <p data-i18n="code.text">Přihlašujete se na tomto zařízení nebo v tomto prohlížeči poprvé. Na váš e-mail jsme poslali šestimístný kód (platí 10 minut).</p>
  <div class="ne-field"><span data-i18n="code.label">Kód</span>
   <div class="otp" id="ne-otp"><div class="otp__slots"><span class="otp__pill" aria-hidden="true"><span class="otp__pill-in"><svg viewBox="0 0 24 24"><path d="M5.5 12.5l4 4L18.5 8" pathLength="1"/></svg><span data-i18n="code.ok">Ověřeno</span></span></span><input name="code" class="otp__input" inputmode="numeric" pattern="[0-9]*" autocomplete="one-time-code" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done" aria-label="Kód, 6 číslic" data-i18n-aria="code.aria"></div>
    <div class="otp__msg"><div><p class="otp__msg-text" id="ne-otp-msg"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 8v4.5M12 16h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z"/></svg><span></span></p></div></div>
    <p class="otp__resend"><span class="otp__q" data-i18n="code.q">Nepřišel vám kód?</span> <span class="otp__wait"><span data-i18n="code.in">Znovu poslat za</span>&nbsp;<span class="otp__time"></span></span><button type="button" class="otp__btn" id="ne-code-again" data-i18n="code.again">Poslat nový kód</button></p>
    <span class="visually-hidden" aria-live="polite"></span></div></div>
  <p class="ne-msg" id="ne-code-msg" role="alert" hidden></p>
  <p><button class="btn" type="submit" data-i18n="code.verify">Ověřit</button></p>
 </form>
 <form id="ne-forgot" class="ne-card" hidden>
  <h2 class="display-s" data-i18n="forgot.title">Nastavení hesla</h2>
  <p data-i18n="forgot.text">Zadejte e-mail, který vám správce webu zapsal. Pošleme na něj odkaz, kterým si heslo nastavíte.</p>
  <label class="ne-field"><span data-i18n="login.email">E-mail</span><input name="email" type="email" autocomplete="email" required></label>
  <p class="ne-msg" id="ne-forgot-msg" role="alert" hidden></p>
  <p><button class="btn" type="submit" data-i18n="forgot.send">Poslat odkaz</button> <button type="button" class="link-btn" id="ne-forgot-back" data-i18n="forgot.back">Zpět na přihlášení</button></p>
 </form>
 <form id="ne-reset" class="ne-card" hidden>
  <h2 class="display-s" data-i18n="reset.title">Nové heslo</h2>
  <label class="ne-field"><span data-i18n-html="pw.next">Nové heslo <small>(nejméně 10 znaků)</small></span><input name="next" type="password" autocomplete="new-password" minlength="10" required></label>
  <label class="ne-field"><span data-i18n="pw.confirm">Nové heslo znovu</span><input name="confirm" type="password" autocomplete="new-password" minlength="10" required></label>
  <p class="ne-msg" id="ne-reset-msg" role="alert" hidden></p>
  <p><button class="btn" type="submit" data-i18n="reset.save">Uložit heslo</button></p>
 </form>
 <div id="ne-app" hidden>
 <div class="ne-bar"><p class="ne-who"><span data-i18n="who.in">Přihlášen(a):</span> <b id="ne-user"></b> · <button type="button" class="link-btn" id="ne-logout" data-i18n="who.out">Odhlásit</button></p>
 <a href="https://www.maltezskyrad.cz/sprava/" id="ne-sprava" class="btn ne-small ne-members-link" hidden><span data-i18n="who.members">Členská databáze</span> <span aria-hidden="true">→</span></a></div>
 <details id="ne-help" class="ne-help">
  <summary data-i18n-html="help.summary">Jak přidat aktualitu <small>– krátký návod</small></summary>
  <ol>
   <li><h3 data-i18n="help.s1.t">Titulek, datum a kategorie</h3><p data-i18n-html="help.s1.p">Napište titulek, zkontrolujte datum a zaškrtněte kategorii. S budoucím datem se aktualita zveřejní sama až ten den. <b>Koncept</b> ji uloží, ale nezveřejní.</p>
    <img src="/media/napoveda/1-zaklad.webp" width="1179" height="678" loading="lazy" alt="Formulář s titulkem, datem zveřejnění, kategoriemi a volbou Koncept" data-i18n-alt="help.s1.a"></li>
   <li><h3 data-i18n="help.s2.t">Text a fotografie</h3><p data-i18n-html="help.s2.p">Text se skládá z oddílů. Tlačítky <b>＋ Text</b> a <b>＋ Fotografie</b> přidáte další oddíl, šipkami změníte pořadí. V liště nad textem je nadpis, tučné písmo, kurzíva, seznamy, citace a odkaz.</p>
    <img src="/media/napoveda/2-text.webp" width="1179" height="636" loading="lazy" alt="Editor textu s lištou formátování a tlačítky pro přidání textu a fotografie" data-i18n-alt="help.s2.a"></li>
   <li><h3 data-i18n="help.s3.t">Hlavní fotografie, přílohy a zveřejnění</h3><p data-i18n-html="help.s3.p">Můžete přidat hlavní fotografii a přílohy ke stažení (PDF, fotografie); zmenší se samy. Tlačítkem <b>Zveřejnit</b> aktualitu odešlete. Na webu se objeví asi za minutu.</p>
    <img src="/media/napoveda/3-prilohy.webp" width="1179" height="752" loading="lazy" alt="Pole Perex, výběr hlavní fotografie, přílohy ke stažení a tlačítko Zveřejnit" data-i18n-alt="help.s3.a"></li>
   <li><h3 data-i18n="help.s4.t">Úprava a smazání</h3><p data-i18n-html="help.s4.p">Na kartě <b>Upravit nebo smazat</b> najdete všechny aktuality. Upravit a smazat můžete své vlastní; správce všechny. Změna se na webu projeví asi za minutu.</p>
    <img src="/media/napoveda/4-upravit.webp" width="1179" height="681" loading="lazy" alt="Seznam aktualit s hledáním a tlačítky Upravit a Smazat" data-i18n-alt="help.s4.a"></li>
  </ol>
  <p class="ne-hint" data-i18n-html="help.note">Rozepsaný text se průběžně ukládá v tomto prohlížeči, takže o něj nepřijdete, ani když stránku zavřete. Na kartě <b>Účet a uživatelé</b> si změníte heslo. Návod zavřete kliknutím na jeho nadpis; kdykoli ho tak znovu otevřete.</p>
 </details>
 <div class="ne-tabs" role="tablist" aria-label="Co chcete udělat" data-i18n-aria="tabs.label">
  <button type="button" role="tab" id="ne-tab-new" aria-selected="true" aria-controls="ne-editor" data-i18n="tab.new">Nová aktualita</button>
  <button type="button" role="tab" id="ne-tab-list" aria-selected="false" aria-controls="ne-manage" data-i18n="tab.list">Upravit nebo smazat</button>
  <button type="button" role="tab" id="ne-tab-events" aria-selected="false" aria-controls="ne-events" hidden data-i18n="tab.events">Události</button>
  <button type="button" role="tab" id="ne-tab-users" aria-selected="false" aria-controls="ne-users" hidden data-i18n="tab.users">Účet a uživatelé</button>
 </div>
 <section id="ne-manage" role="tabpanel" aria-labelledby="ne-tab-list" hidden>
  <label class="ne-field"><span data-i18n="list.search">Hledat aktualitu</span><input id="ne-search" type="search" placeholder="Část titulku nebo rok…" data-i18n-ph="list.searchPh"></label>
  <ul id="ne-list" class="ne-list"></ul>
  <p class="ne-hint" data-i18n="list.hint">Nové a upravené aktuality se v seznamu objeví asi za minutu, až se web znovu sestaví. Koncepty a naplánované aktuality jsou označené; smazat lze jen vlastní aktuality (správce všechny).</p>
  <p class="ne-msg" id="ne-list-msg" role="alert" hidden></p>
 </section>
 <section id="ne-users" role="tabpanel" aria-labelledby="ne-tab-users" hidden>
  <form id="ne-pw-form" class="ne-card">
   <h2 class="display-s" data-i18n="pwf.title">Změnit moje heslo</h2>
   <label class="ne-field"><span data-i18n="pwf.current">Současné heslo</span><input name="current" type="password" autocomplete="current-password" required></label>
   <label class="ne-field"><span data-i18n-html="pw.next">Nové heslo <small>(nejméně 10 znaků)</small></span><input name="next" type="password" autocomplete="new-password" minlength="10" required></label>
  <label class="ne-field"><span data-i18n="pw.confirm">Nové heslo znovu</span><input name="confirm" type="password" autocomplete="new-password" minlength="10" required></label>
   <p class="ne-msg" id="ne-pw-msg" role="alert" hidden></p>
   <p><button class="btn" type="submit" data-i18n="pwf.submit">Změnit heslo</button></p>
  </form>
  <section id="ne-settings" class="ne-card">
   <h2 class="display-s" data-i18n="set.title">Nastavení</h2>
   <label class="ne-field"><span data-i18n="set.lang">Jazyk</span><select id="ne-set-lang"><option value="cs">Čeština</option><option value="en">English</option><option value="de">Deutsch</option><option value="fr">Français</option><option value="it">Italiano</option></select></label>
   <p class="ne-hint" data-i18n="set.langNote">Jazyk Správy i e-mailů, které Vám web posílá (pozvánky, kódy, upozornění).</p>
   <label class="ne-check"><input type="checkbox" id="ne-set-alerts" checked> <span data-i18n="set.alerts">Upozornit mě e-mailem na přihlášení z nové adresy</span></label>
   <p class="ne-msg" id="ne-set-msg" role="status" hidden></p>
  </section>
  <section id="ne-sessions" class="ne-card">
   <h2 class="display-s" data-i18n="ses.title">Přihlášená zařízení</h2>
   <p class="ne-hint" data-i18n="ses.text">Zařízení, na kterých jste právě přihlášen(a). Neznámé zařízení odhlaste a změňte si heslo.</p>
   <ul id="ne-ses-list" class="ne-ses"></ul>
   <p class="ne-msg" id="ne-ses-msg" role="alert" hidden></p>
   <p><button type="button" class="btn ne-small" id="ne-ses-others" data-i18n="ses.others">Odhlásit všechna ostatní zařízení</button></p>
  </section>
  <p id="ne-users-elsewhere" class="ne-card" hidden><span data-i18n="users.elsewhere">Uživatele přidáváte a jejich přístupy měníte ve Správě → Přístupy (stejné účty jako na hlavním webu).</span> <a href="https://www.maltezskyrad.cz/sprava/#/pristupy" data-i18n="users.elsewhereLink">Ve Správě → Přístupy</a></p>
  <div id="ne-admin-users" hidden>
   <form id="ne-user-form" class="ne-card">
    <h2 class="display-s" data-i18n="uf.title">Přidat uživatele</h2>
    <label class="ne-field"><span data-i18n="uf.name">Jméno a příjmení</span><input name="name" maxlength="100" required></label>
    <label class="ne-field"><span data-i18n="login.email">E-mail</span><input name="email" type="email" autocomplete="off" required></label>
    <label class="ne-field"><span data-i18n-html="uf.password">Heslo <small>(nechte prázdné: uživatel dostane e-mailem odkaz a heslo si nastaví sám)</small></span><input name="password" type="text" autocomplete="off" minlength="10"></label>
    <label class="ne-field"><span data-i18n="uf.role">Role</span><select name="role"><option value="editor" data-i18n="role.editor">Redaktor – píše a upravuje své aktuality</option><option value="admin" data-i18n="role.admin">Správce – upravuje všechny aktuality</option><option value="owner" data-i18n="role.owner">Hlavní správce – navíc přidává a odebírá uživatele</option><option value="members" data-i18n="role.members">Jen členská databáze – bez aktualit</option></select></label>
    <label class="ne-field"><span data-i18n="uf.lang">Jazyk pozvánky a e-mailů</span><select name="lang"><option value="cs">Čeština</option><option value="en">English</option><option value="de">Deutsch</option><option value="fr">Français</option><option value="it">Italiano</option></select></label>
    <p class="ne-msg" id="ne-user-msg" role="alert" hidden></p>
    <p><button class="btn" type="submit" data-i18n="uf.add">Přidat</button></p>
   </form>
   <h2 class="display-s" data-i18n="uf.list">Uživatelé</h2>
   <ul id="ne-user-list" class="ne-list"></ul>
  </div>
 </section>
 <section id="ne-events" role="tabpanel" aria-labelledby="ne-tab-events" hidden>
  <form id="ne-event-form" class="ne-card">
   <h2 class="display-s" data-i18n="ev.title">Událost v kalendáři</h2>
   <div class="ne-editing" id="ne-ev-editing" hidden><p><span data-i18n="ev.editing" data-i18n="ed.editing">Upravujete:</span> <b id="ne-ev-editing-title"></b></p><button type="button" class="link-btn" id="ne-ev-cancel" data-i18n="ev.cancel">Zrušit úpravy</button></div>
   <label class="ne-field"><span data-i18n-html="ev.name">Název <i aria-hidden="true">*</i></span><input id="ne-ev-title" maxlength="200" required></label>
   <div class="ne-row">
    <label class="ne-field"><span data-i18n-html="ev.start">Začátek <i aria-hidden="true">*</i></span><input id="ne-ev-start" type="datetime-local" required></label>
    <label class="ne-field"><span data-i18n-html="ev.end">Konec <small>(nepovinné)</small></span><input id="ne-ev-end" type="datetime-local"></label>
    <label class="ne-check"><input id="ne-ev-allday" type="checkbox"> <span data-i18n="ev.allday">Celý den</span></label>
   </div>
   <label class="ne-field"><span data-i18n-html="ev.place">Místo <small>(nepovinné)</small></span><input id="ne-ev-place" maxlength="120"></label>
   <label class="ne-field"><span data-i18n-html="ev.desc">Popis <small>(nepovinné; prázdný řádek odděluje odstavce)</small></span><textarea id="ne-ev-desc" rows="4"></textarea></label>
   <div class="ne-submit"><button class="btn" type="submit" id="ne-ev-save" data-i18n="ev.add">Přidat událost</button></div>
  </form>
  <h2 class="display-s" data-i18n="ev.list">Události</h2>
  <ul id="ne-event-list" class="ne-list"></ul>
  <p class="ne-msg" id="ne-event-msg" role="alert" hidden></p>
 </section>
 <form id="ne-editor" role="tabpanel" aria-labelledby="ne-tab-new">
  <div class="ne-editing" id="ne-editing" hidden><p><span data-i18n="ev.editing" data-i18n="ed.editing">Upravujete:</span> <a id="ne-editing-link"></a></p><button type="button" class="link-btn" id="ne-cancel" data-i18n="ev.cancel">Zrušit úpravy</button></div>
  <p class="ne-msg ne-msg--error" id="ne-readonly" hidden data-i18n="ed.readonly">Tuto aktualitu napsal někdo jiný; upravit nebo smazat ji může jen autor nebo správce webu.</p>
  <p class="ne-msg" id="ne-draft" hidden></p>
  <label class="ne-field"><span data-i18n-html="ed.title">Titulek <i aria-hidden="true">*</i></span><input id="ne-title" maxlength="200" required></label>
  <div class="ne-row">
   <label class="ne-field"><span data-i18n="ed.date">Datum a čas zveřejnění</span><input id="ne-date" type="datetime-local" required><small id="ne-date-hint"></small></label>
   <fieldset class="ne-field"><legend data-i18n="ed.cats">Kategorie</legend><div id="ne-cats" class="ne-cats"></div></fieldset>
  </div>
  <div class="ne-row ne-flags">
   <label class="ne-check"><input id="ne-draft-flag" type="checkbox"> <span data-i18n-html="ed.draft">Koncept <small>(uložit, ale zatím nezveřejnit)</small></span></label>
   <label class="ne-check" id="ne-pin-field" hidden><input id="ne-pin" type="checkbox"> <span data-i18n-html="ed.pin">Připnout na úvodní stránku <small>(důležité oznámení)</small></span></label>
  </div>
  <div class="ne-field"><span id="ne-text-label" data-i18n-html="ed.text">Text <i aria-hidden="true">*</i></span>
   <div id="ne-text" class="ne-blocks" role="group" aria-labelledby="ne-text-label"></div>
   <div id="ne-locked" class="ne-locked" hidden><p class="ne-msg ne-msg--error" data-i18n="ed.locked">Text této starší aktuality obsahuje prvky, které editor neumí (například fotografie s popiskem nebo tabulku). Text proto zůstane beze změny; upravit můžete titulek, datum, kategorie, perex, fotografii a přílohy.</p><div class="prose" id="ne-locked-text"></div></div>
   <p class="ne-hint" id="ne-text-hint" data-i18n="ed.hint">Text skládejte z oddílů (text, fotografie); pořadí měňte šipkami nebo přetažením. V textu nadpis a podnadpis, tučné písmo, kurzíva, seznamy, citace a odkazy. Dvě a více fotografií za sebou tvoří mřížku a aktualita se objeví i ve fotogalerii. Písmo a barvy jsou dané vzhledem webu.</p>
   <p class="ne-msg" id="ne-inline-msg" hidden></p></div>
  <label class="ne-field"><span data-i18n-html="ed.excerpt">Perex <small>(nepovinné – krátké shrnutí v přehledu aktualit; jinak se vezme začátek textu)</small></span><textarea id="ne-excerpt" rows="2" maxlength="300"></textarea></label>
  <div class="ne-field"><span data-i18n-html="ed.photo">Hlavní fotografie <small>(nepovinné – zobrazí se nad textem; zmenší se před odesláním)</small></span>
   <label class="btn btn--ghost ne-pick"><span data-i18n="ed.pickPhoto">Vybrat fotografii</span><input id="ne-photo" type="file" accept="image/jpeg,image/png,image/webp" class="visually-hidden"></label>
   <ul id="ne-photo-box" class="ne-files ne-photo"></ul></div>
  <div class="ne-field"><span data-i18n-html="ed.attach">Přílohy ke stažení <small>(PDF nebo fotografie, nejvýše 3 MB na soubor; fotografie i větší PDF se před odesláním zmenší přímo v prohlížeči)</small></span>
   <div class="ne-drop" id="ne-drop"><p data-i18n="ed.drop">Přetáhněte soubory sem, nebo</p>
    <label class="btn btn--ghost ne-pick"><span data-i18n="ed.pickFiles">vyberte soubory</span><input id="ne-files" type="file" multiple accept="application/pdf,image/jpeg,image/png,image/webp" class="visually-hidden"></label></div>
   <ul id="ne-file-list" class="ne-files"></ul>
   <p class="ne-hint" data-i18n-html="ed.gs">PDF zmenšuje Ghostscript (licence AGPL) spuštěný v tomto prohlížeči; soubor nikam jinam neodchází. <a href="/js/vendor/ghostscript-1.1.0/SOURCE.txt">Zdroj a licence</a>.</p></div>
  <div class="ne-submit"><button class="btn" type="submit" id="ne-publish">Zveřejnit</button>
   <p class="ne-msg" id="ne-msg" role="alert" hidden></p></div>
 </form>
 </div>
 <div id="ne-done" class="ne-card" hidden role="status">
  <h2 class="display-s" id="ne-done-title">Zveřejněno</h2>
  <p id="ne-done-text">Změna bude na webu asi za minutu: <a id="ne-done-link"></a></p>
  <p><button class="btn" type="button" id="ne-again" data-i18n="done.back">Zpět na aktuality</button></p>
 </div>
</div>
<link rel="stylesheet" href="/js/vendor/quill-2.0.3/quill.snow.css">
<script src="/js/vendor/quill-2.0.3/quill.js"></script>
<script src="/js/smooth-select.js?v={ASSET_VERSION}"></script>
<script src="/js/news-editor.js?v={ASSET_VERSION}"></script>"""
    h = layout(lang="cs", url=NEWS_EDITOR_URL, title="Přidat aktualitu", body=body, description="Přidání aktuality na web České maltézské mládeže.")
    return h.replace("<head>\n", '<head>\n<meta name="robots" content="noindex, nofollow">\n', 1) if PRODUCTION else h


def write(url, html_text):
    path = DIST / url.lstrip("/") / "index.html" if url.endswith("/") else DIST / url.lstrip("/")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(html_text, encoding="utf-8")


def rss():
    items = "".join(
        f"<item><title>{esc(n['title'])}</title><link>{SITE['baseUrl']}{n['url']}</link><guid>{SITE['baseUrl']}{n['url']}</guid>"
        f"<pubDate>{datetime.fromisoformat(n['date']).strftime('%a, %d %b %Y %H:%M:00 +0100')}</pubDate><description>{esc(n.get('excerpt', ''))}</description></item>"
        for n in NEWS[:30])
    return (f'<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>{esc(SITE["names"]["cs"]["site"])}</title>'
            f'<link>{SITE["baseUrl"]}/</link><description>Aktuality České maltézské mládeže</description><language>cs</language>{items}</channel></rss>')


VERCEL = json.loads((ROOT / "vercel.json").read_text(encoding="utf-8"))  # headers and redirects live here; other hosts get _headers and _redirects
HEADERS = "".join(h["source"].replace("(.*)", "*") + "\n" + "".join(f"  {x['key']}: {x['value']}\n" for x in h["headers"]) for h in VERCEL["headers"])
REDIRECTS = [(r["source"].replace(":path*", "*").replace("(.*)", "*"), r["destination"].replace(":path*", ":splat").replace("$1", ":splat")) for r in VERCEL["redirects"]]


def build():
    if HAS_CAL and "addcal.co" not in HEADERS:  # the CSP in vercel.json lists the AddCal hosts only while there is no calendar (README, docs/deployment.md)
        sys.exit("content/site.json has an AddCal calendar, but the CSP in vercel.json lacks the AddCal hosts: see docs/deployment.md, \"Calendar and the CSP\"")
    if DIST.exists():
        shutil.rmtree(DIST)
    shutil.copytree(STATIC, DIST)
    for m in withheld_media():  # consent pending, draft or withdrawn: kept in the repository, not deployed
        (DIST / m.lstrip("/")).unlink(missing_ok=True)
    for lang in LANGS:
        write(home_url(lang), render_home(lang))
        if HAS_CAL:
            write(CAL_URLS[lang], render_calendar_page(lang))
    for url, p in PAGES.items():
        write(url, render_page(p))
    for lang, entries in TR.items():
        for src, e in entries.items():
            if src == "/ochrana-osobnich-udaju/":
                write(e["url"], render_simple(e["url"], e["title"], e["body"], lang=lang, status="translation", description=e.get("description", "")))
            else:
                write(e["url"], render_page(e, lang))
    for i, n in enumerate(NEWS):
        write(n["url"], render_article(n, NEWS[i + 1] if i + 1 < len(NEWS) else None, NEWS[i - 1] if i else None))
    write("/aktuality/", render_news_index(NEWS[:40]))
    for lang in LANGS[1:]:
        write(NEWS_URLS[lang], render_news_index(NEWS[:40], lang=lang))
    for c in SITE["newsCategories"]:
        items = [n for n in NEWS if c in n.get("categories", [])]
        if items:
            write(f"/aktuality/{c}/", render_news_index(items, active=c, url=f"/aktuality/{c}/"))
    for y in sorted({n["date"][:4] for n in NEWS}):
        write(f"/aktuality/{y}/", render_news_index([n for n in NEWS if n["date"].startswith(y)], year=y, url=f"/aktuality/{y}/"))
    write(NEWS_EDITOR_URL, render_news_editor())
    write("/ochrana-osobnich-udaju/", render_simple("/ochrana-osobnich-udaju/", "Ochrana osobních údajů", privacy_html(), status="approval",
                                                    description="Jak web České maltézské mládeže zachází s osobními údaji: bez cookies a bez sledování návštěvníků."))
    write("/404.html", render_simple("/404.html", I18N["cs"]["notFound"],
                                     f'<p>{esc(I18N["cs"]["notFoundText"])}</p><p><a class="link-strong" href="/">Úvodní stránka</a> · <a class="link-strong" href="/aktuality/">Aktuality</a></p>'))
    urls = ["/", "/aktuality/", "/ochrana-osobnich-udaju/"] + (list(CAL_URLS.values()) if HAS_CAL else []) + [f"/{l}/" for l in LANGS[1:]] + [NEWS_URLS[l] for l in LANGS[1:]] + list(PAGES) + [n["url"] for n in NEWS] + \
        [e["url"] for entries in TR.values() for e in entries.values()]
    (DIST / "sitemap.xml").write_text('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
                                      "".join(f"<url><loc>{SITE['baseUrl']}{u}</loc></url>" for u in urls) + "</urlset>", encoding="utf-8")
    (DIST / "robots.txt").write_text(("User-agent: *\nAllow: /\nDisallow: /pridat-aktualitu/\nDisallow: /api/\n\nSitemap: " + SITE["baseUrl"] + "/sitemap.xml\n") if PRODUCTION
                                     else "User-agent: *\nDisallow: /\n", encoding="utf-8")
    (DIST / "feed.xml").write_text(rss(), encoding="utf-8")
    (DIST / "_headers").write_text(HEADERS + ("" if PRODUCTION else "/*\n  X-Robots-Tag: noindex, nofollow\n"), encoding="utf-8")
    (DIST / "_redirects").write_text("".join(f"{a} {b} 301\n" for a, b in REDIRECTS), encoding="utf-8")
    print(f"built {len(PAGES)} pages, {len(NEWS)} news, translations {', '.join(f'{l} {len(e)}' for l, e in TR.items())}, {'production' if PRODUCTION else 'preview'} → {DIST}")


def privacy_html():
    c, a = SITE["contact"], SITE["addcal"]
    addcal = (f"""<h2>Kalendář AddCal</h2>
<p>Na úvodní stránce a na stránce Kalendář se zobrazuje kalendář služby AddCal (AddCal Pty Ltd, Austrálie). Načte se, až když k němu na stránce dojdete. Prohlížeč přitom odešle službě AddCal technické údaje nutné k zobrazení (IP adresu a údaje o prohlížeči). Kalendář si do úložiště prohlížeče uloží seznam časových pásem, aby se příště načetl rychleji; tento seznam neobsahuje osobní údaje. Právním základem je náš oprávněný zájem na zveřejnění programu akcí. Pro předání údajů mimo EU používá AddCal standardní smluvní doložky. Více v <a href="https://addcal.co/privacy-policy">zásadách ochrany soukromí služby AddCal</a>. Kalendář si můžete prohlédnout také přímo na adrese <a href="{esc(a['publicUrl'])}">{esc(a['publicUrl'].replace('https://', ''))}</a>.</p>
""" if HAS_CAL else "")
    return f"""<h2>Správce</h2>
<p>Správcem osobních údajů je {esc(c['legalName'])}, IČO {esc(c['ico'])}, se sídlem {esc(c['address'])}. Dotazy a žádosti týkající se osobních údajů posílejte na <a href="mailto:{esc(c['email'])}">{esc(c['email'])}</a> nebo na uvedenou adresu.</p>
<h2>Zásady a souhlas se zpracováním</h2>
<p><a href="{esc(SITE['gdpr']['principles'])}">Při naší činnosti dodržujeme tyto zásady soukromí a zpracování osobních údajů.</a></p>
<p><a href="{esc(SITE['gdpr']['consent'])}">Chcete-li dostávat informace o naší činnosti, prosíme vyplňte souhlas se zpracováním osobních údajů.</a></p>
<p>Oba odkazy vedou na web Českého velkopřevorství Maltézského řádu, které formuláře provozuje.</p>
<h2>Cookies a měření návštěvnosti</h2>
<p>Tento web nepoužívá cookies ani analytické a reklamní nástroje a nesleduje návštěvníky. Písma a obrázky se načítají přímo z tohoto webu.</p>
<h2>Provoz webu</h2>
<p>Web běží na serverech společnosti Vercel Inc. (USA). Při každé návštěvě se zpracovávají údaje nutné k doručení stránky a k ochraně webu před zneužitím (IP adresa, čas a adresa požadavku, údaje o prohlížeči). Právním základem je náš oprávněný zájem na bezpečném provozu webu (čl. 6 odst. 1 písm. f) GDPR). Záznamy se uchovávají jen krátce, nejsou-li potřeba k vyřešení bezpečnostního incidentu. Předání do USA se řídí rámcem EU–USA pro ochranu osobních údajů (Data Privacy Framework). Více v <a href="https://vercel.com/legal/privacy-notice">zásadách ochrany soukromí společnosti Vercel</a>.</p>
{addcal}<h2>Fotografie z akcí</h2>
<p>V aktualitách zveřejňujeme fotografie z našich akcí. Pokud si nepřejete, aby fotografie, na které jste vy nebo vaše dítě, na webu zůstala, napište nám na <a href="mailto:{esc(c['email'])}">{esc(c['email'])}</a> a odstraníme ji.</p>
<h2>E-mail a telefon</h2>
<p>Napíšete-li nám nebo zavoláte-li, použijeme vaše údaje jen k vyřízení vaší zprávy a uchováme je po dobu, kterou to vyžaduje. Právním základem je náš oprávněný zájem odpovídat na dotazy.</p>
<h2>Odkazy na jiné weby</h2>
<p>Odkazy na Facebook a další weby jsou obyčejné odkazy: dokud na ně neklepnete, těmto službám se nic nepředává. Poté platí jejich zásady ochrany soukromí.</p>
<h2>Vaše práva</h2>
<p>Máte právo na přístup ke svým osobním údajům, na jejich opravu nebo výmaz, na omezení zpracování a na přenositelnost údajů a právo vznést námitku proti zpracování založenému na oprávněném zájmu. Máte také právo podat stížnost u Úřadu pro ochranu osobních údajů, Pplk. Sochora 27, 170 00 Praha 7, <a href="https://uoou.gov.cz/">uoou.gov.cz</a>.</p>
<p>Poslední aktualizace: 15. listopadu 2026.</p>"""


# ---------------------------------------------------------------- local preview server


def serve(port=8000):
    import http.server
    import functools
    from urllib.parse import unquote
    rules = [l.split() for l in (DIST / "_redirects").read_text().splitlines() if l.strip()]
    headers, types = {}, {}  # site-wide headers; exact-path Content-Type overrides
    block = None
    for line in (DIST / "_headers").read_text().splitlines():
        if line and not line.startswith(" "):
            block = line.strip()
        elif line.strip():
            k, v = line.strip().split(":", 1)
            if block == "/*":
                headers[k] = v.strip()
            elif k == "Content-Type":
                types[block] = v.strip()

    class H(http.server.SimpleHTTPRequestHandler):
        def guess_type(self, path):
            return types.get(self.path.split("?")[0]) or super().guess_type(path)

        def end_headers(self):
            for k, v in headers.items():
                if k == "Strict-Transport-Security":
                    continue  # local server is plain HTTP
                if k == "Content-Security-Policy":
                    v = v.replace("; upgrade-insecure-requests", "")
                self.send_header(k, v)
            super().end_headers()

        def do_GET(self):
            path = self.path.split("?")[0]
            for src, dst, _ in rules:
                if src.endswith("*") and path.startswith(src[:-1]):
                    dst = dst.replace(":splat", path[len(src) - 1:])
                elif src != path:
                    continue
                self.send_response(301)
                self.send_header("Location", dst)
                self.end_headers()
                return
            fs_path = unquote(path).lstrip("/")  # media file names carry diacritics; the URL is percent-encoded
            if not (DIST / fs_path).exists() and not (DIST / fs_path / "index.html").exists():
                self.send_response(404)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.end_headers()
                self.wfile.write((DIST / "404.html").read_bytes())
                return
            super().do_GET()

        do_HEAD = do_GET

    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", port), functools.partial(H, directory=str(DIST)))
    print(f"serving http://127.0.0.1:{port}/")
    httpd.serve_forever()


if __name__ == "__main__":
    build()
    if len(sys.argv) > 1 and sys.argv[1] == "serve":
        serve(int(sys.argv[2]) if len(sys.argv) > 2 and sys.argv[2].isdigit() else 8000)
