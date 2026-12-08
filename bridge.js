// 隔离世界的中继。MAIN world 里的 extract.js 没有 chrome.* API，
// 所以走 window.postMessage 把请求转给后台，再把结果转回页面。

// 扩展被重新加载 / 更新后，仍留在已打开标签页里的旧内容脚本会「上下文失效」：
// chrome.runtime 变成 undefined，或调用时抛 "Extension context invalidated"。
// 这种状态下什么都做不了，只能提示用户刷新页面。
const alive = () => {
  try { return !!(chrome && chrome.runtime && chrome.runtime.id); } catch (e) { return false; }
};

const reply = (payload) => window.postMessage(Object.assign({ __xae: 'result' }, payload), '*');

function t(key, ...subs) {
  if (!alive()) return '';
  try {
    if (!chrome.i18n || !chrome.i18n.getMessage) return key;
    const msg = subs.length
      ? chrome.i18n.getMessage(key, subs.map((s) => String(s)))
      : chrome.i18n.getMessage(key);
    if (msg) return msg;
  } catch (_) {}
  return key;
}

function uiLang() {
  if (!alive()) return 'en';
  try {
    return (chrome.i18n && chrome.i18n.getUILanguage && chrome.i18n.getUILanguage()) || 'en';
  } catch (_) {
    return 'en';
  }
}

function isPageDark() {
  if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
    return true;
  }
  try {
    const bg = getComputedStyle(document.body).backgroundColor || '';
    const m = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    if (m) {
      const lum = 0.2126 * Number(m[1]) + 0.7152 * Number(m[2]) + 0.0722 * Number(m[3]);
      if (lum < 128) return true;
    }
  } catch (_) {}
  return false;
}

function sendReviewAction(action) {
  if (!alive()) return;
  try {
    chrome.runtime.sendMessage({ cmd: 'reviewAction', action });
  } catch (_) {}
}

function showReviewModal(info) {
  if (!info || !document.body) return;
  const old = document.getElementById('xae-review-modal');
  if (old) old.remove();

  const overlay = document.createElement('div');
  overlay.id = 'xae-review-modal';
  overlay.className = 'xae-review' + (isPageDark() ? ' xae-review--dark' : '');
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-labelledby', 'xae-review-title');
  if (String(uiLang()).toLowerCase().startsWith('ar')) {
    overlay.setAttribute('dir', 'rtl');
  }

  const card = document.createElement('div');
  card.className = 'xae-review__card';

  const head = document.createElement('div');
  head.className = 'xae-review__head';

  const stars = document.createElement('div');
  stars.className = 'xae-review__stars';
  stars.setAttribute('aria-hidden', 'true');
  const starPath = 'M12 2.5l2.93 5.94 6.56.95-4.74 4.62 1.12 6.53L12 17.46l-5.87 3.08 1.12-6.53L2.51 9.39l6.56-.95L12 2.5z';
  for (let i = 0; i < 5; i++) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '18');
    svg.setAttribute('height', '18');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', starPath);
    svg.appendChild(path);
    stars.appendChild(svg);
  }

  const headRight = document.createElement('div');
  headRight.className = 'xae-review__head-right';

  let leftSec = 10;
  let paused = false;
  const timerEl = document.createElement('span');
  timerEl.className = 'xae-review__timer';
  timerEl.textContent = t('reviewModalCountdown', leftSec);

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'xae-review__close';
  closeBtn.title = t('reviewModalClose');
  closeBtn.setAttribute('aria-label', t('reviewModalClose'));
  closeBtn.textContent = '×';

  headRight.appendChild(timerEl);
  headRight.appendChild(closeBtn);
  head.appendChild(stars);
  head.appendChild(headRight);

  const title = document.createElement('h3');
  title.id = 'xae-review-title';
  title.className = 'xae-review__title';
  title.textContent = t('reviewModalTitle', info.count || 5);

  const desc = document.createElement('p');
  desc.className = 'xae-review__desc';
  desc.textContent = t('reviewModalDesc');

  const ctaBtn = document.createElement('button');
  ctaBtn.type = 'button';
  ctaBtn.className = 'xae-review__cta';
  ctaBtn.textContent = t('reviewModalRateBtn');

  const footer = document.createElement('div');
  footer.className = 'xae-review__footer';

  const feedbackBtn = document.createElement('button');
  feedbackBtn.type = 'button';
  feedbackBtn.className = 'xae-review__link';
  feedbackBtn.textContent = t('reviewModalFeedbackBtn');

  footer.appendChild(feedbackBtn);

  card.appendChild(head);
  card.appendChild(title);
  card.appendChild(desc);
  card.appendChild(ctaBtn);
  card.appendChild(footer);
  overlay.appendChild(card);

  let tickId = 0;
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    clearInterval(tickId);
    document.removeEventListener('keydown', onKey, true);
    overlay.remove();
  };
  const onKey = (e) => {
    if (e.key === 'Escape') close();
  };
  document.addEventListener('keydown', onKey, true);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) close();
  });
  closeBtn.addEventListener('click', close);
  card.addEventListener('mouseenter', () => {
    paused = true;
  });
  card.addEventListener('mouseleave', () => {
    paused = false;
  });

  ctaBtn.addEventListener('click', () => {
    close();
    sendReviewAction('reviewed');
  });
  feedbackBtn.addEventListener('click', () => {
    close();
    sendReviewAction('feedback');
  });

  tickId = setInterval(() => {
    if (paused || closed) return;
    leftSec = Math.max(0, leftSec - 1);
    timerEl.textContent = t('reviewModalCountdown', leftSec);
    if (leftSec <= 0) close();
  }, 1000);

  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.classList.add('xae-review--in'));
}

// Grok 页上 grok.js 最新报来的状态。后台轮询时原样交回去。
let grokStatus = null;
const grokFail = (error) => window.postMessage({ __xae: 'grokResult', ok: false, error }, '*');

window.addEventListener('message', (e) => {
  if (e.source !== window || !e.data) return;

  if (e.data.__xae === 'grokStatus') {
    const prev = grokStatus;
    grokStatus = e.data.status || null;
    // 状态变了就敲一下后台：service worker 被回收过的话，这条消息会把它拉起来接着轮询
    const sig = (s) => s ? s.state + ':' + (s.note || '') : '';
    if (sig(prev) !== sig(grokStatus) && alive()) {
      try { chrome.runtime.sendMessage({ cmd: 'grokWake' }, () => void chrome.runtime.lastError); } catch (err) {}
    }
    return;
  }

  if (e.data.__xae === 'grokReq') {
    if (!alive()) { grokFail('扩展已更新，请刷新本页后重试 (extension reloaded — refresh this tab)'); return; }
    try {
      chrome.runtime.sendMessage(
        { cmd: 'grok', prompt: e.data.prompt, title: e.data.title, lang: e.data.lang },
        () => { if (chrome.runtime.lastError) { /* 结果走 grokPush 推送，这里不用管 */ } }
      );
    } catch (err) {
      grokFail((err && err.message) || String(err));
    }
    return;
  }

  if (e.data.__xae === 'openOptions') {
    if (alive()) { try { chrome.runtime.sendMessage({ cmd: 'openOptions' }); } catch (err) {} }
    return;
  }

  if (e.data.__xae === 'openGuide') {
    if (alive()) { try { chrome.runtime.sendMessage({ cmd: 'openGuide' }); } catch (err) {} }
    return;
  }

  if (e.data.__xae !== 'export') return;
  const { format, doc, md, title, meta } = e.data;

  if (!alive()) {
    // 桥接层已失效：不发 alive，直接回失败，让页面侧退回本地下载。
    // 这条提示会原样显示给用户，所以必须说清楚「怎么办」——它最常见的触发场景
    // 是开发/更新扩展后没刷新旧标签页，表现正是「PDF 导不出来，只掉一个 HTML」。
    reply({ ok: false, error: '扩展已更新，请刷新本页后重试 (extension reloaded — refresh this tab)', format });
    return;
  }

  // 即时握手：告诉页面「扩展后台在，别急着退回本地导出」。
  // 长文的渲染 + 内联 + printToPDF 要十几秒，页面侧的 2.5s 兜底
  // 不能等它跑完才确认。
  window.postMessage({ __xae: 'alive' }, '*');

  try {
    chrome.runtime.sendMessage({ cmd: 'export', format, doc, md, title, meta }, (resp) => {
      const err = chrome.runtime.lastError;
      // 回执也可能是后台主动推过来的（见下面的 push 分支）。两条路只会走一条：
      // 后台还攥着这个回调就原路返回，回调丢了才改推送。
      if (err && !resp) {
        // worker 被回收，回调被丢弃。这里不当失败处理——推送那条路还在，
        // 真出事有页面侧的静默超时兜底。
        return;
      }
      reply({
        ok: !!(resp && resp.ok),
        cancelled: !!(resp && resp.cancelled),
        error: (err && err.message) || (resp && resp.error),
        guideUrl: (resp && resp.guideUrl) || '',
        archived: !!(resp && resp.archived),
        blocks: resp && resp.blocks,
        webViewLink: (resp && resp.webViewLink) || '',
        fileId: (resp && resp.fileId) || '',
        filename: (resp && resp.filename) || '',
        format,
      });
      if (resp && resp.reviewPrompt) showReviewModal(resp.reviewPrompt);
    });
  } catch (err) {
    reply({ ok: false, error: (err && err.message) || String(err), format });
  }
});

// 后台主动推过来的消息：工具栏点击、导出进度、以及回调丢失时的最终回执
try {
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!msg) return;
    // ---- Grok 页（后台开的那个标签）----
    if (msg.cmd === 'grokPing') {
      sendResponse({ path: location.pathname, main: document.documentElement.getAttribute('data-xae-grok') === '1' });
      return;
    }
    if (msg.cmd === 'grokDrive') {
      grokStatus = { state: 'queued' };
      window.postMessage({ __xae: 'grokDrive', prompt: msg.prompt }, '*');
      sendResponse({ ok: true });
      return;
    }
    if (msg.cmd === 'grokPoll') {
      // 顺手让 grok.js 检查一轮；它的回报留给下一次轮询取
      window.postMessage({ __xae: 'grokTick' }, '*');
      sendResponse(grokStatus || { state: 'unknown' });
      return;
    }
    // ---- 发起页 ----
    if (msg.cmd === 'grokPush') {
      if (msg.progress !== undefined) window.postMessage({ __xae: 'grokProgress', text: msg.progress }, '*');
      else window.postMessage({ __xae: 'grokResult', ok: !!msg.ok, error: msg.error }, '*');
      return;
    }
    if (msg.cmd === 'runExport') {
      window.postMessage({ __xae: 'run', mode: msg.mode || 'pdf' }, '*');
      return;
    }
    if (msg.cmd !== 'push') return;
    if (msg.progress !== undefined) {
      window.postMessage({ __xae: 'progress', text: msg.progress }, '*');
      return;
    }
    reply({
      ok: !!msg.ok,
      cancelled: !!msg.cancelled,
      error: msg.error,
      guideUrl: msg.guideUrl || '',
      archived: !!msg.archived,
      webViewLink: msg.webViewLink || '',
      fileId: msg.fileId || '',
      filename: msg.filename || '',
      format: msg.format,
    });
    if (msg && msg.reviewPrompt) showReviewModal(msg.reviewPrompt);
  });
} catch (e) {}
