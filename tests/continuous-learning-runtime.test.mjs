import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import { backupApi, sentenceRanges } from "./learning-modules.mjs";

const page = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
const compile = (source) => ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const utilities = compile(await readFile(new URL("../app/session-utils.ts", import.meta.url), "utf8"));
const sessions = await import(`data:text/javascript;base64,${Buffer.from(utilities).toString("base64")}`);
const ast = ts.createSourceFile("page.tsx", page, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const initializers = new Map();
const declarations = new Map();
let wordEffect, sentenceEffect;
function visit(node) {
  if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) initializers.set(node.name.text, node.initializer.getText(ast));
  if (ts.isFunctionDeclaration(node) && node.name) declarations.set(node.name.text, node.getText(ast));
  if (ts.isCallExpression(node) && node.expression.getText(ast) === "useEffect") {
    const callback = node.arguments[0].getText(ast);
    if (callback.includes("kind: wordSessionKind")) wordEffect = callback;
    if (callback.includes("sentenceIds: sentenceSessionIds")) sentenceEffect = callback;
  }
  ts.forEachChild(node, visit);
}
visit(ast);
assert.ok(wordEffect);
assert.ok(sentenceEffect);
const actions = [
  "saveSessionPreferences", "selectPath", "noteStudyDay", "markMastered", "addDifficult",
  "playAutomaticWordExample", "resumeWordSession", "startSession", "startSingleWord", "finishCard", "moveCard", "retryDifficultWords", "retryMissedWords",
  "finishOpeningLearningSetup", "openLearningSetup", "returnToWordLibrary", "confirmDiscardSession",
  "markSentenceSeen", "playAutomaticSentenceExample", "beginSentenceSession", "startSentenceSession", "resumeSentenceSession",
  "restoreSentenceSetupPreferences", "moveSentence", "finishSentenceCard", "retryDifficultSentences",
];
const helpers = ["sessionPayloadMatches", "localDateKey", "cleanSentenceIds", "isSentenceCategory", "isSentenceLearningMode", "cleanSentenceSession", "isLearnPath", "cleanActiveSession"];
const source = compile(`${helpers.map((name) => {
  assert.ok(declarations.has(name), `missing real helper ${name}`);
  return declarations.get(name);
}).join("\n")}\n${actions.map((name) => {
  assert.ok(initializers.has(name), `missing real action ${name}`);
  return `const ${name} = ${initializers.get(name)};`;
}).join("\n")}\n({ ${actions.join(",")}, cleanActiveSession, persistWord: ${wordEffect}, persistSentence: ${sentenceEffect} });`);
const plain = (value) => JSON.parse(JSON.stringify(value));

function runtime(patch = {}, stored = {}) {
  const words = Array.from({ length: 90 }, (_, index) => ({ id: index + 1, word: `word${index + 1}`, example: `Example ${index + 1}.` }));
  const sentences = Array.from({ length: 90 }, (_, index) => ({ id: index + 1, text: `Sentence ${index + 1}.`, translation: `句子 ${index + 1}`, length: "short", category: index < 45 ? "daily" : "travel" }));
  const saved = new Map(Object.entries(stored));
  const timers = [];
  let now = 0;
  const speech = [];
  const state = {
    hydrated: true, externalUpdateDetected: false, tab: "learn", learnStage: "setup", sessionWords: [], sessionPath: "frequency", sessionMode: "free",
    wordSessionKind: "group", wordContinuous: false, pausedWordSession: null, index: 0, cardRatings: {}, quizIndex: 0, quizAnswer: "", quizFeedback: null, quizResults: [],
    mastered: [], difficult: [], schedule: {}, studyDays: [], path: "frequency", mode: "free", count: 10, discardRequest: null,
    wordBrowserOpen: false, librarySearch: "", libraryLimit: 24, speechNotice: null,
    sentenceBand: "short", sentenceCategory: "all", sentenceCount: 10, sentenceMode: "bilingual", sentenceStage: "setup", sentenceSection: "library",
    sentenceContinuous: false, sentenceSessionReview: false, sentenceSessionKind: undefined, sentenceSessionIds: [], sentenceIndex: 0, sentenceRatings: {}, sentenceTranslationOpen: false,
    sentenceSearch: "", sentenceSavedOnly: false, sentenceReviewOnly: false, sentenceSeen: [], sentenceMastered: [], sentenceDifficult: [],
    ...patch,
  };
  state.preferences = { path: state.path, mode: state.mode, count: state.count };
  const wordResume = { current: saved.has("word") ? JSON.parse(saved.get("word")) : null };
  const sentenceResume = { current: saved.has("sentence") ? JSON.parse(saved.get("sentence")) : null };
  const context = vm.createContext({
    ...sentenceRanges,
    ...sessions, Date, DAY: 86_400_000, ACTIVE_SESSION_TTL: 30 * 86_400_000,
    words, scenePacks: { airport: words.slice(45, 75) }, STUDY_WORD_IDS: new Set(words.map((word) => word.id)), STUDY_WORD_BY_ID: new Map(words.map((word) => [word.id, word])),
    scenes: ["daily", "restaurant", "airport", "hotel", "shopping"].map((id) => ({ id })),
    sentenceCategories: ["all", "daily", "social", "food", "travel", "shopping", "work", "help"].map((id) => ({ id })),
    sentencePacks: { 1: sentences }, SENTENCE_PACK_BY_BAND: { short: 1, medium: 2, long: 3 }, sentenceItemById: new Map(sentences.map((item) => [item.id, item])),
    STORAGE: { activeSession: "word", sentenceActiveSession: "sentence", practiceRotation: "rotation", sentencePreferences: "sentencePreferences" },
    readJson: (key, fallback) => saved.has(key) ? JSON.parse(saved.get(key)) : fallback,
    writeJson: (key, value) => saved.set(key, JSON.stringify(value)), removeStoredValue: (key) => saved.delete(key),
    activeSessionResumeSnapshotRef: wordResume, sentenceResumeSnapshotRef: sentenceResume,
    practiceRotationRef: { current: { word: 0, sentence: 0, pattern: 0 } },
    sentenceSetupPreferencesRef: { current: { band: state.sentenceBand, category: state.sentenceCategory, count: state.sentenceCount, mode: state.sentenceMode } },
    wordBrowserOriginRef: { current: null }, wordBrowserReturnRef: { current: false }, wordBrowserRef: { current: { querySelector: () => ({ scrollTop: 0 }) } },
    sentenceBrowserOriginRef: { current: null }, sentenceBrowserRef: { current: { querySelector: () => ({ scrollTop: 0 }) } },
    cardActionLock: { current: null }, sentenceActionLock: { current: null }, quizActionLock: { current: { submitted: -1, advanced: -1 } },
    autoWordExamples: true, autoSentenceExamples: true, wordExampleStartedRef: { current: null }, sentenceExampleStartedRef: { current: null },
    acceptSessionRating: (lock, items) => sessions.acceptSessionRating(lock, items, now),
    document: { hidden: false }, window: { scrollY: 0, setTimeout: (callback, delay = 0) => timers.push({ callback, at: now + delay }) },
    stopSpeech: () => speech.push({ kind: "cancel" }),
    startRepeatedSpeech: (text, times) => { speech.push({ kind: "word", text, times }); return true; },
    startBilingualSentenceSpeech: (text, translation) => { speech.push({ kind: "sentence", text, translation }); return true; },
  });
  for (const key of Object.keys(state)) context[`set${key[0].toUpperCase()}${key.slice(1)}`] = (value) => { state[key] = typeof value === "function" ? value(state[key]) : value; };
  const handlers = vm.runInContext(source, context);
  // Hydration cleans the disk record before placing it in the in-memory ref.
  wordResume.current = plain(handlers.cleanActiveSession(wordResume.current));
  function sync() {
    Object.assign(state, { path: state.preferences.path, mode: state.preferences.mode, count: state.preferences.count });
    Object.assign(context, state);
    context.current = state.sessionWords[state.index];
    context.difficultSet = new Set(state.difficult);
    context.sentenceSessionItems = state.sentenceSessionIds.map((id) => context.sentenceItemById.get(id)).filter(Boolean);
    context.safeSentenceIndex = Math.min(state.sentenceIndex, Math.max(context.sentenceSessionItems.length - 1, 0));
    context.currentSentence = context.sentenceSessionItems[context.safeSentenceIndex];
  }
  function persist() { sync(); handlers.persistWord(); sync(); handlers.persistSentence(); sync(); }
  function advance(ms) {
    now += ms;
    while (timers.some(timer => timer.at <= now)) timers.splice(timers.findIndex(timer => timer.at <= now), 1)[0].callback();
  }
  function act(name, ...args) { sync(); handlers[name](...args); persist(); }
  function invoke(name, ...args) { act(name, ...args); advance(350); }
  persist();
  return { state, words, sentences, saved, speech, invoke, act, advance, snapshot: (key) => JSON.parse(saved.get(key)), patch: (value) => { Object.assign(state, value); sync(); }, cancel: () => { state.discardRequest = null; persist(); } };
}

for (const [action, mode] of [["retryDifficultWords", "free"], ["retryMissedWords", "test"]]) {
  test(`${action} starts the first NGSL retry example inside the result action without rating it`, () => {
    for (const [path, enabled, expected] of [["frequency", true, true], ["airport", true, false], ["frequency", false, false]]) {
      const app = runtime();
      app.patch({ sessionWords: app.words.slice(0, 3), index: 2, sessionPath: path, sessionMode: mode, learnStage: "result",
        difficult: [2], quizResults: [true, false, true], cardRatings: { 1: "known", 2: "difficult", 3: "known" }, autoWordExamples: enabled });
      app.act(action);
      assert.deepEqual(app.speech, expected ? [{ kind: "word", text: app.words[1].example, times: 3 }] : [],
        "The result action itself must start the selected example, before the card renders; manual-only settings stay silent");
      assert.equal(app.state.sessionWords[0].id, 2);
      assert.deepEqual(plain(app.state.cardRatings), {});
      assert.deepEqual(plain(app.state.difficult), [2]);
    }
  });
}

test("a newly opened sentence lookup and its retry accept an intentional rating immediately", () => {
  const app = runtime({ tab: "sentences" });
  app.act("startSentenceSession");
  app.act("finishSentenceCard", true);
  const course = app.saved.get("sentence");
  app.advance(35);
  app.act("restoreSentenceSetupPreferences");
  app.act("startSentenceSession", false, app.sentences[80]);
  app.act("finishSentenceCard", false);
  assert.equal(app.state.sentenceStage, "result", "the previous course's double-click guard must not swallow this lookup rating");
  assert.deepEqual(plain(app.state.sentenceDifficult), [81]);
  assert.equal(app.saved.get("sentence"), course);
  app.advance(30);
  app.act("retryDifficultSentences");
  app.act("finishSentenceCard", true);
  assert.equal(app.state.sentenceStage, "result", "retrying the same lookup ID is a new session");
  assert.ok(app.state.sentenceMastered.includes(81));
  assert.deepEqual(plain(app.state.sentenceDifficult), []);
  assert.equal(app.saved.get("sentence"), course);
});

test("a rapid repeat in the same sentence session cannot grade the next card until the guard expires", () => {
  const app = runtime({ tab: "sentences" });
  app.act("startSentenceSession");
  app.act("finishSentenceCard", true);
  const first = app.saved.get("sentence");
  app.advance(349);
  app.act("finishSentenceCard", false);
  assert.equal(app.saved.get("sentence"), first);
  assert.equal(app.state.sentenceIndex, 1);
  assert.deepEqual(plain(app.state.sentenceDifficult), []);
  app.advance(1);
  app.act("finishSentenceCard", false);
  assert.equal(app.state.sentenceIndex, 2);
  assert.deepEqual(plain(app.state.sentenceRatings), { 1: "known", 2: "difficult" });
});

test("a new word lookup accepts its first rating immediately without unlocking the next word in the resumed course", () => {
  const app = runtime({});
  app.act("startSession");
  app.act("finishCard", true);
  const paused = app.saved.get("word");
  app.advance(35);
  app.act("openLearningSetup");
  app.act("startSingleWord", app.words[80]);
  app.act("finishCard", false);
  assert.equal(app.state.learnStage, "result", "a previous course must not swallow the lookup's first rating");
  assert.ok(app.state.difficult.includes(81));
  assert.equal(app.saved.get("word"), paused, "rating a lookup preserves the paused word snapshot");

  app.advance(30);
  app.act("returnToWordLibrary");
  app.act("startSession");
  assert.equal(app.state.index, 1);
  app.act("finishCard", true);
  const after = app.saved.get("word");
  assert.deepEqual(plain(app.state.cardRatings), { 1: "known", 2: "known" });
  app.advance(349);
  app.act("finishCard", false);
  assert.equal(app.saved.get("word"), after, "raw taps in the same course cannot rate a second card inside its 350 ms guard, even past the first course's old deadline");
  app.advance(1);
  app.act("finishCard", false);
  assert.deepEqual(plain(app.state.cardRatings), { 1: "known", 2: "known", 3: "difficult" });
});

test("word learning passes card twenty and pauses, looks up a word, then resumes the identical range", () => {
  const app = runtime({ count: 20, mode: "test" });
  app.invoke("startSession");
  assert.equal(app.state.sessionWords.length, 90);
  assert.equal(app.state.sessionMode, "free");
  assert.equal(app.state.wordContinuous, true);
  for (let index = 0; index < 24; index++) app.invoke("moveCard", 1);
  app.invoke("finishCard", false);
  assert.equal(app.state.index, 25);
  const before = app.saved.get("word");
  app.invoke("openLearningSetup");
  assert.equal(app.state.discardRequest, null);
  assert.equal(app.state.learnStage, "setup");
  assert.equal(app.saved.get("word"), before);
  app.invoke("startSingleWord", app.words[80]);
  app.invoke("finishCard", true);
  assert.equal(app.state.learnStage, "result");
  assert.equal(app.saved.get("word"), before, "a completed lookup cannot erase the paused continuous range");
  app.invoke("returnToWordLibrary");
  app.invoke("startSession");
  assert.equal(app.state.index, 25);
  assert.deepEqual(plain(app.state.cardRatings), { 25: "difficult" });
  assert.equal(app.state.sessionWords.length, 90);
  assert.equal(app.saved.get("word"), before);
  assert.ok(app.state.mastered.includes(81), "the lookup's real learning mark remains separate from the range position");
  assert.ok(app.speech.some((event) => event.kind === "word" && event.text === "Example 26." && event.times === 3));
});

test("exiting a searched sentence and using normal start begins the full range instead of the lookup", () => {
  const app = runtime({ tab: "sentences" });
  app.invoke("beginSentenceSession", false, app.sentences[12]);
  const lookup = app.snapshot("sentence");
  assert.equal(lookup.kind, "lookup");
  assert.deepEqual(lookup.sentenceIds, [13]);
  app.invoke("restoreSentenceSetupPreferences");
  app.invoke("startSentenceSession");
  assert.equal(app.state.discardRequest, null);
  assert.equal(app.state.sentenceContinuous, true);
  assert.equal(app.snapshot("sentence").kind, "group");
  assert.equal(app.state.sentenceSessionIds.length, 90);
  assert.deepEqual(app.state.sentenceMastered, []);
  assert.deepEqual(app.state.studyDays, [], "looking up and starting practice do not fabricate learning");
});

for (const [mode, progressed] of [["speak", true], ["bilingual", false]]) {
  test(`a temporary ${mode} sentence lookup cannot replace the paused range, even after rating and retry`, () => {
    const app = runtime({ tab: "sentences", sentenceMode: mode });
    app.invoke("startSentenceSession");
    if (progressed) app.invoke("finishSentenceCard", false);
    const before = app.saved.get("sentence"), course = app.snapshot("sentence");
    const lookup = app.sentences[80];
    const rotation = app.saved.get("rotation");
    app.invoke("restoreSentenceSetupPreferences");
    app.invoke("startSentenceSession", false, lookup);
    assert.equal(app.state.discardRequest, null, "opening a search result does not require ending the course");
    assert.deepEqual(plain(app.state.sentenceSessionIds), [lookup.id]);
    assert.equal(app.saved.get("sentence"), before, "refresh during lookup restores the previous range");
    assert.equal(app.state.sentenceTranslationOpen, false);
    if (mode === "speak") {
      assert.equal(app.speech.some(item => item.kind === "sentence"), false);
      app.patch({ sentenceTranslationOpen: true });
    }
    app.invoke("finishSentenceCard", false);
    assert.equal(app.state.sentenceStage, "result");
    assert.ok(app.state.sentenceDifficult.includes(lookup.id), "an explicit rating still counts");
    assert.ok(app.state.sentenceSeen.includes(lookup.id));
    assert.equal(app.saved.get("sentence"), before, "the completed lookup cannot delete the paused range");
    app.invoke("retryDifficultSentences");
    assert.deepEqual(plain(app.state.sentenceSessionIds), [lookup.id]);
    assert.equal(app.saved.get("sentence"), before);
    app.invoke("finishSentenceCard", true);
    assert.ok(app.state.sentenceMastered.includes(lookup.id));
    assert.equal(app.state.sentenceDifficult.includes(lookup.id), false);
    app.invoke("restoreSentenceSetupPreferences");
    assert.equal(app.state.sentenceStage, "setup");
    assert.ok(app.state.sentenceSessionIds.length > Object.keys(app.state.sentenceRatings).length,
      "the explicit resume control has its real unfinished range again");
    app.invoke("startSentenceSession");
    assert.equal(app.state.sentenceSessionKind, "group");
    assert.equal(app.state.sentenceIndex, course.index);
    assert.deepEqual(plain(app.state.sentenceRatings), course.ratings);
    assert.deepEqual(plain(app.state.sentenceSessionIds), course.sentenceIds);
    assert.equal(app.state.sentenceTranslationOpen, false);
    assert.equal(app.saved.get("rotation"), rotation);
    assert.equal(app.saved.get("sentence"), before);
  });
}

test("a searched sentence retains its identity on explicit resume and after recreating memory", () => {
  const app = runtime({ tab: "sentences", sentenceMode: "speak" });
  app.invoke("beginSentenceSession", false, app.sentences[12]);
  const snapshot = app.snapshot("sentence");
  const before = app.saved.get("sentence");
  const reopened = runtime({
    tab: "sentences", sentenceSessionIds: snapshot.sentenceIds, sentenceMode: "speak",
  }, Object.fromEntries(app.saved));
  reopened.invoke("resumeSentenceSession");
  assert.equal(reopened.state.sentenceSessionKind, "lookup");
  assert.equal(reopened.state.sentenceTranslationOpen, false);
  assert.deepEqual(plain(reopened.state.sentenceSessionIds), [13]);
  assert.equal(reopened.saved.get("sentence"), before, "explicit lookup continuation preserves the saved position and timestamp");
  reopened.invoke("restoreSentenceSetupPreferences");
  reopened.invoke("startSentenceSession");
  assert.equal(reopened.state.sentenceSessionIds.length, 90);
  assert.equal(reopened.snapshot("sentence").kind, "group");
  assert.deepEqual(reopened.speech, [], "speaking-first lookup and normal practice must keep answers silent");
});

test("changing a progressed word range requires confirmation, cancel preserves bytes and confirm starts the requested range", () => {
  const app = runtime();
  app.invoke("startSession");
  app.invoke("moveCard", 1);
  app.invoke("finishCard", true);
  const before = app.saved.get("word");
  app.invoke("openLearningSetup", "airport");
  app.invoke("startSession");
  assert.deepEqual(plain(app.state.discardRequest), { wordStart: { path: "airport" } });
  assert.equal(app.saved.get("word"), before);
  app.cancel();
  assert.equal(app.saved.get("word"), before);
  app.invoke("startSession");
  app.invoke("confirmDiscardSession");
  assert.equal(app.state.discardRequest, null);
  assert.equal(app.state.sessionPath, "airport");
  assert.deepEqual(app.state.sessionWords.map((word) => word.id), app.words.slice(45, 75).map((word) => word.id));
  assert.ok(app.state.mastered.includes(2));
  assert.equal(app.snapshot("word").continuous, true);
});

test("recreating memory and resuming a continuous word snapshot retains cards after the old cap", () => {
  const app = runtime();
  app.invoke("startSession");
  for (let index = 0; index < 35; index++) app.invoke("moveCard", 1);
  app.invoke("finishCard", true);
  const stored = Object.fromEntries(app.saved);
  const reopened = runtime({}, stored);
  reopened.invoke("resumeWordSession");
  assert.equal(reopened.state.index, 36);
  assert.equal(reopened.state.sessionWords.length, 90);
  assert.deepEqual(plain(reopened.state.cardRatings), { 36: "known" });
  assert.equal(reopened.saved.get("word"), app.saved.get("word"));
});

for (const mode of ["bilingual", "speak"]) test(`${mode} sentence learning passes twenty cards, pauses and resumes its exact range without revealing recall answers`, () => {
  const app = runtime({ sentenceMode: mode, sentenceCount: 20, tab: "sentences" });
  app.invoke("startSentenceSession");
  assert.equal(app.state.sentenceSessionIds.length, 90);
  assert.equal(app.state.sentenceContinuous, true);
  for (let index = 0; index < 24; index++) app.invoke("moveSentence", 1);
  app.invoke("finishSentenceCard", false);
  const before = app.saved.get("sentence");
  app.invoke("restoreSentenceSetupPreferences");
  assert.equal(app.state.sentenceStage, "setup");
  assert.equal(app.saved.get("sentence"), before);
  app.invoke("startSentenceSession");
  assert.equal(app.state.sentenceIndex, 25);
  assert.deepEqual(plain(app.state.sentenceRatings), { 25: "difficult" });
  assert.equal(app.saved.get("sentence"), before);
  assert.equal(app.state.discardRequest, null);
  assert.equal(app.state.sentenceTranslationOpen, false);
  assert.equal(app.speech.filter((event) => event.kind === "sentence").length > 0, mode === "bilingual");
});

test("a new course covers the full range with unseen words first and preserved preferences", () => {
  const app = runtime({ mastered: [1], difficult: [2], schedule: { 3: { due: 42, stage: 1 } }, count: 20, mode: "test" });
  app.invoke("startSession");
  const snapshot = app.snapshot("word");
  assert.equal(snapshot.continuous, true);
  assert.equal(snapshot.mode, "free");
  assert.deepEqual(snapshot.wordIds, [...app.words.slice(3).map(word => word.id), 2, 3, 1]);
  assert.equal(app.state.preferences.count, 20);
  assert.equal(app.snapshot("rotation").word, 1);
});

test("unchanged legacy free groups resume their original ten or twenty IDs and ratings", () => {
  for (const count of [10, 20]) {
    const wordIds = Array.from({ length: count }, (_, index) => index + 1);
    const savedGroup = { version: 1, updatedAt: Date.now(), path: "frequency", mode: "free",
      stage: "cards", wordIds, index: 0, ratings: {} };
    const app = runtime({ count: count === 10 ? 20 : 10 }, { word: JSON.stringify(savedGroup) });
    app.invoke("startSession");
    assert.deepEqual(app.snapshot("word").wordIds, wordIds);
    assert.equal(app.saved.has("rotation"), false);
    app.invoke("moveCard", 1);
    app.invoke("finishCard", false);
    const before = app.saved.get("word");
    app.invoke("openLearningSetup");
    app.invoke("startSession");
    assert.equal(app.state.sessionWords.length, count);
    assert.equal(app.state.wordContinuous, false);
    assert.equal(app.state.index, 2);
    assert.deepEqual(plain(app.state.cardRatings), { 2: "difficult" });
    assert.equal(app.saved.get("word"), before);
  }
});

test("legacy sentence groups keep their original IDs, mode and ratings after count controls disappear", () => {
  for (const count of [10, 20]) for (const mode of ["bilingual", "speak"]) {
    const snapshot = { version: 1, updatedAt: Date.now(), band: "short", category: "all", count, mode,
      sentenceIds: Array.from({ length: count }, (_, index) => index + 1), index: 3, ratings: { 1: "known", 2: "difficult" } };
    const app = runtime({ tab: "sentences", sentenceMode: mode, sentenceCount: count === 10 ? 20 : 10,
      sentenceSessionIds: snapshot.sentenceIds, sentenceIndex: snapshot.index, sentenceRatings: snapshot.ratings }, { sentence: JSON.stringify(snapshot) });
    app.invoke("startSentenceSession");
    assert.equal(app.state.sentenceSessionIds.length, count);
    assert.equal(app.state.sentenceContinuous, false);
    assert.equal(app.state.sentenceIndex, 3);
    assert.equal(app.state.sentenceMode, mode);
    assert.deepEqual(plain(app.state.sentenceRatings), snapshot.ratings);
    assert.deepEqual(app.snapshot("sentence"), snapshot);
  }
});

test("untagged word sessions retain their last activity time until a learner actually changes a card", () => {
  const updatedAt = Date.now() - 86_400_000;
  const legacy = { version: 1, updatedAt, path: "frequency", mode: "free", stage: "cards",
    wordIds: [1, 2, 3], index: 1, ratings: { 1: "known" }, quizIndex: 0, quizAnswer: "", quizFeedback: null, quizResults: [] };
  for (const snapshot of [
    legacy,
    { ...legacy, wordIds: [2], index: 0, ratings: {} },
    { ...legacy, mode: "test", stage: "quiz", ratings: { 1: "known", 2: "known", 3: "difficult" }, quizAnswer: "wo" },
  ]) {
    const app = runtime({}, { word: JSON.stringify(snapshot) });
    app.invoke("resumeWordSession");
    const restored = app.snapshot("word");
    assert.equal(restored.updatedAt, updatedAt, "inferring the old lesson type must not reorder paused lessons");
    assert.equal(restored.quizAnswer, snapshot.quizAnswer);
    if (snapshot === legacy) {
      app.invoke("moveCard", 1);
      assert.equal(app.snapshot("word").index, 2);
      assert.ok(app.snapshot("word").updatedAt > updatedAt);
    }
  }
});

test("an untagged one-word continuous course remains a group through lookup, backup and repeated reload", () => {
  const original = { version: 1, continuous: true, updatedAt: Date.now() - 45 * 86_400_000, path: "frequency",
    mode: "free", stage: "cards", wordIds: [7], index: 0, ratings: {}, quizIndex: 0, quizAnswer: "", quizFeedback: null, quizResults: [] };
  const key = "wordflow-active-session-v1";
  const disk = new Map([[key, JSON.stringify(original)]]);
  const storage = { getItem: k => disk.get(k) ?? null, setItem: (k, v) => disk.set(k, v), removeItem: k => disk.delete(k) };
  for (let pass = 0; pass < 2; pass++) {
    const app = runtime({}, { word: disk.get(key) });
    app.invoke("resumeWordSession");
    assert.equal(app.state.wordSessionKind, "group");
    assert.deepEqual(app.speech, [{ kind: "word", text: "Example 7.", times: 3 }]);
    const resumed = app.saved.get("word");
    assert.deepEqual(JSON.parse(resumed), { ...original, kind: "group" });
    app.invoke("openLearningSetup");
    app.invoke("startSingleWord", app.words[21]);
    app.invoke("finishCard", true);
    assert.equal(app.saved.get("word"), resumed);
    const backup = backupApi.createLearningBackup({ getItem: () => resumed }, [key]);
    assert.equal(backupApi.isLearningBackup(backup, [key]), true);
    assert.equal(backupApi.isBackupContentCompatible(backup, { word: id => id === 7 }), true);
    assert.equal(backupApi.restoreLearningBackupData(storage, [key], backup), true);
  }
});

test("a resumed legacy single-word lookup without kind can finish and clear its own snapshot", () => {
  const legacy = { version: 1, updatedAt: Date.now() - 60_000, path: "frequency", mode: "free", stage: "cards",
    wordIds: [7], index: 0, ratings: {}, quizIndex: 0, quizAnswer: "", quizFeedback: null, quizResults: [] };
  const app = runtime({}, { word: JSON.stringify(legacy) });
  app.invoke("resumeWordSession");
  assert.equal(app.state.wordSessionKind, "lookup");
  assert.equal(app.state.sessionWords.length, 1);
  app.invoke("finishCard", true);
  assert.equal(app.state.learnStage, "result");
  assert.equal(app.saved.has("word"), false, "finishing a lookup must not leave its unrated legacy snapshot resumable forever");
  assert.equal(app.state.pausedWordSession, null);
  assert.ok(app.state.mastered.includes(7));
  app.invoke("returnToWordLibrary");
  assert.equal(app.state.librarySearch, "word7");
});

test("legacy groups with missing kind, explicit one-word groups and quizzes remain protected during lookup", () => {
  for (const patch of [{ wordIds: [1, 2, 3] }, { kind: "group", wordIds: [1] }, { wordIds: [1], mode: "test" }]) {
    const legacy = { version: 1, updatedAt: Date.now() - 60_000, path: "frequency", mode: "free", stage: "cards",
      wordIds: [1, 2], index: 0, ratings: {}, quizIndex: 0, quizAnswer: "", quizFeedback: null, quizResults: [], ...patch };
    const before = JSON.stringify(legacy);
    const app = runtime({}, { word: before });
    app.invoke("startSingleWord", app.words[80]);
    app.invoke("finishCard", true);
    assert.equal(app.state.learnStage, "result");
    assert.equal(app.saved.get("word"), before);
    assert.ok(app.state.mastered.includes(81));
  }
});

test("a continuous word course corrects an earlier rating, completes its final card, and resumes its exact reinforcement range", () => {
  const wordIds = Array.from({ length: 90 }, (_, index) => index + 1);
  const snapshot = { version: 1, continuous: true, kind: "group", updatedAt: Date.now() - 45 * 86_400_000,
    path: "frequency", mode: "free", wordIds, index: 89,
    ratings: { ...Object.fromEntries(wordIds.slice(0, -2).map(id => [id, "known"])), 89: "difficult" },
    stage: "cards", quizIndex: 0, quizAnswer: "", quizFeedback: null, quizResults: [] };
  const app = runtime({ mastered: wordIds.slice(0, -2), difficult: [89] }, { word: JSON.stringify(snapshot) });
  app.invoke("resumeWordSession");
  assert.deepEqual(app.snapshot("word"), snapshot, "continuous courses retain their full range and original timestamp beyond the old TTL");
  app.invoke("moveCard", -1);
  app.invoke("finishCard", true);
  assert.equal(app.state.index, 89);
  assert.equal(app.state.cardRatings[89], "known");
  assert.ok(app.state.mastered.includes(89));
  assert.deepEqual(plain(app.state.difficult), []);
  app.invoke("finishCard", false);
  assert.equal(app.state.learnStage, "result");
  assert.equal(app.saved.has("word"), false);
  assert.deepEqual(plain(app.state.difficult), [90]);
  assert.equal(app.state.schedule[90].stage, 0);
  assert.ok(app.state.schedule[90].due <= Date.now());
  app.invoke("retryDifficultWords");
  const retry = app.saved.get("word");
  assert.deepEqual(app.state.sessionWords.map(word => word.id), [90]);
  assert.equal(app.state.wordSessionKind, "group");
  assert.deepEqual(plain(app.state.cardRatings), {});
  app.invoke("openLearningSetup");app.invoke("startSession");
  assert.equal(app.saved.get("word"), retry, "normal start preserves the reinforcement IDs and timestamp");
  assert.equal(app.state.discardRequest, null);
  app.invoke("finishCard", true);
  assert.equal(app.saved.has("word"), false);
  assert.deepEqual([...app.state.mastered].sort((a, b) => a - b), wordIds);
  assert.deepEqual(plain(app.state.difficult), []);
});

for (const mode of ["bilingual", "speak"]) test(`the final ${mode} sentence rating completes and reinforcement preserves its group identity`, () => {
  const sentenceIds = Array.from({ length: 90 }, (_, index) => index + 1);
  const snapshot = { version: 1, continuous: true, kind: "group", updatedAt: Date.now() - 45 * 86_400_000,
    band: "short", category: "all", count: 10, mode, sentenceIds, index: 89,
    ratings: { ...Object.fromEntries(sentenceIds.slice(0, -2).map(id => [id, "known"])), 89: "difficult" } };
  const app = runtime({ tab: "sentences", sentenceMode: mode, sentenceSessionIds: sentenceIds,
    sentenceMastered: sentenceIds.slice(0, -2), sentenceDifficult: [89], sentenceSeen: sentenceIds.slice(0, -1) }, { sentence: JSON.stringify(snapshot) });
  app.invoke("resumeSentenceSession");assert.deepEqual(app.snapshot("sentence"), snapshot);
  app.invoke("moveSentence", -1);app.invoke("finishSentenceCard", true);
  assert.equal(app.state.sentenceIndex, 89);assert.equal(app.state.sentenceRatings[89], "known");
  assert.deepEqual(plain(app.state.sentenceDifficult), []);
  assert.equal(app.state.sentenceTranslationOpen, false);
  app.invoke("finishSentenceCard", false);
  assert.equal(app.state.sentenceStage, "result");assert.equal(app.saved.has("sentence"), false);
  assert.deepEqual(plain(app.state.sentenceDifficult), [90]);
  app.invoke("retryDifficultSentences");
  const retry = app.saved.get("sentence");
  assert.deepEqual(plain(app.state.sentenceSessionIds), [90]);assert.equal(app.state.sentenceSessionKind, "group");
  assert.deepEqual(plain(app.state.sentenceRatings), {});assert.equal(app.state.sentenceTranslationOpen, false);
  app.invoke("restoreSentenceSetupPreferences");app.invoke("startSentenceSession");
  assert.equal(app.saved.get("sentence"), retry);assert.equal(app.state.discardRequest, null);
  app.invoke("finishSentenceCard", true);
  assert.equal(app.saved.has("sentence"), false);assert.deepEqual(plain(app.state.sentenceDifficult), []);
  assert.deepEqual([...app.state.sentenceMastered].sort((a, b) => a - b), sentenceIds);
  assert.deepEqual([...app.state.sentenceSeen].sort((a, b) => a - b), sentenceIds);
});

test("rating the last card wraps to a skipped earlier word or sentence before a result can clear its course", () => {
  const ids = Array.from({ length: 90 }, (_, index) => index + 1);
  const ratings = Object.fromEntries(ids.slice(1, -1).map(id => [id, "known"]));
  const words = runtime();words.invoke("startSession");words.patch({ index: 89, cardRatings: ratings });
  words.invoke("finishCard", true);
  assert.equal(words.state.learnStage, "cards");assert.equal(words.state.index, 0);
  assert.equal(Object.keys(words.state.cardRatings).length, 89);assert.deepEqual(words.snapshot("word").wordIds, ids);
  words.invoke("finishCard", false);assert.equal(words.state.learnStage, "result");assert.equal(words.saved.has("word"), false);
  const sentences = runtime({ tab: "sentences", sentenceMode: "speak" });
  sentences.invoke("startSentenceSession");sentences.patch({ sentenceIndex: 89, sentenceRatings: ratings, sentenceTranslationOpen: true });
  sentences.invoke("finishSentenceCard", true);
  assert.equal(sentences.state.sentenceStage, "cards");assert.equal(sentences.state.sentenceIndex, 0);
  assert.equal(sentences.state.sentenceTranslationOpen, false);assert.equal(Object.keys(sentences.state.sentenceRatings).length, 89);
  assert.deepEqual(sentences.snapshot("sentence").sentenceIds, ids);
  sentences.invoke("finishSentenceCard", false);assert.equal(sentences.state.sentenceStage, "result");assert.equal(sentences.saved.has("sentence"), false);
});

test("resuming a paused course after an unrated lookup accepts the first intentional rating", () => {
  const app = runtime({ tab: "sentences" });
  app.act("startSentenceSession");
  app.act("finishSentenceCard", true);
  app.advance(40);
  app.act("restoreSentenceSetupPreferences");
  app.act("startSentenceSession", false, app.sentences[80]);
  app.act("restoreSentenceSetupPreferences");
  app.act("startSentenceSession");
  assert.equal(app.state.sentenceIndex, 1);
  app.act("finishSentenceCard", false);
  assert.equal(app.state.sentenceIndex, 2, "the first rating after explicit resume belongs to the resumed lesson");
  assert.deepEqual(plain(app.state.sentenceRatings), { 1: "known", 2: "difficult" });
});

test("resuming a repeated-word legacy quiz keeps its draft and feedback attached to the displayed question", () => {
  for (const [answer, feedback, results] of [["wor", null, [false, true]], ["word2", "correct", [false, true, true]]]) {
    const snapshot = { version: 1, updatedAt: Date.now(), path: "frequency", mode: "test", stage: "quiz", wordIds: [1, 1, 2, 3], ratings: { 1: "known", 2: "difficult", 3: "known" },
      index: 3, quizIndex: 2, quizAnswer: answer, quizFeedback: feedback, quizResults: results };
    const app = runtime();
    app.saved.set("word", JSON.stringify(snapshot));
    app.act("resumeWordSession");
    assert.equal(app.state.learnStage, "quiz");
    assert.equal(app.state.sessionWords[app.state.quizIndex].word, "word2");
    assert.equal(app.state.quizAnswer, answer);
    assert.equal(app.state.quizFeedback, feedback);
    assert.deepEqual(plain(app.state.quizResults), results);
    const reopened = app.snapshot("word");
    assert.deepEqual(reopened.wordIds, snapshot.wordIds);
    assert.equal(reopened.wordIds[reopened.quizIndex], 2);
  }
});
