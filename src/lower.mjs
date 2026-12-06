const json = JSON.stringify;
const names = (s) =>
  s
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
const unique = (a) => new Set(a).size === a.length;
const ident = /^[a-z][a-zA-Z0-9]*$/;
const valid = (x) =>
  ident.test(x) &&
  !["constructor", "prototype", "tenant", "toString"].includes(x);
const verbs = {
  list: "GET",
  create: "POST",
  edit: "PUT",
  remove: "DELETE",
  move: "PATCH",
};
const errors = { Invalid: 400, Denied: 403, Missing: 404, Conflict: 409 };
export function lower(input) {
  const { code, diagnostics, segments } = compile(input);
  return { code, diagnostics, segments };
}
export function compile({ source, fileName }) {
  const diagnostics = [],
    segments = [],
    models = new Map(),
    routes = [],
    views = [],
    seeds = [],
    lines = source.split("\n"),
    ts = [];
  let app,
    auth,
    depth = 0,
    block = false;
  const fail = (i, n, msg, word = "", start = 0) => {
    diagnostics.push({
      fileName,
      line: i + 1,
      column: Math.max(0, lines[i].indexOf(word, start)) + 1,
      code: "VA100" + n,
      message: msg,
    });
  };
  const code = lines.map((line, i) => {
    const s = line.trim(),
      bad = (n, msg, w, at) => fail(i, n, msg, w, at);
    let m;
    const emit = (v, t = v) => {
      ts[i] = t;
      return v;
    };
    if (
      !depth &&
      !block &&
      (m =
        /^app (\w+) \{ title ("[^"]+"); auth (required|optional); roles \[([^\]]+)\];? \}$/.exec(
          s,
        ))
    ) {
      const [, name, title, policy, r] = m,
        roles = names(r);
      if (app || !unique(roles) || !roles.every(valid))
        bad(2, "Declare one app with unique role names", r);
      app = { name, title: title.slice(1, -1), policy, roles };
      const head = "export const app = " + json(app) + "; ";
      return emit(
        head +
          Object.keys(errors)
            .map((e) => "export error " + e + " { message: string }")
            .join(" "),
        'import { Effect, Data, Brand } from "effect"; ' +
          head +
          Object.keys(errors)
            .map(
              (e) =>
                `export class ${e} extends Data.TaggedError("${e}")<{ readonly message: string }> {}`,
            )
            .join(" "),
      );
    }
    if (
      !depth &&
      !block &&
      (m = /^auth (\w+) \{ tenant (\w+); role "(\w+)";? \}$/.exec(s))
    ) {
      const [, name, tenant, role] = m;
      if (auth || !app?.roles.includes(role))
        bad(2, "Choose one declared preview role", role, s.indexOf('"'));
      auth = { name, tenant, role };
      return emit("export const identity = " + json(auth));
    }
    if (!depth && !block && (m = /^model ([A-Z]\w*) \{ (.+) \}$/.exec(s))) {
      const [, name, body] = m,
        fields = {},
        types = [],
        states = [],
        keys = [];
      if (
        [...models.keys()].some((k) => k.toLowerCase() === name.toLowerCase())
      )
        bad(4, "Duplicate model", name);
      for (const part of body
        .split(";")
        .map((x) => x.trim())
        .filter(Boolean)) {
        const pair = /^(\w+): (.+)$/.exec(part);
        if (!pair) {
          bad(4, "Expected field: type", part);
          continue;
        }
        let [, key, type] = pair;
        if (
          !valid(key) ||
          Object.keys(fields).some((k) => k.toLowerCase() === key.toLowerCase())
        ) {
          bad(4, "Invalid or repeated field", part);
          continue;
        }
        if (key === "id" && type === "brand string") type = name + "Id";
        else if (key === "id") {
          bad(4, "Use id: brand string", part);
          continue;
        } else if (
          key === "status" &&
          /^states \[\w+( -> \w+)+\]$/.test(type)
        ) {
          states.push(...type.slice(8, -1).split(" -> "));
          if (!unique(states)) bad(5, "Use distinct states", part);
          type = states.map((x) => json(x)).join(" | ");
        } else if (/^choice \[\w+(, *\w+)+\]$/.test(type)) {
          fields[key] = names(type.slice(8, -1));
          type = fields[key].map((x) => json(x)).join(" | ");
        } else if (!["string", "number"].includes(type) || key === "status") {
          bad(4, "Use string, number, choice or status: states", part);
          continue;
        }
        fields[key] ??= key === "status" ? states : type;
        if (!["id", "status"].includes(key)) keys.push(key);
        types.push(key + ": " + type);
      }
      if (!fields.id || !keys.length)
        bad(4, "Supply a branded id and editable fields", name);
      const meta = { name, fields, states, keys };
      models.set(name, meta);
      const tail = `export type ${name} = { ${types.join("; ")} }; export type ${name}Input = Omit<${name}, "id" | "status">; export const schema${name} = ${json(meta)}`;
      return emit(
        `export brand ${name}Id = string; ${tail}`,
        `export type ${name}Id = string & Brand.Brand<"${name}Id">; ${tail}`,
      );
    }
    if (!depth && !block && /^endpoint\s/.test(s)) {
      const h =
        /^endpoint (\w+) "(\/[\w/:-]+)" as (\w+) (?:(requires role "(\w+)"|public) )?\(([^)]*)\) -> (\w+)(\[\])?(.*?) \{ (.*?) \}$/.exec(
          s,
        );
      if (!h) {
        bad(8, "Use a single constrained endpoint declaration", "endpoint");
        return "";
      }
      const [
        ,
        method,
        path,
        name,
        policy,
        role,
        params,
        model,
        many,
        mapping,
        op,
      ] = h;
      const [kind, from, arrow, to] = op.split(" "),
        schema = models.get(model);
      if (!policy || (!role && app?.policy !== "optional"))
        bad(
          1,
          "Declare requires role, or public with optional auth",
          "(",
          s.indexOf(" as "),
        );
      if (role && !app?.roles.includes(role))
        bad(2, "Use a declared role", role, s.indexOf("requires role"));
      if (!schema) {
        bad(4, "Declare this model first", model, s.indexOf("->"));
        return "";
      }
      if (
        !Object.hasOwn(verbs, kind) ||
        verbs[kind] !== method ||
        !!many !== (kind === "list") ||
        (kind !== "move" && op !== kind)
      ) {
        bad(
          8,
          "Use GET list, POST create, PUT edit, DELETE remove or PATCH move",
          op,
          s.indexOf("{"),
        );
        return "";
      }
      const id = !["list", "create"].includes(kind),
        body = ["create", "edit"].includes(kind);
      const expected = [
        id && "id: " + model + "Id",
        body && "body: " + model + "Input",
      ]
        .filter(Boolean)
        .join(", ");
      if (
        !/^\/[a-z][\w-]*(?:\/:id(?:\/[a-z][\w-]*)?)?$/.test(path) ||
        id !== path.includes("/:id") ||
        params !== expected
      )
        bad(
          3,
          `Use ${id ? "/:id" : "a collection path"} with (${expected})`,
          path,
        );
      if (
        kind === "move" &&
        (op !== "move " + from + " -> " + to ||
          arrow !== "->" ||
          !schema.states.includes(from) ||
          schema.states[schema.states.indexOf(from) + 1] !== to)
      )
        bad(5, "Use an adjacent declared edge", op, s.indexOf("{"));
      if (
        routes.some(
          (r) => r.name === name || (r.method === method && r.path === path),
        )
      )
        bad(6, "Give routes unique names and method/path pairs", path);
      const required = [
        "Invalid",
        ...(role ? ["Denied"] : []),
        ...(id ? ["Missing"] : []),
        ...(["move", "create", "edit"].includes(kind) ? ["Conflict"] : []),
      ];
      const want =
        " ! " + required.map((e) => e + " @ " + errors[e]).join(" | ");
      if (mapping !== want) {
        const j = [...want].findIndex((c, k) => mapping[k] !== c);
        bad(
          7,
          "Expected" + want,
          "",
          line.indexOf(mapping + " {") + (j < 0 ? want.length : j),
        );
      }
      const info = {
        method,
        path,
        name,
        role,
        model,
        kind,
        from,
        to,
        errors: Object.fromEntries(required.map((k) => [k, errors[k]])),
      };
      routes.push(info);
      const out = model + (many || ""),
        err = required.join(" | "),
        guard = role ? `if (role !== "${role}") ` : "";
      const check = kind === "move" ? `if (status !== "${from}") ` : "";
      const meta = `export const route${name} = ${json(info)}; `;
      const request = [
        id && "id: " + model + "Id",
        body && "body: " + model + "Input",
      ]
        .filter(Boolean)
        .join("; ");
      const args = `input: { ${request} }, role: string, status: string, run: () => `;
      const deny = 'new Denied({ message: "Role required" })',
        conflict = 'new Conflict({ message: "Invalid transition" })';
      const effect = `Effect.Effect<${out}, ${err}>`;
      return emit(
        meta +
          `export effect function ${name}(${args}(${out}!(${err}))): (${out}!(${err})) { ${guard ? guard + "throw " + deny + "; " : ""}${check ? check + "throw " + conflict + "; " : ""}return try run() }`,
        meta +
          `export function ${name}(${args}${effect}): ${effect} { return Effect.gen(function* () { ${guard ? guard + "return yield* Effect.fail(" + deny + "); " : ""}${check ? check + "return yield* Effect.fail(" + conflict + "); " : ""}return yield* run() }) }`,
      );
    }
    if (
      !depth &&
      !block &&
      (m =
        /^view (\w+) for (\w+) \{ list columns \[([^\]]+)\]; create fields \[([^\]]+)\]; actions \[([^\]]*)\](?:; badges \[([^\]]+)\])?(?:; unique \[([^\]]+)\])?;? \}$/.exec(
          s,
        ))
    ) {
      const [, name, model, c, f, a, b = "", u = ""] = m,
        schema = models.get(model);
      if (!schema) {
        bad(4, "Unknown view model", model);
        return "";
      }
      const columns = names(c),
        fields = names(f),
        actions = names(a),
        badges = names(b),
        distinct = names(u);
      for (const k of [...columns, ...fields, ...distinct])
        if (!Object.hasOwn(schema.fields, k)) bad(4, "Unknown field " + k, k);
      if (
        !unique(columns) ||
        !unique(fields) ||
        !unique(distinct) ||
        !columns.length ||
        !schema.keys.every((k) => fields.includes(k)) ||
        fields.length !== schema.keys.length ||
        distinct.some((k) => !fields.includes(k))
      )
        bad(4, "List each writable field once", f);
      if (json(badges) !== json(schema.states))
        bad(5, "Cover every status in declared order", b || "actions");
      const available = routes.filter((r) => r.model === model);
      if (
        views.some((v) => v.model === model) ||
        !["list", "create", "edit", "remove"].every(
          (k) => available.filter((r) => r.kind === k).length === 1,
        ) ||
        !unique(actions) ||
        actions.some(
          (x) => !available.some((r) => r.kind === "move" && r.name === x),
        ) ||
        !schema.states
          .slice(1)
          .every((t) =>
            available.some((r) => r.to === t && actions.includes(r.name)),
          )
      )
        bad(
          5,
          "Bind CRUD and all transition endpoints before this view",
          "actions",
        );
      const view = { name, model, columns, fields, actions, badges, distinct };
      views.push(view);
      return emit("export const view" + name + " = " + json(view));
    }
    if (!depth && !block && (m = /^seed \{ (\w+) (.+) \}$/.exec(s))) {
      const [, model, data] = m,
        schema = models.get(model);
      let rows;
      try {
        rows = JSON.parse(data);
      } catch {}
      if (
        !schema ||
        !Array.isArray(rows) ||
        rows.some((row) => !validate(schema, row, true))
      )
        bad(4, "Use a JSON array of complete records without ids", data);
      seeds.push({ model, rows });
      return emit(
        `export const seed${i}: { model: string; rows: Omit<${model}, "id">[] } = { model: "${model}", rows: ${data} }`,
      );
    }
    if (
      !depth &&
      !block &&
      /^(?:app|model|auth|view|seed)\s+(?:\w+|\{)/.test(s)
    )
      bad(8, "Malformed declaration", s);
    const unsafe =
      /\bprocess\s*(?:\.|\[)|\bsql\s*`|\b(?:SELECT|UPDATE|INSERT|DELETE)\b.*\$\{/i.exec(
        s,
      );
    if (unsafe && !s.startsWith("//"))
      bad(8, "Use typed operations and explicit configuration", unsafe[0]);
    for (const [token] of line.matchAll(
      /\/\*|\*\/|\/\/.*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`[^`]*`|[{}]/g,
    )) {
      if (token === "/*") block = true;
      else if (token === "*/") block = false;
      else if (!block) depth += token === "{" ? 1 : token === "}" ? -1 : 0;
    }
    return emit(line);
  });
  if (!app || !auth || !models.size || views.length !== models.size)
    fail(0, 4, "Declare app, auth and a view per model");
  code.forEach((v, i) => {
    const add = (a, b, length) =>
      segments.push({
        source: { line: i + 1, column: a + 1, length },
        lowered: { line: i + 1, column: b + 1, length },
      });
    if (v === lines[i] && v.length) add(0, 0, v.length);
    else
      for (const m of lines[i].matchAll(/"[^"]*"|\b\w+\b/g)) {
        const j = v.indexOf(m[0]);
        if (
          j >= 0 &&
          !segments.some(
            (x) => x.lowered.line === i + 1 && x.lowered.column === j + 1,
          )
        )
          add(m.index, j, m[0].length);
      }
  });
  return {
    code: diagnostics.length ? "" : code.join("\n"),
    diagnostics,
    segments,
    ts: ts.join("\n"),
  };
}
export function validate(schema, row, seed = false) {
  const keys = seed
    ? Object.keys(schema.fields).filter((k) => k !== "id")
    : schema.keys;
  return (
    !!row &&
    typeof row === "object" &&
    !Array.isArray(row) &&
    Object.keys(row).length === keys.length &&
    keys.every((k) => {
      const v = row[k],
        t = schema.fields[k];
      return (
        Object.hasOwn(row, k) &&
        (Array.isArray(t)
          ? t.includes(v)
          : t === "number"
            ? Number.isFinite(v)
            : typeof v === "string" && v.trim().length > 0 && v.length <= 500)
      );
    })
  );
}
