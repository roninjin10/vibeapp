import { chromium } from "playwright";
import { start, config } from "../src/server.mjs";
import { existsSync, mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import assert from "node:assert/strict";
const exe = process.env.CHROMIUM_PATH ||
  "/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell";
const browser = await chromium.launch(
  existsSync(exe) ? { executablePath: exe } : {},
);
const dir = mkdtempSync(tmpdir() + "/vibeapp-");
mkdirSync("docs/evidence", { recursive: true });
try {
  for (const [name, input, updated] of [
    ["crm", ["Notion", "Sam Rivera", "34000"], "Notion Labs"],
    [
      "helpdesk",
      ["Webhook retries", "High", "Due"],
      "Webhook delivery delayed",
    ],
    ["booking", ["Cedar", "2027-02-10", "Morning"], "Birch"],
  ]) {
    const app = await import(resolve(".vibeapp", name, "human/out/app.js"));
    const { views, routes } = config(app),
      view = views[0],
      file = dir + "/" + name + ".sqlite";
    let server = await start(app, file);
    const page = await browser.newPage({
      viewport: { width: 1360, height: 1000 },
      deviceScaleFactor: 1.5,
    });
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    page.on("pageerror", (e) => errors.push(e.message));
    const click = (name) =>
      page.getByRole("button", { name, exact: true }).click();
    const token = server.url.split("#")[1];
    const api = (path, method = "GET", data, key = token) =>
      fetch(server.base + "/api" + path, {
        method,
        headers: { authorization: "Bearer " + key },
        body: JSON.stringify(data),
      });
    const path = routes.find(
      (r) => r.model === view.model && r.kind === "list",
    ).path;
    try {
      assert.equal((await api(path, "GET", undefined, "bad")).status, 401);
      assert.equal(
        (
          await api(
            path,
            "GET",
            undefined,
            server.issue({ tenant: "studio", role: "viewer" }),
          )
        ).status,
        403,
      );
      const other = server.issue({ ...app.identity, tenant: "another" });
      assert.deepEqual(
        await (await api(path, "GET", undefined, other)).json(),
        [],
      );
      assert.equal(
        (await api(path + "/seed-1", "DELETE", undefined, other)).status,
        404,
      );
      assert.equal((await api(path, "POST", { id: "fake" })).status, 400);
      assert.equal(
        (
          await api(
            routes
              .find((r) => r.to === view.badges[2])
              .path.replace(":id", "seed-1"),
            "PATCH",
          )
        ).status,
        409,
      );
      await page.goto(server.url);
      await page.locator("article").first().waitFor();
      await page.locator("#add").click();
      for (const [i, k] of view.fields.entries()) {
        const f = page.locator('[name="' + k + '"]');
        if ((await f.evaluate((e) => e.tagName)) === "SELECT")
          await f.selectOption(input[i]);
        else await f.fill(input[i]);
      }
      await click("Save");
      const card = (text) =>
        page
          .locator("article")
          .filter({ hasText: text })
          .filter({ hasText: name === "booking" ? input[1] : text });
      await card(input[0]).getByText("Edit").click();
      const firstField = page.locator('[name="' + view.fields[0] + '"]');
      if (name === "booking") await firstField.selectOption(updated);
      else await firstField.fill(updated);
      await click("Save");
      await card(updated)
        .getByText(view.badges[1] + " →")
        .click();
      const moved = card(updated);
      await page
        .locator("section")
        .nth(1)
        .locator("article")
        .filter({ hasText: name === "booking" ? input[1] : updated })
        .waitFor();
      await page.reload();
      await page
        .locator("section")
        .nth(1)
        .locator("article")
        .filter({ hasText: name === "booking" ? input[1] : updated })
        .waitFor();
      await page
        .locator("#search")
        .fill(name === "booking" ? input[1] : updated);
      assert.equal(await page.locator("article").count(), 1);
      await page.locator("#search").fill("");
      const laneTone = () =>
        moved.evaluate((el) => getComputedStyle(el.closest("section")).getPropertyValue("--tone"));
      const tone = await laneTone();
      await page.selectOption("#filter", view.badges[1]);
      await moved.waitFor();
      assert.equal(await laneTone(), tone);
      await page.selectOption("#filter", "");
      await page.screenshot({
        path: "docs/evidence/" + name + ".png",
        fullPage: true,
      });
      await page.setViewportSize({ width: 320, height: 800 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await click(views[1].name);
      assert.equal(await page.locator("nav [aria-pressed=true]").innerText(), views[1].name);
      await page.locator("article").first().waitFor();
      await click(view.name);
      await moved.waitFor();
      const duplicate = { room: updated, date: input[1], time: input[2] };
      if (name === "booking") {
        assert.equal((await api(path, "POST", duplicate)).status, 409);
        assert.equal(
          (await api(path, "POST", { ...duplicate, room: "Imaginary" })).status,
          400,
        );
      }
      await card(updated)
        .getByText(view.badges[2] + " →")
        .click();
      await page
        .locator("section")
        .nth(2)
        .getByText(updated, { exact: true })
        .waitFor();
      if (name === "booking")
        assert.equal((await api(path, "POST", duplicate)).status, 201);
      page.on("dialog", (d) => d.accept());
      await page
        .locator("section")
        .nth(2)
        .locator("article")
        .filter({ hasText: updated })
        .getByText("Delete")
        .click();
      await page
        .locator("section")
        .nth(2)
        .getByText(updated, { exact: true })
        .waitFor({ state: "detached" });
      await server.close();
      server = await start(app, file);
      const rows = await (
        await api(path, "GET", undefined, server.url.split("#")[1])
      ).json();
      assert.equal(
        rows.filter(
          (x) =>
            x[view.fields[0]] === updated &&
            (name !== "booking" || x.date === input[1]),
        ).length,
        name === "booking" ? 1 : 0,
      );
      assert.deepEqual(errors, []);
      console.log(
        name,
        "CRUD, transitions, reload, restart, isolation, zero browser errors",
      );
    } catch (e) {
      console.log(errors, await page.locator("body").innerText());
      throw e;
    } finally {
      await page.close();
      await server.close();
    }
  }
} finally {
  await browser.close();
}
