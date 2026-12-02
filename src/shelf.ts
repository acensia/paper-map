// Types and helpers for paper-shelf's generated index.json.

export type Paper = {
  id: string;
  title: string;
  short: string;
  venue: string;
  year: number;
  track: string | null;
  domains: string[];
  orgs: string[];
  collections: string[];
  tags: string[];
  pdf_available: boolean;
  links: Record<string, string>;
  notes: string[];
  path: string;
};

/** One atomic, natural-language connection: `from` relates to `to` as `says`. */
export type Edge = { from: string; to: string; says: string; by: string | null };

export type Shelf = { version: number; papers: Paper[]; edges: Edge[] };

export const SHELF_REPO = 'https://github.com/acensia/paper-shelf';

const isStr = (v: unknown): v is string => typeof v === 'string';
const isStrList = (v: unknown): v is string[] => Array.isArray(v) && v.every(isStr);

/** Validates the parts of index.json the map relies on; throws with a readable message otherwise. */
export function parseShelf(raw: unknown): Shelf {
  const data = raw as Partial<Shelf> | null;
  if (!data || data.version !== 1 || !Array.isArray(data.papers)) {
    throw new Error('index.json is not a version-1 paper-shelf index');
  }
  const papers = data.papers.map((p, i) => {
    const ok = p && isStr(p.id) && isStr(p.title) && isStr(p.short) && isStr(p.venue)
      && Number.isInteger(p.year) && isStr(p.path)
      && isStrList(p.domains) && isStrList(p.orgs) && isStrList(p.collections) && isStrList(p.tags);
    if (!ok) throw new Error(`index.json paper #${i + 1} is malformed`);
    return { ...p, links: p.links ?? {}, notes: p.notes ?? [], track: p.track ?? null } as Paper;
  });
  const ids = new Set(papers.map((p) => p.id));
  const edges = (data.edges ?? []).filter((e): e is Edge =>
    !!e && isStr(e.from) && isStr(e.to) && isStr(e.says) && ids.has(e.from) && ids.has(e.to) && e.from !== e.to);
  return { version: 1, papers, edges };
}

export const venueLabel = (p: Paper) =>
  `${p.venue} ${p.year}${p.track ? ` · ${p.track[0].toUpperCase()}${p.track.slice(1)}` : ''}`;

export const folderUrl = (p: Paper) => `${SHELF_REPO}/tree/main/${encodeURI(p.path)}`;
export const yamlUrl = (p: Paper) => `${SHELF_REPO}/blob/main/${encodeURI(p.path)}/paper.yaml`;

/** Shell-quotes a paper name for the `shelf.py edge` hint. */
export const shellQuote = (s: string) => `"${s.replace(/(["\\$`])/g, '\\$1')}"`;
