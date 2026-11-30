# Tasks: Fix EC-1840 S11 Classification & Re-produce

- [x] **T1 (R1, R2, R3, R4, EC-ISSUE-04 冒号)**: Update `web/src/context-governor.js` (S11 non-multi-component classifier into `EXPLANATION`/`SUB_LABEL`/`2_COL_KV`, remove unconditional ghost rows, strip zero-width chars, `°C` spacing, and ensure EN `Hazard statements:` has colon) and `web/src/docx-engine.js` (`isComponentHeader` guard), plus `web/scripts/audit_bipolar_bilayer.mjs` compatibility.
- [x] **T2 (R5)**: Run `npm run lint --prefix web` (exit `0`), rerun `EC-1840` two-phase production (`--prepareOnly` -> `--approveContext2` -> 8 deliverables), and verify with independent 3-task Agent Audit (with `EC-ISSUE-04` and `EC-ISSUE-05` marked normal per user ruling).
