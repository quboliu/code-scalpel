#!/usr/bin/env node
/**
 * ui-replicate / shot.cjs —— 给「设计图复刻」用的轻量截图器。
 * 截真实部署(本地 dev/preview 端口),全页 PNG + 量关键 DOM 几何 + 收 console error。
 * 复用 repo 里的 puppeteer-core(scripts/node_modules)与 /usr/bin/chromium,无需额外装包。
 *
 * 用法:
 *   node shot.cjs <url> <out.png> [viewportWidth=1536] [selector1,selector2,...]
 * 例:
 *   node shot.cjs http://localhost:5188/ /tmp/v3.png 1536 ".nav,.hero,.cards"
 *
 * 退出码:有 console error / pageerror 时非 0(可当冒烟门禁)。
 */
const path = require("path");

function loadPuppeteer() {
  const guesses = [
    "puppeteer-core",
    path.resolve(process.cwd(), "scripts/node_modules/puppeteer-core"),
    path.resolve(__dirname, "../../../scripts/node_modules/puppeteer-core"),
    path.resolve(__dirname, "../../../../scripts/node_modules/puppeteer-core"),
  ];
  for (const g of guesses) {
    try {
      return require(g);
    } catch {
      /* try next */
    }
  }
  throw new Error("puppeteer-core 未找到;到 <repo>/scripts 下 `npm i puppeteer-core` 或设 NODE_PATH");
}

(async () => {
  const url = process.argv[2] || "http://localhost:5188/";
  const out = process.argv[3] || "/tmp/ui-shot.png";
  const w = parseInt(process.argv[4] || "1536", 10);
  const selectors = (process.argv[5] || "").split(",").map((s) => s.trim()).filter(Boolean);
  const chromium = process.env.CS_CHROMIUM || "/usr/bin/chromium";
  const puppeteer = loadPuppeteer();

  const browser = await puppeteer.launch({
    executablePath: chromium,
    headless: "new",
    args: ["--no-sandbox", "--disable-setuid-sandbox", "--force-device-scale-factor=1"],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: w, height: 1100, deviceScaleFactor: 1 });
  const errors = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push("PAGEERR: " + e.message));
  await page.goto(url, { waitUntil: "networkidle0", timeout: 30000 });
  await new Promise((r) => setTimeout(r, 600));
  await page.screenshot({ path: out, fullPage: true });

  if (selectors.length) {
    const geo = await page.evaluate((sels) => {
      const o = {};
      for (const s of sels) {
        const el = document.querySelector(s);
        if (!el) { o[s] = null; continue; }
        const r = el.getBoundingClientRect();
        o[s] = { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
      }
      return o;
    }, selectors);
    console.log("GEO:", JSON.stringify(geo));
  }
  console.log("SHOT:", out);
  console.log("ERRORS:", JSON.stringify(errors));
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(2);
});
