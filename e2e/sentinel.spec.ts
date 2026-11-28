import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  // Skip the first-load boot screen.
  await page.addInitScript(() => sessionStorage.setItem("sentinel.booted", "1"));
});

test("Ask Sentinel filters the jobs table", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: /ask sentinel/i }).fill("failed backups in Mumbai last 7 days");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/jobs\?status=FAILED&region=MUMBAI&since=7/);
  await expect(page.getByRole("button", { name: "Remove Region filter" }).first()).toBeVisible();
  const statuses = page.getByTestId("jobs-table").locator('[role="row"][data-status]');
  await expect(statuses.first()).toHaveAttribute("data-status", "FAILED");
});

test("filters sync to the URL and survive reload", async ({ page }) => {
  await page.goto("/jobs");
  await page.getByRole("button", { name: /^status/i }).first().click();
  await page.getByRole("checkbox", { name: /running/i }).click();
  await expect(page).toHaveURL(/status=RUNNING/);
  await page.reload();
  await expect(page.getByRole("button", { name: "Remove Status filter" })).toBeVisible();
});

test("opens a workload and runs a backup", async ({ page }) => {
  await page.goto("/jobs?status=SUCCEEDED&tier=BRONZE");
  await page.getByTestId("jobs-table").locator('[role="row"][data-status] button').first().click();
  await expect(page).toHaveURL(/workload=wl-/);
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("tab", { name: "Snapshots" })).toBeVisible();
  await dialog.getByTestId("run-backup").click();
  await expect(page.getByText(/Backup started for|Backup not started/)).toBeVisible();
});

test("switches theme", async ({ page }) => {
  await page.goto("/settings");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByRole("radio", { name: "Light" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});
