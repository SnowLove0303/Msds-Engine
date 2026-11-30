# Specification: Section 2 Hierarchy, Topology & Audit Sync

## ADDED Requirements

### Requirement: Mandatory S2 Parent Section Numbering (REQ-S2-01)
When a source document's Section 2 contains classification, label elements, or other-hazards entries without explicit `2.1`/`2.2`/`2.3` parent headers, `buildStructuredContext2` SHALL synthesize `2.1 物质或混合物的分类`, `2.2 标签要素`, and `2.3 其他危害` as `PARENT_HEADER` (`indentDxa = 0`, bold) regardless of `isHazardous`.

### Requirement: Preservation of Explicit Non-Hazardous Declarations (REQ-S2-02)
Explicit source entries such as `危险象形标记：无` SHALL NOT be pruned as empty labels.

### Requirement: Subordinate Substance Note Indentation & Response Sub-Label Bolding (REQ-S2-03, REQ-S2-04)
Entries under `请注意以下物质：` (including `GHS分类：...`) SHALL be classified as `SUB_SUB_KV` (`840/677 dxa`, bold label + regular value). Actionable sub-labels under `事故响应：` / `Response:` (`吸入：`, `眼睛、皮肤接触；`, `食入：`, `泄露：`, `灭火：`) SHALL render with bold prefix label and regular body text. Both `run_master_msds_audit.mjs` and `staged-mechanical-audit.js` SHALL enforce these exact rules.
