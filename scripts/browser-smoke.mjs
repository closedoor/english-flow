import { verifyProtectedCardGestures } from './card-selection-gesture-check.mjs';
import { navigate } from './browser-navigation.mjs';
import { settleLearningStorage } from './storage-settlement-checks.mjs';
import { legacyReadingRecords, verifyReadingRemoval } from './reading-removal-checks.mjs';
import { selectSentenceMethod } from './browser-disclosures.mjs';
import assert from 'node:assert/strict';
import { readFile, mkdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import os from 'node:os';
import path from 'node:path';
if (!process.env.PLAYWRIGHT_MODULE) throw new Error('Set PLAYWRIGHT_MODULE to the installed playwright/index.mjs path; see TESTING.md.');
const playwright = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const origin = process.env.BROWSER_TEST_URL || 'http://127.0.0.1:4173';
if (!['localhost', '127.0.0.1', '[::1]'].includes(new URL(origin).hostname)) throw new Error('Browser fixtures may run only against a local test server, never the live site.');
const evidence = process.env.BROWSER_EVIDENCE_DIR || path.join(os.tmpdir(), 'english-flow-evidence');
const results = [];
const keys = { word: 'wordflow-active-session-v1', mastered: 'wordflow-ngsl-mastered-v1', difficult: 'wordflow-ngsl-difficult-v1', sentence: 'wordflow-sentence-active-session-v1', pattern: 'wordflow-pattern-active-session-v1', reading: 'wordflow-reading-answers-v1' };
await mkdir(evidence, { recursive: true });
async function ready(page) {
  await page.goto(origin, { waitUntil: 'domcontentloaded' });
  await page.locator('.bottom-nav, .quiz-page, .word-card, .sentence-study-card, .pattern-prompt, .speak-prompt').first().waitFor({ timeout: 30000 });
}
const nav = navigate;
async function stored(page, key) {
  await settleLearningStorage(page);
  return page.evaluate(key => JSON.parse(localStorage.getItem(key) || 'null'), key);
}
async function persisted(page, key, predicate) {
  await page.waitForFunction(({key, predicate}) => {
    const value = JSON.parse(localStorage.getItem(key) || 'null');
    return new Function('value', `return (${predicate})(value)`)(value);
  }, { key, predicate: String(predicate) });
  return stored(page, key);
}
function quizSnapshot() {
  return {version:1, kind:'group', updatedAt:Date.now(), path:'frequency', mode:'test', wordIds:[1,2,3], index:2, ratings:{1:'known',2:'known',3:'known'}, stage:'quiz', quizIndex:0, quizAnswer:'', quizFeedback:null, quizResults:[]};
}
for (const engine of ['chromium', 'webkit']) {
  const browser = await playwright[engine].launch({ headless: true });
  async function check(name, run, initial = {}) {
    const context = await browser.newContext({ viewport: {width:320,height:740}, hasTouch:true, acceptDownloads:true });
    await context.addInitScript(values => {
      if (sessionStorage.getItem('english-flow-audit-seeded')) return;
      sessionStorage.setItem('english-flow-audit-seeded', '1');
      for (const [key,value] of Object.entries(values)) localStorage.setItem(key, JSON.stringify(value));
    }, initial);
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    try {
      await run(page, context);
      assert.deepEqual(errors, [], 'Uncaught browser errors');
      results.push({engine,name,status:'PASS'});
      console.log(JSON.stringify(results.at(-1)));
    } catch (error) {
      const detail = {engine,name,status:'FAIL',error:String(error),stack:error.stack,body:(await page.locator('body').innerText().catch(()=>'')).slice(0,3000),pageErrors:errors};
      results.push(detail);
      console.log(JSON.stringify(detail));
      await page.screenshot({path:path.join(evidence, `${engine}-${name}.png`),fullPage:true}).catch(()=>{});
    } finally { await context.close(); }
  }
  await check('all-modules-and-widths', async page => {
    await ready(page);
    assert.equal(await page.title(),'词流英语');
    assert.deepEqual(await page.locator('.bottom-nav button small').allTextContents(), ['首页','单词','句子']);
    for (const width of [320,375,390,480,1280]) {
      await page.setViewportSize({width,height:800});
      for (const label of ['首页','单词','句子','复习','进度']) {
        await nav(page,label);
        await page.locator('.page h1').first().waitFor();
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1), `${label} overflows at ${width}px`);
      }
    }
  });
  await check('word-progress-reload', async page => {
    await ready(page); await nav(page,'单词');

    await page.getByRole('button',{name:/^开始学习(?:句子)?$/,exact:true}).click();
    await page.locator('.word-heading h2').waitFor();
    await page.locator('.learn-actions .secondary-action').click();
    await persisted(page,keys.word,v=>v && Object.keys(v.ratings).length===1);
    await page.waitForTimeout(380);
    await page.locator('.learn-actions .primary-action').click();
    const before = await persisted(page,keys.word,v=>v && Object.keys(v.ratings).length===2);
    const word = await page.locator('.word-heading h2').innerText();
    await page.reload(); await page.locator('.word-heading h2').waitFor();
    assert.equal(await page.locator('.word-heading h2').innerText(),word);
    const after=await stored(page,keys.word);
    assert.deepEqual(after.wordIds,before.wordIds);
    assert.deepEqual(after.ratings,before.ratings);
  });
  await check('quiz-recall-and-resume', async page => {
    await ready(page);
    await page.locator('.quiz-skip').click();
    await persisted(page,keys.word,v=>v?.quizResults?.length===1);
    await page.getByRole('button',{name:'下一题',exact:true}).click();
    await persisted(page,keys.word,v=>v?.quizIndex===1);
    await page.reload(); await page.locator('.quiz-count').waitFor();
    assert.equal(await page.locator('.quiz-count').innerText(),'2/3');
    await page.locator('.quiz-skip').click();
    await page.getByRole('button',{name:'下一题',exact:true}).click();
    await page.locator('.quiz-skip').click();
    await page.getByRole('button',{name:'查看结果',exact:true}).click();
    await page.locator('.result-page').waitFor();
    assert.equal(await page.locator('.result-mistakes button').count(),3);
  }, {[keys.word]:quizSnapshot()});
  await check('quiz-header-no-overlap', async page => {
    await ready(page);
    const boxes = await page.locator('.quiz-page .compact-header').evaluate(header => [...header.children].map(child=>{const r=child.getBoundingClientRect();return {left:r.left,right:r.right,height:r.height,text:child.textContent};}));
    assert.ok(boxes[0].height<=56, `Pause label must not wrap vertically: ${JSON.stringify(boxes)}`);
    assert.ok(boxes[0].right<=boxes[1].left+1,JSON.stringify(boxes));
    assert.ok(boxes[1].right<=boxes[2].left+1,JSON.stringify(boxes));
  }, {[keys.word]:quizSnapshot()});
  const readingHistory = legacyReadingRecords();
  await check('removed-reading-history-backup-reset-and-restore', async page => {
    await ready(page);
    await verifyReadingRemoval(page, readingHistory);
    await page.reload(); await page.locator('.bottom-nav').waitFor();
    await verifyReadingRemoval(page, readingHistory);
    await nav(page,'进度');
    const pending=page.waitForEvent('download');
    await page.getByRole('button',{name:'导出备份',exact:true}).click();
    const download=await pending;
    const backup=JSON.parse(await readFile(await download.path(),'utf8'));
    assert.equal(backup.formatVersion,1);
    for(const [key,value] of Object.entries(readingHistory)) assert.deepEqual(backup.data[key],value);
    // A real reset in this disposable profile makes the subsequent restore
    // observable; restoring the same unchanged records could hide a no-op.
    await page.getByRole('button',{name:'重置',exact:true}).click();
    await page.locator('.reset-confirm').click();
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('wordflow-reading-completed-v1') || '[]').length === 0
      && localStorage.getItem('wordflow-reading-last-v1') === null
      && Object.keys(JSON.parse(localStorage.getItem('wordflow-reading-answers-v1') || '{}')).length === 0);
    await nav(page,'进度');
    await page.locator('input[type=file]').setInputFiles({name:'backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(backup))});
    await page.locator('.restore-dialog').waitFor();
    await page.locator('.restore-confirm').click();
    await page.waitForLoadState('domcontentloaded');
    await page.locator('.bottom-nav').waitFor();
    await verifyReadingRemoval(page, readingHistory);
  }, readingHistory);
  await check('invalid-backup-preserves-progress', async page => {
    await ready(page); await nav(page,'进度');
    await settleLearningStorage(page);
    const before=await page.evaluate(()=>({...localStorage}));
    await page.locator('input[type=file]').setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from('{broken')});
    await page.locator('.backup-notice.error').waitFor();
    assert.equal(await page.locator('.restore-dialog').count(),0);
    assert.deepEqual(await page.evaluate(()=>({...localStorage})),before);
  });
  await check('review-undo', async page => {
    await ready(page); await nav(page,'复习');
    await page.getByRole('button',{name:'生词本',exact:false}).click();
    await page.locator('.review-reveal').click();
    await page.getByRole('button',{name:'这个词已经会了',exact:true}).click();
    await page.locator('.review-undo button').click();
    await page.locator('.review-card h2').waitFor();
    assert.ok((await stored(page,keys.difficult)).includes(1));
  }, {[keys.difficult]:[1]});
  await check('sentence-speaking-reload', async page => {
    await ready(page); await nav(page,'句子');
    await selectSentenceMethod(page,'看中文说英文');
    const start=page.getByRole('button',{name:/开始.*学习|开始.*练习/}).last();
    await start.click();
    await page.locator('.speak-prompt').waitFor();
    assert.equal(await page.locator('.speak-answer').count(),0);
    await page.locator('.reveal-answer').click();
    await page.locator('.speak-answer').waitFor();
    await page.locator('.learn-actions .secondary-action').click();
    const before=await persisted(page,keys.sentence,v=>v && Object.keys(v.ratings).length===1);
    await page.reload(); await page.locator('.speak-prompt').waitFor();
    assert.deepEqual((await stored(page,keys.sentence)).ratings,before.ratings);
    assert.equal(await page.locator('.speak-answer').count(),0);
  });
  await check('pattern-drill-reload', async page => {
    await ready(page);
    await page.locator('.pattern-prompt').waitFor();
    await page.locator('.reveal-answer').click();
    await page.locator('.pattern-answer').waitFor();
    await page.locator('.pattern-drill-pager button').last().click();
    await persisted(page,keys.pattern,v=>v?.drillIndex===1);
    await page.reload(); await page.locator('.pattern-drill-count').waitFor();
    assert.equal((await stored(page,keys.pattern)).drillIndex,1);
    assert.equal(await page.locator('.pattern-answer').count(),0);
  }, {[keys.pattern]:{version:1,updatedAt:Date.now(),category:'all',patternIds:['p01','p02','p03'],index:0,drillIndex:0,ratings:{}}});
  await check('blocked-storage-usable', async (page,context) => {
    await context.addInitScript(()=>{Storage.prototype.setItem=function(){throw new DOMException('Blocked','QuotaExceededError');};});
    await ready(page); await nav(page,'单词');
    await page.locator('.storage-warning').waitFor();
    await page.getByRole('button',{name:/^开始学习(?:句子)?$/,exact:true}).click();
    await page.locator('.word-heading h2').waitFor();
    const beforeWord = await page.locator('.word-heading h2').innerText();
    await page.locator('.learn-actions .secondary-action').click();
    await page.waitForFunction(previous => document.querySelector('.word-heading h2')?.textContent !== previous, beforeWord);
    assert.equal(await page.locator('.storage-warning').isVisible(),true,'Unsaved in-memory study remains usable');
  });
  await check('two-windows-preserve-latest', async (page,context) => {
    await ready(page);
    const other=await context.newPage(); other.setDefaultTimeout(12000); await ready(other);
    await nav(page,'单词');
    await page.getByRole('button',{name:/^开始学习(?:句子)?$/,exact:true}).click();
    await page.locator('.learn-actions .secondary-action').click();
    await other.locator('.sync-dialog').waitFor();
    assert.equal(await other.locator('.sync-dialog').isVisible(),true);
    assert.equal((await stored(page,keys.word)).ratings[1],'difficult');
    await other.close();
  });
  await check(engine === 'chromium' ? 'offline-reload-all-modules' : 'offline-loaded-content-navigation', async (page,context) => {
    await ready(page);
    await nav(page,'句子');
    await page.waitForFunction(()=>performance.getEntriesByType('resource').some(x=>x.name.includes('tatoeba-sentences-1')));
    await nav(page,'首页');
    const activationDeadline = Date.now() + 30000;
    await page.evaluate(async () => {
      let timer;
      try {
        await Promise.race([
          navigator.serviceWorker.ready,
          new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Service Worker readiness timed out')), 30000); }),
        ]);
      } finally { clearTimeout(timer); }
    });
    await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated', null, { timeout: Math.max(1, activationDeadline - Date.now()) });
    assert.equal(await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.active?.state), 'activated', 'The real registration must be activated before reload');
    await page.reload(); await page.locator('.bottom-nav').waitFor();
    await page.waitForFunction(()=>navigator.serviceWorker.controller?.state === 'activated');
    if (engine === 'webkit') {
      // WebKit covers sentence content loaded in this document; reload drops
      // its in-memory packs, so load the selected pack before going offline.
      await nav(page,'句子');
      await page.waitForFunction(()=>!document.querySelector('.sentence-page .setup-start')?.disabled);
      await nav(page,'首页');
    }
    const documentId = await page.evaluate(() => { window.__auditDocumentId = Math.random(); return window.__auditDocumentId; });
    await context.setOffline(true);
    if (engine === 'chromium') {
      await page.reload({waitUntil:'domcontentloaded'});
      await page.locator('.bottom-nav').waitFor({timeout:30000});
      assert.notEqual(await page.evaluate(() => window.__auditDocumentId), documentId, 'Offline test must create a new document');
    }
    await page.locator('.offline-status').waitFor();
    for (const label of ['单词','句子','复习','进度']) {
      await nav(page,label); await page.locator('.page h1').first().waitFor();
    }
    await nav(page,'句子');
    await page.waitForFunction(()=>!document.querySelector('.sentence-page .setup-start')?.disabled);
    await page.getByRole('button',{name:'开始学习句子',exact:true}).click();
    await page.locator('.sentence-study-card').waitFor();
    assert.equal(await page.locator('.sentence-translation').count(),1);
  });
  for (const kind of ['word', 'sentence']) {
    await check(`${kind}-pinch-and-swipe`, async page => {
      await ready(page);
      if (kind === 'word') await nav(page, '单词');
      else await nav(page, '句子');
      await page.getByRole('button', {name:/^开始学习(?:句子)?$/, exact:true}).click();
      const card = page.locator(kind === 'word' ? '.word-card' : '.sentence-study-card');
      const key = kind === 'word' ? keys.word : keys.sentence;
      await card.waitFor();
      assert.ok(await card.evaluate(node => getComputedStyle(node).touchAction.includes('pinch-zoom')), 'Swipe cards must allow native pinch zoom');
      await persisted(page, key, value => value && value.index === 0);
      const gesture = async (multi) => card.evaluate((node, multi) => {
        const touch = (x, identifier) => ({clientX:x, clientY:160, identifier});
        const send = (type,touches,changedTouches) => {
          const event = new Event(type, {bubbles:true});
          Object.defineProperties(event, {touches:{value:touches},changedTouches:{value:changedTouches}});
          node.dispatchEvent(event);
        };
        send('touchstart', [touch(240,1)], []);
        if (multi) send('touchstart', [touch(240,1),touch(60,2)], []);
        send('touchend', multi ? [touch(60,2)] : [], [touch(80,1)]);
        if (multi) send('touchend', [], [touch(60,2)]);
      }, multi);
      await verifyProtectedCardGestures(page,kind);
      await gesture(true);
      await page.waitForTimeout(350);
      assert.equal((await stored(page,key)).index,0, 'Pinch must not navigate');
      assert.deepEqual((await stored(page,key)).ratings,{}, 'Pinch must not rate a card');
      await gesture(false);
      await persisted(page,key,value=>value?.index===1);
      assert.deepEqual((await stored(page,key)).ratings,{}, 'Swipe navigation must not award mastery');
    });
  }
  await browser.close();
}
console.log('BROWSER_SMOKE_SUMMARY',JSON.stringify({passed:results.filter(x=>x.status==='PASS').length,failed:results.filter(x=>x.status==='FAIL').length,total:results.length}));
if (results.some(x=>x.status==='FAIL')) process.exitCode=1;
