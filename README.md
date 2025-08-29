# Document Summary Assistant (Frontend + Gemini Proxy)

A React (via CDN) web app that extracts text from PDFs (pdf.js) and images (Tesseract.js) and generates summaries. Optionally uses Gemini via a small Node proxy that keeps your API key server-side.

## Run with Node proxy (recommended)

1. Create `.env` in project root:

```
GEMINI_API_KEY=your_api_key_here
PORT=8000
```

2. Install deps and start:

```bash
npm install
npm run start
```

3. Open `http://localhost:8000`

## Run without proxy (client-only)

You can still serve the static frontend only, but Gemini will be disabled:

```bash
cd "app/frontend"
python3 -m http.server 8000
```

Open `http://localhost:8000`.

## Features

- Drag-and-drop/file picker for PDFs and images
- Client-side text extraction (pdf.js + Tesseract.js)
- Summarization: Gemini via proxy, falls back to local heuristic summarizer
- Length control (short/medium/long), key points, tabs, progress
- Download summary as PDF

## Notes

- Keep your Gemini key in `.env` on the server; do not expose it in the browser.
# Document-Summarizer
