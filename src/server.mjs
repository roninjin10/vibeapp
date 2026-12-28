import { DatabaseSync } from "node:sqlite";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { Effect } from "effect";
import { validate } from "./lower.mjs";
import { read, write, isRoute } from "./tool.mjs";
const values = (m, p) =>
  Object.entries(m)
    .filter(([k, v]) => {
      if (!v || typeof v !== "object") return false;
      if (p === "seed") return /^seed\d+$/.test(k) && Array.isArray(v.rows);
      if (p === "route") return isRoute(k, v);
      if (k !== p + v.name) return false;
      return p === "view" ? Array.isArray(v.badges) : Array.isArray(v.keys);
    })
    .map(([, v]) => v);
export function config(m) {
  return {
    app: m.app,
    views: values(m, "view").sort((a, b) => b.badges.length - a.badges.length),
    routes: values(m, "route"),
    schemas: values(m, "schema"),
  };
}
function html(m) {
  return read(new URL("./index.html", import.meta.url)).replace(
    "/*CONFIG*/null",
    () => JSON.stringify(config(m)).replaceAll("<", "\\u003c"),
  );
}
export function bundle(dir, m) {
  write(dir + "/index.html", html(m));
  write(dir + "/api.json", JSON.stringify(config(m), null, 2));
}
function quote(k) {
  if (!/^[a-zA-Z]\w*$/.test(k)) throw Error("Invalid identifier");
  return '"' + k + '"';
}
function storage(db, m) {
  const tables = new Map(),
    initialize = [];
  db.exec(
    "PRAGMA foreign_keys=ON; BEGIN IMMEDIATE; PRAGMA defer_foreign_keys=ON",
  );
  db.exec("CREATE TABLE IF NOT EXISTS _initialized (name TEXT PRIMARY KEY)");
  for (const schema of values(m, "schema")) {
    const { name, fields, states, keys } = schema,
      table = quote(name),
      cols = Object.keys(fields);
    const view = values(m, "view").find((v) => v.model === name);
    const constraints = Object.entries(schema.refs || {})
      .map(
        ([key, [target, field]]) =>
          `, FOREIGN KEY(tenant,${quote(key)}) REFERENCES ${quote(target)}(tenant,${quote(field)})`,
      )
      .join("");
    db.exec(
      `CREATE TABLE IF NOT EXISTS ${table} (tenant TEXT NOT NULL, ${cols.map((k) => quote(k) + (fields[k] === "number" ? " REAL" : " TEXT") + " NOT NULL").join(",")}, PRIMARY KEY(tenant,id)${constraints}) STRICT`,
    );
    // Keep an unchanged index in place. A failed replacement rolls back with
    // the rest of initialization, including any seeds.
    const index = "unique_" + name;
    const current = db
      .prepare(
        "SELECT sql FROM sqlite_schema WHERE type='index' AND name=? AND tbl_name=?",
      )
      .get(index, name)?.sql;
    const desired = view.distinct.length
      ? `CREATE UNIQUE INDEX ${quote(index)} ON ${table}(tenant,${view.distinct.map(quote)})${states.includes("Cancelled") ? " WHERE status <> 'Cancelled'" : ""}`
      : undefined;
    if (current !== desired) {
      if (current) db.exec(`DROP INDEX ${quote(index)}`);
      if (desired) db.exec(desired);
    }
    const insert = () =>
      db.prepare(
        `INSERT INTO ${table}(tenant,${cols.map(quote)}) VALUES (?,${cols.map(() => "?")})`,
      );
    const add = (tenant, row) =>
      insert().run(tenant, ...cols.map((k) => row[k]));
    initialize.push(() => {
      if (
        db.prepare("INSERT OR IGNORE INTO _initialized VALUES (?)").run(name)
          .changes
      ) {
        let n = 0;
        for (const seed of values(m, "seed").filter((s) => s.model === name))
          for (const row of seed.rows) {
            if (!validate(schema, row, true))
              throw Error(`Invalid seed for ${name}`);
            add(m.identity.tenant, { ...row, id: "seed-" + ++n });
          }
      }
    });
    const select = `SELECT ${cols.map(quote)} FROM ${table} WHERE tenant=?`;
    const one = db.prepare(select + " AND id=?");
    tables.set(name, {
      one,
      schema,
      run(r, tenant, id, body, row) {
        switch (r.kind) {
          case "list":
            return db.prepare(select + " ORDER BY rowid").all(tenant);
          case "create": {
            const value = {
              ...body,
              id: randomUUID(),
              ...(states.length ? { status: states[0] } : {}),
            };
            add(tenant, value);
            return value;
          }
          case "edit":
            db.prepare(
              `UPDATE ${table} SET ${keys.map((k) => quote(k) + "=?")} WHERE tenant=? AND id=?`,
            ).run(...keys.map((k) => body[k]), tenant, id);
            break;
          case "move":
            db.prepare(
              `UPDATE ${table} SET status=? WHERE tenant=? AND id=?`,
            ).run(r.to, tenant, id);
            break;
          case "remove":
            db.prepare(`DELETE FROM ${table} WHERE tenant=? AND id=?`).run(
              tenant,
              id,
            );
            return row;
        }
        return one.get(tenant, id);
      },
    });
  }
  for (const seed of initialize) seed();
  db.exec("COMMIT");
  return tables;
}
export async function start(m, file, port = 0) {
  const db = new DatabaseSync(file);
  let tables;
  try {
    tables = storage(db, m);
  } catch (error) {
    db.close();
    throw error;
  }
  const sessions = new Map();
  const issue = ({ role, tenant }) => {
    if (!m.app.roles.includes(role) || !tenant) throw Error("Invalid identity");
    const token = randomUUID();
    sessions.set(token, { role, tenant });
    return token;
  };
  const routes = config(m).routes.map((r) => ({
    ...r,
    regex: new RegExp("^/api" + r.path.replace(":id", "([a-zA-Z0-9-]+)") + "$"),
  }));
  const server = createServer(async (req, res) => {
    function send(status, data) {
      res.writeHead(status, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      });
      res.end(JSON.stringify(data));
    }
    try {
      if (req.url === "/" && req.method === "GET") {
        res.writeHead(200, {
          "Content-Type": "text/html; charset=utf-8",
          "Referrer-Policy": "no-referrer",
          "Content-Security-Policy":
            "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; img-src data:; frame-ancestors 'none'",
        });
        return res.end(html(m));
      }
      const r = routes.find(
        (x) => x.method === req.method && x.regex.test(req.url),
      );
      if (!r) return send(404, { message: "Unknown route" });
      const who = sessions.get(
        req.headers.authorization?.replace(/^Bearer /, ""),
      );
      if (r.role && !who)
        return send(401, { message: "Open the signed preview link" });
      const { role, tenant } = who || { role: "", tenant: "public" };
      if (r.role && role !== r.role)
        return send(403, { message: "Role required" });
      const id = r.regex.exec(req.url)[1],
        table = tables.get(r.model);
      let text = "";
      req.setEncoding("utf8");
      for await (const chunk of req) {
        text += chunk;
        if (text.length > 32768)
          return send(413, { message: "Request too large" });
      }
      let body;
      if (["create", "edit"].includes(r.kind)) {
        try {
          body = JSON.parse(text);
        } catch {}
        if (!validate(table.schema, body))
          return send(400, {
            message: "Supply exactly the declared fields and types",
          });
      } else if (text) return send(400, { message: "No body expected" });
      db.exec("BEGIN IMMEDIATE");
      try {
        const row = id && table.one.get(tenant, id);
        const run = () => {
          return Effect.try({
            try: () => table.run(r, tenant, id, body, row),
            catch: (e) => {
              if (e.errcode === 787)
                return new m.Invalid({
                  message:
                    "Choose an existing record or remove linked records first.",
                });
              if (e.errcode === 2067)
                return new m.Conflict({
                  message: "Already reserved. Choose another time or value.",
                });
              throw e;
            },
          });
        };
        if (id && !row) {
          db.exec("ROLLBACK");
          return send(404, { message: "Record not found" });
        }
        const result = Effect.runSync(
          Effect.match(m[r.name]({ id, body }, role, row?.status || "", run), {
            onFailure: (e) => [r.errors[e._tag], { message: e.message }],
            onSuccess: (x) => [r.kind === "create" ? 201 : 200, x],
          }),
        );
        db.exec(result[0] < 400 ? "COMMIT" : "ROLLBACK");
        send(...result);
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    } catch (e) {
      console.error(e);
      send(500, { message: "Preview error" });
    }
  });
  await new Promise((ok, no) =>
    server.once("error", no).listen(port, "127.0.0.1", ok),
  );
  const base = "http://127.0.0.1:" + server.address().port;
  return {
    base,
    issue,
    url: base + "/#" + issue(m.identity),
    close: () =>
      new Promise((done) =>
        server.close(() => {
          db.close();
          done();
        }),
      ),
  };
}
