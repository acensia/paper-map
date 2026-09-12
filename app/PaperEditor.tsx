'use client';

import { useEffect, useRef, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { areas, features } from '../lib/papers';
import type { Paper } from '../lib/papers';
import type { ArxivMetadata } from '../lib/arxiv';
import type { Classification } from '../lib/paper-tagging';
import { mergeAutofill } from '../lib/autofill';

type ImportResult = { paper: ArxivMetadata; classification: Classification | null; message: string; error?: string };

export default function PaperEditor({ paper, setPaper, editing, saving, error, vocabulary, onSave }: {
  paper: Paper; setPaper: Dispatch<SetStateAction<Paper | null>>; editing: boolean;
  saving: boolean; error: string; vocabulary: string[]; onSave: (papers: Paper[]) => Promise<void>;
}) {
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState('');
  const [importError, setImportError] = useState('');
  const [result, setResult] = useState<ImportResult | null>(null);
  const request = useRef<AbortController | null>(null);
  const dialog = useRef<HTMLElement>(null);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialog.current?.querySelector<HTMLInputElement>('input')?.focus();
    return () => { request.current?.abort(); previous?.focus(); };
  }, []);

  function update(patch: Partial<Paper>) { setPaper(current => current ? { ...current, ...patch } : null); }
  function close() { if (!saving) setPaper(null); }
  function changeUrl(url: string) {
    request.current?.abort(); request.current = null;
    setLoading(false); setResult(null); setNotice(''); setImportError(''); update({ url });
  }
  async function autofill() {
    if (loading) return;
    const controller = new AbortController(); request.current = controller;
    const snapshot = { ...paper, tags: [...paper.tags] };
    setLoading(true); setImportError(''); setNotice(''); setResult(null);
    try {
      const response = await fetch('/api/arxiv', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: controller.signal,
        body: JSON.stringify({ url: snapshot.url, vocabulary }),
      });
      const data = await response.json() as ImportResult;
      if (!response.ok) throw new Error(data.error || 'Could not autofill this paper.');
      if (controller.signal.aborted) return;
      setPaper(current => current ? mergeAutofill(current, snapshot, data.paper, data.classification) : null);
      setResult(data); setNotice(data.message);
    } catch (e) {
      if (!controller.signal.aborted) setImportError(e instanceof Error ? e.message : 'Could not autofill. Please try again.');
    } finally {
      if (request.current === controller) { setLoading(false); request.current = null; }
    }
  }

  return <div className="modal-backdrop" onClick={close}>
    <section ref={dialog} role="dialog" aria-modal="true" aria-labelledby="dialog-title" className="modal" onClick={e => e.stopPropagation()} onKeyDown={e => {
      if (e.key === 'Escape') close();
      if (e.key === 'Tab') {
        const focusable = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('button,input,select,textarea,summary')).filter(el => !el.hasAttribute('disabled'));
        const first = focusable[0], last = focusable.at(-1);
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
      }
    }}>
      <div className="modal-title"><h2 id="dialog-title">{editing ? 'Edit paper' : 'Add a paper'}</h2><button aria-label="Close dialog" onClick={close} disabled={saving}>×</button></div>
      <p>Start with a paper link. Make the connections your own.</p>
      <form onSubmit={e => { e.preventDefault(); if (!loading && !saving) void onSave([{ ...paper, title: paper.title.trim(), tags: [...new Set(paper.tags.filter(Boolean))] }]); }}>
        <div className="arxiv-import">
          <label>Paper URL<input type="url" pattern="https?://.*" value={paper.url} onChange={e => changeUrl(e.target.value)} placeholder="https://arxiv.org/abs/2406.09246" disabled={saving}/></label>
          <button type="button" className="primary autofill-button" onClick={() => void autofill()} disabled={saving || loading || !paper.url.trim()}>{loading ? 'Fetching paper & suggestions…' : '✦ Autofill from arXiv'}</button>
          <p>Fetch title, authors, and submission year. AI suggests an area and tags from the abstract when enabled. Review everything before saving.</p>
          <div aria-live="polite" role="status">{notice && <p className="import-notice">{notice}</p>}</div>
          {importError && <p className="import-error" role="alert">{importError}</p>}
          {result && <details className="import-evidence"><summary>Abstract & tag evidence</summary>
            <p>{result.paper.abstract}</p>
            {result.classification?.tags.map(item => <div key={item.tag}><strong>{item.tag}</strong><blockquote>“{item.evidence}”</blockquote></div>)}
            {result.classification && result.classification.tags.length === 0 && <p>No sufficiently supported feature tags were suggested.</p>}
          </details>}
        </div>
        <label>Paper title<input required maxLength={500} value={paper.title} onChange={e => update({ title: e.target.value })} placeholder="What have you been reading?" disabled={saving}/></label>
        <label>Authors<input value={paper.authors} onChange={e => update({ authors: e.target.value })} placeholder="Author names" disabled={saving}/></label>
        <div className="form-row">
          <label>Year<input type="number" min="1900" max="2100" required value={paper.year} onChange={e => update({ year: +e.target.value })} disabled={saving}/></label>
          <label>Research area<select value={paper.area} onChange={e => update({ area: e.target.value })} disabled={saving}>{areas.map(a => <option key={a}>{a}</option>)}</select></label>
          <label>Reading status<select value={paper.status} onChange={e => update({ status: e.target.value })} disabled={saving}>{['To read', 'Reading', 'Read'].map(s => <option key={s}>{s}</option>)}</select></label>
        </div>
        <label>Feature tags <small>Separate custom tags with commas</small><input value={paper.tags.join(',')} onChange={e => update({ tags: e.target.value.split(',').map(t => t.trim().toLowerCase()) })} placeholder="geometric, reasoning, memory" disabled={saving}/></label>
        <div className="tags suggestions">{[...new Set([...features, ...paper.tags.filter(Boolean)])].map(t => <button type="button" key={t} className={paper.tags.includes(t) ? 'picked' : ''} onClick={() => update({ tags: paper.tags.includes(t) ? paper.tags.filter(x => x !== t) : [...paper.tags.filter(Boolean), t] })} disabled={saving} aria-pressed={paper.tags.includes(t)}>{t}</button>)}</div>
        <label>Research notes<textarea rows={4} maxLength={20000} value={paper.notes} onChange={e => update({ notes: e.target.value })} placeholder="Key ideas, limitations, and connections to your work…" disabled={saving}/></label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary submit" disabled={saving || loading}>{saving ? 'Saving…' : 'Save paper'}</button>
      </form>
    </section>
  </div>;
}
