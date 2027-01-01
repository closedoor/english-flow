import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { navigate } from './browser-navigation.mjs';
import { settleLearningStorage } from './storage-settlement-checks.mjs';

const keys = {
  word: 'wordflow-active-session-v1',
  sentence: 'wordflow-sentence-active-session-v1',
  mastered: 'wordflow-ngsl-mastered-v1',
  history: 'wordflow-reading-answers-v1',
};

export const startupCases = ['optional-apis', 'denied-locks', 'truncated-records'];

// Inject only into a disposable profile. Storage, UI actions, downloads and
// page reloads are real; browser policy, damaged JSON and voice access are simulated.
export async function checkStartupAccess(browser, url, scenario, expectedCommit) {
  assert.ok(startupCases.includes(scenario));
  const damaged = scenario === 'truncated-records';
  const word = { version: 1, continuous: true, kind: 'group', path: 'frequency', mode: 'free', stage: 'cards',
    updatedAt: Date.now() - 60_000, wordIds: [1, 2, 3], index: 1, ratings: { 1: 'known' },
    quizIndex: 0, quizAnswer: '', quizFeedback: null, quizResults: [] };
  const initial = {
    [keys.word]: JSON.stringify(word), [keys.history]: '{"r3":2}',
    [keys.mastered]: damaged ? '[1,3,' : '[1,3]',
    ...(damaged ? { [keys.sentence]: '{"version":1,' } : {}),
  };
  const context = await browser.newContext({
    viewport: { width: 375, height: 812 }, hasTouch: true, serviceWorkers: 'block', acceptDownloads: true,
    storageState: { cookies: [], origins: [{ origin: new URL(url).origin,
      localStorage: Object.entries(initial).map(([name, value]) => ({ name, value })) }] },
  });
  try {
    await context.addInitScript(mode => {
      const deny = (target, name) => Object.defineProperty(target, name, {
        configurable: true, get() { throw new DOMException('Simulated access denial', 'SecurityError'); },
      });
      Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => false });
      Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: {
        getVoices: () => [], cancel() {}, resume() {}, speak(u) { u.onstart?.(); },
      } });
      if (mode === 'optional-apis') {
        deny(window, 'caches');
        deny(navigator, 'serviceWorker');
        deny(window, 'SpeechSynthesisUtterance');
      } else {
        Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, value: class {} });
      }
      if (mode === 'denied-locks') deny(navigator, 'locks');
    }, scenario);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const raw = key => page.evaluate(key => localStorage.getItem(key), key);
    const checkRaw = async () => {
      for (const key of [keys.mastered, keys.sentence, keys.history]) {
        assert.equal(await raw(key), initial[key] ?? null, key);
      }
    };
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    if (expectedCommit) assert.equal(await page.locator('meta[name="english-flow-build"]').getAttribute('content'), expectedCommit);
    if (scenario === 'denied-locks') {
      await page.getByText('学习记录暂时无法读取', { exact: true }).waitFor();
      assert.equal(await raw(keys.word), initial[keys.word]);
      await checkRaw();
      await page.evaluate(() => { delete navigator.locks; });
      await page.getByRole('button', { name: '重试读取记录' }).click();
    }
    const heading = page.locator('.word-heading h2');
    await heading.waitFor();
    await settleLearningStorage(page);
    assert.equal(await heading.innerText(), 'be');
    assert.deepEqual(JSON.parse(await raw(keys.word)), word);
    await checkRaw();
    if (scenario === 'optional-apis') await page.locator('.offline-cache-warning').waitFor();
    if (damaged) await page.getByText('部分学习记录无法读取', { exact: true }).waitFor();
    await page.getByRole('button', { name: '我学会了', exact: true }).click();
    await settleLearningStorage(page);
    const advanced = JSON.parse(await raw(keys.word));
    assert.equal(advanced.index, 2);
    assert.deepEqual(advanced.ratings, { 1: 'known', 2: 'known' });
    if (damaged) {
      await checkRaw();
      const pending = page.waitForEvent('download');
      await page.locator('.storage-rescue-export').click();
      const backup = JSON.parse(await readFile(await (await pending).path(), 'utf8'));
      assert.equal(backup.formatVersion, 1);
      assert.equal(Object.keys(backup.data).length, 19);
      assert.deepEqual(backup.data[keys.mastered], [2]);
      assert.deepEqual(backup.data[keys.word], advanced);
      assert.deepEqual(backup.data[keys.history], { r3: 2 });
      assert.equal(backup.data[keys.sentence], null);
      await navigate(page, '进度');
      backup.data[keys.mastered] = [1, 2, 3];
      const choose = () => page.locator('input[type="file"]').setInputFiles({
        name: 'synthetic-restore.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)),
      });
      await choose();
      await page.locator('.restore-dialog').getByRole('button', { name: '取消' }).click();
      await checkRaw();
      await choose();
      await Promise.all([page.waitForEvent('domcontentloaded'), page.locator('.restore-confirm').click()]);
      await heading.waitFor();
      await settleLearningStorage(page);
      assert.equal(await page.locator('.storage-warning').count(), 0);
      assert.deepEqual(JSON.parse(await raw(keys.word)), advanced);
      assert.equal(await raw(keys.sentence), null);
    }
    assert.deepEqual(JSON.parse(await raw(keys.mastered)), damaged ? [1, 2, 3] : [1, 3, 2]);
    assert.equal(await raw(keys.history), initial[keys.history]);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}
