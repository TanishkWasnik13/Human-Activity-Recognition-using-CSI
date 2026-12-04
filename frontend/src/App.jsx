import { useEffect, useState } from 'react'
import { NavLink, Route, Routes, useLocation } from 'react-router-dom'
import {
  Activity,
  BarChart3,
  Bell,
  ChevronRight,
  CircleHelp,
  Database,
  Gauge,
  LayoutDashboard,
  Menu,
  Radio,
  Settings as SettingsIcon,
  ShieldCheck,
  SlidersHorizontal,
  Wifi,
  X,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { activities, getActivity } from './data/activityConfig'
import { Analytics, CSISignal, History, LiveMonitoring, Model, Settings } from './pages/WorkspacePages'
import './pages/WorkspacePages.css'
import './pages/Dashboard.css'
import { endpoints } from './services/api'
import { socket } from './services/socket'

const navGroups = [
  {
    label: 'Workspace',
    items: [
      { to: '/', label: 'Dashboard', icon: LayoutDashboard },
      { to: '/monitoring', label: 'Live monitoring', icon: Radio },
      { to: '/history', label: 'History', icon: Activity },
      { to: '/analytics', label: 'Analytics', icon: BarChart3 },
    ],
  },
  {
    label: 'Research tools',
    items: [
      { to: '/csi-signal', label: 'CSI signal', icon: Wifi },
      { to: '/model', label: 'Model', icon: Gauge },
    ],
  },
  {
    label: 'System',
    items: [{ to: '/settings', label: 'Settings', icon: Settings }],
      items: [{ to: '/settings', label: 'Settings', icon: SettingsIcon }],
  },
]

const chartData = [
  { name: 'Mon', walk: 42, stand: 31, sit: 24 },
  { name: 'Tue', walk: 54, stand: 38, sit: 29 },
  { name: 'Wed', walk: 47, stand: 42, sit: 35 },
  { name: 'Thu', walk: 68, stand: 46, sit: 31 },
  { name: 'Fri', walk: 61, stand: 51, sit: 38 },
  { name: 'Sat', walk: 76, stand: 35, sit: 27 },
  { name: 'Sun', walk: 64, stand: 44, sit: 32 },
]

function App() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [latestPrediction, setLatestPrediction] = useState(null)
  const [recentPredictions, setRecentPredictions] = useState([])
  const [activityDistribution, setActivityDistribution] = useState([])
  const [systemStatus, setSystemStatus] = useState(null)
  const [socketConnected, setSocketConnected] = useState(false)
  const location = useLocation()
  const currentActivity = getActivity(latestPrediction?.activity)
  const pageTitle = location.pathname === '/' ? 'Dashboard' : navGroups.flatMap((group) => group.items).find((item) => item.to === location.pathname)?.label ?? 'Dashboard'

  useEffect(() => {
    const refreshDashboardData = () => {
      endpoints.latestPrediction().then(({ data }) => data && setLatestPrediction(data)).catch(() => {})
      endpoints.predictions({ limit: 40 }).then(({ data }) => setRecentPredictions(data?.data || [])).catch(() => {})
      endpoints.distribution().then(({ data }) => setActivityDistribution(data?.data || [])).catch(() => {})
      endpoints.status().then(({ data }) => setSystemStatus(data)).catch(() => {})
    }

    refreshDashboardData()
    const handleConnect = () => setSocketConnected(true)
    const handleDisconnect = () => setSocketConnected(false)
    const handleNewPrediction = (prediction) => {
      setLatestPrediction(prediction)
      setRecentPredictions((prev) => [prediction, ...prev].slice(0, 40))
      endpoints.distribution().then(({ data }) => setActivityDistribution(data?.data || [])).catch(() => {})
    }

    socket.connect()
    setSocketConnected(socket.connected)
    socket.on('connect', handleConnect)
    socket.on('disconnect', handleDisconnect)
    socket.on('prediction', handleNewPrediction)
    return () => {
      socket.off('connect', handleConnect)
      socket.off('disconnect', handleDisconnect)
      socket.off('prediction', handleNewPrediction)
      socket.disconnect()
    }
  }, [])

  return (
    <div className="app-shell">
      <aside className={`sidebar ${sidebarOpen ? 'is-open' : ''}`}>
        <div className="brand-lockup">
          <div className="brand-mark"><Wifi size={19} strokeWidth={2.4} /></div>
          <div><strong>WiFiSense</strong><span>HAR research console</span></div>
          <button className="icon-button sidebar-close" aria-label="Close navigation" onClick={() => setSidebarOpen(false)}><X size={18} /></button>
        </div>
        <div className="sidebar-rule" />
        <nav className="sidebar-nav" aria-label="Main navigation">
          {navGroups.map((group) => (
            <div className="nav-group" key={group.label}>
              <span className="nav-group-label">{group.label}</span>
              {group.items.map(({ to, label, icon: Icon }) => (
                <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} onClick={() => setSidebarOpen(false)}>
                  <Icon size={17} strokeWidth={1.8} />
                  <span>{label}</span>
                  {label === 'Live monitoring' && <span className="live-dot" />}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div className="connection-mini"><span className="status-dot" /><span>System nominal</span><ChevronRight size={14} /></div>
          <div className="profile-mini"><div className="avatar">RS</div><div><strong>Research studio</strong><span>Administrator</span></div><SlidersHorizontal size={15} /></div>
        </div>
      </aside>
      {sidebarOpen && <button className="sidebar-backdrop" aria-label="Close navigation" onClick={() => setSidebarOpen(false)} />}

      <main className="main-shell">
        <header className="topbar">
          <div className="topbar-left"><button className="icon-button mobile-menu" aria-label="Open navigation" onClick={() => setSidebarOpen(true)}><Menu size={21} /></button><div><span className="eyebrow">Workspace / {pageTitle}</span><h1>{pageTitle}</h1></div></div>
          <div className="topbar-actions"><div className="stream-status"><span className={`status-dot ${socketConnected ? '' : 'status-offline'}`} /><span>Live stream</span><b>{socketConnected ? 'Connected' : 'Disconnected'}</b></div><button className="icon-button" aria-label="Notifications"><Bell size={18} /><span className="notification-dot" /></button><div className="topbar-avatar">RS</div></div>
        </header>
        <div className="page-content"><Routes><Route path="/" element={<Dashboard activity={currentActivity} prediction={latestPrediction} recentPredictions={recentPredictions} distribution={activityDistribution} systemStatus={systemStatus} socketConnected={socketConnected} />} /><Route path="/monitoring" element={<LiveMonitoring />} /><Route path="/history" element={<History />} /><Route path="/analytics" element={<Analytics />} /><Route path="/csi-signal" element={<CSISignal />} /><Route path="/model" element={<Model />} /><Route path="/settings" element={<Settings />} /><Route path="*" element={<Placeholder title={pageTitle} />} /></Routes></div>
      </main>
    </div>
  )
}

function Dashboard({ activity, prediction, recentPredictions, distribution, systemStatus, socketConnected }) {
  const ActivityIcon = activity.icon
  const modelClasses = systemStatus?.mlService?.classes || []
  const probabilitySource = prediction?.probabilities || prediction?.all_probabilities || {}
  const allProbabilities = (
    Object.keys(probabilitySource).length
      ? Object.entries(probabilitySource)
      : modelClasses.map((name) => [name, 0])
  )
    .map(([key, value]) => {
      const item = getActivity(key)
      return {
        key: item.key,
        label: item.label,
        color: item.color,
        percent: Number((Number(value) * 100).toFixed(2)),
      }
    })
    .sort((left, right) => right.percent - left.percent)

  const detectedActivities = (prediction?.detected_activities || [])
    .map((entry) => ({
      ...entry,
      item: getActivity(entry.activity),
      percent: (Number(entry.confidence) * 100).toFixed(1),
    }))

  const distributionChart = (distribution?.length ? distribution : modelClasses.map((name) => ({ activity: name, count: 0 })))
    .map((entry) => {
      const item = getActivity(entry.activity)
      return {
        name: item.label,
        count: Number(entry.count || 0),
        color: item.color,
      }
    })

  const confidenceTrend = [...recentPredictions]
    .slice(0, 16)
    .reverse()
    .map((row, index) => ({
      index: `#${index + 1}`,
      time: row.timestamp ? new Date(row.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : `#${index + 1}`,
      confidence: Number((Number(row.confidence || 0) * 100).toFixed(1)),
      activity: getActivity(row.activity).label,
    }))

  const totalDetections = recentPredictions.length
  const avgConfidence = totalDetections
    ? (recentPredictions.reduce((sum, item) => sum + Number(item.confidence || 0), 0) / totalDetections) * 100
    : null
  const uniqueDetected = new Set(recentPredictions.map((item) => getActivity(item.activity).key)).size
  const predictionTime = prediction?.timestamp ? new Date(prediction.timestamp).toLocaleTimeString() : null
  const headcount = prediction?.headcount?.count ?? prediction?.person_count

  return <>
    <section className="dash-intro">
      <div>
        <p className="eyebrow accent">OVERVIEW / REAL-TIME</p>
        <h2>Activity intelligence</h2>
        <p className="dash-intro-sub">Live model predictions, class probabilities, and activity distribution across your CSI stream.</p>
      </div>
      <div className="dash-live-pill">
        <span className="live-pulse" />
        <span>{systemStatus?.mlService?.available ? `Model ready · ${String(systemStatus.mlService.device || 'cpu').toUpperCase()}` : 'Waiting for inference model'}</span>
        <span className="meta-divider" />
        <span>{predictionTime || 'No prediction yet'}</span>
      </div>
    </section>

    <section className="dash-grid">
      <article className="dash-hero">
        <div className="dash-hero-top">
          <span>Latest model prediction</span>
          <span className="tag tag-live"><span className="status-dot" />{prediction ? 'LIVE' : 'WAITING'}</span>
        </div>

        <div className="dash-hero-main">
          <div className="dash-hero-icon"><ActivityIcon size={32} strokeWidth={1.8} /></div>
          <div>
            <div className="dash-hero-name">{prediction ? activity.label : 'Awaiting CSI'}</div>
            <div className="dash-hero-meta">
              {prediction
                ? `Confidence ${(prediction.confidence * 100).toFixed(2)}%${headcount !== undefined && headcount !== null ? ` · ${headcount} ${headcount === 1 ? 'person' : 'people'} estimated` : ''}`
                : 'Connect the receiver in Live Monitoring or run CSI inference'}
            </div>
          </div>
        </div>

        {detectedActivities.length > 0 && (
          <div className="dash-detected-pills">
            {detectedActivities.map((entry) => (
              <span className="dash-detected-pill" key={entry.item.key}>
                {entry.item.label} · {entry.percent}%
              </span>
            ))}
          </div>
        )}

        <div className="dash-hero-footer">
          <span><ShieldCheck size={14} /> {prediction?.modelVersion || systemStatus?.mlService?.modelVersion || 'WiMans HAR'}</span>
          <span>{predictionTime || 'No active window'}</span>
        </div>
      </article>

      <div className="dash-kpis">
        <article className="panel dash-kpi">
          <div className="dash-kpi-top"><span>Total detections</span><Database size={16} /></div>
          <strong className="dash-kpi-value">{totalDetections}</strong>
          <span className="dash-kpi-sub">{uniqueDetected} distinct activities observed</span>
        </article>
        <article className="panel dash-kpi">
          <div className="dash-kpi-top"><span>Average confidence</span><Gauge size={16} /></div>
          <strong className="dash-kpi-value">{avgConfidence !== null ? `${avgConfidence.toFixed(1)}%` : '—'}</strong>
          <span className="dash-kpi-sub">Across recent model windows</span>
        </article>
        <article className="panel dash-kpi">
          <div className="dash-kpi-top"><span>Model classes</span><Radio size={16} /></div>
          <strong className="dash-kpi-value">{modelClasses.length || allProbabilities.length || 10}</strong>
          <span className="dash-kpi-sub">{socketConnected ? 'Real-time stream active' : 'Stream disconnected'}</span>
        </article>
      </div>

      <article className="panel dash-card dash-span-7">
        <PanelHeader title="Activity detections by class" meta={`${distributionChart.length} model classes`} />
        <div className="dash-chart-wrap">
          {distributionChart.length ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={distributionChart} margin={{ top: 8, right: 12, left: -16, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#edf2f0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#6d7c7a' }} interval={0} angle={-22} textAnchor="end" height={46} />
                <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: '#8b9997' }} />
                <Tooltip
                  contentStyle={{ borderRadius: 8, border: '1px solid #dce6e2', fontSize: 12 }}
                  formatter={(value) => [`${value} detections`, 'Count']}
                />
                <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={32}>
                  {distributionChart.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="dash-empty-chart">No activity distribution available yet.</div>
          )}
        </div>
      </article>

      <article className="panel dash-card dash-span-5">
        <PanelHeader title="Class probability breakdown" meta={`${allProbabilities.length} classes`} />
        <div className="dash-prob-grid">
          {allProbabilities.map((item) => (
            <div className={`dash-prob-row ${item.key === activity.key && prediction ? 'is-top' : ''}`} key={item.key}>
              <span className="dash-prob-name">
                <span className="dash-prob-dot" style={{ background: item.color }} />
                {item.label}
              </span>
              <span className="dash-prob-track">
                <i style={{ width: `${Math.max(item.percent, 1.5)}%`, background: item.color }} />
              </span>
              <strong>{item.percent.toFixed(1)}%</strong>
            </div>
          ))}
        </div>
      </article>

      <article className="panel dash-card dash-span-7">
        <PanelHeader title="Confidence trend" meta={`Last ${confidenceTrend.length} predictions`} />
        <div className="dash-chart-wrap">
          {confidenceTrend.length ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={confidenceTrend} margin={{ top: 8, right: 12, left: -16, bottom: 4 }}>
                <defs>
                  <linearGradient id="dashConfidenceFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2f7f75" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#2f7f75" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#edf2f0" vertical={false} />
                <XAxis dataKey="time" tick={{ fontSize: 10, fill: '#8b9997' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: '#8b9997' }} unit="%" />
                <Tooltip
                  contentStyle={{ borderRadius: 8, border: '1px solid #dce6e2', fontSize: 12 }}
                  formatter={(value, _name, props) => [`${value}% (${props.payload.activity})`, 'Confidence']}
                />
                <Area type="monotone" dataKey="confidence" stroke="#2f7f75" strokeWidth={2.2} fill="url(#dashConfidenceFill)" />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="dash-empty-chart">Run predictions to plot model confidence over time.</div>
          )}
        </div>
      </article>

      <article className="panel dash-card dash-span-5">
        <PanelHeader title="Recent model predictions" meta={`${Math.min(recentPredictions.length, 5)} latest`} />
        {recentPredictions.length ? (
          <div className="dash-recent-list">
            {recentPredictions.slice(0, 5).map((row, index) => {
              const item = getActivity(row.activity)
              const RowIcon = item.icon
              return (
                <div className="dash-recent-row" key={row.id || `${row.timestamp}-${index}`}>
                  <div className="dash-recent-left">
                    <span className="dash-recent-badge" style={{ background: item.color }}><RowIcon size={14} /></span>
                    <div>
                      <strong>{item.label}</strong>
                      <small>{row.modelVersion || 'WiMans HAR'}</small>
                    </div>
                  </div>
                  <div className="dash-recent-right">
                    <strong>{(Number(row.confidence || 0) * 100).toFixed(1)}%</strong>
                    <small>{row.timestamp ? new Date(row.timestamp).toLocaleTimeString() : '—'}</small>
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
          <div className="dash-empty-chart">No predictions recorded yet.</div>
        )}
        <NavLink className="text-link" to="/history">View full history <ChevronRight size={14} /></NavLink>
      </article>

      <article className="panel system-panel dash-span-12">
        <PanelHeader title="System status" meta="All services" />
        <div className="system-list">
          <SystemStatus label="API service" detail="HTTP API" connected={systemStatus?.api?.connected ?? true} />
          <SystemStatus label="MySQL database" detail={systemStatus?.database?.detail || 'Checking connection'} connected={systemStatus?.database?.connected ?? false} />
          <SystemStatus label="ML inference service" detail={systemStatus?.mlService?.modelVersion || systemStatus?.mlService?.error || 'Checking connection'} connected={systemStatus?.mlService?.available ?? false} />
          <SystemStatus label="Socket connection" detail="Live prediction & CSI wave events" connected={socketConnected} />
        </div>
      </article>
    </section>
  </>
}

function KpiCard({ label, value, delta, note, icon: Icon }) { return <article className="panel kpi-card"><div className="kpi-top"><span className="kpi-label">{label}</span><Icon size={17} /></div><strong>{value}</strong><div><span className="kpi-delta">{delta}</span><span className="kpi-note">{note}</span></div></article> }
function PanelHeader({ title, meta }) { return <div className="panel-header"><h3>{title}</h3><span>{meta}</span></div> }
function SystemStatus({ label, detail, connected }) { return <div className="system-status-row"><span className={`status-dot ${connected ? '' : 'status-offline'}`} /><div><strong>{label}</strong><span>{detail}</span></div><span className={`status-connected ${connected ? '' : 'status-disconnected'}`}>{connected ? 'Connected' : 'Unavailable'}</span></div> }
function Placeholder({ title }) { return <section className="empty-page"><div className="empty-icon"><Activity size={24} /></div><p className="eyebrow accent">WORKSPACE MODULE</p><h2>{title}</h2><p>This module is scaffolded and ready for the backend data contract. The dashboard is currently running on clearly labelled demo data.</p><NavLink className="button-primary" to="/">Return to dashboard</NavLink></section> }

export default App
