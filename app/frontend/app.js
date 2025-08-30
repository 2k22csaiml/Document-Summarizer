function App() {
  const [files, setFiles] = useState([]);
  const [extractedText, setExtractedText] = useState('');
  const [result, setResult] = useState({ summary: '', keyPoints: [] }); // ✅ store summary + key points
  const [length, setLength] = useState('medium');
  const [sliderVal, setSliderVal] = useState(50); 
  const [activeTab, setActiveTab] = useState('summary');
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState('');
  const [progress, setProgress] = useState(0);
  const [toast, setToast] = useState('');

  const onFiles = useCallback((incoming) => {
    setFiles(incoming);
    setExtractedText('');
    setResult({ summary: '', keyPoints: [] }); // ✅ reset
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
        setResult({ summary: ai.summary, keyPoints: ai.keyPoints }); // ✅ save both
      } catch (_) {
        const { summary, keyPoints } = summarize(text, length);
        setResult({ summary, keyPoints });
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

  React.useEffect(() => {
    if (sliderVal <= 33) setLength('short');
    else if (sliderVal >= 67) setLength('long');
    else setLength('medium');
  }, [sliderVal]);

  const resetAll = () => {
    setFiles([]);
    setExtractedText('');
    setResult({ summary: '', keyPoints: [] });
    setError('');
    setActiveTab('summary');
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
    if (!result.summary) return;
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();
    const margin = 14;
    const pageWidth = doc.internal.pageSize.getWidth();
    const usableWidth = pageWidth - margin * 2;
    doc.setFontSize(16);
    doc.text('Document Summary', margin, 20);
    doc.setFontSize(12);
    const body = doc.splitTextToSize(result.summary, usableWidth);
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
        <div className="controls" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
          <div style={{ flex: 1 }}>
            <div className="muted" style={{ marginBottom: 6, textAlign: 'center' }}>Summary Length</div>
            <input className="slider" type="range" min="0" max="100" value={sliderVal} onChange={(e) => setSliderVal(Number(e.target.value))} />
            <div className="muted" style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
              <span>Short</span><span>Medium</span><span>Long</span>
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
            {activeTab === 'summary' ? (
              result.summary ? (
                <div>
                  <p><strong>Summary:</strong> {result.summary}</p>
                  <h4>Key Points</h4>
                  <ul>
                    {result.keyPoints.map((point, idx) => (
                      <li key={idx}>{point}</li>
                    ))}
                  </ul>
                </div>
              ) : (
                <span className="muted">Your summary will appear here.</span>
              )
            ) : (
              extractedText || <span className="muted">Visible after processing.</span>
            )}
          </div>
          <div className="footer-actions">
            <button className="btn primary" onClick={downloadPdf} disabled={!result.summary}>⬇️ Download Summary as PDF</button>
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
