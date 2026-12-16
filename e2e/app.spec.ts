import { expect, test, type Page } from "@playwright/test";

const errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/#/list");
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await page.reload();
  await expect(page.getByRole("heading", { name: "All issues" })).toBeVisible();
});
test.afterEach(() => expect(errors, "console must stay clean").toEqual([]));

const row = (page: Page, title: string) => page.getByRole("option").filter({ hasText: title });

test("create an issue with the keyboard only, then it survives a reload", async ({ page }) => {
  await page.keyboard.press("c");
  await expect(page.getByRole("dialog", { name: "New issue" })).toBeVisible();
  await page.keyboard.type("Ship the clone-hackathon proof");
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(row(page, "Ship the clone-hackathon proof")).toBeVisible();
  await expect(page.getByText("Created CAD-14")).toBeVisible();
  await page.reload();
  await expect(row(page, "Ship the clone-hackathon proof")).toBeVisible();
});

test("empty title shows a validation error and keeps the dialog open", async ({ page }) => {
  await page.keyboard.press("c");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert").filter({ hasText: "Give the issue a title." })).toBeVisible();
  await expect(page.getByRole("dialog", { name: "New issue" })).toBeVisible();
});

test("draft survives closing the dialog", async ({ page }) => {
  await page.keyboard.press("c");
  await page.keyboard.type("Half-written idea");
  await page.keyboard.press("Escape");
  await page.keyboard.press("c");
  await expect(page.locator("#create-title")).toHaveValue("Half-written idea");
});

test("j/k focus, s sets status by number, undo restores it", async ({ page }) => {
  await page.keyboard.press("j");
  const focused = page.locator(".row.is-focused");
  await expect(focused).toHaveCount(1);
  const key = await focused.locator(".row-key").innerText();
  await page.keyboard.press("s");
  await expect(page.getByRole("dialog", { name: /Status/ })).toBeVisible();
  await page.keyboard.press("5"); // Done
  await expect(page.locator(".group").filter({ hasText: "Done" }).getByText(key, { exact: true })).toBeVisible();
  await page.keyboard.press("ControlOrMeta+z");
  await expect(page.locator(".group").filter({ hasText: "Done" }).getByText(key, { exact: true })).toHaveCount(0);
});

test("delete with Backspace and restore from the toast", async ({ page }) => {
  const title = "Command palette opens in under 50 ms";
  await row(page, title).hover();
  await page.keyboard.press("Backspace");
  await expect(row(page, title)).toHaveCount(0);
  await page.getByRole("button", { name: /^Undo/ }).last().click();
  await expect(row(page, title)).toBeVisible();
});

test("multi-select with x, bulk priority", async ({ page }) => {
  await page.keyboard.press("j");
  await page.keyboard.press("x");
  await page.keyboard.press("j");
  await page.keyboard.press("x");
  await expect(page.getByRole("toolbar", { name: "2 selected" })).toBeVisible();
  await page.keyboard.press("p");
  await expect(page.getByRole("dialog", { name: "Priority · 2 issues" })).toBeVisible();
  await page.keyboard.type("low");
  await page.keyboard.press("Enter");
  await expect(page.locator(".row.is-selected")).toHaveCount(2);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("toolbar")).toHaveCount(0);
});

test("instant search highlights, no-match shows an empty state, Esc clears", async ({ page }) => {
  await page.keyboard.press("/");
  await page.keyboard.type("palette");
  await expect(page.getByRole("listbox", { name: "Issues" }).getByRole("option")).toHaveCount(1);
  await expect(page.locator(".row-title mark")).toHaveText("palette");
  await page.keyboard.type(" zebra");
  await expect(page.getByRole("heading", { name: "No issues match" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#search")).toHaveValue("");
});

test("command palette navigates to the board; g l comes back", async ({ page }) => {
  await page.keyboard.press("ControlOrMeta+k");
  await page.keyboard.type("board");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#\/board$/);
  await expect(page.getByRole("heading", { name: "Board" })).toBeVisible();
  await page.keyboard.press("g");
  await page.keyboard.press("l");
  await expect(page).toHaveURL(/#\/list$/);
});

test("open detail, reject an empty title, Esc reverts, j steps to the next issue", async ({ page }) => {
  await page.keyboard.press("j");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#\/list\/CAD-\d+$/);
  const title = page.locator("#detail-title");
  const before = await title.inputValue();
  await title.fill("");
  await title.press("Tab");
  await expect(page.getByRole("alert").filter({ hasText: "Give the issue a title." })).toBeVisible();
  await title.focus();
  await title.press("Escape");
  await expect(title).toHaveValue(before);
  const url = page.url();
  await page.locator(".detail").focus();
  await page.keyboard.press("j");
  await expect(page).not.toHaveURL(url);
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/#\/list$/);
});

test("unknown issue URL shows a not-found panel", async ({ page }) => {
  await page.goto("/#/list/CAD-999");
  await expect(page.getByRole("heading", { name: "Issue not found" })).toBeVisible();
});

test("drag a card to another column on the board", async ({ page }) => {
  await page.goto("/#/board");
  const card = page.locator("[data-card]").filter({ hasText: "Sync edits across open tabs" });
  const target = page.locator(".col").filter({ has: page.getByText("In Review", { exact: true }) }).locator(".col-body");
  await card.dragTo(target, { targetPosition: { x: 40, y: 4 } });
  await expect(target.getByText("Sync edits across open tabs")).toBeVisible();
  await page.keyboard.press("ControlOrMeta+z");
  await expect(target.getByText("Sync edits across open tabs")).toHaveCount(0);
});

test("] and [ move the focused issue between statuses", async ({ page }) => {
  await page.goto("/#/board");
  await page.keyboard.press("j");
  const id = await page.locator(".card.is-focused").getAttribute("data-card");
  await page.keyboard.press("]");
  await expect(page.locator(".col").nth(1).locator(`[data-card="${id}"]`)).toBeVisible();
  await page.keyboard.press("[");
  await expect(page.locator(".col").nth(0).locator(`[data-card="${id}"]`)).toBeVisible();
});

test("corrupt saved data is backed up and the app still starts", async ({ page }) => {
  await page.evaluate(() => localStorage.setItem("cadence:workspace", "{broken"));
  await page.reload();
  await expect(page.getByText(/Saved data could not be read/)).toBeVisible();
  const backups = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.includes(":backup:")).length);
  expect(backups).toBe(1);
  errors.length = 0;
});

test("edits sync to a second tab", async ({ page, context }) => {
  const other = await context.newPage();
  await other.goto("/#/list");
  await page.keyboard.press("c");
  await page.keyboard.type("Seen in both tabs");
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(other.getByRole("option").filter({ hasText: "Seen in both tabs" })).toBeVisible();
  await expect(other.getByText("Updated from another tab.")).toBeVisible();
});

test("shortcuts help opens with ? @mobile", async ({ page }) => {
  await page.keyboard.press("?");
  await expect(page.getByRole("dialog", { name: "Keyboard shortcuts" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("mobile: tab bar replaces the sidebar, no sideways scroll @mobile", async ({ page, isMobile }) => {
  test.skip(!isMobile, "mobile only");
  await expect(page.locator(".side")).toBeHidden();
  await expect(page.getByRole("navigation", { name: "Views" })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await page.getByRole("link", { name: "Board" }).click();
  await expect(page).toHaveURL(/#\/board$/);
});
