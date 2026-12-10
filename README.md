# Margin client for JavaScript

A writer can keep editing while Margin reads. This library takes the returned notes and finds the passage each one describes in the draft as it stands now. It runs in a browser or Node.js, has no runtime dependencies, and includes TypeScript declarations.

## Put a note in your editor

Install the tagged release from GitHub.

```sh
npm install github:sandwichfarm/margin-client#v0.1.0
```

```js
import { placeNotes } from '@sandwichfarm/margin-client';

const read = {
  snapshot: { text: 'By noon, the harbor had gone quiet.' },
  notes: [{
    at: 29, quote: 'quiet', before: 'the harbor had gone ', after: '.',
    note: 'Which sound did you stop hearing?'
  }]
};
const draft = 'We waited. ' + read.snapshot.text;
const [mark] = placeNotes(draft, read);
if (mark.state === 'found') {
  console.log(draft.slice(mark.from, mark.to), mark.note.note);
}
```

Pass the complete snapshot even for a passage read. Call `placeNotes` again when the draft changes. Each result carries the original note. For a textarea, `setSelectionRange(mark.from, mark.to)` selects the passage. For a rich-text editor, map the offsets into the document model using the same plain-text serialization you sent to Margin. Preserve paragraph separators and emoji. The offsets count JavaScript UTF-16 code units and exclude the end position.

| State | What to show |
| --- | --- |
| `found` | Mark the exact quote at `from` through `to`. |
| `changed` | Show the current words at that range alongside the original quote. Let the writer review any suggested replacement. |
| `gone` | Keep the note in the notes list. It has no range. |

The snapshot offset identifies repeated words in the original. After an edit, the words on either side distinguish matching quotes. A tie goes to the occurrence nearest the original relative position. When both neighbours survive a rewrite, they can locate up to 400 replacement code units. A cut leaves an empty gap. Repeated passages with identical surroundings can still be ambiguous.

## Open a finished read

Margin delivers each paid read as an encrypted Nostr event of kind 30910. Subscribe on the service relay with `readFilter(margin, customer, order)` and keep the subscription open until the event arrives. Here `margin` is the service’s public key, `customer` is the writer’s public key (both hex), and `order` is the order ID. See [Margin’s service documentation](https://margin.bignot.es/agents).

When the writer clicks to open the notes, pass the event to `openRead`. This example uses a NIP-07 browser signer and the verifier from `nostr-tools`, supplied by the editor.

```js
import { openRead, placeNotes, readFilter } from '@sandwichfarm/margin-client';
import { verifyEvent } from 'nostr-tools/pure';

const filter = readFilter(margin, customer, order);
// Give filter to your relay subscription. Its callback receives event.

// In the click handler for “Show notes”
const read = await openRead(event, {
  margin, customer, order, verify: verifyEvent,
  decrypt: (sender, content) => window.nostr.nip44.decrypt(sender, content)
});
const marks = placeNotes(editor.value, read);
```

`openRead` checks the sender, recipient, order and signature before asking for decryption. Keep the opened read in the editor so typing or redrawing never asks the signer again. Render the note, quote and suggestion as text.

## Run the tests

```sh
npm test
```
