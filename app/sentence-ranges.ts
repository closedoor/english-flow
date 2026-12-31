// Persisted IDs are stable across releases. Each band has a separate range
// for supplementary sentences, so a count cannot serve as an ID bound.
export const SENTENCE_RANGES = {
  short:  { first: 1,    last: 1000, curatedFirst: 10001, curatedLast: 10115 },
  medium: { first: 1001, last: 2000, curatedFirst: 11001, curatedLast: 11110 },
  long:   { first: 2001, last: 3000, curatedFirst: 12001, curatedLast: 12075 },
} as const;

export type SentenceBand = keyof typeof SENTENCE_RANGES;
type SentenceRange = (typeof SENTENCE_RANGES)[SentenceBand];
const ranges = Object.values(SENTENCE_RANGES);

export function isSentenceBand(value: unknown): value is SentenceBand {
  return typeof value === "string" && Object.hasOwn(SENTENCE_RANGES, value);
}

function curatedCount(range: SentenceRange) {
  return range.curatedLast - range.curatedFirst + 1;
}

function capacity(range: SentenceRange) {
  return range.last - range.first + 1 + curatedCount(range);
}

export const CURATED_SENTENCE_TOTAL = ranges.reduce((total, range) => total + curatedCount(range), 0);
export const TOTAL_SENTENCE_COUNT = ranges.reduce((total, range) => total + capacity(range), 0);

export function sentenceBandCapacity(band: SentenceBand) {
  return capacity(SENTENCE_RANGES[band]);
}

function inRange(id: number, range: SentenceRange) {
  return (id >= range.first && id <= range.last) || (id >= range.curatedFirst && id <= range.curatedLast);
}

export function isValidSentenceId(id: number) {
  return Number.isInteger(id) && ranges.some((range) => inRange(id, range));
}

export function isSentenceIdInBand(id: number, band: SentenceBand) {
  return Number.isInteger(id) && inRange(id, SENTENCE_RANGES[band]);
}
