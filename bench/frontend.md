# Frontend budget

The frontend budget workflow runs on pull requests and pushes to main.
To repeat the measurement from the project root with the assets in place, run
`node --experimental-vm-modules bench/frontend.mjs` on Node 24 or newer.

| Metric | Baseline (v24.22.3) | Limit |
| --- | ---: | ---: |
| Raw bytes | 11,249 | 12,288 |
| Gzip bytes | 4,666 | 5,120 |
| Median JS compile CPU (ms) | 0.228 | 5 |

The byte totals cover JS, CSS, HTML and WebAssembly (server MJS is excluded) under `src`,
including lazy chunks. Each file is compressed separately at gzip level 6.
This measures the whole local build. It excludes external requests, images, fonts
and source maps. The JSON output lists the five largest compressed assets.

Check the inline preview script for the single configuration placeholder
consumed by src/server.mjs. A template with a missing or duplicate placeholder
fails before the timing rounds.

V8 constructs unlinked modules for the JavaScript and inline script blocks. One
warmup precedes five timed rounds with distinct source strings. The median uses
process CPU time and excludes file reads and gzip. This measures parsing and
compilation only. Measure page load, execution and interaction in a browser separately.

Byte limits allow 8% growth rounded up to 512 raw or 256 compressed bytes.
The CPU ceiling allows 3.5 times the baseline rounded up to whole milliseconds,
with a 5 ms floor for small inputs. Check the largest files and repeat on a clean
build before proposing a limit change. Include both measurements and the reason
in review. Missing JavaScript, invalid syntax or any overage fails the check.
