# Change: universal-outline-folding-and-enum-alignment

## Why
1. **父子同名标签冗余**：重分类后父级序号标题（如 `2.2 标签要素`）下紧跟同名子键值（`标签要素：无`），造成语义与视觉重复。
2. **单值悬空标签无意义换行**：仅有一个短值的悬空分组标签被迫占两行、多缩进一层。
3. **分号并列枚举未拆行对齐**：行内键值含多个分号并列子句时未拆分为独立值行，导致无法与后续同级值行垂直对齐。
4. **重分类子项保序缺失**：`applyContentReclassificationStrategy` 中未命中其他组规则的子项 `KV_INLINE` 被踢至末尾 `unmatched`。

## What Changes
- **通用大纲折叠与枚举拆行算子 (`normalizeOutlineLines`)**：在 `web/src/context-universal-governor.js` 新增纯形式算子（零领域硬编码），支持三大可配置通用开关：
  - `foldRedundantChildLabel`：父级序号标题与紧随同名子标签合并折叠（`2.2\t标签要素：无`），并在 `classifyOutlineHierarchy` 中对带值父标题正确拆分标签加粗与常规值。
  - `foldSingleValueGroup`：仅含单一短值（`<= maxSingleValueFoldChars`）的悬空标签自动合并为单行 `Label：Value`。
  - `splitSemicolonEnumThreshold`：行内值包含 `>= 2` 条分号分隔并列子句时自动将标签提为分组头、子句拆为独立 `VALUE_LINE`，与后续同级值行垂直对齐。
- **重分类子项保序**：`applyContentReclassificationStrategy` 在 `activeBucket` 打开且当前行未命中其他组规则时保留在当前组内，保持源文相对顺序。
- **拓扑参数公开**：`template-topology-recognizer.js` 在 `outlineAlignmentPolicy` 中暴露上述 3 个通用策略开关。

## Impact
- **Affected specs**: `outline-folding-and-enum-alignment`
- **Affected code**:
  - `web/src/context-universal-governor.js`
  - `web/src/context-governor.js`
  - `web/src/template-topology-recognizer.js`
  - `web/tests/outline-folding-and-enum.test.mjs` (new)
