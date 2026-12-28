import assert from "node:assert/strict";
import test from "node:test";
import { lower } from "vibeapp/lower";

const literals = {
  app: /^export const app = (\{.*\}); export error Invalid /,
  auth: /^export const identity = (.*)$/,
  model: / export const schema\w+ = (.*)$/,
  route: /^export const route\w+ = (.*?); export effect function /,
  view: /^export const view\w+ = (.*)$/,
  seed: /^export const seed\w+: .*? = (.*)$/,
};
const texts = ['a "quoted" word', "back\\slash", "{ brace }; // text", "naïve 😀 café", "tab\there"];
const helper = [
  "/* ignored",
  "  model Bad { broken }",
  "*/",
  "export function helper(n: number) {",
  '  const text = "} model {";',
  "  return n + text.length",
  "}",
];

// Builds a valid program together with the metadata each declaration must carry.
function program(seed) {
  let state = seed;
  const below = (n) => (state = (Math.imul(state, 48271) >>> 0) % 2147483647) % n;
  const lines = [], declared = [], verbatim = [];
  const add = (kind, text, value) => {
    lines.push(" ".repeat(below(4)) + text);
    declared.push({ kind, line: lines.length, value });
  };
  add("app", 'app Desk { title "Desk: {beta}; v2"; auth required; roles [host, viewer] }',
    { name: "Desk", title: "Desk: {beta}; v2", policy: "required", roles: ["host", "viewer"] });
  add("auth", 'auth Preview { tenant demo; role "host" }', { name: "Preview", tenant: "demo", role: "host" });
  for (let n = 0, count = 1 + below(3); n < count; n++) {
    if (below(2)) lines.push("");
    if (n === 0 || below(2)) for (const line of helper) verbatim.push(lines.push(line));
    const name = "Item" + n, path = "/item" + n;
    const states = below(2) ? ["Open", "Busy", "Done"] : [];
    const types = Array.from({ length: 1 + below(4) }, () => ["string", "number", ["Hot", "Cold"]][below(3)]);
    const keys = types.map((_, i) => "field" + i);
    const fields = { id: name + "Id", ...Object.fromEntries(keys.map((k, i) => [k, types[i]])) };
    const parts = keys.map((k, i) => `${k}: ${Array.isArray(types[i]) ? "choice [Hot, Cold]" : types[i]}`);
    if (states.length) {
      fields.status = states;
      parts.push("status: states [" + states.join(" -> ") + "]");
    }
    add("model", `model ${name} { id: brand string; ${parts.join("; ")} }`, { name, fields, states, keys });
    const id = `id: ${name}Id`, body = `body: ${name}Input`;
    const route = (method, routeName, suffix, params, codes, kind, from, to) => {
      const errors = { Invalid: 400, Denied: 403, ...codes };
      const mapping = Object.entries(errors).map(([k, v]) => `${k} @ ${v}`).join(" | ");
      add("route", `endpoint ${method} "${path + suffix}" as ${routeName} requires role "host" (${params}) -> ${name}${kind === "list" ? "[]" : ""} ! ${mapping} { ${kind}${from ? ` ${from} -> ${to}` : ""} }`,
        { method, path: path + suffix, name: routeName, role: "host", model: name, kind, ...(from ? { from, to } : {}), errors });
    };
    route("GET", "list" + name, "", "", {}, "list");
    route("POST", "create" + name, "", body, { Conflict: 409 }, "create");
    route("PUT", "edit" + name, "/:id", `${id}, ${body}`, { Missing: 404, Conflict: 409 }, "edit");
    route("DELETE", "remove" + name, "/:id", id, { Missing: 404 }, "remove");
    const actions = states.slice(1).map((to, i) => {
      route("PATCH", `to${to}${n}`, "/:id/" + to.toLowerCase(), id, { Missing: 404, Conflict: 409 }, "move", states[i], to);
      return `to${to}${n}`;
    });
    const columns = [...keys].reverse();
    add("view", `view View${n} for ${name} { list columns [${columns.join(", ")}]; create fields [${keys.join(", ")}]; actions [${actions.join(", ")}]${states.length ? `; badges [${states.join(", ")}]` : ""} }`,
      { name: "View" + n, model: name, columns, fields: keys, actions, badges: states, distinct: [] });
    const rows = Array.from({ length: 1 + below(3) }, () => Object.fromEntries([
      ...keys.map((k, i) => [k, types[i] === "string" ? texts[below(texts.length)]
        : types[i] === "number" ? [0, -1.5, 1e21][below(3)] : types[i][below(2)]]),
      ...(states.length ? [["status", states[below(3)]]] : []),
    ]));
    add("seed", `seed { ${name} ${JSON.stringify(rows)} }`, { model: name, rows });
  }
  return { lines, declared, verbatim };
}

test("generated programs keep their lines, literals and source spans", () => {
  for (let seed = 1; seed <= 60; seed++) {
    const { lines, declared, verbatim } = program(seed);
    const at = (line) => `seed ${seed}, line ${line}: ${lines[line - 1]}`;
    const { code, diagnostics, segments } = lower({ fileName: "generated.app", source: lines.join("\n") });
    assert.deepEqual(diagnostics, [], "seed " + seed);
    const out = code.split("\n");
    assert.equal(out.length, lines.length, "seed " + seed);
    const slice = (all, span) => all[span.line - 1].slice(span.column - 1, span.column - 1 + span.length);
    for (const { source, lowered } of segments) {
      assert.equal(source.line, lowered.line, at(source.line));
      assert.ok(source.length > 0 && slice(lines, source).length === source.length, at(source.line));
      assert.equal(slice(out, lowered), slice(lines, source), at(source.line));
    }
    for (const side of ["source", "lowered"]) {
      const spans = segments.map((s) => s[side]).sort((a, b) => a.line - b.line || a.column - b.column);
      spans.slice(1).forEach((span, i) => {
        const previous = spans[i];
        assert.ok(span.line > previous.line || span.column >= previous.column + previous.length,
          `${side} spans overlap at ${at(span.line)}`);
      });
    }
    for (const line of verbatim) {
      const whole = { line, column: 1, length: lines[line - 1].length };
      assert.equal(out[line - 1], lines[line - 1], at(line));
      assert.deepEqual(segments.filter((s) => s.source.line === line), [{ source: whole, lowered: whole }], at(line));
    }
    for (const { kind, line, value } of declared) {
      const literal = literals[kind].exec(out[line - 1])?.[1];
      assert.ok(literal, at(line));
      assert.deepEqual(new Function("return (" + literal + ")")(), value, at(line));
      if (kind !== "route") continue;
      const quoted = JSON.stringify(value.path);
      const span = segments.find((s) => s.source.line === line && slice(lines, s.source) === quoted);
      assert.equal(span?.source.column, lines[line - 1].indexOf(quoted) + 1, at(line));
      assert.equal(span.lowered.column, out[line - 1].indexOf("path: " + quoted) + 7, at(line));
    }
  }
});

test("a single fault is reported once, at the faulty text of its original line", () => {
  const fileName = "desk.app";
  const desk = [
    "/* a comment before the app",
    "*/",
    'app Desk { title "Desk"; auth required; roles [host, viewer] }',
    'auth Preview { tenant demo; role "host" }',
    "model Item { id: brand string; label: string; status: states [Open -> Busy -> Done] }",
    'endpoint GET "/items" as listItems requires role "host" () -> Item[] ! Invalid @ 400 | Denied @ 403 { list }',
    'endpoint POST "/items" as createItem requires role "host" (body: ItemInput) -> Item ! Invalid @ 400 | Denied @ 403 | Conflict @ 409 { create }',
    'endpoint PUT "/items/:id" as editItem requires role "host" (id: ItemId, body: ItemInput) -> Item ! Invalid @ 400 | Denied @ 403 | Missing @ 404 | Conflict @ 409 { edit }',
    'endpoint DELETE "/items/:id" as removeItem requires role "host" (id: ItemId) -> Item ! Invalid @ 400 | Denied @ 403 | Missing @ 404 { remove }',
    'endpoint PATCH "/items/:id/busy" as toBusy requires role "host" (id: ItemId) -> Item ! Invalid @ 400 | Denied @ 403 | Missing @ 404 | Conflict @ 409 { move Open -> Busy }',
    'endpoint PATCH "/items/:id/done" as toDone requires role "host" (id: ItemId) -> Item ! Invalid @ 400 | Denied @ 403 | Missing @ 404 | Conflict @ 409 { move Busy -> Done }',
    "view Items for Item { list columns [label, status]; create fields [label]; actions [toBusy, toDone]; badges [Open, Busy, Done] }",
    "// process.env.HOME is only mentioned here",
  ];
  const run = (lines) => lower({ fileName, source: lines.join("\n") });
  assert.deepEqual(run(desk).diagnostics, []);
  // "¦" marks the expected column; earlier copies of the same word are decoys.
  for (const [line, from, to, code] of [
    [4, desk[3], 'auth ghost { tenant ghost; role "¦ghost" }', "VA1002"],
    [6, '"/items" as listItems requires role "host"', '"/ghost" as listItems requires role "¦ghost"', "VA1002"],
    [6, "403 {", "403¦ | Missing @ 404 {", "VA1007"],
    [7, "403 | Conflict @ 409 {", "403¦ {", "VA1007"],
    [8, "Missing @ 404", "Missing @ 40¦5", "VA1007"],
    [9, "(id: ItemId)", "(¦id: WrongId)", "VA1003"],
    [9, "(id: ItemId)", "¦()", "VA1003"],
    [10, "move Open -> Busy", "¦move Done -> Busy", "VA1005"],
    [12, "columns [label,", "columns [label, ¦ghost,", "VA1004"],
    [13, desk[12], "const processed = ¦process.env.HOME", "VA1008"],
  ])
    for (const indent of ["", "  ", "\t"]) {
      assert.ok(desk[line - 1].includes(from), from);
      const marked = indent + desk[line - 1].replace(from, to);
      const lines = desk.with(line - 1, marked.replace("¦", ""));
      const result = run(lines);
      assert.deepEqual(
        result.diagnostics.map(({ message, ...position }) => position),
        [{ fileName, line, column: marked.indexOf("¦") + 1, code }],
        marked,
      );
      assert.equal(result.code, "", marked);
    }
});

test("invalid models, routes and views identify the broken declaration", () => {
  const app = 'app Desk { title "Desk"; auth required; roles [host, viewer] }';
  const model = "model Item { id: brand string; label: string; status: states [Open -> Done] }";
  const endpoint = 'endpoint GET "/items" as listItems requires role "host" () -> Item[] ! Invalid @ 400 | Denied @ 403 { list }';
  const view = "view Items for Item { list columns [label, status]; create fields [label]; actions [toDone] }";
  for (const [text, message] of [
    [model.replace("label: string", "broken"), "Expected field: type"],
    [model.replace("label: string", "x: string; X: number"), "Invalid or repeated field"],
    [model.replace("id: brand string", "id: number"), "Use id: brand string"],
    [model.replace("label: string", "label: integer"), "Use string, number, choice or status: states"],
    ['endpoint PUT "/items"', "Use a single constrained endpoint declaration"],
    [endpoint.replace("Item[]", "Ghost[]"), "Declare this model first"],
    [endpoint.replace("GET", "POST"), "Use GET list, POST create, PUT edit, DELETE remove or PATCH move"],
    [view.replace("for Item", "for Ghost"), "Unknown view model"],
    [view, "Bind CRUD and all transition endpoints before this view"],
  ]) {
    const lines = [app, text.startsWith("model ") ? "" : model, text];
    const result = lower({ fileName: "broken.app", source: lines.join("\n") });
    assert.equal(result.code, "", text);
    assert.ok(result.diagnostics.some((d) => d.line === 3 && d.message === message), JSON.stringify(result.diagnostics));
  }
});
