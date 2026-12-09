// Stand-in for the browser extension API, used only to draw the store
// screenshots. The extension pages run unchanged on top of it, filled with the
// fixed sample data below, at a fixed moment (Sunday 13 December 2026, 21:50).
// Nothing here ships with the extension.
(function demoStub() {
  "use strict";

  const params = new URLSearchParams(location.search);
  const lang = params.get("lang") === "en" ? "en" : "tr";
  const tabUrl = params.get("tab") || "https://www.youtube.com/";
  const openPage = params.get("page");

  // A fixed clock, so "today", "this week" and the streak never drift.
  const fixedNow = new Date(2026, 11, 13, 21, 50).getTime();
  const RealDate = Date;
  window.Date = class extends RealDate {
    constructor(...args) {
      super(...(args.length ? args : [fixedNow]));
    }

    static now() {
      return fixedNow;
    }
  };

  const at = (day, hour, minute) => new RealDate(2026, 11, day, hour, minute).getTime();
  const day = (instagram, tiktok, youtube, hours) => ({ instagram, tiktok, youtube, hours });
  const store = {
    protectInstagram: true,
    instagramProtectionMode: "strict",
    protectTikTok: true,
    tiktokProtectionMode: "strict",
    protectYoutubeShorts: true,
    youtubeProtectionMode: "balanced",
    popupLanguage: lang,
    interventionCount: 214,
    instagramInterventionCount: 96,
    tiktokInterventionCount: 58,
    youtubeInterventionCount: 60,
    protectionStreakStartedAt: at(2, 9, 30),
    interventionDaily: {
      "2026-12-01": day(2, 1, 1, { 22: 3, 13: 1 }),
      "2026-12-02": day(3, 1, 0, { 21: 2, 9: 2 }),
      "2026-12-03": day(1, 2, 2, { 22: 3, 18: 2 }),
      "2026-12-04": day(4, 0, 1, { 23: 3, 20: 2 }),
      "2026-12-05": day(2, 1, 1, { 21: 4 }),
      "2026-12-06": day(3, 2, 2, { 22: 5, 15: 2 }),
      "2026-12-07": day(3, 1, 1, { 21: 3, 8: 2 }),
      "2026-12-08": day(1, 1, 1, { 19: 2, 22: 1 }),
      "2026-12-09": day(4, 2, 1, { 21: 4, 23: 3 }),
      "2026-12-10": day(1, 0, 1, { 20: 2 }),
      "2026-12-11": day(2, 1, 1, { 22: 3, 13: 1 }),
      "2026-12-12": day(4, 2, 2, { 21: 5, 23: 3 }),
      "2026-12-13": day(3, 2, 1, { 21: 3, 20: 2, 18: 1 })
    },
    recentInterventions: [
      { platform: "instagram", at: at(13, 21, 42) },
      { platform: "youtube", at: at(13, 21, 15) },
      { platform: "tiktok", at: at(13, 20, 58) },
      { platform: "instagram", at: at(12, 23, 10) },
      { platform: "tiktok", at: at(12, 21, 33) }
    ]
  };

  const request = new XMLHttpRequest();
  request.open("GET", `/src/common/_locales/${lang}/messages.json`, false);
  request.send();
  const messages = JSON.parse(request.responseText);

  const listeners = [];
  const pick = (keys) => {
    if (keys == null) return { ...store };
    if (typeof keys === "string") keys = [keys];
    if (Array.isArray(keys)) return Object.fromEntries(keys.filter((key) => key in store).map((key) => [key, store[key]]));
    return Object.fromEntries(Object.entries(keys).map(([key, fallback]) => [key, key in store ? store[key] : fallback]));
  };

  window.chrome = {
    runtime: {
      id: "store-screenshots",
      getManifest: () => ({ version: "1.0.0" }),
      getURL: (path) => `/src/common/${path}`,
      lastError: null
    },
    i18n: {
      getUILanguage: () => lang,
      getMessage: (key) => messages[key]?.message || ""
    },
    storage: {
      local: {
        get: async (keys) => pick(keys),
        set: async (values) => {
          const changes = {};
          for (const [key, value] of Object.entries(values)) {
            changes[key] = { oldValue: store[key], newValue: value };
            store[key] = value;
          }
          listeners.forEach((listener) => listener(changes, "local"));
        },
        remove: async () => {}
      },
      onChanged: { addListener: (listener) => listeners.push(listener) }
    },
    permissions: { contains: async () => true, request: async () => true },
    tabs: {
      query: async () => [{ id: 1, url: tabUrl }],
      sendMessage: async () => ({ alive: true }),
      reload: async () => {}
    }
  };

  // Opens a menu page (and, for Platforms, the tab of the open site's
  // platform) as a click on the navigation would.
  if (openPage) {
    window.addEventListener("load", () => {
      setTimeout(() => {
        document.querySelector(`[data-page-target="${openPage}"]`)?.click();
      }, 80);
    });
  }
})();
