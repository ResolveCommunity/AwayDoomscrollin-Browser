(function initializePopup() {
  "use strict";

  const extensionApi = globalThis.browser || globalThis.chrome;
  const popupMessages = globalThis.AwayDoomscrollinPopupMessages || {};
  let selectedLanguage = "en";
  const defaults = {
    protectInstagram: true,
    instagramProtectionMode: "strict",
    protectTikTok: true,
    tiktokProtectionMode: "strict",
    protectYoutubeShorts: true,
    youtubeProtectionMode: "strict",
    interventionCount: 0,
    instagramInterventionCount: 0,
    tiktokInterventionCount: 0,
    youtubeInterventionCount: 0
  };
  const legacyInstagramSettingKeys = [
    "protectHomeFeed",
    "protectReels",
    "protectInstagramPosts"
  ];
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

  function browserLanguage() {
    return extensionApi.i18n.getUILanguage().toLowerCase().startsWith("tr") ? "tr" : "en";
  }

  function message(key) {
    return popupMessages[selectedLanguage]?.[key] || extensionApi.i18n.getMessage(key) || key;
  }

  function uiLanguage() {
    return selectedLanguage;
  }

  function applyTranslations() {
    document.documentElement.lang = uiLanguage();
    document.querySelectorAll("[data-i18n]").forEach((element) => {
      const translated = message(element.dataset.i18n);
      if (translated) {
        element.textContent = translated;
      }
    });
    document.querySelectorAll("[data-i18n-aria-label]").forEach((element) => {
      element.setAttribute("aria-label", message(element.dataset.i18nAriaLabel));
    });

    // Links keep their visible text as their name; the line under each one
    // is attached as its description in the HTML.
    const language = uiLanguage();
    const websiteLink = document.querySelector("[data-website-link]");
    if (websiteLink) {
      websiteLink.href = `https://awaydoomscrollin.com/${language}/`;
    }
    const communityLink = document.querySelector("[data-community-link]");
    if (communityLink) {
      communityLink.href = `https://resolvecommunity.com/${language}/`;
    }
    const privacyLink = document.querySelector("[data-privacy-link]");
    if (privacyLink) {
      privacyLink.href = language === "tr"
        ? "https://awaydoomscrollin.com/tr/gizlilik/"
        : "https://awaydoomscrollin.com/en/privacy/";
    }

    const version = extensionApi.runtime.getManifest().version;
    document.querySelectorAll("[data-version]").forEach((element) => {
      element.textContent = version;
    });
  }

  function normalizeCount(value) {
    return Number.isSafeInteger(value) && value >= 0 ? value : 0;
  }

  function normalizeStoredSettings(stored) {
    const legacyInstagramValues = legacyInstagramSettingKeys
      .map((key) => stored[key])
      .filter((setting) => typeof setting === "boolean");
    const protectInstagram = typeof stored.protectInstagram === "boolean"
      ? stored.protectInstagram
      : legacyInstagramValues.length > 0
        ? legacyInstagramValues.every(Boolean)
        : defaults.protectInstagram;

    return {
      protectInstagram,
      popupLanguage: stored.popupLanguage === "tr" || stored.popupLanguage === "en"
        ? stored.popupLanguage
        : browserLanguage(),
      instagramProtectionMode: stored.instagramProtectionMode === "balanced"
        ? "balanced"
        : defaults.instagramProtectionMode,
      protectTikTok: typeof stored.protectTikTok === "boolean" ? stored.protectTikTok : defaults.protectTikTok,
      tiktokProtectionMode: stored.tiktokProtectionMode === "balanced"
        ? "balanced"
        : defaults.tiktokProtectionMode,
      protectYoutubeShorts: typeof stored.protectYoutubeShorts === "boolean"
        ? stored.protectYoutubeShorts
        : defaults.protectYoutubeShorts,
      youtubeProtectionMode: stored.youtubeProtectionMode === "balanced"
        ? "balanced"
        : defaults.youtubeProtectionMode,
      interventionCount: normalizeCount(stored.interventionCount),
      instagramInterventionCount: normalizeCount(stored.instagramInterventionCount),
      tiktokInterventionCount: normalizeCount(stored.tiktokInterventionCount),
      youtubeInterventionCount: normalizeCount(stored.youtubeInterventionCount),
      interventionDaily: stored.interventionDaily && typeof stored.interventionDaily === "object"
        ? stored.interventionDaily
        : {},
      protectionStreakStartedAt: normalizeCount(stored.protectionStreakStartedAt),
      recentInterventions: Array.isArray(stored.recentInterventions) ? stored.recentInterventions : []
    };
  }

  async function loadSettings() {
    const stored = await extensionApi.storage.local.get(null);
    const normalized = normalizeStoredSettings(stored);
    const legacyKeys = legacyInstagramSettingKeys.filter((key) =>
      Object.prototype.hasOwnProperty.call(stored, key)
    );

    if (typeof stored.protectInstagram !== "boolean") {
      await extensionApi.storage.local.set({ protectInstagram: normalized.protectInstagram });
    }
    if (stored.instagramProtectionMode !== "strict" && stored.instagramProtectionMode !== "balanced") {
      await extensionApi.storage.local.set({
        instagramProtectionMode: normalized.instagramProtectionMode
      });
    }
    if (stored.tiktokProtectionMode !== "strict" && stored.tiktokProtectionMode !== "balanced") {
      await extensionApi.storage.local.set({
        tiktokProtectionMode: normalized.tiktokProtectionMode
      });
    }
    if (stored.youtubeProtectionMode !== "strict" && stored.youtubeProtectionMode !== "balanced") {
      await extensionApi.storage.local.set({
        youtubeProtectionMode: normalized.youtubeProtectionMode
      });
    }
    if (legacyKeys.length > 0) {
      await extensionApi.storage.local.remove(legacyKeys);
    }
    return normalized;
  }

  // One timer for the message strip, so a second message is not cut short by
  // the first one's timer, and no message stays on screen for good.
  let statusTimer = 0;

  function flashStatus(text, duration) {
    const status = document.getElementById("save-status");
    window.clearTimeout(statusTimer);
    status.textContent = text;
    statusTimer = window.setTimeout(() => {
      status.textContent = "";
    }, duration);
  }

// Copies text to the clipboard; falls back to a hidden field where the
  // Clipboard API is not available.
  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      const field = document.createElement("textarea");
      field.value = text;
      field.setAttribute("readonly", "");
      field.style.position = "fixed";
      field.style.opacity = "0";
      document.body.append(field);
      field.select();
      const copied = document.execCommand("copy");
      field.remove();
      return copied;
    }
  }

  function showSavedStatus() {
    flashStatus(message("savedStatus"), 1200);
  }

  function showStatus(messageKey) {
    flashStatus(message(messageKey), 4000);
  }

  const STAT_PLATFORMS = ["instagram", "tiktok", "youtube"];
  const DAY_MS = 24 * 60 * 60 * 1000;
  // Analytics opens on This week: Home already shows today.
  let statisticsPeriod = "week";

  function localDayKey(date) {
    const pad = (value) => String(value).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  function startOfDay(date) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
  }

  // Monday to Sunday of the week that contains `date`, as in the Android app.
  function currentWeekDays(now) {
    const monday = startOfDay(now);
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    return Array.from({ length: 7 }, (_, index) => {
      const day = new Date(monday);
      day.setDate(monday.getDate() + index);
      return day;
    });
  }

  function dailyEntry(values, day) {
    const entry = values.interventionDaily?.[localDayKey(day)];
    return entry && typeof entry === "object" ? entry : null;
  }

  function periodEntries(values, period, now) {
    if (period === "today") {
      return [dailyEntry(values, now)].filter(Boolean);
    }
    // This month, as in the Android app: from the 1st to today. Daily counts
    // are kept for 35 days, so the whole month is always there.
    if (period === "month") {
      return Array.from({ length: now.getDate() }, (_, index) =>
        new Date(now.getFullYear(), now.getMonth(), index + 1))
        .map((day) => dailyEntry(values, day))
        .filter(Boolean);
    }
    if (period === "week") {
      return currentWeekDays(now)
        .filter((day) => day <= now)
        .map((day) => dailyEntry(values, day))
        .filter(Boolean);
    }
    return Object.values(values.interventionDaily || {}).filter((entry) => entry && typeof entry === "object");
  }

  function sumEntries(entries) {
    const counts = { total: 0, instagram: 0, tiktok: 0, youtube: 0 };
    for (const entry of entries) {
      for (const platform of STAT_PLATFORMS) {
        counts[platform] += normalizeCount(entry[platform]);
      }
    }
    counts.total = counts.instagram + counts.tiktok + counts.youtube;
    return counts;
  }

  // Each platform's share in whole percent, adding up to exactly 100: the
  // points lost to rounding go to the largest remainders (2/3/3 of 8 reads
  // 25/37/38, not 25/38/38).
  function wholePercentages(counts) {
    const sum = STAT_PLATFORMS.reduce((total, platform) => total + counts[platform], 0);
    const result = Object.fromEntries(STAT_PLATFORMS.map((platform) => [platform, 0]));
    if (sum <= 0) return result;
    const exact = STAT_PLATFORMS.map((platform) => ({ platform, value: (counts[platform] / sum) * 100 }));
    for (const item of exact) result[item.platform] = Math.floor(item.value);
    let left = 100 - Object.values(result).reduce((total, value) => total + value, 0);
    for (const item of [...exact].sort((a, b) => (b.value % 1) - (a.value % 1))) {
      if (left <= 0) break;
      result[item.platform] += 1;
      left -= 1;
    }
    return result;
  }

  function periodCounts(values, period, now) {
    if (period === "all") {
      return {
        total: normalizeCount(values.interventionCount),
        instagram: normalizeCount(values.instagramInterventionCount),
        tiktok: normalizeCount(values.tiktokInterventionCount),
        youtube: normalizeCount(values.youtubeInterventionCount)
      };
    }
    return sumEntries(periodEntries(values, period, now));
  }

  // The hour with the most blocks; on a tie, the earlier hour, as in the
  // Android app. Null when nothing was blocked.
  function busiestHour(entries) {
    const hours = new Array(24).fill(0);
    for (const entry of entries) {
      for (const [hour, count] of Object.entries(entry.hours || {})) {
        const index = Number(hour);
        if (index >= 0 && index <= 23) hours[index] += normalizeCount(count);
      }
    }
    const peak = Math.max(...hours);
    return peak > 0 ? { hour: hours.indexOf(peak), count: peak } : null;
  }

  function hourRangeText(hour) {
    const pad = (value) => String(value).padStart(2, "0");
    return `${pad(hour)}:00–${pad((hour + 1) % 24)}:00`;
  }

  function renderWeekChart(values, now) {
    const chart = document.getElementById("week-chart");
    const text = document.getElementById("week-chart-text");
    if (!chart) return;
    const locale = uiLanguage() === "tr" ? "tr-TR" : "en-GB";
    const days = currentWeekDays(now).map((day) => {
      const entry = dailyEntry(values, day) || {};
      const parts = STAT_PLATFORMS.map((platform) => normalizeCount(entry[platform]));
      return { day, parts, total: parts.reduce((sum, value) => sum + value, 0) };
    });
    const peak = Math.max(1, ...days.map((item) => item.total));
    const todayKey = localDayKey(now);
    chart.replaceChildren(...days.map(({ day, parts, total }) => {
      const column = document.createElement("div");
      column.className = "week-day";
      if (localDayKey(day) === todayKey) column.classList.add("is-today");
      if (day > now) column.classList.add("is-future");
      const count = document.createElement("span");
      count.className = "week-count";
      // Past days with nothing stopped say 0; days still to come stay blank.
      count.textContent = day <= now ? String(total) : "";
      if (total === 0) column.classList.add("is-zero");
      const bar = document.createElement("div");
      bar.className = "week-bar";
      STAT_PLATFORMS.forEach((platform, index) => {
        if (parts[index] <= 0) return;
        const segment = document.createElement("span");
        segment.className = `split-${platform}`;
        segment.style.height = `${(parts[index] / peak) * 100}%`;
        bar.append(segment);
      });
      const label = document.createElement("small");
      label.textContent = day.toLocaleDateString(locale, { weekday: "short" }).replace(".", "");
      column.append(count, bar, label);
      return column;
    }));
    // The chart is drawn for the eye; screen readers get the same as a list.
    if (text) {
      text.replaceChildren(...days.filter(({ day }) => day <= now).map(({ day, total }) => {
        const item = document.createElement("li");
        item.textContent = `${day.toLocaleDateString(locale, { weekday: "long" })}: ${total}`;
        return item;
      }));
    }
  }

  const PLATFORM_LABELS = { instagram: "Instagram", tiktok: "TikTok", youtube: "YouTube" };

  // "Today 22:14", "Yesterday 09:03", "Tuesday 18:40", "21 Nov 14:03", as in
  // the Android app.
  function recentTimeLabel(at, now) {
    const when = new Date(at);
    const locale = uiLanguage() === "tr" ? "tr-TR" : "en-GB";
    const time = when.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", hour12: false });
    const daysAgo = Math.round((startOfDay(now) - startOfDay(when)) / DAY_MS);
    if (daysAgo <= 0) return message("timeTodayAt").replace("{time}", time);
    if (daysAgo === 1) return message("timeYesterdayAt").replace("{time}", time);
    const day = daysAgo < 7
      ? when.toLocaleDateString(locale, { weekday: "long" })
      : when.toLocaleDateString(locale, { day: "numeric", month: "short" }).replace(".", "");
    return message("timeDayAt")
      .replace("{day}", day.charAt(0).toLocaleUpperCase(locale) + day.slice(1))
      .replace("{time}", time);
  }

  // Home: one number for today, one line for today's busiest hour, then the
  // last stops. Before anything was ever stopped, a single sentence instead.
  function renderSummary(values, now) {
    const today = periodCounts(values, "today", now);
    const count = document.getElementById("today-count");
    if (!count) return;
    const recent = (values.recentInterventions || [])
      .filter((item) => item && PLATFORM_LABELS[item.platform] && Number.isSafeInteger(item.at))
      .slice(0, 4);
    const nothingYet = today.total === 0 && recent.length === 0;
    document.getElementById("recent-section").hidden = recent.length === 0;
    document.getElementById("home-empty").hidden = !nothingYet;

    count.textContent = String(today.total);
    document.getElementById("today-note").textContent =
      message(today.total === 1 ? "periodNoteTodayOne" : "periodNoteToday");

    // Home is about today: today's busiest hour, as soon as anything was
    // stopped today.
    const peak = busiestHour(periodEntries(values, "today", now));
    const showPeak = Boolean(peak) && today.total > 0;
    document.getElementById("today-peak").hidden = !showPeak;
    if (showPeak) {
      document.getElementById("today-peak-label").textContent = message("peakLabelToday");
      document.getElementById("today-peak-hour").textContent = hourRangeText(peak.hour);
    }

    const list = document.getElementById("recent-blocks");
    list.replaceChildren(...recent.map((item) => {
      const row = document.createElement("li");
      const icon = document.createElement("img");
      icon.src = `../icons/platform-${item.platform}.svg`;
      icon.alt = "";
      icon.width = 20;
      icon.height = 20;
      const name = document.createElement("span");
      name.textContent = PLATFORM_LABELS[item.platform];
      const time = document.createElement("time");
      time.dateTime = new Date(item.at).toISOString();
      time.textContent = recentTimeLabel(item.at, now);
      row.append(icon, name, time);
      return row;
    }));
  }

  function renderStatistics(values) {
    const now = new Date();
    renderSummary(values, now);
    const counts = periodCounts(values, statisticsPeriod, now);
    document.getElementById("intervention-count").textContent = String(counts.total);
    const note = document.getElementById("statistics-period-note");
    if (note) {
      const noteKey = statisticsPeriod === "today"
        ? "periodNoteToday"
        : statisticsPeriod === "week"
          ? "periodNoteWeek"
          : statisticsPeriod === "month" ? "periodNoteMonth" : "periodNoteAll";
      note.textContent = message(counts.total === 1 ? `${noteKey}One` : noteKey);
    }
    for (const tab of document.querySelectorAll("[data-period]")) {
      const selected = tab.dataset.period === statisticsPeriod;
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
      if (selected) {
        document.getElementById("statistics-panel")?.setAttribute("aria-labelledby", tab.id);
      }
    }

    const percentages = wholePercentages(counts);
    for (const platform of STAT_PLATFORMS) {
      document.querySelector(`[data-stat-value="${platform}"]`).textContent = String(counts[platform]);
      document.querySelector(`[data-stat-percent="${platform}"]`).textContent = `${percentages[platform]}%`;
    }

    // The Monday-to-Sunday chart belongs to This week only.
    const weekChart = document.getElementById("week-chart");
    weekChart.hidden = statisticsPeriod !== "week";
    renderWeekChart(values, now);
    // Hours are kept for 35 days only, so "All time" says what it covers.
    document.getElementById("busiest-hour-label").textContent =
      message(statisticsPeriod === "all" ? "busiestHourRecentLabel" : "busiestHourLabel");
    const peak = busiestHour(periodEntries(values, statisticsPeriod, now));
    document.getElementById("busiest-hour").textContent =
      peak ? hourRangeText(peak.hour) : message("busiestHourNone");
  }


  const PLATFORM_HOSTS = {
    instagram: ["instagram.com", "www.instagram.com", "m.instagram.com"],
    tiktok: ["tiktok.com", "www.tiktok.com", "m.tiktok.com"],
    youtube: ["youtube.com", "www.youtube.com", "m.youtube.com"]
  };
  const PLATFORM_SETTINGS = {
    instagram: "protectInstagram",
    tiktok: "protectTikTok",
    youtube: "protectYoutubeShorts"
  };
  let currentTabPlatform = null;
  let currentTabId = null;
  let onCurrentTabPlatform = () => {};

  // Finds the open tab's platform, without showing it: Platforms opens on
  // that platform, and a tab opened before an install or update is offered a
  // reload. The browser reveals a tab's address only for the supported sites
  // this extension may access. Nothing is stored.
  async function renderCurrentTab(values) {
    const reload = document.getElementById("reload-notice");
    if (!extensionApi.tabs?.query) {
      return;
    }
    let platform = null;
    let tabId = null;
    try {
      const [tab] = await extensionApi.tabs.query({ active: true, currentWindow: true });
      const hostname = tab?.url ? new URL(tab.url).hostname.toLowerCase() : "";
      platform = Object.keys(PLATFORM_HOSTS).find((key) => PLATFORM_HOSTS[key].includes(hostname)) || null;
      tabId = Number.isInteger(tab?.id) ? tab.id : null;
    } catch {
      platform = null;
    }
    const firstPlatform = !currentTabPlatform && platform;
    currentTabPlatform = platform;
    currentTabId = tabId;
    if (!platform) {
      if (reload) reload.hidden = true;
      return;
    }
    const enabled = values[PLATFORM_SETTINGS[platform]] === true;
    // A tab opened before the extension was installed or updated has no
    // protection running until it is reloaded.
    if (reload && enabled && tabId !== null && extensionApi.tabs.sendMessage) {
      let running = false;
      try {
        const reply = await extensionApi.tabs.sendMessage(tabId, { type: "away-ping" });
        running = Boolean(reply?.alive);
      } catch {
        running = false;
      }
      reload.hidden = running;
    } else if (reload) {
      reload.hidden = true;
    }
    if (firstPlatform) {
      onCurrentTabPlatform(platform);
    }
  }

  function renderInstagramMode(mode, protectionEnabled) {
    const normalizedMode = mode === "balanced" ? "balanced" : "strict";
    const selector = document.querySelector("[data-instagram-mode-selector]");
    if (selector) {
      selector.disabled = !protectionEnabled;
    }
    for (const input of document.querySelectorAll("[data-instagram-mode]")) {
      input.checked = input.value === normalizedMode;
    }
  }

  function renderTikTokMode(mode, protectionEnabled) {
    const normalizedMode = mode === "balanced" ? "balanced" : "strict";
    const selector = document.querySelector("[data-tiktok-mode-selector]");
    if (selector) {
      selector.disabled = !protectionEnabled;
    }
    for (const input of document.querySelectorAll("[data-tiktok-mode]")) {
      input.checked = input.value === normalizedMode;
    }
  }

  function renderYouTubeMode(mode, protectionEnabled) {
    const normalizedMode = mode === "balanced" ? "balanced" : "strict";
    const selector = document.querySelector("[data-youtube-mode-selector]");
    if (selector) {
      selector.disabled = !protectionEnabled;
    }
    for (const input of document.querySelectorAll("[data-youtube-mode]")) {
      input.checked = input.value === normalizedMode;
    }
  }

  function renderLanguageSelector() {
    for (const button of document.querySelectorAll("[data-popup-language]")) {
      const selected = button.dataset.popupLanguage === selectedLanguage;
      button.classList.toggle("is-active", selected);
      button.setAttribute("aria-pressed", String(selected));
    }
  }

  async function broadcastInstagramMode(mode) {
    if (!extensionApi.tabs?.query || !extensionApi.tabs?.sendMessage) {
      return;
    }
    try {
      const tabs = await extensionApi.tabs.query({ active: true, currentWindow: true });
      const activeTab = tabs.find((tab) => Number.isInteger(tab.id));
      if (activeTab) {
        await extensionApi.tabs.sendMessage(activeTab.id, {
          type: "away-instagram-mode-changed",
          mode
        });
      }
    } catch {
      // The active tab may be an internal or unsupported browser page. Storage
      // remains the source of truth and will be picked up on the next page load.
    }
  }

  async function broadcastTikTokMode(mode) {
    if (!extensionApi.tabs?.query || !extensionApi.tabs?.sendMessage) {
      return;
    }
    try {
      const tabs = await extensionApi.tabs.query({ active: true, currentWindow: true });
      const activeTab = tabs.find((tab) => Number.isInteger(tab.id));
      if (activeTab) {
        await extensionApi.tabs.sendMessage(activeTab.id, {
          type: "away-tiktok-mode-changed",
          mode
        });
      }
    } catch {
      // Storage remains the source of truth for unsupported/internal pages.
    }
  }

  async function broadcastYouTubeMode(mode) {
    if (!extensionApi.tabs?.query || !extensionApi.tabs?.sendMessage) {
      return;
    }
    try {
      const tabs = await extensionApi.tabs.query({ active: true, currentWindow: true });
      const activeTab = tabs.find((tab) => Number.isInteger(tab.id));
      if (activeTab) {
        await extensionApi.tabs.sendMessage(activeTab.id, {
          type: "away-youtube-mode-changed",
          mode
        });
      }
    } catch {
      // Storage remains the source of truth for unsupported/internal pages.
    }
  }

  // Days in a row with all three platforms protected, today included. The
  // background stores 0 while any platform is off.
  function renderStreak(values) {
    const streak = document.getElementById("streak");
    if (!streak) return;
    const allOn = ["protectInstagram", "protectTikTok", "protectYoutubeShorts"]
      .every((key) => values[key] === true);
    const startedAt = normalizeCount(values.protectionStreakStartedAt);
    const days = allOn && startedAt > 0
      ? Math.max(0, Math.round((startOfDay(new Date()) - startOfDay(new Date(startedAt))) / DAY_MS)) + 1
      : 0;
    streak.dataset.state = days > 0 ? "on" : "off";
    document.getElementById("streak-count").textContent = String(days);
    document.getElementById("streak-unit").textContent = message(days === 1 ? "streakUnitOne" : "streakUnit");
    const label = days > 0
      ? message(days === 1 ? "streakLabelOne" : "streakLabel").replace("{count}", String(days))
      : message("streakLabelOff");
    streak.title = label;
    streak.setAttribute("aria-label", label);
  }

  // The card says whether protection works and, when it does not, offers
  // the one action that fixes it. When it works, it names the protected
  // platforms only when some of them are off.
  function renderProtectionStatus(values, hasSiteAccess) {
    const card = document.getElementById("protection-status-card");
    const title = document.getElementById("protection-status-title");
    const description = document.getElementById("protection-status-description");
    const action = document.getElementById("status-action");

    const activePlatforms = [];
    if (values.protectInstagram === true) activePlatforms.push("Instagram");
    if (values.protectTikTok === true) activePlatforms.push("TikTok");
    if (values.protectYoutubeShorts === true) activePlatforms.push("YouTube");

    card.classList.remove("is-checking", "is-active", "is-off", "needs-access");
    // The light at the top of Home takes the state's colour, as in the app.
    document.body.dataset.protection = !hasSiteAccess
      ? "access"
      : activePlatforms.length === 0 ? "off" : "on";
    action.hidden = true;
    delete action.dataset.action;

    if (!hasSiteAccess) {
      card.classList.add("needs-access");
      title.textContent = message("protectionNeedsAccessTitle");
      description.textContent = message("protectionNeedsAccessDescription");
      action.textContent = message("grantSiteAccess");
      action.dataset.action = "grant";
      action.hidden = false;
    } else if (activePlatforms.length === 0) {
      card.classList.add("is-off");
      title.textContent = message("protectionOffTitle");
      description.textContent = message("protectionOffDescription");
      action.textContent = message("turnOnProtection");
      action.dataset.action = "turn-on";
      action.hidden = false;
    } else {
      card.classList.add("is-active");
      title.textContent = message("protectionActiveTitle");
      const separator = uiLanguage() === "tr" ? " ve " : " and ";
      description.textContent = activePlatforms.length < 3
        ? message("protectionActiveSelected").replace("{platforms}", activePlatforms.join(separator))
        : "";
    }
    description.hidden = description.textContent === "";
    renderStreak(values);
  }

  async function updateSiteAccessStatus() {
    const warning = document.getElementById("site-access-warning");
    const hasAccess = await extensionApi.permissions.contains({ origins: requiredOrigins });
    warning.hidden = hasAccess;
    return hasAccess;
  }

  function setupPlatformTabs() {
    const tabs = Array.from(document.querySelectorAll("[data-platform]"));

    function activateTab(nextTab, moveFocus = false) {
      for (const tab of tabs) {
        const selected = tab === nextTab;
        tab.setAttribute("aria-selected", String(selected));
        tab.tabIndex = selected ? 0 : -1;
        const panel = document.getElementById(tab.getAttribute("aria-controls"));
        panel.hidden = !selected;
      }
      if (moveFocus) {
        nextTab.focus();
      }
    }

    tabs.forEach((tab, index) => {
      tab.addEventListener("click", () => activateTab(tab));
      tab.addEventListener("keydown", (event) => {
        let nextIndex = null;
        if (event.key === "ArrowRight") {
          nextIndex = (index + 1) % tabs.length;
        } else if (event.key === "ArrowLeft") {
          nextIndex = (index - 1 + tabs.length) % tabs.length;
        } else if (event.key === "Home") {
          nextIndex = 0;
        } else if (event.key === "End") {
          nextIndex = tabs.length - 1;
        }

        if (nextIndex !== null) {
          event.preventDefault();
          activateTab(tabs[nextIndex], true);
        }
      });
    });

    return (platform) => {
      const tab = tabs.find((item) => item.dataset.platform === platform);
      if (tab) activateTab(tab);
    };
  }

  function setupMainNavigation() {
    const navigationItems = Array.from(document.querySelectorAll("[data-page-target]"));
    const pages = Array.from(document.querySelectorAll("[data-page]"));

    function activatePage(pageName, moveFocus = false) {
      document.body.dataset.page = pageName;
      for (const page of pages) {
        page.hidden = page.dataset.page !== pageName;
      }

      for (const item of navigationItems) {
        const selected = item.dataset.pageTarget === pageName;
        item.classList.toggle("is-active", selected);
        if (selected) {
          item.setAttribute("aria-current", "page");
          if (moveFocus) {
            item.focus();
          }
        } else {
          item.removeAttribute("aria-current");
        }
      }
    }

    navigationItems.forEach((item, index) => {
      item.addEventListener("click", () => activatePage(item.dataset.pageTarget));
      item.addEventListener("keydown", (event) => {
        let nextIndex = null;
        if (event.key === "ArrowRight") {
          nextIndex = (index + 1) % navigationItems.length;
        } else if (event.key === "ArrowLeft") {
          nextIndex = (index - 1 + navigationItems.length) % navigationItems.length;
        } else if (event.key === "Home") {
          nextIndex = 0;
        } else if (event.key === "End") {
          nextIndex = navigationItems.length - 1;
        }

        if (nextIndex !== null) {
          event.preventDefault();
          const nextItem = navigationItems[nextIndex];
          activatePage(nextItem.dataset.pageTarget, true);
        }
      });
    });

    return activatePage;
  }

  async function start() {
    const activatePlatformTab = setupPlatformTabs();
    const activatePage = setupMainNavigation();
    // Platforms opens on the platform of the open tab.
    onCurrentTabPlatform = activatePlatformTab;
    const stored = await loadSettings();
    selectedLanguage = stored.popupLanguage;
    applyTranslations();
    let currentState = { ...stored };
    let hasSiteAccess = false;

    const grantAccessButton = document.getElementById("grant-site-access");
    grantAccessButton.addEventListener("click", async () => {
      try {
        const granted = await extensionApi.permissions.request({ origins: requiredOrigins });
        hasSiteAccess = granted && await updateSiteAccessStatus();
        renderProtectionStatus(currentState, hasSiteAccess);
        if (hasSiteAccess) {
          showStatus("siteAccessGranted");
        } else {
          showStatus("siteAccessStillRequired");
        }
      } catch {
        showStatus("siteAccessStillRequired");
      }
    });
    try {
      hasSiteAccess = await updateSiteAccessStatus();
    } catch {
      document.getElementById("site-access-warning").hidden = false;
    }

    document.getElementById("status-action").addEventListener("click", async (event) => {
      const action = event.currentTarget.dataset.action;
      if (action === "grant") {
        grantAccessButton.click();
      } else if (action === "turn-on") {
        const enabled = { protectInstagram: true, protectTikTok: true, protectYoutubeShorts: true };
        Object.assign(currentState, enabled);
        for (const key of Object.keys(enabled)) {
          const input = document.querySelector(`[data-setting="${key}"]`);
          if (input) input.checked = true;
        }
        renderProtectionStatus(currentState, hasSiteAccess);
        renderInstagramMode(currentState.instagramProtectionMode, true);
        renderTikTokMode(currentState.tiktokProtectionMode, true);
        renderYouTubeMode(currentState.youtubeProtectionMode, true);
        await extensionApi.storage.local.set(enabled);
        showSavedStatus();
      }
    });

    // Desktop mail apps are rarely set up: "Write to us" copies the address.
    for (const link of document.querySelectorAll("[data-copy-email]")) {
      link.addEventListener("click", async (event) => {
        event.preventDefault();
        const copied = await copyText(link.dataset.copyEmail);
        flashStatus(message(copied ? "emailCopied" : "emailCopyFailed"), 2400);
      });
    }

    document.getElementById("reload-tab").addEventListener("click", () => {
      if (currentTabId === null || !extensionApi.tabs?.reload) return;
      void extensionApi.tabs.reload(currentTabId);
      window.close();
    });

    // "Today" and the week chart follow the calendar even while the menu
    // stays open past midnight.
    const scheduleMidnightRefresh = () => {
      const now = new Date();
      const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
      window.setTimeout(() => {
        renderStatistics(currentState);
        renderProtectionStatus(currentState, hasSiteAccess);
        scheduleMidnightRefresh();
      }, next - now);
    };
    scheduleMidnightRefresh();
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") renderStatistics(currentState);
    });
    renderProtectionStatus(currentState, hasSiteAccess);
    renderInstagramMode(currentState.instagramProtectionMode, currentState.protectInstagram);
    renderTikTokMode(currentState.tiktokProtectionMode, currentState.protectTikTok);
    renderYouTubeMode(currentState.youtubeProtectionMode, currentState.protectYoutubeShorts);
    renderLanguageSelector();

    for (const button of document.querySelectorAll("[data-popup-language]")) {
      button.addEventListener("click", async () => {
        const language = button.dataset.popupLanguage;
        if (language !== "tr" && language !== "en") {
          return;
        }
        selectedLanguage = language;
        currentState.popupLanguage = language;
        applyTranslations();
        renderProtectionStatus(currentState, hasSiteAccess);
        renderInstagramMode(currentState.instagramProtectionMode, currentState.protectInstagram);
        renderTikTokMode(currentState.tiktokProtectionMode, currentState.protectTikTok);
        renderYouTubeMode(currentState.youtubeProtectionMode, currentState.protectYoutubeShorts);
        renderLanguageSelector();
        await extensionApi.storage.local.set({ popupLanguage: language });
        showSavedStatus();
      });
    }

    // Turning a platform off is asked once more, and the "Turn off" button
    // only works after a short wait: an impulse to scroll passes quickly.
    const DISABLE_WAIT_SECONDS = 5;
    const PLATFORM_NAMES = {
      protectInstagram: "Instagram",
      protectTikTok: "TikTok",
      protectYoutubeShorts: "YouTube"
    };
    let disableCountdown = null;

    function closeDisableConfirm(box) {
      if (disableCountdown) {
        window.clearInterval(disableCountdown);
        disableCountdown = null;
      }
      if (box) {
        box.hidden = true;
        box.classList.remove("is-waiting");
      }
    }

    function openDisableConfirm(input) {
      const key = input.dataset.setting;
      const box = document.querySelector(`[data-disable-confirm="${key}"]`);
      if (!box) {
        return false;
      }
      for (const other of document.querySelectorAll("[data-disable-confirm]")) {
        closeDisableConfirm(other);
      }
      // Reading the layout restarts the fill when the question opens again.
      void box.offsetWidth;
      const title = box.querySelector("[data-disable-title]");
      const offButton = box.querySelector("[data-disable-off]");
      title.textContent = message("popupDisableTitle").replace("{platform}", PLATFORM_NAMES[key] || "");
      offButton.textContent = message("popupDisableButton");
      box.querySelector("[data-disable-wait]").textContent =
        message("popupDisableWaitHint").replace("{seconds}", String(DISABLE_WAIT_SECONDS));
      let remaining = DISABLE_WAIT_SECONDS;
      const renderButton = () => {
        offButton.disabled = remaining > 0;
        box.classList.toggle("is-waiting", remaining > 0);
        // Used when reduced motion stops the animation: the line steps once
        // a second instead.
        box.style.setProperty("--disable-elapsed",
          String((DISABLE_WAIT_SECONDS - remaining) / DISABLE_WAIT_SECONDS));
      };
      closeDisableConfirm(null);
      renderButton();
      box.hidden = false;
      box.querySelector("[data-disable-keep]").focus();
      disableCountdown = window.setInterval(() => {
        remaining -= 1;
        renderButton();
        if (remaining <= 0) {
          window.clearInterval(disableCountdown);
          disableCountdown = null;
        }
      }, 1000);
      return true;
    }

    for (const box of document.querySelectorAll("[data-disable-confirm]")) {
      const input = document.querySelector(`[data-setting="${box.dataset.disableConfirm}"]`);
      box.querySelector("[data-disable-keep]").addEventListener("click", () => {
        closeDisableConfirm(box);
        input?.focus();
      });
      box.querySelector("[data-disable-off]").addEventListener("click", () => {
        if (!input) return;
        closeDisableConfirm(box);
        input.checked = false;
        input.dispatchEvent(new CustomEvent("change", { detail: { confirmed: true } }));
      });
    }

    for (const input of document.querySelectorAll("[data-setting]")) {
      input.checked = typeof stored[input.dataset.setting] === "boolean"
        ? stored[input.dataset.setting]
        : defaults[input.dataset.setting];

      input.addEventListener("change", async (event) => {
        if (!input.checked && !event.detail?.confirmed && openDisableConfirm(input)) {
          // Stays on until the user confirms in the box below the switch.
          input.checked = true;
          return;
        }
        if (input.checked) {
          closeDisableConfirm(document.querySelector(`[data-disable-confirm="${input.dataset.setting}"]`));
        }
        currentState[input.dataset.setting] = input.checked;
        renderProtectionStatus(currentState, hasSiteAccess);
        if (input.dataset.setting === "protectInstagram") {
          renderInstagramMode(currentState.instagramProtectionMode, input.checked);
        }
        if (input.dataset.setting === "protectTikTok") {
          renderTikTokMode(currentState.tiktokProtectionMode, input.checked);
        }
        if (input.dataset.setting === "protectYoutubeShorts") {
          renderYouTubeMode(currentState.youtubeProtectionMode, input.checked);
        }
        await extensionApi.storage.local.set({ [input.dataset.setting]: input.checked });
        showSavedStatus();
      });
    }

    for (const input of document.querySelectorAll("[data-instagram-mode]")) {
      input.addEventListener("change", async () => {
        if (!input.checked) {
          return;
        }
        currentState.instagramProtectionMode = input.value;
        renderInstagramMode(currentState.instagramProtectionMode, currentState.protectInstagram);
        await extensionApi.storage.local.set({ instagramProtectionMode: input.value });
        await broadcastInstagramMode(input.value);
        showSavedStatus();
      });
    }

    for (const input of document.querySelectorAll("[data-tiktok-mode]")) {
      input.addEventListener("change", async () => {
        if (!input.checked) {
          return;
        }
        currentState.tiktokProtectionMode = input.value;
        renderTikTokMode(currentState.tiktokProtectionMode, currentState.protectTikTok);
        await extensionApi.storage.local.set({ tiktokProtectionMode: input.value });
        await broadcastTikTokMode(input.value);
        showSavedStatus();
      });
    }

    for (const input of document.querySelectorAll("[data-youtube-mode]")) {
      input.addEventListener("change", async () => {
        if (!input.checked) {
          return;
        }
        currentState.youtubeProtectionMode = input.value;
        renderYouTubeMode(currentState.youtubeProtectionMode, currentState.protectYoutubeShorts);
        await extensionApi.storage.local.set({ youtubeProtectionMode: input.value });
        await broadcastYouTubeMode(input.value);
        showSavedStatus();
      });
    }

    renderStatistics(currentState);
    void renderCurrentTab(currentState);

    const periodTabs = Array.from(document.querySelectorAll("[data-period]"));
    for (const tab of periodTabs) {
      tab.addEventListener("click", () => {
        statisticsPeriod = tab.dataset.period;
        renderStatistics(currentState);
      });
      tab.addEventListener("keydown", (event) => {
        const index = periodTabs.indexOf(tab);
        const targets = {
          ArrowRight: (index + 1) % periodTabs.length,
          ArrowLeft: (index - 1 + periodTabs.length) % periodTabs.length,
          Home: 0,
          End: periodTabs.length - 1
        };
        if (!(event.key in targets)) return;
        event.preventDefault();
        const next = periodTabs[targets[event.key]];
        statisticsPeriod = next.dataset.period;
        renderStatistics(currentState);
        next.focus();
      });
    }

    extensionApi.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== "local") {
        return;
      }

      const statisticKeys = [
        "interventionCount",
        "instagramInterventionCount",
        "tiktokInterventionCount",
        "youtubeInterventionCount",
        "interventionDaily",
        "recentInterventions",
        "protectionStreakStartedAt"
      ];
      if (statisticKeys.some((key) => changes[key])) {
        for (const key of statisticKeys) {
          if (changes[key]) {
            currentState[key] = changes[key].newValue;
          }
        }
        renderStatistics(currentState);
        renderStreak(currentState);
      }

      const settingKeys = ["protectInstagram", "protectTikTok", "protectYoutubeShorts"];
      if (settingKeys.some((key) => changes[key])) {
        for (const key of settingKeys) {
          if (changes[key]) {
            currentState[key] = changes[key].newValue;
            const input = document.querySelector(`[data-setting="${key}"]`);
            if (input) {
              input.checked = changes[key].newValue === true;
            }
          }
        }
        renderProtectionStatus(currentState, hasSiteAccess);
        renderStatistics(currentState);
        renderInstagramMode(currentState.instagramProtectionMode, currentState.protectInstagram);
        renderTikTokMode(currentState.tiktokProtectionMode, currentState.protectTikTok);
        renderYouTubeMode(currentState.youtubeProtectionMode, currentState.protectYoutubeShorts);
      }

      if (changes.instagramProtectionMode) {
        currentState.instagramProtectionMode = changes.instagramProtectionMode.newValue === "balanced"
          ? "balanced"
          : "strict";
        renderInstagramMode(currentState.instagramProtectionMode, currentState.protectInstagram);
      }

      if (changes.tiktokProtectionMode) {
        currentState.tiktokProtectionMode = changes.tiktokProtectionMode.newValue === "balanced"
          ? "balanced"
          : "strict";
        renderTikTokMode(currentState.tiktokProtectionMode, currentState.protectTikTok);
      }

      if (changes.youtubeProtectionMode) {
        currentState.youtubeProtectionMode = changes.youtubeProtectionMode.newValue === "balanced"
          ? "balanced"
          : "strict";
        renderYouTubeMode(currentState.youtubeProtectionMode, currentState.protectYoutubeShorts);
      }

      if (changes.popupLanguage) {
        selectedLanguage = changes.popupLanguage.newValue === "tr" ? "tr" : "en";
        currentState.popupLanguage = selectedLanguage;
        applyTranslations();
        renderProtectionStatus(currentState, hasSiteAccess);
        renderInstagramMode(currentState.instagramProtectionMode, currentState.protectInstagram);
        renderTikTokMode(currentState.tiktokProtectionMode, currentState.protectTikTok);
        renderYouTubeMode(currentState.youtubeProtectionMode, currentState.protectYoutubeShorts);
        renderLanguageSelector();
        renderStatistics(currentState);
      }

      // Settings, modes and language all change how the open tab reads.
      void renderCurrentTab(currentState);
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    void start();
  });
})();
