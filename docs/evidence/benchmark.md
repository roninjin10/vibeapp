# VibeApp measurements

Exact o200k_base counts for the app-specific source. The TypeScript baseline is the equivalent Effect 4 module formatted by Prettier. All targets share the HTTP, SQLite and DOM adapters, excluded from every column. Run npm run bench to regenerate the baseline under .vibeapp/NAME/raw/app.ts and repeat the checks.

| App | Effect TS | Human | Machine (flat) | .app | Valid check (ms) |
|---|---:|---:|---:|---:|---:|
| crm | 2621 | 1991 | 1651 | 770 | 118.3 |
| helpdesk | 2625 | 1978 | 1652 | 748 | 113.15 |
| booking | 2604 | 1980 | 1648 | 762 | 110.68 |
| Total | 7850 | 5949 | 4951 | 2280 |  |

Machine saves **36.93%** vs TS and **16.78%** vs human VibeLang. The spec saves **70.96%** vs TS.

### Including shared runtime source

Count the shared HTTP and SQLite adapter (2182), HTML and browser logic (3269), and request validator (164) once across this repository. With these 5615 shared tokens the totals become **13465 TS**, **11564 human**, **10566 machine**, **7895 spec**. Machine saves 21.53% on this basis. Compiler tooling, dependencies and tests are outside both counts. This measures the same app with a shared runtime, without estimating the cost of an unrelated framework stack.

All three apps passed both EK3014 probes, machine round-trip stability, byte comparisons of JS and .d.ts, and serialized handler traces (success, role mismatch, state mismatch). Raw TS passed the same traces. Deterministic HTTP response bodies and statuses also matched across all four builds for list, invalid create, update, transitions, conflicts, deletion and missing rows.

## Fault injection · 20/20

Each single edit starts from the passing CRM spec. Times include lowering and, for native diagnostics, a compiler subprocess. One sample per edit, excluding CLI startup.

| Mutation | Code | Line | Column | ms |
|---|---|---:|---:|---:|
| Forgotten auth | VA1001 | 5 | 36 | 0.88 |
| Public on required app | VA1001 | 5 | 43 | 1.03 |
| Invented role | VA1002 | 6 | 53 | 0.74 |
| Wrong path parameter | VA1003 | 7 | 15 | 0.72 |
| Unvalidated body | VA1003 | 6 | 62 | 1.56 |
| Cross-model id | VA1003 | 8 | 68 | 0.61 |
| Unknown output | VA1004 | 5 | 65 | 0.52 |
| Invented column | VA1004 | 11 | 46 | 0.57 |
| Skipped state | VA1005 | 9 | 164 | 0.74 |
| Non-exhaustive UI | VA1005 | 11 | 148 | 0.78 |
| Duplicate route | VA1006 | 15 | 15 | 0.73 |
| Missing error | VA1007 | 6 | 117 | 0.86 |
| Wrong HTTP status | VA1007 | 5 | 101 | 0.54 |
| Interpolated SQL | VA1008 | 21 | 15 | 0.55 |
| Ambient secret | VA1008 | 21 | 16 | 0.64 |
| Wrong HTTP verb | VA1008 | 6 | 136 | 0.62 |
| Silent throw | EK0401 | 21 | 27 | 122.02 |
| Discarded Effect | EK4801 | 21 | 76 | 118.28 |
| Invalid property | TS2339 | 21 | 43 | 116.62 |
| Wrong scalar | TS2322 | 21 | 14 | 115.71 |
