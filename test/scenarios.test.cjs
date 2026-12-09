// End-to-end scenarios for counting and the day streak: the real background
// script and the real shared rules run in a sandbox with a fake browser API
// and a clock that the test moves.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const common = path.resolve(__dirname, "..", "src", "common");
const rulesSource = fs.readFileSync(path.join(common, "content", "route-rules.js"), "utf8");
const backgroundSource = fs.readFileSync(path.join(common, "background", "background.js"), "utf8");

const wait = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

function createBrowser(initial = {}) {
  const data = { ...initial };
  const listeners = { message: [], changed: [], installed: [], startup: [] };
  const clone = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));
  const storage = {
    async get(keys) {
      await wait(Math.random() * 3);
      if (keys == null) return clone(data);
      if (typeof keys === "string") keys = [keys];
      if (Array.isArray(keys)) {
        return Object.fromEntries(keys.filter((key) => key in data).map((key) => [key, clone(data[key])]));
      }
      return Object.fromEntries(Object.entries(keys).map(([key, fallback]) =>
        [key, key in data ? clone(data[key]) : fallback]));
    },
    async set(values) {
      await wait(Math.random() * 3);
      const changes = {};
      for (const [key, value] of Object.entries(values)) {
        changes[key] = { oldValue: clone(data[key]), newValue: clone(value) };
        data[key] = clone(value);
      }
      for (const listener of listeners.changed) listener(changes, "local");
    }
  };
  const event = (name) => ({ addListener: (fn) => listeners[name].push(fn) });
  const chrome = {
    runtime: {
      id: "extension-id",
      onMessage: event("message"),
      onInstalled: event("installed"),
      onStartup: event("startup"),
      getURL: (file) => `chrome-extension://extension-id/${file}`
    },
    storage: { local: storage, onChanged: event("changed") },
    action: {
      setBadgeText: async () => {},
      setBadgeBackgroundColor: async () => {},
      setTitle: async () => {}
    },
    permissions: {
      contains: async () => true,
      onAdded: { addListener() {} },
      onRemoved: { addListener() {} }
    },
    i18n: { getMessage: (key) => key },
    tabs: { create: async () => {} }
  };
  return { chrome, data, listeners };
}

function startBackground(initial, startTime) {
  const browser = createBrowser(initial);
  let now = new Date(startTime).getTime();
  const RealDate = Date;
  class FakeDate extends RealDate {
    constructor(...args) {
      super(...(args.length ? args : [now]));
    }
    static now() {
      return now;
    }
  }
  const context = vm.createContext({
    chrome: browser.chrome,
    Date: FakeDate,
    console,
    setTimeout,
    clearTimeout,
    Promise,
    URL
  });
  context.globalThis = context;
  vm.runInContext(rulesSource, context);
  vm.runInContext(backgroundSource, context);
  const send = (message, sender = { id: "extension-id" }) => new Promise((resolve) => {
    let answered = false;
    for (const listener of browser.listeners.message) {
      const keepOpen = listener(message, sender, (reply) => {
        answered = true;
        resolve(reply);
      });
      if (keepOpen !== true && !answered) resolve(undefined);
    }
  });
  return {
    ...browser,
    send,
    setTime(value) {
      now = new RealDate(value).getTime();
    }
  };
}

test("every stop from several tabs at once is counted once, by day and by hour", async () => {
  const bg = startBackground({}, "2026-12-07T19:30:00");
  const platforms = ["instagram", "tiktok", "youtube"];
  const stops = Array.from({ length: 30 }, (_, index) => platforms[index % 3]);
  await Promise.all(stops.map((platform) => bg.send({ type: "away-record-intervention", platform })));

  assert.equal(bg.data.interventionCount, 30);
  assert.equal(bg.data.instagramInterventionCount, 10);
  assert.equal(bg.data.tiktokInterventionCount, 10);
  assert.equal(bg.data.youtubeInterventionCount, 10);
  const today = bg.data.interventionDaily["2026-12-07"];
  assert.deepEqual([today.instagram, today.tiktok, today.youtube], [10, 10, 10]);
  assert.deepEqual(today.hours, { 19: 30 });
  assert.equal(bg.data.recentInterventions.length, 10, "the list keeps the last ten");
  assert.ok(bg.data.recentInterventions.every((item) => item.at === new Date("2026-12-07T19:30:00").getTime()));
});

test("messages from elsewhere, or for an unknown platform, are not counted", async () => {
  const bg = startBackground({}, "2026-12-07T10:00:00");
  await bg.send({ type: "away-record-intervention", platform: "instagram" }, { id: "another-extension" });
  await bg.send({ type: "away-record-intervention", platform: "facebook" });
  await bg.send({ type: "something-else", platform: "instagram" });
  await wait(20);
  assert.equal(bg.data.interventionCount, undefined);
  assert.equal(bg.data.interventionDaily, undefined);
});

test("stops either side of midnight land on their own days and hours", async () => {
  const bg = startBackground({}, "2026-12-07T23:59:30");
  await bg.send({ type: "away-record-intervention", platform: "tiktok" });
  bg.setTime("2026-12-08T00:00:30");
  await bg.send({ type: "away-record-intervention", platform: "tiktok" });
  assert.deepEqual(bg.data.interventionDaily["2026-12-07"].hours, { 23: 1 });
  assert.deepEqual(bg.data.interventionDaily["2026-12-08"].hours, { 0: 1 });
  assert.equal(bg.data.interventionCount, 2);
});

test("daily counts are kept for 35 days; the all-time totals are not trimmed", async () => {
  const bg = startBackground({}, "2026-11-01T12:00:00");
  await bg.send({ type: "away-record-intervention", platform: "instagram" });
  bg.setTime("2026-12-05T12:00:00"); // 34 days later: still inside the window
  await bg.send({ type: "away-record-intervention", platform: "instagram" });
  assert.ok(bg.data.interventionDaily["2026-11-01"], "day 35 is kept");
  bg.setTime("2026-12-06T12:00:00"); // 35 days later: the oldest day drops
  await bg.send({ type: "away-record-intervention", platform: "instagram" });
  assert.equal(bg.data.interventionDaily["2026-11-01"], undefined);
  assert.equal(bg.data.interventionCount, 3);
  assert.equal(bg.data.instagramInterventionCount, 3);
});

test("the recent list is newest first and capped at ten", async () => {
  const bg = startBackground({}, "2026-12-07T08:00:00");
  for (let minute = 0; minute < 12; minute += 1) {
    bg.setTime(`2026-12-07T08:${String(minute).padStart(2, "0")}:00`);
    await bg.send({ type: "away-record-intervention", platform: minute % 2 ? "youtube" : "instagram" });
  }
  const times = bg.data.recentInterventions.map((item) => new Date(item.at).getMinutes());
  assert.deepEqual(times, [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]);
});

test("damaged stored statistics are cleaned up instead of breaking the count", async () => {
  const bg = startBackground({
    interventionCount: "lots",
    interventionDaily: { "not-a-day": { instagram: 4 }, "2026-12-07": { instagram: -3, hours: { 25: 2, 9: "x" } } },
    recentInterventions: [{ platform: "myspace", at: 1 }, null]
  }, "2026-12-07T09:15:00");
  await bg.send({ type: "away-record-intervention", platform: "instagram" });
  assert.equal(bg.data.interventionCount, 1);
  assert.deepEqual(Object.keys(bg.data.interventionDaily), ["2026-12-07"]);
  assert.equal(bg.data.interventionDaily["2026-12-07"].instagram, 1);
  assert.deepEqual(bg.data.interventionDaily["2026-12-07"].hours, { 9: 1 });
  assert.equal(bg.data.recentInterventions.length, 1);
});

test("the day streak runs only while all three platforms are on", async () => {
  const bg = startBackground({}, "2026-12-01T10:00:00");
  bg.listeners.installed.forEach((listener) => listener({ reason: "install" }));
  await wait(20);
  const firstStart = bg.data.protectionStreakStartedAt;
  assert.equal(firstStart, new Date("2026-12-01T10:00:00").getTime(), "starts at install");

  bg.setTime("2026-12-03T10:00:00");
  bg.listeners.startup.forEach((listener) => listener());
  await wait(20);
  assert.equal(bg.data.protectionStreakStartedAt, firstStart, "a browser restart keeps it");

  await bg.chrome.storage.local.set({ protectTikTok: false });
  await wait(20);
  assert.equal(bg.data.protectionStreakStartedAt, 0, "turning one platform off ends it");

  bg.setTime("2026-12-04T09:00:00");
  bg.listeners.startup.forEach((listener) => listener());
  await wait(20);
  assert.equal(bg.data.protectionStreakStartedAt, 0, "it stays ended while that platform is off");

  await bg.chrome.storage.local.set({ protectTikTok: true });
  await wait(20);
  assert.equal(bg.data.protectionStreakStartedAt, new Date("2026-12-04T09:00:00").getTime(),
    "all three on again starts a new streak");

  await bg.chrome.storage.local.set({ protectInstagram: false, protectYoutubeShorts: false });
  await wait(20);
  assert.equal(bg.data.protectionStreakStartedAt, 0);
});
