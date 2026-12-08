# pa4821a-seven-defects-and-audit-blindspots Specification

## Purpose
Govern multi-row parallel line splitting and leading newline fidelity in multi-column grids, monotonic ordering without swallowing explanations or stripping active labels, dirty header sanitization, `w:keepNext` binding, and XML/SSOT audit blindspot closure.
## Requirements

### Requirement: 多列数据网格并行多行通用拆行与首列换行保真 (`[FIX-01]`)
`compileTopologyOps` MUST 在多列数据行的所有非空列均按 `\r?\n` 拆分为相同行数 `K >= 2` 时，通用展开为 `K` 条独立表格行；同时 `writeCellValueToSession` (`cellIndex === 0`) MUST 将 `\r?\n` 拆分为独立 `<w:p>` 段落，禁止将换行压缩为空格。

#### Scenario: 单行多组分三列表格自动展开为独立行
- **WHEN** `gridData` 某数据行的 3 列分别包含 6 个换行分隔的化学品名、6 个 CAS 号与 6 个浓度范围
- **THEN** 编译器展开为 6 个独立表格行，每行 1 组分，DOCX 与 PDF 1:1 水平对齐

### Requirement: 禁止吞并 `EXPLANATION`、强制写回剥离序号标签并维持 `Pass A` 单调顺序 (`[FIX-02]`, `[FIX-03]`, `[FIX-04]`)
`compileTopologyOps` MUST 禁止 `foldEmptySeqParentWithUnmatchedChild` 吞并 `EXPLANATION` / `REGULATION_ITEM` 行，MUST 在 `c0.text !== c0.rawTplLabel` 时始终发出 `writeCell` 覆写左格（即使 `!item.seq`），且 MUST 在 `preserveSourceOrder !== false` 时约束 `Pass A` 匹配满足 `r.rowIndex > lastPassARowIdx` 单调递增。

#### Scenario: 混合 KV 章节保留全部 `EXPLANATION` 行且不残留模板子节号
- **WHEN** 英文模板含 `11.1`/`11.2`/`11.3` 且启用了 `foldEmptySeqParentWithUnmatchedChild`
- **THEN** `11.1` 后方的 `EXPLANATION` 行完整保留，无序号项不残留 `11.2`/`11.3`，且文末条目不被 `Pass A` 拉回前部错位

### Requirement: 脏节标题前缀清洗与通栏大纲标题 `w:keepNext` (`[FIX-05]`, `[FIX-06]`)
`applyTopologyTypographyLock` MUST 在补全节号前剥离源文前导异常前缀（如 `v1.`），杜绝 `1. v1.` 拼接；`renderUniversalFullWidthRow` MUST 为通栏大纲中的 `SEQUENCED_LABEL` / `SUB_LABEL` / `PARENT_LABEL` 段落注入 `<w:keepNext/>` 防止标题与值跨页孤立。

#### Scenario: 脏源文节标题归一化与通栏大纲防孤行
- **WHEN** 源文首节标题为 `v1.物料及供应商标识`，且英文通栏第 2 节 `2.5 Other hazards:` 位于页尾
- **THEN** 产出物首节标题归一化为 `1. 物料及供应商标识`，且 `2.5 Other hazards:` 携 `<w:keepNext/>` 与值保持同页

### Requirement: 补齐 Stage 06 五项纯 XML/SSOT 审计盲区 (`[FIX-07]`)
`universal-mechanical-audit.js` MUST 修复 `MIXED_KV_EXPLANATION_CONSERVATION_FAILED` 读取 `styleProto.text`，并新增 `MULTI_COL_PARAGRAPH_DESYNC`、`SPURIOUS_SUBSECTION_NUMBER`、`CORRUPTED_SECTION_HEADER_PREFIX` 与 `OUTLINE_HEADING_MISSING_KEEP_NEXT` 四项基于 XML/SSOT 的硬阻断检测。

#### Scenario: 机械审计不依赖 PNG 即可拦截结构错位与虚增编号
- **WHEN** 产出物出现多列段落数失配、缺失 1 条 `EXPLANATION`、残留未声明子节号、脏节标题前缀或通栏标题缺 `keepNext`
- **THEN** Stage 06 确定性抛出对应 `ERROR` 并阻断交付
