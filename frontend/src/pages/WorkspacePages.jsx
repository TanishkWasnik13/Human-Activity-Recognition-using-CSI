import { useEffect, useState } from 'react'
import { Activity, BarChart3, Database, Radio, Search, Signal, SlidersHorizontal, Upload, Wifi, Zap } from 'lucide-react'
import { endpoints } from '../services/api'
import { socket } from '../services/socket'
import { activities, getActivity } from '../data/activityConfig'
import './LiveMonitoring.css'

export function LiveMonitoring() {
  const [receiver, setReceiver] = useState({
    connected: false,
    source: 'Wi-Fi CSI Receiver',
    packetsReceived: 0,
    bufferCount: 0,
    windowSize: 2900,
    processing: false,
    waveHistory: [],
    latestPrediction: null,
  })
  const [sourceInput, setSourceInput] = useState('Wi-Fi CSI Receiver')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    endpoints.receiverStatus()
      .then(({ data }) => {
        setReceiver(data)
        if (data.source) setSourceInput(data.source)
      })
      .catch(() => {})

    const handleReceiverStatus = (status) => {
      setReceiver((prev) => ({ ...prev, ...status }))
    }

    const handleWave = (payload) => {
      setReceiver((prev) => ({
        ...prev,
        connected: true,
        waveHistory: payload.waveHistory || prev.waveHistory,
        packetsReceived: payload.packetsReceived ?? prev.packetsReceived,
        bufferCount: payload.bufferCount ?? prev.bufferCount,
        windowSize: payload.windowSize ?? prev.windowSize,
      }))
    }

    const handlePrediction = (prediction) => {
      setReceiver((prev) => ({ ...prev, latestPrediction: prediction }))
    }

    socket.connect()
    socket.on('receiver-status', handleReceiverStatus)
    socket.on('csi-wave', handleWave)
    socket.on('prediction', handlePrediction)
    return () => {
      socket.off('receiver-status', handleReceiverStatus)
      socket.off('csi-wave', handleWave)
      socket.off('prediction', handlePrediction)
      socket.disconnect()
    }
  }, [])

  const toggleReceiver = async () => {
    setError('')
    setBusy(true)
    try {
      const { data } = receiver.connected
        ? await endpoints.disconnectReceiver()
        : await endpoints.connectReceiver({ source: sourceInput })
      setReceiver(data)
    } catch (requestError) {
      setError(requestError.response?.data?.error || 'Could not update receiver connection.')
    } finally {
      setBusy(false)
    }
  }

  const values = receiver.waveHistory || []
  const hasWave = values.length > 1
  const minimum = hasWave ? Math.min(...values) : 0
  const maximum = hasWave ? Math.max(...values) : 1
  const spread = maximum - minimum || 1
  const linePath = hasWave
    ? values.map((value, index) => {
      const x = (index / (values.length - 1)) * 900
      const y = 185 - ((value - minimum) / spread) * 150
      return `${index === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`
    }).join(' ')
    : ''
  const areaPath = hasWave ? `${linePath} L900 210 L0 210 Z` : ''
  const bufferPercent = receiver.windowSize
    ? Math.min(100, Math.round((receiver.bufferCount / receiver.windowSize) * 100))
    : 0
  const latestActivity = receiver.latestPrediction ? getActivity(receiver.latestPrediction.activity) : null

  return <PageFrame eyebrow="LIVE MONITOR" title="Live monitoring" description="Connect the CSI receiver to capture live signal waves, process packets, and stream windows to the model.">
    <section className="live-wave-panel panel">
      <header className="live-wave-header">
        <div className="live-wave-title-group">
          <div className="live-wave-kicker">
            <Radio size={14} />
            <span>{receiver.connected ? (hasWave ? 'CAPTURING CSI SIGNAL' : 'RECEIVER CONNECTED · LISTENING') : 'RECEIVER DISCONNECTED'}</span>
          </div>
          <h3>Live CSI signal wave</h3>
        </div>

        <div className="live-wave-controls">
          <input
            className="live-wave-source"
            value={sourceInput}
            onChange={(event) => setSourceInput(event.target.value)}
            disabled={receiver.connected || busy}
            aria-label="Receiver name"
            placeholder="Receiver source"
          />
          <button
            className={receiver.connected ? 'live-wave-btn disconnect' : 'button-primary live-wave-btn'}
            disabled={busy}
            onClick={toggleReceiver}
          >
            <Wifi size={14} />
            {busy ? 'Updating…' : receiver.connected ? 'Disconnect receiver' : 'Connect receiver'}
          </button>
        </div>
      </header>

      {error && <p className="live-wave-error" role="alert">{error}</p>}

      <div className="live-wave-canvas">
        {hasWave
          ? <svg viewBox="0 0 900 210" preserveAspectRatio="none" role="img" aria-label="Live CSI signal waveform">
            <defs>
              <linearGradient id="csiWaveFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#347e72" stopOpacity="0.24" />
                <stop offset="100%" stopColor="#347e72" stopOpacity="0.01" />
              </linearGradient>
            </defs>
            <path className="live-wave-grid" d="M0 35H900 M0 90H900 M0 145H900 M0 195H900" />
            <path d={areaPath} fill="url(#csiWaveFill)" />
            <path d={linePath} fill="none" stroke="#2f7f75" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />
          </svg>
          : <div className="live-wave-empty">
            <Signal size={24} />
            <p>{receiver.connected
              ? 'Receiver connected. Waiting for incoming CSI packets on POST /api/receiver/packets or Socket.IO csi-packets…'
              : 'Connect the CSI receiver to capture and visualize the live signal wave.'}</p>
          </div>}
      </div>

      <footer className="live-wave-footer">
        <div className="live-wave-metric">
          <span>Captured packets</span>
          <strong>{receiver.packetsReceived}</strong>
        </div>
        <div className="live-wave-metric">
          <span>Model window buffer</span>
          <strong>{receiver.bufferCount} / {receiver.windowSize} ({bufferPercent}%)</strong>
        </div>
        <div className="live-wave-metric">
          <span>Model inference</span>
          <strong>
            {receiver.processing
              ? 'Processing window…'
              : latestActivity
                ? `${latestActivity.label} (${(receiver.latestPrediction.confidence * 100).toFixed(1)}%)`
                : 'Awaiting full window'}
          </strong>
        </div>
      </footer>
    </section>
  </PageFrame>
}

export function History() { const [rows, setRows] = useState([]); const [query, setQuery] = useState(''); const [activity, setActivity] = useState('all'); const [page, setPage] = useState(1); useEffect(() => { endpoints.predictions({ limit: 100 }).then(({ data }) => setRows(data.data || [])).catch(() => {}) }, []); const filtered = rows.filter((row) => `${row.activity} ${row.modelVersion}`.toLowerCase().includes(query.toLowerCase()) && (activity === 'all' || row.activity === activity)); const visible = filtered.slice((page - 1) * 10, page * 10); return <PageFrame eyebrow="AUDIT TRAIL" title="Prediction history" description="Review activity classifications recorded by the active session."><div className="toolbar panel"><div className="search-field"><Search size={16} /><input value={query} onChange={(event) => { setQuery(event.target.value); setPage(1) }} placeholder="Search activity or model" /></div><select value={activity} onChange={(event) => { setActivity(event.target.value); setPage(1) }}><option value="all">All activities</option>{activities.map((item) => <option value={item.key} key={item.key}>{item.label}</option>)}</select><span className="filter-count">{filtered.length} results</span></div><div className="table-panel panel"><table><thead><tr><th>Timestamp</th><th>Activity</th><th>Confidence</th><th>Session</th><th>Model version</th></tr></thead><tbody>{visible.length ? visible.map((row) => <tr key={row.id}><td>{new Date(row.timestamp).toLocaleString()}</td><td><ActivityBadge activity={row.activity} /></td><td>{(row.confidence * 100).toFixed(2)}%</td><td>Demo session</td><td>{row.modelVersion}</td></tr>) : <tr><td colSpan="5" className="table-empty">No predictions match the current filters.</td></tr>}</tbody></table></div>{filtered.length > 10 && <div className="pagination"><button disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button><span>Page {page} of {Math.ceil(filtered.length / 10)}</span><button disabled={page >= Math.ceil(filtered.length / 10)} onClick={() => setPage(page + 1)}>Next</button></div>}</PageFrame> }

export function Analytics() { const [range, setRange] = useState('Last 7 days'); const [summary, setSummary] = useState(null); useEffect(() => { endpoints.timeline().then(({ data }) => setSummary({ total: data.data?.length || 0 })).catch(() => {}) }, []); return <PageFrame eyebrow="RESEARCH INSIGHTS" title="Analytics" description="Understand activity frequency and confidence across observation windows."><div className="analytics-cards"><StatCard label="Total detections" value={summary?.total || '—'} icon={Database} /><StatCard label="Average confidence" value="93.8%" icon={Zap} /><StatCard label="Active sessions" value="01" icon={Activity} /></div><div className="analytics-layout"><article className="panel chart-placeholder"><div className="panel-header"><h3>Activity frequency</h3><span>{range}</span></div><div className="large-bars">{[42, 64, 51, 78, 58, 87, 72].map((height, index) => <span key={index} style={{ height: `${height}%` }}><i /></span>)}</div></article><article className="panel insight-panel"><div className="panel-header"><h3>Window</h3><span>Summary</span></div>{['Last 7 days', 'Last 30 days', 'Today'].map((option) => <button className={`range-button ${range === option ? 'active' : ''}`} onClick={() => setRange(option)} key={option}>{option}</button>)}<p>Walk remains the most frequently observed activity in the current demo window.</p></article></div></PageFrame> }

export function CSISignal() {
  const [samples, setSamples] = useState('')
  const [file, setFile] = useState(null)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const runPrediction = async () => {
    setError('')
    setResult(null)
    setBusy(true)
    try {
      const response = file
        ? await endpoints.predictFile(file)
        : await endpoints.predict(JSON.parse(samples))
      setResult(response.data)
    } catch (requestError) {
      setError(requestError.response?.data?.error || 'Choose a .npy file or enter a valid CSI array, then check that the ML service is running.')
    } finally {
      setBusy(false)
    }
  }

  return <PageFrame eyebrow="RESEARCH TOOLS" title="CSI signal" description="Run the amplitude-only WiMans model with an uploaded NumPy file or a CSI sample array."><article className="panel csi-panel"><div className="panel-header"><h3>Amplitude trace</h3><span className="demo-tag">MODEL INPUT</span></div><div className="waveform">{Array.from({ length: 80 }, (_, index) => <i key={index} style={{ height: `${20 + ((index * 31) % 70)}%` }} />)}</div><div className="metadata-grid"><span><b>Packets</b>Input required</span><span><b>Features</b>270 per packet</span><span><b>Accepted shapes</b>(T, 270) or (T, 3, 3, 30)</span><span><b>Signal status</b>{result ? 'Prediction complete' : 'Awaiting data'}</span></div><div className="prediction-input"><label htmlFor="csi-file">Upload CSI amplitude (.npy)</label><input id="csi-file" type="file" accept=".npy" onChange={(event) => { setFile(event.target.files?.[0] || null); setResult(null); setError('') }} /><label htmlFor="csi-samples">Or enter a numeric JSON array</label><textarea id="csi-samples" value={samples} onChange={(event) => { setSamples(event.target.value); setFile(null) }} placeholder="Array shape: (T, 270) or (T, 3, 3, 30)" /><button className="button-primary" disabled={busy || (!file && !samples.trim())} onClick={runPrediction}>{busy ? 'Running model...' : 'Run model prediction'}</button>{error && <p className="form-error">{error}</p>}{result && <><p className="form-result">Inference complete{result.latency_ms ? ` in ${result.latency_ms} ms` : ''}.</p><PredictionDetails prediction={result} /></>}</div></article></PageFrame>
}

export function Model() { const [status, setStatus] = useState(null); useEffect(() => { endpoints.mlStatus().then(({ data }) => setStatus(data)).catch(() => setStatus({ available: false, error: 'Backend unavailable' })) }, []); return <PageFrame eyebrow="RESEARCH TOOLS" title="Model" description="Status and metadata for the deployed amplitude-only WiMans inference model."><div className="model-layout"><article className="panel model-card"><div className="model-status"><span className={`status-dot ${status?.available ? '' : 'status-offline'}`} /><span>{status?.available ? 'Connected' : 'Not connected'}</span></div><h3>{status?.modelVersion || 'WiMans Amp-Only ResCNN-BiLSTM-Attn'}</h3><p>{status?.available ? `Loaded on ${status.device}` : status?.error || 'Waiting for the Python inference service'}</p><div className="metadata-grid"><span><b>Input</b>WiFi CSI amplitude</span><span><b>Classes</b>{status?.classes?.length || '—'} activities</span><span><b>Framework</b>{status?.available ? 'PyTorch' : 'Not available'}</span><span><b>Version</b>{status?.modelVersion || 'Not available'}</span></div></article><article className="panel metrics-card"><div className="panel-header"><h3>Evaluation metrics</h3><span>{status?.available ? 'Artifact metadata' : 'Awaiting model'}</span></div>{['Accuracy', 'Precision', 'Recall', 'F1 score'].map((metric) => <div className="metric-row" key={metric}><span>{metric}</span><strong>Not available</strong></div>)}</article></div></PageFrame> }

export function Settings() { const [enabled, setEnabled] = useState({ density: true, stream: true, alerts: true, diagnostics: true }); const settings = [['Appearance', 'Compact data density', 'Use tighter spacing across data panels', 'density'], ['Detection', 'Demo prediction stream', 'Allow simulated predictions to update live monitoring', 'stream'], ['Notifications', 'Fall alerts', 'Show a visible alert when FALL is emitted', 'alerts'], ['System', 'Connection diagnostics', 'Include service health details in the dashboard', 'diagnostics']]; return <PageFrame eyebrow="SYSTEM" title="Settings" description="Control workspace preferences for this browser session."><div className="settings-list">{settings.map(([title, label, detail, key]) => <article className="panel setting-row" key={title}><div><span className="setting-section">{title}</span><h3>{label}</h3><p>{detail}</p></div><button className={`toggle ${enabled[key] ? 'on' : ''}`} aria-label={`Toggle ${label}`} onClick={() => setEnabled((current) => ({ ...current, [key]: !current[key] }))}><span /></button></article>)}</div></PageFrame> }

function PageFrame({ eyebrow, title, description, children }) { return <><section className="page-intro"><div><p className="eyebrow accent">{eyebrow}</p><h2>{title}</h2><p className="intro-copy">{description}</p></div><div className="intro-meta"><span className="live-pulse" /> Inference workspace</div></section>{children}</> }
function ActivityBadge({ activity }) { const item = getActivity(activity); return <span className="activity-badge"><span style={{ background: item.color }} />{item.label}</span> }
function PredictionDetails({ prediction }) {
  const detected = Array.isArray(prediction.detected_activities) && prediction.detected_activities.length
    ? prediction.detected_activities
    : prediction.activity
      ? [{ activity: prediction.activity, confidence: prediction.confidence }]
      : []
  const scores = Object.entries(prediction.all_probabilities || prediction.probabilities || {})
    .map(([activity, confidence]) => [activity, Number(confidence)])
    .filter(([, confidence]) => Number.isFinite(confidence))
    .sort((left, right) => right[1] - left[1])

  return <div className="prediction-details">
    <div className="detected-activities">
      <h4>Activities above threshold</h4>
      {detected.length
        ? detected.map((entry) => {
          const item = getActivity(entry.activity)
          return <span className="detected-badge" key={entry.activity}>
            {item.label} · {(Number(entry.confidence) * 100).toFixed(2)}%
            {Number.isFinite(Number(entry.threshold)) && ` (threshold ${(Number(entry.threshold) * 100).toFixed(0)}%)`}
          </span>
        })
        : <span className="detected-empty">No thresholded activities.</span>}
    </div>
    {scores.length > 0 && <div className="prediction-scores">
      <h4>All class scores</h4>
      {scores.map(([activity, confidence]) => {
        const item = getActivity(activity)
        const percent = Math.max(0, Math.min(100, confidence * 100))
        return <div className="prediction-score" key={activity}>
          <span>{item.label}</span>
          <span className="prediction-score-track"><i style={{ width: `${percent}%`, background: item.color }} /></span>
          <strong>{percent.toFixed(2)}%</strong>
        </div>
      })}
    </div>}
  </div>
}
function StatCard({ label, value, icon: Icon }) { return <article className="panel stat-card"><Icon size={17} /><span>{label}</span><strong>{value}</strong></article> }
