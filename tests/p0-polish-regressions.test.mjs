import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const page = (await readFile(new URL("../app/page.tsx", import.meta.url), "utf8")).replace(/\r\n/g, "\n");
const styles = (await readFile(new URL("../app/globals.css", import.meta.url), "utf8")).replace(/\r\n/g, "\n");
const versionNotice = (await readFile(new URL("../app/version-notice.tsx", import.meta.url), "utf8")).replace(/\r\n/g, "\n");

test("version notice respects top safe area and replaces stale autoplay fallback copy", () => {
  assert.doesNotMatch(versionNotice, /NGSL 词卡支持例句自动播放三遍/);
  assert.match(versionNotice, /可手动检查更新，学习记录始终保留在本机/);
  assert.match(styles, /\.app-version-panel\s*\{[^}]*--safe-top,\s*env\(safe-area-inset-top\)/);
  assert.match(styles, /\.app-version-panel\s*\+\s*\.page\s*\{[^}]*padding-top:\s*18px/);
});

test("sentence range summary reveals the active practice method and card load errors support in-page retry", () => {
  const sentenceSetup = page.slice(page.indexOf("  const renderSentenceSetup ="), page.indexOf("  const renderSentenceCards ="));
  assert.match(sentenceSetup, /<b>练习范围<\/b><small>\{sentenceMode === "speak" \? "看中文说英文" : "英文卡片"\} · /);
  const sentenceCards = page.slice(page.indexOf("  const renderSentenceCards ="), page.indexOf("  const renderPatternSetup ="));
  assert.match(sentenceCards, /onClick=\{retrySentenceContent\}>重试加载句子<\/button>/);
  assert.match(sentenceCards, /onClick=\{\(\) => window\.location\.reload\(\)\}>重新载入页面<\/button>/);
});

test("word setup offers explicit resume inside range disclosure when paused on another path", () => {
  const wordSetup = page.slice(page.indexOf("  const renderLearnSetup ="), page.indexOf("  const renderCards ="));
  assert.match(wordSetup, /canResumeOtherWordPath/);
  assert.match(wordSetup, /className="sentence-review-start word-resume-action" onClick=\{resumeWordSession\}>继续上次练习/);
  assert.ok(wordSetup.indexOf("word-resume-action") > wordSetup.indexOf('className="setup-disclosure word-range"'));
  assert.ok(wordSetup.indexOf("word-resume-action") < wordSetup.indexOf('className="setup-disclosure word-find"'));
});

test("word and sentence slow-play buttons use pill geometry and review headings scale for long words", () => {
  const cards = page.slice(page.indexOf("  const renderCards ="), page.indexOf("  const renderQuiz ="));
  const review = page.slice(page.indexOf("  const renderReview ="), page.indexOf("  const renderProgress ="));
  assert.match(cards, /className="round-button word-slow"/);
  assert.match(styles, /\.word-slow,\s*\.sentence-utility-actions\s*>\s*\.sentence-slow\s*\{[^}]*border-radius:\s*999px/);
  assert.match(review, /const longReviewWord = Boolean\(reviewWord && reviewWord\.word\.length > 12\);/);
  assert.match(review, /className=\{longReviewWord \? "long" : ""\}>\{reviewWord\.word\}<\/h2>/);
  assert.match(styles, /\.review-card\s*>\s*h2\s*\{[^}]*clamp\(/);
  assert.match(styles, /@media\s*\(min-width:\s*700px\)\s*\{[\s\S]*?\.bottom-nav\s*\{[^}]*bottom:\s*0/);
});
