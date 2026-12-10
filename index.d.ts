export interface Anchor {
  at: number;
  quote: string;
  before: string;
  after: string;
}
export interface Note extends Anchor {
  id: string;
  kind: string;
  note: string;
  why: string;
  principle: string;
  suggestion?: string;
}
export interface Read {
  v: 1;
  order: string;
  summary: string;
  answer?: string;
  snapshot: { text: string; title: string; number: number };
  notes: Note[];
}
export type Placement<N> = { note: N } & (
  { state: 'found' | 'changed'; from: number; to: number } | { state: 'gone' }
);
export function placeNotes<N extends Anchor>(text: string, read: { snapshot: { text: string }; notes: readonly N[] }): Placement<N>[];
export function readFilter(margin: string, customer: string, order: string): {
  kinds: number[]; authors: string[]; '#p': string[]; '#d': string[];
};
export function openRead<E extends { kind: number; pubkey: string; tags: string[][]; content: string }>(
  event: E,
  options: {
    margin: string;
    customer: string;
    order: string;
    verify: (event: E) => boolean | Promise<boolean>;
    decrypt: (sender: string, ciphertext: string) => Promise<string>;
  }
): Promise<Read>;
