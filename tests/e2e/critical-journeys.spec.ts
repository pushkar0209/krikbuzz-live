import { test, expect } from "@playwright/test";

const BASE_URL = process.env.E2E_BASE_URL || "http://localhost:3000";

test.describe("Krikbuzz Live E2E", () => {
  test("Homepage, Live Match Centre, Leaderboard, and AI Studio load cleanly", async ({ page }) => {
    await page.goto(BASE_URL);
    await expect(page).toHaveTitle(/Krikbuzz Live/i);

    await page.goto(`${BASE_URL}/matches/live`);
    await expect(page.getByText(/Ask the Match/i)).toBeVisible();

    await page.goto(`${BASE_URL}/leaderboard`);
    await expect(page.getByText(/Fan Leaderboard/i)).toBeVisible();

    await page.goto(`${BASE_URL}/ai`);
    await expect(page.getByText(/Krikbuzz AI Studio/i)).toBeVisible();
  });
});
