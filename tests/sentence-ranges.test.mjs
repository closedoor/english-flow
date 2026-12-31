import assert from "node:assert/strict";
import test from "node:test";
import { loadSentenceFixturePacks } from "../scripts/sentence-fixture-data.mjs";
import { backupApi, sentenceRanges } from "./learning-modules.mjs";

const packs = await loadSentenceFixturePacks();
const ids = new Set(Object.values(packs).flat().map((item) => item.id));
const bands = ["short", "medium", "long"];

test("sentence ranges cover exactly the published IDs, including the three separate supplements", () => {
  assert.equal(ids.size, 3300);
  assert.equal(sentenceRanges.TOTAL_SENTENCE_COUNT, ids.size);
  assert.equal(sentenceRanges.CURATED_SENTENCE_TOTAL, 300);
  for (const [index, band] of bands.entries()) {
    const pack = packs[index + 1];
    assert.equal(pack.length, sentenceRanges.sentenceBandCapacity(band));
    for (const item of pack) {
      assert.equal(item.length, band);
      for (const candidate of bands) {
        assert.equal(sentenceRanges.isSentenceIdInBand(item.id, candidate), candidate === band);
      }
    }
  }
  for (let id = 0; id <= 12076; id++) {
    assert.equal(sentenceRanges.isValidSentenceId(id), ids.has(id), `sentence ID ${id}`);
  }
  for (const id of [null, "1", 1.5, NaN, Infinity, -1]) {
    assert.equal(sentenceRanges.isValidSentenceId(id), false);
  }
});

test("v1 backups preserve full bands and reject gaps, other bands and over-capacity courses", () => {
  const key = "wordflow-sentence-active-session-v1";
  const validators = { sentence: (id) => ids.has(id) };
  function file(band, sentenceIds, continuous = true) {
    const snapshot = {
      version: 1, band, category: "all", count: 10, mode: "bilingual", updatedAt: 1,
      sentenceIds, index: sentenceIds.length - 1, ratings: {},
      ...(continuous ? { continuous: true } : {}),
    };
    return backupApi.createLearningBackup({ getItem: () => JSON.stringify(snapshot) }, [key]);
  }
  for (const [index, band] of bands.entries()) {
    const all = packs[index + 1].map((item) => item.id);
    const full = file(band, all);
    assert.equal(backupApi.isLearningBackup(full, [key]), true);
    assert.equal(backupApi.isBackupContentCompatible(full, validators), true);
    assert.equal(backupApi.isLearningBackup(file(band, [...all, all[0]]), [key]), false);
    const other = packs[(index + 1) % bands.length + 1].at(-1).id;
    for (const bad of [other, all.at(-1) + 1, String(all[0]), 3001, 3300, 10000, 11000, 12000]) {
      assert.equal(backupApi.isLearningBackup(file(band, [bad]), [key]), false);
      assert.equal(backupApi.isBackupContentCompatible(file(band, [bad], false), validators), false);
    }
  }
});
