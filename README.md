# VibeApp

[![CI](https://github.com/roninjin10/vibeapp/actions/workflows/ci.yml/badge.svg)](https://github.com/roninjin10/vibeapp/actions/workflows/ci.yml)

Give an app builder one small target. A `.app` file declares records, permissions, routes, transitions, views and seed data. VibeApp lowers each declaration on its original line, checks it with VibeLang 0.0.16 and runs the emitted Effect 4 handlers against SQLite and HTTP.

[Language guide](docs/language.md) · [Agent prompt](SKILL.md) · [Measurements](docs/evidence/benchmark.md) · [JSON evidence](docs/evidence/benchmark.json)

![CRM after creating, editing and qualifying a persisted deal](docs/evidence/crm.png)

## Run a preview

Use Node 26.15.1+ or the patched Node 24 line (24.24.0+) in a trusted checkout or an isolated development sandbox.

```sh
npm ci
node bin/vibeapp.mjs serve examples/crm.app --port 3000
```

Open the private loopback link printed by the CLI. Create a deal, edit it, advance it to Qualified and reload. Switch to Contacts to see the second model. The database lives in `.vibeapp/crm/data.sqlite`. A restart issues a fresh preview credential.

Using the keyboard, press Enter on **Edit** to open a card. After you save or advance it, focus returns to **Edit** on that card. If the card disappears from the results, focus moves to **Search**. A rejected save keeps the form open so you can correct the values and try again.

| Spec | What to try | Chromium |
|---|---|---|
| [CRM](examples/crm.app) | Filter deals by owner or stage, then advance a sale. Tenant isolation is tested over HTTP. | [Pipeline](docs/evidence/crm.png) |
| [Helpdesk](examples/helpdesk.app) | Triage a ticket, check priority and SLA, and add a linked reply. | [Inbox](docs/evidence/helpdesk.png) |
| [Booking](examples/booking.app) | Reserve a room, confirm the slot and cancel to release it. A duplicate active slot returns 409. | [Reservations](docs/evidence/booking.png) |

## The compilation target

```text
model Deal { id: brand string; company: string; owner: string; amount: number; status: states [Lead -> Qualified -> Won] }
endpoint PATCH "/deals/:id/qualified" as toQualified requires role "seller" (id: DealId) -> Deal ! Invalid @ 400 | Denied @ 403 | Missing @ 404 | Conflict @ 409 { move Lead -> Qualified }
view Deals for Deal { list columns [company, owner, amount, status]; create fields [company, owner, amount]; actions [toQualified, toWon]; badges [Lead, Qualified, Won] }
```

This excerpt shows the relationship between the state chain, one handler and its view. The [complete spec](examples/crm.app) supplies identity, CRUD routes, the other transition and seeds. A model cannot update its own tenant or status through the generated create/edit operations. Edit the route to skip Qualified and check reports VA1005 before starting any server.

```sh
node bin/vibeapp.mjs prompt
node bin/vibeapp.mjs lower examples/booking.app --mode=human
node bin/vibeapp.mjs lower examples/booking.app --mode=machine
node bin/vibeapp.mjs check examples/*.app
node bin/vibeapp.mjs build examples/*.app
npm run bench
npx playwright install --with-deps chromium
npm test
```

Build writes the API manifest, HTML bundle, three Vibe representations, JavaScript and declarations under `.vibeapp/NAME/`. Serve binds the compiled module to the shared server. Build runs the native converter in both directions with flat machine indentation. It probes EK3014 in both forbidden modes, compiles each form at the same source path to preserve nominal brand identity, compares emitted bytes and runs Effect traces.

## What the evidence supports

| Input across the three apps | o200k_base tokens |
|---|---:|
| Equivalent Effect TypeScript | 7,850 |
| Human VibeLang | 5,949 |
| VIP-82 machine VibeLang | 4,951 |
| Source specs | 2,280 |

**36.93% fewer machine tokens than TypeScript**, **16.78% fewer than human VibeLang**. The specs use 70.96% fewer tokens than TypeScript. The TypeScript baseline is a generated, Prettier-formatted Effect implementation using the same adapters. The [benchmark](docs/evidence/benchmark.md) also counts the shared browser, server and validator. These ratios describe this corpus and baseline.

[20 single-edit faults](test/fault-injection/cases.json) are rejected at their expected code, line and column. Sixteen hit the front end and four hit the native compiler. The suite also compares deterministic HTTP transcripts across TypeScript and all three Vibe builds. [Playwright](test/browser.mjs) drives all three previews, asserts persistence after reload and restart, and fails on browser console or page errors.

The closed declarations constrain generated operations. Ordinary Vibe helpers remain executable code. Isolate untrusted specs, protect preview credentials and use production authentication before exposing any app beyond loopback.

## Tested diagnostic

<!-- smithers:examples -->
- A route in an authenticated app needs an access declaration. The compiler reports `VA1001`. [Test](test/docs.test.mjs#L23)
<!-- tests 449fc1ed1fc77f37f4500713ba03bb0ff2229a009ecec0dcb52eb94714455237 -->
<!-- /smithers:examples -->

[Refresh this example](https://github.com/smithersai/action/blob/95e3ad4ecaf677af14df86ef0fbb9805ea0f3a03/docs/README.md) after changing the test.
