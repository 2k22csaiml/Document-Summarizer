const { useCallback, useMemo, useRef, useState } = React;

function useDropzone(onFiles) {
  const ref = useRef(null);
  const [isDragOver, setIsDragOver] = useState(false);

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const prevent = (e) => { e.preventDefault(); e.stopPropagation(); };
    const onDragOver = (e) => { prevent(e); setIsDragOver(true); };
    const onDragLeave = (e) => { prevent(e); setIsDragOver(false); };
    const onDrop = (e) => {
      prevent(e);
      setIsDragOver(false);
      const files = Array.from(e.dataTransfer.files || []);
      onFiles(files);
    };
    el.addEventListener('dragover', onDragOver);
    el.addEventListener('dragleave', onDragLeave);
    el.addEventListener('drop', onDrop);
    el.addEventListener('dragenter', prevent);
    el.addEventListener('dragend', prevent);
    el.addEventListener('drag', prevent);
    return () => {
      el.removeEventListener('dragover', onDragOver);
      el.removeEventListener('dragleave', onDragLeave);
      el.removeEventListener('drop', onDrop);
      el.removeEventListener('dragenter', prevent);
      el.removeEventListener('dragend', prevent);
      el.removeEventListener('drag', prevent);
    };
  }, [onFiles]);

  return { ref, isDragOver };
}

const STOPWORDS = new Set([
  'the','is','at','of','on','and','a','to','in','for','that','it','as','are','with','this','be','or','by','an','from','was','were','but','not','have','has','had','their','his','her','they','you','we','our','your','can','will','would','should','could','may','might','there','which','who','what','when','where','why','how'
]);

function splitSentences(text) {
  return text
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+/)
    .filter(Boolean);
}

function tokenize(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(t => t && !STOPWORDS.has(t));
}

function summarize(text, level) {
  const sentences = splitSentences(text);
  if (sentences.length === 0) return { summary: '', keyPoints: [], keywords: [] };

  const words = tokenize(text);
  const freq = new Map();
  for (const w of words) freq.set(w, (freq.get(w) || 0) + 1);

  const sentenceScores = sentences.map((s, idx) => {
    const ws = tokenize(s);
    const score = ws.reduce((acc, w) => acc + (freq.get(w) || 0), 0) / Math.sqrt(ws.length || 1);
    return { idx, sentence: s, score };
  });

  sentenceScores.sort((a, b) => b.score - a.score);

  // Explicit targets by length
  let targetCount = 5;
  if (level === 'short') targetCount = 3;
  else if (level === 'medium') targetCount = 6;
  else if (level === 'long') targetCount = Math.min(12, Math.max(8, Math.ceil(sentences.length * 0.35)));

  const count = Math.max(1, Math.min(sentences.length, targetCount));
  const top = sentenceScores.slice(0, count).sort((a, b) => a.idx - b.idx);

  const summary = top.map(t => t.sentence).join(' ');

  const keyPoints = sentenceScores.slice(0, Math.min(8, sentenceScores.length)).map(s => s.sentence);

  const keywords = Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([w]) => w);

  return { summary, keyPoints, keywords };
}

async function extractFromPdf(file) {
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  let fullText = '';
  for (let p = 1; p <= pdf.numPages; p += 1) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const itemsText = content.items.map((it) => (it.str || '')).join(' ');
    fullText += itemsText + '\n';
  }
  return fullText.trim();
}

async function extractFromImage(file) {
  const { data } = await Tesseract.recognize(file, 'eng');
  return (data && data.text ? data.text : '').trim();
}

function App() {
  const [files, setFiles] = useState([]);
  const [extractedText, setExtractedText] = useState('');
  const [summary, setSummary] = useState('');
  const [length, setLength] = useState('medium'); // ✅ controlled by radio buttons
  const [activeTab, setActiveTab] = useState('summary');
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState('');
  const [progress, setProgress] = useState(0);
  const [toast, setToast] = useState('');

  const onFiles = useCallback((incoming) => {
    setFiles(incoming);
    setExtractedText('');
    setSummary('');
    setError('');
  }, []);

  const { ref, isDragOver } = useDropzone(onFiles);

  const handleFilePick = (e) => {
    const picked = Array.from(e.target.files || []);
    onFiles(picked);
  };

  const handleProcess = async () => {
    if (!files.length) {
      setToast('Please upload a file first');
      setTimeout(() => setToast(''), 2000);
      return;
    }
    setIsProcessing(true);
    setError('');
    setProgress(0);
    try {
      let text = '';
      let index = 0;
      for (const file of files) {
        const ext = file.name.toLowerCase();
        if (ext.endsWith('.pdf')) {
          text += (await extractFromPdf(file)) + '\n';
        } else if (/(png|jpe?g|bmp|gif|tiff?)$/.test(ext)) {
          text += (await extractFromImage(file)) + '\n';
        } else if (file.type.startsWith('image/')) {
          text += (await extractFromImage(file)) + '\n';
        } else {
          throw new Error('Unsupported file: ' + file.name);
        }
        index += 1;
        setProgress(Math.round((index / files.length) * 100));
      }
      text = text.trim();
      setExtractedText(text);
      try {
        const ai = await summarizeViaProxy(text, length);
        setSummary(ai.summary);
      } catch (_) {
        const { summary } = summarize(text, length);
        setSummary(summary);
      }
      setToast('Summary generated successfully');
      setTimeout(() => setToast(''), 2000);
    } catch (e) {
      console.error(e);
      setError(e.message || 'Failed to process document.');
      setToast('Something went wrong');
      setTimeout(() => setToast(''), 2000);
    } finally {
      setIsProcessing(false);
    }
  };

  async function summarizeViaProxy(text, level) {
    const resp = await fetch('/api/summarize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, level })
    });
    if (!resp.ok) throw new Error('Proxy error');
    return resp.json();
  }

  const resetAll = () => {
    setFiles([]); setExtractedText(''); setSummary(''); setError(''); setActiveTab('summary');
  };

  const copyExtracted = async () => {
    try {
      if (!extractedText) return;
      await navigator.clipboard.writeText(extractedText);
      setToast('Copied extracted text');
      setTimeout(() => setToast(''), 1500);
    } catch (_) {
      setToast('Copy failed');
      setTimeout(() => setToast(''), 1500);
    }
  };

  const downloadPdf = () => {
    if (!summary) return;
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();
    const margin = 14;
    const pageWidth = doc.internal.pageSize.getWidth();
    const usableWidth = pageWidth - margin * 2;
    doc.setFontSize(16);
    doc.text('Document Summary', margin, 20);
    doc.setFontSize(12);
    const body = doc.splitTextToSize(summary, usableWidth);
    doc.text(body, margin, 30);
    doc.save('summary.pdf');
  };

  const fileList = useMemo(() => files.map(f => f.name).join(', '), [files]);

  return (
    <div className="container">
      {toast ? <div className="toast">{toast}</div> : null}
      <div className="header">
        <div>
          <div className="title">Document Summary Assistant</div>
          <div className="subtitle">Upload PDFs or images and get concise, AI-powered summaries in seconds.</div>
        </div>
      </div>

      <div className="card">
        <div ref={ref} className={"dropzone" + (isDragOver ? ' dragover' : '')} onClick={() => document.getElementById('fileInput').click()}>
          <div><strong>Upload PDFs or Images</strong></div>
          <div className="muted" style={{ marginTop: 6 }}>Drag and drop here, or click to browse</div>
          <input id="fileInput" style={{ display: 'none' }} type="file" multiple accept=".pdf,image/*" onChange={handleFilePick} />
          {files.length ? <div style={{ marginTop: 10 }} className="muted">Selected: {fileList}</div> : null}
        </div>

        {/* ✅ Summary Length Selection via Radio Buttons */}
        <div className="controls" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
          <div style={{ flex: 1, textAlign: 'center' }}>
            <div className="muted" style={{ marginBottom: 6 }}>Summary Length</div>
            <div style={{ display: 'flex', justifyContent: 'center', gap: '20px' }}>
              <label>
                <input
                  type="radio"
                  name="summaryLength"
                  value="short"
                  checked={length === 'short'}
                  onChange={() => setLength('short')}
                /> Short
              </label>
              <label>
                <input
                  type="radio"
                  name="summaryLength"
                  value="medium"
                  checked={length === 'medium'}
                  onChange={() => setLength('medium')}
                /> Medium
              </label>
              <label>
                <input
                  type="radio"
                  name="summaryLength"
                  value="long"
                  checked={length === 'long'}
                  onChange={() => setLength('long')}
                /> Long
              </label>
            </div>
          </div>

          <button className="primary action-btn" style={{ marginTop: 8 }} onClick={handleProcess} disabled={isProcessing || !files.length}>
            {isProcessing ? 'Upload & Summarize…' : 'Upload & Summarize'}
          </button>
          {error ? <div className="error">{error}</div> : null}
        </div>

        {isProcessing ? (
          <div style={{ marginTop: 12 }}>
            <div className="progress"><span style={{ width: progress + '%' }} /></div>
            <div className="muted" style={{ marginTop: 6, fontSize: 12 }}>Processing… {progress}%</div>
          </div>
        ) : null}

        {files.length ? (
          <div className="chiplist">
            {files.map((f, i) => (<span key={i} className="chip">{f.name}</span>))}
          </div>
        ) : null}
      </div>

      <div className="grid">
        <div className="card">
          <div className="tabs">
            <div className={"tab" + (activeTab === 'summary' ? ' active' : '')} onClick={() => setActiveTab('summary')}>Summary</div>
            <div className={"tab" + (activeTab === 'text' ? ' active' : '')} onClick={() => setActiveTab('text')}>Extracted Text</div>
          </div>
          <div className="output" style={{ marginTop: 10 }}>
            {activeTab === 'summary'
              ? (summary || <span className="muted">Your summary will appear here.</span>)
              : (extractedText || <span className="muted">Visible after processing.</span>)}
          </div>
          <div className="footer-actions">
            <button className="btn primary" onClick={downloadPdf} disabled={!summary}>⬇️ Download Summary as PDF</button>
            <button className="btn danger" onClick={resetAll}>🔁 Start Again</button>
            {activeTab === 'text' ? (
              <button className="btn" onClick={copyExtracted} disabled={!extractedText}>📋 Copy Extracted Text</button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<App />);
