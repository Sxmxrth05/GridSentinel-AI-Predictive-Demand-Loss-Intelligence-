import React, { useState, useRef, useEffect, useCallback } from 'react';
import Login from './components/Login';
import TheftChart from './components/Theftchart';
import axios from 'axios';
import {
  AreaChart, Area, LineChart, Line,
  XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid
} from 'recharts';
import './App.css';

const API = 'http://localhost:8000/api';

/* ═══════════════════════════════════════════════════════════
   MOCK STATIC DATA
═══════════════════════════════════════════════════════════ */
const DEMAND_DATA = [
  { h: '00', actual: 510, pred: 528 }, { h: '01', actual: 478, pred: 491 }, { h: '02', actual: 455, pred: 469 },
  { h: '03', actual: 441, pred: 455 }, { h: '04', actual: 448, pred: 460 }, { h: '05', actual: 490, pred: 505 },
  { h: '06', actual: 598, pred: 615 }, { h: '07', actual: 742, pred: 760 }, { h: '08', actual: 880, pred: 902 },
  { h: '09', actual: 940, pred: 965 }, { h: '10', actual: 982, pred: 1005 }, { h: '11', actual: 1010, pred: 1038 },
  { h: '12', actual: 1045, pred: 1072 }, { h: '13', actual: 1020, pred: 1048 }, { h: '14', actual: 995, pred: 1022 },
  { h: '15', actual: 1030, pred: 1058 }, { h: '16', actual: 1088, pred: 1115 }, { h: '17', actual: 1140, pred: 1172 },
  { h: '18', actual: 1195, pred: 1228 }, { h: '19', actual: 1210, pred: 1248 }, { h: '20', actual: 1185, pred: 1220 },
  { h: '21', actual: 1090, pred: 1118 }, { h: '22', actual: 920, pred: 945 }, { h: '23', actual: 720, pred: 740 },
];

const ANOMALY_CLUSTERS = [
  { feeder: 'FDR-KOR-7A', risk: 92, logic: 'DTW + Isolation Forest', status: 'critical' },
  { feeder: 'MTR-1042', risk: 82, logic: 'DTW', status: 'priority' },
  { feeder: 'FDR-HSR-3B', risk: 71, logic: 'Isolation Forest', status: 'high' },
  { feeder: 'FDR-INR-11C', risk: 48, logic: 'DTW', status: 'moderate' },
  { feeder: 'FDR-JAY-2D', risk: 29, logic: 'Isolation Forest', status: 'normal' },
];

const STATUS_LABELS = {
  critical: 'CRITICAL', priority: 'PRIORITY', high: 'HIGH', moderate: 'MODERATE', normal: 'NORMAL'
};

/* ═══════════════════════════════════════════════════════════
   HELPERS
═══════════════════════════════════════════════════════════ */
function riskColor(score) {
  if (score < 50) return 'var(--emerald)';
  if (score <= 75) return 'var(--amber)';
  return 'var(--crimson)';
}
function riskBand(score) {
  if (score < 50) return 'STABLE';
  if (score <= 75) return 'STRESSED';
  return 'CRITICAL';
}
function cassColor(score) {
  if (score <= 34) return 'var(--emerald)';
  if (score <= 59) return '#9e9e9e';
  if (score <= 79) return 'var(--amber)';
  return 'var(--crimson)';
}

/* ═══════════════════════════════════════════════════════════
   SVG GAUGE — Segmented Arc
═══════════════════════════════════════════════════════════ */
function GsiGauge({ score = 68 }) {
  const cx = 110, cy = 100, outerR = 88, innerR = 62;
  const SEGS = 32, SPAN = 240, START = 150; // angles in SVG space (y-down)

  function pt(r, deg) {
    const rad = deg * Math.PI / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  }
  function segPath(startDeg, endDeg) {
    const o1 = pt(outerR, startDeg), o2 = pt(outerR, endDeg);
    const i1 = pt(innerR, startDeg), i2 = pt(innerR, endDeg);
    const lg = (endDeg - startDeg) > 180 ? 1 : 0;
    return [
      `M${o1.x},${o1.y}`,
      `A${outerR},${outerR},0,${lg},1,${o2.x},${o2.y}`,
      `L${i2.x},${i2.y}`,
      `A${innerR},${innerR},0,${lg},0,${i1.x},${i1.y}`,
      'Z'
    ].join('');
  }

  const segAngle = SPAN / SEGS;
  const GAP = 1.8;
  const filled = Math.round((score / 100) * SEGS);
  const color = riskColor(score);

  const segments = Array.from({ length: SEGS }, (_, i) => {
    const s = START + i * segAngle;
    const e = s + segAngle - GAP;
    const isLit = i < filled;
    const segColor = i < Math.round(0.50 * SEGS) ? 'var(--emerald)'
      : i < Math.round(0.75 * SEGS) ? 'var(--amber)'
        : 'var(--crimson)';
    return { path: segPath(s, e), isLit, segColor };
  });

  return (
    <svg className="gauge-svg" viewBox="0 0 220 160">
      {/* Track */}
      {segments.map((s, i) => (
        <path key={i} d={s.path} fill={s.isLit ? s.segColor : '#1e1e1e'} />
      ))}
      {/* Glow ring when lit */}
      {segments.filter(s => s.isLit).map((s, i) => (
        <path key={'g' + i} d={s.path} fill={s.segColor} opacity="0.18"
          style={{ filter: 'blur(3px)' }} />
      ))}
      {/* Center value */}
      <text x={cx} y={cy - 8} textAnchor="middle" fill={color}
        fontFamily="'JetBrains Mono',monospace" fontSize="28" fontWeight="700">
        {score}
      </text>
      <text x={cx} y={cy + 12} textAnchor="middle" fill="#5a5a5a"
        fontFamily="'JetBrains Mono',monospace" fontSize="8" letterSpacing="2">
        GSI SCORE
      </text>
    </svg>
  );
}

/* ═══════════════════════════════════════════════════════════
   KORAMANGALA MAP — SVG with pulse hotspots
═══════════════════════════════════════════════════════════ */
function KoraMap({ panelData }) {
  const hotspots = [
    { x: 145, y: 105, label: 'DT-KOR-44', risk: 'critical', r: 6 },
    { x: 195, y: 155, label: 'FDR-KOR-7A', risk: 'critical', r: 5 },
    { x: 98, y: 175, label: 'DT-KOR-12', risk: 'moderate', r: 5 },
    { x: 240, y: 100, label: 'DT-KOR-08', risk: 'normal', r: 4 },
    { x: 170, y: 225, label: 'FDR-INR-11', risk: 'high', r: 5 },
  ];
  const riskC = { critical: 'var(--crimson)', high: 'var(--amber)', moderate: '#ffd54f', normal: 'var(--emerald)' };

  return (
    <svg viewBox="0 0 320 280" style={{ width: '100%', height: '100%', display: 'block' }}>
      <rect width="320" height="280" fill="#0d0d0d" />
      {/* Street grid */}
      {[60, 110, 160, 210, 260].map(x => (
        <line key={'v' + x} x1={x} y1="20" x2={x} y2="260" stroke="#1a1a1a" strokeWidth="6" />
      ))}
      {[50, 100, 150, 200, 250].map(y => (
        <line key={'h' + y} x1="20" y1={y} x2="300" y2={y} stroke="#1a1a1a" strokeWidth="6" />
      ))}
      {/* Diagonal connectors */}
      <line x1="60" y1="50" x2="160" y2="150" stroke="#181818" strokeWidth="4" />
      <line x1="160" y1="100" x2="260" y2="200" stroke="#181818" strokeWidth="4" />
      {/* Zone labels */}
      <text x="22" y="38" fill="#222" fontFamily="'JetBrains Mono',monospace" fontSize="7">KORAMANGALA</text>
      <text x="200" y="38" fill="#222" fontFamily="'JetBrains Mono',monospace" fontSize="7">HSR LAYOUT</text>
      <text x="22" y="270" fill="#222" fontFamily="'JetBrains Mono',monospace" fontSize="7">INDIRANAGAR</text>
      {/* Hotspots */}
      {hotspots.map(h => {
        const c = riskC[h.risk];
        const isCrit = h.risk === 'critical' || h.risk === 'high';
        return (
          <g key={h.label}>
            {isCrit && <>
              <circle cx={h.x} cy={h.y} r={h.r} fill="none" stroke={c} strokeWidth="1" opacity="0.6">
                <animate attributeName="r" from={h.r} to={h.r + 14} dur="2s" repeatCount="indefinite" />
                <animate attributeName="opacity" from="0.6" to="0" dur="2s" repeatCount="indefinite" />
              </circle>
              <circle cx={h.x} cy={h.y} r={h.r} fill="none" stroke={c} strokeWidth="1" opacity="0.4">
                <animate attributeName="r" from={h.r} to={h.r + 14} dur="2s" begin="0.7s" repeatCount="indefinite" />
                <animate attributeName="opacity" from="0.4" to="0" dur="2s" begin="0.7s" repeatCount="indefinite" />
              </circle>
            </>}
            <circle cx={h.x} cy={h.y} r={h.r} fill={c} opacity="0.85" />
            <circle cx={h.x} cy={h.y} r={h.r + 3} fill={c} opacity="0.15" />
            <text x={h.x + h.r + 4} y={h.y + 3} fill={c} fontFamily="'JetBrains Mono',monospace"
              fontSize="6.5" fontWeight="700">{h.label}</text>
          </g>
        );
      })}
      {/* Legend */}
      <rect x="12" y="248" width="8" height="8" rx="2" fill="var(--crimson)" opacity="0.8" />
      <text x="24" y="255" fill="#444" fontFamily="'JetBrains Mono',monospace" fontSize="6">CRITICAL</text>
      <rect x="68" y="248" width="8" height="8" rx="2" fill="var(--amber)" opacity="0.8" />
      <text x="80" y="255" fill="#444" fontFamily="'JetBrains Mono',monospace" fontSize="6">HIGH</text>
      <rect x="108" y="248" width="8" height="8" rx="2" fill="var(--emerald)" opacity="0.8" />
      <text x="120" y="255" fill="#444" fontFamily="'JetBrains Mono',monospace" fontSize="6">NORMAL</text>
    </svg>
  );
}

/* ═══════════════════════════════════════════════════════════
   CUSTOM CHART TOOLTIP
═══════════════════════════════════════════════════════════ */
const ForecastTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={{
      background: '#111', border: '1px solid #2a2a2a', borderRadius: 6,
      padding: '8px 12px', fontFamily: "'JetBrains Mono',monospace", fontSize: '0.72rem'
    }}>
      <div style={{ color: '#5a5a5a', marginBottom: 6 }}>{label}:00</div>
      {payload.map((p, i) => (
        <div key={i} style={{ color: p.color, marginBottom: 2 }}>
          {p.name}: <strong>{p.value} MW</strong>
        </div>
      ))}
    </div>
  );
};

/* ═══════════════════════════════════════════════════════════
   MAIN APP
═══════════════════════════════════════════════════════════ */
export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [activeNav, setActiveNav] = useState('dashboard');
  const [chatOpen, setChatOpen] = useState(false);
  const [messages, setMessages] = useState([
    { role: 'bot', content: 'GridSentinel Online. Monitoring 1.1 crore BESCOM connections. Query a meter or transformer.' }
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [panelData, setPanelData] = useState(null);
  const [aiInsight, setAiInsight] = useState('');
  const [gsiScore, setGsiScore] = useState(68);
  const messagesEndRef = useRef(null);

  const [activeView, setActiveView] = useState('demand'); // 'demand' or 'theft'
  const [meterData, setMeterData] = useState(null);

  // Function to fetch meter data when a row in your "Anomalous Cluster Feed" is clicked
  const handleMeterClick = async (id) => {
    const response = await fetch(`http://127.0.0.1:8000/api/anomaly/${id}`);
    const data = await response.json();
    setMeterData(data);
    setActiveView('theft');
  };

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = useCallback(async (e) => {
    e.preventDefault();
    if (!input.trim() || loading) return;
    const userMsg = input.trim();
    setMessages(p => [...p, { role: 'user', content: userMsg }]);
    setInput('');
    setLoading(true);
    try {
      const res = await axios.post(`${API}/chat`, { message: userMsg });
      const botText = res.data.response;
      setMessages(p => [...p, { role: 'bot', content: botText }]);
      setAiInsight(botText);
      if (res.data.trigger_xai && res.data.target_id) {
        const type = res.data.target_type || 'meter';
        const ep = type === 'transformer' ? 'demand' : 'anomaly';
        const d = await axios.get(`${API}/${ep}/${res.data.target_id}`);
        setPanelData(d.data);
        if (d.data.gsi_score) setGsiScore(d.data.gsi_score);
      }
    } catch {
      setMessages(p => [...p, { role: 'bot', content: 'Connection error. Check API gateway.' }]);
    } finally {
      setLoading(false);
    }
  }, [input, loading]);

  // Auth gate — AFTER all hooks so React rules are satisfied
  if (!isAuthenticated) {
    return <Login onLogin={() => setIsAuthenticated(true)} />;
  }

  const navItems = [
    { id: 'dashboard', icon: '⊞', label: 'GRID' },
    { id: 'anomaly', icon: '⚠', label: 'ALERT' },
    { id: 'demand', icon: '◈', label: 'PRED' },
    { id: 'audit', icon: '☰', label: 'AUDIT' },
  ];

  const currentGsi = panelData?.gsi_score ?? gsiScore;
  const color = riskColor(currentGsi);
  const band = riskBand(currentGsi);

  return (
    <div className="app-shell">

      {/* ── Sidebar ─────────────────────────────────────────── */}
      <aside className="sidebar">
        <div className="sidebar-logo">⚡</div>
        <nav className="sidebar-nav">
          {navItems.map(n => (
            <button key={n.id} className={`nav-btn ${activeNav === n.id ? 'active' : ''}`}
              onClick={() => setActiveNav(n.id)} title={n.id}>
              <span style={{ fontSize: 18 }}>{n.icon}</span>
              <span>{n.label}</span>
            </button>
          ))}
        </nav>
        <button className={`sidebar-chat-btn ${chatOpen ? 'open' : ''}`}
          onClick={() => setChatOpen(o => !o)} title="Query Console">
          💬
        </button>
      </aside>

      {/* ── Main Canvas ─────────────────────────────────────── */}
      <div className="main-canvas">

        {/* Top Bar */}
        <header className="topbar">
          <div>
            <div className="topbar-title">GridSentinel OS</div>
            <div className="topbar-sub">BESCOM · Node Alpha · Predictive Demand &amp; Loss Intelligence</div>
          </div>
          <div className="topbar-spacer" />
          <div className="topbar-kpi">
            <div className="status-dot" />
            <div>
              <div className="topbar-kpi-val">1.1CR</div>
              <div className="topbar-kpi-lbl">Connections</div>
            </div>
          </div>
          <div className="topbar-kpi">
            <div>
              <div className="topbar-kpi-val" style={{ color: 'var(--amber)' }}>247</div>
              <div className="topbar-kpi-lbl">Active Alerts</div>
            </div>
          </div>
          <div className="topbar-kpi">
            <div>
              <div className="topbar-kpi-val" style={{ color: color }}>{currentGsi}%</div>
              <div className="topbar-kpi-lbl">Grid Stress</div>
            </div>
          </div>
          <div className="topbar-kpi">
            <div>
              <div className="topbar-kpi-val">1,188 MW</div>
              <div className="topbar-kpi-lbl">Peak Load</div>
            </div>
          </div>
        </header>

        {/* Dashboard Grid */}
        <div className="dashboard-grid">

          {/* ── GAUGE ─────────────────────────────────────── */}
          <div className="area-gauge panel">
            <div className="panel-hdr">
              <h3>◈ Grid Stress Index</h3>
              <span className="gauge-band-chip"
                style={{ color, background: `${color}18`, border: `1px solid ${color}44` }}>
                {band}
              </span>
            </div>
            <div className="gauge-wrap">
              <GsiGauge score={currentGsi} />
              {panelData?.transformer_id && (
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: '0.68rem', color: '#5a5a5a', letterSpacing: '0.08em' }}>
                    ACTIVE ASSET
                  </div>
                  <div style={{
                    fontFamily: "'JetBrains Mono',monospace", fontSize: '0.85rem', fontWeight: 700,
                    color: 'var(--violet)', marginTop: 4
                  }}>
                    {panelData.transformer_id}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-2)', marginTop: 4 }}>
                    Directive: <strong style={{ color: 'var(--crimson)' }}>{panelData.action}</strong>
                  </div>
                </div>
              )}
              {panelData?.stress_factors && (
                <div style={{ width: '100%', fontSize: '0.72rem' }}>
                  {panelData.stress_factors.map((f, i) => (
                    <div key={i} style={{
                      display: 'flex', justifyContent: 'space-between',
                      padding: '5px 12px', borderBottom: '1px solid var(--border)'
                    }}>
                      <span style={{ color: 'var(--text-3)' }}>{f.parameter}</span>
                      <span style={{
                        fontFamily: "'JetBrains Mono',monospace", fontWeight: 700,
                        color: f.value.includes('High') || f.value.includes('1.2x')
                          ? 'var(--crimson)' : 'var(--text-1)'
                      }}>
                        {f.value}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* ── FORECAST CHART ────────────────────────────── */}
          <div className="area-forecast panel">
            <div className="panel-hdr">
              <h3>⬡ Demand Forecasting — Hourly (24H)</h3>
              <span style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: '0.65rem', color: 'var(--text-3)' }}>
                XGBoost L₉₅ vs Actual
              </span>
            </div>
            <div className="forecast-body">
              {activeView === 'demand' ? (
                <>
                  <div className="chart-legend">
                    <div className="legend-item">
                      <div className="legend-dot" style={{ background: 'var(--emerald)' }} />
                      Actual Load
                    </div>
                    <div className="legend-item">
                      <div className="legend-dot" style={{ background: 'var(--amber)' }} />
                      XGBoost Predicted (L₉₅)
                    </div>
                  </div>
                  <div className="forecast-chart-wrap">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={DEMAND_DATA} margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
                        <defs>
                          <linearGradient id="gAct" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#00e676" stopOpacity={0.2} />
                            <stop offset="95%" stopColor="#00e676" stopOpacity={0} />
                          </linearGradient>
                          <linearGradient id="gPred" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#ffb300" stopOpacity={0.2} />
                            <stop offset="95%" stopColor="#ffb300" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
                        <XAxis dataKey="h" tick={{ fill: '#3a3a3a', fontSize: 10, fontFamily: "'JetBrains Mono',monospace" }}
                          axisLine={false} tickLine={false} />
                        <YAxis tick={{ fill: '#3a3a3a', fontSize: 10, fontFamily: "'JetBrains Mono',monospace" }}
                          axisLine={false} tickLine={false} unit=" MW" width={52} />
                        <Tooltip content={<ForecastTooltip />} />
                        <Area type="monotone" dataKey="actual" name="Actual"
                          stroke="#00e676" strokeWidth={1.5} fill="url(#gAct)" dot={false} />
                        <Area type="monotone" dataKey="pred" name="XGBoost Predicted"
                          stroke="#ffb300" strokeWidth={1.5} fill="url(#gPred)" strokeDasharray="4 2" dot={false} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                  {/* AI Insight box */}
                  <div className="ai-insight">
                    <div className="ai-insight-lbl">AI Insight · Ollama Llama 3.2</div>
                    <div className={`ai-insight-text ${!aiInsight ? 'waiting' : ''}`}>
                      {aiInsight || 'Awaiting anomaly query — ask the console about a meter or transformer to generate an intelligence report.'}
                    </div>
                  </div>
                </>
              ) : (
                <div className="animate-in fade-in duration-500" style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
                  <button 
                    onClick={() => setActiveView('demand')}
                    className="text-emerald-500 mb-2 text-xs font-mono"
                    style={{ background: 'transparent', border: 'none', cursor: 'pointer', textAlign: 'left', color: 'var(--emerald)', fontFamily: "'JetBrains Mono',monospace" }}
                  >
                    ← Back to Grid Overview
                  </button>
                  <div style={{ flex: 1, minHeight: 0 }}>
                    <TheftChart data={meterData} />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* ── MAP ───────────────────────────────────────── */}
          <div className="area-map panel">
            <div className="panel-hdr">
              <h3>📍 Load Zone — Koramangala</h3>
            </div>
            <div className="panel-body no-pad" style={{ height: '100%' }}>
              <KoraMap panelData={panelData} />
            </div>
          </div>

          {/* ── ANOMALY TABLE ─────────────────────────────── */}
          <div className="area-table panel">
            <div className="panel-hdr">
              <h3>⚠ Anomalous Cluster Feed</h3>
              <span style={{
                fontFamily: "'JetBrains Mono',monospace", fontSize: '0.65rem',
                color: 'var(--crimson)', letterSpacing: '0.06em'
              }}>
                {ANOMALY_CLUSTERS.filter(c => c.status === 'critical' || c.status === 'priority').length} CRITICAL
              </span>
            </div>
            <div className="panel-body no-pad" style={{ overflowX: 'auto' }}>
              <table className="anomaly-table">
                <thead>
                  <tr>
                    <th>Feeder ID</th>
                    <th>Risk Score</th>
                    <th>Detection Logic</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {ANOMALY_CLUSTERS.map((c, i) => (
                    <tr 
                      key={i}
                      onClick={c.feeder === 'MTR-1042' ? () => handleMeterClick('MTR-1042') : undefined}
                      className={c.feeder === 'MTR-1042' ? "cursor-pointer hover:bg-emerald-900/20 transition-colors" : ""}
                      style={c.feeder === 'MTR-1042' ? { cursor: 'pointer' } : {}}
                    >
                      <td><span className="feeder-id">{c.feeder}</span></td>
                      <td>
                        <span className="risk-score" style={{
                          color:
                            c.risk >= 80 ? 'var(--crimson)' : c.risk >= 65 ? 'var(--amber)' : 'var(--emerald)'
                        }}>
                          {c.risk}
                        </span>
                        <span style={{ color: 'var(--text-3)', fontSize: '0.65rem', marginLeft: 4 }}>/100</span>
                      </td>
                      <td><span className="logic-chip">{c.logic}</span></td>
                      <td><span className={`status-pill ${c.status}`}>{STATUS_LABELS[c.status]}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

        </div>{/* /dashboard-grid */}
      </div>{/* /main-canvas */}

      {/* ── Chat Drawer ─────────────────────────────────────── */}
      <div className={`chat-drawer ${chatOpen ? 'open' : ''}`}>
        <div className="chat-drawer-hdr">
          <span className="chat-drawer-title">⚡ Query Console</span>
          <button className="drawer-close-btn" onClick={() => setChatOpen(false)}>✕</button>
        </div>
        <div className="chat-messages">
          {messages.map((m, i) => (
            <div key={i} className={`chat-msg ${m.role}`}>{m.content}</div>
          ))}
          {loading && <div className="chat-loading">Retrieving ML models...</div>}
          <div ref={messagesEndRef} />
        </div>
        <form className="chat-form" onSubmit={handleSend}>
          <input id="chat-input" className="chat-input" type="text" value={input}
            onChange={e => setInput(e.target.value)} autoComplete="off"
            placeholder="MTR-1042 anomaly | DT-KOR-44 stress..." disabled={loading} />
          <button className="chat-send" type="submit" disabled={loading || !input.trim()}>
            TX
          </button>
        </form>
      </div>

    </div>
  );
}