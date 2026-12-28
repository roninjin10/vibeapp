import { compile } from "./lower.mjs";
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve, basename, dirname } from "node:path";
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
import { Effect } from "effect";
export const read = (p) => readFileSync(p, "utf8");
export function write(p, s) {
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, s);
}
const exe =
  createRequire(import.meta.url)
    .resolve.paths("vibelang")
    .map((root) => resolve(root, ".bin/vibe"))
    .find((p) => existsSync(p)) ?? "vibe";
function vibe(args, fail = false) {
  const r = spawnSync(exe, args, { encoding: "utf8" });
  if (r.error) throw r.error;
  if (r.signal) throw Error("vibe terminated by " + r.signal);
  if (r.status && !fail) throw Error(r.stdout + r.stderr);
  return { status: r.status, text: r.stdout + r.stderr, stdout: r.stdout };
}
const flags = [
  "--target",
  "esnext",
  "--module",
  "nodenext",
  "--strict",
  "--skipLibCheck",
  "--pretty",
  "false",
  "--types",
  "node",
];
export const outputDir = (fileName) =>
  resolve(".vibeapp", basename(fileName, ".app"));
export function prepare(fileName, source = read(fileName)) {
  const r = compile({ fileName, source });
  const dir = outputDir(fileName);
  const file = dir + "/human/app.vibe";
  if (!r.diagnostics.length) write(file, r.code);
  return { ...r, fileName, file, dir, source };
}
export function check(r) {
  if (r.diagnostics.length) return r.diagnostics;
  const { status, text } = vibe(
    [...flags, "--syntax=human", "--noEmit", r.file],
    true,
  );
  if (!status) return [];
  const diagnostics = [
    ...text.matchAll(/app\.vibe\((\d+),(\d+)\): error (\w+): (.*)/g),
  ].map(([, l, c, code, message]) => {
    const line = Number(l),
      col = Number(c);
    const match = r.segments.find(
      ({ lowered: k }) =>
        k.line === line && k.column <= col && col < k.column + k.length,
    );
    return {
      fileName: r.fileName,
      line,
      column: match ? match.source.column + col - match.lowered.column : 1,
      code,
      message,
    };
  });
  if (!diagnostics.length) throw Error(text);
  return diagnostics;
}
export const convert = (file, mode = "machine") =>
  vibe([
    "convert",
    "--to=" + mode,
    ...(mode === "machine" ? ["--indent=0"] : []),
    file,
  ]).stdout;
export function emit(file, syntax, out = dirname(file) + "/out") {
  vibe([
    ...flags,
    ...(syntax ? ["--syntax=" + syntax] : []),
    "--declaration",
    "--outDir",
    out,
    file,
  ]);
  return out;
}
// Match the compiler's generated binding, including its paired handler name.
export const isRoute = (key, value) =>
  key.startsWith("route") &&
  typeof value?.name === "string" &&
  key === "route" + value.name &&
  typeof value.path === "string" &&
  typeof value.kind === "string";
export async function trace(out) {
  const m = await import(pathToFileURL(out + "/app.js"));
  const results = [];
  for (const [key, r] of Object.entries(m)) {
    if (!isRoute(key, r)) continue;
    for (const [role, status] of [
      [r.role || "", r.from || ""],
      ["!", r.from || ""],
      [r.role || "", "!"],
    ]) {
      const result = await Effect.runPromise(
        Effect.match(
          m[r.name]({}, role, status, () =>
            Effect.succeed(r.kind === "list" ? [] : { id: "1" }),
          ),
          { onFailure: (e) => [e._tag, e.message], onSuccess: (x) => x },
        ),
      );
      results.push([r.name, result]);
    }
  }
  assert.ok(results.length);
  return JSON.stringify(results);
}
export async function build(r) {
  const machine = r.dir + "/machine/app.vibe",
    back = r.dir + "/back/app.vibe";
  write(machine, convert(r.file));
  write(back, convert(machine, "human"));
  assert.equal(convert(back), read(machine), "Machine round trip");
  for (const [file, wrong] of [
    [r.file, "machine"],
    [machine, "human"],
  ]) {
    const result = vibe(
      [...flags, "--noEmit", "--syntax=" + wrong, file],
      true,
    );
    assert.ok(result.status && result.text.includes("EK3014"), result.text);
  }
  const original = emit(r.file, "human"),
    expected = await trace(original);
  for (const [file, syntax] of [
    [machine, "machine"],
    [back, "human"],
  ]) {
    let dir;
    try {
      write(r.file, read(file));
      dir = emit(r.file, syntax, dirname(file) + "/out");
    } finally {
      write(r.file, r.code);
    }
    for (const ext of ["js", "d.ts"])
      assert.equal(
        read(dir + "/app." + ext),
        read(original + "/app." + ext),
        file + " " + ext,
      );
    assert.equal(await trace(dir), expected);
  }
  write(r.dir + "/trace.json", expected);
  return original;
}
