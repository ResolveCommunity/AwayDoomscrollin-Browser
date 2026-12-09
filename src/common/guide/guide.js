(function initializeGuide() {
  "use strict";

  // Fills the page in the menu's language (or the browser's, before one was
  // chosen). Reads one stored value, the language; writes nothing.
  const extensionApi = globalThis.browser || globalThis.chrome;
  const catalog = globalThis.AwayDoomscrollinPopupMessages || {};

  function browserLanguage() {
    return extensionApi.i18n.getUILanguage().toLowerCase().startsWith("tr") ? "tr" : "en";
  }

  function render(language) {
    const message = (key) => catalog[language]?.[key] || extensionApi.i18n.getMessage(key) || "";
    document.documentElement.lang = language;
    for (const element of document.querySelectorAll("[data-i18n]")) {
      const text = message(element.dataset.i18n);
      if (text) {
        element.textContent = text;
      }
    }
    const links = {
      "[data-website-link]": `https://awaydoomscrollin.com/${language}/`,
      "[data-community-link]": `https://resolvecommunity.com/${language}/`,
      "[data-privacy-link]": language === "tr"
        ? "https://awaydoomscrollin.com/tr/gizlilik/"
        : "https://awaydoomscrollin.com/en/privacy/"
    };
    for (const [selector, href] of Object.entries(links)) {
      const link = document.querySelector(selector);
      if (link) link.href = href;
    }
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

  let currentLanguage = browserLanguage();
  for (const link of document.querySelectorAll("[data-copy-email]")) {
    const note = link.querySelector("[data-copy-note]");
    let timer = 0;
    link.addEventListener("click", async (event) => {
      event.preventDefault();
      const copied = await copyText(link.dataset.copyEmail);
      if (!note) return;
      const message = (key) => catalog[currentLanguage]?.[key] || extensionApi.i18n.getMessage(key) || "";
      window.clearTimeout(timer);
      note.textContent = message(copied ? "emailCopied" : "emailCopyFailed");
      timer = window.setTimeout(() => {
        note.textContent = link.dataset.copyEmail;
      }, 2400);
    });
  }

  render(currentLanguage);
  Promise.resolve(extensionApi.storage.local.get("popupLanguage"))
    .then((stored) => {
      if (stored?.popupLanguage === "tr" || stored?.popupLanguage === "en") {
        currentLanguage = stored.popupLanguage;
        render(stored.popupLanguage);
      }
    })
    .catch(() => {});
})();
