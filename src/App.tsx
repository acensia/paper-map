import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import indexUrl from '../shelf/index.json?url';
import { SHELF_REPO, folderUrl, parseShelf, shellQuote, venueLabel, yamlUrl, type Edge, type Paper, type Shelf } from './shelf.ts';
import {
  HIGHLIGHT, bounds, degrees, edgeGeometry, edgeKey, groupLabels, highlightOf, layoutGraph, placeLabels, selectView, venueKey,
  type Filters, type Point, type View,
} from './graph.ts';

type Sel = { kind: 'paper'; id: string } | { kind: 'edge'; key: string } | null;
type Hover = ({ kind: 'paper'; id: string } | { kind: 'edge'; key: string }) & { x: number; y: number };
type Tab = 'map' | 'edges' | 'papers';
type Pick = (s: Sel) => void;

const DOT = 5; // node radius on screen, px
const HIT = 12; // node hit radius on screen, px (24px target)
const LABEL = 11; // label size on screen, px
const TAB_LABEL: Record<Tab, string> = { map: 'Map', edges: 'Edges', papers: 'Papers' };
const LINK_LABEL: Record<string, string> = { arxiv: 'arXiv', pdf: 'PDF', openreview: 'OpenReview', icml: 'ICML', project: 'Project', code: 'Code', blog: 'Blog' };

const cls = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');
const clip = (s: string, n = 26) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const hlClass = (slot: number) => (slot >= 0 ? `hl${slot}` : 'hl-none');
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function countBy(items: string[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const i of items) m.set(i, (m.get(i) ?? 0) + 1);
  return new Map([...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])));
}

function activate(e: KeyboardEvent, fn: () => void) {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    fn();
  }
}

export default function App() {
  const [shelf, setShelf] = useState<Shelf | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    fetch(indexUrl)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((raw) => { if (live) setShelf(parseShelf(raw)); })
      .catch((e: unknown) => { if (live) setError(e instanceof Error ? e.message : String(e)); });
    return () => { live = false; };
  }, []);
  if (error) return <p className="status-line">Couldn't load the shelf index: {error}</p>;
  if (!shelf) return <p className="status-line">Loading the shelf…</p>;
  return <Atlas shelf={shelf} />;
}

function Atlas({ shelf }: { shelf: Shelf }) {
  const byId = useMemo(() => new Map(shelf.papers.map((p) => [p.id, p])), [shelf]);
  const edgeByKey = useMemo(() => new Map(shelf.edges.map((e) => [edgeKey(e), e])), [shelf]);
  const deg = useMemo(() => degrees(shelf.edges), [shelf]);
  const domainCounts = useMemo(() => countBy(shelf.papers.flatMap((p) => p.domains)), [shelf]);
  const groupOrder = useMemo(() => [...domainCounts.keys()], [domainCounts]);
  const venues = useMemo(() => {
    const year = new Map(shelf.papers.map((p) => [venueKey(p), p.year]));
    return [...countBy(shelf.papers.map(venueKey))].sort((a, b) => year.get(b[0])! - year.get(a[0])! || b[1] - a[1]);
  }, [shelf]);

  const [filters, setFilters] = useState<Filters>({ query: '', domain: '', venue: '', connectedOnly: shelf.edges.length > 0 });
  const [tab, setTab] = useState<Tab>('map');
  const [sel, setSel] = useState<Sel>(null);
  const view = useMemo(() => selectView(shelf, filters), [shelf, filters]);
  const set = <K extends keyof Filters>(k: K, v: Filters[K]) => setFilters((f) => ({ ...f, [k]: v }));
  const unreviewed = shelf.edges.filter((e) => e.by).length;

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') setSel(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="app">
      <header className="top">
        <h1>Paper Atlas</h1>
        <p className="summary">
          {shelf.papers.length} papers · {shelf.edges.length} edges
          {unreviewed > 0 && ` (${unreviewed} unreviewed)`} · from <a href={SHELF_REPO}>paper-shelf</a>
        </p>
      </header>

      <div className="filters" role="search">
        <input type="search" placeholder="Search papers and edge sentences" aria-label="Search"
          value={filters.query} onChange={(e) => set('query', e.target.value)} />
        <select aria-label="Domain" value={filters.domain} onChange={(e) => set('domain', e.target.value)}>
          <option value="">All domains</option>
          {[...domainCounts].map(([d, n]) => <option key={d} value={d}>{d} ({n})</option>)}
        </select>
        <select aria-label="Venue" value={filters.venue} onChange={(e) => set('venue', e.target.value)}>
          <option value="">All venues</option>
          {venues.map(([v, n]) => <option key={v} value={v}>{v} ({n})</option>)}
        </select>
        <label className="check">
          <input type="checkbox" checked={filters.connectedOnly} onChange={(e) => set('connectedOnly', e.target.checked)} />
          Only papers with edges
        </label>
        {(filters.query || filters.domain || filters.venue) && (
          <button className="text-button" onClick={() => setFilters((f) => ({ ...f, query: '', domain: '', venue: '' }))}>Clear</button>
        )}
      </div>

      <div className="workspace">
        <section className="stage">
          <div className="tabs" role="tablist" aria-label="View">
            {(Object.keys(TAB_LABEL) as Tab[]).map((t) => (
              <button key={t} role="tab" aria-selected={tab === t} className={cls('tab', tab === t && 'on')} onClick={() => setTab(t)}>
                {TAB_LABEL[t]}
              </button>
            ))}
            <span className="count">
              {view.core.size} papers{view.context.size > 0 && ` + ${view.context.size} linked`} · {view.edges.length} edges
            </span>
          </div>
          {tab === 'map' && (
            <GraphMap view={view} groupOrder={groupOrder} byId={byId} sel={sel} onSelect={setSel} hasEdges={shelf.edges.length > 0} />
          )}
          {tab === 'edges' && <EdgesTable edges={view.edges} byId={byId} sel={sel} onSelect={setSel} />}
          {tab === 'papers' && (
            <PapersTable papers={view.papers.filter((p) => view.core.has(p.id))} deg={deg} sel={sel} onSelect={setSel} />
          )}
        </section>
        <aside className="detail" aria-live="polite">
          <Detail sel={sel} shelf={shelf} byId={byId} edgeByKey={edgeByKey} onSelect={setSel} />
        </aside>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------------------- map

function GraphMap({ view, groupOrder, byId, sel, onSelect, hasEdges }: {
  view: View; groupOrder: string[]; byId: Map<string, Paper>; sel: Sel; onSelect: Pick; hasEdges: boolean;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ w: 800, h: 560 });
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) setSize({ w: width, h: height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const inView = useMemo(() => degrees(view.edges), [view.edges]);
  const labelAll = view.papers.length <= 40;
  // Labeled papers get collision room roughly the size of their label.
  const pos = useMemo(() => layoutGraph(view.papers, view.edges, groupOrder, (p) =>
    labelAll || (inView.get(p.id) ?? 0) > 0 ? Math.max(18, 8 + clip(p.short).length * 3.3) : 14,
  ), [view, groupOrder, inView, labelAll]);
  const fit = useCallback(() => {
    const b = bounds(pos.values());
    const pad = 72;
    const k = clamp(Math.min((size.w - 2 * pad) / Math.max(1, b.maxX - b.minX), (size.h - 2 * pad) / Math.max(1, b.maxY - b.minY)), 0.15, 2);
    return { k, x: size.w / 2 - (k * (b.minX + b.maxX)) / 2, y: size.h / 2 - (k * (b.minY + b.maxY)) / 2 };
  }, [pos, size]);
  const [t, setT] = useState({ k: 1, x: 0, y: 0 });
  useEffect(() => setT(fit()), [fit]);

  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const px = e.clientX - r.left, py = e.clientY - r.top;
      setT((t) => {
        const k = clamp(t.k * Math.exp(-e.deltaY * 0.0015), 0.1, 6);
        return { k, x: px - ((px - t.x) * k) / t.k, y: py - ((py - t.y) * k) / t.k };
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);
  const zoomBy = (f: number) => setT((t) => {
    const k = clamp(t.k * f, 0.1, 6), cx = size.w / 2, cy = size.h / 2;
    return { k, x: cx - ((cx - t.x) * k) / t.k, y: cy - ((cy - t.y) * k) / t.k };
  });

  const drag = useRef<{ x0: number; y0: number; tx: number; ty: number; moved: boolean } | null>(null);
  const onDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if ((e.target as Element).closest('.node, .edge-hit')) return;
    drag.current = { x0: e.clientX, y0: e.clientY, tx: t.x, ty: t.y, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x0, dy = e.clientY - d.y0;
    if (Math.abs(dx) + Math.abs(dy) > 3) d.moved = true;
    if (d.moved) setT((t) => ({ ...t, x: d.tx + dx, y: d.ty + dy }));
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    if (d && !d.moved) onSelect(null); // a click on empty space clears the selection
  };

  const [hover, setHover] = useState<Hover | null>(null);
  const screen = (p: Point) => ({ x: t.x + t.k * p.x, y: t.y + t.k * p.y });
  const pointer = (e: ReactPointerEvent) => {
    const r = wrap.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  // What the current selection emphasises: its papers and edges; everything else dims.
  const focus = useMemo(() => {
    if (!sel) return null;
    if (sel.kind === 'paper') {
      const ids = new Set([sel.id]), keys = new Set<string>();
      for (const e of view.edges) {
        if (e.from === sel.id || e.to === sel.id) { ids.add(e.from); ids.add(e.to); keys.add(edgeKey(e)); }
      }
      return { ids, keys };
    }
    const e = view.edges.find((x) => edgeKey(x) === sel.key);
    return e ? { ids: new Set([e.from, e.to]), keys: new Set([sel.key]) } : null;
  }, [sel, view.edges]);

  const k = t.k;
  const hoverKey = hover?.kind === 'edge' ? hover.key : null;
  const shapes = useMemo(() => edgeGeometry(view.edges, pos, (DOT + 2) / k, (DOT + 3) / k), [view.edges, pos, k]);
  const isStrong = (key: string) => !!focus?.keys.has(key) || hoverKey === key;
  const ordered = [...shapes].sort((a, b) => Number(isStrong(a.key)) - Number(isStrong(b.key)));
  const groupNames = useMemo(() => groupLabels(view.papers, pos), [view.papers, pos]);
  // Node labels that fit without overlapping each other or a cluster name at this zoom.
  const shownLabels = useMemo(() => {
    const rank = (p: Paper) =>
      sel?.kind === 'paper' && sel.id === p.id ? 0 : focus?.ids.has(p.id) ? 1 : (inView.get(p.id) ?? 0) > 0 ? 2 : 3;
    const candidates = view.papers
      .filter((p) => labelAll || rank(p) < 3)
      .sort((a, b) => rank(a) - rank(b) || (inView.get(b.id) ?? 0) - (inView.get(a.id) ?? 0) || a.short.length - b.short.length)
      .map((p) => ({ id: p.id, text: clip(p.short), at: pos.get(p.id)! }));
    const reserved = groupNames.length > 1 ? groupNames.map((g) => {
      const w = g.group.length * 8 + 8, y = g.top * k - 18;
      return { x0: g.x * k - w / 2, y0: y - 11, x1: g.x * k + w / 2, y1: y + 4 };
    }) : [];
    return placeLabels(candidates, k, reserved);
  }, [view.papers, pos, k, sel, focus, inView, labelAll, groupNames]);

  return (
    <div className="map-panel">
      <div className="map" ref={wrap}>
        <svg ref={svg} width={size.w} height={size.h} role="group" aria-label="Map of papers and edges"
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => { drag.current = null; }}>
          <defs>
            {(['arrow', 'arrow-strong'] as const).map((id) => (
              <marker key={id} id={id} viewBox="0 0 10 10" refX="10" refY="5" orient="auto"
                markerUnits="userSpaceOnUse" markerWidth={8 / k} markerHeight={8 / k}>
                <path d="M0,1 L10,5 L0,9 z" className={id} />
              </marker>
            ))}
          </defs>
          <g transform={`translate(${t.x},${t.y}) scale(${k})`}>
            {groupNames.length > 1 && (
              <g className="groups" aria-hidden="true">
                {groupNames.map((l) => (
                  <text key={l.group} x={l.x} y={l.top - 18 / k} fontSize={LABEL / k} strokeWidth={4 / k} textAnchor="middle" className="group-label">
                    {l.group}
                  </text>
                ))}
              </g>
            )}
            <g className="edges" aria-hidden="true">
              {ordered.map((s) => {
                const strong = isStrong(s.key);
                return (
                  <path key={s.key} d={s.d} markerEnd={`url(#${strong ? 'arrow-strong' : 'arrow'})`}
                    className={cls('edge', !!s.edge.by && 'agent', strong && 'strong', !!focus && !strong && 'dim')} />
                );
              })}
            </g>
            <g className="edge-hits">
              {shapes.map((s) => (
                <path key={s.key} d={s.d} className="edge-hit"
                  onPointerEnter={(e) => setHover({ kind: 'edge', key: s.key, ...pointer(e) })}
                  onPointerMove={(e) => setHover({ kind: 'edge', key: s.key, ...pointer(e) })}
                  onPointerLeave={() => setHover(null)}
                  onClick={() => onSelect({ kind: 'edge', key: s.key })} />
              ))}
            </g>
            <g className="nodes">
              {view.papers.map((p) => {
                const pt = pos.get(p.id)!;
                const selected = sel?.kind === 'paper' && sel.id === p.id;
                const show = () => setHover({ kind: 'paper', id: p.id, ...screen(pt) });
                return (
                  <g key={p.id} transform={`translate(${pt.x},${pt.y})`} tabIndex={0} role="button" aria-pressed={selected}
                    aria-label={`${p.short}, ${venueLabel(p)}, ${inView.get(p.id) ?? 0} edges`}
                    className={cls('node', hlClass(highlightOf(p)), view.context.has(p.id) && 'context',
                      !!focus && !focus.ids.has(p.id) && 'dim', selected && 'selected')}
                    onClick={() => onSelect({ kind: 'paper', id: p.id })}
                    onKeyDown={(e) => activate(e, () => onSelect({ kind: 'paper', id: p.id }))}
                    onPointerEnter={show} onFocus={show}
                    onPointerLeave={() => setHover(null)} onBlur={() => setHover(null)}>
                    <circle className="hit" r={HIT / k} />
                    <circle className="dot" r={(selected ? DOT + 1.5 : DOT) / k} />
                  </g>
                );
              })}
            </g>
            {/* Labels in their own layer so no neighbouring dot paints over them; still clickable. */}
            <g className="labels">
              {view.papers.filter((p) => shownLabels.has(p.id)).map((p) => {
                const pt = pos.get(p.id)!;
                return (
                  <text key={p.id} x={pt.x + (DOT + 5) / k} y={pt.y + (LABEL * 0.35) / k} fontSize={LABEL / k} strokeWidth={3 / k}
                    className={cls('label', view.context.has(p.id) && 'context', !!focus && !focus.ids.has(p.id) && 'dim')}
                    onClick={() => onSelect({ kind: 'paper', id: p.id })}
                    onPointerEnter={() => setHover({ kind: 'paper', id: p.id, ...screen(pt) })}
                    onPointerLeave={() => setHover(null)}>
                    {clip(p.short)}
                  </text>
                );
              })}
            </g>
          </g>
        </svg>

        {hover && <Tip hover={hover} byId={byId} view={view} width={size.w} height={size.h} />}

        {view.papers.length === 0 && (
          <div className="map-empty">
            {hasEdges ? (
              <p>No papers match these filters.</p>
            ) : (
              <p>No edges yet. Add one in paper-shelf:<br /><code>python3 scripts/shelf.py edge A B "one sentence"</code></p>
            )}
          </div>
        )}

        <div className="zoom" role="group" aria-label="Zoom">
          <button onClick={() => zoomBy(1.3)} aria-label="Zoom in">+</button>
          <button onClick={() => zoomBy(1 / 1.3)} aria-label="Zoom out">−</button>
          <button onClick={() => setT(fit())}>Fit</button>
        </div>
      </div>
      <Legend />
    </div>
  );
}

function Tip({ hover, byId, view, width, height }: { hover: Hover; byId: Map<string, Paper>; view: View; width: number; height: number }) {
  const left = clamp(hover.x + 14, 8, Math.max(8, width - 312));
  const style = hover.y > height - 140 ? { left, bottom: height - hover.y + 14 } : { left, top: hover.y + 14 };
  if (hover.kind === 'paper') {
    const p = byId.get(hover.id);
    if (!p) return null;
    return (
      <div className="tip" style={style} role="tooltip">
        <strong>{p.short}</strong>
        {p.title !== p.short && <span>{p.title}</span>}
        <span className="muted">{venueLabel(p)} · {p.domains.join(', ') || 'no domain'}</span>
      </div>
    );
  }
  const e = view.edges.find((x) => edgeKey(x) === hover.key);
  if (!e) return null;
  return (
    <div className="tip" style={style} role="tooltip">
      <strong>{e.says}</strong>
      <span>{byId.get(e.from)?.short} → {byId.get(e.to)?.short}</span>
      {e.by && <span className="muted">by {e.by} · unreviewed</span>}
    </div>
  );
}

function Legend() {
  return (
    <div className="legend" aria-label="Legend">
      {HIGHLIGHT.map((d, i) => (
        <span key={d}><svg width="10" height="10" aria-hidden="true"><circle cx="5" cy="5" r="4" className={cls('swatch', hlClass(i))} /></svg>{d}</span>
      ))}
      <span><svg width="10" height="10" aria-hidden="true"><circle cx="5" cy="5" r="4" className="swatch hl-none" /></svg>Other domains (labeled clusters)</span>
      <span><svg width="26" height="10" aria-hidden="true"><line x1="1" y1="5" x2="25" y2="5" className="edge" /></svg>Edge, pointing from the paper its sentence is about</span>
      <span><svg width="26" height="10" aria-hidden="true"><line x1="1" y1="5" x2="25" y2="5" className="edge agent" /></svg>Written by an agent, unreviewed</span>
      <span><svg width="10" height="10" aria-hidden="true"><circle cx="5" cy="5" r="4" className="swatch hl-none faded" /></svg>Faded: linked to a match, outside the filter</span>
    </div>
  );
}

// ---------------------------------------------------------------------------- tables

function EdgesTable({ edges, byId, sel, onSelect }: { edges: Edge[]; byId: Map<string, Paper>; sel: Sel; onSelect: Pick }) {
  if (edges.length === 0) return <p className="table-empty">No edges match these filters.</p>;
  return (
    <div className="table-wrap">
      <table>
        <thead><tr><th>From</th><th>Edge</th><th>To</th><th>Written by</th></tr></thead>
        <tbody>
          {edges.map((e) => {
            const key = edgeKey(e);
            return (
              <tr key={key} className={cls(sel?.kind === 'edge' && sel.key === key && 'on')}>
                <td><button className="text-button" onClick={() => onSelect({ kind: 'paper', id: e.from })}>{byId.get(e.from)?.short}</button></td>
                <td><button className="row-button" onClick={() => onSelect({ kind: 'edge', key })}>{e.says}</button></td>
                <td><button className="text-button" onClick={() => onSelect({ kind: 'paper', id: e.to })}>{byId.get(e.to)?.short}</button></td>
                <td className="muted">{e.by ? `${e.by} (unreviewed)` : 'a person'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function PapersTable({ papers, deg, sel, onSelect }: { papers: Paper[]; deg: Map<string, number>; sel: Sel; onSelect: Pick }) {
  if (papers.length === 0) return <p className="table-empty">No papers match these filters.</p>;
  const rows = [...papers].sort((a, b) => (deg.get(b.id) ?? 0) - (deg.get(a.id) ?? 0) || b.year - a.year || a.short.localeCompare(b.short));
  return (
    <div className="table-wrap">
      <table>
        <thead><tr><th>Paper</th><th>Venue</th><th>Domains</th><th className="num">Edges</th></tr></thead>
        <tbody>
          {rows.map((p) => (
            <tr key={p.id} className={cls(sel?.kind === 'paper' && sel.id === p.id && 'on')}>
              <td>
                <button className="row-button" onClick={() => onSelect({ kind: 'paper', id: p.id })}>
                  <strong>{p.short}</strong>{p.title !== p.short && <small>{p.title}</small>}
                </button>
              </td>
              <td className="nowrap">{venueLabel(p)}</td>
              <td>{p.domains.join(', ')}</td>
              <td className="num">{deg.get(p.id) ?? 0}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ---------------------------------------------------------------------------- detail

function Detail({ sel, shelf, byId, edgeByKey, onSelect }: {
  sel: Sel; shelf: Shelf; byId: Map<string, Paper>; edgeByKey: Map<string, Edge>; onSelect: Pick;
}) {
  if (sel?.kind === 'edge') {
    const e = edgeByKey.get(sel.key);
    const a = e && byId.get(e.from), b = e && byId.get(e.to);
    if (e && a && b) {
      return (
        <div>
          <p className="eyebrow">Edge</p>
          <p className="pair">
            <button className="text-button strong" onClick={() => onSelect({ kind: 'paper', id: a.id })}>{a.short}</button>
            <span aria-label="to"> → </span>
            <button className="text-button strong" onClick={() => onSelect({ kind: 'paper', id: b.id })}>{b.short}</button>
          </p>
          <blockquote className="says">{e.says}</blockquote>
          <p className="muted">
            {e.by ? `Written by ${e.by} and not reviewed yet. Delete its “by” line in paper.yaml to confirm it.` : 'Written by a person.'}
          </p>
          <p><a href={yamlUrl(a)} target="_blank" rel="noreferrer">Edit in {a.short}’s paper.yaml</a></p>
        </div>
      );
    }
  }
  if (sel?.kind === 'paper') {
    const p = byId.get(sel.id);
    if (p) return <PaperDetail p={p} shelf={shelf} byId={byId} onSelect={onSelect} />;
  }
  return (
    <div className="intro">
      <h2>Reading the map</h2>
      <p>Each line is an <strong>edge</strong>: one sentence, written by a person or an agent, about how one paper connects to another. The arrow points from the paper the sentence is about.</p>
      <p>Select a paper to see all its edges, or a line to read its sentence. VLA, RL and WM have colors; every other domain is a labeled gray cluster.</p>
      <p className="muted">Edges are written in paper-shelf, in each paper’s <code>paper.yaml</code> or with:</p>
      <CopyCode text={'python3 scripts/shelf.py edge "Paper A" "Paper B" "One sentence."'} />
    </div>
  );
}

function PaperDetail({ p, shelf, byId, onSelect }: { p: Paper; shelf: Shelf; byId: Map<string, Paper>; onSelect: Pick }) {
  const out = shelf.edges.filter((e) => e.from === p.id);
  const inc = shelf.edges.filter((e) => e.to === p.id);
  return (
    <div>
      <p className="eyebrow">{venueLabel(p)}</p>
      <h2>{p.short}</h2>
      {p.title !== p.short && <p className="title">{p.title}</p>}
      <div className="chips">
        {p.domains.map((d) => (
          <span key={d} className="chip">
            {HIGHLIGHT.includes(d) && <svg width="8" height="8" aria-hidden="true"><circle cx="4" cy="4" r="4" className={cls('swatch', hlClass(HIGHLIGHT.indexOf(d)))} /></svg>}
            {d}
          </span>
        ))}
        {[...p.orgs, ...p.collections].map((x) => <span key={x} className="chip">{x}</span>)}
        {p.tags.map((x) => <span key={x} className="chip tag">#{x}</span>)}
      </div>
      <p className="links">
        {Object.entries(p.links).map(([k, u]) => <a key={k} href={u} target="_blank" rel="noreferrer">{LINK_LABEL[k] ?? k}</a>)}
        <a href={folderUrl(p)} target="_blank" rel="noreferrer">Shelf folder</a>
      </p>
      {!p.pdf_available && <p className="muted">No public preprint yet.</p>}

      <h3>Edges from this paper <span className="muted">{out.length}</span></h3>
      <EdgeList edges={out} other={(e) => e.to} arrow="→" byId={byId} onSelect={onSelect} empty="None yet." />
      <h3>Edges to this paper <span className="muted">{inc.length}</span></h3>
      <EdgeList edges={inc} other={(e) => e.from} arrow="←" byId={byId} onSelect={onSelect} empty="None yet." />

      <h3>Add an edge</h3>
      <CopyCode text={`python3 scripts/shelf.py edge ${shellQuote(p.short)} "<other paper>" "<one sentence>"`} />
      {p.notes.length > 0 && (
        <>
          <h3>Notes</h3>
          <ul className="notes">{p.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
        </>
      )}
      {p.domains.length === 0 && <p className="muted">This paper has no domain yet.</p>}
    </div>
  );
}

function EdgeList({ edges, other, arrow, byId, onSelect, empty }: {
  edges: Edge[]; other: (e: Edge) => string; arrow: string; byId: Map<string, Paper>; onSelect: Pick; empty: string;
}) {
  if (edges.length === 0) return <p className="muted">{empty}</p>;
  return (
    <ul className="edge-list">
      {edges.map((e) => {
        const o = byId.get(other(e));
        return (
          <li key={edgeKey(e)} className={cls(!!e.by && 'agent')}>
            <button className="text-button strong" onClick={() => o && onSelect({ kind: 'paper', id: o.id })}>{arrow} {o?.short}</button>
            <button className="row-button" onClick={() => onSelect({ kind: 'edge', key: edgeKey(e) })}>{e.says}</button>
            {e.by && <span className="badge">by {e.by} · unreviewed</span>}
          </li>
        );
      })}
    </ul>
  );
}

function CopyCode({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard can be blocked; the command stays selectable.
    }
  };
  return (
    <div className="code">
      <code>{text}</code>
      <button className="text-button" onClick={copy}>{copied ? 'Copied' : 'Copy'}</button>
    </div>
  );
}
