const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const base = (process.argv[2] || "http://localhost:3044").replace(/\/$/, "");
const origin = "https://sapporo-jihi-rehabili-navi.vercel.app";
const articlePath = "/blog/sapporo-home-exercise-support";
const newsPath = "/news/home-exercise-provider-search-guide-updated";
const title = "札幌で訪問型の運動支援を探すには？訪問リハビリとの違いと確認事項";
async function main() {
  const browser = await chromium.launch({channel: "msedge", headless: true});
  const context = await browser.newContext();
  await context.route("**/*.google-analytics.com/**", route => route.abort());
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  fs.mkdirSync(".next/qa-home-provider-guide", {recursive: true});
  try {
    await page.goto(base + "/blog", {waitUntil: "networkidle"});
    assert.equal(await page.locator(`main a[href="${articlePath}"]`).count(), 1);
    await page.locator(`main a[href="${articlePath}"]`).click();
    await page.waitForURL(base + articlePath);
    for (const width of [320, 390, 1280]) {
      await page.setViewportSize({width, height: 900});
      await page.goto(base + articlePath, {waitUntil: "networkidle"});
      await page.evaluate(() => document.fonts.ready);
      assert.equal(await page.locator("h1").innerText(), title);
      assert((await page.title()).includes(title));
      assert((await page.locator('meta[name="description"]').getAttribute("content")).includes("見積もり"));
      assert.equal(await page.locator('link[rel="canonical"]').getAttribute("href"), origin + articlePath);
      for (const date of ["2026-10-20", "2026-11-24"]) assert.equal(await page.locator(`article header time[datetime="${date}"]`).count(), 1);
      assert.equal(await page.locator("article > section[id]").count(), 9);
      assert.equal(await page.locator("#address-and-quote table tbody tr").count(), 6);
      assert.equal(await page.locator("article dl dt").count(), 5);
      assert((await page.locator("#official-search-flow").innerText()).includes("令和8年10月指定分まで"));
      assert((await page.locator("#official-search-flow").innerText()).includes("現在の空き"));
      assert((await page.locator("#questions-before-booking").innerText()).includes("連絡例"));
      for (const url of ["https://www.city.sapporo.jp/kaigo/k100citizen/k142_1homon.html", "https://www.city.sapporo.jp/kaigo/k300sarch.html", "https://www.city.sapporo.jp/kaigo/k100citizen/k170houkatuyobou.html"]) assert.equal(await page.locator(`article a[href="${url}"]`).count(), 1);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      assert(await page.locator("main > article img").evaluateAll(images => images.length > 0 && images.every(i => i.complete && i.naturalWidth > 0)));
      const posting = (await page.locator('script[type="application/ld+json"]').allTextContents()).map(JSON.parse).find(x => x["@type"] === "BlogPosting");
      assert.equal(posting.datePublished, "2026-10-20T09:00:00+09:00");
      assert.equal(posting.dateModified, "2026-11-24T09:00:00+09:00");
      assert.equal(posting.mainEntityOfPage, origin + articlePath);
      await page.screenshot({path: `.next/qa-home-provider-guide/article-${width}.png`});
      await page.locator("#address-and-quote").screenshot({path: `.next/qa-home-provider-guide/quote-${width}.png`});
    }
    for (const path of await page.locator('main a[href^="/"]').evaluateAll(a => [...new Set(a.map(x => new URL(x.href).pathname))])) assert.equal((await context.request.get(base + path)).status(), 200, path);
    await page.getByRole("link", {name: "掲載施設を探す", exact: true}).click();
    await page.waitForURL(base + "/#search");
    await page.getByLabel("カテゴリ", {exact: true}).selectOption("visit");
    await page.waitForFunction(() => document.querySelectorAll("#facilities article").length > 0);
    await page.goto(base + "/");
    assert.equal(await page.locator(`#guides a[href="${articlePath}"]`).count(), 1);
    await page.goto(base + "/news");
    await page.locator(`main a[href="${newsPath}"]`).click();
    await page.locator(`main article a[href="${articlePath}"]`).click();
    await page.waitForURL(base + articlePath);
    const xml = await page.evaluate(s => [...new DOMParser().parseFromString(s, "application/xml").getElementsByTagName("url")].map(n => ({url: n.querySelector("loc")?.textContent, date: n.querySelector("lastmod")?.textContent})), await (await context.request.get(base + "/sitemap.xml")).text());
    for (const path of [articlePath, newsPath]) {
      assert.equal(xml.filter(x => x.url === origin + path).length, 1);
      assert.equal(xml.find(x => x.url === origin + path).date, "2026-11-24T09:00:00+09:00");
    }
    assert.deepEqual(errors, []);
    console.log("PASS: retained URL/publication, official service directory guidance, home quote table, sources, metadata/JSON-LD/sitemap, home/search/news/related links, 320/390/1280px.");
  } finally { await browser.close(); }
}
main().catch(error => {console.error(error); process.exitCode = 1;});
