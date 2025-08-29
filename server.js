import path from 'path';
import express from 'express';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 8000;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';

app.use(express.json({ limit: '3mb' }));

// Serve static frontend
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const staticDir = path.join(__dirname, 'app', 'frontend');
app.use(express.static(staticDir));

// Proxy summarize endpoint
app.post('/api/summarize', async (req, res) => {
  try {
    if (!GEMINI_API_KEY) {
      return res.status(500).json({ error: 'Missing GEMINI_API_KEY on server' });
    }
    const { text, level } = req.body || {};
    if (!text || typeof text !== 'string') {
      return res.status(400).json({ error: 'text is required' });
    }
    const ratio = level === 'short' ? 'short' : level === 'long' ? 'long' : 'medium';
    const wordTarget = ratio === 'short' ? 80 : ratio === 'medium' ? 160 : 280;
    const prompt = `You are a helpful assistant. Summarize the following document. Return JSON ONLY with keys summary (string) and keyPoints (array of strings). Do not include extra prose. Aim for about ${wordTarget} words. Document:\n\n` + text;

    const body = { contents: [{ parts: [{ text: prompt }] }] };

    const url = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=' + encodeURIComponent(GEMINI_API_KEY);

    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });

    if (!resp.ok) {
      const t = await resp.text();
      return res.status(500).json({ error: 'Gemini API error', detail: t });
    }
    const data = await resp.json();
    const textOut = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    try {
      const parsed = JSON.parse(textOut);
      return res.json({ summary: parsed.summary || '', keyPoints: parsed.keyPoints || [] });
    } catch (_) {
      return res.json({ summary: textOut || '', keyPoints: [] });
    }
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Server error' });
  }
});

// Fallback to index.html for root
app.get('*', (req, res) => {
  res.sendFile(path.join(staticDir, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});


