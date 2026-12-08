# s11-collapse-and-ssot-audit-hardening Specification

## Purpose
Preserve interleaved table order and prevent global `EXPLANATION` collapse, forbid spurious template subsection numbering with synchronized `SECTION_HEADER` translations, enforce typography/header locks, and harden three-task audit lock non-empty and cross-language symmetry gates.
## Requirements

### Requirement: 保持交错表格顺序与防 `EXPLANATION` 全局坍塌 (`[ISSUE-01]`, `[ISSUE-02]`)
`compileTopologyOps` MUST 在处理混合包含 `EXPLANATION` 与 `2_COL_KV` 的章节（如第 11 节）时，不得因模板仅含 1 个单列槽位（`tplSingleColCount === 1`）而将全部 `EXPLANATION` 抽离并重排堆叠至首行，必须保持交错顺序并通过 `insertRowAfter` + `morphToFullWidth` 逐行落位，确保零数据丢失与零行塌缩。

#### Scenario: 模板第 11 节仅含 1 个单列槽位时的混合内容编译
- **WHEN** 模板某章节仅含 1 个单列 `EXPLANATION` 槽位，而 `Context 2` 交错包含多个 `EXPLANATION` 与 `2_COL_KV` 行
- **THEN** 编译器保持原有交错顺序逐行映射或克隆插入，不将 `EXPLANATION` 聚合并重排至首行，`w:cantSplit` 100% 覆盖

### Requirement: 禁止模板虚增子节编号并同步 `SECTION_HEADER` 译文 (`[ISSUE-04]`, `[ISSUE-07]`)
`resolveCell0Label` MUST 在 `Context 2` 节点本身无序号（`!item.seq`）时，禁止继承模板残留的子节编号（如 `11.2`/`11.3`）；同时 `compileTopologyOps` MUST 支持将 `Context 2` 确认的 `SECTION_HEADER` 译文同步写入节首行（`rowIndex: 0`）。

#### Scenario: 无序号项匹配带编号模板行及章节标题翻译同步
- **WHEN** `Context 2` 无序号条目匹配到含 `11.2` 的模板行，或 `Context 2` 提供了经 L1 翻译记忆确认的英文节标题
- **THEN** 产出物不出现模板虚增编号，且英文节标题采用 `Context 2` / `user_translation_memory` 标准译文

### Requirement: 法定 `INV-S1-01`、`INV-BOLD-S2-S15` 与全篇行距/表头/页眉锁定 (`[ISSUE-03]`, `[ISSUE-05]`, `[ISSUE-06]`)
系统 MUST 支持按 L1 策略对中文版 S1 执行 `INV-S1-01`（`1.1` 留空、型号拼接入 `1.2 中文名称`），强制表头行设置 `w:tblHeader`、统一表体段落行距不回退为 `240`、补齐页眉 `w:rFonts` `ascii` 属性，并在 S2 `2.4` 及编号后空格保持完整对齐。

#### Scenario: 中文版 S1 与全篇排版拓扑硬锁
- **WHEN** 生成中文与英文 4 份 DOCX 交付物
- **THEN** 中文版 S1 符合 `INV-S1-01`，所有节首行具备 `w:tblHeader`，表体行距统一至目标基准，页眉具备完整字体属性

### Requirement: 三任务审计锁非空校验与跨语种对称性门禁 (`[ISSUE-08]`)
`run_standard_production.mjs` 写入 `*_three_task_audit_lock.json` 时 MUST 真实记录全部交付物路径与 `mtimeMs`（禁止为空数组），并在 `--verifyAuditReports` 及通用审计中校验 `S11` 跨语种结构对称性与 `warningCount` 如实披露。

#### Scenario: 审计锁生成与终审校验
- **WHEN** 产线完成 Stage B 并运行 `--verifyAuditReports`
- **THEN** `lock.deliverables` 包含全部已生成交付物且 `mtimeMs > 0`，`S11` 跨语种行结构失衡或组件丢失被阻断拦截
