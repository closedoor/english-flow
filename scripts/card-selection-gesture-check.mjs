import assert from 'node:assert/strict';
import { settleLearningStorage } from './storage-settlement-checks.mjs';

// Real DOM text ranges and event bubbling; touch sequences are injected, so this
// does not certify native iOS selection handles, the system menu or pinch zoom.
export async function verifyProtectedCardGestures(page, kind) {
  const word = kind === 'word';
  const card = page.locator(word ? '.word-card' : '.sentence-study-card');
  const content = word ? '.word-heading h2' : '.sentence-english';
  const key = word ? 'wordflow-active-session-v1' : 'wordflow-sentence-active-session-v1';
  await settleLearningStorage(page);
  const saved = await page.evaluate(key=>localStorage.getItem(key), key);
  assert.ok(saved, 'The lesson must be active');
  const text = await card.locator(content).innerText();
  for (const gesture of ['selected-before', 'selection-appears', 'second-finger-outside']) {
    await card.evaluate((card, {content, gesture}) => {
      const target = card.querySelector(content), selection = window.getSelection();
      const select = () => { const range = document.createRange(); range.selectNodeContents(target); selection.removeAllRanges(); selection.addRange(range); };
      const touch = (identifier, clientX) => ({identifier, clientX, clientY:140});
      const send = (node, type, touches, changedTouches) => {
        const event = new Event(type, {bubbles:true});
        Object.defineProperties(event, { touches:{value:touches}, changedTouches:{value:changedTouches} });
        node.dispatchEvent(event);
      };
      const first = touch(1, 210), last = touch(1, 80), second = touch(2, 230);
      selection.removeAllRanges();
      if (gesture === 'selected-before') select();
      send(target, 'touchstart', [first], [first]);
      if (gesture === 'selection-appears') select();
      if (gesture === 'second-finger-outside') {
        const toolbar = document.querySelector('.compact-header');
        send(toolbar, 'touchstart', [first,second], [second]);
        send(toolbar, 'touchend', [first], [second]);
      }
      send(target, 'touchend', [], [last]);
    }, {content, gesture});
    await settleLearningStorage(page);
    assert.equal(await card.locator(content).innerText(), text, gesture);
    assert.equal(await page.evaluate(key=>localStorage.getItem(key),key), saved, gesture);
    if (gesture !== 'second-finger-outside') assert.equal(await page.evaluate(()=>window.getSelection().toString()),text,gesture);
  }
}
