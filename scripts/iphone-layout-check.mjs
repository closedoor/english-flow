import assert from 'node:assert/strict';
import { openSetupDetails, selectSentenceMethod } from './browser-disclosures.mjs';
import { navigate } from './browser-navigation.mjs';
import { settleLearningStorage } from './storage-settlement-checks.mjs';

const viewports = {
  portrait: { width: 440, height: 956, top: 62, bottom: 34, left: 0, right: 0 },
  landscape: { width: 956, height: 440, top: 0, bottom: 21, left: 62, right: 62 },
};

async function geometry(button, frame) {
  const result = await button.evaluate((element, insets) => {
    const bounds = element.getBoundingClientRect();
    const x = bounds.x + bounds.width / 2;
    const y = bounds.y + bounds.height / 2;
    const atCenter = document.elementFromPoint(x, y);
    return {
      x, y, width: bounds.width, height: bounds.height,
      fits: bounds.left >= insets.left && bounds.right <= innerWidth - insets.right
        && bounds.top >= insets.top && bounds.bottom <= innerHeight - insets.bottom,
      hit: element.contains(atCenter),
    };
  }, frame);
  assert.ok(result.fits && result.hit && result.width >= 44 && result.height >= 44,
    'Control must be inside the safe area and directly reachable: ' + JSON.stringify(result));
  return result;
}

export async function verifyIPhoneLayout(browser, url, orientation, expectedCommit) {
  const frame = viewports[orientation];
  const context = await browser.newContext({ viewport: { width: frame.width, height: frame.height },
    deviceScaleFactor: 3, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  try {
    await context.addInitScript(() => {
      Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, value: class {} });
      Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: {
        paused: false, speaking: false, pending: false, getVoices() { return []; }, cancel() {}, resume() {},
        speak(utterance) { queueMicrotask(() => { utterance.onstart?.(); utterance.onend?.(); }); },
      } });
    });
    const page = await context.newPage();
    page.setDefaultTimeout(20_000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const response = await page.goto(url, { waitUntil: 'domcontentloaded' });
    assert.equal(response.status(), 200);
    if (expectedCommit) assert.equal(await page.locator('meta[name="english-flow-build"]').getAttribute('content'), expectedCommit);
    await page.locator('.bottom-nav').waitFor();
    const viewportTag = page.locator('meta[name="viewport"]');
    assert.equal(await viewportTag.count(), 1);
    assert.match(await viewportTag.getAttribute('content'), /(?:^|,\s*)viewport-fit=cover(?:,|$)/);
    await page.addStyleTag({ content: `html {
      --safe-top: ${frame.top}px; --safe-bottom: ${frame.bottom}px;
      --safe-left: ${frame.left}px; --safe-right: ${frame.right}px;
    }` });
    const fitsViewport = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
    const tap = async (button) => {
      const point = await geometry(button, frame);
      await page.touchscreen.tap(point.x, point.y);
      return point;
    };
    assert.ok(await fitsViewport());
    await geometry(page.locator('.bottom-nav button.active'), frame);

    if (orientation === 'portrait') {
      const hero = await page.locator('.home-week').boundingBox();
      assert.ok(hero.y >= frame.top && hero.width >= 392);
      assert.equal(await page.locator('.home-week .week-card [role="img"]').count(), 7);
      await tap(page.locator('.home-word-progress'));
      await openSetupDetails(page, '.word-find');
      const search = page.getByRole('searchbox', { name: '搜索词库' });
      assert.ok(await search.evaluate(input => parseFloat(getComputedStyle(input).fontSize) >= 16));
      await search.fill('hi');
      const result = page.locator('.library-list button').first();
      assert.equal(await result.locator('b').innerText(), 'hi');
      await result.click();
      await page.locator('.word-card').waitFor();
      // Model the space left by browser chrome, without claiming a software keyboard.
      await page.setViewportSize({ width: 440, height: 680 });
      assert.ok(await fitsViewport());
      await tap(page.getByRole('button', { name: '返回词库', exact: true }));
      await search.waitFor();
      assert.equal(await search.inputValue(), 'hi');
      assert.ok(await fitsViewport());
    } else {
      await tap(page.getByRole('button', { name: '单词', exact: true }));
      await tap(page.getByRole('button', { name: '开始学习', exact: true }));
      await page.locator('.word-card').waitFor();
      const stage = await page.locator('.phone-stage').boundingBox();
      assert.ok(stage.width > 600 && stage.x >= frame.left && stage.x + stage.width <= frame.width - frame.right);
      const next = await geometry(page.getByRole('button', { name: '下一张 ›', exact: true }), frame);
      const before = await page.locator('.word-heading h2').innerText();
      const rated = await tap(page.getByRole('button', { name: '我学会了', exact: true }));
      assert.ok(Math.abs(rated.y - next.y) <= 6, 'Short landscape keeps word navigation and rating on the same row');
      await page.waitForFunction(before => document.querySelector('.word-heading h2')?.textContent !== before, before);
      await settleLearningStorage(page);
      assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('wordflow-ngsl-mastered-v1'))), [1]);

      await navigate(page, '句子');
      await selectSentenceMethod(page, '看中文说英文');
      const start = page.getByRole('button', { name: '开始学习句子', exact: true });
      await page.waitForFunction(() => !document.querySelector('.sentence-page .setup-start')?.disabled);
      await page.evaluate(() => window.scrollTo(0, 0));
      await tap(start);
      await page.locator('.speak-prompt').waitFor();
      const reveal = page.getByRole('button', { name: '我说好了，查看英文答案' });
      assert.equal(await page.locator('.speak-answer').count(), 0);
      await tap(reveal);
      await page.locator('.speak-answer').waitFor();
      const replay = await geometry(page.getByRole('button', { name: '播放英文', exact: true }), frame);
      const sentenceRating = await tap(page.getByRole('button', { name: '我学会了', exact: true }));
      assert.ok(Math.abs(sentenceRating.y - replay.y) <= 6, 'The reveal and the new rating stay within thumb reach');
      await page.locator('.speak-answer').waitFor({ state: 'hidden' });
      assert.ok(await fitsViewport());
    }
    assert.deepEqual(errors, []);
    return { orientation, width: frame.width, height: frame.height, dpr: 3, simulatedSafeArea: true };
  } finally {
    await context.close();
  }
}
