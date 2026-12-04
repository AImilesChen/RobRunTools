import React, { useEffect, useId, useState } from 'react';
import { PLAYER_WINDOWS, SAMPLE_INTERVAL } from '../lib/player-history.mjs';
import { STEAM_PLAYER_MAX_AGE_MS, STEAM_PLAYER_REFRESH_MS } from '../lib/steam-player-observation.mjs';

const utcTime = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });
const utcDay = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const number = new Intl.NumberFormat('en-US');
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });
const formatCount = value => value === null || value === undefined ? '—' : number.format(value);
const formatStamp = time => utcDay.format(time) + ' · ' + utcTime.format(time) + ' UTC';
const isReading = value => Number.isSafeInteger(value?.players) && value.players >= 0 && Number.isFinite(value.checkedAt);
const HISTORY_REFRESH = 5 * STEAM_PLAYER_REFRESH_MS;

async function readJson(url, signal) {
  const response = await fetch(url, { signal, headers: { Accept: 'application/json' } });
  if (!response.ok) throw Error('Data unavailable');
  return response.json();
}

function useEndpoint(url, interval) {
  const [state, setState] = useState({ url: '', data: null, failed: false });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function refresh() {
      try {
        const data = await readJson(url, AbortSignal.any([controller.signal, AbortSignal.timeout(12_000)]));
        if (!controller.signal.aborted) setState({ url, data, failed: false });
      } catch {
        if (!controller.signal.aborted) {
          setState(previous => ({ url, data: previous.url === url ? previous.data : null, failed: true }));
        }
      }
    }
    void refresh();
    const timer = setInterval(() => { if (!document.hidden) void refresh(); }, interval);
    return () => { controller.abort(); clearInterval(timer); };
  }, [url, interval, attempt]);
  return {
    data: state.url === url ? state.data : null,
    lastData: state.data,
    failed: state.url === url && state.failed,
    retry: () => setAttempt(count => count + 1),
  };
}

function Metric({ label, reading, caption, primary = false }) {
  return <article className={primary ? 'player-metric player-metric-main' : 'player-metric'}>
    <h2>{label}</h2>
    <strong>{formatCount(reading?.players)}</strong>
    <p>{caption}</p>
  </article>;
}

function Chart({ history, range }) {
  const [container, setContainer] = useState(null);
  const [width, setWidth] = useState(760);
  const [active, setActive] = useState(null);
  const gradient = useId();
  useEffect(() => {
    if (!container) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(250, entry.contentRect.width)));
    observer.observe(container);
    return () => observer.disconnect();
  }, [container]);

  const { interval, duration } = PLAYER_WINDOWS[range];
  const end = history.generatedAt;
  const start = end - duration;
  const available = history.buckets.filter(point => point.players !== null);
  const highest = Math.max(1, ...available.map(point => point.players));
  const scale = 10 ** Math.floor(Math.log10(highest / 4));
  const step = Math.ceil(highest / (4 * scale)) * scale;
  const height = width < 560 ? 218 : 258;
  const left = width < 560 ? 40 : 49;
  const right = width - 17;
  const top = 20;
  const bottom = height - 30;
  const x = time => left + ((time - start) / duration) * (right - left);
  const y = value => bottom - (value / (4 * step)) * (bottom - top);
  const timeLabel = range === '24h' ? utcTime : utcDay;
  const labelCount = width < 560 ? 3 : 7;
  const segments = [];
  let last = null;
  for (const point of history.buckets) {
    if (point.players === null) { last = null; continue; }
    if (!last) { last = []; segments.push(last); }
    last.push(point);
  }

  const selected = active === null ? null : history.buckets[active];
  const peak = available.reduce((best, point) => !best || point.players > best.players ? point : best, null);
  const latest = available.at(-1);
  const chartNotes = !selected && range === '24h' && width >= 650 && peak && latest
    ? Math.abs(x(peak.time) - x(latest.time)) > 115 ? [peak, latest] : [latest]
    : [];
  function pointFromPointer(event) {
    const bounds = event.currentTarget.getBoundingClientRect();
    const position = (event.clientX - bounds.left) * width / bounds.width;
    if (position < left || position > right) return;
    const time = start + (position - left) * duration / (right - left);
    const index = history.buckets.reduce((best, point, i, buckets) =>
      Math.abs(point.time - time) < Math.abs(buckets[best].time - time) ? i : best, 0);
    setActive(index);
  }
  function keyboardPoint(event) {
    const lastIndex = history.buckets.length - 1;
    const index = active ?? lastIndex;
    const positions = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: lastIndex };
    if (!Object.hasOwn(positions, event.key)) return;
    event.preventDefault();
    setActive(Math.max(0, Math.min(lastIndex, positions[event.key])));
  }
  const describePoint = point => formatStamp(point.time) + ' · ' +
    (point.players === null ? 'No sample' : formatCount(point.players) + (interval === SAMPLE_INTERVAL ? ' players' : ' average players · ' + point.samples + ' samples'));

  return <figure ref={setContainer} className="players-chart">
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Steam concurrent players over time" aria-describedby="player-chart-help"
      tabIndex="0" onKeyDown={keyboardPoint} onPointerMove={event => { if (event.pointerType === 'mouse') pointFromPointer(event); }}
      onPointerDown={pointFromPointer} onPointerLeave={() => setActive(null)} onBlur={() => setActive(null)}>
      <defs><linearGradient id={gradient} x2="0%" y2="100%"><stop stopColor="#2be2ca" stopOpacity=".29"/><stop offset="1" stopColor="#2be2ca" stopOpacity=".02"/></linearGradient></defs>
      {Array.from({ length: 5 }, (_, i) => <g key={i}>
        <line x1={left} x2={right} y1={y(i * step)} y2={y(i * step)} />
        <text x={left - 8} y={y(i * step) + 4} textAnchor="end">{compact.format(i * step)}</text>
      </g>)}
      {Array.from({ length: labelCount }, (_, i) => {
        const time = start + i * duration / (labelCount - 1);
        return <g key={i}><line x1={x(time)} x2={x(time)} y1={top} y2={bottom}/>
          <text x={x(time)} y={height - 7} textAnchor={i === 0 ? 'start' : i === labelCount - 1 ? 'end' : 'middle'}>{timeLabel.format(time)}</text></g>;
      })}
      {segments.map(segment => {
        const path = segment.map(point => `${x(point.time)},${y(point.players)}`).join(' ');
        return segment.length === 1
          ? <circle key={segment[0].time} cx={x(segment[0].time)} cy={y(segment[0].players)} r="3" fill="#2be2ca"/>
          : <g key={segment[0].time}>
            <polygon points={`${x(segment[0].time)},${bottom} ${path} ${x(segment.at(-1).time)},${bottom}`} fill={`url(#${gradient})`}/>
            <polyline points={path} fill="none" stroke="#2be2ca" strokeWidth="2.5" strokeLinejoin="round"/>
          </g>;
      })}
      {selected && <line className="players-cursor" x1={x(selected.time)} x2={x(selected.time)} y1={top} y2={bottom}/>}
      {(selected ? [selected] : [...new Set([peak, latest])]).filter(point => point?.players != null).map(point =>
        <circle key={point.time} cx={x(point.time)} cy={y(point.players)} r="4"
          fill={point === peak ? '#ffc471' : '#2be2ca'} stroke="#15191e"/>)}
    </svg>
    {selected && <div aria-hidden="true" className="player-tooltip"
      style={{ left: Math.min(width - 125, Math.max(10, x(selected.time) - 55)), top: 0 }}>
      <span>{formatStamp(selected.time)}</span><strong>{selected.players === null ? 'No sample' : formatCount(selected.players)}</strong>
    </div>}
    {chartNotes.map(point => <div key={point.time} aria-hidden="true"
      className={point === latest ? 'player-tooltip player-tooltip-latest' : 'player-tooltip'}
      style={{ left: Math.min(right - 92, Math.max(left, x(point.time) - 98)),
        top: Math.min(bottom - 48, y(point.players) + 11) }}>
      <span>{utcTime.format(point.time)} UTC</span><strong>{formatCount(point.players)}</strong>
    </div>)}
    <figcaption id="player-chart-help">{selected ? describePoint(selected) : interval === SAMPLE_INTERVAL
      ? 'Gaps indicate missing samples. Use the arrow keys to inspect chart points.'
      : 'Hourly averages · Missing hours appear as gaps. Use the arrow keys to inspect chart points.'}</figcaption>
    {selected && <span className="sr-only" role="status">{describePoint(selected)}</span>}
  </figure>;
}

export default function PlayerActivity() {
  const [range, setRange] = useState('24h');
  const [showAll, setShowAll] = useState(false);
  const [clock, setClock] = useState(0);
  const live = useEndpoint('/api/servers/overview', STEAM_PLAYER_REFRESH_MS);
  const archive = useEndpoint('/api/player-count/history?range=' + range, HISTORY_REFRESH);
  const history = archive.data?.window === range ? archive.data : null;
  useEffect(() => {
    setClock(Date.now());
    const timer = setInterval(() => setClock(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  const summary = history ?? archive.lastData;
  const reading = [live.data, summary?.latest].filter(isReading).sort((a, b) => b.checkedAt - a.checkedAt)[0];
  const delayed = reading && clock - reading.checkedAt > STEAM_PLAYER_MAX_AGE_MS;
  const hasPoints = history?.buckets.some(point => point.players !== null);
  const rows = summary?.days ?? [];
  const coverage = history?.trackingSince ? 'Tracking since ' + formatStamp(history.trackingSince) : '';
  return <>
    <div className="player-metrics">
      <Metric primary label="Playing now on Steam" reading={reading} caption={reading
        ? (delayed ? 'Delayed · ' : '') + (reading.source || 'Steam sample') + ' · ' + formatStamp(reading.checkedAt)
        : live.failed ? 'Steam count unavailable' : 'Checking Steam…'}/>
      <Metric label="24h observed peak" reading={summary?.peak24h} caption={summary?.peak24h
        ? 'Peak at ' + formatStamp(summary.peak24h.checkedAt) : 'Awaiting recorded samples'}/>
      <Metric label="Peak since tracking" reading={summary?.peakRecorded} caption={summary?.peakRecorded
        ? 'Peak at ' + formatStamp(summary.peakRecorded.checkedAt) : 'Awaiting recorded samples'}/>
    </div>
    {live.failed && <p className="player-live-retry"><button type="button" onClick={live.retry}>Retry Steam reading</button></p>}
    <section className="player-panel player-activity" aria-labelledby="player-activity-title">
      <div className="player-panel-head"><div><h2 id="player-activity-title">Player activity</h2>
        <p>{range === '24h' ? '10-minute samples' : 'Hourly averages'} · UTC</p>
      </div><div className="player-ranges" role="group" aria-label="Chart range">
        {Object.entries(PLAYER_WINDOWS).map(([key, window]) => <button key={key} type="button" onClick={() => setRange(key)} aria-pressed={range === key}>{window.label}</button>)}
      </div></div>
      {hasPoints ? <Chart key={range} history={history} range={range}/> : <div className="player-chart-empty" role="status">
        <p>{archive.failed ? 'Player history is temporarily unavailable.' : history ? 'Waiting for samples in this period.' : 'Loading player history…'}</p>
        {archive.failed && <button type="button" onClick={archive.retry}>Retry history</button>}
      </div>}
      {archive.failed && history && <p className="player-data-note">Showing previously loaded samples. <button type="button" onClick={archive.retry}>Retry history</button></p>}
      {coverage && <p className="player-data-note">{coverage}</p>}
    </section>
    <section className="player-panel player-daily" aria-labelledby="player-daily-title">
      <h2 id="player-daily-title">Daily player history</h2>
      <table>
        <thead><tr><th scope="col">Date (UTC)</th><th scope="col">Observed peak</th><th scope="col">Average</th><th scope="col">Samples</th></tr></thead>
        <tbody>{(showAll ? rows : rows.slice(0, 3)).map(row => <tr key={row.date}>
          <th scope="row"><time dateTime={row.date}>{utcDay.format(Date.parse(row.date))}</time>
            {row.state !== 'complete' && <small>{row.state}</small>}
          </th>
          <td>{formatCount(row.peak)}</td><td>{formatCount(row.average)}</td><td>{row.samples} / {row.expected}</td>
        </tr>)}
        {!rows.length && <tr><td colSpan="4">{archive.failed ? 'Historical data unavailable.' : history ? 'Daily totals appear after the first sample.' : 'Loading daily totals…'}</td></tr>}</tbody>
      </table>
      {rows.length > 3 && <button className="player-more-days" type="button" aria-expanded={showAll}
        onClick={() => setShowAll(value => !value)}>{showAll ? 'Show fewer days' : 'Show more days'}</button>}
    </section>
  </>;
}
