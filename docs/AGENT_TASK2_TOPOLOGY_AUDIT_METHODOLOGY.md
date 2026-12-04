# Agent 审计任务 2：9 层动态拓扑与 L1 策略对照方法论

> **定位**：本文档定义基于 L2 通用 9 层拓扑引擎（`template-topology-recognizer.js`）与 L1 用户策略合并层（`EffectiveTopology`）的新版 **Agent 审计任务 2（动态拓扑结构审计）** 标准。
> **前置采集工具**：`web/src/audit/nine-layer-topology-audit.js`（由 `run_three_task_audit_prep.mjs --targetDir=...` 自动调用并生成 `<DOC_ID>_topology_matrix.md`）。

---

## 一、 核心设计原则

1. **唯一对照基准**：所有拓扑参数均以 `EffectiveTopology = 合并(RawTemplateTopology, L1 UserPolicy)` 为准，明确区分参数来源 `provenance`（`from_template` vs `overridden_by_policy`）。
2. **通栏与分列策略严格隔离**：
   - **通栏（`full_width` / `isOutline=true`）**：受 `fullWidthAlignMode`、`indentTiersDxa`、`tabStops`（`tierA`/`tierB`）、`hangingDxa`、`spaceBeforeDxa` 驱动；`SEQUENCED_LABEL` 须带 `tabStops` 且 `left ≈ hanging`，无编号 `SUB_LABEL` / `VALUE_LINE` 严禁带 `hanging`。
   - **分列（`2_col_kv` / `multi_col` / `isOutline=false`）**：受 `multiColKvAlignMode` 驱动，值格顶格 `0 dxa`，禁止混入通栏大纲缩进规则。
3. **允许不同角色共享相同统一参数**：如当前母版中 `PARENT_LABEL` 与 `SUB_LABEL` 除序号属性外共享相同 `fontFamily` 与 `fontSize`，只要各自实测值与 `resolveUnifiedRoleParam(EffectiveTopology, roleKey)` 一致即判 `PASS`。

---

## 二、 9 层参数字段对照清单

1. **Layer 1 (`docDefaults`)**：`theme`、`settings`、`numbering`、默认 `sz`/字体、`docGrid.linePitch`、`snapToGrid`。
2. **Layer 2 (`pageFormat`)**：`sectionsPageFormat[]`（页面尺寸/边距）、`titlePg`。
3. **Layer 3 (`headerFooterTopology`)**：`headers[]`、`footers[]`（`tabs`、`drawings`、动态 `fields`）。
4. **Layer 4 (`bodyFlow`)**：`preambleBlocksCount`、`trailingBlocksCount`、`pageBreakBetweenTablesCount`、`sectionsCount`。
5. **Layer 5 (`geometryProfile`)**：`standardTableWidthDxa`、`standardTwoColGridDxa`、`standardCellMargins`、`standardInsideBorders`、`tblGrid` 列宽。
6. **Layer 6 (行与单元格几何)**：`standardRowHeightDxa`、`rowHeightRule`、`cantSplit`（防跨页腰斩）、`tblHeader`、`vAlign`、`vMergeGroups`。
7. **Layer 7 (`typographyProfile` & `effectiveOutlinePolicy`)**：`indentTiersDxa`、`tabStops`、`alignMode`、`fullWidthAlignMode`、`multiColKvAlignMode`、`indentStepDxa`、`provenance`。
8. **Layer 8 (`stylePrototypes` & `resolveUnifiedRoleParam`)**：分角色（`SECTION_HEADER`～`EXPLANATION`）的 `fontFamily`、`asciiFont`、`fontSize`、`expectedBold`、`align`。
9. **Layer 9 (`completenessCheck` & PDF 渲染)**：`L1..L8` 完备性；PDF `pageCount`、末页纯空检测、页间字符密度异常（防行距翻倍）及跨页断行视觉复核。

---

## 三、 四档合规裁决法则

| 裁决档位 | 判定条件 | 处理动作 |
| :--- | :--- | :--- |
| **`PASS`** | 与 `EffectiveTopology` 精确一致、在度量容差内（`≤ 20 dxa`）、或符合 `overridden_by_policy` L1 策略 | 正常通过 |
| **`PASS_WITH_NOTE`** | 仅存在非阻断原型微差（如继承母版固有 `vAlign`/`lineRule`/边框策略且不影响视觉对齐与分页） | 备注定性后放行 |
| **`FAIL`** | 违反硬阻断不变量（缺 `cantSplit`、`snapToGrid` 吸附翻倍、`tblGrid` 失配、字体/字阶断层、分列值格多余缩进、PDF 末页纯空或腰斩） | 阻断交付并记录问题日志 |
| **`INFO`** | 宿主机缺少 `pdftotext` 时 PDF 渲染指标降级标记 | 需在 Docker 环境或用视觉抽页补充核验 |
