// Draws the store images from the real extension pages, filled with sample
// data (store/shots/demo-stub.js), and saves them as PNG files:
//   store/screenshots/{tr,en}/1-curtain.png … 6-setup.png  (1280 × 800)
//   store/screenshots/{tr,en}/promo-440x280.png             (440 × 280)
//   store/screenshots/{tr,en}/marquee-1400x560.png          (1400 × 560)
// 1-curtain.png frames a real screenshot, store/shots/curtain-{tr,en}.png.
// Needs Google Chrome. Usage: node scripts/store-screenshots.mjs
// The store texts are in store/STORE_LISTING.md.
import { createServer } from "node:http";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const output = join(root, "store", "screenshots");
const stub = join(root, "store", "shots", "demo-stub.js");
const chromeCandidates = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome"
].filter(Boolean);
const chrome = chromeCandidates.find((candidate) => existsSync(candidate));
if (!chrome) {
  throw new Error("Google Chrome was not found; set CHROME_PATH.");
}

const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2"
};

// Serves the repository; extension pages get the sample-data stub first.
const server = createServer((request, response) => {
  const path = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
  const file = normalize(join(root, path));
  if (!file.startsWith(root + sep) || !existsSync(file) || statSync(file).isDirectory()) {
    response.writeHead(404);
    response.end();
    return;
  }
  let body = readFileSync(file);
  if (path.startsWith("/src/common/") && file.endsWith(".html")) {
    body = Buffer.from(body.toString("utf8").replace("<head>", '<head><script src="/store/shots/demo-stub.js"></script>'));
  }
  if (path === "/store/shots/demo-stub.js") {
    body = readFileSync(stub);
  }
  response.writeHead(200, { "content-type": types[extname(file)] || "application/octet-stream", "cache-control": "no-store" });
  response.end(body);
});

await new Promise((done) => server.listen(0, "127.0.0.1", done));
const { port } = server.address();

function capture(url, file, width, height) {
  const profile = mkdtempSync(join(tmpdir(), "awaydoom-shots-"));
  return new Promise((done, fail) => {
    const child = spawn(chrome, [
      "--headless=new",
      "--disable-gpu",
      "--hide-scrollbars",
      "--force-device-scale-factor=1",
      "--force-prefers-reduced-motion",
      "--virtual-time-budget=5000",
      `--user-data-dir=${profile}`,
      `--window-size=${width},${height}`,
      `--screenshot=${file}`,
      url
    ], { stdio: "ignore" });
    child.on("error", fail);
    child.on("exit", (code) => {
      rmSync(profile, { recursive: true, force: true });
      if (code === 0 && existsSync(file)) done();
      else fail(new Error(`Chrome exited with ${code} for ${url}`));
    });
  });
}

// The first image is a real screenshot of a covered feed
// (store/shots/curtain-{lang}.png), taken by hand in the browser.
const shots = [
  ["curtain", "1-curtain.png"],
  ["home", "2-home.png"],
  ["platforms", "3-platforms.png"],
  ["analytics", "4-analytics.png"],
  ["guide", "5-guide.png"],
  ["setup", "6-setup.png"]
];

try {
  for (const lang of ["tr", "en"]) {
    const folder = join(output, lang);
    mkdirSync(folder, { recursive: true });
    rmSync(folder, { recursive: true, force: true });
    mkdirSync(folder, { recursive: true });
    for (const [shot, name] of shots) {
      if (shot === "curtain" && !existsSync(join(root, "store", "shots", `curtain-${lang}.png`))) {
        console.log(`${lang}/${name}: skipped, store/shots/curtain-${lang}.png is missing`);
        continue;
      }
      const file = join(folder, name);
      await capture(`http://127.0.0.1:${port}/store/shots/frame.html?shot=${shot}&lang=${lang}`, file, 1280, 800);
      console.log(`${lang}/${name}`);
    }
    const promo = join(folder, "promo-440x280.png");
    await capture(`http://127.0.0.1:${port}/store/shots/frame.html?shot=promo&lang=${lang}`, promo, 440, 280);
    console.log(`${lang}/promo-440x280.png`);
    if (existsSync(join(root, "store", "shots", `curtain-${lang}.png`))) {
      const marquee = join(folder, "marquee-1400x560.png");
      await capture(`http://127.0.0.1:${port}/store/shots/frame.html?shot=marquee&lang=${lang}`, marquee, 1400, 560);
      console.log(`${lang}/marquee-1400x560.png`);
    }
  }
} finally {
  server.close();
}
