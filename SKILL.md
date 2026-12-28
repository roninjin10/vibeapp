---
name: vibeapp
description: Generate and repair a full-stack VibeApp .app spec for an interactive SQLite preview.
---

Emit one .app file. Copy examples/crm.app for route shapes. One declaration per line, in order.

1. app Name { title "Title"; auth required; roles [editor, viewer] }
2. auth Preview { tenant demo; role "editor" }
3. model Task { id: brand string; title: string; status: states [Open -> Done] }
4. Write one endpoint for each CRUD operation, then each forward edge. Example
   endpoint PATCH "/tasks/:id/done" as finish requires role "editor" (id: TaskId) -> Task ! Invalid @ 400 | Denied @ 403 | Missing @ 404 | Conflict @ 409 { move Open -> Done }
   GET list () returns Task[]. POST create (body: TaskInput). PUT edit (id: TaskId, body: TaskInput). DELETE remove (id: TaskId). Use /:id for edit and remove. Keep Invalid, add Denied for protected routes, Missing for id, Conflict for create/edit/move, in order.
5. view Tasks for Task { list columns [title, status]; create fields [title]; actions [finish]; badges [Open, Done] }
6. seed { Task [{"title":"Review","status":"Open"}] }

Use string, number, choice [A, B] or ref Model.uniqueField. No SQL, env, throws or arbitrary endpoint code. Run node bin/vibeapp.mjs check FILE.app. Repair the first JSON diagnostic and repeat. Build verifies both Vibe syntax modes. Serve prints a private local preview link.

## Tested diagnostic

<!-- smithers:examples -->
- A route in an authenticated app needs an access declaration. The compiler reports `VA1001`. [Test](test/docs.test.mjs#L23)
<!-- tests 449fc1ed1fc77f37f4500713ba03bb0ff2229a009ecec0dcb52eb94714455237 -->
<!-- /smithers:examples -->
