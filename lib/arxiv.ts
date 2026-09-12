import { XMLParser, XMLValidator } from 'fast-xml-parser';

export type ArxivMetadata = {
  title: string;
  authors: string;
  year: number;
  url: string;
  abstract: string;
};
export class ImportError extends Error {
  status: number;
  constructor(message: string, status = 502) { super(message); this.status = status; }
}

export function arxivId(input: unknown): string {
  if (typeof input !== 'string' || input.length > 500) throw new ImportError('Enter an arXiv abstract or PDF URL.', 400);
  let url: URL;
  try { url = new URL(input.trim()); } catch { throw new ImportError('Enter a complete arXiv URL, such as https://arxiv.org/abs/2406.09246.', 400); }
  if (!['https:', 'http:'].includes(url.protocol) || !['arxiv.org', 'www.arxiv.org', 'export.arxiv.org'].includes(url.hostname) || url.port || url.username || url.password) {
    throw new ImportError('Use a URL on arxiv.org.', 400);
  }
  const match = url.pathname.match(/^\/(?:abs|pdf|html)\/((?:\d{4}\.\d{4,5}|[a-z-]+(?:\.[A-Z]{2})?\/\d{7})(?:v[1-9]\d*)?)(?:\.pdf)?\/?$/);
  if (!match) throw new ImportError('This URL does not contain a valid arXiv paper ID.', 400);
  return match[1];
}

export function parseArxiv(xml: string, requestedId: string): ArxivMetadata {
  if (xml.length > 500_000 || /<!DOCTYPE|<!ENTITY/i.test(xml) || XMLValidator.validate(xml) !== true) throw new ImportError('arXiv returned an unreadable response. Try again.');
  const feed = new XMLParser({ ignoreAttributes: true, parseTagValue: false, trimValues: true }).parse(xml).feed;
  const entry = Array.isArray(feed?.entry) ? feed.entry[0] : feed?.entry;
  if (!entry || entry.title === 'Error') throw new ImportError('No paper was found for this arXiv URL.', 404);
  const clean = (value: unknown) => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
  const returnedId = typeof entry.id === 'string' ? arxivId(entry.id) : '';
  if (returnedId.replace(/v\d+$/, '') !== requestedId.replace(/v\d+$/, '') || (/v\d+$/.test(requestedId) && returnedId !== requestedId)) throw new ImportError('arXiv returned a different paper or version. Try again.');
  const title = clean(entry.title);
  const authorEntries: { name?: unknown }[] = Array.isArray(entry.author) ? entry.author : [entry.author];
  const authors = authorEntries.map(a => clean(a?.name)).filter(Boolean).join(', ');
  const year = Number(clean(entry.published).slice(0, 4));
  const abstract = clean(entry.summary);
  if (!title || title.length > 500 || !authors || !abstract || !Number.isInteger(year) || year < 1900 || year > 2100) throw new ImportError('arXiv metadata is incomplete. Please try again or enter the details manually.');
  return { title, authors, year, abstract, url: `https://arxiv.org/abs/${requestedId}` };
}

const cache = new Map<string, { paper: ArxivMetadata; expires: number }>();
let lastRequest = 0;
export async function fetchArxiv(id: string, fetcher: typeof fetch = fetch): Promise<ArxivMetadata> {
  const cached = cache.get(id);
  if (cached && cached.expires > Date.now()) return cached.paper;
  // Respect arXiv's request spacing; repeated clicks use cached metadata.
  if (Date.now() - lastRequest < 3000) throw new ImportError('Please wait a few seconds before importing another paper.', 429);
  lastRequest = Date.now();
  let response: Response;
  try {
    response = await fetcher(`https://export.arxiv.org/api/query?id_list=${encodeURIComponent(id)}`, {
      headers: { Accept: 'application/atom+xml' }, signal: AbortSignal.timeout(20000), redirect: 'manual',
    });
  } catch (error) {
    console.error('arXiv metadata request failed:', error instanceof Error ? error.message : 'Network error');
    throw new ImportError('Could not reach arXiv. Please try again in a moment.');
  }
  if (!response.ok) throw new ImportError(response.status === 429 ? 'arXiv is busy. Please try again shortly.' : 'arXiv could not retrieve this paper. Try again later.');
  const paper = parseArxiv(await response.text(), id);
  if (cache.size >= 100) cache.delete(cache.keys().next().value!);
  cache.set(id, { paper, expires: Date.now() + 30 * 60 * 1000 });
  return paper;
}
