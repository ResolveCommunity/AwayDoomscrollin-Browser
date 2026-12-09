const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const common = path.join(root, "src", "common");

function read(rel) {
  return fs.readFileSync(path.join(root, rel), "utf8");
}

test("manifest permissions and declarative scopes match strict policy", () => {
  const chrome = JSON.parse(read("src/manifests/chrome.json"));
  const firefox = JSON.parse(read("src/manifests/firefox.json"));

  assert.deepEqual(chrome.permissions, ["storage"]);
  assert.deepEqual(firefox.permissions, ["storage"]);
  assert.deepEqual(chrome.host_permissions.sort(), [
    "https://instagram.com/*",
    "https://m.instagram.com/*",
    "https://m.tiktok.com/*",
    "https://m.youtube.com/*",
    "https://tiktok.com/*",
    "https://www.instagram.com/*",
    "https://www.tiktok.com/*",
    "https://www.youtube.com/*"
  ].sort());
  assert.deepEqual(firefox.host_permissions.sort(), [
    "https://instagram.com/*",
    "https://m.instagram.com/*",
    "https://m.tiktok.com/*",
    "https://m.youtube.com/*",
    "https://tiktok.com/*",
    "https://www.instagram.com/*",
    "https://www.tiktok.com/*",
    "https://www.youtube.com/*"
  ].sort());
});

test("Firefox explicitly declares that no data is collected or transmitted", () => {
  const firefox = JSON.parse(read("src/manifests/firefox.json"));
  assert.deepEqual(
    firefox.browser_specific_settings?.gecko?.data_collection_permissions?.required,
    ["none"]
  );
});

test("packaged scripts contain no network or dynamic-code primitives", () => {
  const scriptPaths = [
    path.join(common, "content", "debug-trace.js"),
    path.join(common, "content", "route-rules.js"),
    path.join(common, "content", "content.js"),
    path.join(common, "popup", "popup.js"),
    path.join(common, "background", "background.js"),
    path.join(common, "onboarding", "onboarding.js")
  ];
  const forbidden = [
    /\beval\s*\(/,
    /\bnew\s+Function\s*\(/,
    /\bfetch\s*\(/,
    /\bXMLHttpRequest\b/,
    /\bWebSocket\b/,
    /\bEventSource\b/,
    /\bsendBeacon\b/,
    // Only the extension's own files may be loaded (the background service
    // worker loads ../content/route-rules.js); never anything remote.
    /\bimportScripts\s*\(\s*(?!["']\.\.\/content\/route-rules\.js["']\s*\))/
  ];

  for (const scriptPath of scriptPaths) {
    const source = fs.readFileSync(scriptPath, "utf8");
    for (const pattern of forbidden) {
      assert.doesNotMatch(source, pattern, `${scriptPath} matched ${pattern}`);
    }
  }
});

test("immediate interventions preserve the detected platform and use platform-specific actions", () => {
  const content = read("src/common/content/content.js");
  assert.match(content, /showOverlay\(currentRoute\)/);
  assert.doesNotMatch(content, /showOverlay\(rules\.ROUTES\.REELS\)/);
  assert.match(
    content,
    /function showOverlay\(reason\) \{\s*\/\/ Product invariant:[\s\S]*?if \(rules\.platformForRoute\(reason\) === "instagram"\) \{\s*return;/
  );
  // Stops are recorded by the background script, one after another, so
  // several tabs cannot overwrite each other's counts.
  assert.match(content, /type: "away-record-intervention",\s*platform: rules\.platformForRoute\(reason\)/);
  const background = read("src/common/background/background.js");
  assert.match(background, /rules\.incrementInterventionCounters\(stored, platform\)/);
  assert.match(background, /recordQueue = recordQueue\.then\(/);
  assert.match(background, /sender\?\.id !== extensionApi\.runtime\.id/);
  assert.match(content, /https:\/\/www\.instagram\.com\/direct\/inbox\//);
  assert.match(content, /https:\/\/www\.tiktok\.com\//);
  assert.match(content, /https:\/\/www\.youtube\.com\//);
});

test("YouTube Shorts protection survives SPA navigation and page rerenders", () => {
  const content = read("src/common/content/content.js");
  const css = read("src/common/content/content.css");
  assert.match(content, /function enforceImmediateRouteProtection\(event\)/);
  assert.match(content, /document\.addEventListener\("yt-navigate-start"/);
  assert.match(content, /document\.addEventListener\("yt-navigate-finish"/);
  assert.match(content, /document\.addEventListener\("yt-page-data-updated"/);
  assert.match(content, /function youtubeWatchMetadataKind\(\)/);
  assert.match(content, /link\[rel='canonical'\]\[href\]/);
  assert.match(content, /youtubeWatchClassification === "short"/);
  assert.match(content, /away_focused=1/);
  assert.match(content, /function applyYouTubeFocusedShort\(\)/);
  assert.match(content, /primary\.loop = false/);
  assert.match(content, /let sawMatchingWatchMetadata = false/);
  assert.match(content, /return sawMatchingWatchMetadata \? "video" : "unknown"/);
  assert.match(content, /function prepareYouTubeIntentionalLinks\(\)/);
  assert.match(content, /function youtubeStrictNotificationMediaTargets\(\)/);
  assert.match(content, /ytd-notification-renderer yt-img-shadow:not\(#avatar\)/);
  // Long-video notifications stay visible; only notifications linking to a Short are covered.
  assert.match(content, /if \(!notification\?\.querySelector\("a\[href\*='\/shorts\/' i\]"\)\) return false;/);
  assert.match(content, /currentUrl\.searchParams\.has\("list"\)/);
  assert.match(content, /A Short opened from a playlist must remain one deliberate video/);
  // Strict Mode drops every playlist; Balanced Mode only a Mix (RD…).
  assert.match(content, /list\.startsWith\("RD"\)/);
  assert.match(content, /currentUrl\.searchParams\.delete\("index"\)/);
  // Strict Mode sends a blocked Short to the You page (Subscriptions is covered).
  assert.match(content, /const YOUTUBE_SAFE_URL = "https:\/\/www\.youtube\.com\/feed\/you"/);
  assert.match(content, /startRedirect\(YOUTUBE_SAFE_URL\)/);
  assert.doesNotMatch(content, /feed\/subscriptions"\)/);
  assert.match(content, /document\.addEventListener\("click", handleYouTubeNavigationControl, true\)/);
  assert.match(css, /data-away-youtube-watch-classifying/);
  assert.match(css, /data-away-youtube-focused-short/);
  // One long video plays with nothing after it, in both modes.
  assert.match(css, /html\[data-away-youtube-single-watch\]/);
  assert.match(css, /html\[data-away-youtube-protected\] ytd-watch-flexy/);
  assert.match(css, /html\[data-away-youtube-strict\] ytd-browse\[page-subtype="subscriptions"\]/);
  // The emptied side column is removed unless a chosen playlist needs it.
  assert.match(css, /html\[data-away-youtube-protected\]:not\(\[data-away-youtube-playlist\]\) ytd-watch-flexy #secondary/);
  // Strict Mode keeps only the video: comments and live chat are hidden too.
  assert.match(css, /html\[data-away-youtube-strict\] ytd-watch-flexy :is\(\s*#comments,\s*ytd-comments,/);
  assert.match(css, /ytd-live-chat-frame,/);
  assert.match(content, /youtubeWatchClassification === "short" \|\| youtubeWatchClassification === "video"/);
  // A YouTube card counts as a Short only when its own thumbnail opens a Short,
  // so a long video that merely links to a Short keeps its cover.
  assert.match(content, /rules\.classifySupportedUrl\(thumbnail\.href\) !== rules\.ROUTES\.YOUTUBE_SHORTS/);
  assert.match(content, /function youtubeMediaCard\(link\)/);
  // YouTube's current end-of-video recommendation grid must stay hidden in
  // Strict watch and Focused Viewing (both rule blocks list it).
  assert.equal((css.match(/\.ytp-fullscreen-grid,/g) || []).length, 2);
  assert.equal((css.match(/\.ytp-pause-overlay,/g) || []).length, 2);
});

test("TikTok navigation buttons cannot bypass feed protection", () => {
  const content = read("src/common/content/content.js");
  assert.match(content, /document\.addEventListener\("click", handleTikTokNavigationControl, true\)/);
  assert.match(content, /stopImmediatePropagation\(\)/);
});

test("TikTok focused viewing blocks navigation before applying modal exceptions", () => {
  const content = read("src/common/content/content.js");
  assert.match(
    content,
    /const protectedTikTokSurface = tikTokSurfaceIsCovered\(\) \|\| tikTokFocusedVideoIsOpen\(\);/
  );
  assert.match(
    content,
    /if \(!protectedTikTokSurface && \(visibleModalDialogExists\(\) \|\| isEventInsideModal\(event\)\)\)/
  );

  const keyHandlerStart = content.indexOf("function handleKeyDown(event)");
  const keyHandlerEnd = content.indexOf("function handleRootScroll(event)", keyHandlerStart);
  const keyHandler = content.slice(keyHandlerStart, keyHandlerEnd);
  assert.ok(
    keyHandler.indexOf("enforceImmediateRouteProtection(event)") <
      keyHandler.indexOf("visibleModalDialogExists() || isEventInsideModal(event)"),
    "TikTok route protection must run before the generic modal exemption"
  );
});

test("TikTok focused viewing hides current controls and prevents automatic advance", () => {
  const content = read("src/common/content/content.js");
  const css = read("src/common/content/content.css");
  const rules = read("src/common/content/route-rules.js");
  assert.match(content, /primary\.loop = true/);
  assert.match(content, /TIKTOK_PREVIOUS_LOOP_ATTR/);
  assert.match(content, /input\[name='cinema-mode-autoscroll'\]/);
  assert.match(css, /data-e2e="feed-navigation-next"/);
  assert.match(css, /data-e2e="feed-navigation-prev"/);
  assert.match(css, /data-e2e="cinema-playback-control-autoscroll"/);
  // Focused Viewing hides the side panel's video grid ("Creator videos").
  assert.match(css, /\[class\*="DivTabItemContainer"\]:not\(:first-child\)/);
  assert.match(css, /\[class\*="DivVideoListContainer"\]/);
  assert.match(rules, /"cinema-playback-control-autoscroll"/);
});

test("page classification never depends on the UI language", () => {
  // Detection must use structure (hrefs, data-e2e, roles, tags, geometry),
  // never translated text, so the extension works in every language.
  const sources = {
    "content.js": read("src/common/content/content.js"),
    "content.css": read("src/common/content/content.css"),
    "route-rules.js": read("src/common/content/route-rules.js")
  };
  const localized = [
    /\[aria-label[*^$|~]?=/,
    /\[placeholder[*^$|~]?=/,
    /\[title[*^$|~]?=/,
    /getAttribute\(["']aria-label["']\)/,
    /getAttribute\(["']placeholder["']\)/,
    /\.(textContent|innerText)\b(?!\s*=[^=])/,
    /TEXT_PATTERN/
  ];
  for (const [name, source] of Object.entries(sources)) {
    for (const pattern of localized) {
      assert.doesNotMatch(source, pattern, `${name} matched ${pattern}`);
    }
  }
});

test("locale catalogs have identical keys", () => {
  const english = JSON.parse(read("src/common/_locales/en/messages.json"));
  const turkish = JSON.parse(read("src/common/_locales/tr/messages.json"));
  assert.deepEqual(Object.keys(turkish).sort(), Object.keys(english).sort());
  for (const [key, entry] of Object.entries(english)) {
    assert.ok(entry.message.trim(), `English ${key}`);
    assert.ok(turkish[key].message.trim(), `Turkish ${key}`);
  }
});

test("popup asks before a platform is turned off and recommends Strict Mode", () => {
  const popup = read("src/common/popup/popup.html");
  const script = read("src/common/popup/popup.js");
  for (const key of ["protectInstagram", "protectTikTok", "protectYoutubeShorts"]) {
    assert.match(popup, new RegExp(`data-disable-confirm="${key}"`));
  }
  assert.match(script, /const DISABLE_WAIT_SECONDS = 5;/);
  assert.match(script, /if \(!input\.checked && !event\.detail\?\.confirmed && openDisableConfirm\(input\)\)/);
  assert.equal((popup.match(/data-i18n="recommendedLabel"/g) || []).length, 3);
  // The About page draws its icons; no emoji or single letters.
  assert.doesNotMatch(popup, /💖|🛡️|aria-hidden="true">[AR]<\/span>/);
});

test("popup uses external local scripts only", () => {
  const popup = read("src/common/popup/popup.html");
  const popupScript = read("src/common/popup/popup.js");
  assert.match(popup, /<script src="popup\.js"><\/script>/);
  assert.match(popup, /<script src="popup-messages\.js"><\/script>/);
  assert.match(popup, /href="https:\/\/awaydoomscrollin\.com\/en\/"/);
  assert.match(popup, /id="site-access-warning"/);
  assert.match(popup, /id="grant-site-access"/);
  assert.match(popupScript, /permissions\.contains\(\{ origins: requiredOrigins \}\)/);
  assert.match(popupScript, /permissions\.request\(\{ origins: requiredOrigins \}\)/);
  assert.match(popup, /class="platform-tabs" role="tablist"/);
  // Three platform tabs and four statistics period tabs, each set with its panels.
  assert.equal((popup.match(/role="tab"/g) || []).length, 7);
  assert.equal((popup.match(/role="tabpanel"/g) || []).length, 4);
  assert.deepEqual(
    new Set(Array.from(popup.matchAll(/data-setting="([^"]+)"/g), (match) => match[1])),
    new Set(["protectInstagram", "protectTikTok", "protectYoutubeShorts"])
  );
  // Platform protection is an on/off switch, not a tick box.
  assert.equal((popup.match(/type="checkbox" role="switch" data-setting=/g) || []).length, 3);
  assert.equal((popup.match(/class="toggle-track"/g) || []).length, 3);
  assert.equal(
    (read("src/common/onboarding/onboarding.html").match(/type="checkbox" role="switch" data-setting=/g) || []).length,
    3
  );
  assert.equal((popup.match(/data-instagram-mode/g) || []).length, 3);
  assert.match(popup, /value="strict" data-instagram-mode/);
  assert.match(popup, /value="balanced" data-instagram-mode/);
  assert.match(popupScript, /instagramProtectionMode: "strict"/);
  assert.match(popupScript, /function renderInstagramMode\(mode, protectionEnabled\)/);
  assert.match(popupScript, /storage\.local\.set\(\{ instagramProtectionMode: input\.value \}\)/);
  assert.equal((popup.match(/data-tiktok-mode/g) || []).length, 3);
  assert.match(popup, /value="strict" data-tiktok-mode/);
  assert.match(popup, /value="balanced" data-tiktok-mode/);
  assert.match(popupScript, /tiktokProtectionMode: "strict"/);
  assert.match(popupScript, /function renderTikTokMode\(mode, protectionEnabled\)/);
  assert.match(popupScript, /storage\.local\.set\(\{ tiktokProtectionMode: input\.value \}\)/);
  assert.equal((popup.match(/data-youtube-mode/g) || []).length, 3);
  assert.match(popup, /value="strict" data-youtube-mode/);
  assert.match(popup, /value="balanced" data-youtube-mode/);
  assert.match(popupScript, /youtubeProtectionMode: "strict"/);
  assert.match(popupScript, /function renderYouTubeMode\(mode, protectionEnabled\)/);
  assert.match(popupScript, /storage\.local\.set\(\{ youtubeProtectionMode: input\.value \}\)/);
  assert.match(popupScript, /type: "away-youtube-mode-changed"/);
  assert.equal((popup.match(/data-popup-language=/g) || []).length, 2);
  assert.match(popupScript, /function renderLanguageSelector\(\)/);
  assert.match(popupScript, /storage\.local\.set\(\{ popupLanguage: language \}\)/);
  assert.match(popupScript, /legacyInstagramSettingKeys/);
  assert.match(popupScript, /storage\.local\.remove\(legacyKeys\)/);
  assert.match(popupScript, /function setupPlatformTabs\(\)/);
  assert.match(popupScript, /function setupMainNavigation\(\)/);
  assert.match(popupScript, /function renderProtectionStatus\(values, hasSiteAccess\)/);
  assert.match(popupScript, /function renderStatistics\(values\)/);
  // Four pages: Home, Platforms, Analytics, About.
  assert.equal((popup.match(/class="app-page"[^>]*data-page="/g) || []).length, 4);
  // Home carries the app's state-coloured light; other pages stay flat.
  assert.match(read("src/common/popup/popup.css"), /body\[data-page="summary"\]::before \{\s*opacity: 1;/);
  assert.match(popupScript, /document\.body\.dataset\.protection = !hasSiteAccess/);
  assert.equal((popup.match(/data-page-target="/g) || []).length, 4);
  assert.match(popup, /id="summary-page"/);
  assert.match(popup, /id="applications-page"/);
  assert.match(popup, /id="about-page"/);
  assert.match(popup, /id="protection-status-card"/);
  assert.match(popup, /data-community-link/);
  // Each mode says in one line what it does; no second list repeats it.
  assert.doesNotMatch(popup, /scope-details/);
  assert.doesNotMatch(popupScript, /renderScope/);
  for (const platform of ["instagram", "tiktok", "youtube"]) {
    for (const mode of ["Strict", "Balanced"]) {
      assert.match(popup, new RegExp(`class="mode-summary" data-i18n="${platform}${mode}ModeDescription"`));
    }
  }
  // Titles and numbers use the bundled Manrope; its licence ships with it.
  const popupCss = read("src/common/popup/popup.css");
  assert.match(popupCss, /font-family: "Manrope";/);
  assert.match(popupCss, /url\("\.\.\/fonts\/manrope-latin\.woff2"\)/);
  assert.ok(fs.existsSync(path.join(common, "fonts", "OFL.txt")));
  // The menu has no reset for statistics; the open tab's platform and mode are shown.
  assert.doesNotMatch(popup, /id="reset-statistics"/);
  // Navigation order: Home, Platforms, Analytics, About.
  assert.deepEqual(
    Array.from(popup.matchAll(/data-page-target="([a-z]+)"/g), (match) => match[1]),
    ["summary", "applications", "analytics", "about"]
  );
  // Capitals with letter spacing no longer stand in for hierarchy.
  assert.doesNotMatch(popup, /class="(eyebrow|page-kicker|status-label)"/);
  // The open tab is read only to open Platforms on its platform and to offer
  // a reload; Home does not show it.
  assert.doesNotMatch(popup, /id="current-tab-status"/);
  assert.match(popupScript, /async function renderCurrentTab\(values\)/);
  // The privacy link opens the website policy in the menu's language.
  assert.match(popup, /href="https:\/\/awaydoomscrollin\.com\/en\/privacy\/"/);
  assert.match(popupScript, /https:\/\/awaydoomscrollin\.com\/tr\/gizlilik\//);
  assert.match(popupScript, /https:\/\/awaydoomscrollin\.com\/en\/privacy\//);
  assert.equal((popup.match(/data-stat-value=/g) || []).length, 3);
  // The legend carries each share; no separate split bar repeats it.
  assert.doesNotMatch(popup, /data-stat-bar=|class="platform-split"/);
  assert.equal((popup.match(/data-stat-percent=/g) || []).length, 3);
  // Analytics: Today / This week / This month / All time (opens on This week, since Home
  // shows today), a Monday-to-Sunday chart with a text version for screen
  // readers, and the busiest hour. No "last week" total: a part week next to a
  // full one misleads.
  assert.equal((popup.match(/data-period="(today|week|month|all)"/g) || []).length, 4);
  assert.match(popup, /aria-selected="true" aria-controls="statistics-panel" data-period="week"/);
  assert.match(popupScript, /let statisticsPeriod = "week";/);
  assert.match(popup, /id="week-chart"/);
  assert.match(popup, /id="week-chart-text"/);
  assert.match(popup, /id="busiest-hour"/);
  assert.doesNotMatch(popup, /id="last-week-row"/);
  assert.match(popupScript, /busiestHourRecentLabel/);
  // The Home status block offers the fix when protection is off or site
  // access is missing. The day streak sits in the header, not in this block.
  assert.doesNotMatch(popup, /id="protection-streak"/);
  assert.match(popup, /id="status-action"/);
  assert.doesNotMatch(popupScript, /streakText/);
  // A tab opened before install or update is offered a reload.
  assert.match(popup, /id="reload-notice"/);
  assert.match(popupScript, /type: "away-ping"/);
  assert.match(read("src/common/content/content.js"), /message\?\.type === "away-ping"/);
  // Summary: today's count, today's busiest hour and the last stops; the full
  // statistics live on their own Analytics page.
  assert.match(popup, /data-page="analytics"/);
  assert.match(popup, /data-page-target="analytics"/);
  assert.match(popup, /id="today-count"/);
  assert.match(popup, /id="today-peak"/);
  assert.match(popup, /id="recent-blocks"/);
  assert.match(popupScript, /function renderSummary\(values, now\)/);
  assert.match(popupScript, /function currentWeekDays\(now\)/);
  assert.match(popupScript, /function busiestHour\(entries\)/);
  assert.match(popupScript, /recentInterventions: Array\.isArray\(stored\.recentInterventions\)/);
  // The week chart is shown for This week only.
  assert.match(popupScript, /weekChart\.hidden = statisticsPeriod !== "week";/);
  const background = read("src/common/background/background.js");
  // The day streak counts only while all three platforms are protected.
  assert.match(background, /async function syncStreak\(\)/);
  assert.match(background, /Object\.keys\(platformDefaults\)\.every\(\(key\) => current\[key\] === true\)/);
  assert.match(background, /protectionStreakStartedAt: 0 \}/);
  assert.match(background, /protectionStreakStartedAt: Date\.now\(\)/);
  assert.match(popup, /<header class="brand">[\s\S]*id="streak"[\s\S]*<\/header>/);
  assert.match(popupScript, /function renderStreak\(values\)/);
  assert.match(popupScript, /event\.key === "ArrowRight"/);
  assert.match(popupScript, /event\.key === "ArrowLeft"/);
  for (const platform of ["instagram", "tiktok", "youtube"]) {
    assert.match(popup, new RegExp(`src="\\.\\.\\/icons\\/platform-${platform}\\.svg"`));
    assert.ok(fs.statSync(path.join(common, "icons", `platform-${platform}.svg`)).size > 0);
  }
  assert.doesNotMatch(popup, /<script(?![^>]+src=)[^>]*>/i);
  assert.doesNotMatch(popup, /<script[^>]+src="https?:/i);
});

test("onboarding opens only on first install and remains local-only", () => {
  const background = read("src/common/background/background.js");
  const onboarding = read("src/common/onboarding/onboarding.html");
  const onboardingScript = read("src/common/onboarding/onboarding.js");

  assert.match(background, /details\.reason !== "install"/);
  assert.match(background, /onboarding\/onboarding\.html/);
  assert.match(background, /setBadgeText\(\{ text \}\)/);
  assert.match(background, /text = "ON"/);
  assert.match(background, /text = "OFF"/);
  assert.match(background, /text = "!"/);
  assert.match(onboarding, /<script src="onboarding\.js"><\/script>/);
  // Two steps: allow the sites; choose each platform and its mode. Finishing
  // is one button at the bottom. What each mode blocks lives on the guide page.
  assert.equal((onboarding.match(/class="step"/g) || []).length, 2);
  assert.match(onboarding, /class="finish-row"[\s\S]*id="finish-setup"/);
  // Each platform has its own Strict / Balanced choice.
  assert.equal((onboarding.match(/name="(instagram|tiktok|youtube)ProtectionMode" value="(strict|balanced)"/g) || []).length, 6);
  assert.match(onboardingScript, /\["instagramProtectionMode", "tiktokProtectionMode", "youtubeProtectionMode"\]/);
  assert.match(onboarding, /href="\.\.\/guide\/guide\.html" target="_blank"/);
  assert.doesNotMatch(onboarding, /eyebrow|Beta|setup-card|section-number/);
  // The privacy link opens the website policy in the page's language.
  assert.match(onboarding, /href="https:\/\/awaydoomscrollin\.com\/en\/privacy\/"/);
  assert.match(onboarding, /rel="noreferrer" data-privacy-link/);
  assert.match(onboardingScript, /https:\/\/awaydoomscrollin\.com\/tr\/gizlilik\//);
  assert.match(onboardingScript, /https:\/\/awaydoomscrollin\.com\/en\/privacy\//);
  assert.equal((onboarding.match(/data-setting="protect/g) || []).length, 3);
  assert.match(onboarding, /data-mobile-app-link/);
  assert.equal((onboarding.match(/data-community-link/g) || []).length, 1);
  assert.match(onboardingScript, /https:\/\/awaydoomscrollin\.com\/tr\//);
  assert.match(onboardingScript, /https:\/\/awaydoomscrollin\.com\/en\//);
  assert.match(onboardingScript, /https:\/\/resolvecommunity\.com\/tr\//);
  assert.match(onboardingScript, /https:\/\/resolvecommunity\.com\/en\//);
  assert.match(onboardingScript, /storage\.local\.set\(\{ \[input\.dataset\.setting\]: input\.checked \}\)/);
  assert.match(onboardingScript, /permissions\.request\(\{ origins: requiredOrigins \}\)/);
  assert.doesNotMatch(onboarding, /<script(?![^>]+src=)[^>]*>/i);
  assert.doesNotMatch(onboardingScript, /\bfetch\s*\(|\bXMLHttpRequest\b|\bsendBeacon\b/);
  assert.match(read("src/common/onboarding/onboarding.css"), /prefers-reduced-motion: reduce/);
});

test("Instagram Explore is classified and covered in place with shrouds", () => {
  const routeRules = read("src/common/content/route-rules.js");
  const content = read("src/common/content/content.js");
  const contentCss = read("src/common/content/content.css");
  const popupScript = read("src/common/popup/popup.js");
  const en = JSON.parse(read("src/common/_locales/en/messages.json"));
  const tr = JSON.parse(read("src/common/_locales/tr/messages.json"));

  assert.match(routeRules, /EXPLORE: "explore"/);
  assert.match(routeRules, /pathname === "\/explore" \|\| pathname\.startsWith\("\/explore\/"\)/);
  assert.match(routeRules, /function isInstagramMediaSurface\(route\)/);
  assert.match(routeRules, /function shouldCoverSurfaceInPlace\(route, settings\)/);
  assert.match(routeRules, /function shouldShroudProfileGrids\(route, settings\)/);
  assert.match(content, /shroudProfileGridLinks\(\)/);
  assert.match(content, /INSTAGRAM_STORY_SELECTOR =/);
  assert.match(content, /function shroudInstagramStoryLinks\(\)/);
  assert.match(content, /function cleanInstagramStoryShrouds\(\)/);
  assert.match(content, /currentRoute === rules\.ROUTES\.STORIES/);
  assert.match(content, /settings\.instagramProtectionMode === "strict"/);
  assert.match(routeRules, /function instagramMediaShortcode\(value\)/);
  assert.match(content, /rules\.instagramMediaShortcode\(window\.location\.href\)/);
  // A single Post or Reel opens on its own; only its "more posts" grid is covered.
  assert.match(content, /function instagramMorePostsLinks\(\)/);
  // The post viewer cannot step to the next item (edge arrows or arrow keys).
  assert.match(content, /function markInstagramViewerStepButtons\(\)/);
  assert.match(content, /window\.addEventListener\("keydown", handleInstagramViewerStepKey, true\)/);
  assert.match(contentCss, /\[data-away-instagram-viewer-step\] \{\s*display: none !important;/);
  assert.match(content, /currentRoute === rules\.ROUTES\.INDIVIDUAL_POST && settings\.protectInstagram/);
  assert.doesNotMatch(content, /data-away-instagram-post-classifying/);
  assert.doesNotMatch(contentCss, /data-away-instagram-post-classifying/);
  // Balanced Mode leaves every profile open; Strict Mode covers every grid,
  // the user's own included, so the username is never read.
  assert.match(content, /function balancedProfileIsOpen\(route = currentRoute\)/);
  assert.match(content, /if \(balancedProfileIsOpen\(\) && !isInsideInstagramMessageSurface\(element\)\) \{/);
  assert.doesNotMatch(content, /ownInstagramUsername|ownInstagramProfileIsOpen/);
  // Strict Mode: no single item or story opens; Balanced Mode: one person's
  // story, and a Reel opens alone in the post viewer.
  assert.match(content, /currentRoute === rules\.ROUTES\.INDIVIDUAL_POST \|\| currentRoute === rules\.ROUTES\.STORIES/);
  assert.match(content, /function instagramStoryOwner\(pathname\)/);
  assert.match(content, /owner && owner !== instagramStoryEntry\.owner/);
  assert.match(content, /settings\.instagramProtectionMode !== "balanced" \|\|/);
  assert.match(content, /settings\.tiktokProtectionMode !== "balanced" \|\|/);
  assert.match(content, /startRedirect\(TIKTOK_SAFE_URL\)/);
  // A redirect starts once: repeating location.replace() on every route check
  // kept cancelling the load, so the page never left (seen on YouTube).
  assert.match(content, /if \(!isExtensionContextValid\(\) \|\| redirectIsPending\(\)\) \{/);
  assert.equal((content.match(/window\.location\.replace\(/g) || []).length, 1);
  assert.match(contentCss, /html\[data-away-redirecting\] body \{\s*visibility: hidden !important;/);
  assert.match(content, /data-away-instagram-balanced-profile/);
  assert.match(content, /"away-youtube-mode-changed"/);
  assert.match(popupScript, /function broadcastInstagramMode\(mode\)/);
  assert.match(popupScript, /type: "away-instagram-mode-changed"/);
  assert.match(content, /rules\.shouldShroudProfileGrids\(currentRoute, settings\)/);
  assert.match(content, /rules\.shouldShroudProfileGrids\(detectedRoute, settings\)/);
  assert.match(routeRules, /ROUTES\.EXPLORE\].includes\(route\)\) return "protectInstagram"/);
  assert.match(content, /function applySurfaceShrouds\(\)/);
  assert.match(content, /function applyExploreCurtain\(\)/);
  assert.match(content, /function exploreGridIsPresent\(\)/);
  assert.match(content, /function instagramSurfaceIsCovered\(\)/);
  assert.match(content, /function lockCoveredSurfaceScrolling\(\)/);
  assert.match(content, /function preventCoveredGesture\(event\)/);
  assert.match(content, /shroudInstagramPostArticles\(\)/);
  assert.match(content, /incrementInterventionCount\(currentRoute\)/);
  // Text only, as in the Android app: no shield icon on any cover.
  assert.doesNotMatch(content, /SHIELD_ICON_SVG|createShieldIconElement|createElementNS/);
  assert.match(content, /function renderShroudPresentation\(shroud, withContent, showIcon\)/);
  assert.match(content, /function shroudTarget\(element, withContent = false, showIcon = true, allowFlyoutMedia = false\)/);
  assert.match(content, /const bannerArticle = articles\.find/);
  assert.match(content, /shroudTarget\(article, showsMessage, showsMessage\)/);
  assert.match(content, /showIcon \? "icon" : "blank"/);
  assert.doesNotMatch(contentCss, /away-doomscrollin-shroud-icon/);
  assert.match(contentCss, /\.away-doomscrollin-shroud \.away-doomscrollin-shroud-title,/);
  assert.match(content, /EXPLORE_CURTAIN_ID = "away-doomscrollin-explore-curtain"/);
  assert.match(content, /currentRoute === rules\.ROUTES\.REELS && settings\.protectInstagram/);
  // Strict Mode no longer redirects a single post: a post shared in a message opens.
  assert.doesNotMatch(
    content,
    /currentRoute === rules\.ROUTES\.INDIVIDUAL_POST &&\s*settings\.protectInstagram &&\s*settings\.instagramProtectionMode === "strict"/
  );
  assert.match(content, /function sharedInstagramMessageItem\(target\)/);
  // A Reel the tab was opened with is shown alone in the post viewer; the
  // Reels tab reached inside Instagram still leaves for the inbox.
  assert.match(content, /const PAGE_ENTRY_PATHNAME = window\.location\.pathname;/);
  assert.match(content, /shortcode && openedWithThisReel/);
  assert.match(content, /function singleInstagramMediaUrl\(link\)/);
  assert.match(content, /function sharedTikTokMessageVideoLink\(target\)/);
  assert.match(content, /navigateTo\("https:\/\/www\.instagram\.com\/direct\/inbox\/"\)/);
  assert.doesNotMatch(content, /away-doomscrollin-banner-action/);
  assert.match(content, /exploreGridIsPresent\(\) &&\s*\n\s*!exploreCurtainPaused &&\s*\n\s*!visibleInstagramDialogExists\(\)/);
  assert.match(content, /function isInstagramFlyoutToggle\(target\)/);
  assert.match(content, /function handleInstagramFlyoutClick\(event\)/);
  assert.match(content, /exploreCurtainPaused = true/);
  assert.match(content, /exploreCurtainPaused = false/);
  assert.match(content, /document\.addEventListener\("click", handleInstagramFlyoutClick, true\)/);
  assert.match(content, /function handleShroudedClick\(event\)/);
  assert.match(content, /document\.addEventListener\("click", handleShroudedClick, true\)/);
  assert.match(content, /document\.addEventListener\("pointerdown", handleShroudedClick, true\)/);
  assert.match(content, /document\.addEventListener\("auxclick", handleShroudedClick, true\)/);
  // Covered links cannot escape through the link menu or by dragging.
  assert.match(content, /document\.addEventListener\("contextmenu", handleCoveredLinkEscape, true\)/);
  assert.match(content, /document\.addEventListener\("dragstart", handleCoveredLinkEscape, true\)/);
  assert.match(content, /GRID_SHROUD_SELECTOR = "a\[href\*=\\"\/p\/\\" i\], a\[href\*=\\"\/reel\/\\" i\], a\[href\*=\\"\/tv\/\\" i\]"/);
  // Saved and Your Activity are the user's own pages: never redirected or covered.
  assert.doesNotMatch(content, /isInstagramSavedUrl|isInstagramActivityUrl/);
  assert.doesNotMatch(content, /a\[href\*="\/saved\/" i\]/);
  assert.doesNotMatch(content, /a\[href\*="\/your_activity" i\]/);
  assert.match(content, /function shroudDirectMessageMedia\(\)/);
  // Shared posts and Reels in messages: previews covered in Strict Mode only.
  assert.match(content, /function directMessageMediaIsCovered\(\) \{\s*return settings\.protectInstagram && settings\.instagramProtectionMode === "strict";/);
  assert.match(contentCss, /html\[data-away-instagram-strict\] \[data-away-messages="true"\] img\[aria-hidden="true"\]/);
  assert.match(content, /function isInsideInstagramMessageSurface\(element\)/);
  assert.match(content, /if \(!isInsideInstagramMessageSurface\(link\)\) \{\s*continue;/);
  assert.match(content, /function restoreShroudedTarget\(target\)/);
  assert.match(content, /PREVIOUS_TABINDEX_ATTR/);
  assert.match(content, /PREVIOUS_ARIA_HIDDEN_ATTR/);
  assert.match(contentCss, /\.away-doomscrollin-shroud \.away-doomscrollin-grid-shield-icon/);
  assert.match(content, /function isInstagramFlyoutOpen\(\)/);
  assert.match(content, /function getInstagramFlyoutInfo\(\)/);
  assert.match(content, /const dockedPanelFor = \(anchor\) =>/);
  assert.match(content, /hostRect\.left >= 0/);
  assert.match(content, /function activateInstagramFlyoutPanel\(panel\)/);
  assert.match(content, /function clearInstagramFlyoutPanels\(\)/);
  assert.match(content, /FLYOUT_CLIPPED_SHROUD_ATTR = "data-away-clipped-behind-flyout"/);
  assert.match(content, /function syncInstagramShroudsBehindFlyout\(\)/);
  assert.match(content, /flyoutRight - rect\.left/);
  assert.match(content, /clip-path/);
  assert.match(content, /syncInstagramShroudsBehindFlyout\(\)/);
  assert.match(content, /function getVisibleModalDialogs\(\)/);
  assert.match(content, /activateInstagramFlyoutPanel\(notificationDialog\)/);
  assert.match(content, /NOTIFICATION_MEDIA_ATTR = "data-away-instagram-notification-media"/);
  assert.match(content, /function isInstagramNotificationMediaLink\(link, flyoutElement\)/);
  assert.match(content, /function getInstagramNotificationMediaTarget\(link\)/);
  assert.match(content, /function getInstagramNotificationRowForMedia\(media, flyoutElement\)/);
  assert.match(content, /function getInstagramNotificationRowMediaTarget\(row\)/);
  assert.match(content, /visibleMedia\.length < 2/);
  assert.match(content, /rowRect\.width \* 0\.64/);
  assert.match(content, /function shroudInstagramNotificationMedia\(\)/);
  assert.match(content, /function cleanInstagramNotificationMediaShrouds\(\)/);
  assert.match(content, /shroudTarget\(target, false, true, true\)/);
  assert.match(content, /settings\.instagramProtectionMode !== "strict"/);
  assert.match(content, /getUnshroudedInstagramNotificationMediaTargets\(\)\.length > 0/);
  assert.match(content, /data-away-instagram-strict/);
  assert.match(content, /data-away-flyout/);
  assert.match(contentCss, /data-away-flyout/);
  assert.match(contentCss, /data-away-flyout-elevated/);
  assert.match(contentCss, /z-index: 2147483000 !important/);
  assert.match(contentCss, /data-away-flyout-positioned/);
  assert.match(contentCss, /data-away-instagram-flyout-open/);
  assert.match(contentCss, /data-away-instagram-strict.*:is\(main, \[role="main"\]\) a\[data-away-doomscrollin-shrouded\]/s);
  assert.match(contentCss, /z-index: 2 !important/);
  assert.match(content, /function getExploreGridLinks\(\)/);
  assert.match(content, /curtain\.style\.top = `\$\{minTop\}px`/);
  assert.match(content, /curtain\.style\.width = `\$\{maxRight - minLeft\}px`/);
  assert.doesNotMatch(
    contentCss.match(/\.away-doomscrollin-explore-curtain \{[^}]*\}/)?.[0] ?? "",
    /inset: 0|100vw|100vh/
  );
  assert.doesNotMatch(content, /\beval\s*\(|new\s+Function\s*\(/);
  assert.match(contentCss, /\.away-doomscrollin-shroud \{/);
  assert.match(contentCss, /\[data-away-doomscrollin-shrouded\]/);
  assert.match(contentCss, /\.away-doomscrollin-explore-curtain \{/);
  assert.match(contentCss, /\.away-doomscrollin-surface-banner \{/);
  assert.match(contentCss, /pointer-events: auto !important/);
  assert.match(contentCss, /pointer-events: none !important/);
  for (const key of [
    "homeShroudTitle",
    "homeShroudDescription",
    "exploreShroudTitle",
    "exploreShroudDescription",
    "postShroudTitle",
    "postShroudDescription",
    "reelsShroudTitle",
    "reelsShroudDescription",
    "exploreInterventionTitle",
    "exploreInterventionDescription"
  ]) {
    assert.equal(typeof en[key]?.message, "string", `en.${key}`);
    assert.equal(typeof tr[key]?.message, "string", `tr.${key}`);
  }
  assert.equal(tr.homeShroudTitle.message, "Akış durduruldu");
  assert.equal(tr.exploreShroudTitle.message, "Keşfet durduruldu");
  assert.equal(en.exploreShroudTitle.message, "Explore stopped");
  assert.equal(en.homeShroudTitle.message, "Feed stopped");
});

test("the packaged privacy page accurately describes local-only behavior", () => {
  const privacy = read("src/common/privacy/privacy.html");
  assert.match(privacy, /no telemetry/i);
  assert.match(privacy, /Telemetri, analitik/);
  assert.match(privacy, /Instagram, TikTok, and YouTube origins/);
  assert.match(privacy, /normal YouTube pages is needed to detect single-page navigation into Shorts/);
  assert.match(privacy, /extension storage/i);
  // No account name is read any more, so none is disclosed as read.
  assert.doesNotMatch(privacy, /reads your own username/);
  assert.match(privacy, /form\s+values, account names or passwords/);
  assert.match(privacy, /hesap adlarını ya da\s+parolaları okumaz/);
  // Everything the extension stores is listed, including the menu language and
  // the day streak. No released version could reset statistics, so no reset
  // date is stored or mentioned.
  assert.match(privacy, /the menu language/);
  assert.match(privacy, /for the day streak/);
  assert.doesNotMatch(privacy, /date of that reset/);
  assert.match(privacy, /eklenti depolama alan[ıi]nda/i);
  assert.doesNotMatch(privacy, /<script/i);
});

test("the guide page lists what each mode stops, locally and in both languages", () => {
  const guide = read("src/common/guide/guide.html");
  const guideScript = read("src/common/guide/guide.js");
  const popup = read("src/common/popup/popup.html");
  const en = JSON.parse(read("src/common/_locales/en/messages.json"));
  const tr = JSON.parse(read("src/common/_locales/tr/messages.json"));
  assert.match(popup, /href="\.\.\/guide\/guide\.html" target="_blank"/);
  assert.doesNotMatch(guide, /<script(?![^>]+src=)[^>]*>/i);
  // Nothing is loaded from the web; links go only to the project's own sites.
  assert.doesNotMatch(guide, /src="https?:/i);
  for (const [, href] of guide.matchAll(/href="(https?:[^"]+)"/g)) {
    assert.match(href, /^https:\/\/(awaydoomscrollin\.com|resolvecommunity\.com|buy\.polar\.sh|github\.com\/ResolveCommunity\/AwayDoomscrollin-Browser)\b/, href);
  }
  // About offers a way to reach the project: an e-mail (copied on click), and
  // the source. People write to us; they are not sent to GitHub issues.
  assert.doesNotMatch(popup, /issues\/new/);
  assert.match(popup, /data-copy-email="support@awaydoomscrollin\.com"/);
  assert.match(popup, /href="mailto:support@awaydoomscrollin\.com"/);
  assert.match(popup, /href="https:\/\/github\.com\/ResolveCommunity\/AwayDoomscrollin-Browser"/);
  assert.doesNotMatch(guideScript, /\.set\(|fetch\(|innerHTML/);
  for (const platform of ["instagram", "tiktok", "youtube"]) {
    for (const mode of ["Strict", "Balanced"]) {
      for (const list of ["ProtectedAreas", "AvailableAreas"]) {
        const key = `${platform}${mode}${list}`;
        assert.match(guide, new RegExp(`data-i18n="${key}"`));
        assert.ok(en[key] && tr[key], key);
      }
    }
  }
});

test("texts on the page follow the language chosen in the menu", () => {
  const content = read("src/common/content/content.js");
  for (const target of ["chrome", "firefox"]) {
    const manifest = JSON.parse(read(`src/manifests/${target}.json`));
    const scripts = manifest.content_scripts[0].js;
    assert.ok(scripts.indexOf("popup/popup-messages.js") >= 0, target);
    assert.ok(scripts.indexOf("popup/popup-messages.js") < scripts.indexOf("content/content.js"), target);
  }
  assert.match(content, /setMenuLanguage\(stored\.popupLanguage\)/);
  assert.match(content, /changes\.popupLanguage/);
});

test("YouTube Home explains itself even when the grid is short", () => {
  const content = read("src/common/content/content.js");
  const css = read("src/common/content/content.css");
  // Signed out, Home holds only a small prompt; its grid must still be covered.
  assert.match(content, /function shortYouTubeFeedGrid\(\)/);
  // Measured by its contents, so the room the cover adds cannot flip the
  // choice (the cover jumped up and down when the grid itself was measured).
  assert.match(content, /return contentHeight < 180 \? grid : null;/);
  assert.match(css, /ytd-rich-grid-renderer\[data-away-youtube-shroud\]\s*\{\s*min-height:/);
  // YouTube lifts the channel name above its card; under a cover it showed through.
  assert.match(css, /\[data-away-youtube-shroud\] ytd-channel-name\s*\{\s*z-index: auto !important;/);
});

test("the Firefox package is for desktop Firefox only", () => {
  const firefox = JSON.parse(read("src/manifests/firefox.json"));
  // Not built or tested for Firefox for Android: AMO reads this key and lists
  // the add-on for Android when it is present.
  assert.equal(firefox.browser_specific_settings.gecko_android, undefined);
  assert.equal(firefox.browser_specific_settings.gecko.strict_min_version, "140.0");
});
