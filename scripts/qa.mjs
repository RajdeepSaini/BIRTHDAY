/* QA harness: serves dist/ and drives the player with Puppeteer.
   Usage: node scripts/qa.mjs <roundName> [--mobile-only|--desktop-only] */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import puppeteer from "puppeteer";

const ROUND = process.argv[2] || "round1";
const ONLY = process.argv.includes("--mobile-only") ? "mobile" : process.argv.includes("--desktop-only") ? "desktop" : "both";
const DIR = path.resolve("qa", ROUND);
fs.mkdirSync(DIR, { recursive: true });

const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".mp3": "audio/mpeg", ".woff": "font/woff", ".woff2": "font/woff2", ".svg": "image/svg+xml" };
const server = http.createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  let p = path.join("dist", decodeURIComponent(url.pathname));
  if (url.pathname === "/" || !fs.existsSync(p) || fs.statSync(p).isDirectory()) p = path.join("dist", "index.html");
  const ext = path.extname(p);
  res.setHeader("Content-Type", MIME[ext] || "application/octet-stream");
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(4173, r));

const browser = await puppeteer.launch({
  headless: "new",
  args: ["--no-sandbox", "--disable-setuid-sandbox", "--autoplay-policy=no-user-gesture-required", "--mute-audio", "--window-size=1440,900"],
});

const errors = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function newPage(vp) {
  const page = await browser.newPage();
  await page.setViewport(vp);
  page.on("pageerror", (e) => errors.push(`[${vp.tag}] pageerror: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error") errors.push(`[${vp.tag}] console: ${m.text()}`); });
  return page;
}
const shot = (page, name) => page.screenshot({ path: path.join(DIR, `${name}.png`) });
const probe = async (page, label) => {
  const info = await page.evaluate(() => {
    const q = (s) => document.querySelector(s);
    const active = q(".stage-step.is-active");
    return {
      title: q(".home-title")?.textContent ?? null,
      teaser: q(".home-teaser")?.textContent ?? null,
      locked: !!document.querySelector('.shelf-item[style*="z-index: 60"] .sleeve-seal'),
      playedDots: document.querySelectorAll(".groove-dot.is-played").length,
      stage: active?.textContent ?? null,
      transitions: document.querySelectorAll(".play-transition").length,
      overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
      bodyScroll: document.documentElement.scrollHeight > window.innerHeight + 1,
    };
  });
  console.log(`${label}: ${JSON.stringify(info)}`);
  return info;
};

const MOBILE = { tag: "m", width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const DESKTOP = { tag: "d", width: 1440, height: 900, deviceScaleFactor: 1 };

async function run(vp) {
  const t = vp.tag;
  const page = await newPage(vp);
  const base = "http://localhost:4173/?player=1";

  // ---- home, centred on each record via arrows / dots
  await page.goto(base, { waitUntil: "networkidle0" });
  await page.evaluate(() => document.fonts.ready);
  await sleep(900);
  await shot(page, `${t}-home-0-golden`);
  await probe(page, `${t} home GB`);

  // navigate with keyboard to each record
  for (let i = 1; i < 7; i++) {
    await page.keyboard.press("ArrowRight");
    await sleep(650);
    await shot(page, `${t}-home-${i}`);
  }
  await probe(page, `${t} home finale (locked)`);

  // locked Play → shake, nothing else
  await page.click(".play-btn");
  await sleep(200);
  await shot(page, `${t}-locked-shake`);
  await probe(page, `${t} after locked play`);

  // swipe back (drag on the shelf)
  const shelf = await page.$(".home-shelf");
  const box = await shelf.boundingBox();
  const cy = box.y + box.height / 2;
  const cx = box.x + box.width / 2;
  if (vp.hasTouch) {
    await page.touchscreen.touchStart(cx - 120, cy);
    for (let k = 0; k < 8; k++) { await page.touchscreen.touchMove(cx - 120 + k * 30, cy); await sleep(16); }
    await page.touchscreen.touchEnd();
  } else {
    await page.mouse.move(cx - 140, cy);
    await page.mouse.down();
    for (let k = 0; k < 8; k++) { await page.mouse.move(cx - 140 + k * 35, cy); await sleep(16); }
    await page.mouse.up();
  }
  await sleep(700);
  await probe(page, `${t} after swipe right→left content`);

  // ---- play transition on a placeholder (record index 1)
  await page.goto(base, { waitUntil: "networkidle0" });
  await sleep(700);
  await page.keyboard.press("ArrowRight");
  await sleep(650);
  await page.click(".play-btn");
  await sleep(120); await shot(page, `${t}-trans-1-slide`);
  await sleep(330); await shot(page, `${t}-trans-2-lower`);
  await sleep(330); await shot(page, `${t}-trans-3-needle`);
  await sleep(330); await shot(page, `${t}-trans-4-spin`);
  await sleep(900); await shot(page, `${t}-listen-early`);
  await probe(page, `${t} listen`);
  await sleep(3500); await shot(page, `${t}-listen-mid`);

  // skip → feel
  await page.click(".song-skip");
  await sleep(800);
  await shot(page, `${t}-feel`);
  await probe(page, `${t} feel`);
  // tap to connect
  await page.mouse.click(vp.width / 2, vp.height / 2);
  await sleep(900);
  await shot(page, `${t}-feel-linked`);
  await sleep(1800);
  await shot(page, `${t}-read-1`);
  await probe(page, `${t} read`);
  // tap through read → complete → home + dot
  await page.mouse.click(vp.width / 2, vp.height / 2);
  await sleep(400);
  await shot(page, `${t}-read-2`);
  await page.mouse.click(vp.width / 2, vp.height / 2);
  await sleep(900);
  await shot(page, `${t}-home-after-complete`);
  await probe(page, `${t} home after complete`);

  // ---- rapid taps on Play: exactly one transition
  await page.click(".play-btn"); await page.click(".play-btn").catch(() => {});
  await page.click(".play-btn").catch(() => {});
  await sleep(300);
  const transCount = await page.evaluate(() => document.querySelectorAll(".play-transition").length);
  console.log(`${t} rapid-tap transitions: ${transCount}`);
  // close mid-song via X
  await sleep(2400);
  await page.click(".song-topbar .icon-btn");
  await sleep(600);
  await probe(page, `${t} after close mid-song`);
  await shot(page, `${t}-home-after-close`);

  // ---- GB real audio listen
  await page.goto(`${base}&song=golden-brown`, { waitUntil: "networkidle0" });
  await sleep(1000);
  await page.mouse.click(vp.width / 2, vp.height - 100); // unlock audio (read tap? listen ignores)
  await sleep(5200);
  await shot(page, `${t}-gb-listen`);
  await probe(page, `${t} GB listen`);

  // ---- unlock finale: seed all six played
  await page.evaluate(() => {
    localStorage.setItem("birthday.player.played.v1", JSON.stringify(["golden-brown", "i-really-like-you", "me-because-of-you", "l-o-v-e", "rewrite-the-stars", "hometown-smile"]));
  });
  await page.goto(base, { waitUntil: "networkidle0" });
  await sleep(700);
  for (let i = 0; i < 6; i++) { await page.keyboard.press("ArrowRight"); await sleep(120); }
  await sleep(800);
  await shot(page, `${t}-finale-unlocked`);
  await probe(page, `${t} finale unlocked`);

  // ---- reset
  await page.goto(`${base}&reset=1`, { waitUntil: "networkidle0" });
  await sleep(600);
  const afterReset = await page.evaluate(() => localStorage.getItem("birthday.player.played.v1"));
  console.log(`${t} after reset storage: ${afterReset}`);

  await page.close();
}

if (ONLY !== "desktop") await run(MOBILE);
if (ONLY !== "mobile") await run(DESKTOP);

// ---- reduced motion: the whole flow must still complete, without travel
{
  const page = await newPage({ ...MOBILE, tag: "rm" });
  await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  await page.goto("http://localhost:4173/?player=1", { waitUntil: "networkidle0" });
  await sleep(600);
  await shot(page, "rm-home");
  await page.keyboard.press("ArrowRight");
  await sleep(200);
  await page.click(".play-btn");
  await sleep(900);
  await probe(page, "rm after play (should be listen)");
  await page.click(".song-skip"); await sleep(500);
  await page.mouse.click(195, 400); await sleep(1300);
  await probe(page, "rm after feel tap (should be read)");
  await page.mouse.click(195, 400); await sleep(450);
  await page.mouse.click(195, 400); await sleep(1000);
  await probe(page, "rm after read taps (should be home, 2 dots)");
  await shot(page, "rm-home-after");
  await page.close();
}

// ---- small phone: nothing may clip or overflow
{
  const page = await newPage({ tag: "sm", width: 360, height: 640, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.goto("http://localhost:4173/?player=1", { waitUntil: "networkidle0" });
  await sleep(700);
  await shot(page, "sm-home");
  await probe(page, "sm home 360x640");
  const playVisible = await page.evaluate(() => {
    const r = document.querySelector(".play-btn").getBoundingClientRect();
    const f = document.querySelector(".home-footer").getBoundingClientRect();
    return { playBottom: r.bottom, footerTop: f.top, vh: window.innerHeight, overlap: r.bottom > f.top };
  });
  console.log("sm play/footer:", JSON.stringify(playVisible));
  await page.close();
}

console.log("ERRORS:", errors.length ? errors.join("\n") : "none");
await browser.close();
server.close();
