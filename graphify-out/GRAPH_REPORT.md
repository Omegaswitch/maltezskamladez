# Graph Report - newscmm  (2026-12-26)

## Corpus Check
- 74 files · ~160,053 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 20 file(s) not represented in the graph (top: .woff2 16, (none) 2, .ico 1)

## Summary
- 2990 nodes · 6937 edges · 128 communities (107 shown, 21 thin omitted)
- Extraction: 91% EXTRACTED · 9% INFERRED · 0% AMBIGUOUS · INFERRED: 613 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `a3233231`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- news.js
- BlsU81zz.js
- kKUpYcq0.js
- $
- Module
- $
- Ex
- Dr
- BybPpNYa.js
- e
- Components
- P
- ho
- cc7QFNWM.js
- build.py
- z
- steps
- X
- import_wp.py
- AP
- _auth.mjs
- .create
- _mail.js
- F
- news.test.js
- load_news
- Sn
- check.py
- vercel.json
- pt
- render_page
- Product
- Publishing (news, notices, galleries)
- QA report
- re
- make_og.py
- Deployment
- map.js
- b
- i
- site.js
- _perms.js
- C
- lockup
- Brand compliance report
- Content inventory
- Česká maltézská mládež
- p
- He
- serve
- In
- Wy
- localized_nav
- CLAUDE.md
- _existing
- constructor
- Q
- Gr
- r
- T
- rs
- .create
- s
- lw
- auth.test.js
- Dc
- bs
- cf
- sprava.test.js
- Bn
- G
- ye
- ur
- Qf
- bt
- lo
- J
- ef
- saving.test.js
- os
- ke
- M
- mh
- W
- et
- Sn
- wn
- fc
- .updateStateInner
- se
- Ce
- ue
- Sx
- ca
- .parse
- E
- R
- ok
- ft
- ue
- pk
- Dn
- .near
- .flush
- oc
- yt
- nt
- ve
- Zr
- cw
- Lc
- xh
- .map
- ss
- qu
- .updateChildren
- .update
- _s
- s
- constructor
- K
- pr
- xk
- New implementation
- ec
- Ac

## God Nodes (most connected - your core abstractions)
1. `Ex()` - 277 edges
2. `$` - 97 edges
3. `e()` - 75 edges
4. `$` - 59 edges
5. `Module()` - 52 edges
6. `i()` - 47 edges
7. `C` - 43 edges
8. `se()` - 43 edges
9. `rs()` - 42 edges
10. `lw()` - 42 edges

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

## Communities (128 total, 21 thin omitted)

### Community 0 - "news.js"
Cohesion: 0.09
Nodes (49): ALLOWED, auditEntry(), CATEGORIES, changed(), configured(), contentsPath(), crypto, dropBlocks() (+41 more)

### Community 1 - "BlsU81zz.js"
Cohesion: 0.01
Nodes (106): addToSet(), af, am(), at(), attachHandles(), ay(), Ay, B0 (+98 more)

### Community 2 - "kKUpYcq0.js"
Cohesion: 0.02
Nodes (95): N, qe(), after(), ag(), Ah(), al, at(), av() (+87 more)

### Community 3 - "$"
Cohesion: 0.04
Nodes (59): ce(), fe, ie, oe(), Q(), se(), k(), A() (+51 more)

### Community 4 - "Module"
Cohesion: 0.06
Nodes (34): Module(), a(), Aa(), bb(), c(), cc(), a(), d() (+26 more)

### Community 5 - "$"
Cohesion: 0.03
Nodes (74): $, _1, A, a1, ae, b, b1, Be (+66 more)

### Community 6 - "Ex"
Cohesion: 0.06
Nodes (60): Ex(), ad(), Bd(), bi(), cs(), $d(), da(), de() (+52 more)

### Community 7 - "Dr"
Cohesion: 0.08
Nodes (62): $h(), hr(), a0(), ar(), bh(), c0(), cn(), Co() (+54 more)

### Community 8 - "BybPpNYa.js"
Cohesion: 0.08
Nodes (58): W(), isActive(), yc(), A(), Be, _e(), ee(), H() (+50 more)

### Community 9 - "e"
Cohesion: 0.04
Nodes (56): Bp(), _c(), cg(), configure(), Cs(), e(), em(), extend() (+48 more)

### Community 10 - "Components"
Cohesion: 0.07
Nodes (27): Buttons, Calendar block, Colors, Components, Content-status bar (preview only), Content-status (preview only), Design System: Česká maltézská mládež, Do: (+19 more)

### Community 11 - "P"
Cohesion: 0.07
Nodes (18): el(), Ga(), Ji, kh(), Lh, Ls(), mr(), nl() (+10 more)

### Community 12 - "ho"
Cohesion: 0.08
Nodes (13): bm(), Hn, ho, Id(), Ld(), mo(), Pd(), po() (+5 more)

### Community 13 - "cc7QFNWM.js"
Cohesion: 0.05
Nodes (39): Fk, getHTML(), $s(), ae, as(), As, componentDidMount(), componentDidUpdate() (+31 more)

### Community 14 - "build.py"
Cohesion: 0.08
Nodes (34): breadcrumbs(), build(), calendar_widget(), crumbs_html(), event_slug(), event_when(), events_list(), fmt_date() (+26 more)

### Community 15 - "z"
Cohesion: 0.07
Nodes (39): attributes(), bl(), bu(), createDecorationPlugin(), dispatchTransaction(), dn(), eu(), Fs() (+31 more)

### Community 16 - "steps"
Cohesion: 0.11
Nodes (17): runs-on, steps, CI, jobs, build, name, on, pull_request (+9 more)

### Community 17 - "X"
Cohesion: 0.06
Nodes (43): ag(), Bs(), cm(), d0(), dt(), fg(), $g(), getAttributes() (+35 more)

### Community 18 - "import_wp.py"
Cohesion: 0.10
Nodes (19): download(), expand_acronym(), get_all(), get_json(), _iframe_label(), lead_image(), main(), make_url_map() (+11 more)

### Community 19 - "AP"
Cohesion: 0.09
Nodes (39): cl(), dg(), vc(), wc(), Wn(), de(), R, Al() (+31 more)

### Community 20 - "_auth.mjs"
Cohesion: 0.07
Nodes (36): ac, afterReset, alert(), auth, hasPassword(), HERE_CMM, LOC, mail() (+28 more)

### Community 21 - ".create"
Cohesion: 0.07
Nodes (37): $a(), ah(), Ba(), bf(), bo(), Cf(), cu(), ff() (+29 more)

### Community 22 - "_mail.js"
Cohesion: 0.09
Nodes (16): brandOf(), button(), esc(), frame(), L, ORIGIN, OWN, notify() (+8 more)

### Community 23 - "F"
Cohesion: 0.07
Nodes (35): addProseMirrorPlugins(), applyChangedRangesRecompute(), bg(), buildFullSet(), buildMergedSet(), buildProps(), can(), chain() (+27 more)

### Community 24 - "news.test.js"
Cohesion: 0.09
Nodes (11): CODE, crypto, OPEN, S, crypto, assert, commits, existing (+3 more)

### Community 25 - "load_news"
Cohesion: 0.20
Nodes (7): _fix(), load_news(), load_pages(), media_refs(), read_doc(), withheld_media(), withhold_photos()

### Community 26 - "Sn"
Cohesion: 0.09
Nodes (5): cr, resolve(), resolveNoCache(), Sn, yd

### Community 27 - "check.py"
Cohesion: 0.18
Nodes (4): main(), Page, redirect_sources(), resolves()

### Community 28 - "vercel.json"
Cohesion: 0.17
Nodes (11): buildCommand, cleanUrls, crons, framework, headers, installCommand, outputDirectory, redirects (+3 more)

### Community 29 - "pt"
Cohesion: 0.08
Nodes (37): qn(), Zl(), Ye, af(), bf(), Bt(), cd(), du() (+29 more)

### Community 30 - "render_page"
Cohesion: 0.20
Nodes (9): contact_card(), _descendants(), enhance_body(), fix_img(), image_size(), img(), render_page(), side_nav() (+1 more)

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
Cohesion: 0.22
Nodes (4): line(), text_right(), line(), main()

### Community 36 - "Deployment"
Cohesion: 0.25
Nodes (7): Build, Calendar and the CSP, Canonical host and the current certificate fault, Deployment, Hosting, Launch checklist, nginx translation

### Community 37 - "map.js"
Cohesion: 0.23
Nodes (9): CRC, crc(), crypto, decode(), encode(), render(), sign(), signed() (+1 more)

### Community 38 - "b"
Cohesion: 0.07
Nodes (8): b, fm(), Fn(), ia(), $m(), na(), ra(), ta()

### Community 39 - "i"
Cohesion: 0.12
Nodes (36): _a(), Ba(), dp(), en(), er(), Ft(), Ha(), i() (+28 more)

### Community 40 - "site.js"
Cohesion: 0.39
Nodes (7): go(), load(), pause(), restart(), watch(), watchWidgets(), MS()

### Community 41 - "_perms.js"
Cohesion: 0.11
Nodes (29): loadAuth(), session(), ALL, CMM, fromLegacy(), has(), landing(), legacyOf() (+21 more)

### Community 42 - "C"
Cohesion: 0.07
Nodes (12): C, da(), j, oa(), qd(), rf(), sa(), sf() (+4 more)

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

### Community 47 - "p"
Cohesion: 0.10
Nodes (33): ao(), b(), bo(), t(), eu(), Fe(), gs(), he() (+25 more)

### Community 48 - "He"
Cohesion: 0.09
Nodes (10): Bd(), Ct, go(), has(), He, Ns(), tr(), Vn() (+2 more)

### Community 49 - "serve"
Cohesion: 0.67
Nodes (4): serve(), do_GET(), end_headers(), guess_type()

### Community 51 - "Wy"
Cohesion: 0.09
Nodes (28): qy(), Wy(), Ar(), Mr(), xt(), Ae(), je(), ht() (+20 more)

### Community 56 - "constructor"
Cohesion: 0.08
Nodes (27): applyAspectRatio(), applyConstraints(), applyInitialSize(), calculateNewDimensions(), constructor(), createCommandManager(), createContainer(), createDoc() (+19 more)

### Community 57 - "Q"
Cohesion: 0.08
Nodes (22): Af(), Ak, ao(), Cd(), Ci(), Cp(), dl(), Ef() (+14 more)

### Community 58 - "Gr"
Cohesion: 0.07
Nodes (19): allowedMarks(), allowsMarks(), allowsMarkType(), checkContent(), computeAttrs(), create(), createAndFill(), createChecked() (+11 more)

### Community 59 - "r"
Cohesion: 0.22
Nodes (28): Q0, Ef(), hu(), kf(), a(), ae(), E(), f() (+20 more)

### Community 60 - "T"
Cohesion: 0.11
Nodes (9): ac, As(), cn(), fo(), Mn(), T(), tt, uc() (+1 more)

### Community 61 - "rs"
Cohesion: 0.12
Nodes (27): Be(), bs(), Bt(), dr(), Ds(), dt(), ee(), Ft() (+19 more)

### Community 62 - ".create"
Cohesion: 0.08
Nodes (21): au(), c0(), ds(), dy(), eg(), gh(), Hs(), hy (+13 more)

### Community 63 - "s"
Cohesion: 0.15
Nodes (26): r(), t(), Aa(), ca(), cf(), dd(), ds(), ea() (+18 more)

### Community 64 - "lw"
Cohesion: 0.18
Nodes (26): aw(), Ct(), cu(), _e(), fu(), Ia(), ko(), Le() (+18 more)

### Community 65 - "auth.test.js"
Cohesion: 0.11
Nodes (14): askLink(), assert, Browser, { Client }, CMM, crypto, editor(), gone() (+6 more)

### Community 66 - "Dc"
Cohesion: 0.10
Nodes (4): Dc, jh(), An(), Th

### Community 69 - "sprava.test.js"
Cohesion: 0.10
Nodes (13): tableReady(), assert, crypto, DIR, fs, main, path, ROOT (+5 more)

### Community 70 - "Bn"
Cohesion: 0.11
Nodes (21): $0(), b0(), Bn(), E0(), f0(), Jr(), ju, M0() (+13 more)

### Community 71 - "G"
Cohesion: 0.10
Nodes (3): Cn, G, St

### Community 72 - "ye"
Cohesion: 0.11
Nodes (5): $d(), Fd(), ko(), ye, zi

### Community 73 - "ur"
Cohesion: 0.11
Nodes (8): eq(), er, hasMarkup(), lr(), oo, sameMarkup(), textContent(), ur

### Community 74 - "Qf"
Cohesion: 0.15
Nodes (3): hr(), lc, Qf

### Community 75 - "bt"
Cohesion: 0.11
Nodes (3): bt, s(), t()

### Community 76 - "lo"
Cohesion: 0.14
Nodes (17): check(), endIndex(), get(), Ht(), Le(), lo(), Oe(), render() (+9 more)

### Community 77 - "J"
Cohesion: 0.16
Nodes (17): Do(), Es(), gf(), $i(), ic(), J(), jf(), nc() (+9 more)

### Community 78 - "ef"
Cohesion: 0.23
Nodes (6): ef, en(), hi(), So(), tn(), xo()

### Community 79 - "saving.test.js"
Cohesion: 0.20
Nodes (14): assert, at(), call(), doc(), ev(), event(), events(), everyOrder() (+6 more)

### Community 80 - "os"
Cohesion: 0.15
Nodes (15): br(), $p(), Xi(), Gt(), os(), pr(), a(), x() (+7 more)

### Community 81 - "ke"
Cohesion: 0.15
Nodes (8): dm(), ey(), Gi(), isEmpty(), ke, Ln(), Nt(), ty

### Community 82 - "M"
Cohesion: 0.12
Nodes (4): ip(), M, Qr, tg()

### Community 83 - "mh"
Cohesion: 0.17
Nodes (7): bc(), bh(), Df(), kc(), mh, yh(), wh()

### Community 84 - "W"
Cohesion: 0.17
Nodes (6): dk(), slice(), W, Zn(), Zs, Et()

### Community 85 - "et"
Cohesion: 0.12
Nodes (3): et, ji(), Xf

### Community 86 - "Sn"
Cohesion: 0.20
Nodes (16): ap(), bp(), ce(), cp(), Fa(), Ga(), hw(), io() (+8 more)

### Community 88 - "fc"
Cohesion: 0.16
Nodes (12): an(), fc(), hc(), hh(), mc(), pc(), ph(), qh() (+4 more)

### Community 89 - ".updateStateInner"
Cohesion: 0.20
Nodes (7): al(), bi(), Ch, ll(), Mh(), ol(), op()

### Community 90 - "se"
Cohesion: 0.21
Nodes (13): dc(), Et(), $f(), ih(), Lf(), ms(), rc(), se() (+5 more)

### Community 91 - "Ce"
Cohesion: 0.23
Nodes (3): Ce, Ee, kp()

### Community 92 - "ue"
Cohesion: 0.17
Nodes (3): cut(), Ds, ue

### Community 93 - "Sx"
Cohesion: 0.36
Nodes (13): O, Cx(), Sx(), b(), C(), i(), j(), l() (+5 more)

### Community 94 - "ca"
Cohesion: 0.32
Nodes (12): aa(), ar(), bn, ca(), Di(), la(), md(), mt() (+4 more)

### Community 95 - ".parse"
Cohesion: 0.20
Nodes (7): Ad(), co(), r(), fa(), Sd, Td(), t()

### Community 96 - "E"
Cohesion: 0.23
Nodes (4): E, nh(), Os(), Ss

### Community 99 - "ft"
Cohesion: 0.20
Nodes (9): Xt(), Je, dl(), Ec(), ft(), gh(), ho(), kv() (+1 more)

### Community 100 - "ue"
Cohesion: 0.20
Nodes (5): ue(), D(), ee(), g(), z()

### Community 101 - "pk"
Cohesion: 0.18
Nodes (6): a, e, t, e, pk(), e

### Community 103 - ".near"
Cohesion: 0.25
Nodes (5): My, Ue(), vo(), Wi(), Wo()

### Community 106 - "yt"
Cohesion: 0.22
Nodes (3): dr(), Hd(), yt

### Community 108 - "ve"
Cohesion: 0.20
Nodes (4): gs(), Jy(), Ou(), ve

### Community 109 - "Zr"
Cohesion: 0.24
Nodes (10): $e(), ie(), kr(), Nr(), rr(), Sr(), wt(), X() (+2 more)

### Community 110 - "cw"
Cohesion: 0.20
Nodes (10): Ay(), Bl(), cw(), Gt(), gu(), Na(), Qd(), Xd() (+2 more)

### Community 111 - "Lc"
Cohesion: 0.38
Nodes (10): fv(), Lc(), b(), j(), k(), M(), N(), P() (+2 more)

### Community 112 - "xh"
Cohesion: 0.22
Nodes (9): ep(), Ge(), If(), rl(), xh(), Yo(), Zh(), Qh() (+1 more)

### Community 114 - "ss"
Cohesion: 0.42
Nodes (9): es(), js(), K(), le(), Ns(), O(), pe(), ss() (+1 more)

### Community 115 - "qu"
Cohesion: 0.32
Nodes (8): ak(), Gu(), lk(), qu(), xk(), Xu(), Yu(), Xu()

### Community 116 - ".updateChildren"
Cohesion: 0.25
Nodes (6): cc(), dh(), fh(), Ho(), Is(), rh()

### Community 117 - ".update"
Cohesion: 0.29
Nodes (6): eh(), Rs(), th(), Ui(), ul(), vh()

### Community 118 - "_s"
Cohesion: 0.36
Nodes (8): Jt(), ks(), q(), _s(), ws(), _0(), h(), p()

### Community 119 - "s"
Cohesion: 0.43
Nodes (7): Ed(), i(), r(), s(), t(), G(), ts()

### Community 120 - "constructor"
Cohesion: 0.43
Nodes (7): constructor(), createEditor(), getInitialEditor(), onRender(), refreshEditorInstance(), scheduleDestroy(), setEditor()

### Community 123 - "xk"
Cohesion: 0.40
Nodes (5): injectCSS(), Mg, Og, __vite__mapDeps(), xk()

### Community 124 - "New implementation"
Cohesion: 0.50
Nodes (3): Live site (cmm.maltezskyrad.cz, WordPress): findings, New implementation, Security and privacy audit

## Knowledge Gaps
- **21 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `R` connect `R` to `E`, `BlsU81zz.js`, `.near`, `cc7QFNWM.js`, `saving.test.js`, `He`, `ke`, `M`, `W`?**
  _High betweenness centrality (0.190) - this node is a cross-community bridge._
- **Are the 26 inferred relationships involving `Ex()` (e.g. with `_a()` and `cd()`) actually correct?**
  _`Ex()` has 26 INFERRED edges - model-reasoned connections that need verification._
- **Should `news.js` be split into smaller, more focused modules?**
  _Cohesion score 0.09084556254367575 - nodes in this community are weakly interconnected._
- **Why does `Ex()` connect `Ex` to `lw`, `kKUpYcq0.js`, `$`, `Dc`, `Bn`, `i`, `P`, `cw`, `p`, `os`, `pt`, `Wy`, `Sn`, `r`, `Sx`, `s`?**
  _High betweenness centrality (0.095) - this node is a cross-community bridge._
- **Are the 31 inferred relationships involving `e()` (e.g. with `co()` and `cu()`) actually correct?**
  _`e()` has 31 INFERRED edges - model-reasoned connections that need verification._
- **Should `BlsU81zz.js` be split into smaller, more focused modules?**
  _Cohesion score 0.012052792321116928 - nodes in this community are weakly interconnected._
- **Why does `Module()` connect `Module` to `news.test.js`, `_mail.js`?**
  _High betweenness centrality (0.043) - this node is a cross-community bridge._