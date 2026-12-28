import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { lower } from "../src/lower.mjs";

test("the documented .app examples lower to VibeLang without diagnostics", () => {
  const examples = readdirSync("examples").filter(name => name.endsWith(".app"));
  const guide = readFileSync("README.md", "utf8");
  for (const file of ["booking.app", "crm.app", "helpdesk.app"]) {
    assert.ok(guide.includes(file), "missing README example " + file);
    assert.ok(examples.includes(file), "missing example file " + file);
  }
  for (const name of examples) {
    const fileName = "examples/" + name;
    const source = readFileSync(fileName, "utf8");
    const result = lower({ fileName, source });
    assert.deepEqual(result.diagnostics, [], fileName);
    assert.ok(result.code.trim(), fileName);
    assert.notEqual(result.code, source, fileName);
  }
});

test("Docs: A route in an authenticated app needs an access declaration. The compiler reports `VA1001`.", () => {
  const fileName = "examples/crm.app";
  const source = readFileSync(fileName, "utf8").replace('requires role "seller" ', "");
  const { diagnostics } = lower({ fileName, source });
  assert.ok(diagnostics.some(d => d.code === "VA1001" && d.line === 5),
    JSON.stringify(diagnostics));
});
