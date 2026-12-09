// Chrome runs this file as a service worker and loads the shared rules here;
// Firefox lists route-rules.js before this file in the manifest.
if (typeof importScripts === "function" && !globalThis.AwayDoomscrollinRouteRules) {
  importScripts("../content/route-rules.js");
}

(function initializeBackground() {
  "use strict";

  const extensionApi = globalThis.browser || globalThis.chrome;
  const rules = globalThis.AwayDoomscrollinRouteRules;
  const platformDefaults = {
    protectInstagram: true,
    protectTikTok: true,
    protectYoutubeShorts: true
  };
  const requiredOrigins = [
    "https://www.instagram.com/*",
    "https://instagram.com/*",
    "https://m.instagram.com/*",
    "https://tiktok.com/*",
    "https://m.tiktok.com/*",
    "https://www.tiktok.com/*",
    "https://www.youtube.com/*",
    "https://m.youtube.com/*"
  ];

  function message(key) {
    return extensionApi.i18n.getMessage(key) || key;
  }

  async function updateActionBadge() {
    const [stored, hasSiteAccess] = await Promise.all([
      extensionApi.storage.local.get(platformDefaults),
      extensionApi.permissions.contains({ origins: requiredOrigins })
    ]);
    const activeCount = Object.keys(platformDefaults)
      .filter((key) => stored[key] === true)
      .length;

    let text;
    let color;
    let title;
    if (!hasSiteAccess) {
      text = "!";
      color = "#c98124";
      title = message("badgePermissionRequired");
    } else if (activeCount === 0) {
      text = "OFF";
      color = "#526174";
      title = message("badgeProtectionOff");
    } else {
      text = "ON";
      color = "#159ba6";
      title = message("badgeProtectionActive").replace("{count}", String(activeCount));
    }

    await Promise.all([
      extensionApi.action.setBadgeText({ text }),
      extensionApi.action.setBadgeBackgroundColor({ color }),
      extensionApi.action.setTitle({ title })
    ]);
  }

  function refreshActionBadge() {
    void updateActionBadge().catch(() => {});
  }

  // The day streak in the menu counts only while all three platforms are
  // protected. Turning any one off ends it (stored as 0); it starts again
  // when all three are on.
  async function syncStreak() {
    const current = await extensionApi.storage.local.get({
      ...platformDefaults,
      protectionStreakStartedAt: 0
    });
    const allOn = Object.keys(platformDefaults).every((key) => current[key] === true);
    const running = Number.isSafeInteger(current.protectionStreakStartedAt) &&
      current.protectionStreakStartedAt > 0;
    if (!allOn && running) {
      await extensionApi.storage.local.set({ protectionStreakStartedAt: 0 });
    } else if (allOn && !running) {
      await extensionApi.storage.local.set({ protectionStreakStartedAt: Date.now() });
    }
  }

  extensionApi.runtime.onInstalled.addListener((details) => {
    refreshActionBadge();
    void syncStreak().catch(() => {});
    if (details.reason !== "install") {
      return;
    }

    void extensionApi.tabs.create({
      url: extensionApi.runtime.getURL("onboarding/onboarding.html")
    });
  });

  extensionApi.runtime.onStartup.addListener(() => {
    refreshActionBadge();
    void syncStreak().catch(() => {});
  });

  // Every stopped feed is recorded here, one after another. Content scripts
  // in several tabs used to read, change and write the counters themselves,
  // so two stops at the same moment could overwrite each other.
  const STAT_KEYS = [
    "interventionCount",
    "instagramInterventionCount",
    "tiktokInterventionCount",
    "youtubeInterventionCount",
    "interventionDaily",
    "recentInterventions"
  ];
  let recordQueue = Promise.resolve();

  function recordIntervention(platform) {
    recordQueue = recordQueue.then(async () => {
      const stored = await extensionApi.storage.local.get(STAT_KEYS);
      await extensionApi.storage.local.set(rules.incrementInterventionCounters(stored, platform));
    }).catch(() => {});
    return recordQueue;
  }

  extensionApi.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!message || message.type !== "away-record-intervention" || !rules ||
      sender?.id !== extensionApi.runtime.id ||
      !["instagram", "tiktok", "youtube"].includes(message.platform)) {
      return false;
    }
    void recordIntervention(message.platform).then(() => sendResponse({ recorded: true }));
    return true;
  });
  extensionApi.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === "local" && Object.keys(platformDefaults).some((key) => changes[key])) {
      refreshActionBadge();
      void syncStreak().catch(() => {});
    }
  });
  extensionApi.permissions.onAdded.addListener(refreshActionBadge);
  extensionApi.permissions.onRemoved.addListener(refreshActionBadge);

  refreshActionBadge();
})();
