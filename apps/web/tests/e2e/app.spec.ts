import { expect, test } from "@playwright/test";

test.describe("GramOSS web end-to-end flows", () => {
  test("signup, 24h note persistence on profile & direct inbox, and settings muted tab", async ({
    page,
  }) => {
    const suffix = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    const username = `e2e_${suffix}`.toLowerCase();

    // 1. Public login & explore render cleanly
    await page.goto("/accounts/login");
    await expect(page.getByText("GramOSS").first()).toBeVisible();

    // 2. Sign up a new user via UI
    await page.goto("/accounts/emailsignup");
    await page.getByPlaceholder("Email address").fill(`${username}@example.com`);
    await page.getByPlaceholder("Full Name").fill("E2E Tester");
    await page.getByPlaceholder("Username").fill(username);
    await page.getByPlaceholder("Password (8+ chars, upper, lower, digit)").fill("Password123!");
    await page.getByRole("button", { name: "Sign up" }).click();

    await page.waitForURL("**/");

    // 3. Visit own profile and save a 24h note
    await page.goto(`/${username}`);
    await expect(page.getByRole("heading", { name: username })).toBeVisible();

    await page.getByRole("button", { name: "Note..." }).click();
    await page.getByPlaceholder("Share a thought...").fill("Playwright 24h note");
    await page.getByRole("button", { name: "Share", exact: true }).click();
    await expect(page.getByRole("button", { name: "Playwright 24h note" })).toBeVisible();

    // Reload to verify PostgreSQL persistence
    await page.reload();
    await expect(page.getByRole("button", { name: "Playwright 24h note" })).toBeVisible();

    // 4. Verify note appears in Direct Inbox tray
    await page.goto("/direct/inbox");
    await expect(page.getByText("Playwright 24h note")).toBeVisible();

    // 5. Verify Muted & Close Friends tabs in Settings
    await page.goto("/accounts/edit?tab=muted");
    await expect(page.getByRole("heading", { name: "Muted accounts" })).toBeVisible();

    await page.goto("/accounts/edit?tab=close-friends");
    await expect(page.getByRole("heading", { name: "Close friends" })).toBeVisible();

    // 6. Verify /p/[id] permalink route loads seeded/existing post cleanly
    await page.goto("/explore");
    const firstPostLink = page.locator('a[href^="/p/"]').first();
    if ((await firstPostLink.count()) > 0) {
      await firstPostLink.click();
      await expect(page).toHaveURL(/\/p\/.+/);
    } else {
      await page.goto("/p/nonexistent-post-check");
      await expect(page.getByText("Sorry, this post isn't available.")).toBeVisible();
    }
  });

  test("explore and reels pages render without console/page errors", async ({ page }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.goto("/explore");
    await expect(page.locator("body")).toBeVisible();

    await page.goto("/reels");
    await expect(page.locator("body")).toBeVisible();

    expect(pageErrors).toEqual([]);
  });
});
