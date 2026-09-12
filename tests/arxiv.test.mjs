import assert from 'node:assert/strict';
import test from 'node:test';
import { arxivId, parseArxiv } from '../lib/arxiv.ts';
import { classifyPaper, validateClassification } from '../lib/paper-tagging.ts';
import { mergeAutofill } from '../lib/autofill.ts';

const xml = `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><title>Search feed title</title><entry><id>http://arxiv.org/abs/2406.09246v3</id><title>Spatial &amp; memory\n policies</title><author><name>Alice A</name></author><author><name>Bob B</name></author><published>2024-06-13T15:00:00Z</published><updated>2025-01-01T00:00:00Z</updated><summary>We use persistent memory for spatial planning.</summary></entry></feed>`;
const paper = parseArxiv(xml, '2406.09246');
const areas = ['VLA', 'World model', 'Embodied AI'];

test('accepts abstract, PDF, HTML, versioned, and legacy IDs; rejects unrelated destinations', () => {
  for (const url of ['https://arxiv.org/abs/2406.09246', 'https://arxiv.org/pdf/2406.09246.pdf?download=1', 'https://arxiv.org/html/2406.09246']) assert.equal(arxivId(url), '2406.09246');
  assert.equal(arxivId('https://arxiv.org/pdf/2406.09246v3.pdf'), '2406.09246v3');
  assert.equal(arxivId('http://arxiv.org/abs/hep-th/9901001'), 'hep-th/9901001');
  for (const url of ['https://arxiv.org.evil.test/abs/2406.09246', 'http://localhost/abs/2406.09246', 'file:///abs/2406.09246', 'https://arxiv.org:8080/abs/2406.09246', 'https://secret@arxiv.org/abs/2406.09246', 'https://arxiv.org/search/', '2406.09246', null]) assert.throws(() => arxivId(url));
});
test('uses entry metadata, decodes entities, preserves all authors, and uses submission year', () => {
  assert.equal(paper.title, 'Spatial & memory policies');
  assert.equal(paper.authors, 'Alice A, Bob B');
  assert.equal(paper.year, 2024);
  assert.equal(paper.url, 'https://arxiv.org/abs/2406.09246');
  assert.equal(parseArxiv(xml.replace('<author><name>Bob B</name></author>', ''), '2406.09246').authors, 'Alice A');
});
test('rejects empty, invalid, unsafe, incomplete, or mismatched feeds', () => {
  for (const body of ['<feed/>', '<broken', '<!DOCTYPE foo><feed/>', xml.replace('<published>2024-06-13T15:00:00Z</published>', ''), xml.replace('2406.09246v3', '2406.99999')]) assert.throws(() => parseArxiv(body, '2406.09246'));
  assert.throws(() => parseArxiv(xml, '2406.09246v2'));
});
test('AI tags require evidence actually present in the paper', () => {
  assert.deepEqual(validateClassification({ area: 'VLA', tags: [{ tag: 'Memory', evidence: 'persistent memory' }, { tag: 'reasoning', evidence: 'chain-of-thought reasoning' }, { tag: 'memory', evidence: 'persistent memory' }] }, paper, areas), { area: 'VLA', tags: [{ tag: 'memory', evidence: 'persistent memory' }] });
  assert.throws(() => validateClassification({ area: 'Unrelated', tags: [] }, paper, areas));
});
test('AI request sends only source metadata and vocabulary and handles structured output', async () => {
  const result = await classifyPaper(paper, { apiKey: 'test-key', model: 'test-model', vocabulary: ['memory'], areas }, async (url, init) => {
    assert.equal(url, 'https://api.openai.com/v1/responses');
    const body = JSON.parse(init.body);
    assert.equal(body.store, false);
    assert.equal(body.text.format.type, 'json_schema');
    assert.deepEqual(JSON.parse(body.input), { title: paper.title, abstract: paper.abstract, vocabulary: ['memory'] });
    return Response.json({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify({ area: 'VLA', tags: [{ tag: 'memory', evidence: 'persistent memory' }] }) }] }] });
  });
  assert.equal(result.tags[0].tag, 'memory');
  await assert.rejects(classifyPaper(paper, { apiKey: 'test', model: 'test', vocabulary: [], areas }, async () => Response.json({ status: 'incomplete' })));
  await assert.rejects(classifyPaper(paper, { apiKey: 'test', model: 'test', vocabulary: [], areas }, async () => new Response('', { status: 401 })));
});
test('autofill preserves in-flight manual edits, notes, status, and tags', () => {
  const snapshot = { id: 'a', title: '', authors: '', year: 2026, area: 'VLA', tags: ['custom'], notes: 'My notes', status: 'Reading', url: paper.url };
  const current = { ...snapshot, title: 'My edited title', tags: ['custom', 'reasoning'] };
  const merged = mergeAutofill(current, snapshot, paper, { area: 'World model', tags: [{ tag: 'memory', evidence: 'persistent memory' }] });
  assert.equal(merged.title, current.title);
  assert.equal(merged.authors, paper.authors);
  assert.equal(merged.year, 2024);
  assert.deepEqual(merged.tags, ['custom', 'reasoning', 'memory']);
  assert.equal(merged.notes, 'My notes');
  assert.equal(merged.status, 'Reading');
  const different = { ...current, url: 'https://arxiv.org/abs/1706.03762' };
  assert.equal(mergeAutofill(different, snapshot, paper, null), different);
  assert.equal(mergeAutofill(current, snapshot, paper, null).area, current.area);
});
