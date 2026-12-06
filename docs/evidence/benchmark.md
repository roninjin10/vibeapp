# VibeApp measurements

Exact o200k_base counts for the app-specific source. The TypeScript baseline is the equivalent Effect 4 module formatted by Prettier. All targets share the HTTP, SQLite and DOM adapters, excluded from every column. Run npm run bench to regenerate the baseline under .vibeapp/NAME/raw/app.ts and repeat the checks.

| App | Effect TS | Human | Machine (flat) | .app | Valid check (ms) |
|---|---:|---:|---:|---:|---:|
| crm | 2621 | 1903 | 1753 | 770 | 386.05 |
| helpdesk | 2610 | 1890 | 1742 | 742 | 399.74 |
| booking | 2591 | 1888 | 1740 | 760 | 379.17 |
| Total | 7822 | 5681 | 5235 | 2272 |  |

Machine saves **33.07%** vs TS and **7.85%** vs human VibeLang. The spec saves **70.95%** vs TS.

All three apps passed both EK3014 probes, machine round-trip stability, byte comparisons of JS and .d.ts, and serialized handler traces (success, role mismatch, state mismatch). Raw TS passed the same traces.

## Fault injection · 20/20

Each single edit starts from the passing CRM spec. Times include lowering and, for native diagnostics, a compiler subprocess. One sample per edit, excluding CLI startup.

| Mutation | Code | Line | Column | ms |
|---|---|---:|---:|---:|
| Forgotten auth | VA1001 | 5 | 36 | 1.01 |
| Public on required app | VA1001 | 5 | 43 | 0.62 |
| Invented role | VA1002 | 6 | 53 | 0.56 |
| Wrong path parameter | VA1003 | 7 | 15 | 0.77 |
| Unvalidated body | VA1003 | 6 | 16 | 0.62 |
| Cross-model id | VA1003 | 8 | 18 | 0.57 |
| Unknown output | VA1004 | 5 | 65 | 0.48 |
| Invented column | VA1004 | 11 | 46 | 0.44 |
| Skipped state | VA1005 | 9 | 164 | 0.52 |
| Non-exhaustive UI | VA1005 | 11 | 148 | 0.56 |
| Duplicate route | VA1006 | 15 | 15 | 0.49 |
| Missing error | VA1007 | 6 | 117 | 0.42 |
| Wrong HTTP status | VA1007 | 5 | 101 | 0.46 |
| Interpolated SQL | VA1008 | 21 | 15 | 0.5 |
| Ambient secret | VA1008 | 21 | 16 | 0.55 |
| Wrong HTTP verb | VA1008 | 6 | 136 | 0.65 |
| Silent throw | EK0401 | 21 | 27 | 433.94 |
| Discarded Effect | EK4801 | 21 | 76 | 387.21 |
| Invalid property | TS2339 | 21 | 43 | 376.76 |
| Wrong scalar | TS2322 | 21 | 14 | 421 |
