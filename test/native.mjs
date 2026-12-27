import { read, write, prepare, check } from "../src/tool.mjs";
import assert from "node:assert/strict";
import { chmodSync, cpSync, mkdtempSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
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
const temp = mkdtempSync(resolve(".vibeapp/vibeapp-"));
try {
  write(temp + "/package.json", '{"type":"module"}\n');
  // src/node_modules is searched first, so this copy uses the stub compiler.
  cpSync(new URL("../src", import.meta.url), temp + "/src", {
    recursive: true,
  });
  const stub = temp + "/src/node_modules/.bin/vibe";
  write(stub, "#!/bin/sh\nkill -TERM $$\n");
  chmodSync(stub, 0o755);
  const tool = await import(pathToFileURL(temp + "/src/tool.mjs"));
  assert.throws(
    () => tool.check({ diagnostics: [], file: "app.vibe" }),
    /SIGTERM/,
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
}
