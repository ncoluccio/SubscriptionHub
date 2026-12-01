import { expect, test } from "@playwright/test";

test.describe("Página inicial", () => {
  test("muestra SubscriptionHub en español", async ({ page }) => {
    await page.goto("/");

    await expect(page).toHaveTitle("SubscriptionHub");
    await expect(page.locator("html")).toHaveAttribute("lang", "es");
    await expect(page.getByRole("heading", { level: 1, name: "SubscriptionHub" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Funcionalidades previstas" })).toBeVisible();
  });

  test("se adapta a un viewport móvil sin desbordamiento horizontal", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/");

    await expect(page.getByRole("heading", { level: 1, name: "SubscriptionHub" })).toBeVisible();
    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(hasHorizontalOverflow).toBe(false);
  });
});
