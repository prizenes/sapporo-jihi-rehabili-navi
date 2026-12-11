const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const base = (process.argv[2] || "http://localhost:3049").replace(/\/$/, "");
const origin = "https://sapporo-jihi-rehabili-navi.vercel.app";
const articlePath = "/blog/sapporo-private-rehab-guide";
const newsPath = "/news/purpose-search-shortlist-guide-updated";
const title = "札幌で自費リハビリ・運動支援施設を選ぶときの7つの確認ポイント";
const sections = ["purpose", "search-purpose", "people", "compare", "access", "shortlist", "first-contact"];
const sources = ["https://www.japanpt.or.jp/about_pt/therapy/", "https://www.jaot.or.jp/about/definition/"];
const m = { exports: {} };
new Function("module", "exports", ts.transpile(fs.readFileSync("data/facilities.ts", "utf8"), { module: ts.ModuleKind.CommonJS }))(m, m.exports);
const facilities = m.exports.FACILITIES.filter(f => f.isPublic);
const purposes = [
  ["after-hospital", "退院後もリハビリ・運動を続けたい"],
  ["fall-prevention", "いつまでも自分の足で歩きたい"],
  ["joint", "膝や腰に不安があっても運動したい"],
  ["posture-pilates", "姿勢や体の使い方を整えたい"],
  ["personal-training", "体力・筋力をつけたい"],
  ["sports", "スポーツをもっと楽しみたい"],
];

async function main() {
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  const context = await browser.newContext();
  // These layout checks are not organic visits.
  await context.route("**/*.google-analytics.com/**", route => route.abort());
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  fs.mkdirSync(".next/qa-facility-choice", { recursive: true });
  try {
    await page.goto(base + "/blog", { waitUntil: "networkidle" });
    await page.locator(`main a[href="${articlePath}"]`).click();
    await page.waitForURL(base + articlePath);
    for (const width of [320, 390, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(base + articlePath, { waitUntil: "networkidle" });
      await page.evaluate(() => document.fonts.ready);
      assert.equal(await page.locator("h1").innerText(), title);
      assert((await page.title()).includes(title));
      assert((await page.locator('meta[name="description"]').getAttribute("content")).includes("生活の希望を目的別検索"));
      assert.equal(await page.locator('link[rel="canonical"]').getAttribute("href"), origin + articlePath);
      assert.equal(await page.locator('article header time[datetime="2026-10-15"]').count(), 1);
      assert.equal(await page.locator('article header time[datetime="2026-12-11"]').count(), 1);
      assert.equal(await page.locator("article > section[id]").count(), 7);
      for (const id of sections) assert.equal(await page.locator(`article section[id="${id}"]`).count(), 1);
      assert.equal(await page.locator("#search-purpose table tbody tr").count(), 6);
      assert.equal(await page.locator("#compare table tbody tr").count(), 7);
      assert.equal(await page.locator("#shortlist table tbody tr").count(), 3);
      assert.equal(await page.locator("article dl dt").count(), 4);
      assert((await page.locator("#purpose").innerText()).includes("整体を主サービスとする施設は掲載対象外"));
      assert((await page.locator("#shortlist").innerText()).includes("未確認"));
      assert((await page.locator("#first-contact").innerText()).includes("2026年12月11日"));
      for (const url of sources) assert.equal(await page.locator(`article a[href="${url}"]`).count(), 1);
      const posting = (await page.locator('script[type="application/ld+json"]').allTextContents()).map(JSON.parse).find(x => x["@type"] === "BlogPosting");
      assert.equal(posting.mainEntityOfPage, origin + articlePath);
      assert.equal(posting.datePublished, "2026-10-15T09:00:00+09:00");
      assert.equal(posting.dateModified, "2026-12-11T09:00:00+09:00");
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      assert(await page.locator("main > article img").evaluateAll(images => images.length > 0 && images.every(img => img.complete && img.naturalWidth > 0)));
      await page.screenshot({ path: `.next/qa-facility-choice/article-${width}.png` });
      await page.locator("#search-purpose").screenshot({ path: `.next/qa-facility-choice/search-${width}.png` });
      await page.locator("#shortlist").screenshot({ path: `.next/qa-facility-choice/shortlist-${width}.png` });
      await page.getByRole("link", { name: "掲載施設を探す", exact: true }).click();
      await page.waitForURL(base + "/#search");
      for (const [id, label] of purposes) {
        await page.locator("#purpose").getByRole("button", { name: label, exact: false }).click();
        assert.equal(await page.locator("#purpose").getByRole("button", { name: label, exact: false }).getAttribute("aria-pressed"), "true");
        assert.equal(await page.getByLabel("目的", { exact: true }).inputValue(), id);
        assert.equal(await page.locator("#facilities article").count(), facilities.filter(f => f.purposes.includes(id)).length);
      }
    }
    await page.goto(base + "/news", { waitUntil: "networkidle" });
    await page.locator(`main a[href="${newsPath}"]`).click();
    await page.waitForURL(base + newsPath);
    await page.locator(`main article a[href="${articlePath}"]`).click();
    await page.waitForURL(base + articlePath);
    for (const href of await page.locator('main a[href^="/"]').evaluateAll(links => [...new Set(links.map(link => new URL(link.href).pathname))])) assert.equal((await context.request.get(base + href)).status(), 200, href);
    const sitemap = await (await context.request.get(base + "/sitemap.xml")).text();
    for (const path of [articlePath, newsPath]) assert.equal(sitemap.split(`<loc>${origin}${path}</loc>`).length - 1, 1);
    assert(sitemap.includes("<lastmod>2026-12-11"));
    assert.deepEqual(errors, []);
    console.log("PASS: updated choice guide, seven sections, mobile/desktop, tables, images, dates, metadata, JSON-LD, sources, news, sitemap and all six purpose filters.");
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
