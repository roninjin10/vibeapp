import assert from "node:assert/strict";

export async function checkBoardFocus(page) {
  const card = (hasText) => page.locator("article").filter({ hasText });
  const focused = (locator) => locator.evaluate((el) => el === document.activeElement);
  const edit = (row) => row.getByRole("button", { name: "Edit" });
  const search = page.getByRole("searchbox");

  await edit(card("Raycast")).press("Enter");
  await page.getByLabel("Company").fill("New Coast");
  await page.getByRole("button", { name: "Save" }).press("Enter");
  const updated = card("New Coast");
  await updated.waitFor();
  assert.ok(await focused(edit(updated)), "Save returns focus to the edited deal");

  await updated.getByRole("button", { name: /Qualified/ }).press("Enter");
  const win = updated.getByRole("button", { name: /Won/ });
  await win.waitFor();
  assert.ok(await focused(edit(updated)), "Focus follows a deal into its new lane");

  await page.getByLabel("Status").selectOption("Qualified");
  await win.press("Enter");
  await updated.waitFor({ state: "detached" });
  assert.ok(await focused(search), "Search gets focus when the filter hides the deal");
}
