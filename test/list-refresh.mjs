import assert from "node:assert/strict";

export async function checkListRefresh(page) {
  const deal = { company: "Fresh", owner: "Sam", amount: 19, status: "Lead" };
  const url = "**/api/deals";
  let posts = 0, gets = 0;
  let held;
  await page.route(url, async (route) => {
    if (route.request().method() === "POST") {
      posts++;
      return route.fulfill({ status: 201, json: deal });
    }
    switch (++gets) {
      case 1:
      case 4:
        held = route;
        return;
      case 2:
        return route.fulfill({ status: 503, json: { message: "Offline" } });
      default:
        return route.fulfill({ json: [deal] });
    }
  });
  const release = async (response) => {
    const late = page.waitForResponse(url);
    await held.fulfill(response);
    await (await late).finished();
    await page.evaluate(() => new Promise((done) =>
      requestAnimationFrame(() => requestAnimationFrame(done))));
  };
  const alert = page.locator("main [role=alert]");
  const summary = page.locator(".heading p");
  const checkBoard = async () => {
    await page.getByRole("heading", { name: deal.company }).waitFor();
    assert.equal(await page.locator("#count").textContent(), "1 of 1 deals");
    assert.equal(await summary.textContent(), "1 deals  ·  $19 total value");
    assert.equal(await alert.textContent(), "");
    assert.equal(posts, 1);
  };

  const initial = page.waitForRequest(url);
  await page.reload();
  await initial;
  await page.locator("#add").click();
  await page.getByLabel("Company").fill(deal.company);
  await page.getByLabel("Owner").fill(deal.owner);
  await page.getByLabel("Amount").fill(String(deal.amount));
  await page.getByRole("button", { name: "Save" }).click();
  await alert.waitFor();
  assert.match(await alert.innerText(), /saved.*refresh/i);
  assert.ok(await page.locator("dialog").isHidden());
  await alert.getByRole("button", { name: "Retry" }).click();
  await checkBoard();
  await release({ json: [] });
  await checkBoard();

  const pending = page.waitForRequest(url);
  const switchTo = (name) => page.getByRole("button", { name, exact: true }).click();
  await switchTo("Deals");
  await pending;
  assert.equal(await summary.textContent(), "");
  await switchTo("Contacts");
  await page.locator("article").first().waitFor();
  await switchTo("Deals");
  await checkBoard();
  await release({ status: 503, json: { message: "Old failure" } });
  await checkBoard();
}
