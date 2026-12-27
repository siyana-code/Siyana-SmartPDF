# Siyana SmartPDF: analysis and plan

Status: Phase 0 in progress, 26 December 2026. See the [Phase 0 results](PHASE-0.md).

## 1. Verdict

Build it, but not as "another merge, split and compress site".

- **Technically it fits well.** Everything in the first version can run in the browser. There is no backend, no paid API and no per-user cost.
- **Commercially the generic version is weak.** The category is dominated by very large sites, and private in-browser toolkits are already common.
- **The version worth building** solves one specific job: *"This portal rejected my PDF. Make it acceptable."*

Treat it as a low-cost product with uncertain income, not as a dependable earner.

## 2. Check against your criteria

| Criterion | Result | Why |
| --- | --- | --- |
| Solo developer, small budget | Pass | Static site using existing open-source PDF libraries |
| Genuine, recurring problem | Pass | People repeatedly need to fix PDFs for forms, jobs and offices |
| Free MVP that can grow | Pass | Each tool ships independently |
| No expensive APIs or data | Pass | Files are processed on the user's device |
| Web, mobile or both | Pass | Web first, installable web app later |
| International traffic | Possible | Demand is global, but so is the competition |
| siyanacode.tech as brand | Pass, with work | See the AdSense and trust sections |
| Earns through AdSense | **Uncertain** | Needs substantial traffic and Google's approval |

## 3. What the market looks like

- Semrush estimated about 217 million visits to iLovePDF in December 2025, and about 35 million to Smallpdf in June 2026. A new site will not outrank them for "merge PDF". [1][2]
- "Files never leave your browser" is not unique. BentoPDF, PDFoss and many others already offer it. Privacy is a reason to trust the product, not enough reason to find it. [3]
- Even "compress PDF to 200KB" is contested. Adobe has separate pages for 100, 150, 200, 300 and 400 KB. [4]

### Proposed position

> **Get your PDF accepted.** Enter the portal's rules. SmartPDF combines, resizes, compresses and checks the file, without uploading it.

Competitors mostly offer separate tools, so the user has to work out the sequence. Here the user states the requirement and gets one file plus a pass/fail checklist:

- Maximum file size, such as 200 KB, 500 KB or 2 MB
- One combined file, in the right order
- Page size and orientation
- Page count
- File name rules

This is also what makes "Smart" honest without using AI.

**This is a hypothesis.** I found evidence of demand for size targets, but not search volumes or proof that people want the full checklist. Phase 0 tests it.

Primary users: students, job applicants, and people submitting visa, scholarship or government forms, often from a phone.

## 4. First version

| Feature | In the first version | Notes |
| --- | --- | --- |
| Prepare for submission | Yes, the main feature | The guided flow described above |
| Compress to a target size | Yes | The hardest part; see below |
| Merge and reorder | Yes | |
| Split and extract pages | Yes | |
| Rotate and delete pages | Yes | |
| JPG/PNG to PDF | Yes | Useful for phone photos of documents |
| PDF to JPG/PNG | Yes | |
| Word/Excel conversion | **No** | Good results in the browser are difficult; poor ones damage trust |
| OCR | Later | Large downloads and slow on phones |
| Edit text, legal e-signatures | No | Each is a product of its own |
| Accounts, cloud storage | No | Conflicts with the brand and adds cost |

### Compression needs honest limits

1. Recompress and downscale images inside the PDF, keeping text selectable.
2. For scans that still miss the target, offer black and white, which keeps text sharper in a smaller file. Warn that colour and shading are lost.
3. For files without images to shrink, offer to turn pages into images. State clearly that text will no longer be selectable or searchable.
4. If it still cannot be met legibly, say so and suggest splitting. Never return an unreadable file as a success.

## 5. Technical design

| Area | Choice | Reason |
| --- | --- | --- |
| Site | Astro + TypeScript | Mostly static pages, with scripts only where needed |
| Hosting | Cloudflare Workers static assets | Static requests are free and unlimited; 25 MiB limit per file [5] |
| Edit PDFs | `@cantoo/pdf-lib` (MIT) | Maintained; the original `pdf-lib` was last updated in 2022 |
| Preview/render | `pdfjs-dist` (Apache-2.0) | Actively maintained |
| Structure optimisation | `@neslinesli93/qpdf-wasm` (ISC) | Updated November 2026; needs a trial first |
| Heavy work | Web Workers | Keeps the page responsive |
| Tests | Vitest + Playwright | Includes a set of awkward sample PDFs |

- **Why not Next.js on Vercel, like the main site?** Vercel's Hobby plan is for non-commercial use only, which does not suit a site that shows ads. [6]
- **Avoid MuPDF for now.** It is strong, but AGPL or commercially licensed, which would limit an MIT project. [7]
- **Copy ideas, not code, from BentoPDF.** It is AGPL-3.0. [3]

### Making the privacy claim verifiable

The brand promises "no account, no server, no telemetry". Ad scripts conflict with that, and a script running in the same page as a user's document could technically read it.

Proposed design:

- Ads and guides live on `pdf.siyanacode.tech`.
- The PDF workspace runs in a frame on a **separate origin**, which browsers prevent the ad scripts from reading.
- The workspace has a strict security policy allowing connections only to its own static files. It contains no ads, analytics or third-party scripts.
- An automated test fails if processing a file sends any document data over the network.

**Phase 0 correction:** a malicious outer-page script can replace the workspace with a fake one, so do not claim that ads "cannot access your document" on a page that carries ads. The recommendation is now to keep ads off the page where files are chosen. Do not claim "no tracking" on pages with ads.

Test this frame on iPhone and Android early: file selection, downloads and memory use could force a different layout.

## 6. AdSense

### Two obstacles

**Approval covers the root domain.** AdSense accepts `siyanacode.tech` as a site, not `pdf.siyanacode.tech` separately. [8] In practice, the current one-page portfolio is likely to matter in the review. `siyanacode.tech/ads.txt` also currently returns a normal web page instead of an ads file.

**Tools alone may be judged thin.** Google does not allow its ads on screens with no publisher content or low-value content. [9] A tool-site owner was told in Google's community forum that tools with brief descriptions fell short. [10]

### Response

- Launch without ads. Apply only once there is useful content and real traffic.
- Write a small number of tested guides, for example "Why a scanned PDF is so large", rather than hundreds of near-identical size pages.
- Add About, Contact, Privacy and Terms pages.
- Keep ads away from file and download buttons, and off error and completion screens.
- Use a Google-certified consent tool for visitors from the EEA, UK and Switzerland. [11]
- Before placing ad code on the main site, check its Vercel plan.

### What it could earn

Illustrative arithmetic, not a forecast. RPM means revenue per 1,000 page views. Published estimates vary widely: one source gives $1–3 for India and $20–50 for the US. [12] The $5 column is an assumed mixed audience.

| Page views per month | At $1 RPM | At $3 RPM | At $5 RPM |
| ---: | ---: | ---: | ---: |
| 10,000 | $10 | $30 | $50 |
| 50,000 | $50 | $150 | $250 |
| 200,000 | $200 | $600 | $1,000 |

The students-and-forms audience probably sits toward the lower end, so plan with $1–3. If ads disappoint, alternatives are donations, a one-time paid offline app, or an embeddable checker for organisations that receive PDFs.

## 7. Roadmap

Each phase has a gate. Do not start the next until it passes.

| Phase | Work | Gate |
| --- | --- | --- |
| **0. Prove it** | Check search demand; collect 20 real portal requirements; prototype compression and the isolated frame | At least 8 of 10 suitable scanned files reach their target and stay legible; works on a mid-range Android phone and an iPhone |
| **1. Core** | Prepare for submission, compress, merge, image to PDF | Five people complete a real task without help |
| **2. Launch** | Split, rotate, PDF to image; guides; legal pages; accessibility; Search Console | All tools tested on phone and desktop; pages indexed |
| **3. Learn** | Improve pages that get search impressions; fix failures | Search impressions and repeat visits are growing |
| **4. Monetise** | Prepare root domain; apply to AdSense; add consent and ads | Approved, with no loss in task completion |
| **5. Expand** | Installable offline app, Sinhala and Tamil, then OCR | Existing traffic justifies each addition |

**Stop or change direction** if Phase 0 compression fails, or if there are still almost no non-brand search impressions six months after launch.

Measure with Search Console and cookie-free page counts. Never record file names, contents or document details.

## 8. Main risks

| Risk | Likelihood | Response |
| --- | --- | --- |
| Little search traffic | High | Narrow position; launch cheaply; use the stop rule |
| AdSense rejection | Medium to high | Useful content first; product must be worthwhile without ads |
| Phones run out of memory | Medium | Set file limits, process page by page, warn early |
| Poor compression quality | Medium | Preview before download; test on real scans |
| Ads weaken trust | Medium | Separate origin, precise wording, few placements |
| Damaged or unusual PDFs | High | Clear errors; never alter the original file |

## 9. Repository and brand

- Repository: `siyana-code/Siyana-SmartPDF`, matching names such as `Siyana-Markdown-Viewer`. The name is not in use publicly.
- Licence: MIT, matching the studio's other projects.
- Address: `pdf.siyanacode.tech`. It has no DNS record yet.
- Design: existing palette, Fraunces and Inter. The light theme's muted text (`#8A8378` on `#F5F3F0`) has a contrast of roughly 3.4:1, below the 4.5:1 accessibility minimum for body text, so darken it here.

Git needs a `safe.directory` exception for this folder, because drive F: does not record file ownership.

## 10. Decisions for you

1. **Position:** "Get your PDF accepted" (recommended), or a general toolkit?
2. **Ads:** accept ads on guide pages only (recommended after Phase 0), accept them beside the workspace, or stay ad-free and use donations?
3. **Repository visibility:** public (recommended; it matches the studio's promise), or private until launch? Public would include this plan.

## Sources

Traffic and revenue figures are third-party estimates. Forum posts are not Google policy. Library versions and licences were checked in the npm registry on 26 December 2026.

1. [Semrush: iLovePDF](https://www.semrush.com/website/ilovepdf.com/overview/)
2. [Semrush: Smallpdf](https://www.semrush.com/website/smallpdf.com/overview/)
3. [It's FOSS: BentoPDF](https://itsfoss.com/bentopdf/), [PDFoss](https://github.com/Er4nant/pdfoss)
4. [Adobe: compress PDF to 200KB](https://www.adobe.com/in/acrobat/online/compress-pdf-200kb.html)
5. [Cloudflare: static asset billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/), [limits](https://developers.cloudflare.com/workers/platform/limits/)
6. [Vercel: Hobby plan](https://vercel.com/docs/accounts/plans/hobby), [fair use](https://vercel.com/docs/v2/platform/fair-use-policy)
7. [MuPDF licence](https://mupdf.readthedocs.io/en/1.27.0/license.html)
8. [AdSense: site management](https://support.google.com/adsense/answer/12170421?hl=en)
9. [Google: ads on screens without publisher content](https://support.google.com/publisherpolicies/answer/11112688?hl=en)
10. [AdSense community: tool site denied](https://support.google.com/adsense/thread/128071230/my-free-tool-website-is-always-denied-for-adsense-i-am-wondering-if-you-can-review-the-site-with-me?hl=en)
11. [AdSense: consent requirements](https://support.google.com/adsense/answer/13554116?hl=en)
12. [Ranktracker: RPM in high- and low-income regions](https://www.ranktracker.com/blog/comparing-adsense-rpm-in-high-income-vs-low-income-regions/)
