# Proposal: 2026-12-07-pa4821a-seven-defects-and-audit-blindspots

## Why
直读 `PA-4821A` 终版 DOCX XML 与 PDF 渲染图后，暴露出 6 项实质缺陷及对应 Stage 06 机械审计盲区：
1. `[FIX-01]` 第 3 节 6 组分左格被空格挤成 1 段而右两列为 6 行（`writeCellValueToSession` `cellIndex===0` 未拆 `\n`，且 `gridData` 未按并行多行拆分为独立表格行）；
2. `[FIX-02]` EN 两版 S11 `r3` 丢失 `Polyacrylate dispersion`（`foldEmptySeqParentWithUnmatchedChild` 误吞 `EXPLANATION` 行）；
3. `[FIX-03]` EN 两版 S11 仍残留虚假编号 `11.2`/`11.3`（`needsCell0Sync` 仅在 `item.seq` 为真时同步，剥离后的标签未写回）；
4. `[FIX-04]` CN 两版 S11 `r72` `致突变性:` 提前错位（`Pass A` 语义匹配未遵守单调递增顺序）；
5. `[FIX-05]` CN 两版第 1 节标题出现脏前缀 `1. v1. 物料及供应商标识`（标题补序号未剥离前导字母+数字脏前缀）；
6. `[FIX-06]` 第 2 节 `2.2` 标签未拆分加粗、EN 版 `2.5 Other hazards:` 跨页孤立（通栏大纲标题段缺 `w:keepNext`）；
7. `[FIX-07]` Stage 06 机械审计存在 5 处可纯 XML 机检却漏检的盲区（`styleProto.text` 误读、多列段落数失配、虚增子节号、脏节标题前缀、通栏标题缺 `keepNext`）。

## What Changes
- **L2 编译器与编辑器**（`topology-matcher.js`、`template-editor.js`、`universal-editor-primitives.js`）：实现多列并行多行通用拆行、`cellIndex===0` 多段保留、禁吞 `EXPLANATION`、`needsCell0Sync` 全量同步、`Pass A` 单调顺序约束、脏节号前缀清洗与通栏标题 `w:keepNext`。
- **L2 通用审计引擎**（`universal-mechanical-audit.js`）：修补 5 项纯 XML/SSOT 机械门禁，使上述缺陷无需依赖 PNG 即可在 Stage 06 确定性拦截。
- **L1 Context 2**（`PA-4821A_context2_*`）：规范拆分 S2 `2.2` 加粗子标签与常规值行。
