import { read, prepare, check } from "../src/tool.mjs";
import assert from "node:assert/strict";
const source = read("examples/crm.app");
for (const [code, line] of [
  ["EK4402", "export effect function leak() { return process.env.KEY }"],
  [
    "EK8005",
    'schema Item { readonly id: string } schema database Db (dialect: "sqlite") { table items: Item { primary key (id) } } export const lookup = (table: string) => Db.sql`SELECT id FROM ${table}`',
  ],
]) {
  const r = prepare("probe.app", source);
  // Probe VibeLang independently of the earlier VA1008 boundary.
  const { appendFileSync } = await import("node:fs");
  appendFileSync(r.file, line + "\n");
  const diagnostics = check(r);
  console.log(diagnostics.map((d) => [d.code, d.line]));
  assert.ok(diagnostics.some((d) => d.code === code));
}
