import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileSentenceBrowser, loadSentenceFixturePacks } from '../scripts/sentence-fixture-data.mjs';

const source = await readFile(new URL('../app/page.tsx', import.meta.url), 'utf8');
const run = await compileSentenceBrowser(source);
const packs = await loadSentenceFixturePacks();
const all = [1, 2, 3].flatMap(n => packs[n]);
const base = { sentenceBand: 'short', sentenceCategory: 'all', sentenceSearch: '', sentenceSavedOnly: false, sentenceReviewOnly: false, sentencePacks: packs, sentenceSaved: [], sentenceDifficult: [] };

test('saved and reinforcement histories retain the full library in original source order', () => {
  const ids = all.map(x => x.id);
  for (const flags of [{ sentenceSavedOnly: true }, { sentenceReviewOnly: true }, { sentenceSavedOnly: true, sentenceReviewOnly: true }]) {
    const state = { ...base, ...flags, sentenceSaved: [...ids].reverse(), sentenceDifficult: ids };
    const before = structuredClone(state);
    assert.deepEqual(run(state).ids, ids);
    assert.deepEqual(state, before, 'Filtering must not mutate persisted history, pack order or practice settings');
  }
});

test('setup counts stay scoped to the selected band and scene during global browsing', () => {
  const airport = packs[2].filter(item => item.category === 'airport');
  const selected = airport.at(-1).id;
  const other = packs[3].at(-1).id;
  const result = run({
    ...base, sentenceBand: 'medium', sentenceCategory: 'airport', sentenceReviewOnly: true,
    sentenceDifficult: [other, selected, selected],
  });
  assert.deepEqual(result, { ids: [selected, other], availableCount: airport.length, difficultInSelection: 1 });
});

test('large sparse histories use their intersection without duplicate rows or IDs from an unloaded pack', () => {
  const saved = all.filter(x => x.id % 2 === 0).map(x => x.id);
  const difficult = all.filter(x => x.id % 3 === 0).map(x => x.id);
  const state = { ...base, sentenceSavedOnly: true, sentenceReviewOnly: true, sentenceSaved: [...saved, ...saved], sentenceDifficult: difficult, sentencePacks: { 1: packs[1], 3: packs[3] } };
  assert.deepEqual(run(state).ids, [...packs[1], ...packs[3]].filter(x => x.id % 6 === 0).map(x => x.id));
  assert.deepEqual(run({ ...state, sentenceSaved: [] }).ids, []);
});

test('English and Chinese searches stay global while ordinary browsing respects band and scene', () => {
  const ids = all.map(x => x.id);
  const normalize = value => value.normalize('NFKC').toLowerCase().trim().replace(/[.,!?;:'’]/g, '').replace(/\s+/g, ' ');
  for (const sentenceSearch of ['YOU', '  you  ', '我', 'ＡＮＤ']) {
    const term = normalize(sentenceSearch);
    const expected = all.filter(x => normalize(`${x.text} ${x.translation}`).includes(term)).map(x => x.id);
    for (const flags of [{}, { sentenceSavedOnly: true }, { sentenceReviewOnly: true }]) {
      assert.deepEqual(run({ ...base, ...flags, sentenceBand: 'long', sentenceCategory: 'restaurant', sentenceSearch, sentenceSaved: ids, sentenceDifficult: ids }).ids, expected);
    }
  }
  assert.deepEqual(run({ ...base, sentenceBand: 'medium', sentenceCategory: 'travel', sentenceSearch: '   ' }).ids, packs[2].filter(x => x.category === 'travel').map(x => x.id));
});
