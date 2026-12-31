import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const page = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");

test("the three legacy reading fields keep their original keys and hydrate from validated records", () => {
  assert.match(page, /readingCompleted: "wordflow-reading-completed-v1"/);
  assert.match(page, /readingLast: "wordflow-reading-last-v1"/);
  assert.match(page, /readingAnswers: "wordflow-reading-answers-v1"/);
  assert.match(page, /setReadingCompleted\(validReadingCompleted\)/);
  assert.match(page, /setReadingLast\(validReadingLast\)/);
  assert.match(page, /setReadingAnswers\(validReadingAnswers\)/);
});

test("reading records participate in backup, restore and a full progress reset", () => {
  assert.match(page, /BACKUP_OPTIONAL_KEYS[^\n]*STORAGE\.readingCompleted, STORAGE\.readingLast[^\n]*STORAGE\.readingAnswers/);
  const reset = page.split("const resetLearningProgress", 2)[1].split("const addDifficult", 1)[0];
  assert.match(reset, /STORAGE\.readingCompleted/);
  assert.match(reset, /STORAGE\.readingLast/);
  assert.match(reset, /STORAGE\.readingAnswers/);
  assert.match(reset, /setReadingCompleted\(\[\]\)/);
  assert.match(reset, /setReadingLast\(null\)/);
  assert.match(reset, /setReadingAnswers\(\{\}\)/);
  assert.match(page, /和 \{backupItemCount\(pendingBackup, STORAGE\.readingCompleted\)\} 篇已读文章/);
});
