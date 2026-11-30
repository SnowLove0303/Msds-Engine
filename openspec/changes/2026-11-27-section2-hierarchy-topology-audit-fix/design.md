# Design: Section 2 Hierarchy, Topology & Audit Sync

1. `context-governor.js`: Unconditionally inject `2.1`/`2.2`/`2.3` parent headers when child cues exist; preserve explicit inline `无`/`None` values in L1083–1095; track `inSubstanceNote` state in `classifyS2Line` so `GHS分类：...` becomes `SUB_SUB_KV` (`840/677`).
2. `docx-engine.js`: Handle `SUB_SUB_KV` in S2 indentation (`s2SubValueIndent`) and colon bold/regular split; split `事故响应` / `Response` short sub-labels at first `[:：；;]` into bold label + regular body.
3. `run_master_msds_audit.mjs` & `staged-mechanical-audit.js`: Track `inSubstanceNote` after `请注意以下物质` / `Please note the following` so `GHS分类` / `GHS classification` expects `840/677` (`expectedL3`).
