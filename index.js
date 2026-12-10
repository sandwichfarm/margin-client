/** Offsets throughout are UTF-16 code units, with an exclusive end. */
function matchingContext(text, start, end, before, after) {
  let left = 0;
  let right = 0;
  while (left < before.length && text[start - left - 1] === before[before.length - left - 1]) left++;
  while (right < after.length && text[end + right] === after[right]) right++;
  return left + right;
}

function locate(text, note, snapshot) {
  const { quote, at, before, after } = note;
  if (!quote || snapshot.slice(at, at + quote.length) !== quote) return { state: 'gone' };
  if (text === snapshot) return { state: 'found', from: at, to: at + quote.length };

  const near = at * text.length / snapshot.length;
  let best;
  function consider(state, from, to, score) {
    const distance = Math.abs(from - near);
    if (!best || score > best.score || (score === best.score && distance < best.distance)) {
      best = { state, from, to, score, distance };
    }
  }

  for (let from = text.indexOf(quote); from !== -1; from = text.indexOf(quote, from + 1)) {
    const to = from + quote.length;
    consider('found', from, to, matchingContext(text, from, to, before, after));
  }

  // Both original neighbours together can identify a rewrite (or a cut)
  // even when an unrelated occurrence of the original quote survives.
  const full = before.length + after.length;
  if (full && (!best || best.score < full)) {
    function gap(from) {
      // Only a short replacement counts. Limit the search itself too.
      const window = text.slice(from, from + 400 + after.length);
      const length = after ? window.indexOf(after) : text.length - from;
      if (length >= 0 && length <= 400) consider(length ? 'changed' : 'gone', from, from + length, full);
    }
    if (before) {
      for (let i = text.indexOf(before); i !== -1; i = text.indexOf(before, i + 1)) gap(i + before.length);
    } else {
      gap(0);
    }
  }
  if (!best || best.state === 'gone') return { state: 'gone' };
  return { state: best.state, from: best.from, to: best.to };
}

/** Return one placement per note in the order supplied. Never edits the draft. */
export function placeNotes(text, read) {
  if (typeof text !== 'string' || typeof read?.snapshot?.text !== 'string' || !Array.isArray(read.notes)) {
    throw new TypeError('Expected draft text and a Margin read with snapshot.text and notes.');
  }
  return read.notes.map(note => {
    if (!note || !Number.isSafeInteger(note.at) || note.at < 0 ||
        [note.quote, note.before, note.after].some(value => typeof value !== 'string')) {
      throw new TypeError('Invalid Margin note anchor.');
    }
    return { note, ...locate(text, note, read.snapshot.text) };
  });
}

/** Subscribe with your relay client. Receiving an event needs no signer. */
export function readFilter(margin, customer, order) {
  if (![margin, customer].every(key => typeof key === 'string' && /^[a-f0-9]{64}$/.test(key)) ||
      typeof order !== 'string' || !order) throw new TypeError('Expected service and customer hex keys and an order id.');
  return { kinds: [30910], authors: [margin], '#p': [customer], '#d': [order] };
}

/** Open an event after the reader clicks. The host supplies its Nostr verifier and NIP-44 decryptor. */
export async function openRead(event, { margin, customer, order, verify, decrypt }) {
  readFilter(margin, customer, order);
  const tag = name => event.tags.find(entry => entry[0] === name)?.[1];
  if (event?.kind !== 30910 || event.pubkey !== margin || !Array.isArray(event.tags) ||
      tag('p') !== customer || tag('d') !== order || !(await verify(event))) {
    throw new Error('Unexpected Margin read event.');
  }
  const read = JSON.parse(await decrypt(margin, event.content));
  if (read?.v !== 1 || read.order !== order || typeof read.summary !== 'string' ||
      typeof read.snapshot?.title !== 'string' || !Number.isSafeInteger(read.snapshot.number) ||
      (read.answer !== undefined && typeof read.answer !== 'string') ||
      !Array.isArray(read.notes) || read.notes.some(note =>
        !note || [note.id, note.kind, note.note, note.why, note.principle].some(value => typeof value !== 'string') ||
        (note.suggestion !== undefined && typeof note.suggestion !== 'string'))) {
    throw new Error('Unexpected Margin read content.');
  }
  placeNotes(read.snapshot?.text, read);
  return read;
}
