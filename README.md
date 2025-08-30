# 📄 Document Summary Assistant

A simple vanilla JavaScript web app (HTML/CSS/JS) that extracts text from PDFs (using pdf.js) and images (using Tesseract.js), then generates summaries with the Google Gemini API via a small Node.js + Express proxy (to keep your API key secure).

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


## 📂 Project Structure
Document-Summarizer-main/
│── server.js               # Backend entry point
│── package.json            # Project metadata & dependencies
│── app/
│   └── frontend/
│       ├── index.html      # Frontend UI
│       ├── app.js          # Frontend logic
│       └── style.css       # Styles


📸 Screenshots
🔹 Upload & Summarize
<img width="1428" height="838" alt="Screenshot 2025-08-30 at 2 12 51 PM" src="https://github.com/user-attachments/assets/631930f0-94ce-4ca2-8c06-474990db0b34" />
🔹 Summary Output (Text + Key Points)
<img width="1420" height="916" alt="Screenshot 2025-08-30 at 2 13 33 PM" src="https://github.com/user-attachments/assets/c7311bf0-ecfd-43e3-8da6-9760d6a68dd9" />

🔹 Extracted Text & PDF Export
<img width="1261" height="838" alt="Screenshot 2025-08-30 at 2 14 18 PM" src="https://github.com/user-attachments/assets/95700bc4-fedc-42fb-b3c2-6a21ef9fe164" />


## Author
   Anuj Yadav


## Notes

- Keep your Gemini key in `.env` on the server; do not expose it in the browser.


