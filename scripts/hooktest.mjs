/* Drives the genuine gift flow to the Golden Brown message end and asserts
   the player shell mounts from the existing onComplete hook. */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import puppeteer from "puppeteer";

const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".mp3": "audio/mpeg", ".woff": "font/woff", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  let p = path.join("dist", decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) p = path.join("dist", "index.html");
  res.setHeader("Content-Type", MIME[path.extname(p)] || "application/octet-stream");
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(4174, r));
const browser = await puppeteer.launch({ headless: "new", args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required", "--mute-audio"] });
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
const errs = [];
page.on("pageerror", (e) => errs.push(e.message));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clickIf = async (sel) => {
  const el = await page.$(sel);
  if (el) { const box = await el.boundingBox(); if (box) { await el.click().catch(() => {}); return true; } }
  return false;
};

await page.goto("http://localhost:4174/", { waitUntil: "networkidle0" });
await sleep(800);
// tap-to-begin
await page.mouse.click(720, 450);
await sleep(1500);

// skip through the wish scenes until the song shell's own skip appears
const t0 = Date.now();
let shellSeen = false;
while (Date.now() - t0 < 60000) {
  if (await page.$(".song-shell-skip")) { shellSeen = true; break; }
  await clickIf(".wish-skip");
  await sleep(700);
}
console.log("song shell reached:", shellSeen);
await page.screenshot({ path: "qa/hook-1-shell.png" });

// skip the song phases into the message, then skip message beats
if (shellSeen) {
  for (let i = 0; i < 6; i++) { await clickIf(".song-shell-skip"); await sleep(600); }
  await page.screenshot({ path: "qa/hook-2-message.png" });
  // Beat 9 waits for the recording to end (~145s of audio). Keep tapping.
  const t1 = Date.now();
  let mounted = false;
  while (Date.now() - t1 < 175000) {
    if (await page.$(".player-root")) { mounted = true; break; }
    await clickIf(".song-shell-skip");
    await page.mouse.click(720, 450).catch(() => {});
    await sleep(1500);
  }
  console.log("PLAYER MOUNTED FROM REAL onComplete HOOK:", mounted);
  if (mounted) {
    await sleep(1200);
    await page.screenshot({ path: "qa/hook-3-player.png" });
    const info = await page.evaluate(() => ({
      title: document.querySelector(".home-title")?.textContent,
      dots: document.querySelectorAll(".groove-dot.is-played").length,
    }));
    console.log("player state:", JSON.stringify(info));
  }
}
console.log("pageerrors:", errs.length ? errs.join(" | ") : "none");
await browser.close();
server.close();