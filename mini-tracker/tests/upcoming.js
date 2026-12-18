// Upcoming sets: hidden and uncounted until their release date (or marked ready), with an admin-only heads-up once
// sets are past release without a catalog update.
const { chromium } = require("playwright");
const U = process.env.U, NODB = process.env.NODB;
let bad = 0;
const ok = (c, msg) => { console.log((c ? "PASS " : "FAIL ") + msg); if (!c) bad = 1; };
const FUTURE = `(() => { const R = Date, t = new R("2028-01-01T12:00:00Z").getTime();
  window.Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(t); } static now() { return t; } }; })();`;

(async () => {
  const b = await chromium.launch();
  const data = await (await fetch(NODB + "/data/minis.json")).json();
  const M = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
  const when = (s) => { const m = /^([A-Z][a-z]{2})(?: (\d{1,2}),)? (\d{4})$/.exec(s.release || ""); return m && new Date(+m[3], M[m[1]], m[2] ? +m[2] : 1); };
  const upcoming = data.sets.filter((s) => when(s) && when(s) > new Date());
  const deadfall = data.sets.find((s) => /^Arcana Unleashed: Deadfall$/.test(s.name));
  ok(upcoming.length > 0 && deadfall && upcoming.includes(deadfall), `data has upcoming sets (${upcoming.length}), including Deadfall`);
  const mk = async (opts = {}) => {
    const ctx = await b.newContext({ viewport: { width: 1300, height: 900 } });
    if (opts.future) await ctx.addInitScript(FUTURE);
    if (opts.cookie) await ctx.addCookies([{ name: "sid", value: opts.cookie, url: U }]);
    const p = await ctx.newPage(); p.errors = []; p.on("pageerror", (e) => p.errors.push(e.message));
    await p.route("https://www.minisgallery.com/**", (r) => r.abort());
    if (opts.ready) await p.route("**/data/minis.js*", async (r) => { const res = await r.fetch(); await r.fulfill({ response: res, body: (await res.text()) + `;window.MINIS_DATA.ready = ${JSON.stringify(opts.ready)};` }); });
    return [ctx, p];
  };
  const sidebar = (p) => p.locator("#setList").innerText();

  for (const layout of ["classic", "releases"]) {
    const [ctx, p] = await mk();
    await p.goto(NODB + `/?layout=${layout}#all`); await p.waitForFunction(() => window.__appReady);
    ok(!/Arcana Unleashed: Deadfall/.test(await sidebar(p)), `${layout}: upcoming set not in the sidebar`);
    await p.goto(NODB + "/#" + deadfall.id); await p.waitForFunction(() => window.__appReady);
    ok(/All sets/.test(await p.locator("#setHeader h2").innerText()), `${layout}: a link to it opens All sets`);
    await p.fill("#search", "Balor"); await p.waitForTimeout(400);
    ok(!/Boxed Miniature/.test(await p.locator("#grid").innerText()), `${layout}: its minis don't appear in search`);
    ok(!p.errors.length, `${layout}: no page errors ` + p.errors.join("; "));
    await ctx.close();
  }
  // Marked ready in the data: shown early.
  let [ctx, p] = await mk({ ready: [deadfall.id] });
  await p.goto(NODB + "/?layout=classic#all"); await p.waitForFunction(() => window.__appReady);
  ok(/Arcana Unleashed: Deadfall/.test(await sidebar(p)), "marked ready: shown before its date");
  await ctx.close();
  // After the release date: shown.
  [ctx, p] = await mk({ future: true });
  await p.goto(NODB + "/?layout=classic#all"); await p.waitForFunction(() => window.__appReady);
  ok(/Arcana Unleashed: Deadfall/.test(await sidebar(p)), "after the release date: shown");
  await ctx.close();

  // Heads-up for admins only, and only when sets are past release without an update.
  const sign = async (email) => { const r = await fetch(U + "/api/signup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password: "correct horse battery" }) });
    return (r.status === 409 ? await fetch(U + "/api/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password: "correct horse battery" }) }) : r).headers.get("set-cookie").split(";")[0].replace("sid=", ""); };
  const adminSid = await sign(process.env.ADMIN_EMAIL), userSid = await sign(`up-user-${Date.now()}@example.com`);
  [ctx, p] = await mk({ future: true, cookie: adminSid });
  await p.goto(U + "/"); await p.waitForFunction(() => window.__appReady); await p.waitForSelector("#openMenuUser:not([hidden])");
  await p.waitForSelector("#dueBanner:not([hidden])");
  ok(/past release date/.test(await p.locator("#dueText").innerText()), "admin sees the update-due banner");
  await p.click("#dueDetails");
  ok(/Past release, catalog needs an update/.test(await p.locator("#detailBody").innerText()), "details list the sets");
  await p.click("#detailClose"); await p.click("#dismissDue");
  ok(await p.locator("#dueBanner").isHidden(), "banner can be dismissed");
  await p.reload(); await p.waitForFunction(() => window.__appReady); await p.waitForSelector("#openMenuUser:not([hidden])"); await p.waitForTimeout(300);
  ok(await p.locator("#dueBanner").isHidden(), "and stays dismissed");
  await p.click("#openMenuUser"); await p.click("#upcomingBtn");
  ok(/Upcoming sets/.test(await p.locator("#detailBody").innerText()), "menu lists upcoming sets");
  ok(!p.errors.length, "no page errors " + p.errors.join("; "));
  await ctx.close();
  [ctx, p] = await mk({ future: true, cookie: userSid });
  await p.goto(U + "/"); await p.waitForFunction(() => window.__appReady); await p.waitForSelector("#openMenuUser:not([hidden])"); await p.waitForTimeout(300);
  ok(await p.locator("#dueBanner").isHidden(), "other users never see it");
  await p.click("#openMenuUser");
  ok(await p.locator("#upcomingBtn").isHidden(), "...or the upcoming-sets menu item");
  await ctx.close();
  await b.close(); process.exit(bad);
})().catch((e) => { console.log("FAIL threw: " + e.stack); process.exit(1); });
