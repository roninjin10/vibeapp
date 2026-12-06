# VibeApp measurements

Exact o200k_base counts for the app-specific source. The TypeScript baseline is the equivalent Effect 4 module formatted by Prettier. All targets share the HTTP, SQLite and DOM adapters, excluded from every column. Run npm run bench to regenerate the baseline under .vibeapp/NAME/raw/app.ts and repeat the checks.

| App | Effect TS | Human | Machine (flat) | .app | Valid check (ms) |
|---|---:|---:|---:|---:|---:|
| crm | 2621 | 1991 | 1651 | 770 | 453.33 |
| helpdesk | 2610 | 1964 | 1643 | 742 | 463.79 |
| booking | 2591 | 1968 | 1639 | 760 | 445.08 |
| Total | 7822 | 5923 | 4933 | 2272 |  |

Machine saves **36.93%** vs TS and **16.71%** vs human VibeLang. The spec saves **70.95%** vs TS.

All three apps passed both EK3014 probes, machine round-trip stability, byte comparisons of JS and .d.ts, and serialized handler traces (success, role mismatch, state mismatch). Raw TS passed the same traces. Deterministic HTTP response bodies and statuses also matched across all four builds for list, invalid create, update, transitions, conflicts, deletion and missing rows.

## Fault injection · 20/20

Each single edit starts from the passing CRM spec. Times include lowering and, for native diagnostics, a compiler subprocess. One sample per edit, excluding CLI startup.

| Mutation | Code | Line | Column | ms |
|---|---|---:|---:|---:|
| Forgotten auth | VA1001 | 5 | 36 | 1.17 |
| Public on required app | VA1001 | 5 | 43 | 0.78 |
| Invented role | VA1002 | 6 | 53 | 0.7 |
| Wrong path parameter | VA1003 | 7 | 15 | 0.56 |
| Unvalidated body | VA1003 | 6 | 16 | 0.49 |
| Cross-model id | VA1003 | 8 | 18 | 0.41 |
| Unknown output | VA1004 | 5 | 65 | 0.51 |
| Invented column | VA1004 | 11 | 46 | 0.42 |
| Skipped state | VA1005 | 9 | 164 | 0.51 |
| Non-exhaustive UI | VA1005 | 11 | 148 | 0.43 |
| Duplicate route | VA1006 | 15 | 15 | 0.44 |
| Missing error | VA1007 | 6 | 117 | 0.43 |
| Wrong HTTP status | VA1007 | 5 | 101 | 0.48 |
| Interpolated SQL | VA1008 | 21 | 15 | 0.64 |
| Ambient secret | VA1008 | 21 | 16 | 0.8 |
| Wrong HTTP verb | VA1008 | 6 | 136 | 0.88 |
| Silent throw | EK0401 | 21 | 27 | 431.88 |
| Discarded Effect | EK4801 | 21 | 76 | 457.24 |
| Invalid property | TS2339 | 21 | 43 | 430.94 |
| Wrong scalar | TS2322 | 21 | 14 | 408.77 |
