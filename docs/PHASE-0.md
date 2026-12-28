# Phase 0 results

Status: **technical prototypes work; the gate is not fully passed.** 26 December 2026.

| Gate | Result |
| --- | --- |
| At least 8 of 10 scans reach their target and stay legible | **9 of 10** on synthetic scans; not yet tried on real ones |
| Works on a mid-range Android phone and an iPhone | **Android works** on a budget phone, though opening the saved file is not yet confirmed. iPhone not tested |
| Search demand checked | Not started |
| 20 real portal requirements collected | Not started |

## Compression

Ten generated A4 scans, with paper tint, shadow, tilt, blur and noise. Size targets were fixed before
the first measurement. "Words read" is the share of the page 1 words that OCR recovers after
compression; it was 99.7 to 100% before. A result counts as legible if it loses no more than 5 points.

| Sample | Pages | Before | Target | Result | Mode | Words read |
| --- | ---: | ---: | ---: | ---: | --- | ---: |
| Letter, 11 pt | 1 | 3,034 KB | 200 KB | 172 KB | Colour | 98.7% |
| Certificate with photo | 1 | 2,688 KB | 200 KB | 197 KB | Colour | 99.6% |
| Phone photo | 1 | 4,873 KB | 200 KB | 167 KB | Colour | 100% |
| Grey, lossless | 1 | 2,990 KB | 200 KB | 171 KB | Colour | 98.7% |
| **Small print, 8 pt** | 1 | 3,256 KB | 200 KB | 187 KB | Colour | **88.7%** (miss) |
| Form | 2 | 6,172 KB | 300 KB | 186 KB | Black and white | 100% |
| Transcript | 3 | 4,174 KB | 500 KB | 286 KB | Black and white | 100% |
| Bundle | 5 | 6,794 KB | 500 KB | 451 KB | Black and white | 100% |
| Bundle | 10 | 13,599 KB | 1,000 KB | 900 KB | Black and white | 100% |
| Dense and noisy, 9 pt | 2 | 8,050 KB | 200 KB | 137 KB | Black and white | 95.9% |

### What we learned

- **Colour alone was not enough.** In the first design, the 5-page, 10-page and dense samples missed
  their targets even at the lowest quality. All five multi-page samples now need black and white.
- **Black and white is the better tool for text.** On the small-print page, 200 dpi black and white
  took 101 KB with 99.9% of words read. A 100 dpi JPEG took 125 KB with 87.6%.
- **It must stay a choice.** Colour and shading are lost, and photos and stamps may become unusable.
  The workspace asks first and tells the user to check them.
- **Below about 9 pt, colour results need a warning.** The workspace now offers black and white when
  it has had to compress heavily.
- **Results depend on the browser.** The same letter needs 172 KB in Edge and 207 KB in WebKit. A
  bundled JPEG encoder would give the same result everywhere and is worth testing in Phase 1.

All 47 automated tests pass. Each file took about 3 to 35 seconds on a 4-core Windows PC running several
tests at once. Exact phone timings were not recorded.

### Limits of this evidence

- The scans are synthetic and in English. Real scans, handwriting, and Sinhala or Tamil may differ.
- OCR is a stand-in for a human reader, and only page 1 of each file was checked.
- CMYK, indexed, JPEG 2000, fax-encoded and already black-and-white images are left unchanged.
- Images are assumed to fill their page, so small images are compressed less than they could be.
- The planned qpdf trial was not done; the existing library was enough for these samples.

## Real phone: realme C30s, Android 12, Chrome

Tested on 28 December 2026 over HTTPS, with the outer page and workspace on separate addresses. All
three files were run with a 500 KB limit, and the bundle again with 1,000 KB.

| File | Phone | This PC, same limit |
| --- | ---: | ---: |
| Letter | 378 KB | 378 KB |
| Phone photo | 361 KB | 362 KB |
| 10-page bundle, smallest in colour | 1,690 KB | 1,690 KB |
| 10-page bundle, smallest in black and white | 604 KB | 604 KB |
| 10-page bundle, 1,000 KB limit | **901 KB** | 900 KB |

- **Long files work.** The phone processed the 10-page file twice in both modes without crashing, and
  met the 1,000 KB limit. It correctly refused 500 KB, because the smallest readable result was 604 KB.
- **Not yet confirmed:** that the downloaded file opens on the phone with all 10 pages readable,
  and exact timings.

The test found two problems, both now fixed with tests:

- The limit started at 500, so it was easy to use the wrong limit without noticing. It now starts empty.
- Android's wider file picker pushed the contents past the right-hand padding.

One is still open: when a file cannot meet the limit, the user gets a dead end. Phase 1 should offer
the closest result or split the file for them.

## Isolated workspace

Tested in Edge at desktop and phone size, and in WebKit at iPhone size.

| Check | Result |
| --- | --- |
| Script on the outer page tries to read the workspace or its storage | Blocked |
| Workspace tries to send data to another address (three methods) | Blocked |
| Any upload, request body or query string while processing a file | None |
| Choosing and downloading files inside the frame | Works |

### The limit that matters

**A malicious script on the outer page can remove the workspace and show a fake one.** A test
demonstrates this. Isolation stops ad code reading the real workspace; it does not make a page with
hostile ad code safe.

So the wording proposed in the plan, "ads cannot access your document", is too strong. Options:

1. **No ads on the page where files are chosen**, only on guides. The claim is then simple and true,
   but earns less.
2. **Ads beside the workspace**, with weaker wording such as "ads run separately from your document".

Option 1 fits the brand's promise better and is the recommendation.

The security policy also does not cover every route out of the workspace. For example, WebRTC was not
tested. The main protection remains that the workspace loads only our own code.

## Before Phase 1

1. Open a downloaded file on Android, then test on an iPhone; steps are in [the prototype README](../prototype/README.md).
2. Run 5 to 10 real, non-sensitive scans through it and look at the results.
3. Check search demand and collect 20 portal requirements.
4. Choose where ads may appear.
