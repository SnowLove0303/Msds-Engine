# Design: pluggable-reclassification-and-topology-alignment

## 1. `applyContentReclassificationStrategy(lines, strategy)`
- 输入 `lines`（纯文本行数组）与 `strategy`（`{ enabled: true, groups: [{ seq, titleCn, titleEn, matchPatterns: [...] }], keepUnmatchedAtEnd: true }`）。
- 遍历 `lines`，按 `matchPatterns`（正则字符串或子串）将匹配行及其紧随的附属值/子分组归入对应 `group`；仅对实际命中至少一条源文内容的组输出 `${group.seq} ${group.titleCn}`（防止空组外生虚增！），未命中任何组的源文行保留在末尾或原位（零丢失）。

## 2. `classifyOutlineHierarchy` 双基线模式
- 预扫描输入行是否包含至少一条多级序号前缀（`hasSequencedParents`）：
  - 若 `hasSequencedParents === true`：序号标题 `level = 0`，一级无序号标签/组 `level = 1`，二级组/一级值 `level = 2`，深层值 `level = 3`。
  - 若 `hasSequencedParents === false`：顶级无序号标签/组 `level = 0`（彼此顶格垂直对齐），一级子标签/顶级值 `level = 1`，深层值/子 KV `level = 2`。
  - 并在每条结果上输出标准 `roleParamsKey`（`SEQUENCED_LABEL` / `PARENT_LABEL` / `SUB_LABEL` / `VALUE_LINE`）。

## 3. 拓扑兜底对齐 (`outlineAlignmentPolicy`)
- 在 `template-topology-recognizer.js` `extractTypographyProfileFromPrototypes` 中：
  - 若 `sortedIndents.length >= 2`，`source: 'template'`，继承 `[0, ...sortedIndents]`；
  - 否则 `source: 'topology_fallback'`，按字号 `sz` 比例合成基准一级悬挂对齐位与步长 `360 dxa`，并统一规定 `seqSeparator: '\t'` 与 `subLabelAlignWithParentTextStart: true`。
- 在 `template-editor.js` `enforceFlushLeftValues` 中：对分列表格的 `cellIndex === 0` 中已含 `\t` 的序号标签，保留 `w:tabs` 与统一 `\t` 间隔；对无序号子标签（如 `中文名称：`、`供应商名称：`），若模板未设置缩进且拓扑启用了 `subLabelAlignWithParentTextStart`，按拓扑 `tabStops.tierA`（或 `tier1`）注入左缩进使其首字与父级 `1.1\t产品名称：` 的首字垂直对齐。
