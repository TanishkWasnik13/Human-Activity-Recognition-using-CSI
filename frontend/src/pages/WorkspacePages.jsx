import { useEffect, useState } from 'react'
import { Activity, BarChart3, CheckCircle2, Cpu, Database, Download, Play, Radio, RefreshCw, RotateCcw, Search, Signal, SlidersHorizontal, ShieldAlert, TrendingUp, Upload, Wifi, Zap } from 'lucide-react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { endpoints } from '../services/api'
import { socket } from '../services/socket'
import { activities, getActivity } from '../data/activityConfig'
import './LiveMonitoring.css'
import './Analytics.css'
import './ResearchTools.css'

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

export function History() {
  const [rows, setRows] = useState([])
  const [query, setQuery] = useState('')
  const [activity, setActivity] = useState('all')
  const [minConfidence, setMinConfidence] = useState(0)
  const [expandedId, setExpandedId] = useState(null)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(false)

  const loadHistory = () => {
    setLoading(true)
    endpoints.predictions({ limit: 100 })
      .then(({ data }) => setRows(data?.data || []))
      .catch(() => {})
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    loadHistory()
    const handleNewPrediction = (prediction) => {
      setRows((prev) => [prediction, ...prev].slice(0, 100))
    }
    socket.connect()
    socket.on('prediction', handleNewPrediction)
    return () => {
      socket.off('prediction', handleNewPrediction)
      socket.disconnect()
    }
  }, [])

  const filtered = rows.filter((row) => {
    const item = getActivity(row.activity)
    const confPercent = Number(row.confidence || 0) * 100
    const matchesQuery = `${item.label} ${item.key} ${row.modelVersion || ''}`
      .toLowerCase()
      .includes(query.toLowerCase())
    const matchesActivity = activity === 'all' || item.key === activity
    const matchesConf = confPercent >= minConfidence
    return matchesQuery && matchesActivity && matchesConf
  })

  const totalPages = Math.max(1, Math.ceil(filtered.length / 10))
  const visible = filtered.slice((page - 1) * 10, page * 10)

  const exportCsv = () => {
    const header = 'Timestamp,Activity,Confidence,ModelVersion\n'
    const body = filtered.map((row) => {
      const item = getActivity(row.activity)
      const ts = row.timestamp ? new Date(row.timestamp).toISOString() : ''
      const conf = (Number(row.confidence || 0) * 100).toFixed(2)
      return `"${ts}","${item.label}","${conf}%","${row.modelVersion || ''}"`
    }).join('\n')
    const blob = new Blob([header + body], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'csi_prediction_history.csv'
    link.click()
    URL.revokeObjectURL(url)
  }

  return <PageFrame eyebrow="AUDIT TRAIL" title="Prediction history" description="Search, filter, inspect multi-label scores, and export recorded model predictions.">
    <div className="panel hs-toolbar">
      <div className="hs-search">
        <Search size={15} />
        <input
          value={query}
          onChange={(event) => { setQuery(event.target.value); setPage(1) }}
          placeholder="Search activity or model version…"
        />
      </div>
      <select className="hs-select" value={activity} onChange={(event) => { setActivity(event.target.value); setPage(1) }}>
        <option value="all">All activities</option>
        {activities.map((item) => <option value={item.key} key={item.key}>{item.label}</option>)}
      </select>
      <select className="hs-select" value={minConfidence} onChange={(event) => { setMinConfidence(Number(event.target.value)); setPage(1) }}>
        <option value={0}>Any confidence</option>
        <option value={50}>Confidence ≥ 50%</option>
        <option value={75}>Confidence ≥ 75%</option>
        <option value={90}>Confidence ≥ 90%</option>
      </select>
      <span className="filter-count">{filtered.length} results</span>
      <button type="button" className="rt-secondary-btn" onClick={loadHistory} disabled={loading}>
        <RefreshCw size={12} style={{ marginRight: 5, verticalAlign: 'middle' }} />
        Refresh
      </button>
      <button type="button" className="rt-secondary-btn" onClick={exportCsv} disabled={!filtered.length}>
        <Download size={12} style={{ marginRight: 5, verticalAlign: 'middle' }} />
        Export CSV
      </button>
    </div>

    <div className="table-panel panel">
      <table>
        <thead>
          <tr>
            <th>Timestamp</th>
            <th>Activity</th>
            <th>Confidence</th>
            <th>Model version</th>
          </tr>
        </thead>
        <tbody>
          {visible.length ? visible.map((row, index) => {
            const rowKey = row.id ?? `${row.timestamp}-${index}`
            const isExpanded = expandedId === rowKey
            const conf = Number(row.confidence || 0) * 100
            const detected = Array.isArray(row.detected_activities) ? row.detected_activities : []
            return (
              <>
                <tr key={rowKey} className="hs-row-clickable" onClick={() => setExpandedId(isExpanded ? null : rowKey)}>
                  <td>{row.timestamp ? new Date(row.timestamp).toLocaleString() : '—'}</td>
                  <td><ActivityBadge activity={row.activity} /></td>
                  <td>
                    <div className="hs-conf-cell">
                      <span className="hs-conf-bar"><i style={{ width: `${Math.min(100, conf)}%` }} /></span>
                      <strong>{conf.toFixed(2)}%</strong>
                    </div>
                  </td>
                  <td>{row.modelVersion || 'WiMans HAR'}</td>
                </tr>
                {isExpanded && (
                  <tr key={`${rowKey}-detail`} className="hs-detail-row">
                    <td colSpan="4">
                      <div className="hs-detail-pills">
                        {detected.length
                          ? detected.map((entry) => (
                            <span className="hs-detail-pill" key={entry.activity}>
                              {getActivity(entry.activity).label}: {(Number(entry.confidence) * 100).toFixed(1)}%
                            </span>
                          ))
                          : <span className="hs-detail-pill">Primary: {getActivity(row.activity).label} ({conf.toFixed(1)}%)</span>}
                      </div>
                    </td>
                  </tr>
                )}
              </>
            )
          }) : (
            <tr><td colSpan="4" className="table-empty">No predictions match the current filters.</td></tr>
          )}
        </tbody>
      </table>
    </div>

    {filtered.length > 10 && (
      <div className="pagination">
        <button disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
        <span>Page {page} of {totalPages}</span>
        <button disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Next</button>
      </div>
    )}
  </PageFrame>
}

export function Analytics() {
  const [range, setRange] = useState('All recorded')
  const [predictions, setPredictions] = useState([])
  const [modelClasses, setModelClasses] = useState([])

  useEffect(() => {
    endpoints.predictions({ limit: 100 }).then(({ data }) => setPredictions(data?.data || [])).catch(() => {})
    endpoints.mlStatus().then(({ data }) => setModelClasses(data?.classes || [])).catch(() => {})

    const handleNewPrediction = (prediction) => {
      setPredictions((prev) => [prediction, ...prev].slice(0, 100))
    }

    socket.connect()
    socket.on('prediction', handleNewPrediction)
    return () => {
      socket.off('prediction', handleNewPrediction)
      socket.disconnect()
    }
  }, [])

  const rangeMsMap = {
    'Last 15 min': 15 * 60 * 1000,
    'Last 1 hour': 60 * 60 * 1000,
    'Last 24 hours': 24 * 60 * 60 * 1000,
    'All recorded': Infinity,
  }

  const now = Date.now()
  const cutoff = rangeMsMap[range] ?? Infinity
  const filtered = predictions.filter((row) => {
    if (cutoff === Infinity || !row.timestamp) return true
    const ts = new Date(row.timestamp).getTime()
    return Number.isFinite(ts) && now - ts <= cutoff
  })

  const totalDetections = filtered.length
  const avgConfidence = totalDetections
    ? (filtered.reduce((sum, item) => sum + Number(item.confidence || 0), 0) / totalDetections) * 100
    : null
  const fallCount = filtered.filter((item) => getActivity(item.activity).key === 'FALL').length

  const classMap = new Map()
  for (const row of filtered) {
    const item = getActivity(row.activity)
    const entry = classMap.get(item.key) || {
      key: item.key,
      name: item.label,
      color: item.color,
      count: 0,
      confSum: 0,
    }
    entry.count += 1
    entry.confSum += Number(row.confidence || 0) * 100
    classMap.set(item.key, entry)
  }

  const classStats = [...classMap.values()]
    .map((entry) => ({
      ...entry,
      avgConfidence: Number((entry.confSum / entry.count).toFixed(1)),
      share: totalDetections ? Number(((entry.count / totalDetections) * 100).toFixed(1)) : 0,
    }))
    .sort((left, right) => right.count - left.count)

  const dominant = classStats[0] || null
  const highestConfClass = [...classStats].sort((left, right) => right.avgConfidence - left.avgConfidence)[0] || null
  const lowestConfClass = [...classStats].sort((left, right) => left.avgConfidence - right.avgConfidence)[0] || null

  const timelineData = [...filtered]
    .slice(0, 30)
    .reverse()
    .map((row, index) => ({
      label: row.timestamp ? new Date(row.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : `#${index + 1}`,
      confidence: Number((Number(row.confidence || 0) * 100).toFixed(1)),
      activity: getActivity(row.activity).label,
    }))

  const radarKeys = modelClasses.length ? modelClasses : ['empty', 'nothing', 'walk', 'rotation', 'jump', 'wave', 'lie_down', 'pick_up', 'sit_down', 'stand_up']
  const radarData = radarKeys.map((rawKey) => {
    const item = getActivity(rawKey)
    let probSum = 0
    let probCount = 0
    for (const row of filtered) {
      const probs = row.all_probabilities || row.probabilities || {}
      const val = probs[rawKey] ?? probs[item.key]
      if (val !== undefined && Number.isFinite(Number(val))) {
        probSum += Number(val) * 100
        probCount += 1
      }
    }
    return {
      activity: item.label,
      score: probCount ? Number((probSum / probCount).toFixed(1)) : 0,
    }
  })

  return <PageFrame eyebrow="RESEARCH INSIGHTS" title="Analytics" description="Explore model class share, per-activity confidence, radar probability profiles, and prediction trends.">
    <div className="an-toolbar">
      <div className="an-ranges" role="tablist" aria-label="Observation window">
        {Object.keys(rangeMsMap).map((option) => (
          <button
            key={option}
            className={`an-range-btn ${range === option ? 'active' : ''}`}
            onClick={() => setRange(option)}
          >
            {option}
          </button>
        ))}
      </div>
      <span className="an-meta-note">Showing {totalDetections} of {predictions.length} recorded predictions</span>
    </div>

    <div className="an-kpis">
      <article className="panel an-kpi">
        <div className="an-kpi-top"><span>Total detections</span><Database size={16} /></div>
        <strong>{totalDetections}</strong>
        <span>In {range.toLowerCase()}</span>
      </article>
      <article className="panel an-kpi">
        <div className="an-kpi-top"><span>Average confidence</span><Zap size={16} /></div>
        <strong>{avgConfidence !== null ? `${avgConfidence.toFixed(1)}%` : '—'}</strong>
        <span>Mean across predictions</span>
      </article>
      <article className="panel an-kpi">
        <div className="an-kpi-top"><span>Dominant activity</span><TrendingUp size={16} /></div>
        <strong>{dominant ? dominant.name : '—'}</strong>
        <span>{dominant ? `${dominant.count} detections (${dominant.share}%)` : 'No data yet'}</span>
      </article>
      <article className="panel an-kpi">
        <div className="an-kpi-top"><span>Classes / Fall alerts</span><ShieldAlert size={16} /></div>
        <strong>{classStats.length} / {fallCount}</strong>
        <span>Active classes / FALL events</span>
      </article>
    </div>

    <div className="an-grid">
      <article className="panel an-card an-span-6">
        <div className="panel-header"><h3>Activity share</h3><span>{classStats.length} observed classes</span></div>
        {classStats.length ? (
          <div className="an-donut-wrap">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={classStats} dataKey="count" nameKey="name" innerRadius={56} outerRadius={92} paddingAngle={3}>
                  {classStats.map((entry) => <Cell key={entry.key} fill={entry.color} />)}
                </Pie>
                <Tooltip formatter={(value, name) => [`${value} detections`, name]} />
              </PieChart>
            </ResponsiveContainer>
            <div className="an-donut-legend">
              {classStats.map((entry) => (
                <div className="an-legend-item" key={entry.key}>
                  <div className="an-legend-left">
                    <span className="an-legend-dot" style={{ background: entry.color }} />
                    <span>{entry.name}</span>
                  </div>
                  <strong>{entry.share}%</strong>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="an-empty">No detections in this window yet.</div>
        )}
      </article>

      <article className="panel an-card an-span-6">
        <div className="panel-header"><h3>Mean confidence by activity</h3><span>Model certainty (%)</span></div>
        <div className="an-chart">
          {classStats.length ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={classStats} margin={{ top: 8, right: 12, left: -14, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#edf2f0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#6d7c7a' }} interval={0} angle={-20} textAnchor="end" height={44} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: '#8b9997' }} unit="%" />
                <Tooltip formatter={(value) => [`${value}%`, 'Avg confidence']} />
                <Bar dataKey="avgConfidence" radius={[6, 6, 0, 0]} maxBarSize={34}>
                  {classStats.map((entry) => <Cell key={entry.key} fill={entry.color} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="an-empty">Run predictions to compare per-class confidence.</div>
          )}
        </div>
      </article>

      <article className="panel an-card an-span-7">
        <div className="panel-header"><h3>Confidence timeline</h3><span>Last {timelineData.length} predictions</span></div>
        <div className="an-chart">
          {timelineData.length ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={timelineData} margin={{ top: 8, right: 12, left: -14, bottom: 8 }}>
                <defs>
                  <linearGradient id="anConfGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2f7f75" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#2f7f75" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#edf2f0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#8b9997' }} minTickGap={24} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: '#8b9997' }} unit="%" />
                <Tooltip formatter={(value, _name, props) => [`${value}% (${props.payload.activity})`, 'Confidence']} />
                <Area type="monotone" dataKey="confidence" stroke="#2f7f75" strokeWidth={2.2} fill="url(#anConfGradient)" />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="an-empty">No timeline predictions available in this window.</div>
          )}
        </div>
      </article>

      <article className="panel an-card an-span-5">
        <div className="panel-header"><h3>CSI probability radar</h3><span>Mean class activation (%)</span></div>
        <div className="an-chart">
          {filtered.length ? (
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radarData} outerRadius="70%">
                <PolarGrid stroke="#e3ece9" />
                <PolarAngleAxis dataKey="activity" tick={{ fontSize: 10, fill: '#5b6c6a' }} />
                <PolarRadiusAxis angle={30} domain={[0, 100]} tick={{ fontSize: 9, fill: '#94a2a0' }} />
                <Radar name="Mean probability" dataKey="score" stroke="#2f7f75" fill="#2f7f75" fillOpacity={0.25} />
                <Tooltip formatter={(value) => [`${value}%`, 'Mean probability']} />
              </RadarChart>
            </ResponsiveContainer>
          ) : (
            <div className="an-empty">Awaiting predictions with probability vectors.</div>
          )}
        </div>
      </article>

      <article className="panel an-card an-span-12">
        <div className="panel-header"><h3>Automated insights</h3><span>Computed from live session data</span></div>
        <div className="an-insights">
          <div className="an-insight-box">
            <span>Most frequent activity</span>
            <strong>{dominant ? `${dominant.name} (${dominant.share}%)` : 'No detections yet'}</strong>
            <p>{dominant ? `${dominant.count} windows classified as ${dominant.name} in the selected range.` : 'Stream CSI packets or run inference to populate insights.'}</p>
          </div>
          <div className="an-insight-box">
            <span>Highest model certainty</span>
            <strong>{highestConfClass ? `${highestConfClass.name} (${highestConfClass.avgConfidence}%)` : '—'}</strong>
            <p>{highestConfClass ? `Strongest average confidence across ${highestConfClass.count} detections.` : 'Awaiting sufficient predictions.'}</p>
          </div>
          <div className="an-insight-box">
            <span>Lowest certainty / Safety</span>
            <strong>{lowestConfClass ? `${lowestConfClass.name} (${lowestConfClass.avgConfidence}%)` : '—'}</strong>
            <p>{fallCount > 0 ? `${fallCount} FALL event(s) detected in this window.` : 'Zero FALL alerts recorded in this observation window.'}</p>
          </div>
        </div>
      </article>
    </div>
  </PageFrame>
}

export function CSISignal() {
  const [mode, setMode] = useState('file')
  const [samples, setSamples] = useState('')
  const [file, setFile] = useState(null)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const loadSampleMatrix = () => {
    const sampleWindow = Array.from({ length: 40 }, (_, t) =>
      Array.from({ length: 270 }, (__, s) =>
        Number((18 + 3.2 * Math.sin(0.25 * t + s * 0.04)).toFixed(3))
      )
    )
    setMode('json')
    setFile(null)
    setResult(null)
    setError('')
    setSamples(JSON.stringify(sampleWindow))
  }

  const runPrediction = async () => {
    setError('')
    setResult(null)
    setBusy(true)
    try {
      const response = mode === 'file'
        ? await endpoints.predictFile(file)
        : await endpoints.predict(JSON.parse(samples))
      setResult(response.data)
    } catch (requestError) {
      setError(requestError.response?.data?.error || 'Provide a valid .npy file or numeric CSI JSON array, then check that the ML service is running.')
    } finally {
      setBusy(false)
    }
  }

  const probData = result
    ? Object.entries(result.all_probabilities || result.probabilities || {})
      .map(([key, value]) => {
        const item = getActivity(key)
        return { name: item.label, score: Number((Number(value) * 100).toFixed(2)), color: item.color }
      })
      .sort((left, right) => right.score - left.score)
    : []

  const topActivity = result ? getActivity(result.activity) : null

  return <PageFrame eyebrow="RESEARCH TOOLS" title="CSI signal" description="Inspect and run offline inference on CSI amplitude .npy captures or numeric sample matrices.">
    <div className="rt-grid">
      <article className="panel rt-card rt-span-6">
        <div className="panel-header"><h3>Model input</h3><span>(T, 270) or (T, 3, 3, 30)</span></div>

        <div className="rt-tabs">
          <button className={`rt-tab ${mode === 'file' ? 'active' : ''}`} onClick={() => { setMode('file'); setError('') }}>Upload .npy file</button>
          <button className={`rt-tab ${mode === 'json' ? 'active' : ''}`} onClick={() => { setMode('json'); setError('') }}>JSON matrix</button>
        </div>

        {mode === 'file' ? (
          <label className="rt-dropzone">
            <input type="file" accept=".npy" onChange={(event) => { setFile(event.target.files?.[0] || null); setResult(null); setError('') }} />
            <span className="rt-drop-icon"><Upload size={19} /></span>
            <div>
              <strong>{file ? file.name : 'Choose a CSI amplitude .npy file'}</strong>
              <small>{file ? `${(file.size / 1024).toFixed(1)} KB · Ready for inference` : 'Supports 2D (T, 270) or 4D (T, 3, 3, 30) NumPy arrays'}</small>
            </div>
          </label>
        ) : (
          <textarea
            className="rt-textarea"
            value={samples}
            onChange={(event) => { setSamples(event.target.value); setError('') }}
            placeholder="Paste numeric JSON array shaped (T, 270) or (T, 3, 3, 30)..."
          />
        )}

        <div className="rt-actions">
          <button type="button" className="rt-secondary-btn" onClick={loadSampleMatrix}>Load sample (40×270)</button>
          <button
            className="button-primary"
            disabled={busy || (mode === 'file' ? !file : !samples.trim())}
            onClick={runPrediction}
          >
            <Play size={14} style={{ marginRight: 6, verticalAlign: 'middle' }} />
            {busy ? 'Running inference…' : 'Run model prediction'}
          </button>
        </div>

        {error && <p className="form-error" style={{ marginTop: 12 }}>{error}</p>}

        <div className="rt-specs">
          <div className="rt-spec"><span>Subcarrier features</span><strong>270 per packet (3×3×30)</strong></div>
          <div className="rt-spec"><span>Inference latency</span><strong>{result?.latency_ms ? `${result.latency_ms} ms` : '—'}</strong></div>
          <div className="rt-spec"><span>Model version</span><strong>{result?.modelVersion || 'WiMans Amp-Only'}</strong></div>
          <div className="rt-spec"><span>Signal status</span><strong>{result ? 'Inference complete' : 'Awaiting input'}</strong></div>
        </div>
      </article>

      <article className="panel rt-card rt-span-6">
        <div className="panel-header"><h3>Inference output</h3><span>Multi-label class scores</span></div>
        {result && topActivity ? (
          <>
            <div className="rt-result-hero">
              <div>
                <span>Primary prediction</span>
                <strong>{topActivity.label}</strong>
              </div>
              <div className="rt-result-conf">
                <span>Confidence</span>
                <strong>{(Number(result.confidence) * 100).toFixed(2)}%</strong>
              </div>
            </div>

            <div className="rt-chart-box">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={probData} layout="vertical" margin={{ top: 4, right: 16, left: 10, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#edf2f0" horizontal={false} />
                  <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 10, fill: '#8b9997' }} unit="%" />
                  <YAxis type="category" dataKey="name" width={78} tick={{ fontSize: 10, fill: '#526061' }} />
                  <Tooltip formatter={(value) => [`${value}%`, 'Probability']} />
                  <Bar dataKey="score" radius={[0, 5, 5, 0]} barSize={14}>
                    {probData.map((entry) => <Cell key={entry.name} fill={entry.color} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </>
        ) : (
          <div className="an-empty">Run inference on a `.npy` file or JSON matrix to inspect class probabilities.</div>
        )}
      </article>
    </div>
  </PageFrame>
}

export function Model() {
  const [status, setStatus] = useState(null)
  const [refreshing, setRefreshing] = useState(false)

  const loadStatus = () => {
    setRefreshing(true)
    endpoints.mlStatus()
      .then(({ data }) => setStatus(data))
      .catch(() => setStatus({ available: false, error: 'Backend unavailable' }))
      .finally(() => setRefreshing(false))
  }

  useEffect(() => {
    loadStatus()
  }, [])

  const ampOnly = status?.models?.ampOnly
  const multimodalV3 = status?.models?.multimodalV3
  const classes = status?.classes || multimodalV3?.classes || []

  return <PageFrame eyebrow="RESEARCH TOOLS" title="Model" description="Live deployment status, architecture specs, and supported activity classes for the WiMans inference models.">
    <div className="an-toolbar">
      <span className="an-meta-note">ML Service Endpoint: http://127.0.0.1:4100</span>
      <button className="rt-secondary-btn" onClick={loadStatus} disabled={refreshing}>
        <RefreshCw size={12} style={{ marginRight: 6, verticalAlign: 'middle' }} />
        {refreshing ? 'Checking…' : 'Refresh status'}
      </button>
    </div>

    <div className="rt-grid">
      <article className="panel rt-card rt-span-6">
        <div className="rt-model-head">
          <div>
            <h3 className="rt-model-title">{ampOnly?.modelVersion || status?.modelVersion || 'WiMans Amp-Only ResCNN-BiLSTM-Attn'}</h3>
            <p className="rt-model-sub">Primary real-time streaming & amplitude-only HAR model</p>
          </div>
          <span className={`rt-status-pill ${status?.available ? '' : 'offline'}`}>
            <Cpu size={12} />
            {status?.available ? `Online · ${String(status.device || 'cpu').toUpperCase()}` : 'Offline'}
          </span>
        </div>
        <div className="rt-specs">
          <div className="rt-spec"><span>Input tensor</span><strong>(T, 270) / (T, 3, 3, 30)</strong></div>
          <div className="rt-spec"><span>Sliding window</span><strong>2900 pkts (stride 500)</strong></div>
          <div className="rt-spec"><span>Framework</span><strong>{status?.available ? 'PyTorch' : 'Unavailable'}</strong></div>
          <div className="rt-spec"><span>Activity classes</span><strong>{classes.length || 10} classes</strong></div>
        </div>
      </article>

      <article className="panel rt-card rt-span-6">
        <div className="rt-model-head">
          <div>
            <h3 className="rt-model-title">{multimodalV3?.modelVersion || 'WiMans FiLM Two-Stream HAR v3'}</h3>
            <p className="rt-model-sub">Paired amplitude + phase multimodal model with headcount</p>
          </div>
          <span className={`rt-status-pill ${multimodalV3?.available ? '' : 'offline'}`}>
            <Cpu size={12} />
            {multimodalV3?.available ? `Online · ${String(multimodalV3.device || 'cpu').toUpperCase()}` : 'Offline'}
          </span>
        </div>
        <div className="rt-specs">
          <div className="rt-spec"><span>Input streams</span><strong>Amplitude + Phase .npy</strong></div>
          <div className="rt-spec"><span>Context conditioning</span><strong>Environment + Wi-Fi band</strong></div>
          <div className="rt-spec"><span>Headcount estimation</span><strong>{multimodalV3?.headcount ? 'Enabled' : 'Disabled'}</strong></div>
          <div className="rt-spec"><span>Activity classes</span><strong>{multimodalV3?.classes?.length || classes.length || 10} classes</strong></div>
        </div>
      </article>

      <article className="panel rt-card rt-span-12">
        <div className="panel-header"><h3>Supported activity classes</h3><span>{classes.length} model outputs</span></div>
        <div className="rt-classes-grid">
          {(classes.length ? classes : ['empty', 'nothing', 'walk', 'rotation', 'jump', 'wave', 'lie_down', 'pick_up', 'sit_down', 'stand_up']).map((raw) => {
            const item = getActivity(raw)
            return (
              <div className="rt-class-chip" key={raw}>
                <span className="rt-class-dot" style={{ background: item.color }} />
                <span>{item.label}</span>
              </div>
            )
          })}
        </div>
      </article>
    </div>
  </PageFrame>
}

const DEFAULT_SETTINGS = {
  density: true,
  stream: true,
  alerts: true,
  diagnostics: true,
  minConfidencePercent: 50,
}

export function Settings() {
  const [config, setConfig] = useState(() => {
    try {
      const saved = localStorage.getItem('wifisense_settings')
      return saved ? { ...DEFAULT_SETTINGS, ...JSON.parse(saved) } : DEFAULT_SETTINGS
    } catch {
      return DEFAULT_SETTINGS
    }
  })
  const [savedNotice, setSavedNotice] = useState(false)
  const [fallAlerts, setFallAlerts] = useState([])
  const [systemStatus, setSystemStatus] = useState(null)

  const loadDiagnostics = () => {
    endpoints.status().then(({ data }) => setSystemStatus(data)).catch(() => {})
    endpoints.fallAlerts().then(({ data }) => setFallAlerts(data?.data || [])).catch(() => {})
  }

  useEffect(() => {
    loadDiagnostics()
  }, [])

  useEffect(() => {
    try {
      localStorage.setItem('wifisense_settings', JSON.stringify(config))
      document.body.dataset.density = config.density ? 'compact' : 'comfortable'
    } catch {}
  }, [config])

  const updateSetting = (key, value) => {
    setConfig((prev) => ({ ...prev, [key]: value }))
    setSavedNotice(true)
    setTimeout(() => setSavedNotice(false), 1800)
  }

  const resetDefaults = () => {
    setConfig(DEFAULT_SETTINGS)
    setSavedNotice(true)
    setTimeout(() => setSavedNotice(false), 1800)
  }

  const acknowledgeAlert = async (id) => {
    try {
      await endpoints.acknowledgeFallAlert(id)
      setFallAlerts((prev) => prev.map((item) => (item.id === id ? { ...item, acknowledged: true } : item)))
    } catch {}
  }

  const toggleItems = [
    ['Appearance', 'Compact data density', 'Use tighter spacing across workspace tables and cards', 'density'],
    ['Detection', 'Real-time Socket.IO stream', 'Automatically update panels when new predictions arrive', 'stream'],
    ['Notifications', 'Fall detection alerts', 'Track and highlight FALL events from the model', 'alerts'],
    ['System', 'Service diagnostics', 'Show live backend, MySQL, and ML service status', 'diagnostics'],
  ]

  return <PageFrame eyebrow="SYSTEM" title="Settings" description="Configure persistent workspace preferences, confidence thresholds, and fall alert acknowledgements.">
    <div className="an-toolbar">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span className="an-meta-note">Preferences are saved automatically in this browser.</span>
        {savedNotice && <span className="st-saved-badge">Saved</span>}
      </div>
      <button type="button" className="rt-secondary-btn" onClick={resetDefaults}>
        <RotateCcw size={12} style={{ marginRight: 6, verticalAlign: 'middle' }} />
        Reset defaults
      </button>
    </div>

    <div className="st-grid">
      <div className="st-span-7 st-list">
        {toggleItems.map(([section, label, detail, key]) => (
          <article className="panel st-row" key={key}>
            <div>
              <span className="setting-section">{section}</span>
              <h3>{label}</h3>
              <p>{detail}</p>
            </div>
            <button
              className={`toggle ${config[key] ? 'on' : ''}`}
              aria-label={`Toggle ${label}`}
              onClick={() => updateSetting(key, !config[key])}
            >
              <span />
            </button>
          </article>
        ))}

        <article className="panel st-slider-row">
          <div className="st-slider-head">
            <div>
              <span className="setting-section">Inference display</span>
              <h3 style={{ margin: '6px 0 2px', fontSize: 14 }}>Minimum confidence highlight</h3>
            </div>
            <strong>{config.minConfidencePercent}%</strong>
          </div>
          <input
            type="range"
            min="0"
            max="95"
            step="5"
            value={config.minConfidencePercent}
            onChange={(event) => updateSetting('minConfidencePercent', Number(event.target.value))}
            className="st-slider"
          />
        </article>
      </div>

      <div className="st-span-5 st-list">
        <article className="panel rt-card">
          <div className="panel-header">
            <h3>Service health</h3>
            <button type="button" className="rt-secondary-btn" onClick={loadDiagnostics}>Check</button>
          </div>
          <div className="rt-specs" style={{ marginTop: 0, paddingTop: 0, borderTop: 0 }}>
            <div className="rt-spec"><span>Backend API</span><strong>{systemStatus?.api?.connected ? 'Connected' : 'Unavailable'}</strong></div>
            <div className="rt-spec"><span>MySQL DB</span><strong>{systemStatus?.database?.connected ? 'Connected' : 'Offline'}</strong></div>
            <div className="rt-spec"><span>ML Service</span><strong>{systemStatus?.mlService?.available ? 'Ready' : 'Offline'}</strong></div>
            <div className="rt-spec"><span>Socket.IO</span><strong>{systemStatus?.socket?.connected ? 'Active' : 'Offline'}</strong></div>
          </div>
        </article>

        <article className="panel rt-card">
          <div className="panel-header"><h3>Fall alert log</h3><span>{fallAlerts.length} events</span></div>
          {fallAlerts.length ? (
            <div className="st-alert-list">
              {fallAlerts.slice(0, 5).map((alert, idx) => (
                <div className={`st-alert-item ${alert.acknowledged ? 'acked' : ''}`} key={alert.id || idx}>
                  <div>
                    <strong>FALL ({(Number(alert.confidence || 0) * 100).toFixed(1)}%)</strong>
                    <div style={{ color: '#7c8b89' }}>{alert.detectedAt ? new Date(alert.detectedAt).toLocaleString() : 'Recent'}</div>
                  </div>
                  {alert.acknowledged ? (
                    <span style={{ color: '#2f7f75', fontWeight: 700 }}><CheckCircle2 size={14} style={{ verticalAlign: 'middle' }} /> Acked</span>
                  ) : (
                    <button type="button" className="rt-secondary-btn" onClick={() => acknowledgeAlert(alert.id)}>Acknowledge</button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="an-empty" style={{ height: 120 }}>No FALL alerts recorded.</div>
          )}
        </article>
      </div>
    </div>
  </PageFrame>
}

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
