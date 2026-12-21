# Asset manifest and replacement list

Every brand asset is referenced from one place. To replace one, keep the path (or change it in the file named) and rebuild. `check.py` rejects any image under `/img/` that is not listed here, and any file of the old logo under `/media/`.

| ID | Asset | Path | Used by | Source | Status | Replace with |
|---|---|---|---|---|---|---|
| BAN-01 | Banner photograph (the Order's flag) | `static/img/banner/banner-photo.webp` | `.banner` in `static/css/site.css`, preload in `build.py` | Grand Magistry Entities Theme, `header_orderofmalta.psd`, photograph layer only; copied unchanged from the Grand Priory's site | Official | — |
| LCK-01 | Shield lockups, two lines (cs, en, fr, it, de): official red shield, the Order's name, the country | `static/img/lockup/<lang>.svg` | `lockup()` in `build.py` | Copied unchanged from the Grand Priory's site (built by `tools/make_lockup.py` from the licensed Century Gothic Bold; outlines only) | Official shield, approved wording | `LCK-02` when it exists |
| LCK-02 | Three-line "Directions" lockup in cs, en, fr, it, de: shield, the Order's name, the country, rule, the entity name in red (ČESKÁ MALTÉZSKÁ MLÁDEŽ / CZECH MALTESE YOUTH / JEUNESSE MALTAISE TCHÈQUE / GIOVENTÙ MALTESE CECA / TSCHECHISCHE MALTESERJUGEND) | — (preview only: `docs/lockup-preview/cmm-<lang>.svg`, white lettering; `cmm-<lang>-dark-text.svg` for light backgrounds) | not used on the site yet | `tools/make_cmm_lockup.py`: shield and lines 1–2 copied byte-for-byte from LCK-01 (Century Gothic Bold outlines), rule and direction line added per CoA pp. 54–55 and 60 with LCK-01's Y = 0.077x and the proportions measured on p. 55; same method as the Grand Priory's direction lockup on maltezskyrad.cz | Final artwork in Century Gothic Bold (licensed copy supplied by the client, 15 Nov 2026; not stored in the repository); translated names and the lockup await the Grand Priory | After approval, use it in the banner |
| OG-01 | Link-preview cards 1200×630 | `static/img/og-<lang>.jpg` | `layout()` in `build.py` | Copied unchanged from the Grand Priory's site: the banner photograph, the `LCK-01` lockup, a red strip. They carry the Order's name and the country, not an entity name, so they are valid here as they are. `tools/make_og.py` rebuilds them from the lockup files without any font | Official elements | Rebuild with `tools/make_og.py` once `LCK-02` exists |
| FAV-01 | Favicons (16, 32, 180, 192 px and `favicon.ico`): the red shield | `static/img/favicon/*`, `static/favicon.ico` | `layout()` in `build.py` | Grand Magistry Entities Theme favicon set | Official | — |
| FNT-01 | Asap, EB Garamond | `static/fonts/*.woff2` | `@font-face` in `site.css` | Fontsource builds, SIL Open Font License | Licensed | — (EB Garamond pending confirmation) |
| PH-* | Photographs from events | `static/media/YYYY/MM/*.jpg`, `*.jpeg` | Post front matter (`image`) and bodies | Imported from the media library of cmm.maltezskyrad.cz, at most 1200 px wide | Rights inherited from the current site. Consent to publication confirmed by the client on 21 December 2026. | See "Photographs" below |
| DOC-* | Posters, leaflets and PDF invitations | `static/media/YYYY/MM/*.png`, `*.pdf` | Post bodies | Imported from the current site | Historical documents; several carry the old, non-compliant logo | Client's decision: keep as archive, replace, or remove |

Not on the site, and not to be created: the old logo (`logo…`, `cropped-logo…`, `Logo_800-570…`, `ples_logo.png`), the old header image, the theme's `author.jpg`, the armorial bearing, logos of other organisations, invented icons or emblems.

## Photographs: consent

The photographs show identifiable people, some of them minors and many of them in a vulnerable group, so publishing them needs consent (for minors, of their legal representative). The client confirmed on 21 December 2026 that consent to publication exists for the photographs of all imported posts, and the interim flag `"photos": "consent-pending"` was removed from the 23 posts that carried it. `build.py` still honours the flag: add it to a post's front matter to hide its photographs again (for example when someone withdraws consent).

## Posters and documents (`DOC-*`)

Checked by eye: the 2020 leaflet (`koronavirus_letacek.png`) carries the old logo. The others, and every PDF, should be checked the same way before a decision.

- `/media/2018/11/koncert_cmm.png`
- `/media/2018/12/koncert_cmm_2.png`
- `/media/2018/12/koncert_cmm_3.png`
- `/media/2018/12/koncert_cmm_4.png`
- `/media/2018/12/koncertovy-plakat-15.12.pdf`
- `/media/2018/12/koncertovy-plakat-22.12.pdf`
- `/media/2018/12/koncertovy-plakat-9.12..pdf`
- `/media/2019/01/invitation_card_cz.pdf`
- `/media/2019/11/Grantove_podminky_2019-2020.pdf`
- `/media/2019/11/cmm-adventni_koncert-1-1.pdf`
- `/media/2019/11/cmm-adventni_koncert-1-1.png`
- `/media/2019/12/cmm-adventni_koncert-2-1.pdf`
- `/media/2019/12/cmm-adventni_koncert-2-1.png`
- `/media/2019/12/cmm-adventni_koncert-3-1.pdf`
- `/media/2019/12/cmm-adventni_koncert-3-1.png`
- `/media/2019/12/cmm-adventni_koncert-4-1.pdf`
- `/media/2019/12/cmm-adventni_koncert-4-1.png`
- `/media/2020/03/koronavirus.pdf`
- `/media/2020/03/koronavirus_letacek.png`
- `/media/2022/02/Ukraine_conflict_vyzva_CMM-1.pdf`
- `/media/2023/12/HCCC-tour-programme.pdf`
