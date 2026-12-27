import { lower, validate } from "vibeapp/lower";
import { prepare, read, check, build } from "../src/tool.mjs";
import { start, config } from "../src/server.mjs";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";
const fileName = "optional.app";
const base = read("examples/crm.app")
  .replace("auth required", "auth optional")
  .replace('requires role "seller"', "public")
  .replace(" | Denied @ 403", "");
const source =
  base +
  "export function model(view: number) { const endpoint = view + 1; return endpoint }\n" +
  'export const routeLabels = ["a"]\nexport const viewOptions = { name: "Options", compact: true }\nexport const routeInfo = { kind: "helper" }\nexport const schemaMetadata = { name: "Metadata" }\n';
const r = prepare(fileName, source);
assert.deepEqual(check(r), []);
assert.ok(r.code.endsWith(source.slice(base.length)));
const app = await import(pathToFileURL((await build(r)) + "/app.js"));
const server = await start(app, ":memory:");
await server.close();
assert.ok(!config(app).routes.includes(app.routeLabels));
const deal = config(app).schemas.find((schema) => schema.name === "Deal");
const validDeal = { company: "A".repeat(500), owner: "Mina", amount: 0 };
assert.equal(validate(deal, validDeal), true);
for (const row of [
  { ...validDeal, company: "A".repeat(501) },
  { ...validDeal, owner: " \t" },
  { ...validDeal, amount: "0" },
  { ...validDeal, amount: Infinity },
  { ...validDeal, amount: NaN },
  { ...validDeal, status: "Lead" },
  { company: "A", owner: "Mina", price: 0 },
  { company: "A", amount: 0 },
]) {
  assert.equal(validate(deal, row), false);
}
// A module supplied directly to start can bypass the source-level seed checks.
const [seedKey, seed] = Object.entries(app).find(
  ([key, value]) => /^seed\d+$/.test(key) && value.model === "Deal",
);
const dir = mkdtempSync(join(tmpdir(), "vibeapp-seed-"));
try {
  const file = join(dir, "app.sqlite");
  for (const amount of [Infinity, NaN, "100"]) {
    const rows = [seed.rows[0], { ...seed.rows[1], amount }];
    const invalid = { ...app, [seedKey]: { ...seed, rows } };
    await assert.rejects(async () => {
      const unexpected = await start(invalid, file);
      await unexpected.close();
    }, /Invalid seed.*Deal/);
  }
  // A failed insert must leave neither partial rows nor an initialization marker.
  const recovered = await start(app, file);
  await recovered.close();
  const db = new DatabaseSync(file);
  try {
    assert.deepEqual(
      db
        .prepare("SELECT amount FROM Deal ORDER BY rowid")
        .all()
        .map((row) => row.amount),
      seed.rows.map((row) => row.amount),
    );
  } finally {
    db.close();
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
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
const slots = (...seeds) =>
  lower({
    fileName: "slots.app",
    source: [
      'app Desk { title "Desk"; auth optional; roles [editor] }',
      'auth Preview { tenant demo; role "editor" }',
      "model Slot { id: brand string; room: string; status: states [Held -> Cancelled] }",
      'endpoint GET "/slots" as listSlots public () -> Slot[] ! Invalid @ 400 { list }',
      'endpoint POST "/slots" as createSlot public (body: SlotInput) -> Slot ! Invalid @ 400 | Conflict @ 409 { create }',
      'endpoint PUT "/slots/:id" as editSlot public (id: SlotId, body: SlotInput) -> Slot ! Invalid @ 400 | Missing @ 404 | Conflict @ 409 { edit }',
      'endpoint DELETE "/slots/:id" as removeSlot public (id: SlotId) -> Slot ! Invalid @ 400 | Missing @ 404 { remove }',
      'endpoint PATCH "/slots/:id/cancelled" as cancelSlot public (id: SlotId) -> Slot ! Invalid @ 400 | Missing @ 404 | Conflict @ 409 { move Held -> Cancelled }',
      "view Slots for Slot { list columns [room, status]; create fields [room]; actions [cancelSlot]; badges [Held, Cancelled]; unique [room] }",
      ...seeds.map((rows) => "seed { Slot " + JSON.stringify(rows) + " }"),
    ].join("\n"),
  }).diagnostics.map((d) => [d.code, d.line]);
const held = { room: "Cedar", status: "Held" },
  cancelled = { room: "Cedar", status: "Cancelled" };
assert.deepEqual(slots([held, cancelled, cancelled]), []);
assert.deepEqual(slots([held, held]), [["VA1004", 10]]);
assert.deepEqual(slots([held], [held]), [["VA1004", 11]]);
for (const comment of [
  "/* see https://example.com */\n",
  "/*\n * don't { https://example.com */\n",
])
  assert.deepEqual(lower({ source: comment + base, fileName }).diagnostics, []);
