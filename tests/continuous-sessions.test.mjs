import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import { backupApi as backups, sentenceRanges } from "./learning-modules.mjs";

const compile = (source) => ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const load = async (path) => import(`data:text/javascript;base64,${Buffer.from(compile(await readFile(new URL(path, import.meta.url), "utf8"))).toString("base64")}`);
const [sessions, page] = await Promise.all([
  load("../app/session-utils.ts"), readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
]);
const storage = Object.fromEntries([...page.slice(page.indexOf("const STORAGE ="), page.indexOf("type StorageKey")).matchAll(/(\w+): "(wordflow-[^"]+)"/g)].map((match) => [match[1], match[2]]));
const keys = Object.values(storage);
const optionalKeys = [storage.readingCompleted, storage.readingLast, storage.practiceRotation, storage.readingAnswers];
const empty = () => Object.fromEntries(keys.map((key) => [key, null]));
const backup = (patch = {}) => ({ app: "english-flow", formatVersion: 1, exportedAt: "2026-10-01T10:00:00Z", data: { ...empty(), ...patch } });
const valid = (value) => backups.isLearningBackup(value, keys, optionalKeys);
const wordSnapshot = (patch = {}) => ({
  version: 1, kind: "group", continuous: true, updatedAt: 1, path: "frequency", mode: "free", stage: "cards",
  wordIds: Array.from({ length: 2809 }, (_, index) => index + 1), index: 2021,
  ratings: { 1: "known", 2: "difficult" }, quizIndex: 0, quizAnswer: "", quizFeedback: null, quizResults: [], ...patch,
});
const sentenceSnapshot = (patch = {}) => ({
  version: 1, continuous: true, updatedAt: 1, band: "short", category: "all", count: 10, mode: "bilingual",
  sentenceIds: Array.from({ length: 1000 }, (_, index) => index + 1), index: 999, ratings: { 1: "known", 2: "difficult" }, ...patch,
});

const ast = ts.createSourceFile("page.tsx", page, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const declarations = new Map(ast.statements.filter(ts.isFunctionDeclaration).map((node) => [node.name?.text, node.getText(ast)]));
const helpers = ["cleanSentenceIds", "isSentenceCategory", "isSentenceLearningMode", "cleanSentenceSession", "cleanPatternIds", "isPatternCategory", "cleanPatternSession", "isLearnPath", "cleanActiveSession"];
const cleaners = vm.runInNewContext(compile(`${helpers.map((name) => {
  assert.ok(declarations.has(name), `missing real session helper ${name}`);
  return declarations.get(name);
}).join("\n")}\n({ cleanSentenceSession, cleanPatternSession, cleanActiveSession });`), {
  ...sessions, ...sentenceRanges, patternCategories: [{ id: "all" }], PATTERN_IDS: new Set(["p01", "p02", "p03"]), STUDY_WORD_IDS: new Set([...Array.from({ length: 2809 }, (_, index) => index + 1), 10003, 10049]),
  DAY: 86_400_000, ACTIVE_SESSION_TTL: 30 * 86_400_000, Date,
  scenes: ["airport", "hotel", "cafe", "restaurant", "daily", "travel", "help", "shopping"].map((id) => ({ id })),
  sentenceCategories: ["all", "airport", "hotel", "cafe", "restaurant", "daily", "travel", "help", "shopping"].map((id) => ({ id })),
});
const plain = (value) => JSON.parse(JSON.stringify(value));

test("continuous learning includes the complete range and prioritizes genuinely unseen items", () => {
  const items = Array.from({ length: 45 }, (_, index) => ({ id: index + 1 }));
  const selected = sessions.selectContinuousSession(items, new Set([1, 2, 3, 4]), new Set([2]), new Set([1]));
  assert.equal(selected.length, 45);
  assert.deepEqual(selected.map((item) => item.id), [...Array.from({ length: 41 }, (_, index) => index + 5), 2, 3, 4, 1]);
  assert.deepEqual(items.map((item) => item.id), Array.from({ length: 45 }, (_, index) => index + 1));
});

test("continuous selection retains source order and deduplicates without changing content", () => {
  const first = { id: "a", text: "Original sentence" };
  const duplicate = { id: "a", text: "Duplicate sentence" };
  const items = [first, { id: "b" }, { id: "c" }, duplicate, { id: "d" }, { id: "e" }];
  const selected = sessions.selectContinuousSession(items, new Set(["a", "b", "c"]), new Set(["a", "c"]), new Set(["a", "b"]));
  assert.deepEqual(selected.map((item) => item.id), ["d", "e", "a", "c", "b"]);
  assert.equal(selected[2], first, "a difficult rating takes priority over a contradictory mastered record");
  assert.equal(items[3], duplicate);
  assert.deepEqual(sessions.selectContinuousSession([], new Set(), new Set(), new Set()), []);
});

test("complete continuous word and sentence snapshots remain within format one backup limits", () => {
  const data = backup({ [storage.activeSession]: wordSnapshot(), [storage.sentenceActiveSession]: sentenceSnapshot() });
  assert.equal(valid(data), true);
  assert.equal(data.formatVersion, 1);
  assert.equal(keys.length, 19);
  assert.ok(JSON.stringify(data).length < backups.BACKUP_MAX_BYTES);
});

test("sentence lookup identity survives format-one export, restore and session cleaning", () => {
  const lookup = sentenceSnapshot({ kind: "lookup", updatedAt: Date.now(), sentenceIds: [17], index: 0, ratings: {}, mode: "speak" });
  delete lookup.continuous;
  const original = backup({ [storage.sentenceActiveSession]: lookup, [storage.sentenceSaved]: [17] });
  const source = { getItem: (key) => original.data[key] === null ? null : JSON.stringify(original.data[key]) };
  const exported = JSON.parse(JSON.stringify(backups.createLearningBackup(source, keys)));
  assert.equal(valid(exported), true);
  const restored = new Map();
  const target = { getItem: (key) => restored.get(key) ?? null, setItem: (key, value) => restored.set(key, value), removeItem: (key) => restored.delete(key) };
  assert.equal(backups.restoreLearningBackupData(target, keys, exported), true);
  const storedLookup = JSON.parse(restored.get(storage.sentenceActiveSession));
  assert.deepEqual(plain(cleaners.cleanSentenceSession(storedLookup)), lookup);
  assert.deepEqual(JSON.parse(restored.get(storage.sentenceSaved)), [17]);
  assert.equal(exported.formatVersion, 1);
  assert.equal(keys.length, 19);
});

test("lookup markers cannot describe a continuous or multi-sentence range", () => {
  const lookup = sentenceSnapshot({ kind: "lookup", updatedAt: Date.now(), sentenceIds: [17], index: 0, ratings: {} });
  delete lookup.continuous;
  for (const patch of [{ kind: "unsupported" }, { continuous: true }, { reviewOnly: true }, { sentenceIds: [17, 18] }]) {
    assert.equal(valid(backup({ [storage.sentenceActiveSession]: { ...lookup, ...patch } })), false);
  }
  for (const patch of [{ continuous: true }, { reviewOnly: true }, { sentenceIds: [17, 18] }]) {
    assert.equal(cleaners.cleanSentenceSession({ ...lookup, ...patch }), null);
  }
  const legacy = { ...lookup };
  delete legacy.kind;
  assert.deepEqual(plain(cleaners.cleanSentenceSession(legacy)), legacy, "unmarked legacy one-item practice keeps its original identity");
});

test("export and restore preserve continuous positions, IDs and ratings alongside legacy records", () => {
  const oldPattern = { version: 1, updatedAt: 1, category: "all", patternIds: ["p01", "p02"], index: 1, drillIndex: 2, ratings: { p01: "known" } };
  const initial = backup({
    [storage.activeSession]: wordSnapshot(), [storage.sentenceActiveSession]: sentenceSnapshot({ reviewOnly: true }), [storage.patternActiveSession]: oldPattern,
    [storage.session]: { mode: "test", count: 20, path: "airport" }, [storage.sentenceSaved]: [2001, 1], [storage.mastered]: [8, 9],
  });
  const source = { getItem: (key) => initial.data[key] === null ? null : JSON.stringify(initial.data[key]) };
  const exported = JSON.parse(JSON.stringify(backups.createLearningBackup(source, keys)));
  assert.equal(valid(exported), true);
  const restored = new Map([[storage.mastered, "[999]"]]);
  const target = { getItem: (key) => restored.get(key) ?? null, setItem: (key, value) => restored.set(key, value), removeItem: (key) => restored.delete(key) };
  assert.equal(backups.restoreLearningBackupData(target, keys, exported), true);
  for (const key of [storage.activeSession, storage.sentenceActiveSession, storage.patternActiveSession, storage.session, storage.sentenceSaved, storage.mastered]) {
    assert.deepEqual(JSON.parse(restored.get(key)), initial.data[key]);
  }
});

test("continuous backups reject unsupported flags, quiz or lookup sessions and out-of-range IDs", () => {
  for (const patch of [
    { continuous: false }, { continuous: "true" }, { mode: "test" }, { stage: "quiz", mode: "test" },
    { kind: "lookup", wordIds: [1] }, { wordIds: [0] }, { wordIds: [2810] }, { wordIds: [10003] },
    { path: "daily", wordIds: [10081] }, { wordIds: Array(2890).fill(1) },
  ]) assert.equal(valid(backup({ [storage.activeSession]: wordSnapshot(patch) })), false, JSON.stringify(patch).slice(0, 200));
  for (const patch of [
    { continuous: false }, { continuous: 1 }, { reviewOnly: false }, { reviewOnly: "true" }, { sentenceIds: [0] }, { sentenceIds: [1001] },
    { band: "short", sentenceIds: [10116] }, { band: "short", sentenceIds: [11001] },
    { band: "medium", sentenceIds: [1] }, { band: "long", sentenceIds: [3001] }, { sentenceIds: Array(1116).fill(1) },
  ]) assert.equal(valid(backup({ [storage.sentenceActiveSession]: sentenceSnapshot(patch) })), false, JSON.stringify(patch).slice(0, 200));
  assert.equal(valid(backup({ [storage.activeSession]: wordSnapshot({ path: "cafe", wordIds: [1, 10003, 10051, 10080] }) })), true);
  assert.equal(valid(backup({ [storage.sentenceActiveSession]: sentenceSnapshot({ band: "short", category: "airport", sentenceIds: [798, 10001, 10115], index: 1, ratings: { 798: "known" } }) })), true);
  assert.equal(valid(backup({ [storage.sentenceActiveSession]: sentenceSnapshot({ band: "long", sentenceIds: [2001, 3000, 12001, 12075], index: 0, mode: "speak", ratings: {} }) })), true);
});

test("legacy sentence categories in v1 backups validate and migrate seamlessly without losing progress", () => {
  for (const [legacyCategory, expectedCategory] of [["food", "restaurant"], ["social", "daily"], ["work", "daily"]]) {
    const legacy = sentenceSnapshot({ category: legacyCategory, sentenceIds: [1, 2, 3], index: 1, ratings: { 1: "known" } });
    assert.equal(valid(backup({ [storage.sentenceActiveSession]: legacy })), true);
    assert.equal(valid(backup({ [storage.sentencePreferences]: { band: "short", category: legacyCategory, count: 10, mode: "speak" } })), true);
    const cleaned = plain(cleaners.cleanSentenceSession(legacy));
    assert.equal(cleaned.category, expectedCategory);
    assert.deepEqual(cleaned.sentenceIds, [1, 2, 3]);
    assert.equal(cleaned.index, 1);
    assert.deepEqual(cleaned.ratings, { 1: "known" });
  }
});

test("legacy grouped cards, quizzes, lookup cards and sentence backups remain valid", () => {
  const group = wordSnapshot({ wordIds: [1, 2], index: 1 });
  delete group.continuous;
  const sentence = sentenceSnapshot({ sentenceIds: [1, 2], index: 1, count: 20 });
  delete sentence.continuous;
  for (const word of [group, { ...group, mode: "test", stage: "quiz", ratings: { 1: "known", 2: "known" } }, { ...group, kind: "lookup", wordIds: [1], index: 0, ratings: {} }]) {
    assert.equal(valid(backup({ [storage.activeSession]: word, [storage.sentenceActiveSession]: sentence })), true);
  }
});

test("real hydration retains full continuous ranges, distant positions and reinforcement markers", () => {
  const words = wordSnapshot();
  const sentences = sentenceSnapshot({ reviewOnly: true, mode: "speak" });
  assert.deepEqual(plain(cleaners.cleanActiveSession(words)), words);
  assert.deepEqual(plain(cleaners.cleanSentenceSession(sentences)), sentences);
  const restored = JSON.parse(JSON.stringify(backup({ [storage.activeSession]: words, [storage.sentenceActiveSession]: sentences })));
  assert.deepEqual(plain(cleaners.cleanActiveSession(restored.data[storage.activeSession])), words);
  assert.deepEqual(plain(cleaners.cleanSentenceSession(restored.data[storage.sentenceActiveSession])), sentences);
});

test("continuous progress survives a long break while legacy expiry and timestamp protection remain", () => {
  const longAgo = Date.now() - 90 * 86_400_000;
  assert.ok(cleaners.cleanActiveSession(wordSnapshot({ updatedAt: longAgo })));
  assert.ok(cleaners.cleanSentenceSession(sentenceSnapshot({ updatedAt: longAgo })));
  const words = wordSnapshot({ updatedAt: longAgo, wordIds: [1, 2, 3], index: 1 });
  const sentences = sentenceSnapshot({ updatedAt: longAgo, sentenceIds: [1, 2, 3], index: 1 });
  delete words.continuous;
  delete sentences.continuous;
  assert.equal(cleaners.cleanActiveSession(words), null);
  assert.equal(cleaners.cleanSentenceSession(sentences), null);
  for (const updatedAt of [-1, NaN, Date.now() + 2 * 86_400_000]) {
    assert.equal(cleaners.cleanActiveSession(wordSnapshot({ updatedAt })), null);
    assert.equal(cleaners.cleanSentenceSession(sentenceSnapshot({ updatedAt })), null);
  }
});

test("legacy hydration still enforces its old group bounds and continuous cards never restore as quizzes", () => {
  const words = wordSnapshot({ updatedAt: Date.now(), wordIds: Array.from({ length: 30 }, (_, index) => index + 1), index: 25 });
  const sentences = sentenceSnapshot({ updatedAt: Date.now(), sentenceIds: Array.from({ length: 30 }, (_, index) => index + 1), index: 25 });
  delete words.continuous;
  delete sentences.continuous;
  const oldWords = cleaners.cleanActiveSession(words);
  const oldSentences = cleaners.cleanSentenceSession(sentences);
  assert.equal(oldWords.wordIds.length, 20);
  assert.equal(oldWords.index, 19);
  assert.equal(oldSentences.sentenceIds.length, 10);
  assert.equal(oldSentences.index, 9);
  assert.deepEqual(plain(oldWords.ratings), words.ratings);
  assert.deepEqual(plain(oldSentences.ratings), sentences.ratings);
  assert.equal(cleaners.cleanActiveSession(wordSnapshot({ mode: "test", stage: "quiz" })), null);
  assert.equal(cleaners.cleanActiveSession(wordSnapshot({ mode: "test" })), null);
  assert.equal(cleaners.cleanActiveSession(wordSnapshot({ kind: "lookup", wordIds: [3] })), null);
});

for (const [field, key, clean, ids, unknown, prefs] of [
  ["wordIds", storage.activeSession, cleaners.cleanActiveSession, [1, 2, 3], 99999, { path: "frequency", mode: "free", stage: "cards" }],
  ["sentenceIds", storage.sentenceActiveSession, cleaners.cleanSentenceSession, [1, 2, 3], 1001, { band: "short", mode: "speak", count: 10, category: "all" }],
  ["patternIds", storage.patternActiveSession, cleaners.cleanPatternSession, ["p01", "p02", "p03"], "unavailable", { category: "all", drillIndex: 2 }],
]) {
  test(`restoring a compatible old ${field} list resumes the same card after deduplication`, () => {
    const [a, b, c] = ids;
    const validators = { word: (id) => ids.includes(id), sentence: (id) => ids.includes(id), pattern: (id) => ids.includes(id), reading: () => false };
    const disk = new Map();
    const target = { getItem: (key) => disk.get(key) ?? null, setItem: (key, value) => disk.set(key, value), removeItem: (key) => disk.delete(key) };
    const record = (original, index) => ({ version: 1, updatedAt: Date.now(), ...prefs, [field]: original, index, ratings: { [a]: "known" } });
    for (const original of [[a, a, b, c], [a, b, b, c], [a, b, c, a], ids]) {
      for (const index of original.keys()) {
        const item = record(original, index);
        const file = backup({ [key]: item });
        assert.ok(valid(file) && backups.isBackupContentCompatible(file, validators));
        assert.equal(backups.restoreLearningBackupData(target, keys, file), true);
        const restored = clean(JSON.parse(target.getItem(key)));
        assert.deepEqual(plain(restored[field]), ids);
        assert.equal(restored[field][restored.index], original[index], "preserve identity even when the active slot repeats an earlier ID");
        assert.deepEqual(plain(restored.ratings), item.ratings);
        assert.deepEqual(plain(clean(restored)), plain(restored), "a second reload cannot shift the card again");
      }
    }
    const partial = [unknown, a, b, c];
    assert.equal(clean(record(partial, 2)).index, 1, "a removed item before the active card must not move it on disk hydration");
    assert.equal(clean(record(partial, 0)).index, 0, "fall back to a usable card when the active item itself is unavailable");
    assert.equal(clean(record(partial, 99)).index, 2, "out-of-range local data remains safely clamped");
  });
}

test("quiz cleaning preserves repeated question slots but never shifts feedback past an unavailable question", () => {
  const item = { version: 1, updatedAt: Date.now(), path: "frequency", mode: "test", stage: "quiz", wordIds: [1, 1, 2, 3], ratings: { 1: "known", 2: "difficult", 3: "known" }, index: 1, quizIndex: 3,
    quizResults: [false, true, false, true], quizAnswer: "three", quizFeedback: "correct" };
  const file = backup({ [storage.activeSession]: item });
  assert.ok(valid(file) && backups.isBackupContentCompatible(file, { word: (id) => [1, 2, 3].includes(id) }));
  const cleaned = cleaners.cleanActiveSession(item);
  assert.deepEqual(plain(cleaned.wordIds), [1, 1, 2, 3]);
  assert.equal(cleaned.wordIds[cleaned.quizIndex], 3, "the final answered question can still be resumed");
  assert.deepEqual(plain(cleaned.quizResults), item.quizResults);
  assert.deepEqual(plain(cleaners.cleanActiveSession(cleaned)), plain(cleaned));
  assert.equal(cleaners.cleanActiveSession({ ...item, wordIds: [99999, 1, 1, 2, 3] }), null, "cannot attribute the old results to different words");
  assert.equal(cleaners.cleanActiveSession({ ...item, wordIds: Array(21).fill(1), quizIndex: 20, quizResults: Array(21).fill(true) }), null, "grouped quizzes remain limited to 20 slots");
});
