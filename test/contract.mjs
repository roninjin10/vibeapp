import { start, config } from "../src/server.mjs";
import { resolve } from "node:path";
import assert from "node:assert/strict";
const sparseConfig = config({
  app: {},
  viewA: { name: "A", badges: [] },
  viewB: { name: "B", badges: ["x"] },
  viewC: { name: "C", badges: ["y"] },
  viewNull: null,
  viewPrimitive: 1,
  routeNull: null,
  routePrimitive: 1,
  schemaNull: null,
  schemaPrimitive: 1,
});
assert.deepEqual(sparseConfig.views.map((view) => view.name), ["B", "C", "A"]);
assert.deepEqual(sparseConfig.routes, []);
assert.deepEqual(sparseConfig.schemas, []);
export async function contract(dir) {
  const m = await import(resolve(dir, "app.js")),
    server = await start(m, ":memory:");
  try {
    const { routes, views } = config(m),
      trace = [];
    const call = async (r, body) => {
      const response = await fetch(
        server.base + "/api" + r.path.replace(":id", "seed-1"),
        {
          method: r.method,
          headers: { authorization: "Bearer " + server.url.split("#")[1] },
          body: JSON.stringify(body),
        },
      );
      const raw = await response.text();
      trace.push([response.status, raw]);
      return [response.status, JSON.parse(raw)];
    };
    for (const view of views) {
      const find = (kind) =>
        routes.find((r) => r.model === view.model && r.kind === kind);
      const [status, [row]] = await call(find("list"));
      assert.equal(status, 200);
      assert.equal((await call(find("create"), {}))[0], 400);
      const input = Object.fromEntries(view.fields.map((k) => [k, row[k]]));
      assert.equal((await call(find("edit"), input))[0], 200);
      for (const name of view.actions) {
        const route = routes.find((r) => r.name === name);
        assert.equal((await call(route))[1].status, route.to);
        assert.equal((await call(route))[0], 409);
      }
      if (view.model === "Room") {
        assert.equal((await call(find("remove")))[0], 400);
        continue;
      }
      assert.equal((await call(find("remove")))[0], 200);
      assert.equal((await call(find("remove")))[0], 404);
    }
    return JSON.stringify(trace);
  } finally {
    await server.close();
  }
}
