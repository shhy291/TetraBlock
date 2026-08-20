# Document Stamper

A lightweight, privacy-focused, single-page web app that stamps a header
block (Sender, Date/Time, Recipient) onto a PDF, Word (`.docx`) or image
(`PNG`/`JPG`) file — entirely in your browser.

**No backend. No uploads. No logging.** The file you pick never leaves
your device: it's read with the browser's File API and transformed
in-memory with client-side libraries. The only network activity is the
one-time load of those libraries' JS files (see "Fully offline setup"
below if you want to remove even that).

## Features

- Drag-and-drop or click-to-browse file upload
- Form fields for Author/Sender, Date & Time (defaults to now, editable),
  and Recipient
- Automatic header stamping:
  - **PDF** — a header band is drawn on page 1 with [pdf-lib](https://pdf-lib.js.org/)
  - **Word (.docx)** — a bordered header table is inserted at the top of
    the document body by editing the document's XML directly (via
    [JSZip](https://stuk.github.io/jszip/)), so the file still opens
    natively in Word/Google Docs/LibreOffice
  - **Image (PNG/JPG)** — a header bar is drawn above the image on a
    `<canvas>`
- Live preview of the stamped result (PDF pages render with
  [pdf.js](https://mozilla.github.io/pdf.js/); `.docx` content is
  approximated with [mammoth.js](https://github.com/mwilliamson/mammoth.js))
- One-click download of the stamped file, using the original file format

## Running it

No build step, no dependencies to install — it's plain HTML/CSS/JS.

```bash
cd document-stamper
python3 -m http.server 8080
# then open http://localhost:8080 in your browser
```

Any static file server works (`npx serve`, VS Code's "Live Server"
extension, `php -S localhost:8080`, etc.). You can also just double-click
`index.html` to open it with `file://` — everything still works, though
some browsers restrict `file://` pages slightly more, so a local server is
recommended.

## Fully offline setup (optional)

By default the page loads four small libraries from a CDN
(`unpkg.com`) the first time it's opened:

- `pdf-lib` — PDF editing
- `pdfjs-dist` — PDF preview rendering
- `jszip` — reading/writing the `.docx` zip container
- `mammoth` — `.docx` → HTML preview

This is just a one-time code download, not document data — your files
are never sent anywhere. If you want the app to make **zero** network
requests (e.g. for an air-gapped machine), vendor the libraries locally:

```bash
mkdir -p vendor
curl -L -o vendor/pdf-lib.min.js       https://unpkg.com/pdf-lib@1.17.1/dist/pdf-lib.min.js
curl -L -o vendor/pdf.min.js           https://unpkg.com/pdfjs-dist@3.11.174/build/pdf.min.js
curl -L -o vendor/pdf.worker.min.js    https://unpkg.com/pdfjs-dist@3.11.174/build/pdf.worker.min.js
curl -L -o vendor/jszip.min.js         https://unpkg.com/jszip@3.10.1/dist/jszip.min.js
curl -L -o vendor/mammoth.browser.min.js https://unpkg.com/mammoth@1.8.0/mammoth.browser.min.js
```

Then update the `<script>` `src` attributes at the bottom of
`index.html` to point at `vendor/...` instead of `unpkg.com`, and change
the `workerSrc` line at the top of `app.js` to
`'vendor/pdf.worker.min.js'`.

## File structure

```
document-stamper/
├── index.html   # markup + CDN library tags
├── style.css    # styling
├── app.js       # all app logic (upload, stamping, preview, download)
└── README.md
```

## Notes & limitations

- PDF stamping draws an overlay band at the top of page 1; it does not
  reflow existing page content, so on documents with content already at
  the very top of the page, the header sits on top of it (like a
  physical stamp or letterhead).
- The `.docx` preview is an approximation (via mammoth.js) of how the
  document will look — the downloaded file is produced by directly
  editing the original document XML, so formatting/images/styles in the
  rest of the document are preserved untouched.
- Only the first page of multi-page PDFs receives the header band.
