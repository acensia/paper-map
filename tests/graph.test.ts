import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseShelf, type Paper, type Shelf } from '../src/shelf.ts';
import { degrees, edgeGeometry, highlightOf, layoutGraph, placeLabels, selectView } from '../src/graph.ts';

const paper = (id: string, domains: string[]): Paper => ({
  id, title: `${id} title`, short: id, venue: 'arXiv', year: 2025, track: null, domains,
  orgs: [], collections: [], tags: [], pdf_available: true, links: {}, notes: [], path: `papers/arXiv2025/${id}`,
});
const shelf: Shelf = {
  version: 1,
  papers: [paper('A', ['VLA']), paper('B', ['RL', 'VLA']), paper('C', ['LLM']), paper('D', ['WM'])],
  edges: [
    { from: 'A', to: 'B', says: 'A builds on B', by: null },
    { from: 'B', to: 'A', says: 'B inspired A', by: 'claude' },
    { from: 'C', to: 'A', says: 'C reuses the tokenizer of A', by: null },
  ],
};
const none = { query: '', domain: '', venue: '', connectedOnly: false };
const sorted = (s: Set<string>) => [...s].sort();

test('"only papers with edges" drops unconnected papers', () => {
  const v = selectView(shelf, { ...none, connectedOnly: true });
  assert.deepEqual(sorted(v.core), ['A', 'B', 'C']);
  assert.equal(v.edges.length, 3);
});

test('a domain filter keeps edge neighbours as faded context', () => {
  const v = selectView(shelf, { ...none, domain: 'LLM' });
  assert.deepEqual(sorted(v.core), ['C']);
  assert.deepEqual(sorted(v.context), ['A']);
  assert.equal(v.edges.length, 1);
});

test('search also matches edge sentences', () => {
  const v = selectView(shelf, { ...none, query: 'TOKENIZER' });
  assert.deepEqual(sorted(v.core), ['A', 'C']);
});

test('color slot follows the domain, not the filter', () => {
  assert.deepEqual(shelf.papers.map(highlightOf), [0, 0, -1, 2]); // B is RL+VLA -> VLA wins (slot order)
});

test('layout is deterministic and finite', () => {
  const a = layoutGraph(shelf.papers, shelf.edges, ['VLA', 'RL']);
  const b = layoutGraph(shelf.papers, shelf.edges, ['VLA', 'RL']);
  assert.deepEqual([...a], [...b]);
  for (const p of a.values()) assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
});

test('edges between the same two papers fan out to opposite sides', () => {
  const pos = new Map([['A', { x: 0, y: 0 }], ['B', { x: 100, y: 0 }], ['C', { x: 0, y: 100 }]]);
  const shapes = edgeGeometry(shelf.edges, pos, 5, 6);
  assert.equal(shapes.length, 3);
  const ab = shapes.filter((s) => s.edge.from !== 'C');
  assert.equal(ab.length, 2);
  assert.ok(Math.sign(ab[0].mid.y) === -Math.sign(ab[1].mid.y) && ab[0].mid.y !== 0);
});

test('the real paper-shelf index parses and every edge resolves', () => {
  const raw = JSON.parse(readFileSync(new URL('../shelf/index.json', import.meta.url), 'utf8'));
  const s = parseShelf(raw);
  assert.equal(s.papers.length, raw.papers.length);
  assert.equal(s.edges.length, raw.edges.length, 'an edge points at a paper missing from the index');
  assert.equal(new Set(s.papers.map((p) => p.id)).size, s.papers.length, 'duplicate paper ids');
  const pos = layoutGraph(s.papers, s.edges, [...degrees(s.edges).keys()]);
  assert.equal(pos.size, s.papers.length);
  for (const p of pos.values()) assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
});

test('labels never overlap; zooming in makes room for more', () => {
  const near = [
    { id: 'a', text: 'Gemini Robotics 1.5', at: { x: 0, y: 0 } },
    { id: 'b', text: 'RT-1', at: { x: 40, y: 4 } },
  ];
  assert.deepEqual([...placeLabels(near, 1)], ['a']); // b would sit on top of a's label
  assert.deepEqual([...placeLabels(near, 6)].sort(), ['a', 'b']); // zoomed in, both fit
  assert.deepEqual([...placeLabels(near, 1, [{ x0: 10, y0: -5, x1: 20, y1: 5 }])], ['b']); // a reserved box (e.g. a cluster name) blocks a's label
});
