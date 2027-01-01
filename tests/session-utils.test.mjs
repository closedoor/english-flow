import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const source = await readFile(new URL("../app/session-utils.ts", import.meta.url), "utf8");
const page = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
const JavaScript = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const session = await import(`data:text/javascript;base64,${Buffer.from(JavaScript).toString("base64")}`);

test("the second tap cannot activate a different recall action at the same spot", () => {
  const last = { current: null };
  const ids = [1, 2, 3];
  const tap = (revealed, timeStamp, clientX, clientY = 730, lesson = ids) =>
    session.acceptRecallTap(last, lesson, revealed, { detail: 1, timeStamp, clientX, clientY });
  assert.equal(tap(false, 100, 290), true);
  assert.equal(tap(true, 160, 294, 723), false, "a double tap on reveal cannot rate");
  assert.equal(tap(true, 449, 290), false);
  assert.equal(tap(true, 450, 290), true, "the guard expires, even after a blocked tap");
  assert.equal(tap(false, 490, 290), false, "a double tap on a rating cannot reveal the next answer");
  assert.equal(tap(false, 510, 100), true, "an intentional tap on a different spot works");
  assert.equal(tap(true, 550, 100, 730, [...ids]), true, "a new lesson does not inherit the guard");
  assert.equal(session.acceptRecallTap(last, ids, false, { detail: 0, timeStamp: 560, clientX: 0, clientY: 0 }), true);
  assert.equal(last.current, null, "keyboard and assistive actions leave no pointer guard");
});

test("a tab can resume an older visible course without editing, leaking or reprioritizing saved lessons", () => {
  const values = new Map();
  const host = { sessionStorage: { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) } };
  const lessons = {
    word: { updatedAt: 11, wordIds: [42], quizAnswer: "private" },
    sentence: { updatedAt: 22, sentenceIds: [10001] },
    pattern: { updatedAt: 33, patternIds: ["p01"] },
  };
  const before = structuredClone(lessons);
  assert.equal(session.lessonToResume(host, lessons), "pattern");
  for (const kind of ["word", "sentence"]) {
    session.rememberLessonView(host, kind, lessons);
    assert.equal(session.lessonToResume(host, lessons), kind);
    assert.equal(values.size, 1);
    assert.doesNotMatch([...values.values()][0], /private|10001|p01|42/);
    assert.equal(session.lessonToResume(host, { ...lessons, [kind]: null }), "pattern");
    assert.equal(session.lessonToResume(host, { ...lessons, pattern: { updatedAt: 44 } }), "pattern");
    assert.equal(session.lessonToResume(host, { ...lessons, word: { updatedAt: 55 } }), "word");
    session.rememberLessonView(host, null, lessons);
    assert.equal(values.size, 0);
    assert.equal(session.lessonToResume(host, lessons), "pattern");
  }
  assert.deepEqual(lessons, before);
});

test("unavailable tab storage and invalid hints fall back to the most recent valid session", () => {
  const lessons = { word: { updatedAt: 10 }, sentence: { updatedAt: 20 }, pattern: null };
  const denied = { get sessionStorage() { throw new Error("blocked"); } };
  const invalid = { sessionStorage: { getItem: () => "invalid", setItem() { throw new Error("quota"); } } };
  for (const host of [denied, invalid]) {
    assert.doesNotThrow(() => session.rememberLessonView(host, "word", lessons));
    assert.equal(session.lessonToResume(host, lessons), "sentence");
    assert.equal(session.lessonToResume(host, { ...lessons, sentence: null }), "word");
    assert.equal(session.lessonToResume(host, { word: null, sentence: null, pattern: null }), undefined);
  }
});

test("rotating spread sessions cover candidates that one fixed spread would starve", () => {
  const thirty = Array.from({ length: 30 }, (_, index) => index + 1);
  const groups = [0, 1, 2].map((rotation) => session.takeRotatedSpread(thirty, 10, rotation));
  assert.ok(groups.every((group) => group.length === 10 && new Set(group).size === 10));
  assert.equal(new Set(groups.flat()).size, 30);

  const twenty = Array.from({ length: 20 }, (_, index) => index + 1);
  const first = session.takeRotatedSpread(twenty, 10, 0);
  const second = session.takeRotatedSpread(twenty, 10, 1);
  assert.equal(new Set([...first, ...second]).size, 20);
  assert.match(page, /practiceRotation: "wordflow-practice-rotation-v1"/);
  assert.match(page, /writeJson\(STORAGE\.practiceRotation, practiceRotationRef\.current\)/);
});

test("word, sentence and legacy pattern navigation only finish after skipped cards are rated", () => {
  for (const ids of [[1, 5, 7, 10], [9, 10001, 10115, 2], ["p01", "p02", "p03", "p04"]]) {
    const cards = ids.map(id => ({ id }));
    const ratings = { [ids[1]]: "known", [ids[2]]: "difficult" };
    assert.equal(session.nextUnratedIndex(cards, 1, ratings), 3);
    ratings[ids[3]] = "known";
    assert.equal(session.nextUnratedIndex(cards, 3, ratings), 0);
    ratings[ids[0]] = "difficult";
    assert.equal(session.nextUnratedIndex(cards, 0, ratings), -1);
  }
  assert.equal(session.nextUnratedIndex([], 0, {}), -1);
});

test("completed rating maps are rejected while partial sessions remain resumable", () => {
  assert.equal(session.hasUnfinishedRatings([1, 2], { 1: "known" }), true);
  assert.equal(session.hasUnfinishedRatings([1, 2], { 1: "known", 2: "difficult" }), false);
  assert.equal(session.hasUnfinishedRatings(["p1", "p2"], { p1: "known", p2: "known" }), false);
});

test("resume chooses the newest valid in-memory or stored snapshot", () => {
  const stored = { updatedAt: 10, index: 1 };
  const memory = { updatedAt: 20, index: 2 };
  assert.equal(session.newestSnapshot(stored, memory), memory);
  assert.equal(session.newestSnapshot(memory, stored), memory);
  assert.equal(session.newestSnapshot(null, memory), memory);
  assert.equal(session.newestSnapshot(stored, null), stored);
});

test("mastering a word never rolls back a mature review schedule", () => {
  const day = 86_400_000;
  const now = 1_000_000;
  assert.deepEqual(session.scheduleMasteredWord(undefined, now, day), { due: now + day, stage: 1 });
  assert.deepEqual(session.scheduleMasteredWord({ due: now, stage: 0 }, now, day), { due: now + day, stage: 1 });
  assert.deepEqual(session.scheduleMasteredWord({ due: now + 60 * day, stage: 5 }, now, day), { due: now + 60 * day, stage: 5 });
  assert.deepEqual(session.scheduleMasteredWord({ due: now - day, stage: 5 }, now, day), { due: now + day, stage: 5 });
});

test("hard reviews delay a word without inflating its memory stage", () => {
  assert.equal(session.nextReviewStage(0, "again"), 0);
  assert.equal(session.nextReviewStage(0, "hard"), 0);
  assert.equal(session.nextReviewStage(3, "hard"), 3);
  assert.equal(session.nextReviewStage(3, "good"), 4);
  assert.equal(session.nextReviewStage(3, "easy"), 5);
  assert.equal(session.nextReviewStage(5, "easy"), 5);
});

test("quiz normalization preserves meaningful apostrophes", () => {
  assert.equal(session.normalizeQuizAnswer(" We’ll! "), "we'll");
  assert.equal(session.normalizeQuizAnswer("we'll"), "we'll");
  assert.notEqual(session.normalizeQuizAnswer("well"), session.normalizeQuizAnswer("we'll"));
  assert.notEqual(session.normalizeQuizAnswer("ill"), session.normalizeQuizAnswer("I'll"));
});

test("phone keyboard punctuation and adjacent whitespace do not make correct answers wrong", () => {
  for (const value of ["word .", " word ! ", "word。", "ｗｏｒｄ　。", "word . !  "]) {
    assert.equal(session.normalizeQuizAnswer(value), "word", value);
  }
  assert.equal(session.normalizeQuizAnswer(" ＴＲＹ　ＯＮ 。 "), "try on");
  assert.equal(session.normalizeQuizAnswer(" We’ll 。 "), "we'll");
  assert.notEqual(session.normalizeQuizAnswer("check-in 。"), session.normalizeQuizAnswer("check in"));
  assert.notEqual(session.normalizeQuizAnswer("some.thing"), session.normalizeQuizAnswer("something"));
});

test("listening prompts hide every whole target occurrence", () => {
  assert.equal(session.blankAnswerInSentence("Do what you can do.", "do"), "______ what you can ______.");
  assert.equal(session.blankAnswerInSentence("I can redo it.", "do"), null);
  assert.equal(session.blankAnswerInSentence("Can I try on this coat?", "try on"), "Can I ______ this coat?");
});
