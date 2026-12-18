import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { Service, Status, Summary, UsageResponse, UsageRow } from '../shared/types';
import './style.css';

const fmt = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
const percent = (n: number | null) => n === null ? 'N/A' : (n > 0 ? '+' : '') + n.toFixed(1) + '%';
const statuses: Status[] = ['Attention', 'Stable', 'New activity', 'Insufficient data'];
const tone = (s: Status) => s === 'Attention' ? 'attention' : s === 'Stable' ? 'stable' : 'neutral';
function Icon({ name, size = 20 }: { name: string; size?: number }) {
  const paths: Record<string, React.ReactNode> = {
    alert: <><path d="M10.3 4.5 2.8 18a1.5 1.5 0 0 0 1.3 2.2h15.8a1.5 1.5 0 0 0 1.3-2.2L13.7 4.5a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4m0 3.5v.2"/></>,
    pulse: <path d="M2 12h5l3-7 4 14 3-7h5"/>,
    trend: <><path d="m3 17 6-6 4 4 8-10"/><path d="M15 5h6v6"/></>,
    check: <><path d="M12 22 4 18V6l8-4 8 4v12Z"/><path d="m8 12 3 3 5-6"/></>,
    filter: <><path d="M3 6h18M6 12h12m-8 6h4"/></>,
    chart: <><path d="M3 3v18h18"/><path d="m6 15 5-6 4 3 6-8"/></>,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}
async function get<T>(path: string, signal: AbortSignal): Promise<T> {
  const r = await fetch(path, { signal });
  if (!r.ok) throw new Error('The operations data could not be loaded.');
  return r.json() as Promise<T>;
}
function Header() {
  return <header className="topbar"><div className="top-inner">
    <div className="brand"><svg className="mark" viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" rx="11" fill="#126b62"/><path d="M11 12h10c5 0 8 3 8 7 0 2-1 4-4 5 3 1 5 3 5 6H11V12Zm6 5v5h4c2 0 3-1 3-3s-1-2-3-2h-4Zm0 9v3h7c0-2-1-3-3-3h-4Z" fill="white"/></svg><span>ID8NXT</span></div>
    <span className="divider"/><span className="product">Operations console</span>
    <div className="environment"><span className="dot"/> Service monitoring</div>
  </div></header>;
}
function Card({ icon, title, value, detail, accent }: { icon: string; title: string; value: string; detail: string; accent: string }) {
  return <article className="metric"><div className="metric-top"><span>{title}</span><span className={'metric-icon ' + accent}><Icon name={icon}/></span></div><div className="metric-value">{value}</div><div className="metric-detail">{detail}</div></article>;
}
function Chart({ rows, service }: { rows: UsageRow[]; service: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const [narrow, setNarrow] = useState(() => window.innerWidth <= 600);
  useEffect(() => {
    const update = () => setNarrow(window.innerWidth <= 600);
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);
  const width = narrow ? 360 : 880, height = narrow ? 180 : 220, left = narrow ? 48 : 66, right = 18, top = 14, bottom = 30;
  const sorted = [...rows].sort((a,b) => a.date.localeCompare(b.date));
  if (!sorted.length) return <p className="notice">No daily usage is available for this service.</p>;
  const start = Date.parse(sorted[0].date + 'T00:00:00Z'), end = Date.parse(sorted[sorted.length - 1].date + 'T00:00:00Z');
  const max = Math.max(1, ...sorted.map(r => r.usage));
  const ceiling = Math.ceil(max / (10 ** Math.floor(Math.log10(max)))) * (10 ** Math.floor(Math.log10(max)));
  const x = (date: string) => left + (Date.parse(date + 'T00:00:00Z') - start) / Math.max(86400000, end - start) * (width - left - right);
  const y = (v: number) => top + (1 - v / ceiling) * (height - top - bottom);
  const segments: UsageRow[][] = [];
  sorted.forEach((r,i) => {
    if (!i || Date.parse(r.date) - Date.parse(sorted[i-1].date) > 86400000) segments.push([]);
    segments[segments.length - 1].push(r);
  });
  const ticks = [0, .25, .5, .75, 1];
  const dateTicks = [...new Set((narrow ? [0, .5, 1] : [0, .25, .5, .75, 1]).map(t => new Date(start + Math.round((end-start)/86400000*t)*86400000).toISOString().slice(0,10)))];
  const chosen = hover === null ? null : sorted[hover];
  return <>
    <div className="chart-scroll"><svg className="plot" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Daily requests for ${service}. Missing days are gaps. Values are available in the daily data table.`}>
      {ticks.map(t => <g key={t}><line x1={left} x2={width-right} y1={y(ceiling*t)} y2={y(ceiling*t)} stroke="#dce5e4" strokeDasharray={t === 0 ? undefined : '3 4'}/><text x={left-10} y={y(ceiling*t)+4} textAnchor="end">{new Intl.NumberFormat('en-US',{notation:'compact', maximumFractionDigits:1}).format(ceiling*t)}</text></g>)}
      {segments.map((seg,i) => <g key={i}><polyline points={seg.map(r => `${x(r.date)},${y(r.usage)}`).join(' ')} fill="none" stroke="#13796d" strokeWidth="2.8" strokeLinejoin="round" strokeLinecap="round"/>{seg.map(r => <circle key={r.date} cx={x(r.date)} cy={y(r.usage)} r="3" fill="#13796d" onMouseEnter={() => setHover(sorted.indexOf(r))} onMouseLeave={() => setHover(null)}/>)}</g>)}
      {dateTicks.map(d => <text key={d} x={x(d)} y={height-10} textAnchor={d === sorted[0].date ? 'start' : d === sorted[sorted.length-1].date ? 'end' : 'middle'}>{d.slice(5)}</text>)}
    </svg></div>
    <div className="chart-caption"><span><i className="legend-line"/> Daily requests</span><span>{chosen ? `${chosen.date}: ${fmt.format(chosen.usage)}` : 'UTC dates · gaps indicate missing days'}</span></div>
    <details className="data-details"><summary>Daily data table</summary><div className="daily-table"><table><thead><tr><th>Date (UTC)</th><th>Requests</th><th>Mean errors</th></tr></thead><tbody>{sorted.map(r => <tr key={r.date}><td>{r.date}</td><td>{fmt.format(r.usage)}</td><td>{r.error === null ? 'N/A' : fmt.format(r.error)}</td></tr>)}</tbody></table></div></details>
  </>;
}
function Dashboard() {
  const demo = import.meta.env.DEV ? import.meta.env.VITE_STATE_DEMO as string | undefined : undefined;
  const [summary, setSummary] = useState<Summary | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [state, setState] = useState<'loading'|'ready'|'error'>('loading');
  const [serviceFilter, setServiceFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [selected, setSelected] = useState('');
  const [rows, setRows] = useState<UsageRow[]>([]);
  const [chartState, setChartState] = useState<'loading'|'ready'|'error'>('loading');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    setState('loading');
    if (demo === 'loading') return () => c.abort();
    if (demo === 'error') { setState('error'); return () => c.abort(); }
    Promise.all([get<Summary>('/api/summary', c.signal), get<Service[]>('/api/services', c.signal)])
      .then(([s, list]) => {
        if (c.signal.aborted) return;
        setSummary(demo === 'empty' ? { ...s, attentionCount: 0, worstService: null, worstChangePercent: null, worstLabel: 'No clear worsening' } : s);
        const items = demo === 'empty' ? [] : demo === 'partial' ? list.slice(0, 2) : list;
        setServices(items); setSelected(items[0]?.name ?? ''); setState('ready');
      }).catch(() => { if (!c.signal.aborted) setState('error'); });
    return () => c.abort();
  }, [attempt, demo]);
  useEffect(() => {
    const c = new AbortController();
    if (!selected) { setRows([]); return () => c.abort(); }
    setChartState('loading'); setRows([]);
    get<UsageResponse>('/api/usage?service=' + encodeURIComponent(selected), c.signal)
      .then(r => { if (!c.signal.aborted) { setRows(r.rows); setChartState('ready'); } })
      .catch(() => { if (!c.signal.aborted) setChartState('error'); });
    return () => c.abort();
  }, [selected, attempt]);
  const filtered = services.filter(s => (serviceFilter === 'All' || s.name === serviceFilter) && (statusFilter === 'All' || s.status === statusFilter));
  const top = services.find(s => s.status === 'Attention');
  const outside = selected && !filtered.some(s => s.name === selected);
  return <><Header/><main className="workspace">
    <div className="page-heading"><div><div className="eyebrow">OPERATIONS / OVERVIEW</div><h1>Service health overview</h1><p>Daily usage and error signals across your services.</p></div>
      {summary && state === 'ready' && <div className="snapshot"><span className="snapshot-label">Snapshot generated</span><span>{new Date(summary.generatedAt).toLocaleString('en-GB', { timeZone: 'UTC', day:'numeric', month:'short', hour:'2-digit', minute:'2-digit' })} UTC</span></div>}
    </div>
    {state === 'loading' && <div className="panel notice" role="status">Loading operations data…</div>}
    {state === 'error' && <div className="panel notice" role="alert">Operations data is unavailable. <button onClick={() => setAttempt(a => a+1)}>Retry</button></div>}
    {state === 'ready' && summary && <>
      {demo === 'partial' && <div className="notice" role="status">Partial service data is shown.</div>}
      <section className={'banner ' + (top ? 'needs' : 'clear')} aria-label="Attention summary" role="status">
        <span className="banner-icon"><Icon name={top ? 'alert' : 'check'} size={25}/></span>
        <div className="banner-copy"><strong>{summary.attentionCount ? `${summary.attentionCount} service${summary.attentionCount === 1 ? ' needs' : 's need'} attention` : 'No services need attention'}</strong>
          <span>{top ? top.reason : 'All available services are within thresholds or lack sufficient data.'}</span></div>
        <div className="banner-action"><span>NEXT ACTION</span><strong>Review top service owner today</strong></div>
      </section>
      <section className="metrics" aria-label="Decision metrics">
        <Card icon="pulse" title="Attention" value={String(summary.attentionCount)} detail={`of ${services.length} services`} accent="amber"/>
        <Card icon="trend" title="Worst 7-day change" value={percent(summary.worstChangePercent)} detail={summary.worstService ? `${summary.worstService} · ${summary.worstLabel}` : summary.worstLabel} accent="teal"/>
        <Card icon="check" title="Clean rows" value={summary.cleanRowsPercent.toFixed(1)+'%'} detail={`${summary.affectedRows} of ${summary.totalRows} rows affected`} accent="teal"/>
      </section>
      <section className="insight" aria-label="Weekly insight"><strong>Weekly insight</strong><span>{summary.insight?.text ?? 'No clear insight this week'}</span></section>
      <section className="panel services-panel" aria-labelledby="services-heading">
        <div className="panel-heading"><div><div className="eyebrow">SERVICE RANKING</div><h2 id="services-heading">Ranked services</h2><p>Prioritized by attention status and change.</p></div><span className="count-pill">{filtered.length} services</span></div>
        <div className="filters"><span className="filter-icon"><Icon name="filter" size={18}/></span>
          <label>Service <select value={serviceFilter} onChange={e => setServiceFilter(e.target.value)}><option>All</option>{services.map(s => <option key={s.name}>{s.name}</option>)}</select></label>
          <label>Status <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}><option>All</option>{statuses.map(s => <option key={s}>{s}</option>)}</select></label>
        </div>
        {filtered.length === 0 ? <p className="notice" role="status">No services match this view.</p> : <>
          <div className="table-wrap"><table className="rank-table"><thead><tr><th>Rank</th><th>Service</th><th>Status</th><th>Reason</th><th>Recent</th><th>Prior</th><th>Change</th><th>Volume</th><th>Days R/P</th><th>Flags</th></tr></thead>
            <tbody>{filtered.map(s => <tr key={s.name} className={selected === s.name ? 'selected' : ''} onClick={() => setSelected(s.name)}>
              <td className="rank">{String(s.rank).padStart(2,'0')}</td><td><button className="service-button" aria-pressed={selected === s.name} onClick={() => setSelected(s.name)}>{s.name}</button></td>
              <td><span className={'badge '+tone(s.status)}><i/>{s.status}</span></td><td className="reason">{s.reason}</td>
              <td>{fmt.format(s.recentMean)}</td><td>{fmt.format(s.priorMean)}</td><td>{percent(s.changePercent)}</td><td>{fmt.format(s.volume)}</td>
              <td>{s.presentDays.recent}/{s.presentDays.prior}</td><td>{s.qualityFlags.join(', ') || 'None'}</td>
            </tr>)}</tbody></table></div>
          <div className="mobile-list">{filtered.map(s => <article key={s.name} className={'mobile-row '+(selected === s.name ? 'selected' : '')}>
            <div className="mobile-title"><span className="rank">{String(s.rank).padStart(2,'0')}</span><button className="service-button" aria-pressed={selected === s.name} onClick={() => setSelected(s.name)}>{s.name}</button><span className={'badge '+tone(s.status)}><i/>{s.status}</span></div>
            <p>{s.reason}</p><button className="expand" aria-expanded={expanded === s.name} onClick={() => setExpanded(expanded === s.name ? null : s.name)}>{expanded === s.name ? 'Hide details' : 'Show details'}</button>
            {expanded === s.name && <dl><dt>Recent / prior</dt><dd>{fmt.format(s.recentMean)} / {fmt.format(s.priorMean)}</dd><dt>Change</dt><dd>{percent(s.changePercent)}</dd><dt>Volume</dt><dd>{fmt.format(s.volume)}</dd><dt>Present days</dt><dd>{s.presentDays.recent}/{s.presentDays.prior}</dd><dt>Flags</dt><dd>{s.qualityFlags.join(', ') || 'None'}</dd></dl>}
          </article>)}</div>
        </>}
      </section>
      <section className="panel chart-panel" aria-labelledby="chart-heading"><div className="panel-heading"><div><div className="eyebrow">USAGE HISTORY</div><h2 id="chart-heading">Daily usage</h2><p>{selected ? `Selected service: ${selected}${outside ? ' · outside current filters' : ''}` : 'No service selected'}</p></div><span className="chart-icon"><Icon name="chart"/></span></div>
        {!selected ? <p className="notice">No usage data available.</p> : chartState === 'loading' ? <p className="notice" role="status">Loading daily usage…</p> : chartState === 'error' ? <p className="notice" role="alert">Daily usage could not be loaded. <button onClick={() => setAttempt(a => a+1)}>Retry</button></p> : <Chart key={selected} rows={rows} service={selected}/>}
      </section>
    </>}
    <footer><span>ID8NXT · Operations console</span><span>UTC reporting · Requests per day</span></footer>
  </main></>;
}
createRoot(document.getElementById('root')!).render(<Dashboard/>);
