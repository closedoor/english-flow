import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import { backupApi as backup } from "./learning-modules.mjs";

const page = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
const compile = (source) => ts.transpileModule(source, { compilerOptions: {
  target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.React,
}, fileName: "reading.tsx" }).outputText;
const load = async (path) => import(`data:text/javascript;base64,${Buffer.from(compile(await readFile(new URL(path, import.meta.url), "utf8"))).toString("base64")}`);
const { readings, readingQuestions } = await load("../app/reading-data.ts");
const ast = ts.createSourceFile("page.tsx", page, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const declarations = new Map(), functions = new Map(), effects = [];
function visit(node) {
  if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) declarations.set(node.name.text, node.initializer.getText(ast));
  if (ts.isFunctionDeclaration(node) && node.name) functions.set(node.name.text, node.getText(ast));
  if (ts.isCallExpression(node) && node.expression.getText(ast) === "useEffect") effects.push(node.arguments[0].getText(ast));
  ts.forEachChild(node, visit);
}
visit(ast);
const run = (source, context = {}) => vm.runInNewContext(compile(source), { ...context });
const plain = (value) => JSON.parse(JSON.stringify(value));

const constants = ["DAY", "STORAGE", "STORAGE_KEYS", "BACKUP_OPTIONAL_KEYS", "READING_TOTAL", "READING_IDS"];
const { STORAGE, STORAGE_KEYS, BACKUP_OPTIONAL_KEYS, READING_IDS, cleanReadingIds, cleanReadingLast, cleanReadingAnswers } = run([
  ...constants.map((name) => `const ${name} = ${declarations.get(name)};`),
  ...["cleanReadingIds", "cleanReadingLast", "cleanReadingAnswers"].map((name) => functions.get(name)),
  "({ STORAGE, STORAGE_KEYS, BACKUP_OPTIONAL_KEYS, READING_IDS, cleanReadingIds, cleanReadingLast, cleanReadingAnswers });",
].join("\n"));
const persistence = effects.find((code) => code.includes("writeJson(STORAGE.readingAnswers"));
assert.ok(persistence, "exercise the real legacy history persistence effect");

test("the navigation has exactly three destinations and the retired reading view cannot be selected", () => {
  const tabs = run(declarations.get("tabItems"), { React: { createElement: () => null } });
  assert.deepEqual(plain(tabs.map(({ id, label }) => [id, label])), [
    ["home", "首页"], ["learn", "单词"], ["sentences", "句子"],
  ]);
  assert.doesNotMatch(page, /\btab [!=]== "read"|\bsetTab\("read"\)|\brenderRead\b/);
});

test("all historical article and question IDs remain valid for saved progress", () => {
  const ids = readings.map(({ id }) => id).sort();
  assert.equal(ids.length, 15);
  assert.deepEqual([...READING_IDS].sort(), ids);
  assert.deepEqual(Object.keys(readingQuestions).sort(), ids);
  for (const reading of readings) {
    const question = readingQuestions[reading.id];
    assert.equal(typeof question.question, "string");
    assert.ok(question.question.trim().length > 0, `${reading.id} needs a question`);
    assert.equal(question.options.length, 3, `${reading.id} needs three choices`);
    assert.ok(question.options.every((option) => typeof option === "string" && option.trim()), `${reading.id} has an empty choice`);
    assert.ok(Number.isInteger(question.answer) && question.answer >= 0 && question.answer < question.options.length, `${reading.id} has an invalid answer`);
    assert.ok(question.explanation.trim().length > 0, `${reading.id} needs answer feedback`);
  }
});

test("reading completions and recency keep valid history but reject unknown IDs and malformed dates", () => {
  assert.deepEqual(plain(cleanReadingIds(["r15", "r2", "r2", "r16", 2, null])), ["r15", "r2"]);
  const last = { id: "r15", updatedAt: 1 };
  assert.deepEqual(plain(cleanReadingLast(last)), last, "recency has no lesson expiry");
  for (const invalid of [null, [], { id: "r16", updatedAt: 1 }, { id: "r1", updatedAt: -1 },
    { id: "r1", updatedAt: NaN }, { id: "r2", updatedAt: Date.now() + 2 * 86_400_000 }]) {
    assert.equal(cleanReadingLast(invalid), null);
  }
});

test("reading answers reject invalid records without losing valid results", () => {
  assert.deepEqual(plain(cleanReadingAnswers({ r1: 0, r2: 2, r3: -1, r4: 3, r5: 0.5, r6: "1", r15: 1, r16: 1 })), { r1: 0, r2: 2, r15: 1 });
  for (const value of [null, [], "bad", 12]) assert.deepEqual(plain(cleanReadingAnswers(value)), {});
});

test("hydrated history persists independently of the removed screen and stale windows cannot overwrite it", () => {
  const saved = new Map();
  const persist = (overrides) => run(`(${persistence})();`, {
    STORAGE, hydrated: true, externalUpdateDetected: false,
    readingCompleted: ["r1"], readingLast: { id: "r15", updatedAt: 1 }, readingAnswers: { r1: 0, r15: 2 },
    writeJson: (key, value) => saved.set(key, JSON.stringify(value)),
    removeStoredValue: (key) => saved.delete(key),
    ...overrides,
  });
  persist({ hydrated: false });
  assert.equal(saved.size, 0);
  persist({});
  const original = new Map(saved);
  assert.deepEqual(plain(cleanReadingIds(JSON.parse(saved.get(STORAGE.readingCompleted)))), ["r1"]);
  assert.deepEqual(plain(cleanReadingLast(JSON.parse(saved.get(STORAGE.readingLast)))), { id: "r15", updatedAt: 1 });
  assert.deepEqual(plain(cleanReadingAnswers(JSON.parse(saved.get(STORAGE.readingAnswers)))), { r1: 0, r15: 2 });
  persist({ externalUpdateDetected: true, readingCompleted: [], readingLast: null, readingAnswers: {} });
  assert.deepEqual(saved, original);
  persist({ readingLast: null });
  assert.equal(saved.has(STORAGE.readingLast), false);
});

test("v1 restores all archived IDs and older files without reading fields replace rather than merge history", () => {
  const ids = readings.map(({ id }) => id);
  const history = {
    [STORAGE.readingCompleted]: ids,
    [STORAGE.readingLast]: { id: "r15", updatedAt: 1 },
    [STORAGE.readingAnswers]: Object.fromEntries(ids.map((id, i) => [id, i % 3])),
  };
  const current = backup.createLearningBackup({ getItem: (key) => JSON.stringify(history[key] ?? null) }, STORAGE_KEYS);
  const saved = new Map();
  const storage = { getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value), removeItem: (key) => saved.delete(key) };
  assert.equal(backup.isLearningBackup(current, STORAGE_KEYS, BACKUP_OPTIONAL_KEYS), true);
  assert.equal(backup.isBackupContentCompatible(current, { reading: (id) => READING_IDS.has(id) }), true);
  assert.equal(backup.restoreLearningBackupData(storage, STORAGE_KEYS, current), true);
  for (const [key, value] of Object.entries(history)) assert.deepEqual(JSON.parse(saved.get(key)), value);

  const old = structuredClone(current);
  for (const key of [STORAGE.readingAnswers, STORAGE.readingLast, STORAGE.readingCompleted]) {
    delete old.data[key];
    assert.equal(backup.isLearningBackup(old, STORAGE_KEYS, BACKUP_OPTIONAL_KEYS), true);
    assert.equal(backup.restoreLearningBackupData(storage, STORAGE_KEYS, old), true);
    for (const field of Object.keys(history)) {
      if (Object.hasOwn(old.data, field)) assert.deepEqual(JSON.parse(saved.get(field)), history[field]);
      else assert.equal(saved.has(field), false, `do not mix prior ${field} into the restored records`);
    }
  }
});
