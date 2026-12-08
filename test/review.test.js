const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const {
  REVIEW_FIRST_THRESHOLD,
  REVIEW_REPEAT_STEP,
  REVIEW_MAX_SHOWS,
  getReviewState,
  recordExportForReview,
  setReviewStatus,
} = require('../review.js');
const { CHROME_STORE_REVIEW_URL, FEEDBACK_URL } = require('../site.js');

function makeStorage(data) {
  return {
    async get(key) {
      return structuredClone(key == null ? data : { [key]: data[key] });
    },
    async set(values) {
      Object.assign(data, structuredClone(values));
    },
    async remove(key) {
      delete data[key];
    },
  };
}

test('review prompt triggers at 5th, 20th, and 35th export, and stops after 3 shows', async () => {
  const local = {};
  globalThis.chrome = { storage: { local: makeStorage(local), session: makeStorage({}) } };

  for (let i = 1; i < REVIEW_FIRST_THRESHOLD; i++) {
    const r = await recordExportForReview();
    assert.equal(r.shouldShow, false);
    assert.equal(r.count, i);
  }

  const first = await recordExportForReview();
  assert.equal(first.shouldShow, true);
  assert.equal(first.count, 5);
  assert.equal((await getReviewState()).shownCount, 1);

  for (let i = 6; i < REVIEW_FIRST_THRESHOLD + REVIEW_REPEAT_STEP; i++) {
    const r = await recordExportForReview();
    assert.equal(r.shouldShow, false);
  }

  const second = await recordExportForReview();
  assert.equal(second.shouldShow, true);
  assert.equal(second.count, 20);
  assert.equal((await getReviewState()).shownCount, 2);

  for (let i = 21; i < REVIEW_FIRST_THRESHOLD + REVIEW_REPEAT_STEP * 2; i++) {
    const r = await recordExportForReview();
    assert.equal(r.shouldShow, false);
  }

  const third = await recordExportForReview();
  assert.equal(third.shouldShow, true);
  assert.equal(third.count, 35);
  assert.equal((await getReviewState()).shownCount, REVIEW_MAX_SHOWS);

  for (let i = 0; i < 30; i++) {
    const r = await recordExportForReview();
    assert.equal(r.shouldShow, false);
  }
});

test('setReviewStatus reviewed or dismissed permanently stops future prompts', async () => {
  const local = {};
  globalThis.chrome = { storage: { local: makeStorage(local), session: makeStorage({}) } };

  for (let i = 0; i < 4; i++) await recordExportForReview();
  await setReviewStatus('reviewed');
  const fifth = await recordExportForReview();
  assert.equal(fifth.shouldShow, false);
  assert.equal((await getReviewState()).status, 'reviewed');
});

test('background finish triggers reviewPrompt on 5th export and reviewAction handles URLs', async () => {
  const local = {};
  const session = {
    'job:j1': { srcTabId: 7, format: 'pdf' },
    'job:j2': { srcTabId: 7, format: 'pdf' },
  };
  const createdUrls = [];
  const pushed = [];
  let onMessage;
  const listener = { addListener() {} };

  const chrome = {
    storage: { local: makeStorage(local), session: makeStorage(session) },
    i18n: { getUILanguage: () => 'en' },
    runtime: {
      getManifest: () => ({ version: '2.9.0' }),
      getURL: (p) => 'chrome-extension://test/' + p,
      async setUninstallURL() {},
      onInstalled: listener,
      onMessage: { addListener(fn) { onMessage = fn; } },
    },
    downloads: { onChanged: listener },
    tabs: {
      async create(opts) { createdUrls.push(opts.url); return { id: 99 }; },
      async remove() {},
      async sendMessage(tabId, msg) { pushed.push({ tabId, msg }); },
    },
  };

  const ctx = vm.createContext({
    chrome,
    console,
    URL,
    URLSearchParams,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    Date,
    Map,
  });
  ctx.self = ctx;
  ctx.importScripts = (...files) => {
    for (const f of files) {
      if (f === 'site.js' || f === 'review.js') {
        vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx);
      }
    }
  };
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'background.js'), 'utf8'), ctx);

  // Seed exports=4 so next finish triggers #5
  await chrome.storage.local.set({
    reviewPrompt: { exports: 4, shownCount: 0, nextThreshold: 5, status: 'pending', updatedAt: Date.now() },
  });

  // Cancelled export must not trigger
  await new Promise((resolve) => onMessage({ cmd: 'finish', id: 'j1', ok: true, cancelled: true, format: 'pdf' }, { tab: { id: 8 } }, resolve));
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(pushed.length, 1, `expected 1 push, got ${pushed.length}`);
  assert.equal(pushed[0].msg.reviewPrompt, null);

  // Successful export (#5) triggers reviewPrompt
  await new Promise((resolve) => onMessage({ cmd: 'finish', id: 'j2', ok: true, cancelled: false, format: 'pdf' }, { tab: { id: 8 } }, resolve));
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(pushed.length, 2, `expected 2 pushes, got ${pushed.length}`);
  assert.equal(pushed[1].msg.reviewPrompt.count, 5);

  // reviewAction: reviewed -> opens store reviews URL
  await new Promise((resolve) => onMessage({ cmd: 'reviewAction', action: 'reviewed' }, {}, resolve));
  assert.equal(createdUrls[0], CHROME_STORE_REVIEW_URL);
  assert.equal(local.reviewPrompt.status, 'reviewed');

  // reviewAction: feedback -> opens GitHub issues URL
  await new Promise((resolve) => onMessage({ cmd: 'reviewAction', action: 'feedback' }, {}, resolve));
  assert.equal(createdUrls[1], FEEDBACK_URL);
  assert.equal(local.reviewPrompt.status, 'dismissed');
});

test('all 7 xexport locales include review modal keys with valid placeholders', () => {
  const localesDir = path.join(ROOT, '_locales');
  const expectedKeys = [
    'reviewModalTitle',
    'reviewModalDesc',
    'reviewModalRateBtn',
    'reviewModalFeedbackBtn',
    'reviewModalCountdown',
    'reviewModalClose',
  ];
  const locales = fs.readdirSync(localesDir).filter((d) => fs.statSync(path.join(localesDir, d)).isDirectory());
  assert.equal(locales.length, 7);
  for (const loc of locales) {
    const msgs = JSON.parse(fs.readFileSync(path.join(localesDir, loc, 'messages.json'), 'utf8'));
    for (const k of expectedKeys) {
      assert.ok(msgs[k] && typeof msgs[k].message === 'string' && msgs[k].message.length > 0, `${loc} missing ${k}`);
    }
    assert.ok(msgs.reviewModalTitle.message.includes('$COUNT$'), `${loc} reviewModalTitle missing $COUNT$`);
    assert.ok(msgs.reviewModalCountdown.message.includes('$SEC$'), `${loc} reviewModalCountdown missing $SEC$`);
  }
});
