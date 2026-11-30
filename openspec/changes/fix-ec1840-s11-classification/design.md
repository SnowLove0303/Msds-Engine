# Design: S11 Line Classifier, Clean Symbols & Audit Alignment

1. **`web/src/context-governor.js` (`@ANTIGRAVITY_INVARIANT_LOCK` 之外，L1323–L1372 & L893–L907)**:
   - 在 `healEnSpacing` 补充 `.replace(/(\d)\s*°C\b/g, '$1 °C')`；在文本归一化阶段剥离 `[\u200B-\u200D\uFEFF]`。
   - 在 `s === 11` 的 `else if (isParadigm1)` 分支前，判断是否存在多成分条件（`hasMultiSubstanceBlock`）：
     - 若**无**多成分条件且存在 `Label：Value` 行（如 `/^([^：:\n]{1,24}[：:])\s*(.+)$/`），不进入通栏 `PARADIGM_1_FULL_WIDTH_MERGED`，而是逐行分类：
       - 含 `：` / `:` 且前后均非空 → `2_COL_KV`（`Col 0` 标签加粗，`Col 1` 值常规体）；
       - 无 `：` 且长度 $\le 24$、不以 `[。.；;]` 结尾的独立短标题（如 `急性毒性`）→ `SUB_LABEL`（`1_COL_MERGED`, `bold: true`）；
       - 其余完整叙述句（如 `异佛尔酮二胺（IPDA）...`）→ `EXPLANATION`（`1_COL_MERGED`, `bold: false`）。
   - 仅当源文实际包含 `该产品无可用的毒理学研究` / `下面是这些成分的毒理学数据` 时才输出对应行。
2. **`web/src/docx-engine.js` (L3935–L3938)**:
   - 收紧 `renderFullWidthRow` 中的 `isComponentHeader`：排除以 `[。.；;]` 结尾或长度 $> 50$ 的叙述句。
3. **`web/scripts/audit_bipolar_bilayer.mjs`**:
   - 对非通栏 2 列分列 S11 与无幽灵行时的通栏行定位做通用兼容。
