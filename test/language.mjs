import { lower } from "vibeapp/lower";
import { prepare, read, check, build } from "../src/tool.mjs";
import assert from "node:assert/strict";
const fileName = "optional.app";
const base = read("examples/crm.app")
  .replace("auth required", "auth optional")
  .replace('requires role "seller"', "public")
  .replace(" | Denied @ 403", "");
const source =
  base +
  "export function model(view: number) { const endpoint = view + 1; return endpoint }\n";
const r = prepare(fileName, source);
assert.deepEqual(check(r), []);
assert.ok(r.code.endsWith(source.slice(base.length)));
await build(r);
for (const [from, to, code] of [
  ["number;", "ref Contact.email;", "VA1004"],
  ['"amount":24500', '"amount":false', "VA1004"],
  ["{ list }", "{ throw new Error() }", "VA1008"],
  ["actions [toQualified, toWon]", "actions [toWon]", "VA1005"],
]) {
  const result = lower({ source: source.replace(from, to), fileName });
  assert.equal(result.diagnostics[0]?.code, code);
  assert.equal(result.code, "");
}
