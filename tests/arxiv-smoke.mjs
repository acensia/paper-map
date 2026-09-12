import assert from 'node:assert/strict';

const base = process.argv[2] || 'http://localhost:3000';
async function lookup(url) {
  const response = await fetch(`${base}/api/arxiv`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: base }, body: JSON.stringify({ url, vocabulary: ['memory', 'geometric'] }) });
  return { status: response.status, data: await response.json() };
}
const before = await (await fetch(`${base}/api/papers`)).json();
assert.equal((await lookup('https://example.com/paper')).status, 400);
const result = await lookup('https://arxiv.org/pdf/2406.09246.pdf');
assert.equal(result.status, 200, JSON.stringify(result.data));
assert.equal(result.data.paper.title, 'OpenVLA: An Open-Source Vision-Language-Action Model');
assert.equal(result.data.paper.year, 2024);
assert.match(result.data.paper.authors, /Moo Jin Kim/);
assert.match(result.data.paper.authors, /Chelsea Finn/);
assert.ok(result.data.paper.abstract.length > 200);
assert.ok(['ai', 'unavailable'].includes(result.data.tagging));
assert.equal((await lookup('https://arxiv.org/abs/2406.09246')).status, 200);
const after = await (await fetch(`${base}/api/papers`)).json();
assert.deepEqual(after, before, 'Autofill must not save or change the library');
console.log(`PASS: real arXiv metadata, invalid URL rejection, cached re-import, no library writes. AI status: ${result.data.tagging}.`);
