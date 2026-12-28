# Phase 0 prototype

A test bench for two questions, not the product: can scans be compressed to a target size and stay
legible, and can the PDF workspace be kept away from scripts on the page that carries ads?

Results are in [docs/PHASE-0.md](../docs/PHASE-0.md).

## Run it

Needs Node.js 20.19 or newer.

```
npm install
npm run build
npm run serve
```

Open http://localhost:4173. The outer page is on port 4173 and the workspace on port 4174. Browsers
treat different ports as different origins, which stands in for two subdomains.

## Test on a phone

`npm run serve:lan` makes both ports reachable by other devices on your network. Use a trusted
network, allow Node.js through the Windows firewall for **private** networks only if asked, and stop
the server when finished. On the phone, open `http://<this computer's IP address>:4173`.

Check that you can choose a file, compress it, download it and open the result. Try a file of 10 or
more pages. Use documents that are not sensitive: this local server does not use HTTPS.

## Tests

```
npx playwright install webkit
npm test
```

Uses the installed Microsoft Edge, plus Playwright's WebKit. The first run creates the sample scans
and downloads the English OCR model.

To try your own documents, put them in `samples/`. Git ignores that folder; do not commit personal
documents.

## Layout

| Path | Contents |
| --- | --- |
| `host/` | Stand-in for the public page that carries ads |
| `workspace/` | The isolated PDF workspace and compression code |
| `scripts/serve.mjs` | Local server with the workspace's security policy |
| `tests/` | Sample scans, OCR checks and isolation checks |
