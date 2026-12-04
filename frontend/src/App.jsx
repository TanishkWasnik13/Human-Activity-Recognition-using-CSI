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
import { activities, getActivity } from './data/activityConfig'
import { Analytics, CSISignal, History, LiveMonitoring, Model, Settings } from './pages/WorkspacePages'
import './pages/WorkspacePages.css'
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
  const [systemStatus, setSystemStatus] = useState(null)
  const [socketConnected, setSocketConnected] = useState(false)
  const location = useLocation()
  const currentActivity = getActivity(latestPrediction?.activity)
  const pageTitle = location.pathname === '/' ? 'Dashboard' : navGroups.flatMap((group) => group.items).find((item) => item.to === location.pathname)?.label ?? 'Dashboard'

  useEffect(() => {
    endpoints.latestPrediction().then(({ data }) => data && setLatestPrediction(data)).catch(() => {})
    endpoints.status().then(({ data }) => setSystemStatus(data)).catch(() => {})
    const handleConnect = () => setSocketConnected(true)
    const handleDisconnect = () => setSocketConnected(false)
    socket.connect()
    setSocketConnected(socket.connected)
    socket.on('connect', handleConnect)
    socket.on('disconnect', handleDisconnect)
    socket.on('prediction', setLatestPrediction)
    return () => {
      socket.off('connect', handleConnect)
      socket.off('disconnect', handleDisconnect)
      socket.off('prediction', setLatestPrediction)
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
        <div className="page-content"><Routes><Route path="/" element={<Dashboard activity={currentActivity} prediction={latestPrediction} systemStatus={systemStatus} socketConnected={socketConnected} />} /><Route path="/monitoring" element={<LiveMonitoring />} /><Route path="/history" element={<History />} /><Route path="/analytics" element={<Analytics />} /><Route path="/csi-signal" element={<CSISignal />} /><Route path="/model" element={<Model />} /><Route path="/settings" element={<Settings />} /><Route path="*" element={<Placeholder title={pageTitle} />} /></Routes></div>
      </main>
    </div>
  )
}

function Dashboard({ activity, prediction, systemStatus, socketConnected }) {
  const ActivityIcon = activity.icon
  const currentProbabilities = prediction?.probabilities
    ? Object.entries(prediction.probabilities).map(([key, value]) => [key, Number(value) * 100])
    : []
  const predictionTime = prediction?.timestamp ? new Date(prediction.timestamp).toLocaleTimeString() : null
  return <>
    <section className="page-intro"><div><p className="eyebrow accent">OVERVIEW / REAL-TIME</p><h2>Good morning, research team.</h2><p className="intro-copy">A calm view of the latest activity signals across your monitored space.</p></div><div className="intro-meta"><span className="live-pulse" /> <span>{systemStatus?.mlService?.available ? 'Model ready' : 'Waiting for inference model'}</span><span className="meta-divider" /> {predictionTime || 'No prediction yet'}</div></section>
    <section className="dashboard-grid">
      <article className="activity-hero panel"><div className="panel-kicker"><span>Current activity</span><span className="tag tag-live"><span className="status-dot" />{prediction ? 'LIVE' : 'WAITING'}</span></div><div className="activity-hero-main"><div className="activity-orbit"><div className="activity-icon"><ActivityIcon size={37} strokeWidth={1.7} /></div><div className="orbit-ring" /></div><div><div className="activity-name">{prediction ? activity.key : '—'}</div><div className="activity-label">{prediction ? 'Model prediction received' : 'Awaiting CSI input'}</div></div></div><div className="confidence-row"><div><span className="metric-label">Model confidence</span><strong>{prediction ? (prediction.confidence * 100).toFixed(2) : '—'}{prediction && <span>%</span>}</strong></div><div className="confidence-bar"><span style={{ width: `${prediction ? prediction.confidence * 100 : 0}%` }} /></div></div><div className="hero-footer"><span><ShieldCheck size={15} /> {prediction?.modelVersion || 'No model prediction yet'}</span><span>{predictionTime || 'Run a CSI prediction to begin'}</span></div></article>
      <div className="kpi-stack"><KpiCard label="Total detections" value="1,284" delta="+12.6%" note="vs. last 7 days" icon={Database} /><KpiCard label="Session duration" value="02:18:42" delta="Active" note="since 08:24 today" icon={Radio} /><KpiCard label="Average confidence" value="93.8%" delta="+2.1%" note="vs. last session" icon={Gauge} /></div>
      <article className="panel probability-panel"><PanelHeader title="Probability breakdown" meta={`${currentProbabilities.length} classes`} /><div className="probability-list">{currentProbabilities.map(([key, value]) => { const item = getActivity(key); return <div className={`probability-item ${key === activity.key ? 'selected' : ''}`} key={key}><span className="probability-label"><span className="probability-swatch" style={{ background: item.color }} />{item.label}</span><span className="probability-track"><span style={{ width: `${Math.max(value, 1.5)}%`, background: item.color }} /></span><strong>{value.toFixed(2)}%</strong></div> })}{!currentProbabilities.length && <p className="table-empty">Probability scores appear after a prediction.</p>}</div></article>
      <article className="panel timeline-panel"><PanelHeader title="Recent activity" meta={predictionTime || 'No predictions'} />{prediction ? <div className="timeline"><div className="timeline-item"><div className="timeline-marker positive"><ActivityIcon size={14} /></div><div className="timeline-content"><div><strong>{activity.label}</strong><span>{predictionTime}</span></div><div><span className="timeline-confidence">{(prediction.confidence * 100).toFixed(2)}%</span><span className="current-pill">Latest</span></div></div></div></div> : <p className="table-empty">Predictions from the CSI signal page will appear here.</p>}<NavLink className="text-link" to="/history">View full history <ChevronRight size={14} /></NavLink></article>
      <article className="panel distribution-panel"><PanelHeader title="Activity distribution" meta="Last 7 days" /><div className="mini-chart"><div className="chart-grid-lines"><span /><span /><span /><span /></div><div className="chart-bars">{chartData.map((day) => <div className="chart-column" key={day.name}><div className="bars"><i style={{ height: `${day.walk}%`, background: '#2f7f75' }} /><i style={{ height: `${day.stand}%`, background: '#5a9c85' }} /><i style={{ height: `${day.sit}%`, background: '#c59252' }} /></div><span>{day.name}</span></div>)}</div></div><div className="chart-legend"><span><i style={{ background: '#2f7f75' }} />Walk</span><span><i style={{ background: '#5a9c85' }} />Stand</span><span><i style={{ background: '#c59252' }} />Sit</span></div></article>
      <article className="panel system-panel"><PanelHeader title="System status" meta="All services" /><div className="system-list"><SystemStatus label="API service" detail="HTTP API" connected={systemStatus?.api?.connected ?? true} /><SystemStatus label="MySQL database" detail={systemStatus?.database?.detail || 'Checking connection'} connected={systemStatus?.database?.connected ?? false} /><SystemStatus label="ML inference service" detail={systemStatus?.mlService?.modelVersion || systemStatus?.mlService?.error || 'Checking connection'} connected={systemStatus?.mlService?.available ?? false} /><SystemStatus label="Demo prediction stream" detail={systemStatus?.mockService?.connected ? 'Generating simulated predictions' : 'Disabled; using model inference'} connected={systemStatus?.mockService?.connected ?? false} /><SystemStatus label="Socket connection" detail="Live prediction events" connected={socketConnected} /></div><div className="system-note"><CircleHelp size={15} /><span>Upload a CSI amplitude file or send a sample array to run inference.</span></div></article>
    </section>
  </>
}

function KpiCard({ label, value, delta, note, icon: Icon }) { return <article className="panel kpi-card"><div className="kpi-top"><span className="kpi-label">{label}</span><Icon size={17} /></div><strong>{value}</strong><div><span className="kpi-delta">{delta}</span><span className="kpi-note">{note}</span></div></article> }
function PanelHeader({ title, meta }) { return <div className="panel-header"><h3>{title}</h3><span>{meta}</span></div> }
function SystemStatus({ label, detail, connected }) { return <div className="system-status-row"><span className={`status-dot ${connected ? '' : 'status-offline'}`} /><div><strong>{label}</strong><span>{detail}</span></div><span className={`status-connected ${connected ? '' : 'status-disconnected'}`}>{connected ? 'Connected' : 'Unavailable'}</span></div> }
function Placeholder({ title }) { return <section className="empty-page"><div className="empty-icon"><Activity size={24} /></div><p className="eyebrow accent">WORKSPACE MODULE</p><h2>{title}</h2><p>This module is scaffolded and ready for the backend data contract. The dashboard is currently running on clearly labelled demo data.</p><NavLink className="button-primary" to="/">Return to dashboard</NavLink></section> }

export default App
