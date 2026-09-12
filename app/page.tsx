'use client';
import Link from 'next/link';
import PaperEditor from './PaperEditor';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Paper, areas, colors, features, demo, shared, validPaper } from '../lib/papers';
export default function Home() {
    const [papers, setPapers] = useState<Paper[]>([]), [loaded, setLoaded] = useState(false), [error, setError] = useState(''), [sample, setSample] = useState(true), [query, setQuery] = useState(''), [area, setArea] = useState('All papers'), [tags, setTags] = useState<string[]>([]), [status, setStatus] = useState('All statuses'), [threshold, setThreshold] = useState(2), [selected, setSelected] = useState<Paper | null>(demo[1]), [view, setView] = useState('Map'), [zoom, setZoom] = useState(1), [pan, setPan] = useState({ x: 0, y: 0 }), [edit, setEdit] = useState<Paper | null>(null), [busy, setBusy] = useState(false), [fit, setFit] = useState(1);
    const file = useRef<HTMLInputElement>(null), canvas = useRef<HTMLCanvasElement>(null), stage = useRef<HTMLDivElement>(null), drag = useRef<{
        x: number;
        y: number;
        px: number;
        py: number;
    } | null>(null);
    async function load() { try {
        const r = await fetch('/api/papers');
        const d = await r.json() as {
            papers: Paper[];
            error?: string;
        };
        if (!r.ok)
            throw Error(d.error);
        setPapers(d.papers);
        setSample(d.papers.length === 0);
        setSelected(d.papers[0] || demo[1]);
        setLoaded(true);
        setError('');
    }
    catch (e) {
        setError((e as Error).message);
    } }
    useEffect(() => { let cancelled = false; fetch('/api/papers').then(async (r) => { const d = await r.json() as {
        papers: Paper[];
        error?: string;
    }; if (!r.ok)
        throw Error(d.error); return d.papers; }).then(items => { if (cancelled)
        return; setPapers(items); setSample(items.length === 0); setSelected(items[0] || demo[1]); setLoaded(true); }).catch(e => { if (!cancelled)
        setError(e.message); }); return () => { cancelled = true; }; }, []);
    const source = sample ? demo : papers;
    const allTags = useMemo(() => Array.from(new Set([...features, ...source.flatMap(p => p.tags)])).sort(), [source]);
    const visible = useMemo(() => source.filter(p => (area === 'All papers' || p.area === area) && (status === 'All statuses' || p.status === status) && tags.every(t => p.tags.includes(t)) && `${p.title} ${p.authors} ${p.tags.join(' ')} ${p.notes}`.toLowerCase().includes(query.toLowerCase())), [source, area, status, tags, query]);
    const positions = useMemo(() => visible.map((p, i) => { const group = areas.indexOf(p.area), siblings = visible.filter(v => v.area === p.area), n = siblings.findIndex(v => v.id === p.id), a = n * 2.39996 + group; const radius = 65 + Math.sqrt(n) * 55; const centers = [[290, 250], [650, 300], [445, 555]]; return { ...p, x: centers[group][0] + Math.cos(a) * radius, y: centers[group][1] + Math.sin(a) * radius, index: i }; }), [visible]);
    const edges = useMemo(() => positions.flatMap((p, i) => positions.slice(i + 1).filter(q => shared(p, q).length >= threshold).map(q => ({ a: p, b: q, weight: shared(p, q).length }))), [positions, threshold]);
    useEffect(() => { const el = canvas.current, container = stage.current; if (!el || !container)
        return; function draw() { if (!el || !container)
        return; const w = container.clientWidth, h = container.clientHeight, dpr = window.devicePixelRatio || 1; el.width = w * dpr; el.height = h * dpr; const c = el.getContext('2d'); if (!c)
        return; c.scale(dpr, dpr); c.translate(w / 2 + pan.x, h / 2 + pan.y); const scale = Math.min(w / 960, h / 800); setFit(scale); c.scale(zoom * scale, zoom * scale); c.translate(-480, -400); for (const e of edges) {
        const active = selected && (e.a.id === selected.id || e.b.id === selected.id);
        c.beginPath();
        c.moveTo(e.a.x, e.a.y);
        c.lineTo(e.b.x, e.b.y);
        c.strokeStyle = active ? '#bbb0dd99' : '#78718c30';
        c.lineWidth = active ? 1 + e.weight * .3 : .3 + e.weight * .2;
        c.stroke();
    } } draw(); const observer = new ResizeObserver(draw); observer.observe(container); return () => observer.disconnect(); }, [edges, pan, zoom, selected, view]);
    function newPaper() { setEdit({ id: crypto.randomUUID(), title: '', authors: '', year: new Date().getFullYear(), area: 'VLA', tags: [], status: 'To read', url: '', notes: '' }); }
    async function save(items: Paper[]) { setBusy(true); try {
        const r = await fetch('/api/papers', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(items) });
        const d = await r.json() as {
            papers: Paper[];
            error?: string;
        };
        if (!r.ok)
            throw Error(d.error);
        setPapers(prev => [...prev.filter(p => !items.some(i => i.id === p.id)), ...items]);
        setSample(false);
        setSelected(items[0]);
        setEdit(null);
        setError('');
    }
    catch (e) {
        setError((e as Error).message);
    }
    finally {
        setBusy(false);
    } }
    async function remove(p: Paper) { if (!confirm(`Delete “${p.title}” from your library?`))
        return; try {
        const r = await fetch('/api/papers', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: p.id }) });
        if (!r.ok)
            throw Error('Could not delete paper');
        setPapers(prev => prev.filter(x => x.id !== p.id));
        setSelected(null);
    }
    catch (e) {
        setError((e as Error).message);
    } }
    function exportLibrary() { const url = URL.createObjectURL(new Blob([JSON.stringify(papers, null, 2)], { type: 'application/json' })); const a = document.createElement('a'); a.href = url; a.download = 'paper-atlas.json'; a.click(); URL.revokeObjectURL(url); }
    return <main><aside className="sidebar"><Link className="brand" href="/" aria-label="Paper Atlas home"><span className="brandmark">✳</span> paper atlas<span className="beta">BETA</span></Link><div className="workspace"><span className="avatar">A</span><div>My research space<small>Personal library</small></div><span className="muted">⌄</span></div><div className="section-label">LIBRARY</div><button className={area === 'All papers' ? 'nav active' : 'nav'} onClick={() => setArea('All papers')}><span>◈ &nbsp; All papers</span><span>{source.length}</span></button>{areas.map(a => <button className={area === a ? 'nav active' : 'nav'} key={a} onClick={() => setArea(a)}><span><i style={{ background: colors[a] }}/>{a === 'VLA' ? 'Vision-language-action' : a === 'World model' ? 'World models' : 'Embodied AI'}</span><span>{source.filter(p => p.area === a).length}</span></button>)}<div className="section-label label-gap">FEATURE TAGS <button onClick={() => setTags([])} title="Clear tag filters">↺</button></div><div className="tag-filters">{allTags.map(t => <button key={t} className={tags.includes(t) ? 'tag-filter checked' : 'tag-filter'} onClick={() => setTags(v => v.includes(t) ? v.filter(x => x !== t) : [...v, t])}><span className="checkbox">{tags.includes(t) ? '✓' : ''}</span>{t}<span className="tag-count">{source.filter(p => p.tags.includes(t)).length}</span></button>)}</div><div className="sidebar-bottom"><div className="local-info"><span className="green-dot"/> {sample ? 'Exploring example library' : 'Your research, connected'}</div><button onClick={() => file.current?.click()}>↥ &nbsp; Import JSON</button><button onClick={exportLibrary} disabled={!papers.length}>↧ &nbsp; Export library</button><input ref={file} hidden type="file" accept="application/json,.json" onChange={async (e) => { const f = e.target.files?.[0]; if (!f)
        return; try {
        const d = JSON.parse(await f.text());
        if (!Array.isArray(d) || !d.length || !d.every(validPaper))
            throw Error('Import a JSON array of papers using the exported library format.');
        await save(d);
    }
    catch (e) {
        setError((e as Error).message);
    } e.target.value = ''; }}/></div></aside>
 <section className="main-area"><header><div className="breadcrumb">Workspace <span>/</span> Research map</div><div className="header-right"><span className="save-indicator">{loaded ? '● Library ready' : '○ Connecting'}</span><button className="primary" onClick={newPaper}>＋ Add paper</button></div></header><section className="page-heading"><div><div className="eyebrow">YOUR KNOWLEDGE, CONNECTED</div><h1>Research map<span>.</span></h1><p>Follow the connections. Find your next idea.</p></div><div className="view-switch">{['Map', 'List'].map(v => <button className={view === v ? 'chosen' : ''} key={v} onClick={() => setView(v)}>{v === 'Map' ? '⌘' : '☷'} &nbsp;{v}</button>)}</div></section>
 {error && <div role="alert" className="error">{error} <button onClick={() => void load()}>Retry loading</button><button onClick={() => setError('')} aria-label="Dismiss error">×</button></div>}
 <div className="toolbar"><label className="search"><span>⌕</span><input aria-label="Search papers" placeholder="Search papers, authors, or ideas…" value={query} onChange={e => setQuery(e.target.value)}/><kbd>⌕</kbd></label><select aria-label="Reading status" value={status} onChange={e => setStatus(e.target.value)}>{['All statuses', 'Read', 'Reading', 'To read'].map(s => <option key={s}>{s}</option>)}</select><span className="divider"/><label className="connection-label">Connect by <select aria-label="Minimum shared tags" value={threshold} onChange={e => setThreshold(+e.target.value)}>{[1, 2, 3, 4].map(n => <option key={n} value={n}>{n}+ shared tags</option>)}</select></label></div>
 {sample && <div className="demo-banner"><span><b>Example map</b> · Fictional papers to explore how connections work.</span><button onClick={() => { setSample(false); setSelected(papers[0] || null); }}>Open my library ↗</button></div>}
 <div className="map-layout"><div className="visual-area">{view === 'Map' ? <div ref={stage} className="graph" onPointerDown={e => { if (e.target !== e.currentTarget && e.target !== canvas.current)
        return; drag.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y }; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={e => { if (drag.current)
        setPan({ x: drag.current.px + e.clientX - drag.current.x, y: drag.current.py + e.clientY - drag.current.y }); }} onPointerUp={() => drag.current = null} onPointerCancel={() => drag.current = null}><canvas ref={canvas}/><div className="graph-world" style={{ transform: `translate(${pan.x}px,${pan.y}px) scale(${zoom * fit})` }}>{areas.map((a, i) => <div key={a} className={`cluster-label cluster-${i}`} style={{ color: colors[a] }}>{a === 'VLA' ? 'VISION · LANGUAGE · ACTION' : a === 'World model' ? 'WORLD MODELS' : 'EMBODIED INTELLIGENCE'}</div>)}{positions.map(p => <button key={p.id} className={`paper-node ${selected?.id === p.id ? 'selected' : ''}`} style={{ left: p.x, top: p.y, '--node-color': colors[p.area] } as React.CSSProperties} onClick={() => setSelected(p)} aria-label={`Select ${p.title}`}><span className="orb"><span /></span><span className="node-title">{p.title}</span><span className="node-year">{p.year}</span></button>)}</div><div className="map-caption"><span className="live-dot"/> {visible.length} papers <span>·</span> {edges.length} connections</div><div className="graph-controls"><button aria-label="Zoom in" onClick={() => setZoom(z => Math.min(2, z + .15))}>＋</button><span>{Math.round(zoom * 100)}%</span><button aria-label="Zoom out" onClick={() => setZoom(z => Math.max(.4, z - .15))}>−</button><button aria-label="Reset map view" onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }}>⌖</button></div><span className="pan-hint">Drag to explore · Select a paper to connect the dots</span></div> : <div className="paper-list">{visible.map(p => <button className="list-row" key={p.id} onClick={() => setSelected(p)}><i style={{ background: colors[p.area] }}/><div><strong>{p.title}</strong><small>{p.authors} · {p.year}</small><div className="tags">{p.tags.map(t => <span key={t}>{t}</span>)}</div></div><span className="status">{p.status}</span></button>)}</div>}{!visible.length && <div className="empty"><span>✳</span><h2>{source.length ? 'No papers match' : 'A new idea starts here'}</h2><p>{source.length ? 'Try clearing a filter or searching another idea.' : 'Add your first paper to start connecting your research.'}</p><button className="primary" onClick={() => source.length ? (setQuery(''), setTags([]), setArea('All papers'), setStatus('All statuses')) : newPaper()}>{source.length ? 'Clear filters' : '＋ Add your first paper'}</button></div>}<div className="legend">{areas.map(a => <span key={a}><i style={{ background: colors[a] }}/>{a}</span>)}<span className="edge-legend">━ Shared feature tags</span></div></div>
 <aside className="detail">{selected ? <><div className="detail-top"><span>PAPER DETAILS</span><button aria-label="Close paper details" onClick={() => setSelected(null)}>×</button></div><div className="area-badge" style={{ color: colors[selected.area] }}><i style={{ background: colors[selected.area] }}/>{selected.area}</div><h2>{selected.title}</h2><p className="authors">{selected.authors || 'Authors not added'}</p><div className="metadata"><span>{selected.year}</span><span className="status">{selected.status}</span></div>{selected.url && <a className="paper-link" target="_blank" rel="noreferrer" href={selected.url}>Open paper ↗</a>}<div className="detail-section"><h3>FEATURE TAGS <span>{selected.tags.length}</span></h3><div className="tags">{selected.tags.map(t => <button key={t} onClick={() => setTags(v => v.includes(t) ? v : [...v, t])}>{t}</button>)}</div><p className="micro">Select a tag to explore related papers.</p></div><div className="detail-section"><h3>RESEARCH NOTES</h3><p className="notes">{selected.notes || 'No notes yet. Capture the main idea, evidence, limitations, or a question for your own research.'}</p></div><div className="detail-section"><h3>CONNECTED PAPERS <span>{source.filter(p => p.id !== selected.id && shared(p, selected).length >= threshold).length}</span></h3>{source.filter(p => p.id !== selected.id && shared(p, selected).length >= threshold).sort((a, b) => shared(b, selected).length - shared(a, selected).length).map(p => <button key={p.id} className="related" onClick={() => setSelected(p)}><i style={{ background: colors[p.area] }}/><span>{p.title}<small>{shared(p, selected).join(' · ')}</small></span><span>↗</span></button>)}</div><div className="detail-actions"><button onClick={() => setEdit(sample ? { ...selected, id: crypto.randomUUID(), authors: '', notes: '' } : selected)}>{sample ? '＋ Copy to my library' : 'Edit paper'}</button>{!sample && <button className="delete" onClick={() => void remove(selected)}>Delete</button>}</div></> : <div className="detail-placeholder"><span>⌘</span><h2>Ideas don’t exist in isolation.</h2><p>Select a paper to see its notes, feature tags, and connections.</p></div>}</aside></div><footer><span>Built for curious minds.</span><span>Connections indicate shared tags, not citations.</span></footer></section>
 {edit && <PaperEditor key={edit.id} paper={edit} setPaper={setEdit} editing={papers.some(p => p.id === edit.id)} saving={busy} error={error} vocabulary={allTags} onSave={save}/>}
 </main>;
}
