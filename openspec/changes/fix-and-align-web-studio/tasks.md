# Tasks: Fix Web Blank-Page Crash & Align Web Studio

- [x] **T1 (R1)**: Decouple `web/src/smart-matching.js` from `./msds-db.js` via `registerBenchmarkProvider` and bind it in `msds-api-controller.js` and `pipeline-engine.js`; remove duplicate key in `web/src/context-governor.js:144`. Verify `npm run build --prefix web` exits `0`.
- [x] **T2 (P4)**: Add `web/scripts/check-browser-boundary.mjs` and wire it into `web/package.json` `lint` script so browser-reachable modules are verified free of `node:*` and `msds-db.js`.
- [x] **T3 (R2, P1, P2, P3)**: Add `/api/msds/production/context2` and `/api/msds/audit/mechanical` endpoints in `web/src/msds-api-controller.js`, and update `web/src/main.js` (+ `styles.css` if needed) to sync dynamic templates (`GET /api/msds/templates`), preset CRUD sync, Context 2 proofread viewer/approver, and 16-section mechanical audit results.
- [x] **T4 (R3)**: Run `npm run lint --prefix web`, `npm run build --prefix web`, start the Web server, and verify live rendering (`#app` mounted, zero console/page errors) and API responses.
