// Review prompt frequency & persistence (classic SW module, self.XAEReview).
(function (root) {
  const REVIEW_KEY = 'reviewPrompt';
  const REVIEW_FIRST_THRESHOLD = 5;
  const REVIEW_REPEAT_STEP = 15;
  const REVIEW_MAX_SHOWS = 3;

  let lock = Promise.resolve();

  function withLock(fn) {
    const result = lock.then(fn);
    lock = result.catch(() => {});
    return result;
  }

  function normalizeReviewState(raw) {
    const s = raw && typeof raw === 'object' ? raw : {};
    const exportsCount = Number.isFinite(Number(s.exports)) ? Math.max(0, Math.floor(Number(s.exports))) : 0;
    const shownCount = Number.isFinite(Number(s.shownCount)) ? Math.max(0, Math.floor(Number(s.shownCount))) : 0;
    const nextThreshold = Number.isFinite(Number(s.nextThreshold))
      ? Math.max(REVIEW_FIRST_THRESHOLD, Math.floor(Number(s.nextThreshold)))
      : REVIEW_FIRST_THRESHOLD;
    const status = s.status === 'reviewed' || s.status === 'dismissed' ? s.status : 'pending';
    const updatedAt = Number.isFinite(Number(s.updatedAt)) ? Number(s.updatedAt) : 0;
    return { exports: exportsCount, shownCount, nextThreshold, status, updatedAt };
  }

  async function getReviewState() {
    const got = await chrome.storage.local.get(REVIEW_KEY);
    return normalizeReviewState(got && got[REVIEW_KEY]);
  }

  function recordExportForReview() {
    return withLock(async () => {
      const state = await getReviewState();
      state.exports += 1;
      let shouldShow = false;
      if (
        state.status === 'pending' &&
        state.shownCount < REVIEW_MAX_SHOWS &&
        state.exports >= state.nextThreshold
      ) {
        shouldShow = true;
        state.shownCount += 1;
        state.nextThreshold = state.exports + REVIEW_REPEAT_STEP;
      }
      state.updatedAt = Date.now();
      await chrome.storage.local.set({ [REVIEW_KEY]: state });
      return { shouldShow, count: state.exports, state };
    });
  }

  function setReviewStatus(status) {
    const normalized = status === 'reviewed' ? 'reviewed' : 'dismissed';
    return withLock(async () => {
      const state = await getReviewState();
      state.status = normalized;
      state.updatedAt = Date.now();
      await chrome.storage.local.set({ [REVIEW_KEY]: state });
      return state;
    });
  }

  const api = {
    REVIEW_FIRST_THRESHOLD,
    REVIEW_REPEAT_STEP,
    REVIEW_MAX_SHOWS,
    getReviewState,
    recordExportForReview,
    setReviewStatus,
  };
  root.XAEReview = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
