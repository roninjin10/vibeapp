# VibeApp measurements

Exact o200k_base counts for the app-specific source. The TypeScript baseline is the equivalent Effect 4 module formatted by Prettier. All targets share the HTTP, SQLite and DOM adapters, excluded from every column. Run npm run bench to regenerate the baseline under .vibeapp/NAME/raw/app.ts and repeat the checks.

| App | Effect TS | Human | Machine (flat) | .app | Valid check (ms) |
|---|---:|---:|---:|---:|---:|
| crm | 2621 | 1991 | 1651 | 770 | 487.68 |
| helpdesk | 2625 | 1978 | 1652 | 748 | 447.82 |
| booking | 2604 | 1980 | 1648 | 762 | 464.05 |
| Total | 7850 | 5949 | 4951 | 2280 |  |

Machine saves **36.93%** vs TS and **16.78%** vs human VibeLang. The spec saves **70.96%** vs TS.

All three apps passed both EK3014 probes, machine round-trip stability, byte comparisons of JS and .d.ts, and serialized handler traces (success, role mismatch, state mismatch). Raw TS passed the same traces. Deterministic HTTP response bodies and statuses also matched across all four builds for list, invalid create, update, transitions, conflicts, deletion and missing rows.

## Fault injection · 20/20

Each single edit starts from the passing CRM spec. Times include lowering and, for native diagnostics, a compiler subprocess. One sample per edit, excluding CLI startup.

| Mutation | Code | Line | Column | ms |
|---|---|---:|---:|---:|
| Forgotten auth | VA1001 | 5 | 36 | 3 |
| Public on required app | VA1001 | 5 | 43 | 3.95 |
| Invented role | VA1002 | 6 | 53 | 3.3 |
| Wrong path parameter | VA1003 | 7 | 15 | 3.43 |
| Unvalidated body | VA1003 | 6 | 62 | 3.22 |
| Cross-model id | VA1003 | 8 | 68 | 3.2 |
| Unknown output | VA1004 | 5 | 65 | 3.15 |
| Invented column | VA1004 | 11 | 46 | 3.06 |
| Skipped state | VA1005 | 9 | 164 | 2.67 |
| Non-exhaustive UI | VA1005 | 11 | 148 | 10.02 |
| Duplicate route | VA1006 | 15 | 15 | 1.86 |
| Missing error | VA1007 | 6 | 117 | 1.61 |
| Wrong HTTP status | VA1007 | 5 | 101 | 1.72 |
| Interpolated SQL | VA1008 | 21 | 15 | 1.91 |
| Ambient secret | VA1008 | 21 | 16 | 3.45 |
| Wrong HTTP verb | VA1008 | 6 | 136 | 3.25 |
| Silent throw | EK0401 | 21 | 27 | 548.75 |
| Discarded Effect | EK4801 | 21 | 76 | 479.61 |
| Invalid property | TS2339 | 21 | 43 | 484.42 |
| Wrong scalar | TS2322 | 21 | 14 | 535.39 |
