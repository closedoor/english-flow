import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const page = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
const styles = await readFile(new URL("../app/globals.css", import.meta.url), "utf8");

test("primary navigation, home, and card controls render crisp inline SVG icons", () => {
  assert.match(page, /className="ui-icon nav-icon"/);
  assert.match(page, /className="ui-icon speaker-icon"/);
  assert.match(page, /className="ui-icon star-icon"/);
  assert.match(page, /className="ui-icon chevron-icon"/);
  assert.match(page, /className="ui-icon search-icon"/);
  assert.match(page, /className="ui-icon empty-check-icon"/);
  assert.match(page, /home-review-entry\$\{dueWords\.length \? " has-due" : ""\}/);
});

test("sentence pages apply unified purple tokens while keeping accessible contrast", () => {
  assert.match(styles, /\.sentence-page \.practice-methods button\.selected\s*\{[^}]*border-color:\s*#6b5ca8/);
  assert.match(styles, /\.sentence-page \.sentence-categories button\.selected,\s*\.sentence-page \.sentence-summary > button\.selected\s*\{[^}]*background:\s*#f2eef9/);
  assert.match(styles, /\.sentence-page \.sentence-review-start,[\s\S]*?color:\s*#463b78/);
  assert.match(styles, /\.setup-page\.simple-setup \.avatar-button\s*\{[^}]*background:\s*#17634f/);
});

test("tactile motion and safe-area polish respect reduced motion and horizontal insets", () => {
  assert.match(styles, /@media\s*\(prefers-reduced-motion:\s*no-preference\)\s*\{[\s\S]*?ef-card-settle/);
  assert.doesNotMatch(styles, /ef-card-fade/);
  assert.match(styles, /\.immersive-learning \.word-heading small\s*\{[^}]*color:\s*#465a54/);
  assert.match(styles, /\.page\s*\{[^}]*padding-inline:\s*max\(20px,\s*var\(--safe-left/);
  assert.match(styles, /\.phone-stage:not\(\.is-immersive\) \.status-toast-stack\s*\{[^}]*bottom:\s*calc\(86px/);
});
