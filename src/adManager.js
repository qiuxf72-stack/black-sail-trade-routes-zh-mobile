export const AD_CONFIG = Object.freeze({
  rewardedReviveUnitId: '1080951',
  rewardedBountyUnitId: '1080953',
  interstitialUnitId: '1080955',
  interstitialCooldownMs: 120000,
  adTimeoutMs: 10000,
});

const failure = reason => ({ ok: false, rewarded: false, reason });
const incomplete = () => ({ ok: true, rewarded: false, reason: 'incomplete' });
// 清理或声音回调失败，不应影响广告结算。
function safely(call) { try { Promise.resolve(call()).catch(() => {}); } catch {} }

export function createAdManager() {
  const host = globalThis.window;
  const storageKey = 'blackSailInterstitialAt';
  let lastInterstitialAt = 0, cancel = null, destroyed = false;
  try { lastInterstitialAt = Number(host.sessionStorage.getItem(storageKey)) || 0; } catch {}
  function stamp(time) {
    lastInterstitialAt = time;
    safely(() => host.sessionStorage.setItem(storageKey, String(time)));
  }
  const debug = Object.freeze({
    getStats: () => ({ busy: !!cancel, lastInterstitialAt }),
    resetCooldown: () => stamp(0),
    setTestMode: mode => { if (host) host.__AD_TEST_MODE__ = mode; },
  });
  if (host) host.__AD_MANAGER__ = debug;

  async function run(kind, { onPauseAudio, onResumeAudio } = {}) {
    const interstitial = kind === 'interstitial';
    if (destroyed || cancel) return failure(destroyed ? 'destroyed' : 'busy');
    if (interstitial && lastInterstitialAt && Date.now() - lastInterstitialAt < AD_CONFIG.interstitialCooldownMs)
      return { ok: false, skipped: true, reason: 'cooldown' };
    let ad, timer, mockTimer, done = false, showing = false, paused = false, stamped = false;
    let loaded, closed, failed;
    function shown() { if (interstitial && !stamped) { stamped = true; stamp(Date.now()); } }
    function pause() { paused = true; safely(() => onPauseAudio?.()); }
    try {
      return await new Promise(resolve => {
        function finish(result) { if (!done) { done = true; resolve(result); } }
        cancel = () => finish(failure('destroyed'));
        const timeout = (ms = AD_CONFIG.adTimeoutMs) => {
          clearTimeout(timer); timer = setTimeout(() => finish(failure('timeout')), ms);
        };
        const mode = host && ('__AD_TEST_MODE__' in host ? host.__AD_TEST_MODE__ : new URLSearchParams(host.location?.search).get('adtest'));
        if (['ok', '1', 'cancel', 'fail'].includes(mode)) {
          pause(); mockTimer = setTimeout(() => {
            if (mode === 'fail') return finish({ ...failure('no_fill'), mock: true });
            shown(); finish({ ...(interstitial ? { ok: true, shown: true } : mode === 'cancel' ? incomplete() : { ok: true, rewarded: true }), mock: true });
          }, 200); return;
        }
        const tap = host?.tap;
        if (!tap) return finish(failure('unavailable'));
        const adUnitId = interstitial ? AD_CONFIG.interstitialUnitId : kind === 'revive' ? AD_CONFIG.rewardedReviveUnitId : AD_CONFIG.rewardedBountyUnitId;
        if (interstitial) ad = tap.createInterstitialAd({ adUnitId });
        else {
          try { ad = tap.createRewardedVideoAd({ adUnitId, multiton: true }); }
          catch { ad = tap.createRewardedVideoAd({ adUnitId }); }
        }
        failed = () => finish(failure('no_fill'));
        closed = res => {
          if (done || !showing) return;
          shown(); finish(interstitial ? { ok: true, shown: true } : res && res.isEnded === true ? { ok: true, rewarded: true } : incomplete());
        };
        loaded = () => {
          if (done || showing) return;
          showing = true; pause(); timeout();
          try {
            const result = ad.show();
            if (result?.then) result.then(() => {
              if (!done) { shown(); timeout(180000); } // 播放不占用加载时限；防止宿主遗漏关闭通知。
            }, failed);
          } catch { failed(); }
        };
        ad.onClose(closed); ad.onError(failed); timeout(); ad.onLoad?.(loaded);
        const result = ad.load();
        if (result?.then) result.then(loaded, failed);
      });
    } catch { return failure('unavailable'); }
    finally {
      done = true; clearTimeout(timer); clearTimeout(mockTimer);
      safely(() => ad?.offLoad?.(loaded)); safely(() => ad?.offClose?.(closed));
      safely(() => ad?.offError?.(failed)); safely(() => ad?.destroy?.());
      if (paused) safely(() => onResumeAudio?.());
      cancel = null;
    }
  }
  return {
    showRewarded: (kind, hooks) => ['revive', 'bounty'].includes(kind) ? run(kind, hooks) : Promise.resolve(failure('invalid_unit')),
    showInterstitial: hooks => run('interstitial', hooks),
    destroy() { destroyed = true; cancel?.(); if (host?.__AD_MANAGER__ === debug) delete host.__AD_MANAGER__; },
  };
}
