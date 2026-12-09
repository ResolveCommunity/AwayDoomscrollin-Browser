(function exposeDebugTrace(root) {
  "use strict";

  // Local-only diagnostics for development. Disabled by default; enable per
  // tab with `sessionStorage.setItem("awayDoomscrollinDebug", "1")` and reload.
  // Output goes to this tab's console only: nothing is stored or transmitted,
  // and entries carry route names and timings, never URLs, titles, or names.
  const SESSION_KEY = "awayDoomscrollinDebug";
  const PREFIX = "[AwayDoomscrollin]";

  let enabled = false;
  try {
    enabled = root.sessionStorage?.getItem(SESSION_KEY) === "1";
  } catch {
    enabled = false;
  }

  let frame = 0;
  let lastHref = "";
  let urlChangedAt = 0;
  let urlChangedFrame = 0;
  let leakProbe = null;
  let activeLeak = null;

  function now() {
    return Math.round(performance.now());
  }

  function log(event, detail) {
    if (!enabled) return;
    // Serialize so the entry stays readable in copied or captured console text.
    const text = detail === undefined ? "" : JSON.stringify(detail);
    console.debug(`${PREFIX} t=${now()} f=${frame} ${event} ${text}`);
  }

  function sinceUrlChange() {
    return urlChangedAt ? { ms: now() - urlChangedAt, frames: frame - urlChangedFrame } : null;
  }

  // An element leaks when part of it is on screen and a hit test at its centre
  // lands on the element itself rather than on a cover. Hidden elements
  // (visibility:hidden, display:none) are not hit-testable, so they never leak.
  function isPaintedUncovered(element) {
    if (!(element instanceof Element)) return false;
    const rect = element.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return false;
    if (rect.bottom <= 0 || rect.right <= 0 ||
      rect.top >= root.innerHeight || rect.left >= root.innerWidth) {
      return false;
    }
    const x = Math.min(Math.max(rect.left + rect.width / 2, 0), root.innerWidth - 1);
    const y = Math.min(Math.max(rect.top + rect.height / 2, 0), root.innerHeight - 1);
    const hit = document.elementFromPoint(x, y);
    // Covers are appended inside the element they cover; a hit on one means
    // the element is covered, not leaking.
    if (!hit || hit.closest(".away-doomscrollin-shroud")) return false;
    return hit === element || element.contains(hit);
  }

  // Structural description only (tag and a few YouTube layout attributes);
  // never text, titles, links, or names.
  function describe(element) {
    let description = element.tagName.toLowerCase();
    for (const attribute of ["page-subtype", "is-shorts", "hidden"]) {
      if (element.hasAttribute(attribute)) {
        const value = element.getAttribute(attribute);
        description += value ? `[${attribute}=${value}]` : `[${attribute}]`;
      }
    }
    const page = element.closest("ytd-browse, ytd-watch-flexy, ytd-search");
    if (page && page !== element) {
      description += ` in ${page.tagName.toLowerCase()}`;
      const subtype = page.getAttribute("page-subtype");
      if (subtype) description += `[${subtype}]`;
    }
    return description;
  }

  function sampleLeaks() {
    if (typeof leakProbe !== "function") return;
    let findings;
    try {
      findings = leakProbe();
    } catch (error) {
      log("leak-probe-error", String(error));
      return;
    }
    const counts = {};
    const examples = {};
    for (const { kind, element } of findings || []) {
      if (isPaintedUncovered(element)) {
        counts[kind] = (counts[kind] || 0) + 1;
        if (!examples[kind]) examples[kind] = describe(element);
      }
    }
    const signature = Object.keys(counts).sort().join(",");
    if (signature && !activeLeak) {
      activeLeak = { signature, startedAt: now(), startedFrame: frame, max: counts };
      log("LEAK-START", { kinds: counts, examples, sinceUrlChange: sinceUrlChange() });
    } else if (signature && activeLeak) {
      for (const [kind, count] of Object.entries(counts)) {
        activeLeak.max[kind] = Math.max(activeLeak.max[kind] || 0, count);
      }
    } else if (!signature && activeLeak) {
      log("LEAK-END", {
        kinds: activeLeak.max,
        ms: now() - activeLeak.startedAt,
        frames: frame - activeLeak.startedFrame
      });
      activeLeak = null;
    }
  }

  function onFrame() {
    frame += 1;
    if (root.location.href !== lastHref) {
      lastHref = root.location.href;
      urlChangedAt = now();
      urlChangedFrame = frame;
      log("url-changed");
    }
    sampleLeaks();
    root.requestAnimationFrame(onFrame);
  }

  if (enabled) {
    lastHref = root.location.href;
    for (const type of ["yt-navigate-start", "yt-navigate-finish", "yt-page-data-updated"]) {
      document.addEventListener(type, () => log(type, { sinceUrlChange: sinceUrlChange() }), true);
    }
    document.addEventListener("visibilitychange", () => log("visibility", document.visibilityState));
    root.requestAnimationFrame(onFrame);
    log("trace-enabled");
  }

  // Main-thread cost of the content script, flushed every 5 s while enabled.
  const perf = {};
  function time(label, fn) {
    if (!enabled) return fn();
    const started = performance.now();
    try {
      return fn();
    } finally {
      const elapsed = performance.now() - started;
      const entry = perf[label] || (perf[label] = { calls: 0, totalMs: 0, maxMs: 0 });
      entry.calls += 1;
      entry.totalMs += elapsed;
      entry.maxMs = Math.max(entry.maxMs, elapsed);
    }
  }

  if (enabled) {
    root.setInterval(() => {
      const labels = Object.keys(perf);
      if (labels.length === 0) return;
      const summary = {};
      for (const label of labels) {
        const entry = perf[label];
        summary[label] = {
          calls: entry.calls,
          totalMs: Math.round(entry.totalMs),
          maxMs: Math.round(entry.maxMs * 10) / 10
        };
        delete perf[label];
      }
      log("perf-5s", summary);
    }, 5000);
  }

  root.AwayDoomscrollinDebugTrace = Object.freeze({
    get enabled() {
      return enabled;
    },
    log,
    time,
    sinceUrlChange,
    setLeakProbe(probe) {
      leakProbe = probe;
    }
  });
})(globalThis);
