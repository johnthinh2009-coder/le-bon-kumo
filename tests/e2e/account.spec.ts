import { type Page, expect, test } from "@playwright/test";

const signUp = async (page: Page, name = "Rima Haddad", email = "rima@example.com") => {
  await page.goto("/signup/");
  await page.locator("[data-testid=signup-form][data-ready]").waitFor();
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("demo-pass-123");
  await page.getByTestId("signup-submit").click();
  await expect(page.getByTestId("signup-welcome")).toBeVisible({ timeout: 8000 });
  await page.getByTestId("signup-continue").click();
  await expect(page).toHaveURL(/\/passport\/?$/, { timeout: 8000 });
};

test.describe("header + account", () => {
  test("signed out: a Sign in pill next to the cart, no person icon in the nav pill", async ({ page }) => {
    await page.goto("/menu/");
    const signin = page.getByTestId("account-signin");
    await expect(signin).toHaveText("Sign in");
    await expect(signin).toHaveAttribute("href", /\/login\/?$/);
    await expect(page.locator(".nav-pill .nav-item")).toHaveCount(5);
    await expect(page.locator('.nav-pill a[href*="login"]')).toHaveCount(0);
    // the logo is about 1.5x on desktop and sits level with the pill and the cart
    const logo = (await page.locator(".site-logo").boundingBox())!;
    const pill = (await page.locator(".nav-pill").boundingBox())!;
    expect(logo.width).toBeGreaterThan(185);
    expect(logo.width).toBeLessThan(215);
    expect(Math.abs(logo.y + logo.height / 2 - (pill.y + pill.height / 2))).toBeLessThan(8);
  });

  test("the account dropdown: initials, first name, keyboard, outside click, Esc, sign out", async ({ page }) => {
    await signUp(page);
    const button = page.getByTestId("account-button");
    await expect(button).toContainText("RH");
    await expect(button).toContainText("Rima");
    await expect(page.getByTestId("account-signin")).toHaveCount(0);

    // open with the keyboard; arrows move through the items
    await button.focus();
    await page.keyboard.press("Enter");
    const menu = page.getByTestId("account-menu");
    await expect(menu).toBeVisible();
    await expect(menu.getByRole("menuitem")).toHaveText(["Profile", "My Passport", "My bookings", "Sign out"]);
    await expect(page.getByTestId("account-profile")).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(page.getByTestId("account-passport")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(button).toBeFocused();

    // a click outside closes it
    await button.click();
    await expect(menu).toBeVisible();
    await page.mouse.click(5, 400);
    await expect(menu).toBeHidden();

    // Profile goes to /account
    await button.click();
    await page.getByTestId("account-profile").click();
    await expect(page).toHaveURL(/\/account\/?$/);

    // sign out
    await page.getByTestId("account-button").click();
    await page.getByTestId("account-signout").click();
    await expect(page.getByTestId("account-signin")).toBeVisible();
    await expect(page.getByTestId("account-button")).toHaveCount(0);
  });

  test("/account edits the profile and keeps it", async ({ page }) => {
    await signUp(page, "Jomana Test", "jomana@example.com");
    await page.goto("/account/");
    const form = page.getByTestId("profile-form");
    await form.getByLabel("Name").fill("Jomana Haddad");
    await form.getByLabel("Phone").fill("0412 345 678");
    await form.getByLabel("Birthday").fill("1990-03-14");
    await page.getByTestId("profile-save").click();
    await expect(page.getByTestId("profile-saved")).toHaveText("Saved.");
    await expect(page.getByTestId("account-button")).toContainText("JH");
    await page.reload();
    await expect(form.getByLabel("Name")).toHaveValue("Jomana Haddad");
    await expect(form.getByLabel("Phone")).toHaveValue("0412 345 678");
    await expect(form.getByLabel("Birthday")).toHaveValue("1990-03-14");
  });

  test("phones: the Sign in pill is an icon, next to the cart and the menu", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/");
    const signin = page.getByTestId("account-signin");
    await expect(signin.locator(".account-signin-label")).toBeHidden();
    const box = (await signin.boundingBox())!;
    expect(Math.round(box.width)).toBe(44);
    expect(Math.round(box.height)).toBe(44);
  });
});

test.describe("/login: Le Bon Guest Book", () => {
  /** a demo account on this device, signed out again; then /login with the form ready */
  const account = async (page: Page, email: string, name = "Nadia Karam") => {
    await page.goto("/signup/");
    await page.locator("[data-testid=signup-form][data-ready]").waitFor();
    await page.getByLabel("Your name").fill(name);
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("demo-pass-123");
    await page.getByTestId("signup-submit").click();
    await expect(page.getByTestId("signup-welcome")).toBeVisible({ timeout: 8000 });
    await page.evaluate(() => localStorage.removeItem("lebon.session.v1"));
    await page.goto("/login/");
    await page.locator("[data-testid=login-form][data-ready]").waitFor();
  };
  const book = (page: Page) => page.getByTestId("guestbook");
  const line = (page: Page, key: string) => book(page).locator(`[data-line="${key}"] .gb-text`);
  /** the seal a name gives (its signature: rings-style-turn-monogram) */
  const sealOf = (page: Page) => page.getByTestId("gb-seal").locator(".seal").getAttribute("data-seal");

  test("on load: the open guest book (linen cover, band, ribbon, stitched spine, ruled cream pages), S1 at its right; no passport stage", async ({ page }) => {
    await page.goto("/login/");
    await page.locator("[data-testid=login-form][data-ready]").waitFor();
    for (const part of ["guestbook-cover", "guestbook-band", "guestbook-ribbon", "guestbook-spine", "guestbook-page", "gb-writer", "gb-pen"]) await expect(page.getByTestId(part)).toHaveCount(1);
    await expect(book(page).locator(".gb-head")).toHaveText("LE BON · GUEST BOOK");
    await expect(page.getByTestId("gb-writer")).toHaveAttribute("data-pose", "write");
    expect(await page.getByTestId("gb-writer").locator("use").getAttribute("href")).toMatch(/sprite\.svg#S1-write-stand$/);
    expect(await page.getByTestId("gb-pen").locator("use").getAttribute("href")).toMatch(/sprite\.svg#hand-pen$/);
    // the writer stands to the right of the book
    const [b, w] = await Promise.all([page.getByTestId("guestbook-page").boundingBox(), page.getByTestId("gb-writer").boundingBox()]);
    expect(w!.x + w!.width / 2).toBeGreaterThan(b!.x + b!.width);
    // nothing is written yet; the passport, the cover lift and the emboss are gone
    expect(((await book(page).locator(".gb-writing").textContent()) ?? "").trim()).toBe("");
    await expect(page.locator(".apass, .login-stage, .cseal, [data-testid=login-booklet]")).toHaveCount(0);
    expect(await page.locator("main").evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(169, 204, 227)");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Welcome back.");
  });

  test("typing: each character of the email is written on the right page and the pen follows; the password is never written, S1 pauses and doodles a padlock once", async ({ page }) => {
    await page.goto("/login/");
    await page.locator("[data-testid=login-form][data-ready]").waitFor();
    const nib = async () => {
      const pen = (await page.getByTestId("gb-pen").boundingBox())!;
      return { x: pen.x + (126 / 1024) * pen.width, y: pen.y + (956 / 1024) * pen.height };
    };
    await page.getByLabel("Email").pressSequentially("nadia");
    await expect(line(page, "email")).toHaveText("nadia");
    await expect(line(page, "email").locator(".gb-g")).toHaveCount(5);
    // each glyph reveals with a short stroke-like clip
    expect(await line(page, "email").locator(".gb-g").last().evaluate((el) => [getComputedStyle(el).animationName, getComputedStyle(el).animationDuration])).toEqual(["gb-ink", "0.09s"]);
    await page.waitForTimeout(200);
    const at5 = await nib();
    const last = (await line(page, "email").locator(".gb-g").last().boundingBox())!;
    expect(Math.abs(at5.x - (last.x + last.width))).toBeLessThan(4);
    await page.getByLabel("Email").pressSequentially("@example.com");
    await expect(line(page, "email")).toHaveText("nadia@example.com");
    await page.waitForTimeout(200);
    expect((await nib()).x).toBeGreaterThan(at5.x + 40);
    // the password: never written; S1 pauses; one padlock in the margin
    await page.getByLabel("Password").pressSequentially("secret-pass");
    await expect(page.getByTestId("gb-writer")).toHaveAttribute("data-pose", "pause");
    await expect(page.getByTestId("gb-padlock")).toHaveCount(1);
    await expect(page.getByTestId("gb-pen")).toHaveAttribute("data-at", "padlock");
    const html = await book(page).innerHTML();
    expect(html).not.toContain("secret");
    expect(html).not.toContain("•");
    await page.getByLabel("Password").pressSequentially("-more");
    await expect(page.getByTestId("gb-padlock")).toHaveCount(1);
    // back to the email: the pen goes back to its line
    await page.getByLabel("Email").focus();
    await expect(page.getByTestId("gb-writer")).toHaveAttribute("data-pose", "write");
    await expect(page.getByTestId("gb-pen")).toHaveAttribute("data-at", "line:email");
  });

  test("a wrong password: the line is scribbled out, 'try again' handwritten, the plain error; the fields keep their values", async ({ page }) => {
    await account(page, "wrong@example.com");
    await page.getByLabel("Email").fill("wrong@example.com");
    await page.getByLabel("Password").fill("not-the-password");
    await page.getByTestId("login-submit").click();
    const error = page.getByTestId("error-form");
    await expect(error).toContainText("don't match");
    await expect(page.getByTestId("gb-scribble")).toHaveCount(1);
    await expect(line(page, "again")).toHaveText("try again");
    await expect(page.getByLabel("Email")).toHaveValue("wrong@example.com");
    await expect(page.getByLabel("Password")).toHaveValue("not-the-password");
    const [r, , b] = (await error.evaluate((el) => getComputedStyle(el).color)).match(/\d+/g)!.map(Number);
    expect(b).toBeGreaterThan(r); // the navy text colour, not red
    await expect(page).toHaveURL(/\/login\/?$/);
    // typing again starts a clean line
    await page.getByLabel("Email").pressSequentially("x");
    await expect(page.getByTestId("gb-scribble")).toHaveCount(0);
    await expect(line(page, "again")).toHaveCount(0);
  });

  test("sign in: S1 underlines the email, writes 'Welcome back' and a tiny cup, turns the page, then /passport", async ({ page }) => {
    await account(page, "nadia@example.com");
    await page.getByLabel("Email").fill("nadia@example.com");
    await page.getByLabel("Password").fill("demo-pass-123");
    const started = Date.now();
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("gb-underline")).toHaveCount(1);
    await expect(line(page, "hello")).toHaveText("Welcome back", { timeout: 2000 });
    await expect(page.getByTestId("gb-cup")).toHaveCount(1);
    await expect(page.getByTestId("gb-writer")).toHaveAttribute("data-pose", "turn", { timeout: 2000 });
    await expect(page.getByTestId("gb-leaf")).toHaveCount(1);
    await expect(page.getByTestId("login-status")).toHaveText("Signed in. Welcome back, Nadia.");
    await expect(page).toHaveURL(/\/passport\/?$/, { timeout: 5000 });
    expect(Date.now() - started).toBeLessThan(3600); // 2.4s, plus the navigation
  });

  test("a tap anywhere skips to the redirect; a same-site ?next= is honoured", async ({ page }) => {
    await account(page, "skip@example.com");
    await page.goto("/login/?next=/account/");
    await page.locator("[data-testid=login-form][data-ready]").waitFor();
    await page.getByLabel("Email").fill("skip@example.com");
    await page.getByLabel("Password").fill("demo-pass-123");
    const started = Date.now();
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("gb-underline")).toHaveCount(1);
    await page.mouse.click(40, 500);
    await expect(page).toHaveURL(/\/account\/?$/, { timeout: 4000 });
    expect(Date.now() - started).toBeLessThan(1700);
  });

  test("create account: the name and email are written as typed; S1 turns to a fresh page, writes the name and 'Member since', a flourish and the seal in ink; /passport shows 1 of 8", async ({ page }) => {
    await page.goto("/login/");
    await page.locator("[data-testid=login-form][data-ready]").waitFor();
    await page.getByTestId("tab-signup").click();
    await expect(page).toHaveURL(/\/signup\/?$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Create your passport.");
    await page.getByLabel("Your name").pressSequentially("Rima Haddad");
    await expect(line(page, "name")).toHaveText("Rima Haddad");
    await page.getByLabel("Email").fill("rima.new@example.com");
    await expect(line(page, "email")).toHaveText("rima.new@example.com");
    await page.getByLabel("Password").fill("demo-pass-123");
    expect(await book(page).innerHTML()).not.toContain("demo-pass");
    const submit = page.getByTestId("signup-submit");
    await expect(submit).toHaveText("Create account");
    await submit.click();
    // a fresh page: the typed lines are gone, the leaf turns
    await expect(page.getByTestId("gb-writer")).toHaveAttribute("data-pose", "turn");
    await expect(page.getByTestId("gb-leaf")).toHaveCount(1);
    await expect(line(page, "member")).toHaveText("Rima Haddad", { timeout: 3000 });
    await expect(line(page, "since")).toHaveText(/^Member since \d{1,2} [A-Z][a-z]+ \d{4}$/, { timeout: 3000 });
    await expect(page.getByTestId("gb-flourish")).toHaveCount(1, { timeout: 3000 });
    // the member's seal (lib/seal.ts), stroke-drawn in ink
    await expect(page.getByTestId("gb-seal").locator(".seal")).toHaveAttribute("data-seal", /-RH$/, { timeout: 3000 });
    expect(await page.getByTestId("gb-seal").locator(".seal-line").first().evaluate((el) => [getComputedStyle(el).animationName, getComputedStyle(el).animationDuration])).toEqual(["seal-draw", "0.9s"]);
    const seal = await sealOf(page);
    await expect(page.getByTestId("signup-welcome")).toBeVisible({ timeout: 5000 });
    // the first stamp is in the store, so the passport agrees; the avatar is their seal
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem("lebon.passport.v1") ?? "{}").stamps)).toBe(1);
    await expect(page.getByTestId("account-button").locator(".seal")).toHaveAttribute("data-seal", seal!);
    await page.getByTestId("signup-continue").click();
    await expect(page).toHaveURL(/\/passport\/?$/);
    await expect(page.getByTestId("passport-status")).toHaveText("7 stamps to go.");
  });

  test("create account from the keyboard: Enter in a field", async ({ page }) => {
    await page.goto("/signup/");
    await page.locator("[data-testid=signup-form][data-ready]").waitFor();
    await page.getByLabel("Your name").fill("Key Tester");
    await page.getByLabel("Email").fill("key@example.com");
    await page.getByLabel("Password").fill("demo-pass-123");
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("signup-welcome")).toBeVisible({ timeout: 6000 });
  });

  test("the seal travels: the wallet pass preview shows it; signed in, the book shows their page", async ({ page }) => {
    await account(page, "wallet@example.com", "Rima Haddad");
    await page.getByLabel("Email").fill("wallet@example.com");
    await page.getByLabel("Password").fill("demo-pass-123");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/passport\/?$/, { timeout: 5000 });
    await page.goto("/login/");
    await page.locator("[data-testid=account-panel]").waitFor();
    await expect(line(page, "member")).toHaveText("Rima Haddad");
    expect(await sealOf(page)).toMatch(/-RH$/);
    await page.locator(".wallet-badge").first().click();
    await expect(page.getByTestId("wallet-pass").locator(".wpass-seal .seal")).toHaveAttribute("data-seal", /-RH$/);
  });

  test("reduced motion: the text appears at once, no pen travel, no page curl; then /passport", async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: "reduce" });
    const page = await context.newPage();
    await account(page, "calm@example.com");
    await expect(page.getByTestId("gb-pen")).toBeHidden();
    await page.getByLabel("Email").pressSequentially("calm@example.com");
    expect(await line(page, "email").locator(".gb-g").last().evaluate((el) => getComputedStyle(el).animationName)).toBe("none");
    await page.getByLabel("Password").fill("demo-pass-123");
    await page.keyboard.press("Enter");
    await expect(line(page, "hello")).toHaveText("Welcome back");
    await expect(page.getByTestId("gb-leaf")).toHaveCount(0);
    await expect(page).toHaveURL(/\/passport\/?$/, { timeout: 5000 });
    await context.close();
  });

  for (const [width, height] of [
    [1440, 900],
    [1366, 768],
  ]) {
    test(`${width}x${height}: the book centred, about 60% wide, clear of the nav; the heading, the tabs and the first field above the fold`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      for (const route of ["/login/", "/signup/"]) {
        await page.goto(route);
        await page.locator("form[data-ready]").waitFor();
        const pages = (await page.locator(".gb-pages").boundingBox())!;
        const cover = (await page.getByTestId("guestbook-cover").boundingBox())!;
        const form = (await page.locator(".login-form").boundingBox())!;
        const pill = (await page.locator(".nav-pill").boundingBox())!;
        expect(Math.abs(pages.x + pages.width / 2 - width / 2)).toBeLessThan(2);
        expect(Math.abs(form.x + form.width / 2 - width / 2)).toBeLessThan(2);
        expect(Math.round(form.width)).toBe(440);
        if (width === 1440) expect(pages.width / width).toBeGreaterThan(0.55);
        expect(pages.width / width).toBeLessThanOrEqual(0.61);
        // not under the nav, and the form below the book
        expect(cover.y).toBeGreaterThan(pill.y + pill.height + 8);
        expect(cover.y + cover.height).toBeLessThan(form.y);
        const heading = page.getByRole("heading", { level: 1 });
        expect(parseFloat(await heading.evaluate((el) => getComputedStyle(el).fontSize))).toBe(48);
        const first = page.locator(".login-fields input").first();
        for (const part of [heading, page.getByTestId("tab-signup"), first]) {
          const box = (await part.boundingBox())!;
          expect(box.y + box.height).toBeLessThanOrEqual(height);
        }
        // the writer stays on the screen
        const w = (await page.getByTestId("gb-writer").boundingBox())!;
        expect(w.x + w.width).toBeLessThanOrEqual(width);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      }
    });
  }

  test("390x844: the book about 92% wide, the heading, the tabs and the first field on the first screen, above the nav pill", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const route of ["/login/", "/signup/"]) {
      await page.goto(route);
      await page.locator("form[data-ready]").waitFor();
      const pill = (await page.locator(".nav-pill").boundingBox())!;
      const pages = (await page.locator(".gb-pages").boundingBox())!;
      expect(pages.width / 390).toBeGreaterThan(0.88);
      expect(pages.width / 390).toBeLessThan(0.95);
      expect(pages.y).toBeGreaterThan(60);
      const heading = page.getByRole("heading", { level: 1 });
      const w = (await page.getByTestId("gb-writer").boundingBox())!;
      expect((await heading.boundingBox())!.y).toBeGreaterThan(Math.max(pages.y + pages.height, w.y + w.height));
      for (const part of [heading, page.getByTestId("tab-signup"), page.locator(".login-fields input").first()]) {
        const box = (await part.boundingBox())!;
        expect(box.y + box.height).toBeLessThanOrEqual(pill.y);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    }
  });

  test("390x844: at the end of the page the nav pill covers nothing", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/login/");
    await page.locator("form[data-ready]").waitFor();
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.mouse.wheel(0, -40);
    await page.waitForTimeout(500);
    const covered = await page.evaluate(() => {
      const pill = document.querySelector(".nav-pill");
      if (!pill) return [];
      const p = pill.getBoundingClientRect();
      return [...document.querySelectorAll("form button, form p, form label, footer a, footer p")]
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.left < p.right && r.right > p.left && r.top < p.bottom && r.bottom > p.top;
        })
        .map((el) => el.textContent?.trim().slice(0, 30));
    });
    expect(covered).toEqual([]);
  });
});
