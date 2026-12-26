# Graph Report - newscmm  (2026-12-26)

## Corpus Check
- 74 files · ~156,501 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 20 file(s) not represented in the graph (top: .woff2 16, (none) 2, .ico 1)

## Summary
- 3001 nodes · 6941 edges · 131 communities (110 shown, 21 thin omitted)
- Extraction: 91% EXTRACTED · 9% INFERRED · 0% AMBIGUOUS · INFERRED: 597 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `c1923340`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- news.js
- apRGIybp.js
- IyLSoXmG.js
- BCNxiDl_.js
- Module
- D1f_tI3r.js
- Sx
- CEuvkjzV.js
- e
- X
- Components
- Rt
- $
- z
- layout
- Ke
- steps
- se
- import_wp.py
- ho
- _auth.mjs
- i
- _mail.js
- F
- news.test.js
- build.py
- ue
- check.py
- vercel.json
- Sn
- render_page
- Product
- Publishing (news, notices, galleries)
- QA report
- re
- make_og.py
- Deployment
- map.js
- KS
- b
- site.js
- _perms.js
- P
- lockup
- Brand compliance report
- Content inventory
- Česká maltézská mládež
- constructor
- Vs
- serve
- r
- In
- localized_nav
- CLAUDE.md
- _existing
- bt
- Wy
- G
- ow
- op
- s
- Gr
- cf
- dp
- auth.test.js
- Q
- tt
- bs
- sprava.test.js
- ms
- ye
- Dc
- ur
- $h
- Bn
- .updateStateInner
- Qf
- C
- saving.test.js
- ef
- mh
- Kt
- p
- ca
- W
- t
- Ct
- et
- M
- NP
- T
- wn
- lo
- o
- j
- mf
- .fromReplace
- Ce
- ke
- ue
- pk
- ju
- R
- wx
- home_feature
- .flush
- ok
- render_article
- Dn
- E
- Lh
- He
- bc
- Sanitiser
- .near
- oc
- ty
- qu
- dt
- Cn
- qo
- St
- constructor
- New implementation
- Media
- me
- un
- configure
- _x

## God Nodes (most connected - your core abstractions)
1. `Sx()` - 279 edges
2. `$` - 95 edges
3. `e()` - 75 edges
4. `Module()` - 52 edges
5. `i()` - 51 edges
6. `$` - 51 edges
7. `sw()` - 46 edges
8. `se()` - 44 edges
9. `Vs()` - 43 edges
10. `C` - 43 edges

## Surprising Connections (you probably didn't know these)
- `New implementation` --references--> `upload()`  [INFERRED]
  docs/security-audit.md → api/news.js
- `New implementation` --references--> `publish()`  [INFERRED]
  docs/security-audit.md → api/news.js
- `Asset manifest and replacement list` --references--> `layout()`  [INFERRED]
  docs/asset-manifest.md → build.py
- `Asset manifest and replacement list` --references--> `lockup()`  [INFERRED]
  docs/asset-manifest.md → build.py
- `Pages` --references--> `privacy_html()`  [INFERRED]
  docs/content-inventory.md → build.py

## Import Cycles
- None detected.

## Communities (131 total, 21 thin omitted)

### Community 0 - "news.js"
Cohesion: 0.09
Nodes (51): ALLOWED, auditEntry(), CATEGORIES, changed(), configured(), contentsPath(), crypto, dropBlocks() (+43 more)

### Community 1 - "apRGIybp.js"
Cohesion: 0.01
Nodes (112): addToSet(), af, am(), applyAspectRatio(), applyConstraints(), at(), attachHandles(), ay() (+104 more)

### Community 2 - "IyLSoXmG.js"
Cohesion: 0.01
Nodes (129): _1, A, b, b1, C, D, Ee, f1 (+121 more)

### Community 3 - "BCNxiDl_.js"
Cohesion: 0.28
Nodes (7): ce(), fe, ie, ne(), oe(), Q(), se()

### Community 4 - "Module"
Cohesion: 0.06
Nodes (34): Module(), a(), Aa(), bb(), c(), cc(), a(), d() (+26 more)

### Community 5 - "D1f_tI3r.js"
Cohesion: 0.08
Nodes (68): cl(), ug(), A(), H(), M(), N(), S(), W() (+60 more)

### Community 6 - "Sx"
Cohesion: 0.06
Nodes (58): Ak, Sx(), ad(), Bd(), bi(), cd(), $d(), da() (+50 more)

### Community 7 - "CEuvkjzV.js"
Cohesion: 0.04
Nodes (58): Fk, vs(), $, a1, ae, c1, ce, d1 (+50 more)

### Community 8 - "e"
Cohesion: 0.06
Nodes (49): $a(), Ba(), bf(), bm(), cu(), e(), em(), ff() (+41 more)

### Community 9 - "X"
Cohesion: 0.05
Nodes (50): ag(), bo(), Bs(), Cf(), cm(), ds(), dy(), fg() (+42 more)

### Community 10 - "Components"
Cohesion: 0.07
Nodes (27): Buttons, Calendar block, Colors, Components, Content-status bar (preview only), Content-status (preview only), Design System: Česká maltézská mládež, Do: (+19 more)

### Community 11 - "Rt"
Cohesion: 0.10
Nodes (48): dg(), zu, Cn(), Co(), d0(), Dc(), dn(), Dr() (+40 more)

### Community 12 - "$"
Cohesion: 0.06
Nodes (37): e, k(), e, e, e, e, Cg(), gP() (+29 more)

### Community 13 - "z"
Cohesion: 0.07
Nodes (38): attributes(), bl(), bu(), createDecorationPlugin(), d0(), dispatchTransaction(), dn(), eu() (+30 more)

### Community 14 - "layout"
Cohesion: 0.17
Nodes (18): breadcrumbs(), build(), calendar_widget(), crumbs_html(), gm_feed(), home_url(), is_news(), lang_switch() (+10 more)

### Community 15 - "Ke"
Cohesion: 0.09
Nodes (44): create(), Ye, be(), bf(), bp(), Do(), Ed(), er() (+36 more)

### Community 16 - "steps"
Cohesion: 0.11
Nodes (17): runs-on, steps, CI, jobs, build, name, on, pull_request (+9 more)

### Community 17 - "se"
Cohesion: 0.07
Nodes (41): ah(), an(), dc(), dh(), Do(), Es(), Et(), $f() (+33 more)

### Community 18 - "import_wp.py"
Cohesion: 0.21
Nodes (12): expand_acronym(), get_all(), get_json(), lead_image(), main(), make_url_map(), page_body(), _self_test() (+4 more)

### Community 19 - "ho"
Cohesion: 0.10
Nodes (8): Hn, ho, Id(), Ld(), mo(), Pd(), Rd(), Ze

### Community 20 - "_auth.mjs"
Cohesion: 0.07
Nodes (36): ac, afterReset, alert(), auth, hasPassword(), HERE_CMM, LOC, mail() (+28 more)

### Community 21 - "i"
Cohesion: 0.09
Nodes (38): Bl(), Ci(), de(), df(), Di(), Dy(), _e(), Ei() (+30 more)

### Community 22 - "_mail.js"
Cohesion: 0.13
Nodes (12): brandOf(), button(), esc(), frame(), L, ORIGIN, OWN, API (+4 more)

### Community 23 - "F"
Cohesion: 0.07
Nodes (36): addProseMirrorPlugins(), applyChangedRangesRecompute(), bg(), buildFullSet(), buildMergedSet(), cg(), ck(), createPlugin() (+28 more)

### Community 24 - "news.test.js"
Cohesion: 0.09
Nodes (11): CODE, crypto, OPEN, S, crypto, assert, commits, existing (+3 more)

### Community 25 - "build.py"
Cohesion: 0.10
Nodes (10): _fix(), _index(), load_news(), load_pages(), media_refs(), page_title(), pinned_html(), read_doc() (+2 more)

### Community 26 - "ue"
Cohesion: 0.06
Nodes (12): cut(), Ds, i(), hc(), mc(), Nn(), nt, pc() (+4 more)

### Community 27 - "check.py"
Cohesion: 0.18
Nodes (4): main(), Page, redirect_sources(), resolves()

### Community 28 - "vercel.json"
Cohesion: 0.17
Nodes (11): buildCommand, cleanUrls, crons, framework, headers, installCommand, outputDirectory, redirects (+3 more)

### Community 29 - "Sn"
Cohesion: 0.09
Nodes (5): cr, resolve(), resolveNoCache(), Sn, yd

### Community 30 - "render_page"
Cohesion: 0.40
Nodes (5): contact_card(), _descendants(), render_page(), side_nav(), walk()

### Community 31 - "Product"
Cohesion: 0.20
Nodes (9): Accessibility and inclusion, Capabilities and constraints, Operating context, Platform, Product, Product principles, Product purpose, Stack (+1 more)

### Community 32 - "Publishing (news, notices, galleries)"
Cohesion: 0.22
Nodes (8): Daily rebuild (scheduled posts), Environment variables, Publishing (news, notices, galleries), Security, Testing, The GitHub token: least privilege, What can be published, Who can do what

### Community 33 - "QA report"
Cohesion: 0.22
Nodes (8): Automated checks (`check.py`, runs in CI), Browser check (Chromium, Playwright), Builds, External links, Not tested, Open items, QA report, Tests

### Community 34 - "re"
Cohesion: 0.26
Nodes (4): line(), text_right(), line(), main()

### Community 36 - "Deployment"
Cohesion: 0.25
Nodes (7): Build, Calendar and the CSP, Canonical host and the current certificate fault, Deployment, Hosting, Launch checklist, nginx translation

### Community 37 - "map.js"
Cohesion: 0.23
Nodes (9): CRC, crc(), crypto, decode(), encode(), render(), sign(), signed() (+1 more)

### Community 38 - "KS"
Cohesion: 0.06
Nodes (29): Be, am(), Cc(), ci(), cm(), cv(), dl(), dm() (+21 more)

### Community 39 - "b"
Cohesion: 0.07
Nodes (8): b, fm(), Fn(), ia(), $m(), na(), ra(), ta()

### Community 40 - "site.js"
Cohesion: 0.48
Nodes (6): go(), load(), pause(), restart(), watch(), watchWidgets()

### Community 41 - "_perms.js"
Cohesion: 0.09
Nodes (33): loadAuth(), session(), ALL, CMM, fromLegacy(), has(), landing(), legacyOf() (+25 more)

### Community 42 - "P"
Cohesion: 0.09
Nodes (12): Ji, kh(), Ls(), mr(), nl(), Oc(), P, Qe() (+4 more)

### Community 43 - "lockup"
Cohesion: 0.33
Nodes (4): lockup(), Asset manifest and replacement list, Photographs: consent, Posters and documents (`DOC-*`)

### Community 44 - "Brand compliance report"
Cohesion: 0.33
Nodes (5): Brand compliance report, Checklist, Open approvals (for the Grand Magistry, the Grand Priory or the client), The compliant form ("Directions" lockup, CoA pp. 53–56 and 60), The old logo: not compliant, not used

### Community 45 - "Content inventory"
Cohesion: 0.25
Nodes (7): privacy_html(), Content inventory, For the editorial review, Pages, Posts (42), What the import changed, Withdrawn

### Community 46 - "Česká maltézská mládež"
Cohesion: 0.33
Nodes (5): Commands, Documentation, Editorial workflow, Where things are, Česká maltézská mládež

### Community 47 - "constructor"
Cohesion: 0.07
Nodes (31): applyInitialSize(), constructor(), createCommandManager(), createContainer(), createDoc(), createExtensionManager(), createSchema(), createView() (+23 more)

### Community 48 - "Vs"
Cohesion: 0.10
Nodes (35): getHTML(), Ht(), Lt, $s(), We, br(), bt(), Ct() (+27 more)

### Community 49 - "serve"
Cohesion: 0.67
Nodes (4): serve(), do_GET(), end_headers(), guess_type()

### Community 50 - "r"
Cohesion: 0.18
Nodes (34): Pg(), af(), ap(), cf(), es(), hu(), lf(), Lg() (+26 more)

### Community 56 - "bt"
Cohesion: 0.07
Nodes (10): Ad(), bt, s(), t(), co(), r(), fa(), Sd (+2 more)

### Community 57 - "Wy"
Cohesion: 0.11
Nodes (30): qy(), Wy(), Ae(), f(), He(), Le(), Ne, Ve() (+22 more)

### Community 58 - "G"
Cohesion: 0.08
Nodes (7): dr(), G, Hd(), Re, vd(), ve, yt

### Community 59 - "ow"
Cohesion: 0.10
Nodes (29): za(), as(), ca(), ea(), Ef(), fs(), Ft(), Hn() (+21 more)

### Community 60 - "op"
Cohesion: 0.11
Nodes (29): Ay(), bg(), Cs(), cu(), cw(), du(), fo(), Gn() (+21 more)

### Community 61 - "s"
Cohesion: 0.10
Nodes (23): ea(), Ed(), r(), s(), t(), Ot, Yd(), Zl() (+15 more)

### Community 62 - "Gr"
Cohesion: 0.08
Nodes (15): allowedMarks(), allowsMarks(), allowsMarkType(), checkContent(), computeAttrs(), createAndFill(), createChecked(), Gr (+7 more)

### Community 63 - "cf"
Cohesion: 0.11
Nodes (3): cf, of(), sf()

### Community 64 - "dp"
Cohesion: 0.17
Nodes (24): ba(), Bt(), cp(), dp(), ep(), Et(), Fa(), fw() (+16 more)

### Community 65 - "auth.test.js"
Cohesion: 0.11
Nodes (14): askLink(), assert, Browser, { Client }, CMM, crypto, editor(), gone() (+6 more)

### Community 66 - "Q"
Cohesion: 0.10
Nodes (17): Af(), Ci(), Cp(), dl(), Ef(), fr(), gd(), lm() (+9 more)

### Community 67 - "tt"
Cohesion: 0.11
Nodes (7): ac, cc(), eh(), Ho(), rh(), th(), tt

### Community 69 - "sprava.test.js"
Cohesion: 0.11
Nodes (12): assert, crypto, DIR, fs, main, path, ROOT, { test } (+4 more)

### Community 70 - "ms"
Cohesion: 0.14
Nodes (21): br(), Jg, $p(), Xi(), zp(), Je, q, cn() (+13 more)

### Community 71 - "ye"
Cohesion: 0.11
Nodes (5): $d(), Fd(), ko(), ye, zi

### Community 73 - "ur"
Cohesion: 0.11
Nodes (8): eq(), er, hasMarkup(), lr(), oo, sameMarkup(), textContent(), ur

### Community 74 - "$h"
Cohesion: 0.14
Nodes (19): $h(), po(), a0(), ar(), c0(), dh(), EE(), el() (+11 more)

### Community 75 - "Bn"
Cohesion: 0.12
Nodes (20): $0(), au(), b0(), Bn(), c0(), eg(), f0(), Hs() (+12 more)

### Community 76 - ".updateStateInner"
Cohesion: 0.15
Nodes (11): al(), bi(), Ch, ll(), Mh(), ol(), op(), Rs() (+3 more)

### Community 77 - "Qf"
Cohesion: 0.16
Nodes (3): hr(), lc, Qf

### Community 78 - "C"
Cohesion: 0.11
Nodes (7): C, gs(), Jy(), oa(), Ou(), sa(), Ud()

### Community 79 - "saving.test.js"
Cohesion: 0.20
Nodes (14): assert, at(), call(), doc(), ev(), event(), events(), everyOrder() (+6 more)

### Community 80 - "ef"
Cohesion: 0.21
Nodes (7): ef, en(), hi(), So(), tf(), tn(), xo()

### Community 81 - "mh"
Cohesion: 0.15
Nodes (8): bc(), bh(), Df(), ec(), kc(), mh, yh(), av()

### Community 82 - "Kt"
Cohesion: 0.12
Nodes (17): _c(), ep(), Ge(), If(), jp(), Kt(), Os(), qc() (+9 more)

### Community 83 - "p"
Cohesion: 0.17
Nodes (18): A(), Ao(), ce(), eu(), Fe(), jp(), kp(), Lo() (+10 more)

### Community 84 - "ca"
Cohesion: 0.19
Nodes (17): aa(), ao(), ar(), bn, ca(), Cd(), da(), Di() (+9 more)

### Community 85 - "W"
Cohesion: 0.15
Nodes (7): ak(), lk(), replace(), slice(), W, Zn(), Zs

### Community 86 - "t"
Cohesion: 0.15
Nodes (17): Ce(), De(), $e(), je(), t(), G(), Ir(), je() (+9 more)

### Community 87 - "Ct"
Cohesion: 0.22
Nodes (4): Ct, go(), has(), Vn()

### Community 88 - "et"
Cohesion: 0.12
Nodes (3): et, ji(), Xf

### Community 89 - "M"
Cohesion: 0.13
Nodes (4): ip(), M, Qr, tg()

### Community 90 - "NP"
Cohesion: 0.17
Nodes (16): yc(), Zh(), aP(), EP(), jg(), jP(), jr(), mc() (+8 more)

### Community 91 - "T"
Cohesion: 0.17
Nodes (8): As(), cn(), fo(), Mn(), Ns(), T(), uc(), Yf()

### Community 93 - "lo"
Cohesion: 0.18
Nodes (14): check(), endIndex(), get(), Le(), lo(), render(), startIndex(), toFormattedHref() (+6 more)

### Community 94 - "o"
Cohesion: 0.13
Nodes (15): vc(), vk(), wk(), l, Bh(), Ck(), Ik(), nS() (+7 more)

### Community 95 - "j"
Cohesion: 0.15
Nodes (5): j, qd(), rf(), va(), ys()

### Community 96 - "mf"
Cohesion: 0.15
Nodes (14): Cs(), hp(), ir(), je(), Ka(), Lc(), mf(), mp() (+6 more)

### Community 98 - "Ce"
Cohesion: 0.23
Nodes (3): Ce, Ee, kp()

### Community 99 - "ke"
Cohesion: 0.19
Nodes (4): dm(), ey(), ke, Nt()

### Community 100 - "ue"
Cohesion: 0.20
Nodes (4): ue(), D(), ee(), g()

### Community 101 - "pk"
Cohesion: 0.17
Nodes (7): a, e, t, e, cP(), Wh(), e

### Community 102 - "ju"
Cohesion: 0.15
Nodes (13): E0(), ju, M0(), N0(), pu(), qr(), T0(), v0() (+5 more)

### Community 104 - "wx"
Cohesion: 0.35
Nodes (13): wx(), A(), E(), ee(), i(), j(), l(), le() (+5 more)

### Community 105 - "home_feature"
Cohesion: 0.17
Nodes (8): event_slug(), event_when(), events_list(), home_feature(), page_for(), plain(), section_children_html(), short_date()

### Community 108 - "render_article"
Cohesion: 0.20
Nodes (9): enhance_body(), fix_img(), fmt_date(), gallery_html(), gallery_posts(), image_size(), img(), photos_of() (+1 more)

### Community 111 - "Lh"
Cohesion: 0.36
Nodes (4): el(), Lh, tl(), Zo()

### Community 113 - "bc"
Cohesion: 0.31
Nodes (11): bc(), A(), j(), k(), N(), O(), P(), S() (+3 more)

### Community 114 - "Sanitiser"
Cohesion: 0.20
Nodes (4): _iframe_label(), url_map(), sanitise(), Sanitiser

### Community 115 - ".near"
Cohesion: 0.29
Nodes (5): My, Ue(), vo(), Wi(), Wo()

### Community 117 - "ty"
Cohesion: 0.29
Nodes (8): buildProps(), can(), chain(), commands(), createCan(), createChain(), ni(), ty

### Community 118 - "qu"
Cohesion: 0.36
Nodes (8): Gu(), isEmpty(), Ln(), qu(), xk(), Xu(), Yu(), Xu()

### Community 119 - "dt"
Cohesion: 0.32
Nodes (7): Ac(), dt, MS(), nv(), rk(), tv(), wk()

### Community 121 - "qo"
Cohesion: 0.29
Nodes (3): gh(), pe, qo()

### Community 123 - "constructor"
Cohesion: 0.43
Nodes (7): constructor(), createEditor(), getInitialEditor(), onRender(), refreshEditorInstance(), scheduleDestroy(), setEditor()

### Community 124 - "New implementation"
Cohesion: 0.50
Nodes (3): Live site (cmm.maltezskyrad.cz, WordPress): findings, New implementation, Security and privacy audit

### Community 125 - "Media"
Cohesion: 0.38
Nodes (3): download(), Media, _norm()

### Community 126 - "me"
Cohesion: 0.33
Nodes (6): Bd(), Ke(), me(), tr(), zd(), t()

### Community 128 - "un"
Cohesion: 0.40
Nodes (5): injectCSS(), un(), Ig, Og, __vite__mapDeps()

### Community 129 - "configure"
Cohesion: 0.50
Nodes (3): configure(), extend(), mu()

## Knowledge Gaps
- **21 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Sx()` connect `Sx` to `dp`, `IyLSoXmG.js`, `BCNxiDl_.js`, `wx`, `Bn`, `z`, `Ke`, `constructor`, `r`, `p`, `i`, `Wy`, `ow`, `op`, `s`?**
  _High betweenness centrality (0.117) - this node is a cross-community bridge._
- **Are the 27 inferred relationships involving `Sx()` (e.g. with `A()` and `Bt()`) actually correct?**
  _`Sx()` has 27 INFERRED edges - model-reasoned connections that need verification._
- **Should `news.js` be split into smaller, more focused modules?**
  _Cohesion score 0.09155844155844156 - nodes in this community are weakly interconnected._
- **Why does `$` connect `$` to `IyLSoXmG.js`, `BCNxiDl_.js`, `D1f_tI3r.js`, `CEuvkjzV.js`, `r`, `o`?**
  _High betweenness centrality (0.021) - this node is a cross-community bridge._
- **Are the 31 inferred relationships involving `e()` (e.g. with `co()` and `cu()`) actually correct?**
  _`e()` has 31 INFERRED edges - model-reasoned connections that need verification._
- **Should `apRGIybp.js` be split into smaller, more focused modules?**
  _Cohesion score 0.011895605804235246 - nodes in this community are weakly interconnected._
- **Why does `C` connect `C` to `mf`, `apRGIybp.js`, `Q`, `.fromReplace`, `bs`, `CEuvkjzV.js`, `e`, `X`, `E`, `ef`, `se`, `ca`, `W`, `F`, `cf`, `Gr`, `j`?**
  _High betweenness centrality (0.020) - this node is a cross-community bridge._