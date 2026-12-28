#!/usr/bin/env node
import { read, prepare, convert, check, build, outputDir } from "../src/tool.mjs";
import { pathToFileURL } from "node:url";
const [cmd, ...args] = process.argv.slice(2);
if (cmd === "prompt")
  process.stdout.write(read(new URL("../SKILL.md", import.meta.url)));
else if (cmd === "bench") await import("../test/bench.mjs");
else {
  const files = args.filter((x) => x.endsWith(".app"));
  if (!["check", "lower", "build", "serve"].includes(cmd) || !files.length)
    throw Error("vibeapp check|lower|build|serve FILE.app … | bench | prompt");
  const building = ["build", "serve"].includes(cmd);
  if (building) {
    const outputs = new Map();
    for (const file of files) {
      const dir = outputDir(file);
      if (outputs.has(dir))
        throw Error(`Duplicate output directory for ${outputs.get(dir)} and ${file}`);
      outputs.set(dir, file);
    }
  }
  const errors = [];
  for (const file of files) {
    const r = prepare(file);
    const diagnostics = cmd === "lower" ? r.diagnostics : check(r);
    if (diagnostics.length) {
      errors.push(...diagnostics);
      continue;
    }
    if (cmd === "lower")
      process.stdout.write(
        args.includes("--mode=machine") ? convert(r.file) : r.code,
      );
    if (building) {
      const out = await build(r);
      const { bundle, start } = await import("../src/server.mjs");
      const app = await import(pathToFileURL(out + "/app.js"));
      bundle(r.dir, app);
      if (cmd === "serve") {
        const port = args.indexOf("--port");
        const server = await start(
          app,
          r.dir + "/data.sqlite",
          port === -1 ? 3000 : Number(args[port + 1]),
        );
        console.log(server.url);
      }
    }
  }
  if (errors.length) {
    console.error(JSON.stringify(errors));
    process.exitCode = 1;
  } else if (cmd === "check") console.log("[]");
}
