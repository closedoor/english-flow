import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const page = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
const speechCheck = await readFile(new URL("../app/speech-check.tsx", import.meta.url), "utf8");
const styles = await readFile(new URL("../app/globals.css", import.meta.url), "utf8");

test("review and wordbook revealed answers include an accessible example speaker button", () => {
  const review = page.slice(page.indexOf("const renderReview"), page.indexOf("const renderProgress"));
  assert.match(review, /className="mini-example-sound" aria-label="播放例句" onClick=\{\(\) => playSpeech\(reviewWord\.example\)\}/);
  assert.match(styles, /\.mini-example-sound\s*\{[^}]*width:\s*44px;[^}]*height:\s*44px/);
});

test("word and sentence search boxes offer accessible 44px clear controls and memoized lookups", () => {
  assert.match(page, /aria-label="清空词库搜索"/);
  assert.match(page, /aria-label="清空句子搜索"/);
  assert.match(page, /const wordbookWords = useMemo\(/);
  assert.match(page, /const sentenceSelectionStats = useMemo\(/);
  assert.match(page, /const sentenceSavedSet = useMemo\(/);
  assert.match(styles, /\.search-clear\s*\{[^}]*width:\s*44px;[^}]*height:\s*44px/);
});

test("speech check clearly separates primary sample triggers from secondary fallback actions", () => {
  assert.match(speechCheck, /className="speech-check-actions speech-check-primary"/);
  assert.match(speechCheck, /className="speech-check-actions speech-check-secondary"/);
  assert.match(speechCheck, /className=\{`speech-check-status is-\$\{result\.phase\}`\}/);
  assert.match(styles, /\.speech-check \.speech-check-primary button\s*\{[^}]*background:\s*var\(--green-dark\)/);
  assert.match(styles, /\.speech-check \.speech-check-secondary button\s*\{[^}]*background:\s*#fff/);
});

test("immersive cards reflect speech playback state cleanly without adding text chrome", () => {
  assert.match(page, /sentence-replay\$\{sentenceMode === "bilingual" \|\| sentenceTranslationOpen \? \(speechPlaybackState === "playing" \? " is-speaking"/);
  assert.match(page, /className=\{speechPlaybackState === "playing" \? "is-speaking" : speechPlaybackState === "loading" \? "is-loading" : undefined\} onClick=\{\(\) => playSpeech\(current\.example\)\}/);
  assert.match(styles, /@media\s*\(prefers-reduced-motion:\s*no-preference\)\s*\{[\s\S]*?ef-speak-ring/);
});
