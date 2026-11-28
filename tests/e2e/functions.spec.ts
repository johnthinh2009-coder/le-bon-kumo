import { type Page, expect, test } from "@playwright/test";

const THURSDAY_1015 = new Date(2026, 10, 26, 10, 15);
const ready = (page: Page, kind: string) => page.locator(`[data-testid=${kind}-form][data-ready]`).waitFor();

test.describe("/book: Table · Function · Catering", () => {
  test("three tabs, deep-linkable with ?type=", async ({ page }) => {
    await page.goto("/book/");
    const tabs = page.getByTestId("book-tabs");
    await expect(tabs.getByRole("tab")).toHaveText(["Table", "Function", "Catering"]);
    // grouped: At Le Bon (Table · Function) and At your place (Catering)
    await expect(page.getByTestId("book-tabgroup")).toHaveCount(2);
    await expect(page.getByTestId("book-tabgroup").first()).toContainText("At Le Bon");
    await expect(page.getByTestId("book-tabgroup").first().getByRole("tab")).toHaveText(["Table", "Function"]);
    await expect(page.getByTestId("book-tabgroup").last()).toContainText("At your place");
    await expect(page.getByTestId("book-tabgroup").last().getByRole("tab")).toHaveText(["Catering"]);
    await expect(page.getByTestId("book-tab-table")).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("h1")).toHaveText("Set your table.");

    await page.getByTestId("book-tab-function").click();
    await expect(page).toHaveURL(/\?type=function$/);
    await expect(page.locator("h1")).toHaveText("Host it at Le Bon.");
    await page.getByTestId("book-tab-catering").click();
    await expect(page).toHaveURL(/\?type=catering$/);
    await expect(page.locator("h1")).toHaveText("Platters, sorted.");
    await page.getByTestId("book-tab-table").click();
    await expect(page).toHaveURL(/\/book\/$/);

    for (const [type, title] of [
      ["function", "Host it at Le Bon."],
      ["catering", "Platters, sorted."],
      ["table", "Set your table."],
    ] as const) {
      await page.goto(`/book/?type=${type}`);
      await expect(page.getByTestId(`book-tab-${type}`)).toHaveAttribute("aria-selected", "true");
      await expect(page.locator("h1")).toHaveText(title);
    }
    // the menu links here
    await page.goto("/menu/");
    await expect(page.getByTestId("menu-functions")).toHaveAttribute("href", "/book/?type=function");
  });

  test("function: 9-40 guests; the guests arrive in small groups as the count grows (never more than ten moving); under 9 a table, over 40 a call; packages are priced from the menu", async ({ page }) => {
    await page.goto("/book/?type=function");
    await ready(page, "function");
    const scene = page.getByTestId("function-scene");
    // the figures for 2-6 groups: 4, 6, 7, 8, 10
    const FIGURES: Record<number, number> = { 2: 4, 3: 6, 4: 7, 5: 8, 6: 10 };
    const present = () => scene.locator('.cast-actor[data-slot]:not([data-state="gone"])').count();
    const groups = present;
    const figures = (g: number) => FIGURES[g];
    await expect(scene.locator('[data-layer="base"] img')).toHaveCount(1);
    await expect(page.getByTestId("people-value")).toHaveText("20 guests");
    await expect(page.getByTestId("scene-caption")).toHaveText("20 guests");
    // 9-12: 2 groups, 13-20: 3, 21-28: 4, 29-34: 5, 35-40: 6
    await expect.poll(groups).toBe(figures(3));
    for (let i = 0; i < 11; i++) await page.getByTestId("people-minus").click();
    await expect(page.getByTestId("people-value")).toHaveText("9 guests");
    await expect(page.getByTestId("scene-caption")).toHaveText("9 guests");
    await expect.poll(groups).toBe(figures(2));
    // newcomers come in through the doors on the left
    await page.getByTestId("people-plus").click();
    await page.getByTestId("people-plus").click();
    await page.getByTestId("people-plus").click();
    await page.getByTestId("people-plus").click();
    await expect.poll(() => scene.locator('.cast-actor[data-slot][data-state="arriving"]').count()).toBeGreaterThan(0);
    for (let i = 0; i < 4; i++) await page.getByTestId("people-minus").click();
    // below 9: the stepper stops and suggests a table
    await page.getByTestId("people-minus").click();
    await expect(page.getByTestId("people-value")).toHaveText("9 guests");
    await expect(page.getByTestId("suggest-table")).toContainText("Fewer than 9? Book a table");
    for (const [steps, n] of [[12, 4], [8, 5], [6, 6]] as const) {
      for (let i = 0; i < steps; i++) await page.getByTestId("people-plus").click();
      await expect.poll(groups).toBe(figures(n));
    }
    // above 40: the stepper stops; talk to us (the venue's phone from business.json)
    for (let i = 0; i < 8; i++) await page.getByTestId("people-plus").click();
    await expect(page.getByTestId("people-value")).toHaveText("40 guests");
    await expect(page.getByTestId("suggest-call")).toContainText("Over 40? Talk to us");
    await expect(page.getByTestId("suggest-call-link")).toHaveAttribute("href", /^tel:\+61451111440$/);
    await expect.poll(groups).toBe(figures(6));
    // hosting at home instead
    await expect(page.getByTestId("suggest-catering")).toContainText("Hosting at home instead? Let us cater it");
    await expect(page.getByTestId("token-occasion").locator("option")).toHaveText(["birthday", "baby shower", "work event", "catch-up", "other"]);
    await page.getByTestId("token-package").selectOption("long-lunch");
    await expect(page.getByTestId("package-detail")).toContainText("Long Lunch");
    await expect(page.getByTestId("package-detail")).toContainText("from $41 pp");
    await expect(page.getByTestId("function-form")).toContainText("Demo pricing");
  });

  test("function: a pair dances; a birthday brings the cake (carried in, candles flickering) and the clapping; any other occasion a toast the room follows", async ({ page }) => {
    await page.goto("/book/?type=function");
    await ready(page, "function");
    const scene = page.getByTestId("function-scene");
    await expect(scene.locator('.cast-actor[data-role="dance"]')).toHaveCount(2);
    // a birthday (the default): the barista carries the cake in, it lands on the table, its candles flicker
    await expect.poll(() => scene.locator('[data-actor="cake-carrier"]').getAttribute("data-state"), { timeout: 8000 }).toBe("carrying");
    await expect(page.getByTestId("function-cake")).toHaveAttribute("data-on", "true", { timeout: 8000 });
    expect(await page.getByTestId("function-cake").locator(".cast-flames span").first().evaluate((el) => getComputedStyle(el).animationName)).toBe("cast-flicker");
    // any other occasion: no cake; the toaster raises a glass high (the upper arm swings up past the head)
    await page.getByTestId("token-occasion").selectOption("work event");
    await expect(page.getByTestId("function-cake")).toHaveAttribute("data-on", "false");
    const arm = scene.locator('[data-role="toaster"] [data-part="upper-arm-front"]').first();
    await expect.poll(async () => Number(((await arm.evaluate((el) => (el as HTMLElement).style.transform)).match(/-?[\d.]+/) ?? ["0"])[0]), { timeout: 8000 }).toBeLessThan(-100);
  });

  test("a function quote request is stored and shows in My bookings", async ({ page }) => {
    await page.clock.setFixedTime(THURSDAY_1015);
    await page.goto("/book/?type=function");
    await ready(page, "function");
    // empty submit: the first missing token takes the focus
    await page.getByTestId("enquiry-submit").click();
    await expect(page.getByTestId("token-date")).toBeFocused();
    await expect(page.getByTestId("error-date")).toBeVisible();

    await page.getByTestId("token-occasion").selectOption("baby shower");
    await page.getByTestId("token-date").click();
    await page.locator('[data-day="2026-11-29"]').click();
    await page.locator('[data-slot="11:00"]').click();
    await page.getByLabel("Phone").fill("0412 345 678");
    await page.getByLabel(/Notes/).fill("Two vegetarian, budget around $600");
    await page.getByTestId("enquiry-submit").click();

    const sent = page.getByTestId("enquiry-sent");
    await expect(sent).toContainText("Thanks — we’ll call you within 24 hours with a quote.");
    await expect(sent).toContainText("Baby shower for 20 guests, Brunch Table package");
    await expect(sent).not.toContainText(/confirmed/i);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("lebon.enquiries.v1") ?? "[]"));
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ kind: "function", people: 20, date: "2026-11-29", time: "11:00", phone: "0412 345 678", details: { occasion: "baby shower", package: "Brunch Table" } });

    // signed in, it is listed under My bookings
    await page.goto("/signup/");
    await page.locator("[data-testid=signup-form][data-ready]").waitFor();
    await page.getByLabel("Your name").fill("Rima Haddad");
    await page.getByLabel("Email").fill("rima@example.com");
    await page.getByLabel("Password").fill("demo-pass-123");
    await page.getByTestId("signup-submit").click();
    await expect(page.getByTestId("signup-welcome")).toBeVisible({ timeout: 8000 });
    await page.getByTestId("signup-continue").click();
    await expect(page).toHaveURL(/\/passport\/?$/, { timeout: 8000 });
    await page.goto("/account/#bookings");
    await expect(page.getByTestId("my-booking")).toHaveCount(1);
    await expect(page.getByTestId("my-booking")).toContainText("Function quote");
    await expect(page.getByTestId("my-booking")).toContainText("Baby shower for 20 guests");
  });

  test("catering: the chef assembles platters non-stop; boards follow the platters (1-4), box stacks the people; pick-up: a guest collects the boxes from the barista; delivery: the van comes, the driver loads it", async ({ page }) => {
    await page.clock.setFixedTime(THURSDAY_1015);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/book/?type=catering");
    await ready(page, "catering");
    const scene = page.getByTestId("platter-scene");
    const on = (prefix: string) => scene.locator(`[data-layer^="${prefix}"][data-on]`).count();
    await expect(scene.locator('[data-layer="base"] img')).toHaveCount(1);
    await expect(scene.locator('[data-actor="chef"]')).toHaveAttribute("data-state", "working");
    // the chef's hands keep moving
    const hand = scene.locator('[data-actor="chef"] [data-part="forearm-hand-front"]');
    const before = await hand.evaluate((el) => (el as HTMLElement).style.transform);
    await expect.poll(() => hand.evaluate((el) => (el as HTMLElement).style.transform)).not.toBe(before);
    await expect.poll(() => on("board-")).toBe(2);
    await page.getByTestId("platter-plus-sweets").click();
    await page.getByTestId("platter-plus-sweets").click();
    await expect(page.getByTestId("platter-note")).toContainText("4 platters chosen");
    await expect.poll(() => on("board-")).toBe(4);
    await page.getByTestId("platter-plus-sweets").click();
    await expect.poll(() => on("board-")).toBe(4); // never more than four
    for (let i = 0; i < 3; i++) await page.getByTestId("platter-minus-sweets").click();
    await expect.poll(() => on("board-")).toBe(2);
    await expect.poll(() => on("boxes-")).toBe(1);
    for (let i = 0; i < 10; i++) await page.getByTestId("people-plus").click();
    await expect(page.getByTestId("people-value")).toHaveText("30 people");
    await expect.poll(() => on("boxes-")).toBe(2);
    for (let i = 0; i < 20; i++) await page.getByTestId("people-minus").click();
    await expect(page.getByTestId("people-value")).toHaveText("10 people");
    await expect(page.getByTestId("people-minus")).toBeDisabled(); // minimum 10
    await page.getByTestId("platter-plus-croissant").click();
    await expect(page.getByTestId("platter-qty-croissant")).toHaveText("1");
    await expect(page.getByTestId("platter-list")).toContainText("Sandwich & Bagel");
    await expect(page.getByTestId("platter-list")).toContainText("from $12.50 pp");
    // pick-up (the default): a guest walks up, the boxes are handed over, they leave with them
    const customer = scene.locator('[data-role="customer"][data-state="handed"]');
    await expect.poll(() => customer.count(), { timeout: 14_000 }).toBe(1);
    await expect.poll(() => customer.locator('[data-part="box-stack"]').first().evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
    await expect(page.getByTestId("van-parked")).toHaveAttribute("data-on", "false");
    // delivery: the van drives in and parks, the driver loads it (outside, through the window)
    await page.getByTestId("token-method").selectOption("delivery");
    await expect(page.getByTestId("van-parked")).toHaveAttribute("data-on", "true", { timeout: 6000 });
    await expect(page.getByTestId("van-logo")).toHaveCount(1);
    await expect(scene.locator('[data-actor="driver"]')).toHaveAttribute("data-state", "loading", { timeout: 6000 });
    await expect(scene.locator('[data-role="customer"]:not([data-state="away"])')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1440);
    await page.getByTestId("token-date").click();
    await page.locator('[data-day="2026-11-30"]').click();
    await page.locator('[data-slot="12:00"]').click();
    await page.getByLabel("Phone").fill("0412345678");
    await page.getByTestId("enquiry-submit").click();
    await expect(page.getByTestId("enquiry-sent")).toContainText("Platters for 10 people, delivery");
  });

});

test.describe("/book: limits, suggestions and carry-over", () => {
  test("6-8 at a table: a function is suggested once a visit (dismissible); Make it a function switches tab", async ({ page }) => {
    await page.goto("/book/");
    await ready(page, "booking");
    for (let i = 0; i < 3; i++) await page.getByTestId("guests-plus").click();
    await expect(page.getByTestId("guests-value")).toHaveText("5 guests");
    await expect(page.getByTestId("suggest-function")).toHaveCount(0);
    await page.getByTestId("guests-plus").click();
    await expect(page.getByTestId("suggest-function")).toContainText("Bigger group or a celebration? A function gets you the long table and a set menu.");
    await expect(page.getByTestId("suggest-switch")).toContainText("Make it a function");
    await page.getByTestId("suggest-close").click();
    await expect(page.getByTestId("suggest-function")).toHaveCount(0);
    await page.getByTestId("guests-plus").click();
    await expect(page.getByTestId("suggest-function")).toHaveCount(0);
    // still dismissed after a reload in the same visit
    await page.reload();
    await ready(page, "booking");
    for (let i = 0; i < 5; i++) await page.getByTestId("guests-plus").click();
    await expect(page.getByTestId("guests-value")).toHaveText("7 guests");
    await expect(page.getByTestId("suggest-function")).toHaveCount(0);
  });

  test("the 9th guest: Switch to Function carries the party (clamped to 9), the day, the time, the phone and the email; and back again", async ({ page }) => {
    await page.clock.setFixedTime(THURSDAY_1015);
    await page.goto("/book/");
    await ready(page, "booking");
    await page.getByTestId("token-date").click();
    await page.locator('[data-day="2026-11-28"]').click();
    await page.locator('[data-slot="11:00"]').click();
    await page.getByTestId("token-name").fill("Rima Haddad");
    await page.getByLabel("Phone").fill("0412 345 678");
    await page.getByLabel(/Email/).fill("rima@example.com");
    for (let i = 0; i < 7; i++) await page.getByTestId("guests-plus").click();
    await expect(page.getByTestId("guests-value")).toHaveText("8 guests");
    await page.getByTestId("suggest-switch").click();
    await expect(page).toHaveURL(/\?type=function$/);
    await ready(page, "function");
    await expect(page.getByTestId("people-value")).toHaveText("9 guests");
    await expect(page.getByTestId("token-date")).toHaveText("Sat 28 Nov");
    await expect(page.getByTestId("token-time")).toHaveText("11:00am");
    await expect(page.getByLabel("Phone")).toHaveValue("0412 345 678");
    await expect(page.getByLabel(/Email/)).toHaveValue("rima@example.com");
    // back to a table: 9 clamps to 8, the name is still there
    await page.getByTestId("book-tab-table").click();
    await ready(page, "booking");
    await expect(page.getByTestId("guests-value")).toHaveText("8 guests");
    await expect(page.getByTestId("token-name")).toHaveValue("Rima Haddad");
    await expect(page.getByTestId("token-time")).toHaveText("11:00am");
    // and on to catering: at least 10
    await page.getByTestId("book-tab-catering").click();
    await ready(page, "catering");
    await expect(page.getByTestId("people-value")).toHaveText("10 people");
    await expect(page.getByLabel("Phone")).toHaveValue("0412 345 678");
  });

  test("the scenes: aligned layers on one aspect-locked stage, the room gently alive, and a cut-out cast moved by one frame loop that pauses off-screen", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/book/");
    await ready(page, "booking");
    const scene = page.getByTestId("table-scene");
    const frame = (await scene.boundingBox())!;
    expect(frame.width / frame.height).toBeCloseTo(2048 / 1365, 1);
    await expect(scene.locator('[data-layer="base"] source[type="image/avif"]')).toHaveCount(1);
    const inside = await scene.locator(".pscene-layer").evaluateAll((els) =>
      els.every((el) => {
        const s = (el as HTMLElement).style;
        return parseFloat(s.left) >= 0 && parseFloat(s.top) >= 0 && parseFloat(s.left) + parseFloat(s.width) <= 100.01 && parseFloat(s.top) + parseFloat(s.height) <= 100.01;
      }),
    );
    expect(inside).toBe(true);
    // the room: the pendants sway, the steam drifts, the light breathes, the stage drifts
    const anim = (sel: string) => scene.locator(sel).first().evaluate((el) => [getComputedStyle(el).animationName, getComputedStyle(el).animationIterationCount]);
    expect(await anim('[data-layer="pendant-1"] img')).toEqual(["ps-sway", "infinite"]);
    expect(await anim('[data-layer="steam"] img')).toEqual(["ps-steam", "infinite"]);
    expect(await anim(".pscene-light")).toEqual(["ps-light", "infinite"]);
    expect(await anim(".pscene-stage")).toEqual(["ps-drift", "infinite"]);
    // the cast: painted parts on a rig (a part per joint, each pivoting), transforms only
    const cast = page.getByTestId("table-cast");
    await expect(cast).toHaveAttribute("data-loop", "on");
    const guest = cast.locator('[data-seat="1"]');
    await expect(guest).toHaveAttribute("data-state", "seated");
    expect(await guest.locator('[data-set="seat"] .cast-part').count()).toBeGreaterThanOrEqual(10);
    expect(await guest.locator('[data-part="forearm-hand-front"]').first().evaluate((el) => getComputedStyle(el).transformOrigin)).not.toBe("50% 50%");
    // a seated idle loops (seat 2 chats: the head turns to a neighbour and back)
    const hand = cast.locator('[data-seat="2"] [data-set="seat"] [data-part="head"]');
    const angles = new Set<string>();
    for (let i = 0; i < 6; i++) {
      angles.add(await hand.evaluate((el) => (el as HTMLElement).style.transform));
      await page.waitForTimeout(250);
    }
    expect(angles.size).toBeGreaterThan(3);
    // the barista walks past with a tray every 10s
    await expect.poll(() => cast.locator('[data-actor="tray"]').getAttribute("data-state"), { timeout: 12_000 }).toBe("walking");
    // never more than ten figures on show
    const shown = await cast.locator(".cast-actor").evaluateAll((els) => els.filter((el) => Number(getComputedStyle(el).opacity) > 0).length);
    expect(shown).toBeLessThanOrEqual(10);
    // off-screen, the loop pauses
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect(cast).toHaveAttribute("data-loop", "paused");
    // only the active tab's scene is on the page
    await expect(page.locator('[data-kind="function"], [data-kind="catering"]')).toHaveCount(0);
  });

  test("reduced motion: every scene is still; phones: the same scene about 260px tall", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 390, height: 844 });
    for (const [url, kind, id] of [["/book/", "booking", "table-scene"], ["/book/?type=function", "function", "function-scene"], ["/book/?type=catering", "catering", "platter-scene"]] as const) {
      await page.goto(url);
      await ready(page, kind);
      const scene = page.getByTestId(id);
      const names = await scene.locator(".pscene-stage, .pscene-layer img, .pscene-light, .cast-flames span").evaluateAll((els) => [...new Set(els.map((el) => getComputedStyle(el).animationName))]);
      expect(names).toEqual(["none"]);
      await expect(scene.locator(".cast-layer")).toHaveAttribute("data-loop", "still");
      const box = (await scene.boundingBox())!;
      expect(Math.round(box.height)).toBe(260);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(390);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    }
  });

});
