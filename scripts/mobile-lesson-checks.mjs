import assert from 'node:assert/strict';
import { navigate } from './browser-navigation.mjs';
import { openSetupDetails, selectSentenceMethod } from './browser-disclosures.mjs';
import { settleLearningStorage } from './storage-settlement-checks.mjs';

const wordKey = 'wordflow-active-session-v1';
const sentenceKey = 'wordflow-sentence-active-session-v1';
const card = kind => kind === 'word' ? '.word-card' : '.sentence-study-card';

async function records(page) {
  await settleLearningStorage(page);
  return page.evaluate(() => Object.fromEntries(Object.keys(localStorage)
    .filter(key => key.startsWith('wordflow-')).map(key => [key, localStorage.getItem(key)])));
}

async function enter(page, kind, recall = false) {
  await navigate(page, kind === 'word' ? '单词' : '句子');
  if (recall) await selectSentenceMethod(page, '看中文说英文');
  await page.locator('.setup-start').tap();
  await page.locator(card(kind)).waitFor();
  await settleLearningStorage(page);
}

async function doubleTap(page, button, fraction) {
  const box = await button.boundingBox();
  assert.ok(box);
  const x = box.x + box.width * fraction, y = box.y + box.height / 2;
  await page.touchscreen.tap(x, y);
  await page.touchscreen.tap(x, y);
  await settleLearningStorage(page);
}

async function checkRecall(page) {
  await enter(page, 'sentence', true);
  for (const side of ['primary', 'secondary']) {
    const before = await records(page);
    const original = JSON.parse(before[sentenceKey]);
    await doubleTap(page, page.locator('.reveal-answer'), side === 'primary' ? 0.75 : 0.25);
    assert.equal(await page.locator('.speak-answer').count(), 1);
    assert.deepEqual(await records(page), before, 'a reveal cannot rate or advance');
    await page.waitForTimeout(400);
    await doubleTap(page, page.locator('.learn-actions .' + side + '-action'), 0.5);
    const next = JSON.parse((await records(page))[sentenceKey]);
    assert.equal(next.index, original.index + 1);
    assert.deepEqual(next.ratings, { ...original.ratings, [original.sentenceIds[original.index]]: side === 'primary' ? 'known' : 'difficult' });
    assert.equal(await page.locator('.sentence-english').count(), 0, 'a repeated rating cannot reveal the next answer');
    assert.ok(await page.locator('.sentence-replay').isDisabled());
    await page.waitForTimeout(400);
  }
  assert.equal(await page.evaluate(() => window.lessonAudio.calls.length), 0);
}

async function swipe(page, kind, interrupt = false) {
  const element = page.locator(card(kind));
  if (!interrupt && page.context().browser().browserType().name() === 'chromium') {
    // Drive the browser gesture recognizer so a fling can suppress its next click.
    const box = await element.boundingBox();
    const cdp = await page.context().newCDPSession(page);
    try {
      for (const fraction of [0.76, 0.62, 0.48, 0.34, 0.2]) {
        await cdp.send('Input.dispatchTouchEvent', {
          type: fraction === 0.76 ? 'touchStart' : 'touchMove',
          touchPoints: [{ x: box.x + box.width * fraction, y: box.y + box.height * 0.46, id: 1 }],
        });
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } finally { await cdp.detach(); }
    return;
  }
  // Inject WebKit swipes and a late release across a simulated interruption.
  await element.evaluate((element, interrupt) => {
    const send = (name, x) => {
      const event = new Event(name, { bubbles: true });
      const touches = [{ identifier: 1, clientX: x, clientY: 140 }];
      Object.defineProperties(event, { touches: { value: name === 'touchstart' ? touches : [] }, changedTouches: { value: touches } });
      element.dispatchEvent(event);
    };
    send('touchstart', 285);
    if (interrupt) {
      Object.defineProperty(document, 'hidden', { configurable: true, value: true });
      document.dispatchEvent(new Event('visibilitychange'));
      delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    }
    send('touchend', 50);
    if (interrupt) for (const utterance of [...window.lessonAudio.calls]) utterance.onend?.();
  }, interrupt);
}

async function interruptSwipe(page, kind) {
  const before = await records(page);
  await swipe(page, kind, true);
  assert.deepEqual(await records(page), before, 'a canceled touch must not advance the saved position');
  assert.ok(await page.evaluate(() => window.lessonAudio.current === null), 'no late speech after returning');
}

async function checkControlsAfterSwipe(page, kind) {
  const key = kind === 'word' ? wordKey : sentenceKey;
  const session = async () => JSON.parse((await records(page))[key]);
  const before = await session();
  await swipe(page, kind);
  assert.equal((await session()).index, before.index + 1);
  const count = await page.evaluate(() => window.lessonAudio.calls.length);
  await page.getByRole('button', { name: '慢速播放' }).tap();
  await settleLearningStorage(page);
  const text = await page.locator(kind === 'word' ? '.example-box p' : '.sentence-english').innerText();
  assert.deepEqual(await page.evaluate(start => window.lessonAudio.calls.slice(start).map(item => [item.text, item.rate]), count),
    [[text, kind === 'word' ? 0.72 : 0.68]], 'one tap plays the new card slowly exactly once');
  await swipe(page, kind);
  assert.equal((await session()).index, before.index + 2);
  await page.locator('.sentence-pager button:first-child').tap();
  const after = await session();
  assert.equal(after.index, before.index + 1, 'one tap moves back exactly once');
  assert.deepEqual(after.ratings, before.ratings);
}

async function checkTemporaryLookup(page, latest) {
  const before = await records(page);
  const word = latest === 'sentence';
  await navigate(page, word ? '单词' : '句子');
  await page.locator('.setup-start, .immersive-learning').first().waitFor();
  if (await page.locator('.immersive-learning').isVisible()) {
    await page.getByRole('button', { name: word ? '退出学习并保留进度' : '返回句库设置并保留进度' }).tap();
  }
  await openSetupDetails(page, word ? '.word-find' : '.sentence-find');
  await page.getByRole('searchbox', { name: word ? '搜索词库' : '搜索长短句' }).fill(word ? 'funny' : 'turn off the light');
  await page.locator(word ? '.library-list [data-word-id="1237"]' : '.sentence-result-list [data-sentence-id="1091"]').tap();
  await page.locator(card(word ? 'word' : 'sentence')).waitFor();
  await settleLearningStorage(page);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator(card(latest)).waitFor();
  const after = await records(page);
  for (const key of [wordKey, sentenceKey]) assert.equal(after[key], before[key], 'a temporary lookup cannot replace or prioritize a paused lesson');
}

async function checkResume(page, first) {
  for (const kind of [first, first === 'word' ? 'sentence' : 'word']) {
    await enter(page, kind);
    await page.evaluate(() => { window.lessonAudio.busyOnce = true; });
    await page.locator('.learn-actions .primary-action').tap();
    await page.locator('.speech-warning').filter({ hasText: '暂停其他音频' }).waitFor();
    await settleLearningStorage(page);
    await page.getByRole('button', { name: '慢速播放' }).tap();
    await settleLearningStorage(page);
    assert.equal(await page.locator('.speech-warning').count(), 0);
    const current = await page.evaluate(() => window.lessonAudio.current?.text);
    assert.equal(current, await page.locator(kind === 'word' ? '.example-box p' : '.sentence-english').innerText());
    await interruptSwipe(page, kind);
  }
  const paused = await records(page);
  const word = JSON.parse(paused[wordKey]), sentence = JSON.parse(paused[sentenceKey]);
  assert.equal(word.index, 1);
  assert.equal(sentence.index, 1);
  assert.equal(word.updatedAt < sentence.updatedAt, first === 'word');
  await enter(page, first);
  const english = await page.locator(first === 'word' ? '.example-box p' : '.sentence-english').innerText();
  const expected = [[english, 'en-US'], [english, 'en-US'], [english, 'en-US']];
  if (first === 'sentence') expected.push([await page.locator('.sentence-translation').innerText(), 'zh-CN']);
  const sequence = await page.evaluate(() => {
    const audio = window.lessonAudio, start = audio.calls.length - 1;
    for (let i = 0; i < 5 && audio.current; i++) audio.current.onend();
    return audio.calls.slice(start).map(item => [item.text, item.lang]);
  });
  assert.deepEqual(sequence, expected);
  assert.deepEqual(await records(page), paused);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator(card(first)).waitFor();
  assert.equal(await page.locator(first === 'word' ? '.example-box p' : '.sentence-english').innerText(), english);
  assert.deepEqual(await records(page), paused, 'choosing the visible lesson must not rewrite either timestamp');
  await checkControlsAfterSwipe(page, first);
  await checkTemporaryLookup(page, first);
}

async function checkInterruption(page, kind) {
  await enter(page, kind);
  const before = await records(page);
  const rating = page.locator('.learn-actions .primary-action');
  const box = await rating.boundingBox();
  const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const chromium = page.context().browser().browserType().name() === 'chromium';
  const cdp = chromium ? await page.context().newCDPSession(page) : null;
  try {
    if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
    else await rating.dispatchEvent('pointerdown', { pointerType: 'touch' });
    await page.evaluate(() => {
      const old = window.lessonAudio.current;
      Object.defineProperty(document, 'hidden', { configurable: true, value: true });
      old.onend(); // The last audio callback can precede the visibility event.
      document.dispatchEvent(new Event('visibilitychange'));
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      document.querySelector('.learn-actions .secondary-action').click();
      delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
      old.onstart(); old.onend(); old.onerror({ error: 'interrupted' });
    });
    if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    else await rating.dispatchEvent('click', { detail: 1, clientX: point.x, clientY: point.y });
  } finally { await cdp?.detach(); }
  assert.deepEqual(await records(page), before, 'unlocking cannot complete a rating or move a card');
  assert.equal(await page.evaluate(() => window.lessonAudio.calls.length), 1);
  assert.equal(await page.locator('.phone-stage').getAttribute('data-speech-state'), 'idle');

  const slow = page.getByRole('button', { name: '慢速播放' });
  await slow.tap();
  await settleLearningStorage(page);
  const text = await page.locator(kind === 'word' ? '.example-box p' : '.sentence-english').innerText();
  assert.equal(await page.evaluate(() => window.lessonAudio.current?.text), text);
  await page.evaluate(() => {
    const old = window.lessonAudio.current;
    navigator.mediaDevices.dispatchEvent(new Event('devicechange'));
    navigator.mediaDevices.dispatchEvent(new Event('devicechange'));
    old.onstart(); old.onend(); old.onerror({ error: 'interrupted' });
  });
  await page.locator('.speech-warning').filter({ hasText: '蓝牙耳机' }).waitFor();
  assert.ok(await page.evaluate(() => window.lessonAudio.current === null && window.lessonAudio.calls.length === 2));
  await slow.tap();
  await settleLearningStorage(page);
  assert.equal(await page.evaluate(() => window.lessonAudio.current?.text), text);
  await page.evaluate(() => {
    const old = window.lessonAudio.current;
    document.dispatchEvent(new Event('freeze'));
    document.dispatchEvent(new Event('resume'));
    old.onend();
  });
  assert.deepEqual(await records(page), before);
  assert.ok(await page.evaluate(() => window.lessonAudio.current === null && window.lessonAudio.calls.length === 3));
  await page.locator('.sentence-pager button:last-child').tap();
  const next = JSON.parse((await records(page))[kind === 'word' ? wordKey : sentenceKey]);
  assert.equal(next.index, 1);
  assert.deepEqual(next.ratings, {});
  assert.equal(await page.evaluate(() => window.lessonAudio.current?.text),
    await page.locator(kind === 'word' ? '.example-box p' : '.sentence-english').innerText());
}

export const mobileLessons = ['word', 'sentence', 'recall', 'interrupt-word', 'interrupt-sentence'];
export async function checkMobileLesson(browser, url, scenario, expectedCommit) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
  try {
    await context.addInitScript(() => {
      const audio = window.lessonAudio = { current: null, calls: [] };
      Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: new EventTarget() });
      Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, value: class { constructor(text) { this.text = text; } } });
      Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: {
        getVoices: () => [], cancel() { audio.current = null; }, resume() {}, paused: false,
        speak(item) {
          audio.calls.push(item);
          if (audio.busyOnce) {
            audio.busyOnce = false;
            item.onerror?.({ error: 'audio-busy' });
            return;
          }
          audio.current = item;
          item.onstart?.();
        },
      } });
    });
    const page = await context.newPage(), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.locator('.bottom-nav').waitFor();
    if (scenario === 'recall') await checkRecall(page);
    else if (scenario.startsWith('interrupt-')) await checkInterruption(page, scenario.slice('interrupt-'.length));
    else await checkResume(page, scenario);
    if (expectedCommit) assert.equal(await page.locator('meta[name="english-flow-build"]').getAttribute('content'), expectedCommit);
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
}
