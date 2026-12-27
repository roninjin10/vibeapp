import { contract } from "./contract.mjs";
import {
  prepare,
  check,
  build,
  read,
  write,
  trace,
  emit,
} from "../src/tool.mjs";
import { lower } from "../src/lower.mjs";
import { format } from "prettier";
import { encode } from "gpt-tokenizer/encoding/o200k_base";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
const count = (s) => encode(s).length;
const round = (n) => Math.round(n * 100) / 100;
const ms = (since) => round(performance.now() - since);
const asset = (p) => fileURLToPath(new URL("../" + p, import.meta.url));
const faults = [],
  apps = [];
const base = read(asset("examples/crm.app"));
assert.deepEqual(check(prepare(asset("examples/crm.app"))), []);
for (const { name, line, from, to, code, column } of JSON.parse(
  read(new URL("./fault-injection/cases.json", import.meta.url)),
)) {
  const lines = base.split("\n");
  assert.ok(lines[line - 1].includes(from));
  lines[line - 1] = lines[line - 1].replace(from, to);
  const source = lines.join("\n");
  assert.notEqual(source, base);
  const start = performance.now();
  const [d] = check(prepare("fault.app", source));
  const elapsed = ms(start);
  assert.deepEqual(
    [d?.code, d?.line, d?.column],
    [code, line, column],
    JSON.stringify({ name, d, column }),
  );
  faults.push({ name, ...d, ms: elapsed });
}
assert.equal(faults.length, 20);
console.log("20/20 rejected at expected positions");
for (const name of ["crm", "helpdesk", "booking"]) {
  const fileName = asset("examples/" + name + ".app"),
    source = read(fileName);
  const r = prepare(fileName);
  const start = performance.now();
  assert.deepEqual(check(r), []);
  const checkMs = ms(start);
  assert.equal(source.split("\n").length, r.code.split("\n").length);
  assert.deepEqual(lower({ source, fileName }), lower({ source, fileName }));
  for (const { lowered: a, source: b } of r.segments) {
    const slice = (s, p) =>
      s.split("\n")[p.line - 1].slice(p.column - 1, p.column - 1 + p.length);
    assert.equal(slice(r.code, a), slice(source, b));
  }
  await build(r);
  const ts = await format(r.ts, { parser: "typescript" });
  const path = r.dir + "/raw/app.ts";
  write(path, ts);
  const rawDir = emit(path);
  assert.equal(await trace(rawDir), read(r.dir + "/trace.json"));
  const http = await contract(rawDir);
  for (const mode of ["human", "machine", "back"])
    assert.equal(await contract(r.dir + "/" + mode + "/out"), http);
  const raw = count(ts),
    human = count(r.code),
    machine = count(read(r.dir + "/machine/app.vibe")),
    app = count(source);
  apps.push({ name, raw, human, machine, app, checkMs });
  console.log(apps.at(-1));
}
const totals = Object.fromEntries(
  ["raw", "human", "machine", "app"].map((k) => [
    k,
    apps.reduce((n, x) => n + x[k], 0),
  ]),
);
const savings = (a, b) => round(100 * (1 - totals[a] / totals[b]));
const shared = {
  server: count(read(asset("src/server.mjs"))),
  browser: count(read(asset("src/index.html"))),
  validator: count(
    read(asset("src/lower.mjs"))
      .split("export function validate")
      .at(-1)
      .replace(/^/, "export function validate"),
  ),
};
const sharedTokens = Object.values(shared).reduce((sum, n) => sum + n, 0);
const fullStack = Object.fromEntries(
  Object.entries(totals).map(([k, n]) => [k, n + sharedTokens]),
);
const data = {
  shared,
  fullStack,
  encoding: "o200k_base",
  apps,
  totals,
  machineVsTS: savings("machine", "raw"),
  machineVsHuman: savings("machine", "human"),
  appVsTS: savings("app", "raw"),
  faults,
};
console.log(totals, data.machineVsTS, data.machineVsHuman);
assert.ok(data.machineVsTS >= 35);
write("docs/evidence/benchmark.json", JSON.stringify(data, null, 2) + "\n");
write(
  "docs/evidence/benchmark.md",
  `# VibeApp measurements

Exact o200k_base counts for the app-specific source. The TypeScript baseline is the equivalent Effect 4 module formatted by Prettier. All targets share the HTTP, SQLite and DOM adapters, excluded from every column. Run npm run bench to regenerate the baseline under .vibeapp/NAME/raw/app.ts and repeat the checks.

| App | Effect TS | Human | Machine (flat) | .app | Valid check (ms) |
|---|---:|---:|---:|---:|---:|
${[...apps, { name: "Total", ...totals }].map((x) => `| ${x.name} | ${x.raw} | ${x.human} | ${x.machine} | ${x.app} | ${x.checkMs ?? ""} |`).join("\n")}

Machine saves **${data.machineVsTS}%** vs TS and **${data.machineVsHuman}%** vs human VibeLang. The spec saves **${data.appVsTS}%** vs TS.

### Including shared runtime source

Count the shared HTTP and SQLite adapter (${shared.server}), HTML and browser logic (${shared.browser}), and request validator (${shared.validator}) once across this repository. With these ${sharedTokens} shared tokens the totals become **${fullStack.raw} TS**, **${fullStack.human} human**, **${fullStack.machine} machine**, **${fullStack.app} spec**. Machine saves ${round(100 * (1 - fullStack.machine / fullStack.raw))}% on this basis. Compiler tooling, dependencies and tests are outside both counts. This measures the same app with a shared runtime, without estimating the cost of an unrelated framework stack.

All three apps passed both EK3014 probes, machine round-trip stability, byte comparisons of JS and .d.ts, and serialized handler traces (success, role mismatch, state mismatch). Raw TS passed the same traces. Deterministic HTTP response bodies and statuses also matched across all four builds for list, invalid create, update, transitions, conflicts, deletion and missing rows.

## Fault injection · ${faults.length}/20

Each single edit starts from the passing CRM spec. Times include lowering and, for native diagnostics, a compiler subprocess. One sample per edit, excluding CLI startup.

| Mutation | Code | Line | Column | ms |
|---|---|---:|---:|---:|
${faults.map((d) => `| ${d.name} | ${d.code} | ${d.line} | ${d.column} | ${d.ms} |`).join("\n")}
`,
);
