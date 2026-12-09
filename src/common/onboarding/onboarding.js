(function initializeOnboarding() {
  "use strict";

  const extensionApi = globalThis.browser || globalThis.chrome;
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
  const modeKeys = ["instagramProtectionMode", "tiktokProtectionMode", "youtubeProtectionMode"];
  const platformDefaults = {
    protectInstagram: true,
    protectTikTok: true,
    protectYoutubeShorts: true
  };

  function message(key) {
    return extensionApi.i18n.getMessage(key) || key;
  }

  function uiLanguage() {
    return extensionApi.i18n.getUILanguage().toLowerCase().startsWith("tr") ? "tr" : "en";
  }

  function applyTranslations() {
    const language = uiLanguage();
    document.documentElement.lang = language;
    document.querySelectorAll("[data-i18n]").forEach((element) => {
      const translated = message(element.dataset.i18n);
      if (translated) {
        element.textContent = translated;
      }
    });
    document.querySelector("[data-privacy-link]").href = language === "tr"
      ? "https://awaydoomscrollin.com/tr/gizlilik/"
      : "https://awaydoomscrollin.com/en/privacy/";
    document.querySelector("[data-mobile-app-link]").href = language === "tr"
      ? "https://awaydoomscrollin.com/tr/"
      : "https://awaydoomscrollin.com/en/";
    document.querySelectorAll("[data-community-link]").forEach((link) => {
      link.href = language === "tr"
        ? "https://resolvecommunity.com/tr/"
        : "https://resolvecommunity.com/en/";
    });
  }

  async function setupPlatformChoices() {
    const stored = await extensionApi.storage.local.get(platformDefaults);
    const status = document.getElementById("platform-status");
    let timer = 0;

    for (const input of document.querySelectorAll("[data-setting]")) {
      input.checked = typeof stored[input.dataset.setting] === "boolean"
        ? stored[input.dataset.setting]
        : platformDefaults[input.dataset.setting];
      input.addEventListener("change", async () => {
        await extensionApi.storage.local.set({ [input.dataset.setting]: input.checked });
        status.textContent = message("onboardingPlatformSaved");
        window.clearTimeout(timer);
        timer = window.setTimeout(() => {
          status.textContent = "";
        }, 1600);
      });
    }
  }

  // Each platform has its own mode, Strict unless one was already chosen.
  // A platform that is off shows its mode dimmed.
  async function setupModeChoices() {
    const stored = await extensionApi.storage.local.get(modeKeys);
    const status = document.getElementById("platform-status");
    let timer = 0;
    for (const input of document.querySelectorAll("[data-mode-key]")) {
      const current = stored[input.dataset.modeKey] === "balanced" ? "balanced" : "strict";
      input.checked = input.value === current;
      if (input.checked) describeMode(input);
      input.addEventListener("change", async () => {
        if (!input.checked) return;
        describeMode(input);
        await extensionApi.storage.local.set({ [input.dataset.modeKey]: input.value });
        status.textContent = message("onboardingPlatformSaved");
        window.clearTimeout(timer);
        timer = window.setTimeout(() => {
          status.textContent = "";
        }, 1600);
      });
    }
  }

  // Under the switch, one line says what the chosen mode does there.
  function describeMode(input) {
    const platform = input.dataset.platform;
    const mode = input.value === "balanced" ? "Balanced" : "Strict";
    document.querySelector(`[data-mode-description="${platform}"]`).textContent =
      message(`${platform}${mode}ModeDescription`);
  }

  // A platform that is off shows no mode.
  function syncPlatformRows() {
    for (const input of document.querySelectorAll("[data-setting]")) {
      input.closest(".platform-card").classList.toggle("is-off", !input.checked);
    }
  }

  // Chrome grants the sites when the extension is installed, so the page
  // usually opens with access already there: then the access step is not
  // shown at all, and the page is only the platform choices. Firefox asks
  // for it here. Allowing it on this page leaves the step in place with a
  // check, so the user sees that it worked.
  async function updateAccessState({ initial = false } = {}) {
    const step = document.getElementById("access-step");
    const button = document.getElementById("grant-site-access");
    const status = document.getElementById("access-status");
    const granted = await extensionApi.permissions.contains({ origins: requiredOrigins });
    step.classList.toggle("is-complete", granted);
    step.querySelector(".step-number").textContent = granted ? "✓" : "1";
    button.hidden = granted;
    // One main action at a time: allowing the sites first, then finishing.
    document.getElementById("finish-setup").classList.toggle("is-quiet", !granted);
    status.classList.remove("is-warning");
    status.textContent = granted ? message("siteAccessGrantedShort") : "";
    if (initial && granted) {
      step.hidden = true;
      document.body.classList.add("access-was-granted");
    }
    document.getElementById("onboarding-title").textContent =
      message(granted ? "onboardingTitle" : "onboardingTitlePending");
    document.getElementById("onboarding-intro").textContent =
      message(granted ? "onboardingSummary" : "onboardingSummaryPending");
    return granted;
  }

  async function start() {
    applyTranslations();
    await setupPlatformChoices();
    await setupModeChoices();
    syncPlatformRows();
    document.querySelectorAll("[data-setting]").forEach((input) =>
      input.addEventListener("change", syncPlatformRows));

    document.getElementById("grant-site-access").addEventListener("click", async () => {
      const status = document.getElementById("access-status");
      try {
        const granted = await extensionApi.permissions.request({ origins: requiredOrigins });
        if (granted && await updateAccessState()) {
          return;
        }
      } catch {
        // Falls through to the message below.
      }
      status.classList.add("is-warning");
      status.textContent = message("siteAccessStillRequired");
    });

    document.getElementById("finish-setup").addEventListener("click", () => {
      window.close();
    });

    try {
      await updateAccessState({ initial: true });
    } catch {
      const status = document.getElementById("access-status");
      status.classList.add("is-warning");
      status.textContent = message("siteAccessStillRequired");
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    void start();
  });
})();
