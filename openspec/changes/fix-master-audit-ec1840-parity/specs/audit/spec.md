# Specification: Master Audit Source-Fidelity & 4-Level Section 2 Alignment

## Requirement: Source-Fidelity in Section 15 (R2)
- **SHALL**: `run_master_msds_audit.mjs` MUST NOT reject deliverables for faithfully inheriting Section 15 regulations present in the source document (including `Decree No. 344` or `GB 20576`).

## Requirement: 4-Level Section 2 Indentation Alignment (R1)
- **SHALL**: `checkS2Indentation` in `run_master_msds_audit.mjs` SHALL validate the 4-level hierarchy consistently with `P5_S2_INDENT_HIERARCHY` (`2.x` = `0`; `危害性说明/防范说明/GHS象形图/信号词` = `480/317`; `预防措施/事故响应/安全储存/废弃处置` & H-codes = `840/677`; P-codes = `1200/1037`).
