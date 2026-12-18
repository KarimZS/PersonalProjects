// "Add a mini": the API (ownership, photos, admin) and the app (guest, merge into an account, edit, delete, import/export).
const { chromium } = require("playwright");
const U = process.env.U;
let bad = 0;
const ok = (c, msg) => { console.log((c ? "PASS " : "FAIL ") + msg); if (!c) bad = 1; };
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const DATA_URL = "data:image/png;base64," + PNG;
const JSON_H = { "Content-Type": "application/json" };
const stamp = Date.now();

async function account(email) {
  const body = JSON.stringify({ email, password: "correct horse battery" });
  let r = await fetch(U + "/api/signup", { method: "POST", headers: JSON_H, body });
  if (r.status === 409) r = await fetch(U + "/api/login", { method: "POST", headers: JSON_H, body });
  if (!r.ok) throw new Error(`can't sign in ${email}: ${r.status}`);
  return r.headers.get("set-cookie").split(";")[0];
}
const call = (cookie, method, url, body) => fetch(U + url, { method, headers: { cookie, ...(body !== undefined && JSON_H) }, body: body !== undefined ? JSON.stringify(body) : undefined });

async function api() {
  const a = await account(`cm-a-${stamp}@example.com`), b = await account(`cm-b-${stamp}@example.com`);
  const admin = await account(process.env.ADMIN_EMAIL);
  ok((await fetch(U + "/api/custom-minis")).status === 401, "list needs a login");
  ok((await call(a, "POST", "/api/custom-minis", { name: "  " })).status === 400, "name required");
  ok((await call(a, "POST", "/api/custom-minis", { name: "x", image: "data:text/html;base64,PGI+" })).status === 400, "non-image refused");
  ok((await call(a, "POST", "/api/custom-minis", { name: "x", image: "data:image/png;base64,AAAAAAAA" })).status === 400, "fake PNG refused");
  const r = await call(a, "POST", "/api/custom-minis", { name: "Holiday Mimic", set: "WizKids promo", number: "7", rarity: "Promo", size: "Small", note: "gift", suggest: true, image: DATA_URL });
  const { mini } = await r.json();
  ok(r.status === 201 && mini.name === "Holiday Mimic" && mini.owned === 1 && mini.suggest && /^\/api\/custom-minis\/\d+\/image\?v=\d+$/.test(mini.image), "create returns the mini with a photo link");
  const plain = (await (await call(a, "POST", "/api/custom-minis", { name: "Plain one", owned: 0, wish: true })).json()).mini;
  ok(plain.image === "" && plain.owned === 0 && plain.wish, "wishlist mini without a photo");
  const img = await call(a, "GET", mini.image);
  ok(img.status === 200 && img.headers.get("content-type") === "image/png" && (await img.arrayBuffer()).byteLength > 20, "owner can load the photo");
  ok((await call(b, "GET", mini.image)).status === 404, "other accounts can't load it");
  ok((await fetch(U + mini.image)).status === 401, "photos need a login");
  ok((await (await call(b, "GET", "/api/custom-minis")).json()).minis.length === 0, "other accounts don't see it");
  ok((await call(b, "PATCH", `/api/custom-minis/${mini.id}`, { owned: 9 })).status === 404, "other accounts can't change it");
  await call(b, "DELETE", `/api/custom-minis/${mini.id}`, {});
  ok((await (await call(a, "GET", "/api/custom-minis")).json()).minis.length === 2, "other accounts can't delete it");
  const p = await (await call(a, "PATCH", `/api/custom-minis/${mini.id}`, { owned: 3, name: "Holiday Mimic II" })).json();
  ok(p.mini.owned === 3 && p.mini.name === "Holiday Mimic II" && p.mini.image.split("?")[0] === mini.image.split("?")[0], "update changes fields, keeps the photo");
  ok(!(await (await call(a, "PATCH", `/api/custom-minis/${mini.id}`, { removeImage: true })).json()).mini.image, "photo can be removed");
  // admin export: all rows; photo links only for suggested minis
  ok((await call(a, "GET", "/api/admin/export/custom-minis.csv")).status === 404, "export hidden from users");
  await call(a, "PATCH", `/api/custom-minis/${mini.id}`, { image: DATA_URL });
  const csv = await (await call(admin, "GET", "/api/admin/export/custom-minis.csv")).text();
  ok(/Holiday Mimic II/.test(csv) && /Plain one/.test(csv) && /,true,true,\/api\/admin\/custom-minis\/\d+\/image,/.test(csv), "admin export lists them, with a photo link for suggestions");
  ok((await call(admin, "GET", `/api/admin/custom-minis/${mini.id}/image`)).status === 200, "admin can see a suggested photo");
  ok((await call(admin, "GET", `/api/admin/custom-minis/${plain.id}/image`)).status === 404, "...but not others'");
  ok((await call(a, "GET", `/api/admin/custom-minis/${mini.id}/image`)).status === 404, "users can't use the admin photo route");
  await call(a, "DELETE", `/api/custom-minis/${mini.id}`, {});
  ok((await (await call(a, "GET", "/api/custom-minis")).json()).minis.length === 1, "owner can delete");
}

async function ui(b) {
  const tap = (p, sel) => p.locator(sel).first().click();
  const mk = async () => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, acceptDownloads: true });
    const p = await ctx.newPage(); p.errors = []; p.on("pageerror", (e) => p.errors.push(e.message));
    await p.route("https://www.minisgallery.com/**", (r) => r.abort());
    return [ctx, p];
  };
  const [ctx, p] = await mk();
  await p.goto(U + "/#all"); await p.waitForFunction(() => window.__appReady);
  const overall = await p.locator("#overall").innerText();
  await tap(p, "#openSets"); // on a phone the set list is drawn when the drawer opens
  ok(/My minis/.test(await p.locator("#setList").innerText()), "sidebar offers My minis");
  await tap(p, "#closeSets");
  await tap(p, "#openMenu"); await tap(p, "#addMiniBtn");
  ok(await p.locator("#customForm").isVisible(), "Add a mini opens the form");
  await tap(p, "#cf_save");
  ok(/name/i.test(await p.locator("#cf_error").innerText()), "name is required");
  await p.setInputFiles("#photoPick", { name: "photo.png", mimeType: "image/png", buffer: Buffer.from(PNG, "base64") });
  await p.waitForSelector("#photoPreview img");
  ok(!(await p.locator("#photoRemove").isHidden()), "photo preview appears with a remove button");
  await p.fill("#cf_name", "Guest Turkey"); await p.fill("#cf_set", "WizKids promo");
  await p.selectOption("#cf_rarity", "Promo"); await p.selectOption("#cf_size", "Small"); await p.check("#cf_suggest");
  await tap(p, "#cf_save");
  await p.waitForSelector(".card .name:text('Guest Turkey')");
  ok(/My minis/.test(await p.locator("#setHeader h2").innerText()) && (await p.locator(".card").count()) === 1, "saved into My minis");
  ok((await p.locator("#overall").innerText()) === overall, "not counted in the top total");
  const stored = await p.evaluate(() => JSON.parse(localStorage.getItem("mini-tracker:custom")));
  ok(stored.length === 1 && stored[0].image.startsWith("data:image/jpeg") && stored[0].suggest && stored[0].owned === 1, "kept in this browser, photo shrunk to JPEG");
  await p.reload(); await p.waitForFunction(() => window.__appReady);
  ok((await p.locator(".card .name", { hasText: "Guest Turkey" }).count()) === 1 && (await p.locator(".card img").count()) === 1, "still there after a reload, with its photo");
  await tap(p, '.card [data-action="inc"]');
  ok((await p.locator(".card output").textContent()) === "2", "count goes up");
  // edit
  await tap(p, ".card .img"); ok(/Suggested for the catalog/.test(await p.locator("#detailBody").innerText()), "detail shows the mini");
  await tap(p, '[data-caction="edit"]');
  await p.fill("#cf_name", "Guest Turkey Zombie"); await tap(p, "#cf_save");
  await p.waitForSelector(".card .name:text('Guest Turkey Zombie')");
  ok(true, "edit saves");
  // export includes it
  await tap(p, "#openMenu");
  const [dl] = await Promise.all([p.waitForEvent("download"), tap(p, "#exportBtn")]);
  const exp = JSON.parse(require("fs").readFileSync(await dl.path(), "utf8"));
  ok(exp.custom.length === 1 && exp.custom[0].name === "Guest Turkey Zombie" && !("image" in exp.custom[0]), "export lists added minis (no photos)");
  // old export (no "custom") still imports; one with custom adds it once
  const importFile = (obj) => p.setInputFiles("#importFile", { name: "x.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(obj)) });
  await importFile({ owned: {}, wish: {} }); await p.waitForSelector("#toast:not([hidden])");
  ok(/Imported 0/.test(await p.locator("#toast").innerText()) && (await p.locator(".card").count()) === 1, "an old export still imports");
  await importFile({ owned: {}, wish: {}, custom: [exp.custom[0], { name: "From backup", owned: 2 }] }); await p.waitForTimeout(500);
  ok((await p.locator(".card").count()) === 2, "import adds missing minis and skips duplicates");
  // sign up: guest minis move to the account
  const email = `cm-ui-${stamp}@example.com`;
  await p.evaluate(async (email) => { await fetch("/api/signup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password: "correct horse battery" }) }); }, email);
  await p.reload(); await p.waitForFunction(() => window.__appReady); await p.waitForSelector("#openMenuUser:not([hidden])"); await p.waitForTimeout(1500);
  const list = await p.evaluate(() => fetch("/api/custom-minis").then((r) => r.json()));
  ok(list.minis.length === 2 && list.minis.some((m) => m.name === "Guest Turkey Zombie" && m.image && m.suggest), "guest minis moved into the account, photo included");
  ok((await p.evaluate(() => JSON.parse(localStorage.getItem("mini-tracker:custom") || "[]"))).length === 0, "and left this browser");
  ok((await p.evaluate(async () => { const m = (await (await fetch("/api/custom-minis")).json()).minis.find((x) => x.image); const im = new Image(); im.src = m.image; await im.decode(); return im.naturalWidth; })) > 0, "the account photo loads");
  // add while logged in, count change reaches the server
  await p.goto(U + "/#my-minis"); await p.waitForFunction(() => window.__appReady); await p.waitForSelector("#openMenuUser:not([hidden])");
  await tap(p, "[data-add-mini]");
  await p.fill("#cf_name", "Account mini"); await p.selectOption("#cf_status", "wish"); await tap(p, "#cf_save");
  await p.waitForSelector(".card .name:text('Account mini')");
  await p.locator(".card", { hasText: "Account mini" }).locator('[data-action="inc"]').click(); await p.waitForTimeout(1500);
  const after = (await p.evaluate(() => fetch("/api/custom-minis").then((r) => r.json()))).minis.find((m) => m.name === "Account mini");
  ok(after && after.owned === 1 && after.wish, "a count change is saved to the account");
  // a second device sees them
  const [ctx2, q] = await mk();
  await q.goto(U + "/login"); await q.fill("#authEmail", email); await q.fill("#authPassword", "correct horse battery"); await q.click("#authSubmit");
  await q.waitForURL(U + "/"); await q.goto(U + "/#my-minis"); await q.waitForFunction(() => window.__appReady); await q.waitForSelector("#openMenuUser:not([hidden])"); await q.waitForTimeout(800);
  ok((await q.locator(".card").count()) === 3, "another device sees all three");
  // delete takes two taps
  await tap(q, '.card:has-text("Account mini") .img'); await tap(q, '[data-caction="delete"]');
  ok(/Tap again/.test(await q.locator('[data-caction="delete"]').innerText()) && (await q.locator(".card").count()) === 3, "first tap only arms delete");
  await tap(q, '[data-caction="delete"]'); await q.waitForTimeout(800);
  ok((await q.locator(".card").count()) === 2 && (await q.evaluate(() => fetch("/api/custom-minis").then((r) => r.json()))).minis.length === 2, "second tap deletes it");
  // logging out hides account minis
  await tap(q, "#openMenuUser"); await tap(q, "#logoutBtn"); await q.waitForSelector("#loginBtn:not([hidden])");
  ok((await q.locator(".card").count()) === 0, "logged out: account minis are gone from view");
  ok(!p.errors.length && !q.errors.length, "no page errors " + [...p.errors, ...q.errors].join("; "));
  await ctx.close(); await ctx2.close();
}

(async () => {
  const b = await chromium.launch();
  try { await api(); await ui(b); } catch (e) { console.log("FAIL threw: " + e.stack); bad = 1; }
  await b.close(); process.exit(bad);
})();
