// Pure graph logic: filtering, layout and edge geometry. No DOM, so it is unit-tested directly.
import {
  forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY,
  type SimulationLinkDatum, type SimulationNodeDatum,
} from 'd3-force';
import type { Edge, Paper, Shelf } from './shelf.ts';

/**
 * Domains that get a color, in fixed slot order (blue, orange, aqua). Only three are colored:
 * beyond three, categorical hues stop being reliably distinguishable on a scatter of dots, so
 * every other domain is drawn neutral and identified by its cluster label instead.
 */
export const HIGHLIGHT = ['VLA', 'RL', 'WM'];

/** Slot index (0-2) of the first highlighted domain a paper belongs to, or -1. */
export function highlightOf(p: Paper): number {
  return HIGHLIGHT.findIndex((d) => p.domains.includes(d));
}

export type Filters = { query: string; domain: string; venue: string; connectedOnly: boolean };

/** core = papers matching the filters; context = their edge neighbours that don't match. */
export type View = { papers: Paper[]; core: Set<string>; context: Set<string>; edges: Edge[] };

export const edgeKey = (e: Edge) => `${e.from}\u0000${e.to}\u0000${e.says}`;
export const venueKey = (p: Paper) => `${p.venue} ${p.year}`;
const fold = (s: string) => s.toLocaleLowerCase();

export function degrees(edges: Edge[]): Map<string, number> {
  const deg = new Map<string, number>();
  for (const e of edges) {
    deg.set(e.from, (deg.get(e.from) ?? 0) + 1);
    deg.set(e.to, (deg.get(e.to) ?? 0) + 1);
  }
  return deg;
}

export function selectView(shelf: Shelf, f: Filters): View {
  const deg = degrees(shelf.edges);
  const q = fold(f.query.trim());
  const facets = (p: Paper) =>
    (!f.domain || p.domains.includes(f.domain)) &&
    (!f.venue || venueKey(p) === f.venue) &&
    (!f.connectedOnly || (deg.get(p.id) ?? 0) > 0);
  const text = (p: Paper) => fold([p.short, p.title, ...p.domains, ...p.orgs, ...p.collections, ...p.tags].join(' '));

  const byId = new Map(shelf.papers.map((p) => [p.id, p]));
  const core = new Set(shelf.papers.filter((p) => facets(p) && (!q || text(p).includes(q))).map((p) => p.id));
  if (q) {
    // A search can also hit the sentence on an edge: both of its papers then count as matches.
    for (const e of shelf.edges) {
      if (!fold(e.says).includes(q)) continue;
      for (const id of [e.from, e.to]) if (facets(byId.get(id)!)) core.add(id);
    }
  }
  const edges = shelf.edges.filter((e) => core.has(e.from) || core.has(e.to));
  const context = new Set<string>();
  for (const e of edges) for (const id of [e.from, e.to]) if (!core.has(id)) context.add(id);
  const papers = shelf.papers.filter((p) => core.has(p.id) || context.has(p.id));
  return { papers, core, context, edges };
}

// ------------------------------------------------------------------------------- layout

export type Point = { x: number; y: number };
type SimNode = SimulationNodeDatum & { id: string; group: string };

/** Papers cluster by their first domain; edges then pull connected papers together. */
export const groupOf = (p: Paper) => p.domains[0] ?? 'Other';

function seeded(seed: number) {
  let s = seed >>> 0;
  return () => (s = (Math.imul(1664525, s) + 1013904223) >>> 0) / 4294967296;
}

/**
 * Deterministic force layout (same input, same picture). `groupOrder` fixes where clusters sit;
 * `radiusOf` is each node's collision radius (labeled nodes need room for their label).
 */
export function layoutGraph(
  papers: Paper[], edges: Edge[], groupOrder: string[], radiusOf: (p: Paper) => number = () => 18,
): Map<string, Point> {
  const rank = (g: string) => (groupOrder.includes(g) ? groupOrder.indexOf(g) : groupOrder.length);
  const groups = [...new Set(papers.map(groupOf))].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));

  // Clusters sit on a ring; each gets an arc proportional to its own footprint so big and small
  // clusters don't overlap.
  const area = new Map<string, number>(); // sum of r^2 of each cluster's nodes
  for (const p of papers) area.set(groupOf(p), (area.get(groupOf(p)) ?? 0) + radiusOf(p) ** 2);
  const footprint = (g: string) => Math.sqrt(area.get(g)! / 0.6) + 24; // ~60% packing density
  const arcs = groups.map((g) => 2 * footprint(g) + 40);
  const ring = arcs.reduce((a, b) => a + b, 0);
  const radius = groups.length > 1 ? Math.max(ring / (2 * Math.PI), ...groups.map(footprint)) : 0;
  let walked = 0;
  const centers = new Map(groups.map((g, i) => {
    const a = ((walked + arcs[i] / 2) / ring) * 2 * Math.PI - Math.PI / 2;
    walked += arcs[i];
    return [g, { x: radius * Math.cos(a), y: radius * Math.sin(a) }];
  }));
  const collide = new Map(papers.map((p) => [p.id, radiusOf(p)]));

  const nodes: SimNode[] = papers.map((p, i) => {
    const c = centers.get(groupOf(p))!;
    const a = i * 2.399963; // golden angle spreads the starting points
    const r = 10 * Math.sqrt((i % 60) + 1);
    return { id: p.id, group: groupOf(p), x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a) };
  });
  const ids = new Set(nodes.map((n) => n.id));
  const links: SimulationLinkDatum<SimNode>[] = edges
    .filter((e) => ids.has(e.from) && ids.has(e.to))
    .map((e) => ({ source: e.from, target: e.to }));

  const sim = forceSimulation(nodes)
    .randomSource(seeded(42))
    .force('link', forceLink<SimNode, SimulationLinkDatum<SimNode>>(links).id((d) => d.id).distance(90).strength(0.35))
    .force('charge', forceManyBody<SimNode>().strength(-80).distanceMax(220))
    .force('x', forceX<SimNode>((d) => centers.get(d.group)!.x).strength(0.12))
    .force('y', forceY<SimNode>((d) => centers.get(d.group)!.y).strength(0.12))
    .force('collide', forceCollide<SimNode>((d) => collide.get(d.id) ?? 18).iterations(2))
    .stop();
  const ticks = Math.ceil(Math.log(sim.alphaMin()) / Math.log(1 - sim.alphaDecay()));
  for (let i = 0; i < ticks; i++) sim.tick();
  return new Map(nodes.map((n) => [n.id, { x: n.x ?? 0, y: n.y ?? 0 }]));
}

/** Label anchor per group: centred above the group's nodes. */
export function groupLabels(papers: Paper[], pos: Map<string, Point>): { group: string; x: number; top: number }[] {
  const acc = new Map<string, { sx: number; n: number; top: number }>();
  for (const p of papers) {
    const pt = pos.get(p.id);
    if (!pt) continue;
    const a = acc.get(groupOf(p)) ?? { sx: 0, n: 0, top: Infinity };
    acc.set(groupOf(p), { sx: a.sx + pt.x, n: a.n + 1, top: Math.min(a.top, pt.y) });
  }
  return [...acc].map(([group, a]) => ({ group, x: a.sx / a.n, top: a.top }));
}

type Box = { x0: number; y0: number; x1: number; y1: number };
const overlaps = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/**
 * Chooses which node labels to draw so none overlap at zoom `k`: candidates are taken in
 * priority order and skipped when their (estimated) box hits one already placed or a
 * reserved box such as a cluster name. Zooming in frees space, so more labels appear.
 */
export function placeLabels(
  candidates: { id: string; text: string; at: Point }[], k: number,
  reserved: Box[] = [], charPx = 6.4, offsetPx = 9, heightPx = 14,
): Set<string> {
  const placed: Box[] = [...reserved];
  const shown = new Set<string>();
  for (const c of candidates) {
    const x = c.at.x * k, y = c.at.y * k;
    const box = { x0: x + offsetPx - 2, y0: y - heightPx / 2, x1: x + offsetPx + c.text.length * charPx + 2, y1: y + heightPx / 2 };
    if (placed.some((b) => overlaps(b, box))) continue;
    placed.push(box);
    shown.add(c.id);
  }
  return shown;
}

export function bounds(points: Iterable<Point>) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  return Number.isFinite(minX) ? { minX, minY, maxX, maxY } : { minX: 0, minY: 0, maxX: 0, maxY: 0 };
}

// ------------------------------------------------------------------------ edge geometry

export type EdgeShape = { edge: Edge; key: string; d: string; mid: Point };

function toward(p: Point, q: Point, dist: number): Point {
  const dx = q.x - p.x, dy = q.y - p.y, len = Math.hypot(dx, dy) || 1;
  return { x: p.x + (dx / len) * dist, y: p.y + (dy / len) * dist };
}
const r1 = (n: number) => Math.round(n * 10) / 10;

/**
 * One quadratic path per edge. Edges sharing a pair of papers (either direction) fan out
 * symmetrically so every sentence stays separately visible and hoverable. Endpoints stop
 * `startGap` / `endGap` short of the node centres so the arrowhead sits outside the dot.
 */
export function edgeGeometry(edges: Edge[], pos: Map<string, Point>, startGap: number, endGap: number): EdgeShape[] {
  const pairs = new Map<string, Edge[]>();
  for (const e of edges) {
    if (!pos.has(e.from) || !pos.has(e.to)) continue;
    const k = [e.from, e.to].sort().join('\u0000');
    pairs.set(k, [...(pairs.get(k) ?? []), e]);
  }
  const out: EdgeShape[] = [];
  for (const [k, group] of pairs) {
    const [aId, bId] = k.split('\u0000');
    const a = pos.get(aId)!, b = pos.get(bId)!;
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const nx = -(b.y - a.y) / len, ny = (b.x - a.x) / len; // normal of the canonical a->b direction
    const step = Math.min(36, len * 0.3);
    group.forEach((e, i) => {
      const bend = (i - (group.length - 1) / 2) * step * 2; // control point sits at twice the apex offset
      const c = { x: (a.x + b.x) / 2 + nx * bend, y: (a.y + b.y) / 2 + ny * bend };
      const s = toward(pos.get(e.from)!, c, startGap);
      const t = toward(pos.get(e.to)!, c, endGap);
      out.push({
        edge: e,
        key: edgeKey(e),
        d: `M${r1(s.x)},${r1(s.y)} Q${r1(c.x)},${r1(c.y)} ${r1(t.x)},${r1(t.y)}`,
        mid: { x: 0.25 * s.x + 0.5 * c.x + 0.25 * t.x, y: 0.25 * s.y + 0.5 * c.y + 0.25 * t.y },
      });
    });
  }
  return out;
}
