import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const page = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
const styles = await readFile(new URL("../app/globals.css", import.meta.url), "utf8");

test("desktop arrow keys navigate cards safely without intercepting repeats, modifiers, or form inputs", () => {
  assert.match(page, /const cardArrowNavigationActive = hydrated && !hasOpenDialog/);
  assert.match(page, /event\.defaultPrevented \|\| event\.repeat \|\| event\.ctrlKey \|\| event\.metaKey \|\| event\.altKey \|\| event\.shiftKey/);
  assert.match(page, /event\.key !== "ArrowLeft" && event\.key !== "ArrowRight"/);
  assert.match(page, /target\?\.closest\('input, textarea, select, \[contenteditable="true"\]'\)/);
  assert.match(page, /moveCard\(direction\)/);
  assert.match(page, /moveSentence\(direction\)/);
  assert.match(page, /setReviewIndex\(nextIndex\);[\s\S]*?setReviewRevealedWordId\(null\)/);
});

test("cold-start loading view renders a subtle pack progress bar while keeping error states intact", () => {
  assert.match(page, /!storageReadError && !wordDataLoadError && <div className="loading-progress" aria-hidden="true">/);
  assert.match(styles, /\.loading-progress\s*\{[^}]*border-radius:\s*999px/);
  assert.match(styles, /\.loading-progress span\s*\{[^}]*background:\s*#17634f/);
});
