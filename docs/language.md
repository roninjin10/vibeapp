# Writing a VibeApp spec

Start with [CRM](../examples/crm.app). A spec is a VibeLang module with one-line declarations. Place the app and preview identity first. For each model, declare its routes before its view. Reference targets may appear later. Use ASCII identifiers, double quotes, and the spacing in the examples. The constrained forms have no expression evaluator.

## Identity and access

```text
app Sales { title "Sales pipeline"; auth required; roles [seller, viewer] }
auth Preview { tenant studio; role "seller" }
```

The CLI issues a random in-memory bearer credential for the preview identity. The browser takes it from the URL fragment, clears the fragment and stores it for the tab. Keep the link private. The HTTP server binds to loopback. A missing credential on a protected route returns 401, a different role returns 403. Each route requires exactly one role or explicit `public` under `auth optional`. Anonymous requests use the public tenant. The host can issue sessions for other tenants with `server.issue({tenant,role})`. A client cannot select a tenant in a request body.

## Records and transitions

```text
model Deal { id: brand string; company: string; owner: string; amount: number; status: states [Lead -> Qualified -> Won] }
```

Use a capitalized model name and lower camel case fields. Every record needs a branded string id and at least one editable field. The compiler emits DealId, Deal and DealInput. The server assigns ids, tenant and initial state. The wire validator rejects extra keys, missing fields, blank strings, strings over 500 characters, nonfinite numbers and unknown choices. A `choice [High, Normal, Low]` becomes a literal union and a select. A `ref Ticket.subject` is a string backed by a tenant-scoped SQLite foreign key and a selector. Give the referenced view a unique string key. Linked records block deletion and key changes until dependents are updated.

The optional status chain is linear. Use distinct states and declare an action for every adjacent edge. Each transition checks the current state inside a write transaction. No backward moves or skips. Cancellation releases a unique reservation when the chain contains the literal state Cancelled.

## HTTP operations

```text
endpoint GET "/deals" as listDeals requires role "seller" () -> Deal[] ! Invalid @ 400 | Denied @ 403 { list }
endpoint POST "/deals" as createDeal requires role "seller" (body: DealInput) -> Deal ! Invalid @ 400 | Denied @ 403 | Conflict @ 409 { create }
endpoint PUT "/deals/:id" as editDeal requires role "seller" (id: DealId, body: DealInput) -> Deal ! Invalid @ 400 | Denied @ 403 | Missing @ 404 | Conflict @ 409 { edit }
endpoint DELETE "/deals/:id" as removeDeal requires role "seller" (id: DealId) -> Deal ! Invalid @ 400 | Denied @ 403 | Missing @ 404 { remove }
endpoint PATCH "/deals/:id/qualified" as toQualified requires role "seller" (id: DealId) -> Deal ! Invalid @ 400 | Denied @ 403 | Missing @ 404 | Conflict @ 409 { move Lead -> Qualified }
endpoint PATCH "/deals/:id/won" as toWon requires role "seller" (id: DealId) -> Deal ! Invalid @ 400 | Denied @ 403 | Missing @ 404 | Conflict @ 409 { move Qualified -> Won }
```

| Body | Method | Path | Params | Output |
|---|---|---|---|---|
| list | GET | /deals | empty | Deal[] |
| create | POST | /deals | body: DealInput | Deal |
| edit | PUT | /deals/:id | id: DealId, body: DealInput | Deal |
| remove | DELETE | /deals/:id | id: DealId | Deal |
| move A -> B | PATCH | /deals/:id/action | id: DealId | Deal |

Mount all paths below `/api`. The HTTP response is JSON. Create returns 201, other successful operations return 200. PUT replaces all editable fields. Every signature declares Invalid @ 400, then Denied @ 403 for a role, Missing @ 404 for an id and Conflict @ 409 for create, edit or move. The server also enforces a 32 KiB text limit and handles infrastructure failures separately. Generated Effect functions receive typed input, role, current state and a storage callback. The adapter binds SQL values and quotes validated identifiers.

## Views and initial data

```text
view Deals for Deal { list columns [company, owner, amount, status]; create fields [company, owner, amount]; actions [toQualified, toWon]; badges [Lead, Qualified, Won] }
seed { Deal [{"company":"Linear","owner":"Mina Chen","amount":24500,"status":"Lead"}] }
```

Seed rows must respect each unique key across all seed declarations. Cancelled rows are exempt when the model has a Cancelled state.

Each model gets one view. Include every writable field once, list the move handlers, then list all badges in order. For a stateless model use `actions []` and omit badges. Add `; unique [room, date, time]` before the closing brace for a composite uniqueness constraint. Seed arrays are strict JSON, omit ids and include status when present. New databases initialize once. Empty tables stay empty after restart. Schema migrations are outside this preview tool. Use a new database when changing a schema.

## Repair protocol

| Code | Repair |
|---|---|
| VA1001 | Specify an allowed access policy. |
| VA1002 | Choose a declared role. |
| VA1003 | Align route parameters, branded ids and input types. |
| VA1004 | Fix models, fields, references or seed values. |
| VA1005 | Cover the graph and bind the correct actions. |
| VA1006 | Deduplicate route names and method/path pairs. |
| VA1007 | Restore the exact error set, order and status codes. |
| VA1008 | Use the constrained grammar. Remove SQL, ambient config or unsupported operations. |

Import `lower` from `vibeapp/lower` with `{fileName,source}`. It returns code, diagnostics and one-based copied text segments as proposed by [VIP-84](https://github.com/smithersai/vibelang/blob/vibe/docs/design/vips/0084-project-file-types.md). Invalid declarations suppress code. Ordinary Vibe lines pass through with identity segments. Generated code outside a segment maps to column one. CLI check writes an array of diagnostics to stderr on failure. Native diagnostics include EK0401 for synchronous throw and EK4801 for discarded Effects. Separate probes exercise EK4402 and EK8005 below the front-end checks.

### Scope and trust

The declaration parser is line-oriented. Keep forms at module scope and use human Vibe syntax for helper functions. The tool stages modules under .vibeapp by basename, so use distinct names and package imports. Build and serve execute compiled modules. Review arbitrary Vibe code and imported packages or use an isolated sandbox. The closed endpoint vocabulary prevents direct SQL and unguarded handlers in declarations. Neither the parser nor the benchmark proves safety of arbitrary host code. The server is a development preview with local sessions, without production login, schema migrations or deployment management.

## Tested diagnostic

<!-- smithers:examples -->
- A route in an authenticated app needs an access declaration. The compiler reports `VA1001`. [Test](../test/docs.test.mjs#L23)
<!-- tests 449fc1ed1fc77f37f4500713ba03bb0ff2229a009ecec0dcb52eb94714455237 -->
<!-- /smithers:examples -->
