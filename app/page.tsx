'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Activity, AppWindow, Bell, ChevronLeft, ClipboardList, Download, FileBarChart, GitBranch,
  LayoutDashboard, LogIn, LogOut, Menu, MonitorSmartphone, Network, Plug, Search, Settings,
  ShieldAlert, Smartphone, History as TimelineIcon, Users, Workflow, X, Maximize2, RefreshCw, Plus, Check,
} from 'lucide-react';
import { ReactFlow, Background, Controls, MiniMap, useNodesState, useEdgesState, MarkerType } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, BarChart, Bar, CartesianGrid } from 'recharts';

async function api(path: string, opts: RequestInit = {}) {
  const r = await fetch(path, { headers: { 'Content-Type': 'application/json' }, ...opts });
  const j = await r.json().catch(() => ({ ok: false, error: `HTTP ${r.status}` }));
  if (!j.ok) throw new Error(j.error || `HTTP ${r.status}`);
  return j.data;
}
const fmt = (t?: string | null) => (t ? new Date(t).toLocaleString() : '—');
function Badge({ v }: { v?: string }) {
  const color = v === 'observed' ? 'text-emerald-300 border-emerald-400/40' : v === 'estimated' ? 'text-violet-300 border-violet-400/40' : 'text-amber-300 border-amber-400/40';
  return <span className={`chip ${color}`}>{(v || 'sample').toUpperCase()}</span>;
}
const MODULES = [
  ['overview', 'Overview', LayoutDashboard], ['flow', 'Live Data Flow', Workflow], ['applications', 'Applications', AppWindow],
  ['devices', 'Connected Devices', MonitorSmartphone], ['network', 'Network Intelligence', Network], ['timeline', 'Activity Timeline', TimelineIcon],
  ['logins', 'Login Activity', LogIn], ['investigations', 'Investigations', GitBranch], ['alerts', 'Security Alerts', ShieldAlert],
  ['integrations', 'Integrations', Plug], ['reports', 'Reports', FileBarChart], ['settings', 'Settings', Settings],
  ['users', 'User Management', Users], ['audit', 'Audit Logs', ClipboardList],
] as const;
type ModuleId = typeof MODULES[number][0];

/* ---------- Signature Live Data Flow graph ---------- */
function GraphView({ graph, liveEvents }: { graph: any; liveEvents: any[] }) {
  const [selected, setSelected] = useState<any>(null);
  const [selEdge, setSelEdge] = useState<any>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const wrapRef = useRef<HTMLDivElement>(null);
  const catColor: Record<string, string> = { device: '#22d3ee', application: '#3b82f6', cloud: '#8b5cf6', web: '#38bdf8', network: '#f59e0b', external: '#94a3b8' };
  const initialNodes = useMemo(() => (graph?.nodes || []).map((n: any) => ({
    id: n.id, position: { x: n.x, y: n.y },
    data: { label: (<div className="text-left"><div className="font-bold text-[13px] text-white">{n.label}</div><div className="text-[10px] uppercase tracking-wide" style={{ color: catColor[n.category] || '#7dd3fc' }}>{n.category} · {n.verificationStatus}</div><div className="text-[10px] text-slate-400">{n.status}</div></div>) },
    style: { background: 'rgba(8,25,47,.92)', border: `1.5px solid ${catColor[n.category] || '#22d3ee'}`, borderRadius: 14, padding: 10, width: 180, boxShadow: `0 0 22px ${(catColor[n.category] || '#22d3ee')}44` },
  })), [graph]);
  const initialEdges = useMemo(() => (graph?.edges || []).map((e: any) => ({
    id: e.id, source: e.source, target: e.target, label: e.label, animated: true,
    style: { stroke: e.verificationStatus === 'observed' ? '#34d399' : e.verificationStatus === 'estimated' ? '#8b5cf6' : '#22d3ee', strokeWidth: 1.8 },
    labelStyle: { fill: '#bae6fd', fontSize: 10 }, labelBgStyle: { fill: '#07111f' },
    markerEnd: { type: MarkerType.ArrowClosed, color: '#22d3ee' }, data: e,
  })), [graph]);
  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes as any);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges as any);
  useEffect(() => { setNodes(initialNodes as any); }, [initialNodes, setNodes]);
  useEffect(() => { setEdges(initialEdges as any); }, [initialEdges, setEdges]);
  useEffect(() => { // search + filter dimming, path highlight
    const q = query.toLowerCase();
    setNodes((ns: any[]) => ns.map(n => {
      const raw = graph.nodes.find((x: any) => x.id === n.id);
      const match = (!q || raw.label.toLowerCase().includes(q)) && (filter === 'all' || raw.category === filter);
      const neighbor = !selected || n.id === selected.id || graph.edges.some((e: any) => (e.source === selected.id && e.target === n.id) || (e.target === selected.id && e.source === n.id));
      return { ...n, style: { ...n.style, opacity: match && neighbor ? 1 : 0.25 } };
    }));
    setEdges((es: any[]) => es.map(e => ({ ...e, style: { ...e.style, opacity: !selected || e.source === selected.id || e.target === selected.id ? 1 : 0.15, strokeWidth: selected && (e.source === selected.id || e.target === selected.id) ? 3 : 1.8 } })));
  }, [query, filter, selected, graph, setNodes, setEdges]);
  const related = selected ? liveEvents.filter((e: any) => JSON.stringify(e).toLowerCase().includes(selected.label.toLowerCase().split(' ')[0])) : [];
  return (
    <div className="grid xl:grid-cols-[1fr_340px] gap-4">
      <div ref={wrapRef} className="glass rounded-2xl overflow-hidden">
        <div className="flex flex-wrap gap-2 items-center p-3 border-b border-cyan-400/10">
          <div className="relative"><Search className="w-4 h-4 absolute left-2.5 top-2.5 text-cyan-300" /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search nodes…" className="pl-8 text-sm w-48" /></div>
          <select value={filter} onChange={e => setFilter(e.target.value)} className="text-sm">
            <option value="all">All categories</option>{['device', 'application', 'cloud', 'web', 'network', 'external'].map(c => <option key={c} value={c}>{c}</option>)}
          </select>
          <span className="text-xs text-slate-400">Animated = relationship (sample/estimated unless OBSERVED). Click node/edge to investigate.</span>
          <button className="btn btn-ghost ml-auto" onClick={() => wrapRef.current?.requestFullscreen?.()}><Maximize2 className="w-4 h-4" /> Full-screen</button>
        </div>
        <div style={{ height: '68vh' }}>
          <ReactFlow nodes={nodes} edges={edges} onNodesChange={onNodesChange} onEdgesChange={onEdgesChange} fitView
            onNodeClick={(_, n) => { setSelected(graph.nodes.find((x: any) => x.id === n.id)); setSelEdge(null); }}
            onEdgeClick={(_, e) => { setSelEdge((e as any).data); setSelected(null); }}
            onPaneClick={() => { setSelected(null); setSelEdge(null); }} colorMode="dark">
            <Background color="#164e63" gap={22} /><Controls /><MiniMap nodeColor="#0e7490" maskColor="rgba(3,7,18,.7)" />
          </ReactFlow>
        </div>
      </div>
      <div className="glass rounded-2xl p-4 h-fit">
        <h3 className="font-bold text-cyan-200 mb-2">Investigation Panel</h3>
        {!selected && !selEdge && <p className="text-sm text-slate-400">Select a node or connection. Only verified or explicitly-labelled estimated relationships are shown — sample/estimated edges are not observed traffic.</p>}
        {selected && <div className="space-y-2 text-sm">
          <div className="flex items-center gap-2"><Smartphone className="w-5 h-5 text-cyan-300" /><b className="text-lg">{selected.label}</b><Badge v={selected.verificationStatus} /></div>
          {[['Category', selected.category], ['Type', selected.kind], ['Status', selected.status], ['IP', selected.ip || 'not observed'], ['Domain', selected.domain || '—'], ['Protocol', selected.protocol || '—'], ['Last activity', fmt(selected.lastActivityAt)], ['Data source', selected.source]].map(([k, v]) => <div key={k} className="flex justify-between gap-3 border-b border-slate-800 pb-1"><span className="text-slate-400">{k}</span><span className="text-right">{v}</span></div>)}
          <div><b className="text-cyan-200">Related connections</b>{graph.edges.filter((e: any) => e.source === selected.id || e.target === selected.id).map((e: any) => <div key={e.id} className="text-xs mt-1 flex justify-between"><span>{e.source} → {e.target} ({e.label})</span><Badge v={e.verificationStatus} /></div>)}</div>
          <div><b className="text-cyan-200">Related live events</b>{related.length ? related.map((e: any) => <div key={e.id} className="text-xs mt-1">{fmt(e.createdAt)} — {e.title}</div>) : <p className="text-xs text-slate-500 mt-1">None observed this session.</p>}</div>
        </div>}
        {selEdge && <div className="space-y-2 text-sm">
          <b className="text-lg">{selEdge.source} → {selEdge.target}</b> <Badge v={selEdge.verificationStatus} />
          {[['Label', selEdge.label], ['Protocol', selEdge.protocol], ['Last activity', fmt(selEdge.lastActivityAt)], ['Metadata source', selEdge.metadataSource]].map(([k, v]) => <div key={k} className="flex justify-between gap-3 border-b border-slate-800 pb-1"><span className="text-slate-400">{k}</span><span className="text-right">{v}</span></div>)}
        </div>}
      </div>
    </div>
  );
}

export default function Page() {
  const [user, setUser] = useState<any>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [mod, setMod] = useState<ModuleId>('overview');
  const [collapsed, setCollapsed] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [live, setLive] = useState(false);
  const [liveEvents, setLiveEvents] = useState<any[]>([]);
  const [searchQ, setSearchQ] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [notifs, setNotifs] = useState<any[]>([]);
  const [showNotifs, setShowNotifs] = useState(false);
  // forms / filters
  const [tl, setTl] = useState({ q: '', type: '', application: '', device: '', sort: 'desc', page: 1 });
  const [selectedEvent, setSelectedEvent] = useState<any>(null);
  const [deviceForm, setDeviceForm] = useState({ name: '', type: 'phone', os: '' });
  const [deviceToken, setDeviceToken] = useState('');
  const [invForm, setInvForm] = useState({ title: '', device: '', application: '', note: '' });
  const [noteText, setNoteText] = useState<Record<string, string>>({});
  const [reportType, setReportType] = useState('events');
  const [settingsForm, setSettingsForm] = useState<any>(null);
  const [pwForm, setPwForm] = useState({ current: '', next: '' });

  const notify = (m: string) => { setToast(m); setTimeout(() => setToast(''), 4500); };
  useEffect(() => { api('/api/auth/me').then(d => setUser(d.user)).catch(() => {}).finally(() => setAuthChecked(true)); }, []);
  useEffect(() => {
    if (!user) return;
    const es = new EventSource('/api/stream');
    es.addEventListener('ready', () => setLive(true));
    es.addEventListener('activity', (e: any) => { const ev = JSON.parse(e.data); setLiveEvents(p => [ev, ...p].slice(0, 30)); notify(`Live event: ${ev.title}`); });
    es.onerror = () => setLive(false);
    api('/api/notifications').then(d => setNotifs(d.notifications)).catch(() => {});
    return () => es.close();
  }, [user?.id]);


  useEffect(() => {
    if (!user) return;
    const q = new URLSearchParams(window.location.search);
    if (q.get('gmail') === 'connected') {
      window.history.replaceState({}, '', '/');
      notify('Gmail connected — syncing real email metadata…');
      api('/api/integrations/gmail/sync', { method: 'POST' })
        .then(d => { notify(`Gmail real sync done: ${d.synced} new email event(s)`); setMod('timeline'); })
        .catch((e: any) => notify(`Gmail sync error: ${e.message}`));
    }
  }, [user?.id]);

  const endpoint: Record<string, string> = { overview: '/api/overview', flow: '/api/graph', applications: '/api/applications', devices: '/api/devices', network: '/api/network', logins: '/api/login-activity', investigations: '/api/investigations', alerts: '/api/alerts', integrations: '/api/integrations', settings: '/api/settings', users: '/api/users', audit: '/api/audit-logs', reports: `/api/reports?type=${reportType}` };
  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true); setError('');
    try {
      if (mod === 'timeline') {
        const p = new URLSearchParams(Object.entries(tl).filter(([, v]) => v !== '').map(([k, v]) => [k, String(v)]));
        setData(await api(`/api/timeline?${p}`));
      } else setData(await api(endpoint[mod]));
      if (mod === 'settings') { const d = await api('/api/settings'); setSettingsForm(d.settings); }
    } catch (e: any) { setError(e.message); setData(null); }
    setLoading(false);
  }, [user?.id, mod, JSON.stringify(tl), reportType]);
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!searchQ.trim()) { setSearchResults([]); return; }
    const t = setTimeout(() => api(`/api/search?q=${encodeURIComponent(searchQ)}`).then(d => setSearchResults(d.results)).catch(() => {}), 250);
    return () => clearTimeout(t);
  }, [searchQ]);

  if (!authChecked) return <div className="min-h-screen grid place-items-center text-cyan-300">Loading DIGITAL FLOW…</div>;
  if (!user) return <AuthScreen onLogin={setUser} />;

  const unread = notifs.filter(n => !n.read).length;
  const sidebar = (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-2 p-4">
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-400 to-violet-600 grid place-items-center shadow-glow"><Activity className="w-5 h-5 text-white" /></div>
        {!collapsed && <div><div className="font-black tracking-wide">DIGITAL FLOW</div><div className="text-[10px] text-cyan-300/80">Data Flow Intelligence</div></div>}
        <button className="ml-auto text-slate-400 hover:text-white hidden lg:block" onClick={() => setCollapsed(!collapsed)}><ChevronLeft className={`w-5 h-5 transition ${collapsed ? 'rotate-180' : ''}`} /></button>
        <button className="ml-auto lg:hidden" onClick={() => setMobileNav(false)}><X className="w-5 h-5" /></button>
      </div>
      <nav className="flex-1 overflow-y-auto px-2 space-y-1">
        {MODULES.map(([id, label, Icon]) => (
          <button key={id} onClick={() => { setMod(id); setMobileNav(false); }} title={label}
            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition ${mod === id ? 'bg-gradient-to-r from-cyan-500/25 to-violet-500/20 text-cyan-100 border border-cyan-400/30' : 'text-slate-400 hover:bg-slate-800/60 hover:text-white'}`}>
            <Icon className="w-5 h-5 shrink-0" />{!collapsed && <span>{label}</span>}
          </button>
        ))}
      </nav>
      <div className="p-3 border-t border-cyan-400/10 text-xs">
        {!collapsed && <div className="mb-2"><b>{user.name}</b><div className="text-slate-400">{user.email} · {user.role}</div></div>}
        <button className="btn btn-ghost w-full justify-center" onClick={async () => { await api('/api/auth/logout', { method: 'POST' }); setUser(null); }}><LogOut className="w-4 h-4" />{!collapsed && 'Logout'}</button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex">
      <aside className={`hidden lg:block glass border-r sticky top-0 h-screen transition-all ${collapsed ? 'w-[72px]' : 'w-64'}`}>{sidebar}</aside>
      {mobileNav && <div className="fixed inset-0 z-40 bg-black/70 lg:hidden" onClick={() => setMobileNav(false)}><aside className="glass w-64 h-full" onClick={e => e.stopPropagation()}>{sidebar}</aside></div>}
      <div className="flex-1 min-w-0">
        <header className="glass sticky top-0 z-30 flex items-center gap-3 px-4 py-3">
          <button className="lg:hidden" onClick={() => setMobileNav(true)}><Menu className="w-6 h-6" /></button>
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 absolute left-3 top-3 text-cyan-300" />
            <input value={searchQ} onChange={e => setSearchQ(e.target.value)} placeholder="Global search events, devices, apps…" className="w-full pl-9 text-sm" />
            {searchResults.length > 0 && <div className="absolute top-12 left-0 right-0 glass rounded-xl p-2 z-50 max-h-72 overflow-auto">
              {searchResults.map((r, i) => <button key={i} className="w-full text-left px-2 py-1.5 rounded hover:bg-cyan-500/10 text-sm" onClick={() => { setSearchQ(''); setMod(r.kind === 'device' ? 'devices' : r.kind === 'application' ? 'applications' : r.kind === 'node' ? 'flow' : r.kind === 'investigation' ? 'investigations' : 'timeline'); }}>
                <span className="chip text-cyan-300 mr-2">{r.kind}</span>{r.label}</button>)}
            </div>}
          </div>
          <span className={`chip flex items-center gap-1.5 ${live ? 'text-emerald-300 border-emerald-400/40' : 'text-slate-400'}`}><span className={`w-2 h-2 rounded-full ${live ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'}`} />{live ? 'LIVE STREAM' : 'STREAM OFF'}</span>
          <div className="relative">
            <button className="btn btn-ghost !px-2.5" onClick={() => setShowNotifs(!showNotifs)}><Bell className="w-5 h-5" />{unread > 0 && <span className="absolute -top-1 -right-1 bg-cyan-500 text-[10px] rounded-full px-1.5">{unread}</span>}</button>
            {showNotifs && <div className="absolute right-0 top-12 w-80 glass rounded-xl p-3 z-50">
              {notifs.length === 0 && <p className="text-sm text-slate-400">No notifications.</p>}
              {notifs.map(n => <div key={n.id} className="border-b border-slate-800 py-2 text-sm"><b>{n.title}</b><p className="text-slate-400 text-xs">{n.body}</p><span className="text-[10px] text-slate-500">{fmt(n.createdAt)}</span></div>)}
              <button className="btn btn-ghost w-full justify-center mt-2" onClick={async () => { await api('/api/notifications', { method: 'PATCH' }); setNotifs(notifs.map(n => ({ ...n, read: true }))); }}>Mark all read</button>
            </div>}
          </div>
          <div className="hidden sm:flex items-center gap-2"><div className="w-9 h-9 rounded-full bg-gradient-to-br from-blue-500 to-violet-600 grid place-items-center font-bold">{user.name?.[0] || 'U'}</div><div className="text-xs"><b>{user.name}</b><div className="text-slate-400 capitalize">{user.role}</div></div></div>
        </header>
        <main className="p-4 md:p-6 max-w-[1500px] mx-auto">
          <div className="flex items-center gap-3 mb-4">
            <h1 className="text-2xl font-black bg-gradient-to-r from-cyan-300 via-blue-400 to-violet-400 bg-clip-text text-transparent">{MODULES.find(m => m[0] === mod)?.[1]}</h1>
            <button className="btn btn-ghost no-print" onClick={load}><RefreshCw className="w-4 h-4" /> Refresh</button>
            {liveEvents.length > 0 && <span className="text-xs text-emerald-300">{liveEvents.length} live event(s) this session · latest: {liveEvents[0].title}</span>}
          </div>
          {loading && <div className="glass rounded-2xl p-10 text-center text-cyan-300 animate-pulse">Loading from backend…</div>}
          {!loading && error && <div className="glass rounded-2xl p-6 border-red-400/40"><b className="text-red-300">Error:</b> <span className="text-sm">{error}</span><div><button className="btn btn-primary mt-3" onClick={load}>Retry</button></div></div>}
          {!loading && !error && data && <AnimatePresence mode="wait"><motion.div key={mod} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .25 }}>
            {renderModule()}
          </motion.div></AnimatePresence>}
        </main>
      </div>
      {toast && <div className="fixed bottom-5 right-5 z-50 glass rounded-xl px-4 py-3 text-sm border-emerald-400/40 shadow-glow">{toast}</div>}
    </div>
  );

  function Stat({ label, value, sub }: any) {
    return <div className="glass rounded-2xl p-4"><div className="text-xs uppercase tracking-wide text-slate-400">{label}</div><div className="text-3xl font-black text-cyan-200 mt-1">{value}</div>{sub && <div className="text-xs text-slate-500 mt-1">{sub}</div>}</div>;
  }
  function Empty({ msg }: { msg: string }) { return <div className="glass rounded-2xl p-8 text-center text-slate-400 text-sm">{msg}</div>; }
  function EventRow({ e }: { e: any }) {
    return <button onClick={() => setSelectedEvent(e)} className="w-full text-left flex flex-wrap items-center gap-2 py-2.5 border-b border-slate-800/80 hover:bg-cyan-500/5 px-2 rounded">
      <span className="chip text-cyan-300">{e.type}</span><b className="text-sm">{e.title}</b><Badge v={e.verificationStatus} />
      <span className="text-xs text-slate-400">{e.application} · {e.device} · {fmt(e.createdAt)}</span>
      <span className={`ml-auto text-xs ${e.status === 'ok' ? 'text-emerald-300' : 'text-amber-300'}`}>{e.status}</span></button>;
  }

  function renderModule() {
    switch (mod) {
      case 'overview': return <div className="space-y-4">
        <div className="glass rounded-xl px-4 py-3 text-sm text-amber-200 border-amber-400/30">{data.dataNotice}</div>
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
          <Stat label="Connected applications" value={`${data.stats.connectedApplications}/${data.stats.totalApplications}`} sub="via integrations" />
          <Stat label="Registered devices" value={data.stats.registeredDevices} />
          <Stat label="Active data flows (edges)" value={data.stats.activeConnections} sub="sample/estimated unless observed" />
          <Stat label="Open security alerts" value={data.stats.openAlerts} />
          <Stat label="Total events" value={data.stats.totalEvents} sub={`${data.stats.observedEvents} observed · ${data.stats.sampleEvents} sample`} />
          <Stat label="Open investigations" value={data.stats.investigations} />
          <Stat label="Integration health" value={data.integrationHealth.filter((i: any) => i.status === 'connected').length + ' connected'} sub={data.integrationHealth.map((i: any) => `${i.name}: ${i.credentialsMissing ? 'credentials missing' : i.status}`).join(' · ')} />
          <Stat label="Live stream" value={live ? 'Connected' : 'Offline'} sub="SSE /api/stream" />
        </div>
        <div className="grid xl:grid-cols-2 gap-4">
          <div className="glass rounded-2xl p-4"><h3 className="font-bold mb-2">Activity (events/day, incl. sample)</h3>
            <ResponsiveContainer width="100%" height={240}><AreaChart data={data.series}><CartesianGrid stroke="#164e63" /><XAxis dataKey="date" stroke="#94a3b8" fontSize={11} /><YAxis stroke="#94a3b8" fontSize={11} /><Tooltip contentStyle={{ background: '#07111f', border: '1px solid #155e75' }} /><Area type="monotone" dataKey="events" stroke="#22d3ee" fill="rgba(34,211,238,.25)" /></AreaChart></ResponsiveContainer></div>
          <div className="glass rounded-2xl p-4"><h3 className="font-bold mb-2">Events by application</h3>
            <ResponsiveContainer width="100%" height={240}><BarChart data={data.byApplication}><CartesianGrid stroke="#164e63" /><XAxis dataKey="name" stroke="#94a3b8" fontSize={10} interval={0} angle={-18} textAnchor="end" height={55} /><YAxis stroke="#94a3b8" fontSize={11} /><Tooltip contentStyle={{ background: '#07111f', border: '1px solid #155e75' }} /><Bar dataKey="value" fill="#3b82f6" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></div>
        </div>
        <div className="grid xl:grid-cols-2 gap-4">
          <div className="glass rounded-2xl p-4"><h3 className="font-bold mb-1">Recent activity</h3>{data.recentEvents.map((e: any) => <EventRow key={e.id} e={e} />)}</div>
          <div className="space-y-4">
            <div className="glass rounded-2xl p-4"><h3 className="font-bold mb-2">Security alerts</h3>{data.alerts.length ? data.alerts.map((a: any) => <div key={a.id} className="text-sm py-1.5 border-b border-slate-800"><span className="chip text-amber-300 mr-2">{a.severity}</span>{a.title}</div>) : <p className="text-sm text-slate-400">No open alerts.</p>}</div>
            <div className="glass rounded-2xl p-4"><h3 className="font-bold mb-2">Latest logins</h3>{data.latestLogins.map((l: any) => <div key={l.id} className="text-sm py-1.5 border-b border-slate-800 flex gap-2 flex-wrap"><span>{l.userEmail}</span><span className={l.status === 'success' ? 'text-emerald-300' : 'text-red-300'}>{l.status}</span><Badge v={l.verificationStatus} /><span className="text-slate-500 text-xs">{fmt(l.createdAt)}</span></div>)}</div>
          </div>
        </div>
        {selectedEvent && <EventDetail e={selectedEvent} close={() => setSelectedEvent(null)} />}
      </div>;
      case 'flow': return <GraphView graph={data} liveEvents={liveEvents} />;
      case 'applications': return <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-4">{data.applications.map((a: any) => <div key={a.id} className="glass rounded-2xl p-5"><AppWindow className="w-8 h-8 text-cyan-300 mb-2" /><b className="text-lg">{a.name}</b> <Badge v={a.verificationStatus} /><div className="text-sm text-slate-400 mt-2">{a.vendor} · {a.category}<br />Status: <span className="text-cyan-200">{a.status}</span><br />Last activity: {fmt(a.lastActivityAt)}</div></div>)}</div>;
      case 'devices': return <div className="space-y-4">
        <form className="glass rounded-2xl p-4 flex flex-wrap gap-2 items-end" onSubmit={async ev => { ev.preventDefault(); try { const d = await api('/api/devices', { method: 'POST', body: JSON.stringify(deviceForm) }); setDeviceToken(d.deviceToken); notify('Device registered — token shown once below'); load(); } catch (e: any) { notify(e.message); } }}>
          <label className="text-xs">Name<input required value={deviceForm.name} onChange={e => setDeviceForm({ ...deviceForm, name: e.target.value })} placeholder="e.g. Windows Laptop" className="block mt-1" /></label>
          <label className="text-xs">Type<select value={deviceForm.type} onChange={e => setDeviceForm({ ...deviceForm, type: e.target.value })} className="block mt-1">{['phone', 'laptop', 'desktop', 'browser', 'server'].map(t => <option key={t}>{t}</option>)}</select></label>
          <label className="text-xs">OS<input value={deviceForm.os} onChange={e => setDeviceForm({ ...deviceForm, os: e.target.value })} placeholder="Windows 11 / iOS" className="block mt-1" /></label>
          <button className="btn btn-primary"><Plus className="w-4 h-4" /> Register device</button>
          <span className="text-xs text-slate-500">Authorized devices only. Token is used as x-device-token for event ingest.</span>
        </form>
        {deviceToken && <div className="glass rounded-xl p-4 text-sm border-emerald-400/40 break-all"><b className="text-emerald-300">Device token (shown once):</b> <code>{deviceToken}</code><div className="text-xs text-slate-400 mt-1">curl -X POST /api/events/ingest -H "x-device-token: &lt;token&gt;" -H "Content-Type: application/json" -d '{`{"type":"device","application":"Agent","title":"Heartbeat"}`}'</div></div>}
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">{data.devices.map((d: any) => <div key={d.id} className="glass rounded-2xl p-5"><Smartphone className="w-8 h-8 text-cyan-300 mb-2" /><b className="text-lg">{d.name}</b> <Badge v={d.verificationStatus} /><div className="text-sm text-slate-400 mt-2">{d.type} · {d.os}<br />Status: <span className="text-cyan-200">{d.status}</span> · Agent token: {d.hasToken ? 'issued' : 'none'}<br />Last seen: {fmt(d.lastSeenAt)}<br />IP: {d.ip || 'not observed'}</div></div>)}</div>
      </div>;
      case 'network': return <div className="grid xl:grid-cols-2 gap-4">
        <div className="glass rounded-2xl p-4 overflow-auto"><h3 className="font-bold mb-2">Network connections (metadata only — no TLS interception)</h3>
          {data.connections.length ? <table className="w-full text-xs"><thead><tr className="text-left text-slate-400"><th className="py-1">Domain</th><th>Dest IP</th><th>Proto</th><th>Device</th><th>Source</th><th>When</th></tr></thead><tbody>
            {data.connections.map((n: any) => <tr key={n.id} className="border-t border-slate-800"><td className="py-1.5">{n.domain || '—'}</td><td>{n.destIp || 'not observed'}</td><td>{n.protocol}:{n.port}</td><td>{n.device}</td><td><Badge v={n.verificationStatus} /></td><td>{fmt(n.createdAt)}</td></tr>)}
          </tbody></table> : <Empty msg="No network metadata yet. Ingest device-agent events to populate." />}</div>
        <div className="glass rounded-2xl p-4"><h3 className="font-bold mb-2">DNS events</h3>
          {data.dns.length ? data.dns.map((n: any) => <div key={n.id} className="flex gap-2 text-sm py-1.5 border-b border-slate-800"><span className="chip text-cyan-300">{n.recordType}</span>{n.query}<Badge v={n.verificationStatus} /><span className="ml-auto text-xs text-slate-500">{fmt(n.createdAt)}</span></div>) : <Empty msg="No DNS events observed yet." />}</div>
      </div>;
      case 'timeline': return <div className="space-y-4">
        <div className="glass rounded-2xl p-3 flex flex-wrap gap-2">
          <input placeholder="Search events…" value={tl.q} onChange={e => setTl({ ...tl, q: e.target.value, page: 1 })} className="text-sm" />
          <select value={tl.type} onChange={e => setTl({ ...tl, type: e.target.value, page: 1 })} className="text-sm"><option value="">All types</option>{['email', 'message', 'dns', 'web', 'login', 'network', 'device', 'integration', 'system'].map(t => <option key={t}>{t}</option>)}</select>
          <input placeholder="Application" value={tl.application} onChange={e => setTl({ ...tl, application: e.target.value, page: 1 })} className="text-sm w-36" />
          <input placeholder="Device" value={tl.device} onChange={e => setTl({ ...tl, device: e.target.value, page: 1 })} className="text-sm w-36" />
          <select value={tl.sort} onChange={e => setTl({ ...tl, sort: e.target.value })} className="text-sm"><option value="desc">Newest first</option><option value="asc">Oldest first</option></select>
          <a className="btn btn-ghost" href={`/api/timeline?format=csv&q=${encodeURIComponent(tl.q)}&type=${tl.type}`}><Download className="w-4 h-4" /> Export CSV</a>
        </div>
        <div className="glass rounded-2xl p-4">
          {data.events.length ? data.events.map((e: any) => <EventRow key={e.id} e={e} />) : <Empty msg="No events match these filters." />}
          <div className="flex items-center gap-3 mt-3 text-sm"><button className="btn btn-ghost" disabled={tl.page <= 1} onClick={() => setTl({ ...tl, page: tl.page - 1 })}>← Prev</button><span>Page {data.page} / {data.pages} · {data.total} events</span><button className="btn btn-ghost" disabled={tl.page >= data.pages} onClick={() => setTl({ ...tl, page: tl.page + 1 })}>Next →</button></div>
        </div>
        {selectedEvent && <EventDetail e={selectedEvent} close={() => setSelectedEvent(null)} />}
      </div>;
      case 'logins': return <div className="glass rounded-2xl p-4 overflow-auto"><table className="w-full text-sm"><thead><tr className="text-left text-slate-400"><th className="py-2">User</th><th>Provider</th><th>Status</th><th>IP</th><th>Source</th><th>When</th></tr></thead><tbody>
        {data.logins.map((l: any) => <tr key={l.id} className="border-t border-slate-800"><td className="py-2">{l.userEmail}</td><td>{l.provider}</td><td className={l.status === 'success' ? 'text-emerald-300' : 'text-red-300'}>{l.status}</td><td>{l.ip || 'local/not recorded'}</td><td><Badge v={l.verificationStatus} /></td><td>{fmt(l.createdAt)}</td></tr>)}
      </tbody></table></div>;
      case 'investigations': return <div className="space-y-4">
        <form className="glass rounded-2xl p-4 flex flex-wrap gap-2" onSubmit={async ev => { ev.preventDefault(); try { await api('/api/investigations', { method: 'POST', body: JSON.stringify(invForm) }); setInvForm({ title: '', device: '', application: '', note: '' }); notify('Investigation created'); load(); } catch (e: any) { notify(e.message); } }}>
          <input required placeholder="Investigation title" value={invForm.title} onChange={e => setInvForm({ ...invForm, title: e.target.value })} className="text-sm flex-1 min-w-52" />
          <input placeholder="Device" value={invForm.device} onChange={e => setInvForm({ ...invForm, device: e.target.value })} className="text-sm" />
          <input placeholder="Application" value={invForm.application} onChange={e => setInvForm({ ...invForm, application: e.target.value })} className="text-sm" />
          <input placeholder="First note" value={invForm.note} onChange={e => setInvForm({ ...invForm, note: e.target.value })} className="text-sm flex-1 min-w-52" />
          <button className="btn btn-primary"><Plus className="w-4 h-4" /> Create</button>
          <a className="btn btn-ghost" href="/api/reports?type=investigations&format=csv"><Download className="w-4 h-4" /> Export CSV</a>
        </form>
        {data.investigations.length ? data.investigations.map((inv: any) => <div key={inv.id} className="glass rounded-2xl p-4">
          <div className="flex flex-wrap gap-2 items-center"><b>{inv.title}</b><span className="chip text-cyan-300">{inv.status}</span><span className="text-xs text-slate-400">{inv.device || 'any device'} · {inv.application || 'any app'} · by {inv.createdBy} · {fmt(inv.createdAt)}</span>
            <button className="btn btn-ghost ml-auto !py-1" onClick={async () => { await api('/api/investigations', { method: 'PATCH', body: JSON.stringify({ id: inv.id, status: inv.status === 'open' ? 'closed' : 'open' }) }); load(); }}>{inv.status === 'open' ? 'Close' : 'Reopen'}</button></div>
          {inv.notes.map((n: any, i: number) => <div key={i} className="text-sm mt-2 border-l-2 border-cyan-500/50 pl-3">{n.text}<div className="text-[11px] text-slate-500">{n.by} · {fmt(n.at)}</div></div>)}
          <div className="flex gap-2 mt-3"><input placeholder="Add investigation note…" value={noteText[inv.id] || ''} onChange={e => setNoteText({ ...noteText, [inv.id]: e.target.value })} className="text-sm flex-1" />
            <button className="btn btn-primary" onClick={async () => { await api('/api/investigations', { method: 'PATCH', body: JSON.stringify({ id: inv.id, note: noteText[inv.id] }) }); setNoteText({ ...noteText, [inv.id]: '' }); load(); }}>Add note</button></div>
        </div>) : <Empty msg="No investigations yet." />}
      </div>;
      case 'alerts': return <div className="space-y-3">
        <p className="text-sm text-slate-400">Alerts flag conditions worth reviewing — they do not declare activity malicious without evidence. Configure preferences in Settings.</p>
        {data.alerts.length ? data.alerts.map((a: any) => <div key={a.id} className="glass rounded-2xl p-4 flex flex-wrap gap-3 items-start">
          <ShieldAlert className={`w-6 h-6 ${a.severity === 'high' ? 'text-red-400' : a.severity === 'medium' ? 'text-amber-300' : 'text-cyan-300'}`} />
          <div className="flex-1 min-w-60"><b>{a.title}</b> <span className="chip text-amber-300">{a.severity}</span> <span className="chip text-slate-300">{a.status}</span> <Badge v={a.verificationStatus} />
            <p className="text-sm text-slate-400 mt-1">{a.description}</p><span className="text-xs text-slate-500">{a.source} · {fmt(a.createdAt)}</span></div>
          {a.status === 'open' && <button className="btn btn-ghost" onClick={async () => { await api('/api/alerts', { method: 'PATCH', body: JSON.stringify({ id: a.id, status: 'acknowledged' }) }); load(); }}><Check className="w-4 h-4" /> Acknowledge</button>}
        </div>) : <Empty msg="No alerts." />}
      </div>;
      case 'integrations': return <div className="grid xl:grid-cols-3 gap-4">{data.integrations.map((i: any) => <div key={i.id} className="glass rounded-2xl p-5">
        <Plug className="w-8 h-8 text-cyan-300 mb-2" /><b className="text-lg">{i.name}</b>
        <div className="text-sm text-slate-400 mt-2 space-y-1">
          <div>Status: <span className={i.status === 'connected' ? 'text-emerald-300' : 'text-amber-300'}>{i.credentialsMissing ? 'credentials missing' : i.status}</span></div>
          <div>Auth: {i.authStatus}</div><div>Permissions: {i.permissions.join(', ')}</div>
          <div>Last sync: {fmt(i.lastSyncAt)}</div>{i.error && <div className="text-red-300">Error: {i.error}</div>}
        </div>
        {i.provider === 'google' && <div className="flex flex-wrap gap-2 mt-4">
          <button className="btn btn-primary" onClick={async () => { try { const d = await api('/api/integrations/gmail/connect'); window.location.href = d.authUrl; } catch (e: any) { notify(e.message); } }}>Connect Gmail</button>
          <button className="btn btn-ghost" onClick={async () => { try { const d = await api('/api/integrations/gmail/sync', { method: 'POST' }); notify(`Gmail sync: ${d.synced} new metadata event(s)`); load(); } catch (e: any) { notify(e.message); } }}>Sync now</button>
          <button className="btn btn-ghost" onClick={async () => { await api('/api/integrations/gmail/disconnect', { method: 'POST' }); notify('Gmail disconnected'); load(); }}>Disconnect</button>
        </div>}
        {i.provider === 'meta' && <p className="text-xs text-slate-500 mt-4">Official WhatsApp Business Cloud API only — personal WhatsApp activity is not accessible and is never claimed. Set WHATSAPP_* env vars and point the Meta webhook to <code>/api/integrations/whatsapp/webhook</code>.</p>}
        {i.provider === 'digital-flow' && <p className="text-xs text-slate-500 mt-4">Register a device (Connected Devices) to get a token, then POST observed events to <code>/api/events/ingest</code> with <code>x-device-token</code>.</p>}
      </div>)}</div>;
      case 'reports': return <div className="glass rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap gap-2 items-center">
          <select value={reportType} onChange={e => setReportType(e.target.value)}>{['events', 'alerts', 'devices', 'network', 'logins', 'investigations', 'applications'].map(t => <option key={t} value={t}>{t}</option>)}</select>
          <span className="text-sm text-slate-400">{data.count} record(s) · generated {fmt(data.generatedAt)}</span>
          <a className="btn btn-primary" href={`/api/reports?type=${reportType}&format=csv`}><Download className="w-4 h-4" /> Download CSV</a>
          <button className="btn btn-ghost" onClick={() => window.print()}>Print / Save PDF</button>
        </div>
        <div className="overflow-auto max-h-[55vh]"><table className="w-full text-xs"><tbody>
          {(data.rows || []).map((r: any, i: number) => <tr key={i} className="border-t border-slate-800"><td className="py-1.5 pr-3 text-slate-400">{r.createdAt ? fmt(r.createdAt) : ''}</td><td>{r.title || r.name || r.query || r.userEmail || r.id}</td><td><Badge v={r.verificationStatus} /></td></tr>)}
        </tbody></table>{!data.rows?.length && <Empty msg="No records for this report type." />}</div>
      </div>;
      case 'settings': return <div className="grid xl:grid-cols-2 gap-4">
        <div className="glass rounded-2xl p-5 space-y-3"><h3 className="font-bold">Profile & preferences</h3>
          <div className="text-sm text-slate-400">{data.profile.email} · role {data.profile.role} · email verified: {String(data.profile.emailVerified)}</div>
          {settingsForm && <>
            <label className="block text-xs">Data retention (days)<input type="number" value={settingsForm.retentionDays ?? 90} onChange={e => setSettingsForm({ ...settingsForm, retentionDays: Number(e.target.value) })} className="block mt-1 w-32" /></label>
            <div className="text-sm font-semibold pt-1">Alert preferences</div>
            {Object.entries(settingsForm.alertPrefs || {}).map(([k, v]: any) => <label key={k} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!v} onChange={e => setSettingsForm({ ...settingsForm, alertPrefs: { ...settingsForm.alertPrefs, [k]: e.target.checked } })} className="w-4 h-4" />{k}</label>)}
            <button className="btn btn-primary" onClick={async () => { await api('/api/settings', { method: 'PATCH', body: JSON.stringify({ settings: settingsForm }) }); notify('Settings saved'); }}>Save settings</button>
          </>}
        </div>
        <div className="glass rounded-2xl p-5 space-y-3"><h3 className="font-bold">Change password</h3>
          <input type="password" placeholder="Current password" value={pwForm.current} onChange={e => setPwForm({ ...pwForm, current: e.target.value })} className="block w-full" />
          <input type="password" placeholder="New password (8+ chars)" value={pwForm.next} onChange={e => setPwForm({ ...pwForm, next: e.target.value })} className="block w-full" />
          <button className="btn btn-primary" onClick={async () => { try { await api('/api/auth/password', { method: 'POST', body: JSON.stringify(pwForm) }); notify('Password changed'); setPwForm({ current: '', next: '' }); } catch (e: any) { notify(e.message); } }}>Update password</button>
          <p className="text-xs text-slate-500">Sessions use an HttpOnly signed cookie (7 days). Account deletion / data export: export reports as CSV, then an admin can remove the account from the store / database — see README privacy notes.</p>
        </div>
      </div>;
      case 'users': return <div className="glass rounded-2xl p-4 overflow-auto"><table className="w-full text-sm"><thead><tr className="text-left text-slate-400"><th className="py-2">Name</th><th>Email</th><th>Role</th><th>Verified</th><th>Last login</th></tr></thead><tbody>
        {data.users.map((u: any) => <tr key={u.id} className="border-t border-slate-800"><td className="py-2">{u.name}</td><td>{u.email}</td>
          <td><select value={u.role} onChange={async e => { try { await api('/api/users', { method: 'PATCH', body: JSON.stringify({ id: u.id, role: e.target.value }) }); notify(`Role updated: ${u.email}`); load(); } catch (err: any) { notify(err.message); } }} className="text-sm py-1">{['admin', 'analyst', 'viewer'].map(r => <option key={r}>{r}</option>)}</select></td>
          <td>{String(u.emailVerified)}</td><td>{fmt(u.lastLoginAt)}</td></tr>)}
      </tbody></table></div>;
      case 'audit': return <div className="glass rounded-2xl p-4 overflow-auto"><table className="w-full text-sm"><thead><tr className="text-left text-slate-400"><th className="py-2">When</th><th>Actor</th><th>Action</th><th>Detail</th><th>IP</th></tr></thead><tbody>
        {data.auditLogs.map((a: any) => <tr key={a.id} className="border-t border-slate-800"><td className="py-2 whitespace-nowrap">{fmt(a.createdAt)}</td><td>{a.actor}</td><td className="text-cyan-200">{a.action}</td><td>{a.detail}</td><td>{a.ip || 'local'}</td></tr>)}
      </tbody></table>{!data.auditLogs.length && <Empty msg="No audit entries yet." />}</div>;
      default: return <Empty msg="Module loading…" />;
    }
  }
}

function EventDetail({ e, close }: { e: any; close: () => void }) {
  return <div className="glass rounded-2xl p-4 border-cyan-400/40">
    <div className="flex gap-2 items-center"><b>{e.title}</b><Badge v={e.verificationStatus} /><button className="ml-auto" onClick={close}><X className="w-5 h-5" /></button></div>
    <p className="text-sm text-slate-300 mt-2">{e.description}</p>
    <div className="grid sm:grid-cols-2 gap-x-6 text-sm mt-2">
      {[['Type', e.type], ['Application', e.application], ['Device', e.device], ['Status', e.status], ['Source', e.source], ['Domain', e.domain || '—'], ['IP', e.ip || 'not observed'], ['Protocol', e.protocol || '—'], ['When', fmt(e.createdAt)], ['Event ID', e.id]].map(([k, v]) => <div key={k} className="flex justify-between border-b border-slate-800 py-1"><span className="text-slate-400">{k}</span><span>{v}</span></div>)}
    </div>
  </div>;
}

function AuthScreen({ onLogin }: { onLogin: (u: any) => void }) {
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>('login');
  const [form, setForm] = useState({ name: '', email: 'admin@digitalflow.local', password: '' });
  const [msg, setMsg] = useState('');
  const submit = async (ev: any) => {
    ev.preventDefault(); setMsg('');
    try {
      if (mode === 'forgot') { const d = await api('/api/auth/forgot', { method: 'POST', body: JSON.stringify({ email: form.email }) }); setMsg(d.message + (d.devResetToken ? ` Dev reset token: ${d.devResetToken}` : '')); return; }
      const d = await api(mode === 'login' ? '/api/auth/login' : '/api/auth/register', { method: 'POST', body: JSON.stringify(form) });
      onLogin(d.user);
    } catch (e: any) { setMsg(e.message); }
  };
  return <div className="min-h-screen grid place-items-center p-4">
    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="glass rounded-3xl p-8 w-full max-w-md shadow-glow">
      <div className="flex items-center gap-3 mb-1"><div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-cyan-400 to-violet-600 grid place-items-center"><Activity className="w-6 h-6 text-white" /></div>
        <div><h1 className="text-2xl font-black tracking-wide">DIGITAL FLOW</h1><p className="text-xs text-cyan-300">Understand everything that happens across your digital world.</p></div></div>
      <form onSubmit={submit} className="space-y-3 mt-6">
        {mode === 'register' && <input required placeholder="Full name" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} className="w-full" />}
        <input required type="email" placeholder="Email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} className="w-full" />
        {mode !== 'forgot' && <input required type="password" placeholder="Password" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} className="w-full" />}
        <button className="btn btn-primary w-full justify-center !py-3">{mode === 'login' ? 'Login' : mode === 'register' ? 'Create account' : 'Request password reset'}</button>
      </form>
      {msg && <p className="text-sm text-amber-300 mt-3 break-all">{msg}</p>}
      <div className="flex justify-between text-xs mt-4 text-cyan-300">
        <button onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>{mode === 'login' ? 'Create account' : 'Back to login'}</button>
        <button onClick={() => setMode('forgot')}>Forgot password?</button>
      </div>
      <button className="btn btn-ghost w-full justify-center mt-4" onClick={() => { window.location.href = '/api/auth/google'; }}>Continue with Google (OAuth)</button>
      <div className="text-xs text-slate-500 mt-5 border-t border-slate-800 pt-3">
        Demo accounts (seeded, labelled sample — change the password after first login):<br />
        <code>admin@digitalflow.local</code> / <code>DigitalFlow@123</code> (admin)<br />
        <code>analyst@digitalflow.local</code> / <code>DigitalFlow@123</code> (analyst)
      </div>
    </motion.div>
  </div>;
}
