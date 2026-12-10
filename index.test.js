import test from 'node:test';
import assert from 'node:assert/strict';
import { placeNotes, readFilter, openRead } from './index.js';

const text = '🌊 Quiet water. By noon, quiet water shone.';
const quote = 'quiet water';
const at = text.indexOf(quote);
const note = { id: 'n1', kind: 'clarity', note: 'What caught the light?', principle: 'Name the detail', why: 'Give the reader an image.', quote, at, before: 'By noon, ', after: ' shone.' };
const read = { v: 1, order: 'order-1', summary: 'Start with the harbor.', snapshot: { text, title: 'Harbor', number: 1 }, notes: [note] };
function placement(current) {
  const [{ note: original, ...range }] = placeNotes(current, read);
  assert.equal(original, note);
  return range;
}

test('UTF-16 offsets select the original passage, including after an insertion', () => {
  for (const prefix of ['', 'A new lead. ']) {
    const from = prefix.length + at;
    assert.deepEqual(placement(prefix + text), { state: 'found', from, to: from + quote.length });
  }
});
test('repeated quotes follow their context after paragraphs move', () => {
  const current = 'By noon, quiet water shone. Later, quiet water again.';
  assert.equal(placement(current).from, current.indexOf(quote));
});
test('a rewrite and deletion stay with their neighbours despite a surviving copy', () => {
  const current = 'quiet water elsewhere. By noon, the lake shone.';
  assert.deepEqual(placement(current), { state: 'changed', from: current.indexOf('the lake'), to: current.indexOf(' shone') });
  assert.deepEqual(placement(current.replace('the lake', '')), { state: 'gone' });
  assert.deepEqual(placement('Completely different.'), { state: 'gone' });
  assert.deepEqual(placement(text.replace(quote, 'X'.repeat(401))), { state: 'gone' });
});
test('rewrites at document boundaries, multiline and overlapping quotes', () => {
  const sample = 'aaa\nroad';
  const ranges = placeNotes('aaX\nroad', { snapshot: { text: sample }, notes: [
    { quote: 'aa', at: 1, before: 'a', after: '\nroad' },
    { quote: 'aaa\n', at: 0, before: '', after: 'road' },
  ] });
  assert.deepEqual(ranges.map(({ state, from, to }) => [state, from, to]), [['changed', 1, 3], ['changed', 0, 4]]);
  const [last] = placeNotes('aaa\npath', { snapshot: { text: sample }, notes: [{ quote: 'road', at: 4, before: 'aaa\n', after: '' }] });
  assert.equal(last.state, 'changed');
});
test('empty reads, invalid anchors and stale offsets', () => {
  assert.deepEqual(placeNotes('', { snapshot: { text }, notes: [] }), []);
  assert.throws(() => placeNotes(text, { snapshot: { text }, notes: [{}] }), TypeError);
  const [stale] = placeNotes(text, { snapshot: { text }, notes: [{ ...note, at: 0 }] });
  assert.equal(stale.state, 'gone');
});

const margin = 'a'.repeat(64);
const customer = 'b'.repeat(64);
const order = read.order;
const event = { kind: 30910, pubkey: margin, tags: [['d', order], ['p', customer]], content: 'ciphertext' };
test('opens only a verified read for this order, service and customer', async () => {
  assert.deepEqual(readFilter(margin, customer, order), { kinds: [30910], authors: [margin], '#p': [customer], '#d': [order] });
  let calls = 0;
  const options = { margin, customer, order, verify: async () => true, decrypt: async (from, body) => {
    calls++;
    assert.equal(from, margin);
    assert.equal(body, event.content);
    return JSON.stringify(read);
  } };
  for (const change of [{ kind: 1 }, { pubkey: customer }, { tags: [['p', margin], ['d', order]] }, { tags: [['p', customer], ['d', 'another']] }]) {
    await assert.rejects(openRead({ ...event, ...change }, options));
  }
  await assert.rejects(openRead(event, { ...options, verify: () => false }));
  assert.equal(calls, 0);
  assert.deepEqual(await openRead(event, options), read);
  for (const change of [{ order: 'another' }, { notes: [{}] }, { v: 2 }]) {
    await assert.rejects(openRead(event, { ...options, decrypt: async () => JSON.stringify({ ...read, ...change }) }));
  }
});
