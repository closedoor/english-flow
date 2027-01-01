import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const page = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
const styles = await readFile(new URL("../app/globals.css", import.meta.url), "utf8");

function sourceBetween(startMarker, endMarker) {
  const start = page.indexOf(startMarker);
  const end = page.indexOf(endMarker, start + startMarker.length);
  assert.notEqual(start, -1, `missing source marker: ${startMarker}`);
  assert.notEqual(end, -1, `missing source marker: ${endMarker}`);
  return page.slice(start, end);
}

function openingTagWithClass(region, className) {
  const match = region.match(new RegExp(`<[a-z][^>]*\\bclassName="${className}"[^>]*>`, "i"));
  assert.ok(match, `missing element with class ${className}`);
  return match[0];
}

function assertEnglishElement(region, tagName, expression) {
  const escapedExpression = expression.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = region.match(new RegExp(`<${tagName}\\b[^>]*>\\{${escapedExpression}\\}</${tagName}>`));
  assert.ok(match, `missing <${tagName}> for {${expression}}`);
  assert.match(match[0], /\blang="en"/, `{${expression}} must be marked as English`);
}

test("revealed speaking answers are announced and receive focus", () => {
  const sentenceCards = sourceBetween("const renderSentenceCards", "const renderPatternSetup");
  const patternCards = sourceBetween("const renderPatternCards", "const renderPatternResult");
  const sentenceAnswer = openingTagWithClass(sentenceCards, "speak-answer");
  const patternAnswer = openingTagWithClass(patternCards, "pattern-answer");

  for (const [tag, refName] of [[sentenceAnswer, "sentenceAnswerRef"], [patternAnswer, "patternAnswerRef"]]) {
    assert.match(tag, new RegExp(`\\bref=\\{${refName}\\}`));
    assert.match(tag, /\btabIndex=\{-1\}/);
    assert.match(tag, /\baria-live="polite"/);
    assert.match(tag, /\baria-atomic="true"/);
  }

  assert.match(page, /sentenceAnswerRef\.current\?\.focus\(\{ preventScroll: true \}\)/);
  assert.match(page, /patternAnswerRef\.current\?\.focus\(\{ preventScroll: true \}\)/);
});

test("review cards require recall before revealing answers or ratings", () => {
  const review = sourceBetween("const renderReview", "const renderProgress");
  assert.match(review, /const answerOpen = reviewWord \? reviewRevealedWordId === reviewWord\.id : false/);
  assert.match(review, /answerOpen \? <div[^>]*className="review-answer"/);
  assert.match(review, /显示答案/);
  assert.match(review, /reviewWord && answerOpen && reviewView === "due"/);
  assert.match(review, /setReviewRevealedWordId\(null\)/);
  assert.match(page, /revealReviewAnswer[\s\S]*reviewAnswerRef\.current\?\.focus/);
});

test("view changes are announced and completed sessions move focus to an action", () => {
  const announcement = sourceBetween("const screenAnnouncement", "useEffect(() => {");
  assert.match(page, /className="sr-only" aria-live="polite" aria-atomic="true">\{screenAnnouncement\}/);
  assert.match(page, /resultPrimaryRef\.current\?\.focus\(\{ preventScroll: true \}\)/);
  assert.ok((page.match(/ref=\{resultPrimaryRef\}/g) ?? []).length >= 3);
  assert.match(announcement, /sentenceMode === "speak" \? `句子卡 \$\{safeSentenceIndex \+ 1\}，请根据中文说英文` : `句子卡 \$\{safeSentenceIndex \+ 1\}，\$\{currentSentence\.text\}`/);
});

test("content recovery reloads the document so failed dynamic imports are retried", () => {
  assert.ok((page.match(/onClick=\{\(\) => window\.location\.reload\(\)\}>重新载入页面<\/button>/g) ?? []).length >= 4);
});

test("card swipes ignore touches that begin on interactive controls", () => {
  assert.match(page, /event\.target\.closest\('button, a, input, textarea, select/);
  assert.equal((page.match(/onTouchStart=\{beginCardSwipe\}/g) ?? []).length, 2);
});

test("small-screen dialogs scroll and key actions meet contrast and focus requirements", () => {
  assert.match(styles, /\.install-sheet,\.discard-dialog\{max-height:calc\(100dvh/);
  assert.match(styles, /\.sheet-backdrop\{overflow-y:auto/);
  assert.match(styles, /outline:3px solid #0f6b55/);
  assert.match(styles, /\.primary-action\{background:var\(--green-dark\)/);
});

test("all speech controls expose an unavailable-browser message", () => {
  const shortSpeech = sourceBetween("const playSpeech", "const canReloadForUpdate");
  assert.match(shortSpeech, /if \(!speak\(text, rate\)\)/);
  assert.match(shortSpeech, /setSpeechNotice\(reason => reason \?\? "[^"\n]+"\)/);

  const directSpeechCalls = [...page.matchAll(/\bspeak\(/g)];
  assert.equal(directSpeechCalls.length, 1, "UI speech buttons must use the feedback-aware playSpeech helper");
  const noticeMatch = page.match(/\{speechNotice && <(?:div|p)\b[^>]*>[\s\S]{0,400}?\{speechNotice\}/);
  assert.ok(noticeMatch, "speech failures need a visible message");
  assert.ok(/role="alert"/.test(noticeMatch[0]) || (/role="status"/.test(noticeMatch[0]) && /aria-live="polite"/.test(noticeMatch[0])), "the speech failure message must be announced");
});

test("empty states explain the next useful action without claiming progress that never happened", () => {
  const sentenceSetup = sourceBetween("const renderSentenceSetup", "const renderSentenceCards");
  assert.match(sentenceSetup, /sentenceSavedOnly \? "还没有收藏句子/);
  assert.match(sentenceSetup, /: "没有找到相关句子/);

  const review = sourceBetween("const renderReview", "const renderProgress");
  assert.match(review, /hasWordStudyHistory/);
  assert.match(review, /还没有需要复习的词/);
  assert.match(review, /先学习单词并标记掌握程度/);
  assert.doesNotMatch(review, /reviewView === "due" \? "今天已经复习完了"/);
});

test("English content in mixed-language lists carries an explicit language tag", () => {
  const sentenceSetup = sourceBetween("const renderSentenceSetup", "const renderSentenceCards");
  const patternSetup = sourceBetween("const renderPatternSetup", "const renderPatternCards");
  const learnSetup = sourceBetween("const renderLearnSetup", "const renderCards");
  const review = sourceBetween("const renderReview", "const renderProgress");

  assertEnglishElement(sentenceSetup, "b", "item.text");
  assertEnglishElement(patternSetup, "b", "pattern.template");
  assertEnglishElement(learnSetup, "b", "word.word");
  assertEnglishElement(review, "h2", "reviewWord.word");
});

test("today remains visually distinct after the learner completes it", () => {
  const home = sourceBetween("const renderHome", "const renderLearnSetup");
  const weekStart = home.indexOf('className="week-card"');
  assert.notEqual(weekStart, -1, "missing weekly rhythm grid");
  const week = home.slice(weekStart, weekStart + 1_500);

  assert.doesNotMatch(week, /done \? "done" : today \? "today"/);
  assert.match(week, /done \? "done" : ""/);
  assert.match(week, /today \? "today" : ""/);
  assert.match(week, /aria-label=\{`星期\$\{day\}，\$\{state\}`\}/);
});
