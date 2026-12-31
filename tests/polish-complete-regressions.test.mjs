import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const page = (await readFile(new URL("../app/page.tsx", import.meta.url), "utf8")).replace(/\r\n/g, "\n");
const styles = (await readFile(new URL("../app/globals.css", import.meta.url), "utf8")).replace(/\r\n/g, "\n");
const speechCheck = (await readFile(new URL("../app/speech-check.tsx", import.meta.url), "utf8")).replace(/\r\n/g, "\n");

test("delayed word-heading focus does not steal focus after learner moves focus or presses a key", () => {
  const ast = ts.createSourceFile("page.tsx", page, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let effectCode;
  function visit(node) {
    if (ts.isCallExpression(node) && node.expression.getText(ast) === "useEffect") {
      const [callback] = node.arguments;
      if (callback?.getText(ast).includes("wordHeadingRef.current?.focus")) effectCode = callback.getText(ast);
    }
    ts.forEachChild(node, visit);
  }
  visit(ast);
  assert.ok(effectCode, "missing wordHeadingRef focus effect");
  const js = ts.transpileModule(`(${effectCode})`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;

  const runCase = ({ moveFocusTo, dispatchEvent }) => {
    const body = { tag: "BODY" };
    const heading = { tag: "H2", focused: false, focus() { this.focused = true; doc.activeElement = this; } };
    const doc = { body, activeElement: body };
    const listeners = new Map();
    let frameCallback = null;
    const win = {
      addEventListener(name, fn) { listeners.set(name, fn); },
      removeEventListener(name, fn) { if (listeners.get(name) === fn) listeners.delete(name); },
      requestAnimationFrame(cb) { frameCallback = cb; return 1; },
      cancelAnimationFrame() { frameCallback = null; },
    };
    const cleanup = vm.runInNewContext(js, {
      hydrated: true, tab: "learn", learnStage: "cards", hasOpenDialog: false,
      document: doc, window: win, wordHeadingRef: { current: heading },
    })();
    if (moveFocusTo) doc.activeElement = moveFocusTo;
    if (dispatchEvent) listeners.get(dispatchEvent)?.();
    frameCallback?.();
    cleanup?.();
    return { headingFocused: heading.focused, activeElement: doc.activeElement, remainingListeners: listeners.size };
  };

  assert.equal(runCase({}).headingFocused, true);
  const button = { tag: "BUTTON" };
  assert.equal(runCase({ moveFocusTo: button }).headingFocused, false);
  assert.equal(runCase({ moveFocusTo: button }).activeElement, button);
  assert.equal(runCase({ dispatchEvent: "keydown" }).headingFocused, false);
  assert.equal(runCase({ dispatchEvent: "pointerdown" }).headingFocused, false);
  assert.equal(runCase({}).remainingListeners, 0);
});

test("card arrow navigation binds keydown listener only when active instead of churning on every render", () => {
  assert.match(page, /const cardArrowHandlerRef = useRef<\(event: KeyboardEvent\) => void>/);
  assert.match(page, /document\.addEventListener\("keydown", handleCardArrows\);\n\s*return \(\) => document\.removeEventListener\("keydown", handleCardArrows\);\n\s*\}, \[cardArrowNavigationActive\]\);/);
});

test("targeted speech playback attributes isolate active audio buttons without wrong-button pulsing", () => {
  assert.match(page, /data-speech-state=\{speechPlaybackState\} data-speech-target=\{activeSpeechTarget \?\? ""\}/);
  assert.match(page, /playSpeech\(current\.word, 0\.82, "word"\)/);
  assert.match(page, /playSpeech\(current\.example, \.72, "word-slow"\)/);
  assert.match(page, /playSpeech\(currentSentence\.text, \.68, "sentence-slow"\)/);
  assert.match(page, /playSpeech\(currentSentence\.text, \.76, "sentence"\)/);
  assert.match(page, /playSpeech\(reviewWord\.word, 0\.82, "review-word"\)/);
  assert.match(styles, /\.phone-stage\[data-speech-target="word"\] \.immersive-learning \.example-box button\.is-speaking/);
  assert.match(styles, /\.phone-stage\[data-speech-state="playing"\]\[data-speech-target="word"\] \.immersive-learning \.sound-button/);
  assert.match(styles, /\.phone-stage\[data-speech-state="playing"\]\[data-speech-target="sentence-slow"\] \.sentence-learn-page \.sentence-utility-actions > \.sentence-slow/);
  assert.match(styles, /\.phone-stage\[data-speech-state="playing"\]\[data-speech-target=""\] \.mini-example-sound/);
});

test("home progress tracks remain visibly lit for small non-zero progress and word search announces counts politely", () => {
  assert.match(page, /minWidth: wordPercent > 0 \? 6 : 0/);
  assert.match(page, /minWidth: sentencePercent > 0 \? 6 : 0/);
  assert.match(page, /className="library-note" role="status" aria-live="polite" aria-atomic="true"/);
});

test("sentence purple theming, SVG icons, and contrast/typography hierarchy stay cohesive across all screens", () => {
  assert.match(page, /className="page result-page sentence-result-page"/);
  assert.match(page, /className=\{`nav-\$\{item\.id\}/);
  assert.match(speechCheck, /className="summary-chevron"/);
  assert.match(styles, /\.bottom-nav button\.nav-sentences\.active\s*\{[^}]*background:\s*#ede9f9;[^}]*color:\s*#463b78/);
  assert.match(styles, /\.sentence-result-page \.primary-action\s*\{[^}]*background:\s*#514687/);
  assert.match(styles, /\.records-page \.setup-details > summary::after\s*\{\s*content:\s*none;\s*\}/);
  assert.match(styles, /\.speech-check-status > p:first-child\s*\{[^}]*font-size:\s*\.875rem/);
  assert.match(styles, /\.speech-check-status \.speech-check-meta\s*\{[^}]*font-size:\s*\.75rem/);
  assert.match(styles, /\.source-card \.sentence-source\s*\{[^}]*display:\s*block/);
  assert.match(styles, /\.secondary-action\s*\{[^}]*color:\s*#3f4e60/);
  assert.match(styles, /\.sentence-summary small\s*\{[^}]*color:\s*#526071/);
  assert.match(styles, /\.simple-header \.eyebrow\s*\{[^}]*letter-spacing:\s*\.03em/);
});
