(function startAwayDoomscrollinBrowser() {
  "use strict";

  const extensionApi = globalThis.browser || globalThis.chrome;
  const rules = globalThis.AwayDoomscrollinRouteRules;
  const trace = globalThis.AwayDoomscrollinDebugTrace || {
    enabled: false,
    log() {},
    sinceUrlChange() {
      return null;
    },
    time(label, fn) {
      return fn();
    },
    setLeakProbe() {}
  };

  if (!extensionApi || !rules) {
    return;
  }

  const OVERLAY_ID = "away-doomscrollin-intervention";
  const EXPLORE_CURTAIN_ID = "away-doomscrollin-explore-curtain";
  const SURFACE_BANNER_ID = "away-doomscrollin-surface-banner";
  const SHROUD_CLASS = "away-doomscrollin-shroud";
  const SHROUD_TARGET_ATTR = "data-away-doomscrollin-shrouded";
  const NOTIFICATION_MEDIA_ATTR = "data-away-instagram-notification-media";
  const FLYOUT_CLIPPED_SHROUD_ATTR = "data-away-clipped-behind-flyout";
  const TIKTOK_SHROUD_ATTR = "data-away-tiktok-shroud";
  const TIKTOK_FOCUSED_MEDIA_ATTR = "data-away-tiktok-focused-media";
  const TIKTOK_RELATED_MEDIA_ATTR = "data-away-tiktok-related-media";
  const TIKTOK_PREVIOUS_LOOP_ATTR = "data-away-tiktok-previous-loop";
  const YOUTUBE_SHROUD_ATTR = "data-away-youtube-shroud";
  const YOUTUBE_FOCUSED_MEDIA_ATTR = "data-away-youtube-focused-media";
  const YOUTUBE_RELATED_MEDIA_ATTR = "data-away-youtube-related-media";
  const YOUTUBE_PREVIOUS_LOOP_ATTR = "data-away-youtube-previous-loop";
  const YOUTUBE_STATIC_SHORT_ATTR = "data-away-youtube-static-short";
  const PREVIOUS_TABINDEX_ATTR = "data-away-previous-tabindex";
  const PREVIOUS_ARIA_HIDDEN_ATTR = "data-away-previous-aria-hidden";
  const GRID_SHROUD_SELECTOR = "a[href*=\"/p/\" i], a[href*=\"/reel/\" i], a[href*=\"/tv/\" i]";
  const INSTAGRAM_STORY_SELECTOR = "a[href^=\"/stories/\" i], a[href*=\"instagram.com/stories/\" i]";
  const INSTAGRAM_STORY_TRAY_ATTR = "data-away-instagram-story-tray";
  // Structural classification only: these selectors and signatures hold in
  // every UI language. Never match localized text, placeholders or labels.
  // Instagram's only single-line text inputs are search fields; comments use
  // <textarea> and the DM composer is a contenteditable role="textbox".
  const INSTAGRAM_SEARCH_INPUT_SELECTOR =
    "input:not([type='checkbox']):not([type='radio']):not([type='file']):not([type='hidden']):not([type='submit'])";
  const INSTAGRAM_MESSAGE_SELECTOR = "[aria-roledescription='message']";
  // Leading coordinates of Instagram's Reels glyph (left-nav icon and the clip
  // badge on quoted Reels in chats differ only in the second decimal).
  const INSTAGRAM_REELS_GLYPH_PREFIXES = [[22.935, 7.468], [22.942, 7.464]];
  const ROUTE_CHECK_INTERVAL_MS = 500;
  const ROOT_SCROLL_ARM_DELAY_MS = 900;
  const ROOT_SCROLL_THRESHOLD_PX = 4;
  const TOUCH_THRESHOLD_PX = 12;
  const WHEEL_THRESHOLD_PX = 6;

  let settings = rules.normalizeSettings();
  let currentRoute = rules.ROUTES.OUTSIDE_SUPPORTED_SITES;
  let overlayReason = null;
  let lastLocation = "";
  // The path this document was loaded with (after any server redirect). A
  // later SPA navigation changes location.pathname but not this.
  const PAGE_ENTRY_PATHNAME = window.location.pathname;
  // Where Strict Mode sends a blocked item: a page with no feed.
  const INSTAGRAM_SAFE_URL = "https://www.instagram.com/direct/inbox/";
  const TIKTOK_SAFE_URL = "https://www.tiktok.com/messages";
  const YOUTUBE_SAFE_URL = "https://www.youtube.com/feed/you";
  // Balanced Mode lets one person's story (or one highlight) play; the viewer
  // moving on to the next person ends it. Set when the story viewer opens.
  let instagramStoryEntry = null;
  let lastInterventionToken = null;
  let lastRootScrollY = 0;
  let rootScrollReadyAt = 0;
  let touchStartY = null;
  let previousDocumentOverflow = "";
  let previousBodyOverflow = "";
  let immediateRepairScheduled = false;
  let exploreCurtainPaused = false;
  let youtubeWatchProbeStartedAt = 0;
  let youtubeWatchClassification = "unknown";

  function isExtensionContextValid() {
    try {
      return Boolean(extensionApi?.runtime?.id);
    } catch {
      return false;
    }
  }

  async function loadSettings() {
    if (!isExtensionContextValid()) {
      return rules.normalizeSettings();
    }
    try {
      const stored = await extensionApi.storage.local.get(null);
      setMenuLanguage(stored.popupLanguage);
      const normalized = rules.normalizeSettings(stored);
      const legacyKeys = rules.LEGACY_INSTAGRAM_SETTING_KEYS.filter((key) =>
        Object.prototype.hasOwnProperty.call(stored, key)
      );

      if (typeof stored.protectInstagram !== "boolean" && isExtensionContextValid()) {
        await extensionApi.storage.local.set({ protectInstagram: normalized.protectInstagram });
      }
      if (stored.instagramProtectionMode !== "strict" &&
        stored.instagramProtectionMode !== "balanced" &&
        isExtensionContextValid()) {
        await extensionApi.storage.local.set({
          instagramProtectionMode: normalized.instagramProtectionMode
        });
      }
      if (stored.tiktokProtectionMode !== "strict" &&
        stored.tiktokProtectionMode !== "balanced" &&
        isExtensionContextValid()) {
        await extensionApi.storage.local.set({
          tiktokProtectionMode: normalized.tiktokProtectionMode
        });
      }
      if (stored.youtubeProtectionMode !== "strict" &&
        stored.youtubeProtectionMode !== "balanced" &&
        isExtensionContextValid()) {
        await extensionApi.storage.local.set({
          youtubeProtectionMode: normalized.youtubeProtectionMode
        });
      }
      if (legacyKeys.length > 0 && isExtensionContextValid()) {
        await extensionApi.storage.local.remove(legacyKeys);
      }
      return normalized;
    } catch {
      return rules.normalizeSettings();
    }
  }

  // Texts on the page follow the language chosen in the extension menu, as
  // the menu itself does; until one is chosen, the browser's language.
  const messageCatalog = globalThis.AwayDoomscrollinPopupMessages || null;
  let menuLanguage = null;

  function setMenuLanguage(value) {
    menuLanguage = value === "tr" || value === "en" ? value : null;
  }

  function message(key, substitutions) {
    const chosen = !substitutions && menuLanguage ? messageCatalog?.[menuLanguage]?.[key] : null;
    return chosen || extensionApi.i18n.getMessage(key, substitutions) || key;
  }

  function createElement(tagName, className, text) {
    const element = document.createElement(tagName);
    if (className) {
      element.className = className;
    }
    if (typeof text === "string") {
      element.textContent = text;
    }
    return element;
  }


  function websiteUrl() {
    const language = extensionApi.i18n.getUILanguage().toLowerCase().startsWith("tr") ? "tr" : "en";
    return `https://awaydoomscrollin.com/${language}/`;
  }

  function restorePageScrolling() {
    document.documentElement.style.overflow = previousDocumentOverflow;
    if (document.body) {
      document.body.style.overflow = previousBodyOverflow;
    }
  }

  function removeOverlay() {
    const existing = document.getElementById(OVERLAY_ID);
    if (existing) {
      existing.remove();
    }
    overlayReason = null;
    restorePageScrolling();
    applyExploreCurtain();
  }

  // A page load takes longer than the gap between two route checks, and on
  // YouTube every DOM change starts a check. Calling location.replace() again
  // while the first load is pending cancels and restarts it, so the page
  // never leaves. Each redirect is therefore started once; the guard lapses
  // after a few seconds in case the browser dropped the navigation.
  const REDIRECT_GUARD_MS = 4000;
  let pendingRedirect = null;

  function redirectIsPending() {
    return Boolean(pendingRedirect) && performance.now() < pendingRedirect.until;
  }

  function startRedirect(url, replace = true) {
    if (redirectIsPending()) {
      return;
    }
    pendingRedirect = { url, until: performance.now() + REDIRECT_GUARD_MS };
    if (replace) {
      window.location.replace(url);
    } else {
      window.location.assign(url);
    }
  }

  function navigateTo(url) {
    removeSurfaceShrouds();
    removeOverlay();
    startRedirect(url, false);
  }

  function isDirectMediaLink(element) {
    if (!(element instanceof Element)) {
      return false;
    }
    const selector = "a[href*='/reel' i], a[href*='/p/' i], a[href*='/tv/' i]";
    return Boolean(
      element.matches(selector) ||
      element.closest(selector) ||
      (element.hasAttribute("data-away-direct-media") &&
        (element.querySelector(selector) || isSharedMessageCard(element)))
    );
  }

  function isInsideInstagramMessageSurface(element) {
    return element instanceof Element && Boolean(
      window.location.pathname.startsWith("/direct/") ||
      element.closest("[data-away-messages='true'], [aria-roledescription='message']")
    );
  }

  function restoreShroudedTarget(target) {
    if (!(target instanceof Element)) {
      return;
    }
    target.removeAttribute(SHROUD_TARGET_ATTR);
    target.removeAttribute(INSTAGRAM_STORY_TRAY_ATTR);
    target.removeAttribute("data-away-direct-media");
    target.removeAttribute(NOTIFICATION_MEDIA_ATTR);
    const previousTabIndex = target.getAttribute(PREVIOUS_TABINDEX_ATTR);
    const previousAriaHidden = target.getAttribute(PREVIOUS_ARIA_HIDDEN_ATTR);
    if (previousTabIndex === "__missing__" || previousTabIndex === null) {
      target.removeAttribute("tabindex");
    } else {
      target.setAttribute("tabindex", previousTabIndex);
    }
    if (previousAriaHidden === "__missing__" || previousAriaHidden === null) {
      target.removeAttribute("aria-hidden");
    } else {
      target.setAttribute("aria-hidden", previousAriaHidden);
    }
    target.removeAttribute(PREVIOUS_TABINDEX_ATTR);
    target.removeAttribute(PREVIOUS_ARIA_HIDDEN_ATTR);
  }

  function removeSurfaceShrouds(preserveDirectMedia = false) {
    // Instagram updates the URL before unmounting the outgoing feed. Keep its
    // existing covers until those nodes disappear, including during DM entry.
    const preserveTarget = (target) => preserveDirectMedia && settings.protectInstagram &&
      ((directMessageMediaIsCovered() && isInsideInstagramMessageSurface(target) &&
        isDirectMediaLink(target)) || (
        window.location.pathname.startsWith("/direct/") &&
        target instanceof Element && target.matches("article") &&
        !target.matches("[aria-roledescription='message']")
      ) || (
        settings.instagramProtectionMode === "strict" &&
        target instanceof Element &&
        target.hasAttribute(NOTIFICATION_MEDIA_ATTR)
      ));
    for (const shroud of Array.from(document.querySelectorAll(`.${SHROUD_CLASS}`))) {
      if (preserveTarget(shroud.parentElement)) {
        continue;
      }
      shroud.remove();
    }
    for (const target of Array.from(document.querySelectorAll(`[${SHROUD_TARGET_ATTR}]`))) {
      if (preserveTarget(target)) {
        continue;
      }
      restoreShroudedTarget(target);
    }
  }

  function surfaceBannerMessageKeys() {
    if (rules.platformForRoute(currentRoute) === "youtube") {
      if (currentRoute === rules.ROUTES.YOUTUBE_HOME) {
        return ["youtubeHomeShroudTitle", "youtubeHomeShroudDescription"];
      }
      if (currentRoute === rules.ROUTES.YOUTUBE_SUBSCRIPTIONS) {
        return ["youtubeSubscriptionsShroudTitle", "youtubeSubscriptionsShroudDescription"];
      }
      return ["youtubeShortShroudTitle", "youtubeShortShroudDescription"];
    }
    if (rules.platformForRoute(currentRoute) === "tiktok") {
      return ["tiktokShroudTitle", "tiktokShroudDescription"];
    }
    if (currentRoute === rules.ROUTES.EXPLORE) {
      return ["exploreShroudTitle", "exploreShroudDescription"];
    }
    if (currentRoute === rules.ROUTES.HOME_FEED) {
      return [
        "homeShroudTitle",
        settings.instagramProtectionMode === "strict"
          ? "homeStrictShroudDescription"
          : "homeShroudDescription"
      ];
    }
    if (currentRoute === rules.ROUTES.INDIVIDUAL_POST) {
      return ["postShroudTitle", "postShroudDescription"];
    }
    return ["reelsShroudTitle", "reelsShroudDescription"];
  }

  // Balanced Mode leaves profiles (the user's own included) fully open: each
  // post or Reel opens on its own and cannot step to the next one. Strict
  // Mode covers every profile grid, the user's own and Saved included.
  function balancedProfileIsOpen(route = currentRoute) {
    return route === rules.ROUTES.PROFILE_OR_OTHER &&
      settings.protectInstagram &&
      settings.instagramProtectionMode === "balanced";
  }

  function renderShroudPresentation(shroud, withContent, showIcon) {
    const presentation = withContent ? "message" : showIcon ? "icon" : "blank";
    if (shroud.dataset.awayPresentation === presentation) {
      return;
    }
    shroud.dataset.awayPresentation = presentation;
    shroud.replaceChildren();

    // Text only, no icon or badge, as in the Android app: a shield read like
    // a security alert at the moment the user is tempted.
    if (withContent) {
      const content = createElement("div", "away-doomscrollin-shroud-content");
      const [titleKey, descriptionKey] = surfaceBannerMessageKeys();
      content.append(
        createElement("p", "away-doomscrollin-shroud-title", message(titleKey)),
        createElement("p", "away-doomscrollin-shroud-description", message(descriptionKey))
      );
      shroud.append(content);
    } else if (showIcon) {
      // Empty: plain black on grid cells; drawn as a disc in the story tray.
      shroud.append(createElement("span", "away-doomscrollin-grid-shield-icon"));
    }
  }

  // Card covers take the corner radius of the thumbnail they hide (YouTube and
  // TikTok cards are rounded, Instagram grid cells are square), so a covered
  // card keeps the site's own shape. Only a thumbnail spanning most of the
  // card counts, and only a small fixed radius: round avatars (50%) are left
  // to their own covers. Measured once, when the cover is created.
  function matchShroudCorners(element, shroud) {
    const media = element.querySelector("img, video, picture, yt-thumbnail-view-model");
    if (!media) {
      return;
    }
    const targetRect = element.getBoundingClientRect();
    const mediaRect = media.getBoundingClientRect();
    if (targetRect.width <= 0 || mediaRect.width < targetRect.width * 0.6) {
      return;
    }
    for (let node = media; node && node !== element; node = node.parentElement) {
      const radius = window.getComputedStyle(node).borderTopLeftRadius;
      if (radius === "0px") {
        continue;
      }
      const pixels = parseFloat(radius);
      if (radius.endsWith("px") && pixels > 0 && pixels <= 24) {
        shroud.style.setProperty("border-radius", `${pixels}px`, "important");
      }
      return;
    }
  }

  function shroudTarget(element, withContent = false, showIcon = true, allowFlyoutMedia = false) {
    if (!(element instanceof Element) || element.id === OVERLAY_ID || element.closest(`#${OVERLAY_ID}`)) {
      return;
    }
    // Hard invariant for Balanced mode: nothing on a profile is covered.
    // Message attachments keep their independent protection.
    if (balancedProfileIsOpen() && !isInsideInstagramMessageSurface(element)) {
      return;
    }
    // Never shroud anything inside the navigation, flyout drawers, or outside main on Instagram,
    // except direct message media attachments (shared reels/posts in chats)
    if (
      rules.platformForRoute(currentRoute) === "instagram" &&
      isInsideInstagramLeftNav(element) &&
      !allowFlyoutMedia
    ) {
      return;
    }
    if (
      rules.platformForRoute(currentRoute) === "instagram" &&
      isInsideInstagramNavOrFlyout(element) &&
      !isDirectMediaLink(element) &&
      !allowFlyoutMedia
    ) {
      return;
    }
    const existingShroud = element.querySelector(`:scope > .${SHROUD_CLASS}`);
    if (element.hasAttribute(SHROUD_TARGET_ATTR) && existingShroud) {
      renderShroudPresentation(existingShroud, withContent, showIcon);
      return;
    }
    if (!element.hasAttribute(PREVIOUS_TABINDEX_ATTR)) {
      element.setAttribute(
        PREVIOUS_TABINDEX_ATTR,
        element.hasAttribute("tabindex") ? element.getAttribute("tabindex") : "__missing__"
      );
    }
    if (!element.hasAttribute(PREVIOUS_ARIA_HIDDEN_ATTR)) {
      element.setAttribute(
        PREVIOUS_ARIA_HIDDEN_ATTR,
        element.hasAttribute("aria-hidden") ? element.getAttribute("aria-hidden") : "__missing__"
      );
    }
    element.setAttribute(SHROUD_TARGET_ATTR, "");
    element.setAttribute("tabindex", "-1");
    element.setAttribute("aria-hidden", "true");
    const shroud = createElement("div", SHROUD_CLASS);
    shroud.setAttribute("role", "presentation");
    renderShroudPresentation(shroud, withContent, showIcon);

    element.append(shroud);
    if (!withContent) {
      matchShroudCorners(element, shroud);
    }

    const video = element.querySelector("video");
    if (video) {
      try {
        video.pause();
      } catch {}
    }
  }

  function exploreGridIsPresent() {
    const main = document.querySelector("main, [role=\"main\"]");
    return Boolean(main ? main.querySelector(GRID_SHROUD_SELECTOR) : document.querySelector(GRID_SHROUD_SELECTOR));
  }

  function getExploreGridLinks() {
    const main = document.querySelector("main, [role=\"main\"]");
    const container = main || document;
    return Array.from(container.querySelectorAll(GRID_SHROUD_SELECTOR)).filter((link) => {
      if (link.closest("nav, aside, header, [role='dialog'], [aria-modal='true'], [data-away-flyout], [data-away-messages]")) {
        return false;
      }
      if (isInsideInstagramNavOrFlyout(link)) {
        return false;
      }
      return true;
    });
  }

  function getInstagramSidebarRight() {
    return cachedForPass("sidebarRight", measureInstagramSidebarRight);
  }

  function measureInstagramSidebarRight() {
    const main = document.querySelector("main, [role=\"main\"]");
    if (main) {
      const mr = main.getBoundingClientRect();
      if (mr.left >= 50 && mr.left <= 450) {
        return Math.round(mr.left);
      }
    }
    for (const nav of document.querySelectorAll("nav, aside, [role='navigation']")) {
      const nr = nav.getBoundingClientRect();
      if (nr.left < 50 && nr.width > 50) {
        return Math.round(nr.right);
      }
    }
    return window.innerWidth >= 1264 ? 244 : 72;
  }

  function isInsideInstagramLeftNav(target) {
    if (!(target instanceof Element)) {
      return false;
    }
    if (target.closest("nav, aside, [role='navigation'], [data-away-flyout='true']")) {
      return true;
    }
    const sidebarRight = getInstagramSidebarRight();
    const rect = target.getBoundingClientRect();
    if (rect.right <= sidebarRight && rect.width > 0) {
      const main = document.querySelector("main, [role='main']");
      if (!main || !main.contains(target)) {
        return true;
      }
    }
    return false;
  }

  function cleanInstagramLeftNav() {
    for (const shroud of Array.from(document.querySelectorAll(`.${SHROUD_CLASS}`))) {
      if (
        isInsideInstagramLeftNav(shroud.parentElement) &&
        !(settings.instagramProtectionMode === "strict" &&
          shroud.parentElement?.hasAttribute(NOTIFICATION_MEDIA_ATTR))
      ) {
        shroud.remove();
      }
    }
    for (const target of Array.from(document.querySelectorAll(`[${SHROUD_TARGET_ATTR}]`))) {
      if (
        isInsideInstagramLeftNav(target) &&
        !(settings.instagramProtectionMode === "strict" && target.hasAttribute(NOTIFICATION_MEDIA_ATTR))
      ) {
        restoreShroudedTarget(target);
      }
    }
  }

  function isSearchFocused() {
    const active = document.activeElement;
    return active instanceof Element &&
      active.matches(INSTAGRAM_SEARCH_INPUT_SELECTOR) &&
      !active.closest("[data-away-messages='true']");
  }

  function getExploreTopHeaderBottom() {
    const searchInputs = document.querySelectorAll(
      `main ${INSTAGRAM_SEARCH_INPUT_SELECTOR}, [role='main'] ${INSTAGRAM_SEARCH_INPUT_SELECTOR}`
    );
    for (const input of searchInputs) {
      const rect = input.getBoundingClientRect();
      if (rect.top >= 0 && rect.top < 160 && rect.left >= 40 && rect.width > 50) {
        const header = input.closest("header, [role='banner'], nav") || input.parentElement;
        const hRect = header ? header.getBoundingClientRect() : rect;
        return Math.max(Math.round(rect.bottom + 8), Math.round(hRect.bottom));
      }
    }
    const main = document.querySelector("main, [role=\"main\"]");
    if (main) {
      const header = main.querySelector("header, [role='banner']");
      if (header) {
        const hr = header.getBoundingClientRect();
        if (hr.top >= 0 && hr.top < 160 && hr.height > 0) {
          return Math.round(hr.bottom);
        }
      }
    }
    return 0;
  }

  function applyExploreCurtain() {
    const onExplore =
      settings.protectInstagram && currentRoute === rules.ROUTES.EXPLORE;
    if (!onExplore) {
      const existing = document.getElementById(EXPLORE_CURTAIN_ID);
      if (existing) {
        existing.remove();
      }
      return;
    }

    // Ensure floating messages widget at bottom-right is elevated above the curtain
    getInstagramFloatingMessagesInfo();

    // Release the curtain while Instagram shows its own flyout panels
    // (notifications, search flyout, dialogs, active search) so they stay fully usable.
    const flyoutInfo = getInstagramFlyoutInfo();
    const flyoutOpen = flyoutInfo.isOpen;
    const searchActive = isSearchFocused();
    const showsCurtain =
      !overlayReason &&
      onExplore &&
      exploreGridIsPresent() &&
      !exploreCurtainPaused &&
      !visibleInstagramDialogExists() &&
      !flyoutOpen &&
      !searchActive;

    const existing = document.getElementById(EXPLORE_CURTAIN_ID);
    if (!showsCurtain) {
      if (existing) {
        existing.remove();
      }
      if (flyoutOpen || searchActive || exploreCurtainPaused) {
        restorePageScrolling();
      }
      return;
    }

    const gridLinks = getExploreGridLinks();
    if (gridLinks.length === 0) {
      if (existing) {
        existing.remove();
      }
      return;
    }

    // Determine the rightmost boundary of the sidebar and any open drawer
    const sidebarRight = getInstagramSidebarRight();
    const effectiveLeft = flyoutInfo.right > 0 ? Math.max(sidebarRight, flyoutInfo.right) : sidebarRight;

    const topHeaderBottom = getExploreTopHeaderBottom();

    let minGridLeft = Infinity;
    let minGridTop = Infinity;
    let maxGridRight = -Infinity;
    let maxGridBottom = -Infinity;

    for (const link of gridLinks) {
      const rect = link.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) {
        continue;
      }
      if (rect.right <= effectiveLeft) {
        continue;
      }
      minGridLeft = Math.min(minGridLeft, rect.left);
      maxGridRight = Math.max(maxGridRight, rect.right);
      if (rect.bottom >= 0) {
        minGridTop = Math.min(minGridTop, rect.top);
        maxGridBottom = Math.max(maxGridBottom, rect.bottom);
      }
    }

    if (!Number.isFinite(minGridLeft) || !Number.isFinite(maxGridRight) || maxGridRight <= minGridLeft) {
      if (existing) {
        existing.remove();
      }
      return;
    }

    // Strictly match the actual media grid coordinates so the curtain never spills
    // into empty margins or covers areas where there are no posts
    let minLeft = Math.max(effectiveLeft, Math.floor(minGridLeft));
    let maxRight = Math.min(window.innerWidth, Math.ceil(maxGridRight));
    let minTop = Math.max(topHeaderBottom, Number.isFinite(minGridTop) ? Math.floor(minGridTop) : topHeaderBottom);
    let maxBottom = Number.isFinite(maxGridBottom) && maxGridBottom > minTop
      ? Math.min(window.innerHeight, Math.ceil(maxGridBottom))
      : window.innerHeight;

    if (!Number.isFinite(minLeft) || maxRight - minLeft < 40 || maxBottom - minTop < 40) {
      if (existing) {
        existing.remove();
      }
      return;
    }

    const curtain = existing || createElement("div", "away-doomscrollin-explore-curtain");
    if (!existing) {
      curtain.id = EXPLORE_CURTAIN_ID;
      curtain.setAttribute("role", "presentation");
      curtain.setAttribute("data-route", currentRoute);

      const banner = createElement("div", "away-doomscrollin-surface-banner");
      banner.id = SURFACE_BANNER_ID;
      banner.setAttribute("role", "status");
      const [titleKey, descriptionKey] = surfaceBannerMessageKeys();
      banner.append(
        createElement("p", "away-doomscrollin-shroud-title", message(titleKey)),
        createElement("p", "away-doomscrollin-shroud-description", message(descriptionKey))
      );
      curtain.append(banner);
      (document.body || document.documentElement).append(curtain);
    }

    curtain.style.top = `${minTop}px`;
    curtain.style.left = `${minLeft}px`;
    curtain.style.width = `${maxRight - minLeft}px`;
    curtain.style.height = `${maxBottom - minTop}px`;

    for (const link of gridLinks) {
      shroudTarget(link);
    }
  }

  function shroudExploreGridLinks() {
    for (const link of getExploreGridLinks()) {
      shroudTarget(link);
    }
  }

  // The Home story tray no longer renders /stories/ anchors: each ring is a
  // role="button" list item holding the avatar <img> and the ring <canvas>.
  // Match that structure instead of localized aria-labels.
  function instagramStoryTrayItems() {
    if (currentRoute !== rules.ROUTES.HOME_FEED) {
      return [];
    }
    return Array.from(
      document.querySelectorAll("main li [role='button'], [role='main'] li [role='button']")
    ).filter((item) =>
      !item.closest("article") &&
      item.querySelector("canvas") &&
      item.querySelector("img")
    );
  }

  function shroudInstagramStoryLinks() {
    for (const link of document.querySelectorAll(INSTAGRAM_STORY_SELECTOR)) {
      shroudTarget(link);
      // Ringed story links (profile highlights, avatars with a live story)
      // get the same round cover as the Home tray.
      if (link.hasAttribute(SHROUD_TARGET_ATTR) && link.querySelector("canvas") && link.querySelector("img")) {
        link.setAttribute(INSTAGRAM_STORY_TRAY_ATTR, "");
        placeStoryShroudDisc(link);
      }
    }
    for (const item of instagramStoryTrayItems()) {
      item.setAttribute(INSTAGRAM_STORY_TRAY_ATTR, "");
      shroudTarget(item);
      placeStoryShroudDisc(item);
    }
  }

  // The tray cover is drawn as a disc over the round avatar, like the story
  // ring it replaces. Position and size are measured from the avatar so the
  // disc follows Instagram's tray at every width. Written only on change.
  function placeStoryShroudDisc(item) {
    const shroud = item.querySelector(`:scope > .${SHROUD_CLASS}`);
    const avatar = item.querySelector("img");
    if (!shroud || !avatar) {
      return;
    }
    const itemRect = item.getBoundingClientRect();
    const avatarRect = avatar.getBoundingClientRect();
    if (itemRect.width <= 0 || avatarRect.width <= 0) {
      return;
    }
    const geometry = [
      Math.round(avatarRect.left + avatarRect.width / 2 - itemRect.left),
      Math.round(avatarRect.top + avatarRect.height / 2 - itemRect.top),
      Math.round(Math.min(avatarRect.width + 8, itemRect.width))
    ];
    // A username line sits under tray and highlight avatars; small story
    // avatars elsewhere have none, so they get no placeholder bar.
    const hasLabel = itemRect.bottom - avatarRect.bottom >= 14;
    const signature = `${geometry.join(",")},${hasLabel}`;
    if (shroud.dataset.awayStoryDisc === signature) {
      return;
    }
    shroud.dataset.awayStoryDisc = signature;
    shroud.toggleAttribute("data-away-story-label", hasLabel);
    shroud.style.setProperty("--away-story-x", `${geometry[0]}px`);
    shroud.style.setProperty("--away-story-y", `${geometry[1]}px`);
    shroud.style.setProperty("--away-story-size", `${geometry[2]}px`);
  }

  function cleanInstagramStoryShrouds() {
    for (const target of document.querySelectorAll(`[${SHROUD_TARGET_ATTR}]`)) {
      if (!target.matches(INSTAGRAM_STORY_SELECTOR) && !target.hasAttribute(INSTAGRAM_STORY_TRAY_ATTR)) {
        continue;
      }
      const shroud = target.querySelector(`:scope > .${SHROUD_CLASS}`);
      if (shroud) {
        shroud.remove();
      }
      target.removeAttribute(INSTAGRAM_STORY_TRAY_ATTR);
      restoreShroudedTarget(target);
    }
  }

  function isInstagramNotificationMediaLink(link, flyoutElement) {
    if (!(link instanceof Element) || !link.matches(GRID_SHROUD_SELECTOR)) {
      return false;
    }
    if (
      link.closest("main, [role='main'], nav, aside, header, [role='navigation'], [data-away-messages='true']")
    ) {
      return false;
    }
    if (flyoutElement?.contains(link) || link.closest("[data-away-flyout='true']")) {
      return true;
    }
    const rect = link.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 && rect.left >= 40 && rect.right <= 650;
  }

  function getInstagramNotificationMediaTarget(link) {
    const visibleMedia = Array.from(link.querySelectorAll("img, video, canvas")).filter((item) => {
      const rect = item.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    });
    // A notification row can contain both the sender avatar and the post cover.
    // Instagram places the content preview on the right, so prefer the rightmost
    // visible media node and leave the avatar available as communication context.
    visibleMedia.sort((left, right) =>
      right.getBoundingClientRect().right - left.getBoundingClientRect().right
    );
    const media = visibleMedia[0];
    if (!media) {
      return null;
    }

    const linkRect = link.getBoundingClientRect();
    if (
      linkRect.width > 0 &&
      linkRect.height > 0 &&
      linkRect.width <= 180 &&
      linkRect.height <= 180
    ) {
      return link;
    }

    let current = media.parentElement;
    let boundedTarget = null;
    while (current && current !== link.parentElement) {
      const rect = current.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0 && rect.width <= 180 && rect.height <= 180) {
        boundedTarget = current;
      }
      if (current === link) {
        break;
      }
      current = current.parentElement;
    }
    return boundedTarget;
  }

  function getInstagramNotificationRowForMedia(media, flyoutElement) {
    if (!(media instanceof Element)) {
      return null;
    }
    if (
      media.closest("main, [role='main'], nav, aside, header, [role='navigation'], [data-away-messages='true']")
    ) {
      return null;
    }
    const mediaRect = media.getBoundingClientRect();
    if (
      mediaRect.width < 20 ||
      mediaRect.height < 20 ||
      mediaRect.width > 140 ||
      mediaRect.height > 140
    ) {
      return null;
    }

    let current = media.parentElement;
    while (current && current !== document.body && current !== document.documentElement) {
      if (current.matches("main, [role='main'], nav, aside, header, [role='navigation'], [data-away-messages='true']")) {
        return null;
      }
      const rect = current.getBoundingClientRect();
      // A notification row is a row-sized block inside the structurally
      // detected side panel; its wording is never inspected.
      const isInsideDetectedFlyout = Boolean(
        flyoutElement?.contains(current) || current.closest("[data-away-flyout='true']")
      );
      if (
        rect.width >= 220 &&
        rect.width <= 600 &&
        rect.height >= 38 &&
        rect.height <= 180 &&
        isInsideDetectedFlyout
      ) {
        return current;
      }
      current = current.parentElement;
    }
    return null;
  }

  function getInstagramNotificationRowMediaTarget(row) {
    if (!(row instanceof Element)) {
      return null;
    }
    const rowRect = row.getBoundingClientRect();
    const visibleMedia = Array.from(row.querySelectorAll("img, video, canvas")).filter((item) => {
      const rect = item.getBoundingClientRect();
      return rect.width >= 20 && rect.height >= 20 && rect.width <= 140 && rect.height <= 140;
    });
    if (visibleMedia.length < 2) {
      return null;
    }
    visibleMedia.sort((left, right) =>
      right.getBoundingClientRect().right - left.getBoundingClientRect().right
    );
    const preview = visibleMedia[0];
    const previewRect = preview.getBoundingClientRect();
    if (previewRect.left + (previewRect.width / 2) < rowRect.left + (rowRect.width * 0.64)) {
      return null;
    }

    let current = preview.parentElement;
    let boundedTarget = null;
    while (current && current !== row) {
      const rect = current.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0 && rect.width <= 180 && rect.height <= 180) {
        boundedTarget = current;
      }
      current = current.parentElement;
    }
    return boundedTarget;
  }

  function getUnshroudedInstagramNotificationMediaTargets() {
    if (
      !settings.protectInstagram ||
      settings.instagramProtectionMode !== "strict" ||
      rules.platformForRoute(currentRoute) !== "instagram"
    ) {
      return [];
    }
    const flyoutElement = getInstagramFlyoutInfo().element;
    const targets = [];
    for (const link of document.querySelectorAll(GRID_SHROUD_SELECTOR)) {
      if (!isInstagramNotificationMediaLink(link, flyoutElement)) {
        continue;
      }
      const target = getInstagramNotificationMediaTarget(link);
      if (
        target &&
        !target.hasAttribute(SHROUD_TARGET_ATTR) &&
        !targets.includes(target)
      ) {
        targets.push(target);
      }
    }

    // Current Instagram notification cards do not always expose a /p/ or
    // /reel/ link on their thumbnail. Fall back to the row layout: avatars sit
    // on the left, while the post/reel preview is the rightmost square media.
    const seenRows = new Set();
    for (const media of document.querySelectorAll("img, video, canvas")) {
      const row = getInstagramNotificationRowForMedia(media, flyoutElement);
      if (!row || seenRows.has(row)) {
        continue;
      }
      seenRows.add(row);
      const target = getInstagramNotificationRowMediaTarget(row);
      if (
        target &&
        !target.hasAttribute(SHROUD_TARGET_ATTR) &&
        !targets.includes(target)
      ) {
        targets.push(target);
      }
    }
    return targets;
  }

  function shroudInstagramNotificationMedia() {
    for (const target of getUnshroudedInstagramNotificationMediaTargets()) {
      target.setAttribute(NOTIFICATION_MEDIA_ATTR, "");
      shroudTarget(target, false, true, true);
    }
  }

  function cleanInstagramNotificationMediaShrouds() {
    for (const target of document.querySelectorAll(`[${NOTIFICATION_MEDIA_ATTR}]`)) {
      const shroud = target.querySelector(`:scope > .${SHROUD_CLASS}`);
      if (shroud) {
        shroud.remove();
      }
      restoreShroudedTarget(target);
    }
  }

  function shroudInstagramPostArticles() {
    const articles = Array.from(document.querySelectorAll("main article, [role=\"main\"] article"));
    const bannerArticle = articles.find((article) => {
      const rect = article.getBoundingClientRect();
      return rect.height > 0 && rect.bottom > 0 && rect.top < window.innerHeight;
    }) || articles[0];

    for (const article of articles) {
      const showsMessage = article === bannerArticle;
      shroudTarget(article, showsMessage, showsMessage);
    }
  }

  // Removes post/Reel grid covers outside message surfaces, keeping targets the
  // caller still wants covered. Story, notification and message covers stay.
  function cleanInstagramGridShrouds(keepTarget) {
    for (const target of Array.from(document.querySelectorAll(`[${SHROUD_TARGET_ATTR}]`))) {
      if (!target.matches(GRID_SHROUD_SELECTOR) || keepTarget(target) ||
        isInsideInstagramMessageSurface(target) || target.hasAttribute(NOTIFICATION_MEDIA_ATTR)) {
        continue;
      }
      target.querySelector(`:scope > .${SHROUD_CLASS}`)?.remove();
      restoreShroudedTarget(target);
    }
  }

  // On a single Post or Reel page: links to any other post or Reel in the page
  // content, i.e. the "More posts from ..." grid. Links to the item itself
  // (timestamp, permalink) are left alone.
  function instagramMorePostsLinks() {
    const current = rules.instagramMediaShortcode(window.location.href);
    return Array.from(document.querySelectorAll(
      `main :is(${GRID_SHROUD_SELECTOR}), [role="main"] :is(${GRID_SHROUD_SELECTOR})`
    )).filter((link) => {
      if (isInsideInstagramMessageSurface(link) || link.closest("header, nav, [role='tablist']")) {
        return false;
      }
      const shortcode = rules.instagramMediaShortcode(link.href);
      return Boolean(shortcode) && shortcode !== current && Boolean(link.querySelector("img, video"));
    });
  }

  function shroudProfileGridLinks() {
    for (const link of Array.from(document.querySelectorAll(GRID_SHROUD_SELECTOR))) {
      // Profile chrome (avatar, follow/message buttons, highlight stories, tablist)
      // must stay usable; only media cells inside the grid are covered.
      if (
        link.closest(
          "header, nav, aside, [role='navigation'], [role='tablist'], [role='dialog'], [aria-modal='true'], [data-away-flyout], [data-away-messages]"
        )
      ) {
        continue;
      }
      if (link.getAttribute("role") === "tab" || link.closest("[role='tab']")) {
        continue;
      }
      if (isInsideInstagramNavOrFlyout(link)) {
        continue;
      }
      shroudTarget(link);
    }
  }

  function shroudDebugSnapshot() {
    return {
      route: currentRoute,
      protectInstagram: settings.protectInstagram,
      instagramProtectionMode: settings.instagramProtectionMode,
      balancedProfileIsOpen: balancedProfileIsOpen(),
      gridLinks: document.querySelectorAll(GRID_SHROUD_SELECTOR).length,
      shrouded: document.querySelectorAll(`[${SHROUD_TARGET_ATTR}]`).length,
      shroudsInDom: document.querySelectorAll(`.${SHROUD_CLASS}`).length
    };
  }

  function eventTargetsShroudedElement(event) {
    if (!(event?.target instanceof Element)) {
      return false;
    }
    const host = event.target.closest(`[${SHROUD_TARGET_ATTR}]`);
    if (host) {
      return true;
    }
    // Clicking the shroud layer itself also counts: it sits inside the host.
    return Boolean(event.target.closest(`.${SHROUD_CLASS}`));
  }

  function isInstagramStoryUrl(url) {
    try {
      const parsed = new URL(url, window.location.origin);
      const host = parsed.hostname.toLowerCase().replace(/\.$/, "");
      return ["www.instagram.com", "instagram.com", "m.instagram.com"].includes(host) &&
        (parsed.pathname === "/stories" || parsed.pathname.startsWith("/stories/"));
    } catch {
      return false;
    }
  }

  const INSTAGRAM_SHARED_MEDIA_LINK_SELECTOR = "a[href*='/reel' i], a[href*='/p/' i], a[href*='/tv/' i]";

  // The single-item page for a shared Post or Reel. Instagram serves Reel
  // links (/reel/ID, /reels/ID) through its scrolling Reels viewer, so a Reel
  // opens in the post viewer (/p/ID), which shows that one item.
  function singleInstagramMediaUrl(link) {
    let parsed;
    try {
      parsed = new URL(link.getAttribute("href") || "", window.location.origin);
    } catch {
      return null;
    }
    const match = parsed.pathname.match(/\/(p|tv|reels?)\/([^/?#]+)/i);
    if (!match) {
      return null;
    }
    const kind = match[1].toLowerCase() === "tv" ? "tv" : "p";
    return `${window.location.origin}/${kind}/${encodeURIComponent(match[2])}/`;
  }

  // Balanced Mode: a Post or Reel shared in a message is something sent to
  // the user on purpose, so the card opens that one item. Strict Mode opens no
  // shared media; the covered card stays closed. Returns the card's link, the
  // card itself when Instagram renders it without a link, or null.
  function sharedInstagramMessageItem(target) {
    if (!(target instanceof Element) || !settings.protectInstagram ||
      settings.instagramProtectionMode !== "balanced" ||
      rules.platformForRoute(currentRoute) !== "instagram") {
      return null;
    }
    const card = target.closest("[data-away-direct-media]");
    const link = target.closest(INSTAGRAM_SHARED_MEDIA_LINK_SELECTOR) ||
      (card && (card.matches(INSTAGRAM_SHARED_MEDIA_LINK_SELECTOR)
        ? card
        : card.querySelector(INSTAGRAM_SHARED_MEDIA_LINK_SELECTOR)));
    const item = link || card;
    if (!item || !isInsideInstagramMessageSurface(item) || isInsideInstagramLeftNav(item) ||
      item.closest("nav, aside, [role='navigation'], [role='tablist'], [role='tab'], header")) {
      return null;
    }
    return item;
  }

  // TikTok, Balanced Mode: a video shared in Messages opens alone in Focused
  // Viewing. Strict Mode keeps it covered.
  function sharedTikTokMessageVideoLink(target) {
    if (!(target instanceof Element) || !settings.protectTikTok ||
      settings.tiktokProtectionMode !== "balanced" ||
      currentRoute !== rules.ROUTES.TIKTOK_MESSAGES) {
      return null;
    }
    const link = target.closest("a[href]");
    return link && rules.classifySupportedUrl(link.href) === rules.ROUTES.TIKTOK_VIDEO ? link : null;
  }

  function openSharedItem(event, url) {
    if (event.cancelable) {
      event.preventDefault();
    }
    event.stopImmediatePropagation();
    if (event.type === "click") {
      navigateTo(url);
    }
  }

  function handleShroudedClick(event) {
    if (rules.platformForRoute(currentRoute) === "tiktok" && !settings.protectTikTok) {
      return;
    }
    const target = event?.target;

    const sharedVideo = sharedTikTokMessageVideoLink(target);
    if (sharedVideo) {
      openSharedItem(event, sharedVideo.href);
      return;
    }

    const sharedItem = sharedInstagramMessageItem(target);
    if (sharedItem) {
      const url = sharedItem.matches("a[href]") ? singleInstagramMediaUrl(sharedItem) : null;
      if (url) {
        openSharedItem(event, url);
      }
      // A shared card without a link is opened by Instagram itself; a single
      // Post or Reel page is never redirected.
      return;
    }

    if (eventTargetsShroudedElement(event)) {
      if (event.cancelable) {
        event.preventDefault();
      }
      event.stopImmediatePropagation();
      return;
    }

    if (!settings.protectInstagram || !(target instanceof Element)) {
      return;
    }

    // Balanced Mode: a Reel picked from a profile, Saved, search or the
    // notifications opens alone in the post viewer. Instagram would open it in
    // its scrolling Reels viewer, which leads on to the next Reel.
    if (settings.instagramProtectionMode === "balanced" &&
      rules.platformForRoute(currentRoute) === "instagram") {
      const reelLink = target.closest("a[href*='/reel/' i], a[href*='/reels/' i]");
      const url = reelLink && rules.instagramMediaShortcode(reelLink.href)
        ? singleInstagramMediaUrl(reelLink)
        : null;
      if (url && !isInsideInstagramLeftNav(reelLink)) {
        openSharedItem(event, url);
        return;
      }
    }

    if (settings.instagramProtectionMode === "strict") {
      const storyLink = target.closest(INSTAGRAM_STORY_SELECTOR);
      if (storyLink && isInstagramStoryUrl(storyLink.href || storyLink.getAttribute("href"))) {
        if (event.cancelable) {
          event.preventDefault();
        }
        event.stopImmediatePropagation();
        navigateTo("https://www.instagram.com/direct/inbox/");
      }
    }
  }

  function getDirectMediaContainer(link) {
    if (!(link instanceof Element)) {
      return link;
    }
    if (isInsideInstagramLeftNav(link)) {
      return link;
    }
    let current = link;
    let card = link;

    while (current && current !== document.body && current !== document.documentElement) {
      if (
        current.matches &&
        (current.matches("nav, aside, [role='navigation'], [role='tablist'], [role='tab'], header") ||
         current.id === OVERLAY_ID ||
         current.id === EXPLORE_CURTAIN_ID)
      ) {
        break;
      }
      if (isInsideInstagramLeftNav(current)) {
        break;
      }

      const rect = current.getBoundingClientRect();
      if (rect.left < getInstagramSidebarRight() && (!document.querySelector("main, [role='main']")?.contains(current))) {
        break;
      }

      const isCardDimensions =
        (rect.width === 0 && rect.height === 0) ||
        (rect.width >= 80 && rect.width <= 550 && rect.height >= 60 && rect.height <= 850);

      // The chat bubble itself (aria-roledescription="message", not localized)
      // is the boundary: covering it would hide the sender's own words.
      const hasReactionButtons = current.matches(INSTAGRAM_MESSAGE_SELECTOR) ||
        Boolean(current.querySelector(INSTAGRAM_MESSAGE_SELECTOR));

      // Stop at the attachment boundary, before a message row or the chat panel.
      if (current !== link && (
        !isCardDimensions || hasReactionButtons ||
        current.matches("[role='row'], [role='dialog'], [data-away-messages], [data-away-flyout]") ||
        current.querySelector("input, textarea, [contenteditable='true'], [role='textbox']") ||
        current.querySelectorAll("a[href*='/reel' i], a[href*='/p/' i], a[href*='/tv/' i]").length > 1
      )) {
        break;
      }

      if (isCardDimensions && !hasReactionButtons) {
        if (current.querySelector("video, img, canvas")) {
          card = current;
        }
      }

      if (current.parentElement) {
        const parentHasReactions = current.parentElement.matches(INSTAGRAM_MESSAGE_SELECTOR);
        if (parentHasReactions && card !== link) {
          break;
        }
      }

      current = current.parentElement;
    }

    return card;
  }

  function isSharedMessageCard(card) {
    if (!(card instanceof Element) || !card.matches("div[role='button']")) {
      return false;
    }
    const inMessages = window.location.pathname.startsWith("/direct/") ||
      card.closest("[data-away-messages='true']");
    if (!inMessages || card.closest("nav, header, [role='navigation']") ||
      card.querySelector("input, textarea, [contenteditable='true'], [role='textbox']")) {
      return false;
    }
    // Full shares include an author; quoted reels can contain only a preview
    // and a clip icon. Match the innermost card so reply wrappers stay usable.
    const author = Array.from(card.querySelectorAll("a[href]")).some((link) => {
      try {
        const url = new URL(link.getAttribute("href"), window.location.origin);
        return url.origin === window.location.origin && /^\/[^/]+\/$/.test(url.pathname);
      } catch {
        return false;
      }
    });
    const preview = Array.from(card.querySelectorAll("img")).some((image) =>
      Number(image.getAttribute("width")) >= 100 && Number(image.getAttribute("height")) >= 100
    );
    const avatar = Array.from(card.querySelectorAll("img")).some((image) =>
      Number(image.getAttribute("width")) > 0 && Number(image.getAttribute("width")) <= 64
    );
    const clip = Array.from(card.querySelectorAll("svg")).some((icon) =>
      icon.closest("div[role='button']") === card && isInstagramReelsGlyph(icon)
    );
    return preview && ((author && avatar) || clip);
  }

  function svgLeadingNumbers(svg) {
    const data = svg.querySelector("path")?.getAttribute("d") || "";
    return (data.match(/-?\d*\.?\d+/g) || []).slice(0, 2).map(Number);
  }

  // Recognises the Reels glyph by its geometry, compared against the left-nav
  // Reels link when present (self-updating if Instagram redraws the icon) and
  // against known signatures otherwise. Language independent by construction.
  function isInstagramReelsGlyph(svg) {
    if (!(svg instanceof SVGElement) || svg.getAttribute("viewBox") !== "0 0 24 24") {
      return false;
    }
    const [x, y] = svgLeadingNumbers(svg);
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      return false;
    }
    const references = [...INSTAGRAM_REELS_GLYPH_PREFIXES];
    const navIcon = document.querySelector("a[href^='/reels/' i] svg");
    if (navIcon && navIcon !== svg) {
      const navPrefix = svgLeadingNumbers(navIcon);
      if (navPrefix.length === 2) references.push(navPrefix);
    }
    return references.some(([refX, refY]) =>
      Math.abs(refX - x) <= 0.05 && Math.abs(refY - y) <= 0.05
    );
  }

  // Posts and Reels shared in messages were sent to the user on purpose and
  // always open on their own. Strict Mode still covers their thumbnails, so a
  // busy group chat does not become a second feed to tap through; Balanced
  // Mode shows them.
  function directMessageMediaIsCovered() {
    return settings.protectInstagram && settings.instagramProtectionMode === "strict";
  }

  function cleanDirectMessageMediaShrouds() {
    for (const target of Array.from(document.querySelectorAll(`[${SHROUD_TARGET_ATTR}]`))) {
      if (!target.hasAttribute("data-away-direct-media") &&
        !(isInsideInstagramMessageSurface(target) && isDirectMediaLink(target))) {
        continue;
      }
      target.querySelector(`:scope > .${SHROUD_CLASS}`)?.remove();
      restoreShroudedTarget(target);
    }
  }

  function shroudDirectMessageMedia() {
    if (!settings.protectInstagram) {
      return;
    }
    if (!directMessageMediaIsCovered()) {
      cleanDirectMessageMediaShrouds();
      return;
    }
    // applySurfaceShrouds cleans the left rail once per pass before this runs.
    for (const card of document.querySelectorAll("div[role='button']")) {
      if (isSharedMessageCard(card)) {
        card.setAttribute("data-away-direct-media", "");
        shroudTarget(card);
      }
    }
    const selector = "a[href*='/reel' i], a[href*='/p/' i], a[href*='/tv/' i]";
    for (const link of Array.from(document.querySelectorAll(selector))) {
      if (!isInsideInstagramMessageSurface(link)) {
        continue;
      }
      if (isInsideInstagramLeftNav(link)) {
        continue;
      }
      if (
        link.closest(
          "nav, aside, [role='navigation'], [data-away-flyout='true'], [role='tablist'], [role='tab'], header"
        )
      ) {
        continue;
      }
      const card = getDirectMediaContainer(link);
      if (isInsideInstagramLeftNav(card)) {
        continue;
      }
      // A shared preview can wrap the permalink rather than live inside it.
      // Mark that bounded card so the message-panel exemption and cleanup retain it.
      card.setAttribute("data-away-direct-media", "");
      shroudTarget(card);
      if (card !== link) {
        shroudTarget(link);
      }
    }
  }

  function tikTokSurfaceIsCovered() {
    return settings.protectTikTok &&
      currentRoute === rules.ROUTES.TIKTOK_FEED;
  }

  function tikTokFocusedVideoIsOpen() {
    return rules.shouldFocusTikTokVideo(currentRoute, settings);
  }

  function getVisibleModalDialogs() {
    const dialogSelectors = [
      '[role="dialog"]',
      '[aria-modal="true"]',
      '#login-modal',
      '#loginModalContentContainer',
      '#loginContainer',
      '[id*="modal-overlay"]',
      '[class*="tux-modal"]',
      '[class*="ModalContent"]',
      '[class*="DivModalContent"]'
    ];
    return Array.from(document.querySelectorAll(dialogSelectors.join(", "))).filter((element) => {
      if (element.id === OVERLAY_ID || element.id === EXPLORE_CURTAIN_ID) {
        return false;
      }
      const rect = element.getBoundingClientRect();
      const style = window.getComputedStyle(element);
      return rect.width > 0 && rect.height > 0 && style.display !== "none" && style.visibility !== "hidden";
    });
  }

  function visibleModalDialogExists() {
    return getVisibleModalDialogs().length > 0;
  }

  function cleanTikTokShrouds(keepTarget = () => false) {
    for (const target of Array.from(document.querySelectorAll(`[${TIKTOK_SHROUD_ATTR}]`))) {
      if (keepTarget(target)) {
        continue;
      }
      const shroud = target.querySelector(`:scope > .${SHROUD_CLASS}`);
      if (shroud) {
        shroud.remove();
      }
      restoreShroudedTarget(target);
      target.removeAttribute(TIKTOK_SHROUD_ATTR);
    }
  }

  function restoreTikTokFocusedMedia(element) {
    if (element instanceof HTMLVideoElement && element.hasAttribute(TIKTOK_PREVIOUS_LOOP_ATTR)) {
      element.loop = element.getAttribute(TIKTOK_PREVIOUS_LOOP_ATTR) === "true";
      element.removeAttribute(TIKTOK_PREVIOUS_LOOP_ATTR);
    }
    element.removeAttribute(TIKTOK_FOCUSED_MEDIA_ATTR);
    element.removeAttribute(TIKTOK_RELATED_MEDIA_ATTR);
  }

  function cleanTikTokFocusedState() {
    document.documentElement.removeAttribute("data-away-tiktok-focused-video");
    for (const element of document.querySelectorAll(
      `[${TIKTOK_FOCUSED_MEDIA_ATTR}], [${TIKTOK_RELATED_MEDIA_ATTR}]`
    )) {
      restoreTikTokFocusedMedia(element);
    }
  }

  function getTikTokMainSurface() {
    const selectors = [
      "main",
      "[role='main']",
      "[id^='main-content-']",
      "[data-e2e='short-drama-page']",
      "[data-e2e='browse-page']",
      "[data-e2e='live-page']"
    ];
    const candidates = Array.from(document.querySelectorAll(selectors.join(", ")))
      .filter((element) => {
        if (element.closest("nav, aside, header, [role='dialog'], [aria-modal='true']")) {
          return false;
        }
        const rect = element.getBoundingClientRect();
        return rect.width >= 240 && rect.height >= 180;
      });
    return candidates.sort((left, right) => {
      const a = left.getBoundingClientRect();
      const b = right.getBoundingClientRect();
      return (b.width * b.height) - (a.width * a.height);
    })[0] || null;
  }

  // LIVE result cards link to the site root and open the room by script, so
  // they carry no /video/ path. TikTok's own result markers find them in
  // every language; the size check leaves small avatar links alone.
  const TIKTOK_LIVE_CARD_LINK_SELECTOR =
    "[data-e2e='search_live-item'] a, [data-e2e='search_top-item'] a";

  function tikTokMediaLinks() {
    // A profile's playlist cards open a sequence of videos, so they are
    // media links too.
    const links = new Set(Array.from(document.querySelectorAll(
      "a[href*='/video/' i], a[href*='/photo/' i], a[href*='/playlist/' i]"
    )).filter((link) => !link.closest("nav, header")));
    for (const link of document.querySelectorAll(TIKTOK_LIVE_CARD_LINK_SELECTOR)) {
      if (links.has(link) || link.closest("nav, header") || !link.querySelector("img, canvas, video")) {
        continue;
      }
      const rect = link.getBoundingClientRect();
      if (rect.width >= 100 && rect.height >= 100) {
        links.add(link);
      }
    }
    return Array.from(links);
  }

  function shroudTikTokMediaLinks() {
    for (const link of tikTokMediaLinks()) {
      link.setAttribute(TIKTOK_SHROUD_ATTR, "");
      shroudTarget(link);
    }
  }

  function pauseTikTokMedia(except = null) {
    for (const video of document.querySelectorAll("video")) {
      if (video === except) continue;
      try {
        video.pause();
      } catch {}
    }
  }

  function applyTikTokFocusedVideo() {
    document.documentElement.setAttribute("data-away-tiktok-focused-video", "");
    const currentVideoId = rules.tikTokVideoId(window.location.href);
    const videos = Array.from(document.querySelectorAll("video"));
    for (const element of document.querySelectorAll(
      `[${TIKTOK_FOCUSED_MEDIA_ATTR}], [${TIKTOK_RELATED_MEDIA_ATTR}]`
    )) {
      restoreTikTokFocusedMedia(element);
    }

    for (const link of tikTokMediaLinks()) {
      const linkedVideoId = rules.tikTokVideoId(link.href);
      if (linkedVideoId && currentVideoId && linkedVideoId !== currentVideoId) {
        link.setAttribute(TIKTOK_RELATED_MEDIA_ATTR, "");
      }
    }

    const exactVideos = currentVideoId
      ? videos.filter((video) => {
          const link = video.closest("a[href*='/video/' i], a[href*='/photo/' i]");
          return link && rules.tikTokVideoId(link.href) === currentVideoId;
        })
      : [];
    const browseVideos = Array.from(document.querySelectorAll(
      "[data-e2e='browse-video'] video, [data-e2e='video-player'] video"
    ));
    const candidates = exactVideos.length > 0 ? exactVideos : browseVideos.length > 0 ? browseVideos : videos;
    const viewportArea = (video) => {
      const rect = video.getBoundingClientRect();
      const width = Math.max(0, Math.min(rect.right, window.innerWidth) - Math.max(rect.left, 0));
      const height = Math.max(0, Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0));
      return width * height;
    };
    const primary = candidates.sort((left, right) => {
      const a = left.getBoundingClientRect();
      const b = right.getBoundingClientRect();
      return (viewportArea(right) - viewportArea(left)) ||
        ((b.width * b.height) - (a.width * a.height));
    })[0] || null;
    if (primary) {
      primary.setAttribute(TIKTOK_PREVIOUS_LOOP_ATTR, String(primary.loop));
      primary.loop = true;
      primary.setAttribute(TIKTOK_FOCUSED_MEDIA_ATTR, "");
    }
    pauseTikTokMedia(primary);
  }

  function cleanYouTubeShrouds(keepTarget = () => false) {
    for (const target of Array.from(document.querySelectorAll(`[${YOUTUBE_SHROUD_ATTR}]`))) {
      if (keepTarget(target)) continue;
      const shroud = target.querySelector(`:scope > .${SHROUD_CLASS}`);
      if (shroud) shroud.remove();
      restoreShroudedTarget(target);
      target.removeAttribute(YOUTUBE_SHROUD_ATTR);
    }
  }

  function youtubeShortLinks() {
    return Array.from(document.querySelectorAll(
      "a[href^='/shorts/' i], a[href*='youtube.com/shorts/' i]"
    )).filter((link) => !link.closest("nav, #guide, ytd-mini-guide-renderer"));
  }

  // The video card (any length) that a link belongs to.
  function youtubeMediaCard(link) {
    if (!(link instanceof Element)) return null;
    return link.closest([
      "ytd-rich-item-renderer",
      "ytd-video-renderer",
      "ytd-grid-video-renderer",
      "ytd-reel-item-renderer",
      "ytm-shorts-lockup-view-model",
      "ytm-video-with-context-renderer",
      "yt-lockup-view-model",
      "ytd-compact-video-renderer"
    ].join(", ")) || link;
  }

  function youtubeShortCard(link) {
    if (!(link instanceof Element)) return null;
    const card = link.closest([
      "ytd-rich-item-renderer",
      "ytd-video-renderer",
      "ytd-grid-video-renderer",
      "ytd-reel-item-renderer",
      "ytm-shorts-lockup-view-model",
      "ytm-video-with-context-renderer",
      "yt-lockup-view-model",
      "ytd-compact-video-renderer"
    ].join(", "));
    if (!card) return link;
    // A card is a Short only when its own thumbnail opens a Short. A long
    // video whose card merely mentions a Short somewhere (a description link,
    // a remix credit) must keep its cover visible.
    const thumbnail = Array.from(card.querySelectorAll("a[href]")).find((anchor) =>
      anchor.querySelector("img, yt-image, yt-thumbnail-view-model, ytd-thumbnail")
    );
    if (thumbnail && thumbnail !== link &&
      rules.classifySupportedUrl(thumbnail.href) !== rules.ROUTES.YOUTUBE_SHORTS) {
      return null;
    }
    return card;
  }

  function youtubeShortShelves() {
    return Array.from(document.querySelectorAll([
      "ytd-reel-shelf-renderer",
      "ytd-rich-shelf-renderer[is-shorts]",
      "ytm-reel-shelf-renderer"
    ].join(", ")));
  }

  function youtubeShortTargets() {
    const shelves = youtubeShortShelves();
    const targets = new Set(shelves);
    for (const link of youtubeShortLinks()) {
      if (shelves.some((shelf) => shelf.contains(link))) continue;
      const card = youtubeShortCard(link);
      if (card) targets.add(card);
    }
    return Array.from(targets);
  }

  function youtubeStrictNotificationMediaTargets() {
    if (!settings.protectYoutubeShorts || settings.youtubeProtectionMode !== "strict") {
      return [];
    }
    // Strict Mode keeps long videos available, so notification thumbnails stay
    // visible. Only a notification that links to a Short is covered. Most
    // notifications carry no link at all; a Short opened from one of those is
    // still stopped by the /shorts/ route guard, so no viewing loop starts.
    const shortsCoveredByRoute = rules.shouldShroudYouTubeShorts(currentRoute, settings);
    return Array.from(document.querySelectorAll(
      "ytd-notification-renderer yt-img-shadow:not(#avatar)"
    )).filter((target) => {
      const notification = target.closest("ytd-notification-renderer");
      if (!notification?.querySelector("a[href*='/shorts/' i]")) return false;
      // Where the route covers Shorts, the enclosing /shorts/ link card already is.
      if (shortsCoveredByRoute && target.closest("a[href*='/shorts/' i]")) return false;
      const rect = target.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    });
  }

  // A whole Shorts shelf is a large block: it carries the explanation, while
  // single Shorts cards keep the compact shield icon.
  const YOUTUBE_SHORTS_SHELF_SELECTOR = "ytd-reel-shelf-renderer, ytd-rich-shelf-renderer[is-shorts]";

  function shroudYouTubeTargets(targets) {
    for (const target of targets) {
      target.setAttribute(YOUTUBE_SHROUD_ATTR, "");
      shroudTarget(target, target.matches(YOUTUBE_SHORTS_SHELF_SELECTOR));
    }
  }

  // Debug-trace leak probe: everything Strict mode promises to keep off
  // screen for the route the address bar shows *now* (not the route the
  // content script last applied), so lag between the two shows up as a leak.
  function youtubeLeakCandidates() {
    if (!settings.protectYoutubeShorts || settings.youtubeProtectionMode !== "strict") {
      return [];
    }
    const route = rules.classifySupportedUrl(window.location.href);
    if (rules.platformForRoute(route) !== "youtube") {
      return [];
    }
    const found = [];
    // Home cards and watch recommendations count whenever they are painted,
    // whatever the URL says: YouTube keeps the outgoing page on screen after
    // the address has already changed.
    for (const element of document.querySelectorAll(
      "ytd-browse[page-subtype='home'] ytd-rich-item-renderer"
    )) {
      found.push({ kind: "home-item", element });
    }
    for (const element of document.querySelectorAll(
      "#secondary :is(ytd-compact-video-renderer, yt-lockup-view-model, ytd-reel-shelf-renderer)"
    )) {
      found.push({ kind: "watch-related", element });
    }
    if (route !== rules.ROUTES.YOUTUBE_WATCH) {
      for (const element of document.querySelectorAll("video")) {
        if (!element.paused) found.push({ kind: "playing-video", element });
      }
    }
    if (route !== rules.ROUTES.YOUTUBE_WATCH && route !== rules.ROUTES.YOUTUBE_SHORTS) {
      for (const element of youtubeShortTargets()) {
        found.push({ kind: "short", element });
      }
    }
    return found;
  }

  // The grid of Home or Subscriptions.
  const YOUTUBE_FEED_GRID_SELECTOR = [
    "ytd-browse[page-subtype='home']:not([hidden]) ytd-rich-grid-renderer",
    "ytd-browse[page-subtype='subscriptions']:not([hidden]) ytd-rich-grid-renderer"
  ].join(", ");

  // Signed out, or with watch history off, Home holds only a small prompt and
  // no surface is tall enough for the explanation. Then the grid itself is
  // covered and content.css gives it room. Its size is read from its contents,
  // not from the grid: the room added by the cover must not change the choice,
  // or the cover would jump between the grid and the page on every check.
  function shortYouTubeFeedGrid() {
    const grid = document.querySelector(YOUTUBE_FEED_GRID_SELECTOR);
    if (!grid || grid.getBoundingClientRect().width < 300) return null;
    const contents = grid.querySelector(":scope #contents");
    const contentHeight = contents ? contents.getBoundingClientRect().height : 0;
    return contentHeight < 180 ? grid : null;
  }

  function getYouTubeMainSurface() {
    const shortGrid = shortYouTubeFeedGrid();
    if (shortGrid) return shortGrid;
    const candidates = Array.from(document.querySelectorAll([
      "ytd-browse[page-subtype='home'] ytd-rich-grid-renderer",
      "ytd-browse[page-subtype='home'] #contents",
      "ytd-browse[page-subtype='subscriptions'] ytd-rich-grid-renderer",
      "ytd-browse[page-subtype='subscriptions'] #contents",
      "ytd-two-column-browse-results-renderer #primary",
      "main",
      "[role='main']"
    ].join(", "))).filter((element) => {
      const rect = element.getBoundingClientRect();
      return rect.width >= 300 && rect.height >= 180;
    });
    return candidates.sort((left, right) => {
      const a = left.getBoundingClientRect();
      const b = right.getBoundingClientRect();
      return (b.width * b.height) - (a.width * a.height);
    })[0] || null;
  }

  function pauseYouTubeMedia(except = null, onlyShortSurfaces = false) {
    const media = onlyShortSurfaces
      ? [
          ...youtubeShortTargets(),
          ...document.querySelectorAll(`[${YOUTUBE_STATIC_SHORT_ATTR}]`)
        ].flatMap((target) => Array.from(target.querySelectorAll("video")))
      : Array.from(document.querySelectorAll("video"));
    for (const video of new Set(media)) {
      if (video === except) continue;
      try {
        video.pause();
      } catch {}
    }
  }

  function youtubeWatchMetadataKind() {
    if (currentRoute !== rules.ROUTES.YOUTUBE_WATCH) return "unknown";
    const currentId = rules.youtubeVideoId(window.location.href);
    const metadataUrls = Array.from(document.querySelectorAll(
      "link[rel='canonical'][href], meta[property='og:url'][content], meta[itemprop='url'][content]"
    )).map((element) => element.href || element.content).filter(Boolean);
    let sawMatchingWatchMetadata = false;

    for (const value of metadataUrls) {
      const metadataId = rules.youtubeVideoId(value);
      if (currentId && metadataId && currentId !== metadataId) continue;
      const route = rules.classifySupportedUrl(value);
      // A Short may expose both a regular /watch URL and a /shorts canonical
      // during YouTube's SPA transition. Never let an earlier generic watch
      // signal overrule a later, more specific Shorts signal.
      if (route === rules.ROUTES.YOUTUBE_SHORTS) return "short";
      if (route === rules.ROUTES.YOUTUBE_WATCH) sawMatchingWatchMetadata = true;
    }

    if (document.querySelector("ytd-watch-flexy[is-shorts], ytd-shorts, [is-shorts-video]")) {
      return "short";
    }
    return sawMatchingWatchMetadata ? "video" : "unknown";
  }

  function restoreYouTubeFocusedMedia(element) {
    if (element instanceof HTMLVideoElement && element.hasAttribute(YOUTUBE_PREVIOUS_LOOP_ATTR)) {
      element.loop = element.getAttribute(YOUTUBE_PREVIOUS_LOOP_ATTR) === "true";
      element.removeAttribute(YOUTUBE_PREVIOUS_LOOP_ATTR);
    }
    element.removeAttribute(YOUTUBE_FOCUSED_MEDIA_ATTR);
    element.removeAttribute(YOUTUBE_RELATED_MEDIA_ATTR);
  }

  function cleanYouTubeFocusedState() {
    for (const element of document.querySelectorAll(
      `[${YOUTUBE_FOCUSED_MEDIA_ATTR}], [${YOUTUBE_RELATED_MEDIA_ATTR}]`
    )) {
      restoreYouTubeFocusedMedia(element);
    }
  }

  function applyYouTubeFocusedShort() {
    const currentId = rules.youtubeVideoId(window.location.href);
    cleanYouTubeFocusedState();
    const candidates = Array.from(document.querySelectorAll(
      "video.html5-main-video, #movie_player video, video"
    ));
    const primary = candidates.sort((left, right) => {
      const a = left.getBoundingClientRect();
      const b = right.getBoundingClientRect();
      return (b.width * b.height) - (a.width * a.height);
    })[0] || null;
    if (primary) {
      primary.setAttribute(YOUTUBE_PREVIOUS_LOOP_ATTR, String(primary.loop));
      // Focused Viewing is one deliberate play, not an automatic loop of the
      // same clip. The viewer can still replay it manually when useful.
      primary.loop = false;
      primary.setAttribute(YOUTUBE_FOCUSED_MEDIA_ATTR, "");
    }
    for (const link of document.querySelectorAll("a[href]")) {
      const linkedId = rules.youtubeVideoId(link.href);
      if (!linkedId || !currentId || linkedId === currentId) continue;
      const target = youtubeMediaCard(link);
      if (target) target.setAttribute(YOUTUBE_RELATED_MEDIA_ATTR, "");
    }
    pauseYouTubeMedia(primary);
  }

  function disableYouTubeAutoplay() {
    const toggle = document.querySelector(
      ".ytp-autonav-toggle-button[aria-checked='true']"
    );
    if (toggle instanceof HTMLElement) {
      try {
        toggle.click();
      } catch {}
    }
  }

  function restoreYouTubeIntentionalLinks() {
    for (const link of document.querySelectorAll("a[data-away-youtube-original-href]")) {
      const original = link.getAttribute("data-away-youtube-original-href");
      if (original) link.setAttribute("href", original);
      link.removeAttribute("data-away-youtube-original-href");
    }
    for (const target of document.querySelectorAll(`[${YOUTUBE_STATIC_SHORT_ATTR}]`)) {
      target.removeAttribute(YOUTUBE_STATIC_SHORT_ATTR);
    }
  }

  function prepareYouTubeIntentionalLinks() {
    for (const link of youtubeShortLinks()) {
      const id = rules.youtubeVideoId(link.href);
      if (!id) continue;
      if (!link.hasAttribute("data-away-youtube-original-href")) {
        link.setAttribute("data-away-youtube-original-href", link.getAttribute("href") || link.href);
      }
      link.setAttribute("href", `/watch?v=${encodeURIComponent(id)}&away_focused=1`);
      const card = youtubeShortCard(link);
      if (card) card.setAttribute(YOUTUBE_STATIC_SHORT_ATTR, "");
    }
  }

  function clearYouTubeDocumentState() {
    for (const attribute of [
      "data-away-youtube-protected",
      "data-away-youtube-strict",
      "data-away-youtube-home-covered",
      "data-away-youtube-focused-short",
      "data-away-youtube-single-watch",
      "data-away-youtube-playlist",
      "data-away-youtube-watch-classifying",
      "data-away-youtube-intentional-grid"
    ]) {
      document.documentElement.removeAttribute(attribute);
    }
    cleanYouTubeShrouds();
    cleanYouTubeFocusedState();
    restoreYouTubeIntentionalLinks();
  }

  function applySurfaceShrouds() {
    const onYouTube = rules.platformForRoute(currentRoute) === "youtube";
    if (onYouTube) {
      // Home (both modes) and Subscriptions (Strict Mode) are covered whole.
      const homeCovered = rules.shouldCoverYouTubeHome(currentRoute, settings) ||
        rules.shouldCoverYouTubeSubscriptions(currentRoute, settings);
      const shortsShrouded = rules.shouldShroudYouTubeShorts(currentRoute, settings);
      const intentionalGrid = rules.shouldAllowIntentionalYouTubeShorts(currentRoute, settings);
      const focusedShort = currentRoute === rules.ROUTES.YOUTUBE_WATCH &&
        settings.protectYoutubeShorts && settings.youtubeProtectionMode === "balanced" &&
        youtubeWatchClassification === "short";
      // A long video plays on its own in both modes: nothing follows it.
      const singleWatch = currentRoute === rules.ROUTES.YOUTUBE_WATCH &&
        settings.protectYoutubeShorts && youtubeWatchClassification === "video";
      const notificationTargets = youtubeStrictNotificationMediaTargets();

      document.documentElement.toggleAttribute(
        "data-away-youtube-protected",
        settings.protectYoutubeShorts
      );
      document.documentElement.toggleAttribute(
        "data-away-youtube-strict",
        settings.protectYoutubeShorts && settings.youtubeProtectionMode === "strict"
      );
      document.documentElement.toggleAttribute("data-away-youtube-home-covered", homeCovered);
      document.documentElement.toggleAttribute("data-away-youtube-focused-short", focusedShort);
      document.documentElement.toggleAttribute("data-away-youtube-single-watch", singleWatch);
      document.documentElement.toggleAttribute(
        "data-away-youtube-playlist",
        currentRoute === rules.ROUTES.YOUTUBE_WATCH &&
          new URLSearchParams(window.location.search).has("list")
      );
      document.documentElement.toggleAttribute("data-away-youtube-intentional-grid", intentionalGrid);

      if (!focusedShort) cleanYouTubeFocusedState();
      if (!intentionalGrid) restoreYouTubeIntentionalLinks();

      if (homeCovered) {
        const mainSurface = getYouTubeMainSurface();
        const externalShortTargets = youtubeShortTargets().filter((target) =>
          !mainSurface || !mainSurface.contains(target)
        );
        const retainedTargets = new Set([
          ...(mainSurface ? [mainSurface] : []),
          ...externalShortTargets,
          ...notificationTargets
        ]);
        cleanYouTubeShrouds((target) => retainedTargets.has(target));
        if (mainSurface) {
          mainSurface.setAttribute(YOUTUBE_SHROUD_ATTR, "");
          shroudTarget(mainSurface, true);
        }
        shroudYouTubeTargets([...externalShortTargets, ...notificationTargets]);
        pauseYouTubeMedia();
      } else if (shortsShrouded) {
        const targets = new Set([...youtubeShortTargets(), ...notificationTargets]);
        cleanYouTubeShrouds((target) => targets.has(target));
        shroudYouTubeTargets(targets);
        pauseYouTubeMedia(null, true);
      } else if (focusedShort) {
        cleanYouTubeShrouds();
        applyYouTubeFocusedShort();
        disableYouTubeAutoplay();
      } else if (intentionalGrid) {
        cleanYouTubeShrouds();
        prepareYouTubeIntentionalLinks();
        pauseYouTubeMedia(null, true);
      } else {
        const retainedTargets = new Set(notificationTargets);
        cleanYouTubeShrouds((target) => retainedTargets.has(target));
        shroudYouTubeTargets(notificationTargets);
      }
      if (singleWatch) disableYouTubeAutoplay();
      restorePageScrolling();
      return;
    }
    clearYouTubeDocumentState();
    const onTikTok = rules.platformForRoute(currentRoute) === "tiktok";
    const coveredTikTok = tikTokSurfaceIsCovered();
    const shroudTikTokMedia = rules.shouldShroudTikTokMedia(currentRoute, settings);
    const focusedTikTokVideo = tikTokFocusedVideoIsOpen();
    document.documentElement.toggleAttribute(
      "data-away-tiktok-strict",
      onTikTok && settings.protectTikTok && settings.tiktokProtectionMode === "strict"
    );
    document.documentElement.toggleAttribute("data-away-tiktok-covered", coveredTikTok);
    document.documentElement.toggleAttribute("data-away-tiktok-focused-video", focusedTikTokVideo);
    document.documentElement.toggleAttribute(
      "data-away-tiktok-intentional-grid",
      onTikTok && settings.protectTikTok && settings.tiktokProtectionMode === "balanced" &&
        [rules.ROUTES.TIKTOK_SEARCH, rules.ROUTES.TIKTOK_PROFILE,
          rules.ROUTES.TIKTOK_MESSAGES].includes(currentRoute)
    );

    if (onTikTok) {
      if (!focusedTikTokVideo) {
        cleanTikTokFocusedState();
      }
      if (coveredTikTok) {
        const mainSurface = getTikTokMainSurface();
        const fallbackTargets = mainSurface ? [] : Array.from(document.querySelectorAll(
          "[data-key-interaction='video_card'], [data-e2e='browse-video']"
        ));
        const retainedTargets = new Set(mainSurface ? [mainSurface] : fallbackTargets);
        cleanTikTokShrouds((target) => retainedTargets.has(target));
        if (mainSurface) {
          mainSurface.setAttribute(TIKTOK_SHROUD_ATTR, "");
          shroudTarget(mainSurface, true);
        } else {
          for (const target of fallbackTargets) {
            target.setAttribute(TIKTOK_SHROUD_ATTR, "");
            shroudTarget(target);
          }
        }
        pauseTikTokMedia();
      } else if (shroudTikTokMedia) {
        const mediaLinks = new Set(tikTokMediaLinks());
        cleanTikTokShrouds((target) => mediaLinks.has(target));
        shroudTikTokMediaLinks();
        pauseTikTokMedia();
      } else if (focusedTikTokVideo) {
        cleanTikTokShrouds();
        applyTikTokFocusedVideo();
      } else if (
        settings.protectTikTok && settings.tiktokProtectionMode === "balanced" &&
        [rules.ROUTES.TIKTOK_SEARCH, rules.ROUTES.TIKTOK_PROFILE,
          rules.ROUTES.TIKTOK_MESSAGES].includes(currentRoute)
      ) {
        cleanTikTokShrouds();
        pauseTikTokMedia();
      } else {
        cleanTikTokShrouds();
      }
      restorePageScrolling();
      return;
    }
    const instagramMediaProtectionEnabled = settings.protectInstagram &&
      rules.platformForRoute(currentRoute) === "instagram" &&
      (rules.shouldCoverSurfaceInPlace(currentRoute, settings) ||
        currentRoute === rules.ROUTES.DIRECT_MESSAGES);
    document.documentElement.toggleAttribute(
      "data-away-instagram-media-protection",
      instagramMediaProtectionEnabled
    );
    document.documentElement.toggleAttribute("data-away-instagram-direct",
      window.location.pathname.startsWith("/direct/"));
    document.documentElement.toggleAttribute(
      "data-away-instagram-balanced-profile",
      balancedProfileIsOpen()
    );
    const instagramStrictProtectionEnabled = settings.protectInstagram &&
      rules.platformForRoute(currentRoute) === "instagram" &&
      settings.instagramProtectionMode === "strict";
    document.documentElement.toggleAttribute(
      "data-away-instagram-strict",
      instagramStrictProtectionEnabled
    );
    if (rules.platformForRoute(currentRoute) === "instagram") {
      cleanInstagramLeftNav();
      getInstagramFlyoutInfo();
      getInstagramFloatingMessagesInfo();
      // Direct-message media is shrouded once, at the end of every branch below.
      if (instagramStrictProtectionEnabled) {
        shroudInstagramStoryLinks();
        shroudInstagramNotificationMedia();
      } else {
        cleanInstagramStoryShrouds();
        cleanInstagramNotificationMediaShrouds();
      }
    }

    if (currentRoute === rules.ROUTES.INDIVIDUAL_POST && settings.protectInstagram) {
      // One Post or Reel opens on its own; only the grid that would chain into
      // more posts ("More posts from ...") is covered.
      const morePosts = new Set(instagramMorePostsLinks());
      cleanInstagramGridShrouds((target) => morePosts.has(target));
      for (const link of morePosts) {
        shroudTarget(link);
      }
      markInstagramViewerStepButtons();
      shroudDirectMessageMedia();
      applyExploreCurtain();
      restorePageScrolling();
      return;
    }

    if (balancedProfileIsOpen()) {
      cleanInstagramGridShrouds(() => false);
      shroudDirectMessageMedia();
      applyExploreCurtain();
      restorePageScrolling();
      return;
    }

    if (
      !rules.shouldCoverSurfaceInPlace(currentRoute, settings) &&
      !rules.shouldShroudProfileGrids(currentRoute, settings)
    ) {
      removeSurfaceShrouds(true);
      shroudDirectMessageMedia();
      applyExploreCurtain();
      return;
    }

    if (
      currentRoute === rules.ROUTES.INDIVIDUAL_POST ||
      currentRoute === rules.ROUTES.HOME_FEED
    ) {
      shroudInstagramPostArticles();
    }

    if (rules.shouldShroudProfileGrids(currentRoute, settings)) {
      shroudProfileGridLinks();
    }

    if (currentRoute === rules.ROUTES.EXPLORE && settings.protectInstagram) {
      shroudExploreGridLinks();
    }

    applyExploreCurtain();
    shroudDirectMessageMedia();
  }

  function lockCoveredSurfaceScrolling() {
    if (isInstagramFlyoutOpen() || exploreCurtainPaused) {
      return;
    }
    document.documentElement.style.overflow = "hidden";
    if (document.body) {
      document.body.style.overflow = "hidden";
    }
  }

  async function incrementInterventionCount(reason) {
    if (!isExtensionContextValid()) {
      return;
    }
    const token = `${reason}:${window.location.pathname}`;
    if (lastInterventionToken === token) {
      return;
    }

    lastInterventionToken = token;
    try {
      // The background script records it, so stops from several tabs at the
      // same moment are all counted. Settings are never rewritten from here.
      await extensionApi.runtime.sendMessage({
        type: "away-record-intervention",
        platform: rules.platformForRoute(reason)
      });
    } catch {
      // Ignored if extension context is invalidated
    }
  }

  function disableCurrentProtection() {
    const key = rules.settingForRoute(overlayReason);
    if (!key) {
      removeOverlay();
      return;
    }
    if (isExtensionContextValid()) {
      try {
        extensionApi.storage.local.set({ [key]: false }).catch(() => {}).finally(removeOverlay);
        return;
      } catch {}
    }
    removeOverlay();
  }

  function interventionMessageKeys(reason) {
    if (reason === rules.ROUTES.REELS) {
      return ["reelsInterventionTitle", "reelsInterventionDescription"];
    }
    if (reason === rules.ROUTES.INDIVIDUAL_POST) {
      return ["postInterventionTitle", "postInterventionDescription"];
    }
    if (reason === rules.ROUTES.EXPLORE) {
      return ["exploreInterventionTitle", "exploreInterventionDescription"];
    }
    if (reason === rules.ROUTES.TIKTOK_FEED || reason === rules.ROUTES.TIKTOK_VIDEO) {
      return ["tiktokInterventionTitle", "tiktokInterventionDescription"];
    }
    if (reason === rules.ROUTES.YOUTUBE_SHORTS) {
      return ["youtubeInterventionTitle", "youtubeInterventionDescription"];
    }
    return ["feedInterventionTitle", "feedInterventionDescription"];
  }

  function actionConfiguration(reason) {
    const platform = rules.platformForRoute(reason);
    if (platform === "instagram") {
      return {
        leaveKey: "leaveInstagram",
        destinationKey: "goToMessages",
        destinationUrl: "https://www.instagram.com/direct/inbox/"
      };
    }
    if (platform === "tiktok") {
      return {
        leaveKey: "leaveTikTok",
        destinationKey: "goToTikTokHome",
        destinationUrl: "https://www.tiktok.com/messages"
      };
    }
    return {
      leaveKey: "leaveYouTube",
      destinationKey: "goToYouTubeHome",
      destinationUrl: "https://www.youtube.com/feed/you"
    };
  }

  function buildOverlay(reason) {
    const root = createElement("div", "away-doomscrollin-overlay");
    root.id = OVERLAY_ID;
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-modal", "true");
    root.setAttribute("aria-labelledby", `${OVERLAY_ID}-title`);

    const card = createElement("section", "away-doomscrollin-card");
    const brand = createElement("div", "away-doomscrollin-brand");
    const logo = createElement("img", "away-doomscrollin-logo");
    logo.src = extensionApi.runtime.getURL("icons/icon-48.png");
    logo.alt = "";
    logo.width = 42;
    logo.height = 42;

    const brandDivider = createElement("span", "away-doomscrollin-brand-divider");
    brandDivider.setAttribute("aria-hidden", "true");
    const brandCopy = createElement("div", "away-doomscrollin-brand-copy");
    const brandName = createElement("p", "away-doomscrollin-brand-name", "AwayDoomscrollin'");
    const brandByline = createElement("p", "away-doomscrollin-brand-byline", message("byResolveCommunity"));
    brandCopy.append(brandName, brandByline);
    brand.append(logo, brandDivider, brandCopy);

    const eyebrow = createElement("p", "away-doomscrollin-eyebrow", message("interventionEyebrow"));
    const [titleKey, descriptionKey] = interventionMessageKeys(reason);
    const title = createElement("h1", "away-doomscrollin-title", message(titleKey));
    title.id = `${OVERLAY_ID}-title`;

    const description = createElement(
      "p",
      "away-doomscrollin-description",
      message(descriptionKey)
    );

    const actions = createElement("div", "away-doomscrollin-actions");

    function renderDefaultActions() {
      title.textContent = message(titleKey);
      description.textContent = message(descriptionKey);
      actions.replaceChildren();

      const actionConfigurationForRoute = actionConfiguration(reason);
      const leaveButton = createElement(
        "button",
        "away-doomscrollin-button away-doomscrollin-button-primary",
        message(actionConfigurationForRoute.leaveKey)
      );
      leaveButton.type = "button";
      leaveButton.addEventListener("click", () => navigateTo("about:blank"));

      const destinationButton = createElement(
        "button",
        "away-doomscrollin-button",
        message(actionConfigurationForRoute.destinationKey)
      );
      destinationButton.type = "button";
      destinationButton.addEventListener("click", () => navigateTo(actionConfigurationForRoute.destinationUrl));

      const disableButton = createElement("button", "away-doomscrollin-button away-doomscrollin-button-quiet", message("disableProtection"));
      disableButton.type = "button";
      disableButton.addEventListener("click", showDisableConfirmation);

      actions.append(leaveButton, destinationButton, disableButton);
    }

    function showDisableConfirmation() {
      title.textContent = message("confirmDisableTitle");
      description.textContent = message("confirmDisableDescription");
      actions.replaceChildren();

      const keepButton = createElement(
        "button",
        "away-doomscrollin-button away-doomscrollin-button-primary",
        message("keepProtection")
      );
      keepButton.type = "button";
      keepButton.addEventListener("click", () => {
        renderDefaultActions();
        const first = actions.querySelector("button");
        if (first) {
          first.focus();
        }
      });

      const confirmButton = createElement(
        "button",
        "away-doomscrollin-button away-doomscrollin-button-quiet",
        message("confirmDisableButton")
      );
      confirmButton.type = "button";
      confirmButton.addEventListener("click", disableCurrentProtection);
      // As in the menu: "Turn off" only works after a short wait, so an
      // impulse to keep scrolling can pass.
      let remaining = 5;
      const renderConfirm = () => {
        confirmButton.disabled = remaining > 0;
        confirmButton.textContent = remaining > 0
          ? message("popupDisableWait").replace("{seconds}", String(remaining))
          : message("confirmDisableButton");
      };
      renderConfirm();
      const countdown = window.setInterval(() => {
        remaining -= 1;
        renderConfirm();
        if (remaining <= 0 || !confirmButton.isConnected) {
          window.clearInterval(countdown);
        }
      }, 1000);

      actions.append(keepButton, confirmButton);
      keepButton.focus();
    }

    renderDefaultActions();

    const websiteLink = createElement("a", "away-doomscrollin-website", "awaydoomscrollin.com");
    websiteLink.href = websiteUrl();
    websiteLink.target = "_blank";
    websiteLink.rel = "noreferrer";
    websiteLink.setAttribute("aria-label", message("websiteLinkLabel"));

    card.append(brand, eyebrow, title, description, actions, websiteLink);
    root.append(card);
    return root;
  }

  function showOverlay(reason) {
    // Product invariant: Instagram never shows the fullscreen intervention.
    // Direct Reels/posts are redirected to DMs and every other protected
    // Instagram surface is covered in place.
    if (rules.platformForRoute(reason) === "instagram") {
      return;
    }

    if (overlayReason === reason && document.getElementById(OVERLAY_ID)) {
      return;
    }

    removeOverlay();
    overlayReason = reason;
    previousDocumentOverflow = document.documentElement.style.overflow;
    previousBodyOverflow = document.body ? document.body.style.overflow : "";
    document.documentElement.style.overflow = "hidden";
    if (document.body) {
      document.body.style.overflow = "hidden";
    }

    const overlay = buildOverlay(reason);
    (document.body || document.documentElement).append(overlay);
    const firstButton = overlay.querySelector("button");
    if (firstButton) {
      firstButton.focus();
    }

    applyExploreCurtain();
    void incrementInterventionCount(reason);
  }

  function visibleInstagramDialogExists() {
    return visibleModalDialogExists();
  }

  function isInstagramFlyoutToggle(target) {
    // The left-nav entries (notifications, search) that open Instagram's
    // slide-in side panels.
    if (!(target instanceof Element)) {
      return false;
    }
    const rect = target.getBoundingClientRect();
    const isInSidebarArea = rect.left >= 0 && rect.left < 280;
    if (!isInSidebarArea) {
      return false;
    }

    const control = target.closest("a, [role='link'], [role='button'], button, [data-testid*='nav']");
    if (!control) {
      return false;
    }

    if (
      control.matches("a[href*='/your_activity' i], a[href*='/saved/' i], a[href$='/saved' i]") ||
      control.closest("a[href*='/your_activity' i], a[href*='/saved/' i], a[href$='/saved' i]")
    ) {
      return false;
    }

    if (target.closest("[data-away-messages='true']")) {
      return true;
    }

    // Left-rail entries are told apart by destination, never by label: Search
    // is the /explore/ link, Messages a /direct/ link, and in-place panels
    // (Notifications, Create, More) are "#" links or link-less buttons. Only
    // the rail itself counts, so feed and profile links never match.
    const sidebarRight = getInstagramSidebarRight();
    const controlRect = control.getBoundingClientRect();
    if (controlRect.left >= sidebarRight || control.closest("main, [role='main']")) {
      return false;
    }
    const rawHref = control.getAttribute("href");
    if (rawHref === null || rawHref === "#") {
      return true;
    }
    let path = "";
    try {
      path = new URL(rawHref, window.location.origin).pathname.toLowerCase();
    } catch {
      return false;
    }
    return path === "/explore/" || path === "/explore" || path.startsWith("/direct/");
  }

  function isInsideInstagramNavOrFlyout(target) {
    if (!(target instanceof Element)) {
      return false;
    }
    const main = document.querySelector("main, [role='main']");
    if (main && main.contains(target)) {
      return false;
    }
    if (
      target.closest(
        "nav, aside, header, [role='navigation'], [role='dialog'], [aria-modal='true'], [data-away-flyout], [data-away-messages='true']"
      )
    ) {
      return true;
    }
    const messagesInfo = getInstagramFloatingMessagesInfo();
    if (messagesInfo.element && messagesInfo.element.contains(target)) {
      return true;
    }
    const flyoutInfo = getInstagramFlyoutInfo();
    if (flyoutInfo.isOpen) {
      if (flyoutInfo.element && flyoutInfo.element.contains(target)) {
        return true;
      }
      const rect = target.getBoundingClientRect();
      if (rect.right <= flyoutInfo.right) {
        return true;
      }
    }
    const rect = target.getBoundingClientRect();
    if (rect.left >= 0 && rect.left < 260 && (!main || !main.contains(target))) {
      return true;
    }
    return false;
  }

  function activateInstagramFlyoutPanel(panel) {
    if (!(panel instanceof Element)) {
      return;
    }
    panel.setAttribute("data-away-flyout", "true");
    panel.setAttribute("data-away-flyout-elevated", "true");
    const style = window.getComputedStyle(panel);
    panel.toggleAttribute("data-away-flyout-positioned", style.position === "static");

    for (const element of document.querySelectorAll("[data-away-flyout]")) {
      if (element === panel) {
        continue;
      }
      element.removeAttribute("data-away-flyout");
      element.removeAttribute("data-away-flyout-elevated");
      element.removeAttribute("data-away-flyout-positioned");
      element.style.removeProperty("z-index");
    }
  }

  function clearInstagramFlyoutPanels() {
    for (const element of document.querySelectorAll(
      "[data-away-flyout], [data-away-flyout-elevated], [data-away-flyout-positioned]"
    )) {
      element.removeAttribute("data-away-flyout");
      element.removeAttribute("data-away-flyout-elevated");
      element.removeAttribute("data-away-flyout-positioned");
      element.style.removeProperty("z-index");
    }
  }

  function syncInstagramShroudsBehindFlyout() {
    for (const shroud of document.querySelectorAll(`[${FLYOUT_CLIPPED_SHROUD_ATTR}]`)) {
      shroud.removeAttribute(FLYOUT_CLIPPED_SHROUD_ATTR);
      shroud.style.removeProperty("clip-path");
      shroud.style.removeProperty("visibility");
    }

    if (
      !settings.protectInstagram ||
      rules.platformForRoute(currentRoute) !== "instagram"
    ) {
      document.documentElement.removeAttribute("data-away-instagram-flyout-open");
      return;
    }

    const flyoutInfo = getInstagramFlyoutInfo();
    document.documentElement.toggleAttribute(
      "data-away-instagram-flyout-open",
      flyoutInfo.isOpen
    );
    if (!flyoutInfo.isOpen || flyoutInfo.right <= 0) {
      return;
    }
    const flyoutRight = flyoutInfo.element
      ? flyoutInfo.element.getBoundingClientRect().right
      : flyoutInfo.right;

    for (const target of document.querySelectorAll(
      `:is(main, [role="main"]) [${SHROUD_TARGET_ATTR}]`
    )) {
      if (target.closest("[data-away-flyout='true'], [data-away-messages='true']")) {
        continue;
      }
      const shroud = target.querySelector(`:scope > .${SHROUD_CLASS}`);
      if (!shroud) {
        continue;
      }
      const rect = target.getBoundingClientRect();
      const coveredWidth = Math.min(rect.width, Math.max(0, flyoutRight - rect.left));
      if (rect.width <= 0 || coveredWidth <= 0) {
        continue;
      }
      shroud.setAttribute(FLYOUT_CLIPPED_SHROUD_ATTR, "");
      if (coveredWidth >= rect.width - 1) {
        shroud.style.setProperty("visibility", "hidden", "important");
      } else {
        shroud.style.setProperty(
          "clip-path",
          `inset(0px 0px 0px ${Math.ceil(coveredWidth)}px)`,
          "important"
        );
      }
    }
  }

  function getInstagramFlyoutInfo() {
    return cachedForPass("flyout", measureInstagramFlyoutInfo);
  }

  function measureInstagramFlyoutInfo() {
    const visibleDialogs = getVisibleModalDialogs();
    if (visibleDialogs.length > 0) {
      // A tall dialog docked beside the left rail is a side panel; a centred
      // modal (post viewer, menus) is not. Geometry only, no wording.
      const notificationDialog = visibleDialogs.find((dialog) => {
        const rect = dialog.getBoundingClientRect();
        return rect.left >= 40 &&
          rect.right <= 700 &&
          rect.width >= 260 &&
          rect.height >= window.innerHeight * 0.4;
      });
      if (notificationDialog) {
        activateInstagramFlyoutPanel(notificationDialog);
        const rect = notificationDialog.getBoundingClientRect();
        return {
          isOpen: true,
          element: notificationDialog,
          right: Math.max(Math.round(rect.right), 470)
        };
      }
      return { isOpen: true, right: window.innerWidth, element: null };
    }

    // Flyout drawers (Search and Notifications) are rendered outside <main> and outside <nav>.
    // They slide in from the left, positioned between left: 50px and 150px with width 280px to 550px.

    // Side panels are found from structural anchors only (no wording):
    // a search input, or Instagram links, rendered outside main/nav inside a
    // tall block docked beside the left rail.
    const outsideContent = (node) => !node.closest(
      "main, [role='main'], nav, aside, [role='navigation'], [data-away-messages='true']"
    );
    const dockedPanelFor = (anchor) => {
      let host = anchor.parentElement;
      let panel = null;
      while (host && host !== document.body && host !== document.documentElement) {
        const hostRect = host.getBoundingClientRect();
        if (
          hostRect.left >= 0 &&
          hostRect.left <= 150 &&
          hostRect.width >= 240 &&
          hostRect.width <= 550 &&
          hostRect.height >= window.innerHeight * 0.4 &&
          !host.querySelector("main, nav, aside, [role='navigation']")
        ) {
          panel = host;
        }
        host = host.parentElement;
      }
      return panel;
    };
    const openPanel = (panel, anchorRight) => {
      activateInstagramFlyoutPanel(panel);
      const panelRect = panel.getBoundingClientRect();
      return {
        isOpen: true,
        element: panel,
        right: Math.max(Math.round(panelRect.right), Math.round(anchorRight), 470)
      };
    };

    // 1. Search drawer: its text input.
    for (const input of document.querySelectorAll(INSTAGRAM_SEARCH_INPUT_SELECTOR)) {
      if (!outsideContent(input)) {
        continue;
      }
      const rect = input.getBoundingClientRect();
      if (rect.width <= 50 || rect.left < 40 || rect.left >= 500) {
        continue;
      }
      const panel = dockedPanelFor(input) || input.closest("div[style*='width']") || input.parentElement;
      if (panel) {
        return openPanel(panel, rect.right + 40);
      }
    }

    // 2. Notifications drawer: profile/post links outside main and the rail.
    let inspectedLinks = 0;
    for (const link of document.querySelectorAll("a[href^='/']")) {
      if (!outsideContent(link)) {
        continue;
      }
      const rect = link.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0 || rect.left < 40 || rect.left > 550) {
        continue;
      }
      inspectedLinks += 1;
      if (inspectedLinks > 40) {
        break;
      }
      const panel = dockedPanelFor(link);
      if (panel) {
        return openPanel(panel, rect.right);
      }
    }

    // Clean up any stale data-away-flyout attributes when no flyout is open
    clearInstagramFlyoutPanels();

    return { isOpen: false, right: 0, element: null };
  }

  function isPinnedToViewport(element) {
    for (let node = element; node && node !== document.body; node = node.parentElement) {
      if (window.getComputedStyle(node).position === "fixed") {
        return true;
      }
    }
    return false;
  }

  function getInstagramFloatingMessagesInfo() {
    return cachedForPass("messages", measureInstagramFloatingMessagesInfo);
  }

  function measureInstagramFloatingMessagesInfo() {
    if (rules.platformForRoute(currentRoute) !== "instagram") {
      return { isOpen: false, element: null, rect: null };
    }

    const main = document.querySelector("main, [role='main']");

    function setupMessagesPanel(panel) {
      if (panel.getAttribute("data-away-messages") !== "true") {
        panel.setAttribute("data-away-messages", "true");
      }
      if (panel.style.zIndex !== "1000") {
        panel.style.setProperty("z-index", "1000", "important");
      }

      let ancestor = panel.parentElement;
      while (ancestor && ancestor !== document.body && ancestor !== document.documentElement && ancestor !== main) {
        if (ancestor.parentElement === document.body) {
          if (ancestor.style.zIndex !== "1000") {
            ancestor.style.setProperty("z-index", "1000", "important");
          }
        }
        const aStyle = window.getComputedStyle ? window.getComputedStyle(ancestor) : null;
        if (aStyle && (aStyle.position === "fixed" || aStyle.position === "absolute")) {
          if (ancestor.style.zIndex !== "1000") {
            ancestor.style.setProperty("z-index", "1000", "important");
          }
        }
        ancestor = ancestor.parentElement;
      }

      const rect = panel.getBoundingClientRect();
      const isOpen = rect.height > 150;
      return { isOpen, element: panel, rect };
    }

    function findHostFloatingPanel(node) {
      if (!node || !(node instanceof Element)) {
        return null;
      }
      if (node.closest("main, [role='main'], nav, aside")) {
        return null;
      }

      let host = node;
      let floatingPanel = null;
      while (host && host !== document.body && host !== document.documentElement && host !== main) {
        const rect = host.getBoundingClientRect();
        if (
          rect.right >= window.innerWidth - 600 &&
          rect.bottom >= window.innerHeight - 150 &&
          rect.width >= 50 &&
          rect.width <= 600 &&
          rect.height >= 25
        ) {
          floatingPanel = host;
        }
        host = host.parentElement;
      }
      return floatingPanel;
    }

    // The floating Messages widget is pinned to the bottom-right corner in
    // every language. Hit-test a few points there instead of reading labels or
    // walking the whole document; ignore our own covers and curtains.
    const ownLayers = `.${SHROUD_CLASS}, #${EXPLORE_CURTAIN_ID}, #${OVERLAY_ID}`;
    const probePoints = [
      [window.innerWidth - 60, window.innerHeight - 30],
      [window.innerWidth - 150, window.innerHeight - 40],
      [window.innerWidth - 240, window.innerHeight - 30]
    ];
    for (const [x, y] of probePoints) {
      if (x < 0 || y < 0) {
        continue;
      }
      const hit = document.elementFromPoint(x, y);
      if (!hit || hit.closest(ownLayers)) {
        continue;
      }
      const panel = findHostFloatingPanel(hit);
      if (
        panel &&
        isPinnedToViewport(panel) &&
        panel.querySelector("[role='button'], [role='textbox'], [contenteditable='true'], a[href]")
      ) {
        return setupMessagesPanel(panel);
      }
    }

    // 3. Check for previously marked element
    const previouslyMarked = document.querySelector("[data-away-messages='true']");
    if (previouslyMarked) {
      const rect = previouslyMarked.getBoundingClientRect();
      if (rect.width >= 50 && rect.height >= 25) {
        return setupMessagesPanel(previouslyMarked);
      }
    }

    return { isOpen: false, element: null, rect: null };
  }

  function isInstagramFlyoutOpen() {
    return getInstagramFlyoutInfo().isOpen;
  }

  function handleInstagramFlyoutClick(event) {
    if (rules.platformForRoute(currentRoute) !== "instagram" || !settings.protectInstagram) {
      return;
    }

    if (isInstagramFlyoutToggle(event.target)) {
      exploreCurtainPaused = true;
      applyRouteState();
      for (const delay of [50, 150, 300, 500, 800]) {
        window.setTimeout(() => {
          if (getInstagramFlyoutInfo().isOpen) {
            exploreCurtainPaused = false;
            applyRouteState();
          } else if (delay === 800) {
            exploreCurtainPaused = false;
            applyRouteState();
          }
        }, delay);
      }
      return;
    }

    if (!isInsideInstagramNavOrFlyout(event.target) && !eventTargetsOverlay(event)) {
      exploreCurtainPaused = false;
      window.setTimeout(applyRouteState, 50);
      window.setTimeout(applyRouteState, 250);
    }
  }

  // Instagram's post viewer steps through the whole profile (or Saved list)
  // with edge arrows and the arrow keys, Reels included: a feed inside the
  // viewer. One item opens at a time, so the stepping is removed. The edge
  // arrows sit in the viewer dialog, outside the post itself and against the
  // viewport edge; a carousel's own arrows are inside the post and stay.
  const INSTAGRAM_VIEWER_STEP_ATTR = "data-away-instagram-viewer-step";

  function instagramPostViewer() {
    return Array.from(document.querySelectorAll("[role='dialog']")).find((dialog) =>
      dialog.querySelector("article")
    ) || null;
  }

  function markInstagramViewerStepButtons() {
    const viewer = instagramPostViewer();
    if (!viewer) {
      return;
    }
    const post = viewer.querySelector("article");
    for (const button of viewer.querySelectorAll("button, [role='button']")) {
      if (button.hasAttribute(INSTAGRAM_VIEWER_STEP_ATTR) || post.contains(button)) {
        continue;
      }
      const rect = button.getBoundingClientRect();
      const nearEdge = rect.left < 120 || rect.right > window.innerWidth - 120;
      const midHeight = rect.top > window.innerHeight * 0.25 && rect.bottom < window.innerHeight * 0.75;
      if (rect.width > 0 && rect.width < 80 && rect.height < 80 && nearEdge && midHeight) {
        button.setAttribute(INSTAGRAM_VIEWER_STEP_ATTR, "");
      }
    }
  }

  function handleInstagramViewerStepKey(event) {
    if (
      (event.key !== "ArrowRight" && event.key !== "ArrowLeft") ||
      !settings.protectInstagram ||
      currentRoute !== rules.ROUTES.INDIVIDUAL_POST ||
      isEditableTarget(event.target) ||
      !instagramPostViewer()
    ) {
      return;
    }
    event.stopImmediatePropagation();
    if (event.cancelable) {
      event.preventDefault();
    }
  }

  // A covered card still holds its link, so the browser's own link menu
  // ("Open link in new tab") and dragging the link to the tab bar would open
  // it in a fresh tab, where it no longer looks covered. Covered items get no
  // link menu and cannot be dragged.
  function handleCoveredLinkEscape(event) {
    if (!eventTargetsShroudedElement(event)) {
      return;
    }
    if (event.cancelable) {
      event.preventDefault();
    }
    event.stopImmediatePropagation();
  }

  function isEditableTarget(target) {
    return target instanceof Element && Boolean(
      target.closest('input, textarea, select, [contenteditable="true"], [role="textbox"]')
    );
  }

  function isProtectedFeedGestureTarget(target) {
    if (!(target instanceof Element) || isEditableTarget(target) || visibleInstagramDialogExists()) {
      return false;
    }

    if (target.closest("nav, header, aside")) {
      return false;
    }

    const main = document.querySelector("main, [role='main']");
    if (main) {
      return main.contains(target);
    }

    return currentRoute === rules.ROUTES.TIKTOK_FEED && document.body?.contains(target);
  }

  function isTikTokNavigationControl(target) {
    if (!(target instanceof Element)) {
      return false;
    }

    const control = target.closest(
      "button, [role='button'], [data-e2e='cinema-playback-control-autoscroll'], " +
      "input[name='cinema-mode-autoscroll']"
    );
    if (!control) {
      return false;
    }

    const markers = [
      control.getAttribute("data-e2e"),
      ...Array.from(control.querySelectorAll("[data-e2e]"), (element) => element.getAttribute("data-e2e"))
    ];

    if (markers.some((marker) => rules.isTikTokNavigationControlDescriptor(marker))) {
      return true;
    }

    return Boolean(
      control.matches('[class*="ButtonSwitchVideo"]') ||
      control.querySelector('[class*="ButtonSwitchVideo"]')
    );
  }

  function scrollableFeedIsArmed() {
    return !overlayReason && rules.shouldArmScrollableFeed(currentRoute, settings);
  }

  function eventTargetsOverlay(event) {
    const overlay = document.getElementById(OVERLAY_ID);
    return Boolean(
      overlay &&
      event?.target instanceof Node &&
      overlay.contains(event.target)
    );
  }

  function enforceImmediateRouteProtection(event) {
    applyRouteState();

    if (rules.platformForRoute(currentRoute) === "tiktok" && !settings.protectTikTok) {
      return false;
    }

    const protectedTikTokSurface = tikTokSurfaceIsCovered() || tikTokFocusedVideoIsOpen();
    if (!protectedTikTokSurface && (visibleModalDialogExists() || isEventInsideModal(event))) {
      return false;
    }

    if (tikTokSurfaceIsCovered()) {
      const target = event?.target;
      const scrollingKey = event?.type === "keydown" && rules.isTikTokNavigationKey(event.key);
      if (!isEditableTarget(target) &&
        (scrollingKey || ["wheel", "touchmove"].includes(event?.type) ||
          isTikTokNavigationControl(target))) {
        preventCoveredGesture(event);
      }
      return true;
    }

    if (tikTokFocusedVideoIsOpen()) {
      const target = event?.target;
      const scrollingKey = event?.type === "keydown" && rules.isTikTokNavigationKey(event.key);
      if (!isEditableTarget(target) &&
        (scrollingKey || ["wheel", "touchmove"].includes(event?.type) ||
          isTikTokNavigationControl(target))) {
        preventCoveredGesture(event);
      }
      return true;
    }

    if (!rules.shouldBlockImmediately(currentRoute, settings)) {
      return false;
    }

    if (!eventTargetsOverlay(event)) {
      interveneForScrollableFeed(event);
    }
    return true;
  }

  function rootScrollY() {
    const scrollingElement = document.scrollingElement || document.documentElement;
    return Number.isFinite(window.scrollY) ? window.scrollY : scrollingElement.scrollTop;
  }

  function resetRootScrollTracking() {
    lastRootScrollY = rootScrollY();
    rootScrollReadyAt = performance.now() + ROOT_SCROLL_ARM_DELAY_MS;
  }

  function interveneForScrollableFeed(event) {
    if (event && event.cancelable) {
      event.preventDefault();
    }
    if (event && typeof event.stopImmediatePropagation === "function") {
      event.stopImmediatePropagation();
    } else if (event) {
      event.stopPropagation();
    }
    showOverlay(currentRoute);
  }

  function handleTikTokNavigationControl(event) {
    if (!settings.protectTikTok) {
      return;
    }
    if (enforceImmediateRouteProtection(event)) {
      return;
    }

    if (
      !overlayReason &&
      rules.shouldArmScrollableFeed(currentRoute, settings) &&
      currentRoute === rules.ROUTES.TIKTOK_FEED &&
      isTikTokNavigationControl(event.target)
    ) {
      interveneForScrollableFeed(event);
    }
  }

  function isTargetOrPositionInNavOrFlyout(event) {
    if (visibleInstagramDialogExists()) {
      return true;
    }
    const target = event?.target;
    if (target instanceof Element && isInsideInstagramNavOrFlyout(target)) {
      return true;
    }
    const messagesInfo = getInstagramFloatingMessagesInfo();
    if (messagesInfo.element) {
      if (target instanceof Element && messagesInfo.element.contains(target)) {
        return true;
      }
      if (event && typeof event.clientX === "number" && typeof event.clientY === "number" && messagesInfo.rect) {
        const mr = messagesInfo.rect;
        if (
          event.clientX >= mr.left &&
          event.clientX <= mr.right &&
          event.clientY >= mr.top &&
          event.clientY <= mr.bottom
        ) {
          return true;
        }
      }
    }
    if (event && typeof event.clientX === "number" && event.clientX >= 0) {
      if (isInstagramFlyoutOpen() && event.clientX < 560) {
        return true;
      }
      if (event.clientX < 260) {
        return true;
      }
    }
    return false;
  }

  function handleWheel(event) {
    if (rules.platformForRoute(currentRoute) === "tiktok" && !settings.protectTikTok) {
      return;
    }
    if (enforceImmediateRouteProtection(event)) {
      return;
    }

    if (isTargetOrPositionInNavOrFlyout(event)) {
      return;
    }

    if (instagramSurfaceIsCovered() && rules.isMeaningfulVerticalIntent(event.deltaX, event.deltaY, WHEEL_THRESHOLD_PX)) {
      preventCoveredGesture(event);
      return;
    }

    if (
      scrollableFeedIsArmed() &&
      isProtectedFeedGestureTarget(event.target) &&
      rules.isMeaningfulVerticalIntent(event.deltaX, event.deltaY, WHEEL_THRESHOLD_PX)
    ) {
      interveneForScrollableFeed(event);
    }
  }

  function handleTouchStart(event) {
    if (rules.platformForRoute(currentRoute) === "tiktok" && !settings.protectTikTok) {
      touchStartY = null;
      return;
    }
    if (enforceImmediateRouteProtection(event)) {
      touchStartY = null;
      return;
    }

    if (isTargetOrPositionInNavOrFlyout(event)) {
      touchStartY = null;
      return;
    }

    if (instagramSurfaceIsCovered()) {
      touchStartY = event.touches.length === 1 ? event.touches[0].clientY : null;
      return;
    }

    if (!scrollableFeedIsArmed() || event.touches.length !== 1 || !isProtectedFeedGestureTarget(event.target)) {
      touchStartY = null;
      return;
    }
    touchStartY = event.touches[0].clientY;
  }

  function handleTouchMove(event) {
    if (rules.platformForRoute(currentRoute) === "tiktok" && !settings.protectTikTok) {
      touchStartY = null;
      return;
    }
    if (enforceImmediateRouteProtection(event)) {
      touchStartY = null;
      return;
    }

    if (touchStartY === null || event.touches.length !== 1) {
      return;
    }

    if (isTargetOrPositionInNavOrFlyout(event)) {
      return;
    }

    const deltaY = touchStartY - event.touches[0].clientY;
    if (Math.abs(deltaY) < TOUCH_THRESHOLD_PX) {
      return;
    }

    if (instagramSurfaceIsCovered()) {
      touchStartY = null;
      preventCoveredGesture(event);
      return;
    }

    if (scrollableFeedIsArmed() && isProtectedFeedGestureTarget(event.target)) {
      touchStartY = null;
      interveneForScrollableFeed(event);
    }
  }

  function isEventInsideModal(event) {
    const target = event?.target;
    if (!(target instanceof Element)) {
      return false;
    }
    return Boolean(
      target.closest(
        '[role="dialog"], [aria-modal="true"], #login-modal, #loginModalContentContainer, #loginContainer, [id*="modal-overlay"], [class*="tux-modal"]'
      )
    );
  }

  function handleKeyDown(event) {
    if (rules.platformForRoute(currentRoute) === "tiktok" && !settings.protectTikTok) {
      return;
    }
    if (enforceImmediateRouteProtection(event)) {
      return;
    }

    if (youtubeSingleVideoProtectionActive() && (
      (event.shiftKey && ["n", "p"].includes(String(event.key).toLowerCase())) ||
      ["MediaTrackNext", "MediaTrackPrevious"].includes(event.key)
    )) {
      preventCoveredGesture(event);
      return;
    }

    if (visibleModalDialogExists() || isEventInsideModal(event)) {
      return;
    }

    if (
      event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
      !rules.isScrollingKey(event.key) ||
      isEditableTarget(event.target) ||
      isTargetOrPositionInNavOrFlyout(event) ||
      visibleInstagramDialogExists()
    ) {
      return;
    }

    if (instagramSurfaceIsCovered()) {
      preventCoveredGesture(event);
      return;
    }

    if (!scrollableFeedIsArmed()) {
      return;
    }

    interveneForScrollableFeed(event);
  }

  function handleRootScroll(event) {
    if (enforceImmediateRouteProtection(event)) {
      return;
    }

    if (isInstagramFlyoutOpen() || visibleInstagramDialogExists() || instagramSurfaceIsCovered()) {
      return;
    }

    const nextRootScrollY = rootScrollY();
    const previousRootScrollY = lastRootScrollY;
    lastRootScrollY = nextRootScrollY;

    if (
      !event.isTrusted ||
      !scrollableFeedIsArmed() ||
      performance.now() < rootScrollReadyAt ||
      document.visibilityState !== "visible" ||
      !document.hasFocus() ||
      visibleInstagramDialogExists()
    ) {
      return;
    }

    if (rules.isMeaningfulScrollDistance(
      previousRootScrollY,
      nextRootScrollY,
      ROOT_SCROLL_THRESHOLD_PX
    )) {
      showOverlay(currentRoute);
    }
  }

  function instagramSurfaceIsCovered() {
    return !overlayReason &&
      rules.platformForRoute(currentRoute) === "instagram" &&
      rules.shouldCoverSurfaceInPlace(currentRoute, settings);
  }

  function preventCoveredGesture(event) {
    if (event && event.cancelable) {
      event.preventDefault();
    }
    if (event && typeof event.stopImmediatePropagation === "function") {
      event.stopImmediatePropagation();
    } else if (event) {
      event.stopPropagation();
    }
  }

  function youtubeSingleVideoProtectionActive() {
    if (!settings.protectYoutubeShorts || currentRoute !== rules.ROUTES.YOUTUBE_WATCH) {
      return false;
    }
    return youtubeWatchClassification === "short" || youtubeWatchClassification === "video";
  }

  function isYouTubeNavigationControl(target) {
    if (!(target instanceof Element)) return false;
    return Boolean(target.closest([
      ".ytp-next-button",
      ".ytp-prev-button",
      "#navigation-button-up",
      "#navigation-button-down"
    ].join(", ")));
  }

  function handleYouTubeNavigationControl(event) {
    if (youtubeSingleVideoProtectionActive() && isYouTubeNavigationControl(event.target)) {
      preventCoveredGesture(event);
    }
  }

  function isDifferentFocusedTikTokVideoUrl(value) {
    if (!tikTokFocusedVideoIsOpen()) return false;
    const currentVideoId = rules.tikTokVideoId(window.location.href);
    const linkedVideoId = rules.tikTokVideoId(value);
    return Boolean(currentVideoId && linkedVideoId && currentVideoId !== linkedVideoId);
  }

  function handleTikTokBlockedLinkClick(event) {
    if (!settings.protectTikTok || !(event.target instanceof Element)) {
      return;
    }
    const link = event.target.closest("a[href]");
    if (!link) return;
    const linkedRoute = rules.classifySupportedUrl(link.href);
    if (linkedRoute === rules.ROUTES.TIKTOK_FEED) {
      document.documentElement.setAttribute("data-away-tiktok-covered", "");
      pauseTikTokMedia();
      return;
    }
    if (link && isDifferentFocusedTikTokVideoUrl(link.href)) {
      preventCoveredGesture(event);
      return;
    }
    // Strict Mode: no video opens, so a video link is never followed.
    if (linkedRoute === rules.ROUTES.TIKTOK_VIDEO &&
      settings.tiktokProtectionMode === "strict") {
      preventCoveredGesture(event);
    }
  }

  // Layout probes (side panel, Messages widget, left-rail width) are asked
  // for from several steps of one pass. Within a pass they cannot change in
  // a way that matters, so each is measured once per pass and route. Outside
  // a pass (event handlers) they are always measured fresh.
  let passCache = null;

  function cachedForPass(key, compute) {
    if (!passCache) {
      return compute();
    }
    const cacheKey = `${key}:${currentRoute}`;
    if (!passCache.has(cacheKey)) {
      passCache.set(cacheKey, compute());
    }
    return passCache.get(cacheKey);
  }

  function applyRouteState() {
    passCache = new Map();
    try {
      trace.time("applyRouteState", applyRouteStateNow);
      pauseShroudedMedia();
    } finally {
      passCache = null;
    }
  }

  // Catches media that started before its cover attached; the capture-phase
  // "play" listener handles every later restart.
  function pauseShroudedMedia() {
    for (const media of document.querySelectorAll(`[${SHROUD_TARGET_ATTR}] video`)) {
      if (!media.paused) {
        try {
          media.pause();
        } catch {}
      }
    }
  }

  // The person (or highlight) a story URL belongs to:
  // /stories/<username>/<id>/ or /stories/highlights/<id>/.
  function instagramStoryOwner(pathname) {
    const segments = pathname.split("/").filter(Boolean);
    if (segments[0] !== "stories" || !segments[1]) {
      return null;
    }
    return segments[1] === "highlights"
      ? `highlights/${segments[2] || ""}`
      : segments[1].toLowerCase();
  }

  // Hides the page until the replacement page loads, so the blocked item is
  // not seen or heard while Instagram is still showing it.
  function leaveInstagramFor(url) {
    document.documentElement.setAttribute("data-away-redirecting", "");
    for (const media of document.querySelectorAll("video, audio")) {
      try {
        media.pause();
      } catch {}
    }
    removeSurfaceShrouds();
    removeOverlay();
    // Replace, so the Back button does not lead into the blocked item again.
    startRedirect(url);
  }

  function applyRouteStateNow() {
    if (!isExtensionContextValid() || redirectIsPending()) {
      return;
    }
    const nextRoute = rules.classifySupportedUrl(window.location.href);
    if (settings.protectYoutubeShorts && nextRoute === rules.ROUTES.YOUTUBE_SHORTS) {
      const videoId = rules.youtubeVideoId(window.location.href);
      void incrementInterventionCount(nextRoute);
      document.documentElement.setAttribute("data-away-youtube-watch-classifying", "");
      pauseYouTubeMedia();
      if (settings.youtubeProtectionMode === "balanced" && videoId) {
        startRedirect(
          `${window.location.origin}/watch?v=${encodeURIComponent(videoId)}&away_focused=1`
        );
      } else {
        startRedirect(YOUTUBE_SAFE_URL);
      }
      return;
    }
    if (settings.protectTikTok && settings.tiktokProtectionMode === "strict" &&
      nextRoute === rules.ROUTES.TIKTOK_VIDEO) {
      // Strict Mode opens no TikTok video, not even one sent in a message.
      void incrementInterventionCount(nextRoute);
      document.documentElement.setAttribute("data-away-redirecting", "");
      pauseTikTokMedia();
      startRedirect(TIKTOK_SAFE_URL);
      return;
    }
    document.documentElement.removeAttribute("data-away-redirecting");
    const previousRoute = currentRoute;
    const previousLocation = lastLocation;
    const routeChanged = nextRoute !== currentRoute || window.location.href !== lastLocation;
    if (routeChanged) {
      trace.log("route-applied", {
        from: currentRoute,
        to: nextRoute,
        sinceUrlChange: trace.sinceUrlChange()
      });
    }
    currentRoute = nextRoute;
    lastLocation = window.location.href;

    if (routeChanged) {
      lastInterventionToken = null;
      touchStartY = null;
      exploreCurtainPaused = false;
      resetRootScrollTracking();
      youtubeWatchProbeStartedAt = nextRoute === rules.ROUTES.YOUTUBE_WATCH
        ? performance.now()
        : 0;
      youtubeWatchClassification = "unknown";
    }

    if (currentRoute === rules.ROUTES.YOUTUBE_WATCH && settings.protectYoutubeShorts) {
      const metadataKind = youtubeWatchMetadataKind();
      if (metadataKind !== "unknown") {
        youtubeWatchClassification = metadataKind;
      } else if (youtubeWatchProbeStartedAt === 0) {
        youtubeWatchProbeStartedAt = performance.now();
      } else if (performance.now() - youtubeWatchProbeStartedAt >= 3500) {
        // If YouTube withholds metadata, fail open for ordinary long-form use.
        // A later canonical update can still reclassify and protect the video.
        youtubeWatchClassification = "video";
      }

      const classifying = youtubeWatchClassification === "unknown";
      document.documentElement.toggleAttribute("data-away-youtube-watch-classifying", classifying);
      if (classifying) {
        pauseYouTubeMedia();
        applySurfaceShrouds();
        return;
      }
      if (youtubeWatchClassification === "short" &&
        settings.youtubeProtectionMode === "strict") {
        void incrementInterventionCount(rules.ROUTES.YOUTUBE_SHORTS);
        startRedirect(YOUTUBE_SAFE_URL);
        return;
      }
      if (youtubeWatchClassification === "short" &&
        settings.youtubeProtectionMode === "balanced") {
        const currentUrl = new URL(window.location.href);
        const videoId = rules.youtubeVideoId(currentUrl);
        if (videoId && currentUrl.searchParams.has("list")) {
          // A Short opened from a playlist must remain one deliberate video.
          // Remove the playlist context before YouTube can auto-advance.
          currentUrl.searchParams.delete("list");
          currentUrl.searchParams.delete("index");
          currentUrl.searchParams.delete("start_radio");
          currentUrl.searchParams.set("away_focused", "1");
          startRedirect(currentUrl.href);
          return;
        }
      }
      if (youtubeWatchClassification === "video") {
        const currentUrl = new URL(window.location.href);
        const list = currentUrl.searchParams.get("list") || "";
        // Strict Mode drops every playlist; Balanced Mode keeps a playlist the
        // user chose but drops a Mix (list ID "RD…"), which YouTube generates
        // and extends without end.
        if (list && (settings.youtubeProtectionMode === "strict" ||
          list.startsWith("RD") || currentUrl.searchParams.has("start_radio"))) {
          // Keep useful query data such as a shared timestamp while dropping
          // the queue context.
          currentUrl.searchParams.delete("list");
          currentUrl.searchParams.delete("index");
          currentUrl.searchParams.delete("start_radio");
          startRedirect(currentUrl.href);
          return;
        }
      }
    } else {
      document.documentElement.removeAttribute("data-away-youtube-watch-classifying");
    }

    if (rules.shouldBlockImmediately(currentRoute, settings)) {
      applySurfaceShrouds();
      showOverlay(currentRoute);
      return;
    }

    if (overlayReason && overlayReason !== currentRoute) {
      removeOverlay();
    }

    const instagramStrict = settings.protectInstagram &&
      settings.instagramProtectionMode === "strict";

    // The Reels feed (/reels/) is exited on entry. Instagram serves every Reel
    // link (/reel/ID) through that feed viewer, so in Balanced Mode a Reel the
    // tab was opened with (a shared link) is shown alone in the post viewer
    // (/p/ID) instead. Reaching /reels/ from inside Instagram (the Reels tab)
    // is the feed itself and leaves for the inbox. Strict Mode opens no Reel.
    if (currentRoute === rules.ROUTES.REELS && settings.protectInstagram) {
      if (routeChanged) {
        void incrementInterventionCount(currentRoute);
      }
      const shortcode = rules.instagramMediaShortcode(window.location.href);
      const openedWithThisReel = window.location.pathname === PAGE_ENTRY_PATHNAME;
      leaveInstagramFor(!instagramStrict && shortcode && openedWithThisReel
        ? `https://www.instagram.com/p/${encodeURIComponent(shortcode)}/`
        : INSTAGRAM_SAFE_URL);
      return;
    }

    // Strict Mode: no single post or Reel and no story opens, not even one
    // sent in a message. Only messages stay open.
    if (instagramStrict &&
      (currentRoute === rules.ROUTES.INDIVIDUAL_POST || currentRoute === rules.ROUTES.STORIES)) {
      if (routeChanged) {
        void incrementInterventionCount(currentRoute);
      }
      leaveInstagramFor(INSTAGRAM_SAFE_URL);
      return;
    }

    // Balanced Mode: one person's story (or one highlight) plays; when the
    // viewer moves on to someone else, it closes and returns to where the
    // story was opened from.
    if (currentRoute === rules.ROUTES.STORIES && settings.protectInstagram) {
      const owner = instagramStoryOwner(window.location.pathname);
      if (!instagramStoryEntry) {
        // Return to the page the story was opened from (Home, a profile, a
        // chat). A Reels page would only send the user on to the inbox.
        const cameFrom = previousRoute !== rules.ROUTES.STORIES &&
          previousRoute !== rules.ROUTES.REELS &&
          rules.platformForRoute(previousRoute) === "instagram"
          ? previousLocation
          : "";
        instagramStoryEntry = { owner, returnUrl: cameFrom || INSTAGRAM_SAFE_URL };
      } else if (!instagramStoryEntry.owner) {
        instagramStoryEntry.owner = owner;
      } else if (owner && owner !== instagramStoryEntry.owner) {
        const { returnUrl } = instagramStoryEntry;
        instagramStoryEntry = null;
        void incrementInterventionCount(currentRoute);
        leaveInstagramFor(returnUrl);
        return;
      }
    } else {
      instagramStoryEntry = null;
    }

    applySurfaceShrouds();
    syncInstagramShroudsBehindFlyout();

    if (instagramSurfaceIsCovered()) {
      lockCoveredSurfaceScrolling();
      // Counted on purpose: Explore, Reels, Shorts, a TikTok feed scrolled
      // into, and items opened in Strict Mode. Not counted: Instagram's home
      // feed and YouTube's Home and Subscriptions, which are covered on every
      // visit (also when the user only came for messages or search).
      if (
        routeChanged &&
        currentRoute === rules.ROUTES.EXPLORE &&
        rules.platformForRoute(currentRoute) === "instagram"
      ) {
        void incrementInterventionCount(currentRoute);
      }
    }
  }

  function scheduleRouteChecks() {
    for (const delay of [0, 75, 300]) {
      window.setTimeout(applyRouteState, delay);
    }
  }

  let lastRepairTime = 0;
  const REPAIR_COOLDOWN_MS = 150;

  function scheduleImmediateOverlayRepair() {
    if (!isExtensionContextValid() || immediateRepairScheduled) {
      return;
    }

    const now = performance.now();
    const delay = Math.max(0, REPAIR_COOLDOWN_MS - (now - lastRepairTime));
    immediateRepairScheduled = true;
    window.setTimeout(() => {
      immediateRepairScheduled = false;
      lastRepairTime = performance.now();
      applyRouteState();
    }, delay);
  }

  async function initialize() {
    settings = await loadSettings();
    globalThis.__awayDebug = shroudDebugSnapshot;
    if (trace.enabled) {
      trace.setLeakProbe(youtubeLeakCandidates);
      // Debug-only profiling: rebind the hot helpers to timed wrappers so
      // perf-5s shows where applyRouteState spends its time. Inactive (and
      // never executed) unless the per-tab debug flag is set.
      const timed = (label, fn) => (...args) => trace.time(label, () => fn(...args));
      cleanInstagramLeftNav = timed("ig.cleanLeftNav", cleanInstagramLeftNav);
      measureInstagramFlyoutInfo = timed("ig.flyoutInfo", measureInstagramFlyoutInfo);
      measureInstagramFloatingMessagesInfo = timed("ig.messagesInfo", measureInstagramFloatingMessagesInfo);
      measureInstagramSidebarRight = timed("ig.sidebarRight", measureInstagramSidebarRight);
      shroudInstagramPostArticles = timed("ig.postArticles", shroudInstagramPostArticles);
      clearYouTubeDocumentState = timed("yt.clearState", clearYouTubeDocumentState);
      shroudDirectMessageMedia = timed("ig.directMedia", shroudDirectMessageMedia);
      shroudInstagramStoryLinks = timed("ig.storyLinks", shroudInstagramStoryLinks);
      shroudInstagramNotificationMedia = timed("ig.notificationMedia", shroudInstagramNotificationMedia);
      applyExploreCurtain = timed("ig.exploreCurtain", applyExploreCurtain);
      syncInstagramShroudsBehindFlyout = timed("ig.syncBehindFlyout", syncInstagramShroudsBehindFlyout);
      applySurfaceShrouds = timed("applySurfaceShrouds", applySurfaceShrouds);
      shroudProfileGridLinks = timed("ig.profileGrid", shroudProfileGridLinks);
      getTikTokMainSurface = timed("tt.mainSurface", getTikTokMainSurface);
      shroudTikTokMediaLinks = timed("tt.mediaLinks", shroudTikTokMediaLinks);
      youtubeShortTargets = timed("yt.shortTargets", youtubeShortTargets);
      getYouTubeMainSurface = timed("yt.mainSurface", getYouTubeMainSurface);
    }
    applyRouteState();

    // Covered media never plays. Covers pause a video once when attached, but
    // sites restart autoplay previews later (Instagram hashtag and Explore
    // grids did, silently, beneath the cover). Media events do not bubble, so
    // listen in the capture phase.
    document.addEventListener("play", (event) => {
      const media = event.target;
      if (media instanceof HTMLMediaElement && media.closest(`[${SHROUD_TARGET_ATTR}]`)) {
        try {
          media.pause();
        } catch {}
      }
    }, true);

    document.addEventListener("wheel", handleWheel, { capture: true, passive: false });
    document.addEventListener("pointerdown", handleTikTokBlockedLinkClick, true);
    document.addEventListener("mousedown", handleTikTokBlockedLinkClick, true);
    document.addEventListener("click", handleTikTokBlockedLinkClick, true);
    document.addEventListener("auxclick", handleTikTokBlockedLinkClick, true);
    document.addEventListener("play", (event) => {
      const tikTokMediaMustStayPaused =
        rules.platformForRoute(currentRoute) === "tiktok" &&
        settings.protectTikTok &&
        (!tikTokFocusedVideoIsOpen() ||
          !(event.target instanceof Element) ||
          !event.target.hasAttribute(TIKTOK_FOCUSED_MEDIA_ATTR));
      const youtubeMediaMustStayPaused =
        rules.platformForRoute(currentRoute) === "youtube" &&
        settings.protectYoutubeShorts && (
          document.documentElement.hasAttribute("data-away-youtube-watch-classifying") ||
          rules.shouldCoverYouTubeHome(currentRoute, settings) ||
          (rules.shouldShroudYouTubeShorts(currentRoute, settings) &&
            event.target instanceof Element &&
            Boolean(event.target.closest(`[${YOUTUBE_SHROUD_ATTR}]`))) ||
          (rules.shouldAllowIntentionalYouTubeShorts(currentRoute, settings) &&
            event.target instanceof Element &&
            Boolean(event.target.closest(`[${YOUTUBE_STATIC_SHORT_ATTR}]`))) ||
          (youtubeWatchClassification === "short" &&
            (!(event.target instanceof Element) ||
              !event.target.hasAttribute(YOUTUBE_FOCUSED_MEDIA_ATTR)))
        );
      if (
        (tikTokMediaMustStayPaused || youtubeMediaMustStayPaused) &&
        event.target instanceof HTMLMediaElement
      ) {
        event.target.pause();
      }
    }, true);
    document.addEventListener("touchstart", handleTouchStart, { capture: true, passive: true });
    document.addEventListener("touchmove", handleTouchMove, { capture: true, passive: false });
    document.addEventListener("keydown", handleKeyDown, true);
    // On window, so it runs before Instagram's own key handling.
    window.addEventListener("keydown", handleInstagramViewerStepKey, true);
    document.addEventListener("pointerdown", handleShroudedClick, true);
    document.addEventListener("mousedown", handleShroudedClick, true);
    document.addEventListener("pointerdown", handleTikTokNavigationControl, true);
    document.addEventListener("mousedown", handleTikTokNavigationControl, true);
    document.addEventListener("pointerdown", handleYouTubeNavigationControl, true);
    document.addEventListener("mousedown", handleYouTubeNavigationControl, true);
    document.addEventListener("click", handleShroudedClick, true);
    document.addEventListener("auxclick", handleShroudedClick, true);
    document.addEventListener("contextmenu", handleCoveredLinkEscape, true);
    document.addEventListener("dragstart", handleCoveredLinkEscape, true);
    document.addEventListener("click", handleTikTokNavigationControl, true);
    document.addEventListener("click", handleYouTubeNavigationControl, true);
    document.addEventListener("click", handleInstagramFlyoutClick, true);
    document.addEventListener("pointerdown", handleInstagramFlyoutClick, true);
    document.addEventListener("click", scheduleRouteChecks, true);
    document.addEventListener("focusin", (e) => {
      if (isSearchFocused()) {
        applyRouteState();
      }
    }, true);
    document.addEventListener("focusout", () => {
      window.setTimeout(applyRouteState, 150);
    }, true);
    document.addEventListener("yt-navigate-start", scheduleRouteChecks, true);
    document.addEventListener("yt-navigate-finish", scheduleRouteChecks, true);
    document.addEventListener("yt-page-data-updated", scheduleRouteChecks, true);
    window.addEventListener("scroll", handleRootScroll, { capture: true, passive: true });
    window.addEventListener("popstate", scheduleRouteChecks);
    window.addEventListener("hashchange", scheduleRouteChecks);
    window.addEventListener("pageshow", scheduleRouteChecks);
    window.addEventListener("resize", scheduleRouteChecks, { passive: true });

    let routeCheckIntervalId = null;

    function hasUnshroudedDirectMedia() {
      if (!directMessageMediaIsCovered()) {
        return false;
      }
      for (const card of document.querySelectorAll("div[role='button']")) {
        if (isSharedMessageCard(card) && !card.querySelector(`:scope > .${SHROUD_CLASS}`)) {
          return true;
        }
      }
      const candidates = document.querySelectorAll(
        "a[href*='/reel' i]:not([data-away-doomscrollin-shrouded]), a[href*='/p/' i]:not([data-away-doomscrollin-shrouded]), a[href*='/tv/' i]:not([data-away-doomscrollin-shrouded])"
      );
      for (const link of candidates) {
        if (!isInsideInstagramMessageSurface(link)) {
          continue;
        }
        if (isInsideInstagramLeftNav(link)) {
          continue;
        }
        if (
          !link.closest(
            "nav, aside, [role='navigation'], [data-away-flyout='true'], [role='tablist'], [role='tab'], header"
          )
        ) {
          return true;
        }
      }
      return false;
    }

    function hasUnshroudedTikTokMedia() {
      if (!settings.protectTikTok) {
        return false;
      }
      if (tikTokSurfaceIsCovered()) {
        const surface = getTikTokMainSurface();
        return Boolean(surface && !surface.hasAttribute(TIKTOK_SHROUD_ATTR));
      }
      if (rules.shouldShroudTikTokMedia(currentRoute, settings)) {
        return tikTokMediaLinks().some((link) => !link.hasAttribute(SHROUD_TARGET_ATTR));
      }
      if (tikTokFocusedVideoIsOpen()) {
        return document.querySelectorAll("video").length > 0 &&
          !document.querySelector(`[${TIKTOK_FOCUSED_MEDIA_ATTR}]`);
      }
      return false;
    }

    function hasUnshroudedYouTubeMedia() {
      if (!settings.protectYoutubeShorts ||
        rules.platformForRoute(currentRoute) !== "youtube") {
        return false;
      }
      if (youtubeStrictNotificationMediaTargets().some((target) =>
        !target.hasAttribute(YOUTUBE_SHROUD_ATTR)
      )) {
        return true;
      }
      if (rules.shouldCoverYouTubeHome(currentRoute, settings)) {
        const surface = getYouTubeMainSurface();
        return Boolean(surface && !surface.hasAttribute(YOUTUBE_SHROUD_ATTR));
      }
      if (rules.shouldShroudYouTubeShorts(currentRoute, settings)) {
        return youtubeShortTargets().some((target) => !target.hasAttribute(YOUTUBE_SHROUD_ATTR));
      }
      if (rules.shouldAllowIntentionalYouTubeShorts(currentRoute, settings)) {
        return youtubeShortLinks().some((link) =>
          !link.hasAttribute("data-away-youtube-original-href")
        );
      }
      if (currentRoute === rules.ROUTES.YOUTUBE_WATCH &&
        youtubeWatchClassification === "short") {
        return document.querySelectorAll("video").length > 0 &&
          !document.querySelector(`[${YOUTUBE_FOCUSED_MEDIA_ATTR}]`);
      }
      return false;
    }

    const overlayRepairObserver = new MutationObserver(() => {
      if (!isExtensionContextValid()) {
        overlayRepairObserver.disconnect();
        if (routeCheckIntervalId) {
          window.clearInterval(routeCheckIntervalId);
        }
        return;
      }
      const needsRepair = trace.time("mutationCheck", () => {
        const detectedRoute = rules.classifySupportedUrl(window.location.href);
        return (rules.shouldBlockImmediately(detectedRoute, settings) &&
            !document.getElementById(OVERLAY_ID)) ||
          rules.shouldCoverSurfaceInPlace(detectedRoute, settings) ||
          rules.shouldShroudProfileGrids(detectedRoute, settings) ||
          detectedRoute === rules.ROUTES.INDIVIDUAL_POST ||
          hasUnshroudedDirectMedia() ||
          getUnshroudedInstagramNotificationMediaTargets().length > 0 ||
          hasUnshroudedTikTokMedia() ||
          hasUnshroudedYouTubeMedia();
      });
      if (needsRepair) {
        scheduleImmediateOverlayRepair();
      }
    });
    overlayRepairObserver.observe(document, { childList: true, subtree: true });

    routeCheckIntervalId = window.setInterval(() => {
      if (!isExtensionContextValid()) {
        window.clearInterval(routeCheckIntervalId);
        overlayRepairObserver.disconnect();
        return;
      }
      applyRouteState();
    }, ROUTE_CHECK_INTERVAL_MS);

    extensionApi.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== "local" || !isExtensionContextValid()) {
        return;
      }
      if (changes.popupLanguage) {
        setMenuLanguage(changes.popupLanguage.newValue);
      }

      const merged = { ...settings };
      for (const key of Object.keys(rules.DEFAULT_SETTINGS)) {
        if (changes[key]) {
          merged[key] = changes[key].newValue;
        }
      }
      settings = rules.normalizeSettings(merged);
      if (changes.protectInstagram || changes.instagramProtectionMode ||
        changes.protectTikTok || changes.tiktokProtectionMode ||
        changes.protectYoutubeShorts || changes.youtubeProtectionMode) {
        resetRootScrollTracking();
      }
      applyRouteState();

      const activeSetting = rules.settingForRoute(overlayReason);
      if (activeSetting && !settings[activeSetting]) {
        removeOverlay();
      }
    });

    extensionApi.runtime.onMessage.addListener((message, sender, sendResponse) => {
      // The menu asks whether protection is running in this tab (a tab opened
      // before an install or update has no content script until reloaded).
      if (message?.type === "away-ping") {
        sendResponse({ alive: true });
        return false;
      }
      if (!message || ![
        "away-instagram-mode-changed",
        "away-tiktok-mode-changed",
        "away-youtube-mode-changed"
      ].includes(message.type)) {
        return;
      }
      const settingKey = message.type === "away-tiktok-mode-changed"
        ? "tiktokProtectionMode"
        : message.type === "away-youtube-mode-changed"
          ? "youtubeProtectionMode"
          : "instagramProtectionMode";
      settings = rules.normalizeSettings({ ...settings, [settingKey]: message.mode });
      resetRootScrollTracking();
      applyRouteState();
    });
  }

  void initialize();
})();
