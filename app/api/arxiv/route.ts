import { env } from 'cloudflare:workers';
import { arxivId, fetchArxiv, ImportError } from '../../../lib/arxiv';
import { classifyPaper } from '../../../lib/paper-tagging';
import { areas, features } from '../../../lib/papers';

export async function POST(request: Request) {
  try {
    const origin = request.headers.get('origin');
    if (origin && origin !== new URL(request.url).origin) return Response.json({ error: 'Please import from the app itself.' }, { status: 403 });
    let input: { url?: unknown; vocabulary?: unknown };
    try { input = await request.json() as typeof input; } catch { throw new ImportError('Send a valid arXiv URL.', 400); }
    const id = arxivId(input?.url);
    const paper = await fetchArxiv(id);
    const config = env as typeof env & { OPENAI_API_KEY?: string; OPENAI_MODEL?: string };
    const apiKey = config.OPENAI_API_KEY || process.env.OPENAI_API_KEY;
    const base = { paper, classification: null, tagging: 'unavailable' };
    if (!apiKey) return Response.json({ ...base, message: 'Details filled from arXiv. AI tags need an OpenAI API key configured on the server; you can add tags manually for now.' });
    const custom = Array.isArray(input.vocabulary) ? input.vocabulary.filter((t): t is string => typeof t === 'string' && t.length > 0 && t.length <= 60).slice(0, 100) : [];
    try {
      const classification = await classifyPaper(paper, {
        apiKey, model: config.OPENAI_MODEL || process.env.OPENAI_MODEL || 'gpt-4.1-mini',
        vocabulary: [...new Set([...features, ...custom])], areas,
      });
      return Response.json({ paper, classification, tagging: 'ai', message: 'Details filled from arXiv. Review the suggested area and tags before saving.' });
    } catch {
      return Response.json({ ...base, message: 'Details filled from arXiv, but AI tagging could not finish. Retry autofill or add tags manually.' });
    }
  } catch (error) {
    return Response.json({ error: error instanceof ImportError ? error.message : 'Could not import this paper. Please try again.' }, { status: error instanceof ImportError ? error.status : 502 });
  }
}
